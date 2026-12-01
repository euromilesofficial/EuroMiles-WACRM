// @vitest-environment node
/**
 * Cross-automation cycles (A → B → A), on real Postgres.
 *
 * The per-record brake cannot see this shape: every hop is a different
 * automation, and usually a different record (A writes a task, B moves the deal
 * that A listens to). What bounds it is a workspace burst circuit — and what
 * makes it diagnosable is the `workflow_loop_suspects` view.
 *
 * The tests emulate the two automations' writes directly, because the engine's
 * own writes are what a cycle is made of; there is no separate "cycle" to trigger.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_loop_cycles_test";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";
const MIGRATIONS = [
  "supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql",
  "supabase/migrations/20261128160000_workflow_loop_brake.sql",
  "supabase/migrations/20261128220000_workflow_loop_cycles.sql",
];

describe.skipIf(!PG_URL)("cross-automation loop cycles", () => {
  let pool: Pool | undefined;
  let workspaceId: string;
  let dealAutomation: string;
  let taskAutomation: string;

  const q = async (text: string, values: unknown[] = []) =>
    (await pool!.query(text, values)).rows as Array<Record<string, unknown>>;

  const asApp = async <T>(fn: (c: Client) => Promise<T>): Promise<T> => {
    const client = await pool!.connect();
    try {
      await client.query("BEGIN");
      const out = await fn(client);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  /** A workspace with the two automations of the cycle, for tests that need isolation. */
  const freshWorkspace = async () => {
    const ws = (await q(`INSERT INTO public.workspaces (name) VALUES ('cycle') RETURNING id`))[0]
      .id as string;
    for (const trigger of ["trigger.deal.stage_changed", "trigger.task.created"]) {
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, $2, 'active', $3)`,
        [ws, trigger, trigger],
      );
    }
    return ws;
  };

  /** One hop of the cycle: A moves a deal's stage, B creates a task. */
  const hop = async (dealId: string, stage: string, ws = workspaceId) =>
    asApp(async (c) => {
      await c.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [stage, dealId]);
      await c.query(`INSERT INTO public.tasks (workspace_id, title) VALUES ($1, 'cycle hop')`, [ws]);
    });

  beforeAll(async () => {
    if (!PG_URL) return;
    const admin = new Pool({ connectionString: PG_URL, max: 1 });
    try {
      await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${DB_NAME}`);
    } finally {
      await admin.end();
    }
    const scoped = new URL(PG_URL);
    scoped.pathname = `/${DB_NAME}`;
    pool = new Pool({ connectionString: scoped.toString(), max: 4 });

    await q(readFileSync(path.resolve(SCHEMA), "utf8"));
    workspaceId = (await q(`INSERT INTO public.workspaces (name) VALUES ('cycles') RETURNING id`))[0]
      .id as string;
    dealAutomation = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Stage mover', 'active', 'trigger.deal.stage_changed') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;
    taskAutomation = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Task reactor', 'active', 'trigger.task.created') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;

    for (const file of MIGRATIONS) await q(readFileSync(path.resolve(file), "utf8"));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("a cycle survives the per-record brake through the branch that makes a new record", async () => {
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Cycle deal') RETURNING id`, [
        workspaceId,
      ])
    )[0].id as string;

    // A: deal.stage_changed → B: task.created → A again. Each hop moves the same
    // deal (per-record brake catches the *second* move) but creates a *new* task,
    // so the task branch keeps firing. This is the residual hole the per-record
    // brake cannot close, and the reason the burst circuit exists.
    for (let i = 0; i < 4; i++) await hop(deal, `1111111${i}-1111-4111-8111-11111111111${i}`);

    const byAutomation = await q(
      `SELECT automation_id, count(*)::int AS n FROM public.workflow_queue
        WHERE trigger_source LIKE 'db:%' GROUP BY 1`,
    );
    const stageRuns = Number(byAutomation.find((r) => r.automation_id === dealAutomation)?.n ?? 0);
    const taskRuns = Number(byAutomation.find((r) => r.automation_id === taskAutomation)?.n ?? 0);

    expect(stageRuns).toBe(1);        // held by the per-record brake
    expect(taskRuns).toBeGreaterThanOrEqual(3); // not held by anything
  });

  it("caps a runaway burst at the workspace circuit", async () => {
    // Its own workspace: the other tests have already produced runs, and the
    // circuit is a workspace-wide count, not a per-test one.
    const ws = await freshWorkspace();
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Burst deal') RETURNING id`, [
        ws,
      ])
    )[0].id as string;

    // Simulate a cycle: 10 hops, each producing two events. The circuit is set to
    // 4 runs so the assertion is about behaviour, not about arithmetic on 120.
    const warnings: string[] = [];
    const client = await pool!.connect();
    client.on("notice", (notice) => warnings.push(String(notice.message ?? "")));
    try {
      for (let i = 0; i < 10; i++) {
        await client.query("BEGIN");
        await client.query(`SELECT set_config('euromiles.crm_burst_max', '4', true)`);
        await client.query(`SELECT set_config('euromiles.crm_trigger_rate_limit', '1000', true)`);
        await client.query(`SELECT set_config('euromiles.crm_trigger_suppress_ms', '0', true)`);
        await client.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
          `0000000${i % 10}-0000-4000-8000-00000000000${i % 10}`,
          deal,
        ]);
        await client.query(`INSERT INTO public.tasks (workspace_id, title) VALUES ($1, 'burst')`, [
          ws,
        ]);
        await client.query("COMMIT");
      }
    } finally {
      client.release();
    }

    const after = Number(
      (await q(`SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`, [ws]))[0]
        .n,
    );
    const produced = after;
    // 4 runs allowed, then refused: 20 candidate events cannot all land.
    expect(produced).toBeLessThanOrEqual(4);
    expect(produced).toBeGreaterThan(0);

    const burstWarning = warnings.find((w) => w.includes("wf_crm_burst"));
    expect(burstWarning, "the circuit warns instead of failing silently").toBeTruthy();
    expect(burstWarning).toMatch(/Participants:/);
  });

  it("does not trip on honest traffic", async () => {
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Quiet deal') RETURNING id`, [
        workspaceId,
      ])
    )[0].id as string;
    const before = Number((await q(`SELECT count(*)::int AS n FROM public.workflow_queue`))[0].n);

    // Default circuit (120/min): three ordinary hops are nowhere near it.
    for (let i = 0; i < 3; i++) {
      await hop(deal, `33333333-3333-4333-8333-33333333333${i}`);
    }
    const after = Number((await q(`SELECT count(*)::int AS n FROM public.workflow_queue`))[0].n);
    expect(after - before).toBeGreaterThan(0);
  });

  it("can be switched off with the documented GUC", async () => {
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Opt-out deal') RETURNING id`, [
        workspaceId,
      ])
    )[0].id as string;
    const before = Number((await q(`SELECT count(*)::int AS n FROM public.workflow_queue`))[0].n);

    await asApp(async (c) => {
      await c.query(`SELECT set_config('euromiles.crm_burst_max', '0', true)`);
      await c.query(`SELECT set_config('euromiles.crm_trigger_suppress_ms', '0', true)`);
      await c.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
        "44444444-4444-4444-8444-444444444444",
        deal,
      ]);
      await c.query(`INSERT INTO public.tasks (workspace_id, title) VALUES ($1, 'opt-out hop')`, [
        workspaceId,
      ]);
    });

    const after = Number((await q(`SELECT count(*)::int AS n FROM public.workflow_queue`))[0].n);
    expect(after - before).toBeGreaterThanOrEqual(2);
  });

  it("reports abnormal per-table rates so the next cycle is diagnosable", async () => {
    const bursts = await q(
      `SELECT record_table, event_type, events, automations, records
         FROM public.workflow_trigger_bursts WHERE workspace_id = $1
        ORDER BY events DESC`,
      [workspaceId],
    );
    expect(bursts.length).toBeGreaterThan(0);

    const taskBurst = bursts.find((b) => b.event_type === "trigger.task.created");
    expect(taskBurst, "the runaway branch is reported").toBeTruthy();
    expect(Number(taskBurst!.events)).toBeGreaterThanOrEqual(5);
    // Each hop created a new record: high event count, many distinct records —
    // exactly the signature a per-record brake cannot see.
    expect(Number(taskBurst!.records)).toBeGreaterThanOrEqual(3);
  });

  it("keeps the per-record brake, so one automation still cannot hammer a row", async () => {
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Single deal') RETURNING id`, [
        workspaceId,
      ])
    )[0].id as string;
    const before = Number(
      (
        await q(
          `SELECT count(*)::int AS n FROM public.workflow_queue WHERE automation_id = $1`,
          [dealAutomation],
        )
      )[0].n,
    );

    for (let i = 0; i < 3; i++) {
      await asApp(async (c) => {
        await c.query(`SELECT set_config('euromiles.crm_burst_max', '1000', true)`);
        await c.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
          `55555555-5555-4555-8555-55555555555${i}`,
          deal,
        ]);
      });
    }

    const after = Number(
      (
        await q(
          `SELECT count(*)::int AS n FROM public.workflow_queue WHERE automation_id = $1`,
          [dealAutomation],
        )
      )[0].n,
    );
    expect(after - before).toBe(1);
  });

  it("re-applies cleanly", async () => {
    for (const file of MIGRATIONS) await q(readFileSync(path.resolve(file), "utf8"));
    const fn = await q(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'wf_crm_burst_allow'`,
    );
    expect(fn).toHaveLength(1);
  });
});

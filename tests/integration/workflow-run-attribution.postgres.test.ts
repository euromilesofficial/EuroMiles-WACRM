// @vitest-environment node
/**
 * Run attribution — the schema half.
 *
 * `20261128220000_workflow_loop_cycles.sql` says plainly that its burst circuit is
 * a blast-radius bound, not attribution: it refuses fan-out above 120 events per
 * workspace per minute, and below that a slow A → B → A cycle keeps going. What it
 * could not do was name the cycle, because nothing recorded which run wrote the row
 * that triggered the next one.
 *
 * `20261128230000_workflow_run_attribution.sql` adds that (a run stamps its id on
 * the CRM rows it writes; the lifecycle trigger copies it onto the queue row; the
 * next run records it as its parent). These tests build the A → B → A chain by
 * hand, one write at a time, exactly as the engine does, and then ask the views who
 * did it — below the burst threshold, where the circuit stays silent.
 *
 * The engine's side of this (does `executeNode` actually stamp?) is
 * `tests/unit/engine-run-provenance.test.ts`; this file only uses SQL.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_run_attribution_test";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";
const MIGRATIONS = [
  "supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql",
  "supabase/migrations/20261128160000_workflow_loop_brake.sql",
  "supabase/migrations/20261128220000_workflow_loop_cycles.sql",
  "supabase/migrations/20261128230000_workflow_run_attribution.sql",
];

describe.skipIf(!PG_URL)("run attribution (real Postgres)", () => {
  let pool: Pool | undefined;
  let workspaceId: string;
  let automationA: string; // deal.stage_changed → writes a task
  let automationB: string; // task.created      → moves the deal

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

  /** A run row, as the engine creates it — with or without a parent. */
  const newRun = async (automationId: string, parentRunId: string | null = null, ws = workspaceId) =>
    (
      await q(
        `INSERT INTO public.workflow_runs (workspace_id, automation_id, status, trigger_source, parent_run_id)
         VALUES ($1, $2, 'success', 'db', $3) RETURNING id`,
        [ws, automationId, parentRunId],
      )
    )[0].id as string;

  /** The write the automation makes: a *new* task every hop — the cycle's trick. */
  const writeTaskAsRun = async (runId: string, ws = workspaceId) =>
    (
      await q(
        `INSERT INTO public.tasks (workspace_id, title, automation_run_id)
         VALUES ($1, 'cycle hop', $2) RETURNING id`,
        [ws, runId],
      )
    )[0].id as string;

  const moveDealAsRun = async (dealId: string, stageId: string, runId: string | null) =>
    asApp(async (c) => {
      await c.query(
        `UPDATE public.deals SET stage_id = $1, automation_run_id = $2 WHERE id = $3`,
        [stageId, runId, dealId],
      );
    });

  const queueFor = async (automationId: string, ws = workspaceId) =>
    q(
      `SELECT id, parent_run_id, event_type, input FROM public.workflow_queue
        WHERE automation_id = $1 AND workspace_id = $2
        ORDER BY created_at DESC LIMIT 1`,
      [automationId, ws],
    );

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

    workspaceId = (await q(`INSERT INTO public.workspaces (name) VALUES ('attribution') RETURNING id`))[0]
      .id as string;

    automationA = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Stage mover', 'active', 'trigger.deal.stage_changed') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;
    automationB = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Task reactor', 'active', 'trigger.task.created') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;

    // The trigger migration redefines the enqueue function; the attribution
    // migration is the version under test and must be applied last.
    for (const file of MIGRATIONS) await q(readFileSync(path.resolve(file), "utf8"));
  }, 120_000);

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("puts the writing run's id on the queue row the write triggers", async () => {
    const runId = await newRun(automationA);
    const taskId = await writeTaskAsRun(runId);

    const [task] = await q(`SELECT automation_run_id FROM public.tasks WHERE id = $1`, [taskId]);
    expect(task.automation_run_id).toBe(runId);

    const [queued] = await queueFor(automationB);
    expect(queued.event_type).toBe("trigger.task.created");
    expect(queued.parent_run_id).toBe(runId);
    expect((queued.input as Record<string, { parent_run_id?: string }>).__meta.parent_run_id).toBe(runId);
  });

  it("leaves the chain empty when a human wrote the row", async () => {
    const before = (
      await q(`SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`, [workspaceId])
    )[0].n as number;

    await q(
      `INSERT INTO public.tasks (workspace_id, title) VALUES ($1, 'written by a person')`,
      [workspaceId],
    );

    const after = (
      await q(`SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`, [workspaceId])
    )[0].n as number;
    expect(after).toBeGreaterThan(before);

    const [queued] = await queueFor(automationB);
    // A queue row with no provenance is honest about it: no parent, not a guess.
    expect(queued.parent_run_id).toBeNull();
  });

  it("attributes an A → B → A cycle below the burst circuit", async () => {
    const ws = (
      await q(`INSERT INTO public.workspaces (name) VALUES ('cycle attribution') RETURNING id`)
    )[0].id as string;
    const a = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'A: stage mover', 'active', 'trigger.deal.stage_changed') RETURNING id`,
        [ws],
      )
    )[0].id as string;
    const b = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'B: task reactor', 'active', 'trigger.task.created') RETURNING id`,
        [ws],
      )
    )[0].id as string;
    const deal = (
      await q(`INSERT INTO public.deals (workspace_id, title) VALUES ($1, 'Cycle deal') RETURNING id`, [ws])
    )[0].id as string;

    // Hop 1 — A runs and writes a task. (The run exists; the write carries it.)
    const r1 = await newRun(a, null, ws);
    await writeTaskAsRun(r1, ws);

    // B is enqueued by that write, carrying A's run as the parent.
    const [q2] = await queueFor(b, ws);
    expect(q2.parent_run_id).toBe(r1);

    // Hop 2 — B runs (parent = A's run) and moves the deal.
    const r2 = await newRun(b, q2.parent_run_id as string, ws);
    const stage2 = "22222222-2222-4222-8222-222222222222";
    await moveDealAsRun(deal, stage2, r2);

    // A is enqueued again, now by B's run.
    const [q3] = await queueFor(a, ws);
    expect(q3.parent_run_id).toBe(r2);

    // Hop 3 — A runs again (parent = B's run) and writes another *new* task, which
    // is why the per-record brake never matched this pattern.
    const r3 = await newRun(a, q3.parent_run_id as string, ws);
    await writeTaskAsRun(r3, ws);

    // The chain proves itself: A → B → A, attributed to real run ids.
    const [chain] = await q(
      `SELECT depth, automation_path, repeated_automation_id
         FROM public.workflow_run_chains WHERE run_id = $1`,
      [r3],
    );
    expect(chain.depth).toBe(2);
    expect(chain.automation_path).toEqual([a, b, a]);
    expect(chain.repeated_automation_id).toBe(a);

    const [cycle] = await q(
      `SELECT repeated_automation_id, repeated_automation_name, chain_depth, run_path
         FROM public.workflow_cycles WHERE run_id = $1`,
      [r3],
    );
    expect(cycle.repeated_automation_id).toBe(a);
    expect(cycle.repeated_automation_name).toBe("A: stage mover");
    expect(cycle.chain_depth).toBe(2);
    expect(cycle.run_path).toEqual([r3, r2, r1]);

    // Nothing about this needed the burst circuit: four events is far below 120/min,
    // which is the gap the docs named. Attribution sees what the circuit cannot.
    const bursts = await q(
      `SELECT count(*)::int AS n FROM public.workflow_trigger_bursts WHERE workspace_id = $1`,
      [ws],
    );
    expect(bursts[0].n).toBe(0);
  });

  it("does not call a straight chain a cycle", async () => {
    const ws = (
      await q(`INSERT INTO public.workspaces (name) VALUES ('acyclic') RETURNING id`)
    )[0].id as string;
    const a = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'A', 'active', 'trigger.deal.stage_changed') RETURNING id`,
        [ws],
      )
    )[0].id as string;
    const b = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'B', 'active', 'trigger.task.created') RETURNING id`,
        [ws],
      )
    )[0].id as string;

    const r1 = await newRun(a, null, ws);
    await writeTaskAsRun(r1, ws);
    const [q2] = await queueFor(b, ws);
    const r2 = await newRun(b, q2.parent_run_id as string, ws);

    const cycles = await q(`SELECT count(*)::int AS n FROM public.workflow_cycles WHERE run_id = $1`, [r2]);
    expect(cycles[0].n).toBe(0);

    const [chain] = await q(
      `SELECT depth, repeated_automation_id FROM public.workflow_run_chains WHERE run_id = $1`,
      [r2],
    );
    expect(chain.depth).toBe(1);
    expect(chain.repeated_automation_id).toBeNull();
  });

  it("drops a parent run from another workspace instead of linking tenants", async () => {
    const otherWs = (
      await q(`INSERT INTO public.workspaces (name) VALUES ('other tenant') RETURNING id`)
    )[0].id as string;
    const otherAutomation = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Other', 'active', 'trigger.manual') RETURNING id`,
        [otherWs],
      )
    )[0].id as string;

    const foreignRun = await newRun(automationA); // belongs to `workspaceId`

    const warnings: string[] = [];
    const client = await pool!.connect();
    client.on("notice", (n) => warnings.push(String(n.message ?? "")));
    let forged: string;
    try {
      const res = await client.query(
        `INSERT INTO public.workflow_runs (workspace_id, automation_id, status, trigger_source, parent_run_id)
         VALUES ($1, $2, 'running', 'db', $3) RETURNING id, parent_run_id`,
        [otherWs, otherAutomation, foreignRun],
      );
      forged = res.rows[0].id as string;
      expect(res.rows[0].parent_run_id).toBeNull();
    } finally {
      client.release();
    }

    expect(warnings.some((w) => w.includes("wf_run_parent_guard"))).toBe(true);
    const [chain] = await q(`SELECT depth FROM public.workflow_run_chains WHERE run_id = $1`, [forged]);
    expect(chain.depth).toBe(0);
  });

  it("caps a chain at 25 hops instead of recursing forever", async () => {
    const ws = (
      await q(`INSERT INTO public.workspaces (name) VALUES ('long chain') RETURNING id`)
    )[0].id as string;
    const auto = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Long', 'active', 'trigger.manual') RETURNING id`,
        [ws],
      )
    )[0].id as string;

    let previous: string | null = null;
    let leaf = "";
    for (let i = 0; i < 30; i++) {
      leaf = await newRun(auto, previous, ws);
      previous = leaf;
    }

    const [chain] = await q(`SELECT depth FROM public.workflow_run_chains WHERE run_id = $1`, [leaf]);
    expect(chain.depth).toBe(25);
  });
});

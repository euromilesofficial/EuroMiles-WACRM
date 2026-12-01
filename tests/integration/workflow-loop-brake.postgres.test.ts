// @vitest-environment node
/**
 * The loop brake, on real Postgres.
 *
 * The scenario this exists for: an automation on `trigger.deal.stage_changed`
 * that moves the deal's stage writes the row it is listening to. Without a brake
 * that is a self-feeding run — it stops only when the 300-per-minute volume cap
 * runs out, having executed (and possibly messaged) 300 times.
 *
 * `20261128160000_workflow_loop_brake.sql` refuses a second run for the same
 * automation + event + **record** inside a short window. These tests pin that
 * behaviour from both sides: the loop stops, and legitimate events still get
 * through — a different record, a different event type, and the documented
 * escape hatch.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_loop_brake_test";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";
const BASE_MIGRATION = "supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql";
const BRAKE_MIGRATION = "supabase/migrations/20261128160000_workflow_loop_brake.sql";

describe.skipIf(!PG_URL)("workflow loop brake", () => {
  let pool: Pool | undefined;
  let workspaceId: string;
  let automationId: string;
  let wonAutomationId: string;

  const q = async (text: string, values: unknown[] = []) =>
    (await pool!.query(text, values)).rows as Array<Record<string, unknown>>;

  const queueCount = async () =>
    Number(
      (await q(`SELECT count(*) AS n FROM public.workflow_queue WHERE automation_id = $1`, [
        automationId,
      ]))[0].n,
    );

  /** Do something as the app would, then count the runs it produced. */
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

  const newDeal = async () =>
    (await q(
      `INSERT INTO public.deals (workspace_id, title, amount) VALUES ($1, 'Loop deal', 100) RETURNING id`,
      [workspaceId],
    ))[0].id as string;

  /** A stage move: the event an automation is most likely to cause itself. */
  const moveStage = async (dealId: string, stageId: string) =>
    asApp(async (c) => {
      await c.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [stageId, dealId]);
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

    workspaceId = (await q(`INSERT INTO public.workspaces (name) VALUES ('loop') RETURNING id`))[0]
      .id as string;
    automationId = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Stage mover', 'active', 'trigger.deal.stage_changed') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;

    wonAutomationId = (
      await q(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, 'Win notifier', 'active', 'trigger.deal.won') RETURNING id`,
        [workspaceId],
      )
    )[0].id as string;

    // Apply the brake on top of the base migration, and prove that order works:
    // this is the same sequence a deployment would run.
    await q(readFileSync(path.resolve(BASE_MIGRATION), "utf8"));
    await q(readFileSync(path.resolve(BRAKE_MIGRATION), "utf8"));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("installs the brake helpers and the supporting index", async () => {
    const fn = await q(
      `SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'wf_loop_brake_allow'`,
    );
    expect(fn).toHaveLength(1);
    // SECURITY DEFINER: it reads workflow_queue on behalf of a role that may not
    // be allowed to see the whole table.
    expect(fn[0].prosecdef).toBe(true);

    const index = await q(
      `SELECT indexname FROM pg_indexes WHERE indexname = 'workflow_queue_crm_record_idx'`,
    );
    expect(index).toHaveLength(1);
  });

  it("stops an automation from feeding itself on the same record", async () => {
    const dealId = await newDeal();
    const before = await queueCount();

    await moveStage(dealId, "11111111-1111-1111-1111-111111111111");
    expect(await queueCount()).toBe(before + 1);

    // This is what the loop looks like: the run writes the row it listens to.
    await moveStage(dealId, "22222222-2222-2222-2222-222222222222");
    await moveStage(dealId, "33333333-3333-3333-3333-333333333333");
    expect(await queueCount()).toBe(before + 1);
  });

  it("still enqueues for a different record — the brake is per record, not global", async () => {
    const before = await queueCount();
    const other = await newDeal();
    await moveStage(other, "44444444-4444-4444-4444-444444444444");
    expect(await queueCount()).toBe(before + 1);
  });

  it("still enqueues a different event type on the same record", async () => {
    const dealId = await newDeal();
    await moveStage(dealId, "55555555-5555-5555-5555-555555555555");
    const afterStage = await queueCount();

    // Winning the deal is a different event and must not be swallowed by the
    // stage-change window — a graph that reacts to `deal.won` would otherwise
    // miss the win it was built for.
    await asApp(async (c) => {
      await c.query(`UPDATE public.deals SET status = 'won' WHERE id = $1`, [dealId]);
    });
    const won = await q(
      `SELECT event_type FROM public.workflow_queue
        WHERE event_type = 'trigger.deal.won'
          AND automation_id = $1
          AND input -> 'record' ->> 'id' = $2`,
      [wonAutomationId, dealId],
    );
    expect(won).toHaveLength(1);
    // The stage-change run for that same record is still exactly one.
    expect(await queueCount()).toBe(afterStage);
  });

  it("carries __meta.record_id so a braked loop is diagnosable", async () => {
    const rows = await q(
      `SELECT input -> '__meta' ->> 'record_id' AS record_id, input -> '__meta' ->> 'source' AS source
         FROM public.workflow_queue WHERE automation_id = $1 LIMIT 1`,
      [automationId],
    );
    expect(rows[0].record_id).toEqual(expect.any(String));
    expect(rows[0].source).toBe("db");
  });

  it("obeys the documented escape hatch (suppress_ms = 0 disables the brake)", async () => {
    const dealId = await newDeal();
    await moveStage(dealId, "66666666-6666-6666-6666-666666666666");
    const afterFirst = await queueCount();

    // Session-scoped, exactly as the migration documents it.
    const client = await pool!.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT set_config('euromiles.crm_trigger_suppress_ms', '0', true)`);
      await client.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
        "77777777-7777-7777-7777-777777777777",
        dealId,
      ]);
      await client.query("COMMIT");
    } finally {
      client.release();
    }

    expect(await queueCount()).toBe(afterFirst + 1);
  });

  it("keeps the volume cap as the outer bound", async () => {
    // A tight cap on the same automation must refuse even distinct records.
    const dealA = await newDeal();
    const dealB = await newDeal();
    const client = await pool!.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT set_config('euromiles.crm_trigger_rate_limit', '0', true)`);
      const before = await queueCount();
      await client.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
        "88888888-8888-8888-8888-888888888888",
        dealA,
      ]);
      await client.query(`UPDATE public.deals SET stage_id = $1 WHERE id = $2`, [
        "99999999-9999-9999-9999-999999999999",
        dealB,
      ]);
      await client.query("COMMIT");
      expect(await queueCount()).toBe(before);
    } finally {
      client.release();
    }
  });

  it("can be re-applied without error (the migration is idempotent)", async () => {
    const migration = readFileSync(path.resolve(BRAKE_MIGRATION), "utf8");
    await q(migration);
    // Second application on an already-migrated database must not raise: every
    // statement is CREATE OR REPLACE / IF NOT EXISTS / DROP-then-CREATE by design.
    await q(migration);
    const stillThere = await q(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'wf_loop_brake_allow'`,
    );
    expect(stillThere).toHaveLength(1);
  });
});

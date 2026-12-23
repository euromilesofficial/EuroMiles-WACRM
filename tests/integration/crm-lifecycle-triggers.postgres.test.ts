// @vitest-environment node
/**
 * CRM lifecycle workflow triggers against **real Postgres**.
 *
 * These ten trigger types are wired by a database trigger, not by application
 * code, because the rows are written from nineteen `contacts` insert sites, the
 * public API, every channel bridge and the workflow engine itself. What needs
 * proving is therefore the SQL: the right event for the right table and
 * transition, no duplicate on a re-save, no cross-workspace leak, and — the part
 * that would be an outage — a workflow problem never blocking the CRM write.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "crm_lifecycle_trigger_test";
const MIGRATION = "supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql";

describe.skipIf(!PG_URL)("CRM lifecycle triggers (real Postgres)", () => {
  let pool: Pool | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sql: (text: string, values?: unknown[]) => Promise<any[]>;

  /** A fresh workspace per test, so assertions never depend on test order. */
  const workspace = async () =>
    (await sql(`INSERT INTO public.workspaces (name) VALUES ('lifecycle') RETURNING id`))[0].id as string;

  const automation = async (
    workspaceId: string,
    triggerType: string,
    status = "active",
  ) =>
    (
      await sql(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [workspaceId, triggerType, status, triggerType],
      )
    )[0].id as string;

  /** Queue rows for one automation, newest last. */
  const queued = async (automationId: string) =>
    (await sql(
      `SELECT event_type, input, trigger_source FROM public.workflow_queue
       WHERE automation_id = $1 ORDER BY created_at`,
      [automationId],
    )) as Array<{ event_type: string; input: Record<string, unknown>; trigger_source: string }>;

  const contact = async (workspaceId: string) =>
    (await sql(`INSERT INTO public.contacts (workspace_id) VALUES ($1) RETURNING id`, [workspaceId]))[0]
      .id as string;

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
    sql = async (text, values = []) => (await pool!.query(text, values)).rows as Record<string, unknown>[];

    // The shared stub schema carries workspaces, automations, workflow_queue,
    // contacts and conversations; leads, deals and tasks are only needed here.
    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(`
      CREATE TABLE IF NOT EXISTS public.leads (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'new',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS public.deals (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'open',
        stage_id uuid,
        amount numeric,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS public.tasks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        title text,
        status text NOT NULL DEFAULT 'open',
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await sql(readFileSync(path.resolve(MIGRATION), "utf8"));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("fans a new contact out to trigger.contact.created only", async () => {
    const ws = await workspace();
    const wanted = await automation(ws, "trigger.contact.created");
    const other = await automation(ws, "trigger.deal.created");
    const idle = await automation(ws, "trigger.contact.created", "paused");

    await contact(ws);

    const rows = await queued(wanted);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe("trigger.contact.created");
    expect(rows[0].trigger_source).toBe("db:contacts");
    expect((rows[0].input.record as { id: string }).id).toEqual(expect.any(String));
    expect(await queued(other)).toHaveLength(0);
    expect(await queued(idle)).toHaveLength(0);
  });

  it("never leaks an event into another workspace", async () => {
    const mine = await workspace();
    const theirs = await workspace();
    const theirAutomation = await automation(theirs, "trigger.contact.created");

    await contact(mine);

    expect(await queued(theirAutomation)).toHaveLength(0);
  });

  it("tells deal.created, stage_changed and won apart, once each", async () => {
    const ws = await workspace();
    const created = await automation(ws, "trigger.deal.created");
    const moved = await automation(ws, "trigger.deal.stage_changed");
    const won = await automation(ws, "trigger.deal.won");

    const dealId = (await sql(
      `INSERT INTO public.deals (workspace_id, amount) VALUES ($1, 5000) RETURNING id`,
      [ws],
    ))[0].id as string;

    const stageOne = "11111111-1111-1111-1111-111111111111";
    const stageTwo = "22222222-2222-2222-2222-222222222222";

    await sql(`UPDATE public.deals SET stage_id = $2 WHERE id = $1`, [dealId, stageOne]);
    await sql(`UPDATE public.deals SET stage_id = $2 WHERE id = $1`, [dealId, stageTwo]);
    // Re-saving the same stage is not a transition.
    await sql(`UPDATE public.deals SET stage_id = $2 WHERE id = $1`, [dealId, stageTwo]);
    await sql(`UPDATE public.deals SET status = 'won' WHERE id = $1`, [dealId]);
    // Re-saving a won deal must not emit a second deal.won.
    await sql(`UPDATE public.deals SET amount = 6000 WHERE id = $1`, [dealId]);

    expect((await queued(created)).map((r) => r.event_type)).toEqual(["trigger.deal.created"]);

    const moves = await queued(moved);
    expect(moves).toHaveLength(2);
    expect(moves[0].input.previous).toMatchObject({ stage_id: null });
    expect(moves[1].input.previous).toMatchObject({ stage_id: stageOne });
    expect((moves[1].input.record as { stage_id: string }).stage_id).toBe(stageTwo);

    expect((await queued(won)).map((r) => r.event_type)).toEqual(["trigger.deal.won"]);
  });

  it("fires deal.lost for lost and abandoned, carrying the real status", async () => {
    const ws = await workspace();
    const lost = await automation(ws, "trigger.deal.lost");

    const [a, b] = await Promise.all([
      sql(`INSERT INTO public.deals (workspace_id) VALUES ($1) RETURNING id`, [ws]),
      sql(`INSERT INTO public.deals (workspace_id) VALUES ($1) RETURNING id`, [ws]),
    ]);
    await sql(`UPDATE public.deals SET status = 'lost' WHERE id = $1`, [a[0].id]);
    await sql(`UPDATE public.deals SET status = 'abandoned' WHERE id = $1`, [b[0].id]);

    const rows = await queued(lost);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => (r.input.record as { status: string }).status)).toEqual(["lost", "abandoned"]);
  });

  it("fires lead.created once and lead.converted only on the transition", async () => {
    const ws = await workspace();
    const created = await automation(ws, "trigger.lead.created");
    const converted = await automation(ws, "trigger.lead.converted");

    const leadId = (await sql(
      `INSERT INTO public.leads (workspace_id) VALUES ($1) RETURNING id`,
      [ws],
    ))[0].id as string;

    await sql(`UPDATE public.leads SET status = 'qualified' WHERE id = $1`, [leadId]);
    expect(await queued(converted)).toHaveLength(0);

    await sql(`UPDATE public.leads SET status = 'converted' WHERE id = $1`, [leadId]);
    await sql(`UPDATE public.leads SET status = 'converted' WHERE id = $1`, [leadId]);

    expect((await queued(created)).map((r) => r.event_type)).toEqual(["trigger.lead.created"]);
    expect((await queued(converted)).map((r) => r.event_type)).toEqual(["trigger.lead.converted"]);
  });

  it("fires task.created and conversation created/closed on the right transitions", async () => {
    const ws = await workspace();
    const task = await automation(ws, "trigger.task.created");
    const convCreated = await automation(ws, "trigger.conversation.created");
    const convClosed = await automation(ws, "trigger.conversation.closed");

    await sql(`INSERT INTO public.tasks (workspace_id, title) VALUES ($1, 'Call back')`, [ws]);

    const convId = (await sql(
      `INSERT INTO public.conversations (workspace_id) VALUES ($1) RETURNING id`,
      [ws],
    ))[0].id as string;

    // 'pending' is not a close; 'resolved' is, and only once.
    await sql(`UPDATE public.conversations SET status = 'pending' WHERE id = $1`, [convId]);
    expect(await queued(convClosed)).toHaveLength(0);

    await sql(`UPDATE public.conversations SET status = 'resolved' WHERE id = $1`, [convId]);
    await sql(`UPDATE public.conversations SET status = 'resolved' WHERE id = $1`, [convId]);

    expect((await queued(task)).map((r) => r.event_type)).toEqual(["trigger.task.created"]);
    expect((await queued(convCreated)).map((r) => r.event_type)).toEqual(["trigger.conversation.created"]);
    expect((await queued(convClosed)).map((r) => r.event_type)).toEqual(["trigger.conversation.closed"]);
  });

  it("caps a self-feeding automation at the rate limit instead of looping", async () => {
    const ws = await workspace();
    const feeder = await automation(ws, "trigger.deal.created");

    await sql(`SELECT set_config('euromiles.crm_trigger_rate_limit', '2', false)`);
    try {
      for (let i = 0; i < 5; i += 1) {
        await sql(`INSERT INTO public.deals (workspace_id) VALUES ($1)`, [ws]);
      }
    } finally {
      await sql(`SELECT set_config('euromiles.crm_trigger_rate_limit', '', false)`);
    }

    expect(await queued(feeder)).toHaveLength(2);
  });

  it("honours the skip switch for engine-side writes", async () => {
    const ws = await workspace();
    const subject = await automation(ws, "trigger.contact.created");

    await sql(`SELECT set_config('euromiles.skip_crm_triggers', 'on', false)`);
    try {
      await contact(ws);
    } finally {
      await sql(`SELECT set_config('euromiles.skip_crm_triggers', '', false)`);
    }

    expect(await queued(subject)).toHaveLength(0);
  });

  it("keeps the CRM write when the fan-out itself fails", async () => {
    const ws = await workspace();
    await automation(ws, "trigger.contact.created");

    // Break the queue for one statement: the contact insert must still succeed
    // and the trigger must swallow the error rather than abort the mutation.
    await sql(`ALTER TABLE public.workflow_queue RENAME TO workflow_queue_hidden`);
    let inserted: Record<string, unknown>[] = [];
    try {
      inserted = await sql(`INSERT INTO public.contacts (workspace_id) VALUES ($1) RETURNING id`, [ws]);
    } finally {
      await sql(`ALTER TABLE public.workflow_queue_hidden RENAME TO workflow_queue`);
    }

    expect(inserted).toHaveLength(1);
    expect(await queued((await sql(
      `SELECT id FROM public.automations WHERE workspace_id = $1 LIMIT 1`,
      [ws],
    ))[0].id as string)).toHaveLength(0);
  });
});

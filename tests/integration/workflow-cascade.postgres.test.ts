// @vitest-environment node
/**
 * `action.omnichannel.cascade` against **real Postgres**.
 *
 * This is the only node in the engine that parks more than once, so the thing
 * that needs proving is the park loop itself: run → waiting at step 0 → resume
 * with a timeout → waiting again at step 1 → resume with a reply → finished on
 * the "replied" branch. The step index lives in `workflow_runs.wait_meta`, so a
 * wrong column name or a wait_meta that does not survive would show up here and
 * nowhere else.
 *
 * The steps deliberately use SMS, which has no Twilio account in this harness:
 * a channel that refuses must not end the cascade — that is the point of having
 * the next one — and the run must still park.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import type { WorkflowGraph } from "@/lib/workflows/types";
import { PgSnap } from "./support/pg-supabase";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_cascade_test";
const MIGRATION = "supabase/migrations/20261128120000_workflow_suspend_resume_and_date_triggers.sql";
const SECRET = "cascade-secret-value-long-enough-000001";

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

const STEPS = JSON.stringify([
  { channel: "sms", body: "First try", wait_hours: 2 },
  { channel: "sms", body: "One more time", wait_hours: 3 },
]);

/** trigger → cascade → (replied) done / (exhausted) chased */
function cascadeGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
      {
        id: "cascade",
        type: "action.omnichannel.cascade",
        position: { x: 1, y: 0 },
        config: { contact_id: "{{trigger.contact_id}}", steps: STEPS, on_no_reply: "nothing" },
      },
      { id: "done", type: "logic.set_variable", position: { x: 2, y: -1 }, config: { name: "path", value: "replied" } },
      { id: "chased", type: "logic.set_variable", position: { x: 2, y: 1 }, config: { name: "path", value: "exhausted" } },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "cascade" },
      { id: "e2", source: "cascade", target: "done", branch: "replied" },
      { id: "e3", source: "cascade", target: "chased", branch: "exhausted" },
    ],
  };
}

describe.skipIf(!PG_URL)("action.omnichannel.cascade (real Postgres)", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sql: (text: string, values?: unknown[]) => Promise<any[]>;
  let workspaceId: string;
  let contactId: string;
  let conversationId: string;
  let automationId: string;

  const runRow = async (runId: string) => {
    const [row] = await sql(`SELECT * FROM public.workflow_runs WHERE id = $1`, [runId]);
    return row as Record<string, unknown>;
  };

  const steps = async (runId: string) => {
    const rows = await sql(
      `SELECT node_id, status, output FROM public.workflow_run_steps WHERE run_id = $1 ORDER BY sort_order`,
      [runId],
    );
    return rows as Array<{ node_id: string; status: string; output: Record<string, unknown> | null }>;
  };

  beforeAll(async () => {
    if (!PG_URL) return;
    process.env.WORKFLOW_RESUME_HMAC_SECRET = SECRET;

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
    db = new PgSnap(pool);
    sql = async (text, values = []) => (await pool!.query(text, values)).rows as Record<string, unknown>[];

    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(readFileSync(path.resolve(MIGRATION), "utf8"));
    // The stub `contacts` only carries what the WhatsApp path needed; the cascade
    // reads the real `name`/`email` columns.
    await sql(`ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS name text, ADD COLUMN IF NOT EXISTS email text`);

    const [org] = await sql(
      `INSERT INTO public.organizations (name, timezone) VALUES ('EuroMiles', 'Asia/Kolkata') RETURNING id`,
    );
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Main') RETURNING id`,
      [org.id],
    );
    workspaceId = ws.id as string;
    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Arjun', '+919000000031', '+919000000031') RETURNING id`,
      [workspaceId],
    );
    contactId = contact.id as string;
    const [convo] = await sql(
      `INSERT INTO public.conversations (workspace_id, contact_id, status) VALUES ($1, $2, 'open') RETURNING id`,
      [workspaceId, contactId],
    );
    conversationId = convo.id as string;

    const graph = cascadeGraph();
    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, graph, version)
       VALUES ($1, 'Cascade', 'active', 'trigger.manual', $2::jsonb, 1) RETURNING id`,
      [workspaceId, JSON.stringify(graph)],
    );
    automationId = automation.id as string;
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
  });

  it("parks at step 1, parks again at step 2, then finishes on the replied branch", async () => {
    const { executeAutomation } = await import("@/lib/workflows/engine.server");
    const graph = cascadeGraph();

    // 1st pass: sends step 1, parks.
    const first = await executeAutomation({
      supabase: db as never,
      automation: { id: automationId, workspace_id: workspaceId, version: 1, graph, runs_count: 0 },
      triggerSource: "test",
      input: { contact_id: contactId, conversation_id: conversationId },
    });
    expect(first.status).toBe("waiting");
    const parked = await runRow(first.runId);
    expect(parked.waiting_node_id).toBe("cascade");
    expect(parked.wait_kind).toBe("reply");
    expect((parked.wait_meta as Record<string, unknown>).step).toBe(0);

    // 2nd pass: the wait times out (the sweep is what fires an expiry), so step 2
    // is sent and the run parks again — one node, two parks, which is what no
    // other node in the engine does.
    const { sweepExpiredWaits, resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    const swept = await sweepExpiredWaits(db as never, {
      now: new Date(Date.now() + 3 * 60 * 60 * 1000),
    });
    expect(swept.resumed).toBe(1);
    expect((await runRow(first.runId)).status).toBe("waiting");

    const parkedAgain = await runRow(first.runId);
    expect(parkedAgain.waiting_node_id).toBe("cascade");
    expect((parkedAgain.wait_meta as Record<string, unknown>).step).toBe(1);
    // The 2h wait of step 1 was replaced by the 3h wait of step 2.
    expect(Date.parse(String(parkedAgain.wait_expires_at))).toBeGreaterThan(Date.parse(String(parked.wait_expires_at)));

    // 3rd pass: a real reply arrives, so the chain stops where it is.
    const third = await resumeParkedRunForMessage(db as never, {
      workspaceId,
      contactId,
      conversationId,
      text: "Yes — I'm here",
    });
    expect(third).toMatchObject({ resumed: true, status: "success" });

    const finished = await runRow(first.runId);
    expect(finished.status).toBe("success");
    expect(finished.waiting_node_id).toBeNull();

    const rows = await steps(first.runId);
    const cascade = rows.find((r) => r.node_id === "cascade");
    expect(cascade?.output).toMatchObject({ branch: "replied", replied: true, steps_completed: 2 });
    // The two SMS steps had no sender configured, so they are reported, not fatal.
    expect(Array.isArray(cascade?.output?.failed)).toBe(true);

    // The "replied" edge ran, the "exhausted" edge is recorded as skipped.
    const done = rows.find((r) => r.node_id === "done");
    const chased = rows.find((r) => r.node_id === "chased");
    expect(done?.status).toBe("success");
    expect(chased?.status).toBe("skipped");
    expect(chased?.output).toMatchObject({ taken_branch: "replied" });
  }, 120_000);

  it("uses up a cascade that never waits and takes the exhausted branch", async () => {
    const graph = cascadeGraph();
    graph.nodes[1].config = {
      contact_id: "{{trigger.contact_id}}",
      steps: JSON.stringify([{ channel: "sms", body: "Only try", wait_hours: 0 }]),
      on_no_reply: "nothing",
    };

    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, graph, version)
       VALUES ($1, 'Cascade no wait', 'active', 'trigger.manual', $2::jsonb, 1) RETURNING id`,
      [workspaceId, JSON.stringify(graph)],
    );

    const { executeAutomation } = await import("@/lib/workflows/engine.server");
    const result = await executeAutomation({
      supabase: db as never,
      automation: { id: automation.id as string, workspace_id: workspaceId, version: 1, graph, runs_count: 0 },
      triggerSource: "test",
      input: { contact_id: contactId, conversation_id: conversationId },
    });

    // No wait step, so it never parks: it runs to the end in one pass.
    expect(result.status).toBe("success");
    const rows = await steps(result.runId);
    expect(rows.find((r) => r.node_id === "cascade")?.output).toMatchObject({
      branch: "exhausted",
      replied: false,
      steps_completed: 1,
    });
    expect(rows.find((r) => r.node_id === "chased")?.status).toBe("success");
  }, 120_000);
});

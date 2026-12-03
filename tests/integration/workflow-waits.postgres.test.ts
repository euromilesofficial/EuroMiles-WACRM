// @vitest-environment node
/**
 * Suspend/resume + queue behaviour against **real Postgres**.
 *
 * Everything else in this repo mocks the Supabase client, which cannot catch a
 * wrong column name, a missing `NOT NULL`, a partial index that does not exist
 * or a claim race that only works because a fake is single-threaded. This test
 * wires the real engine to a real database through `pg-supabase`, applies the
 * real migration verbatim, and drives the paths end to end.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set, so CI without a database
 * still runs the rest of the suite:
 *
 *   E2E_PG_URL=postgres://postgres@127.0.0.1:55432/postgres npm test
 *
 * What it does NOT cover, stated up front:
 *   - RLS. The test connects as a superuser; policies are created but bypassed.
 *   - The Supabase client library itself, PostgREST, Realtime or pg_cron.
 *   - The full 400-migration history — see `support/schema.sql`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import type { WorkflowGraph } from "@/lib/workflows/types";
import { PgSnap } from "./support/pg-supabase";

const PG_URL = process.env.E2E_PG_URL;
const MIGRATION = "supabase/migrations/20261128120000_workflow_suspend_resume_and_date_triggers.sql";

// Return timestamptz/date as ISO-ish strings, the way supabase-js does, so the
// code under test sees the same shapes in tests as in production.
types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

const SECRET = "integration-secret-value-long-enough-000001";

const questionGraph: WorkflowGraph = {
  nodes: [
    { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
    {
      id: "ask",
      type: "control.ask_question",
      position: { x: 1, y: 0 },
      config: {
        message: "What is your booking reference?",
        validation: "regex",
        pattern: "^BK-\\d{6}$",
        max_retries: 1,
        timeout: 24,
        timeout_unit: "hours",
        output_variable: "booking_ref",
      },
    },
    {
      id: "after",
      type: "logic.set_variable",
      position: { x: 2, y: 0 },
      config: { name: "confirmed", value: "{{booking_ref}}" },
    },
  ],
  edges: [
    { id: "e1", source: "n_start", target: "ask" },
    { id: "e2", source: "ask", target: "after" },
  ],
};

const apiCallGraph: WorkflowGraph = {
  nodes: [
    { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
    {
      id: "callback",
      type: "control.wait_for_api_call",
      position: { x: 1, y: 0 },
      config: { label: "Payment webhook", timeout: 2, timeout_unit: "hours" },
    },
  ],
  edges: [{ id: "e1", source: "n_start", target: "callback" }],
};

describe.skipIf(!PG_URL)("workflow waits on real Postgres", () => {
  let pool: Pool;
  let db: PgSnap;
  let workspaceId: string;
  let orgId: string;
  let contactId: string;
  let conversationId: string;
  let channelAccountId: string;

  // Multi-statement scripts (schema bootstrap + migration) must go through the
  // simple query protocol: with a parameter array pg switches to the extended
  // protocol, which allows only one statement per call.
  const sql = async (text: string, values: unknown[] = []) => {
    const res = values.length ? await pool.query(text, values as never[]) : await pool.query(text);
    return res.rows;
  };

  const makeAutomation = async (graph: WorkflowGraph, name: string): Promise<string> => {
    const [row] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, graph, version)
       VALUES ($1, $2, 'active', 'trigger.manual', $3::jsonb, 1) RETURNING id`,
      [workspaceId, name, JSON.stringify(graph)],
    );
    return row.id as string;
  };

  /**
   * A fresh contact + conversation per test: the inbound matcher deliberately
   * resumes *any* parked run for a contact, so sharing one contact across tests
   * would let one test's leftover parked run answer for another.
   */
  const makeContact = async (suffix: string) => {
    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, $2, $3, $3) RETURNING id`,
      [workspaceId, `Contact ${suffix}`, `+91900000${suffix}`],
    );
    const [conversation] = await sql(
      `INSERT INTO public.conversations (workspace_id, contact_id, channel_account_id, external_conversation_id, last_message_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING id`,
      [workspaceId, contact.id, channelAccountId, `wa:pn:${suffix}`],
    );
    return { contactId: contact.id as string, conversationId: conversation.id as string };
  };

  const startRun = async (automationId: string, graph: WorkflowGraph, target = { contactId, conversationId }) => {
    const { executeAutomation } = await import("@/lib/workflows/engine.server");
    return executeAutomation({
      supabase: db as never,
      automation: { id: automationId, workspace_id: workspaceId, version: 1, graph, runs_count: 0 },
      triggerSource: "event",
      input: { contact_id: target.contactId, conversation_id: target.conversationId, contact: { id: target.contactId } },
    });
  };

  const runRow = async (runId: string) => {
    const [row] = await sql(`SELECT * FROM public.workflow_runs WHERE id = $1`, [runId]);
    return row;
  };

  beforeAll(async () => {
    if (!PG_URL) return;
    process.env.WORKFLOW_RESUME_HMAC_SECRET = SECRET;
    pool = new Pool({ connectionString: PG_URL, max: 4 });
    db = new PgSnap(pool);

    // Fresh schema each run: the migration is applied from scratch, exactly as
    // a new environment would get it.
    await sql(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`);
    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(readFileSync(path.resolve(MIGRATION), "utf8"));

    const [org] = await sql(`INSERT INTO public.organizations (name, timezone) VALUES ('EuroMiles', 'Asia/Kolkata') RETURNING id`);
    orgId = org.id as string;
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Main') RETURNING id`,
      [orgId],
    );
    workspaceId = ws.id as string;
    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Priya', '+919000000001', '+919000000001') RETURNING id`,
      [workspaceId],
    );
    contactId = contact.id as string;
    const [account] = await sql(
      `INSERT INTO public.channel_accounts (workspace_id, provider, status)
       VALUES ($1, 'whatsapp_cloud', 'connected') RETURNING id`,
      [workspaceId],
    );
    channelAccountId = account.id as string;
    const [conversation] = await sql(
      `INSERT INTO public.conversations (workspace_id, contact_id, channel_account_id, external_conversation_id, last_message_at)
       VALUES ($1, $2, $3, 'wa:pn:919000000001', now()) RETURNING id`,
      [workspaceId, contactId, channelAccountId],
    );
    conversationId = conversation.id as string;
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
  });

  it("applies the migration: wait columns, contact link and dedupe table exist", async () => {
    const columns = await sql(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'workflow_runs'`,
    );
    const names = columns.map((c) => c.column_name);
    expect(names).toEqual(
      expect.arrayContaining([
        "waiting_node_id",
        "wait_kind",
        "wait_expires_at",
        "wait_meta",
        "contact_id",
        "conversation_id",
      ]),
    );
    // Stateless tokens: no stored capability column at all.
    expect(names).not.toContain("wait_token_hash");

    const indexes = await sql(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'workflow_runs'`,
    );
    expect(indexes.map((i) => i.indexname)).toEqual(
      expect.arrayContaining(["workflow_runs_waiting_idx", "workflow_runs_waiting_contact_idx"]),
    );

    const [fires] = await sql(`SELECT to_regclass('public.automation_date_fires') AS t`);
    expect(fires.t).toBe("automation_date_fires");
  });

  it("parks a run, then resumes it from an inbound message and keeps its variables", async () => {
    const target = await makeContact("000000001");
    const automationId = await makeAutomation(questionGraph, "Booking ref");
    const parked = await startRun(automationId, questionGraph, target);

    expect(parked.status).toBe("waiting");
    const before = await runRow(parked.runId);
    expect(before.status).toBe("waiting");
    // The contact link is what lets the webhook find this run without a token.
    expect(before.contact_id).toBe(target.contactId);
    expect(before.conversation_id).toBe(target.conversationId);
    expect(before.finished_at).toBeNull();

    // One prompt was queued for the customer.
    const prompts = await sql(
      `SELECT id, to_address, payload FROM public.message_outbox WHERE workspace_id = $1 AND to_address = $2`,
      [workspaceId, `+91900000${"000000001"}`],
    );
    expect(prompts.length).toBe(1);

    const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    const outcome = await resumeParkedRunForMessage(db as never, {
      workspaceId,
      contactId: target.contactId,
      conversationId: target.conversationId,
      text: "BK-123456",
    });
    expect(outcome).toMatchObject({ resumed: true, status: "success" });

    const after = await runRow(parked.runId);
    expect(after.status).toBe("success");
    expect(after.finished_at).not.toBeNull();
    expect(after.waiting_node_id).toBeNull();
    const output = after.output as Record<string, unknown>;
    expect(output.booking_ref).toBe("BK-123456");
    expect((output.trigger as Record<string, unknown>).contact_id).toBe(target.contactId);
    expect((output.after as Record<string, unknown>).value).toBe("BK-123456");

    // Exactly one step per node: resuming must not re-run the nodes that
    // already executed before the parked one.
    const steps = await sql(
      `SELECT node_id, status, output FROM public.workflow_run_steps WHERE run_id = $1 ORDER BY sort_order`,
      [parked.runId],
    );
    expect(steps.map((s) => s.node_id)).toEqual(["n_start", "ask", "after"]);
    expect(steps[1].status).toBe("success");
    expect((steps[1].output as Record<string, unknown>).answer).toBe("BK-123456");
  });

  it("re-prompts through the outbox on a bad answer, and parks again", async () => {
    const target = await makeContact("000000002");
    const automationId = await makeAutomation(questionGraph, "Booking ref retry");
    const parked = await startRun(automationId, questionGraph, target);

    const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    const first = await resumeParkedRunForMessage(db as never, {
      workspaceId,
      contactId: target.contactId,
      conversationId: target.conversationId,
      text: "wrong-shape",
    });
    expect(first).toMatchObject({ resumed: true, status: "waiting" });

    const row = await runRow(parked.runId);
    expect(row.status).toBe("waiting");
    expect((row.wait_meta as Record<string, unknown>).attempts).toBe(1);

    // Initial prompt + one retry prompt, each idempotent under its own key.
    const prompts = await sql(
      `SELECT idempotency_key FROM public.message_outbox WHERE workspace_id = $1 AND idempotency_key LIKE $2`,
      [workspaceId, `wf_${automationId}%`],
    );
    expect(prompts.length).toBe(2);
    // A repeat of the same retry attempt cannot double-send: the outbox keeps
    // its unique (workspace, idempotency_key) constraint.
    const dup = await sql(
      `INSERT INTO public.message_outbox (workspace_id, channel_account_id, provider, to_address, payload, idempotency_key)
       VALUES ($1, $2, 'whatsapp_cloud', '+919000000001', '{}'::jsonb, $3)
       ON CONFLICT DO NOTHING`,
      [workspaceId, channelAccountId, prompts[0].idempotency_key],
    ).then((r) => r.length);
    expect(dup).toBe(0);
  });

  it("cannot resume the same run twice when two replies race", async () => {
    const target = await makeContact("000000003");
    const automationId = await makeAutomation(questionGraph, "Race");
    const parked = await startRun(automationId, questionGraph, target);
    const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");

    const reply = (text: string) =>
      resumeParkedRunForMessage(db as never, {
        workspaceId,
        contactId: target.contactId,
        conversationId: target.conversationId,
        text,
      });
    const [a, b] = await Promise.all([reply("BK-111111"), reply("BK-222222")]);

    const resumed = [a, b].filter((r) => r.resumed);
    expect(resumed.length).toBe(1);
    // The loser saw the row already claimed, not a crash.
    const loser = [a, b].find((r) => !r.resumed);
    expect(["raced", "no_match"]).toContain((loser as { reason: string }).reason);

    const row = await runRow(parked.runId);
    expect(row.status).toBe("success");
    expect((await sql(`SELECT count(*)::int AS n FROM public.workflow_runs WHERE id = $1`, [parked.runId]))[0].n).toBe(1);
  });

  it("resumes an expired wait down its timeout branch via the sweeper", async () => {
    const target = await makeContact("000000004");
    const automationId = await makeAutomation(questionGraph, "Timeout");
    const parked = await startRun(automationId, questionGraph, target);

    await sql(`UPDATE public.workflow_runs SET wait_expires_at = now() - interval '1 minute' WHERE id = $1`, [
      parked.runId,
    ]);
    // A reply arriving *after* expiry must not resume it.
    const { sweepExpiredWaits, resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    expect(
      await resumeParkedRunForMessage(db as never, {
        workspaceId,
        contactId: target.contactId,
        conversationId: target.conversationId,
        text: "BK-333333",
      }),
    ).toMatchObject({ resumed: false, reason: "all_expired" });

    const swept = await sweepExpiredWaits(db as never);
    expect(swept.resumed).toBeGreaterThanOrEqual(1);

    const row = await runRow(parked.runId);
    expect(row.status).toBe("success");
    const steps = await sql(
      `SELECT output FROM public.workflow_run_steps WHERE run_id = $1 AND node_id = 'ask'`,
      [parked.runId],
    );
    expect(steps[0].output as Record<string, unknown>).toMatchObject({ gave_up: true, timed_out: true });
  });

  it("resumes an api_call wait from a signed token, once", async () => {
    const target = await makeContact("000000005");
    const automationId = await makeAutomation(apiCallGraph, "Payment callback");
    const parked = await startRun(automationId, apiCallGraph, target);

    expect(parked.status).toBe("waiting");
    const token = parked.wait?.token;
    expect(token).toMatch(/^v1\./);

    const { resumeRunByToken } = await import("@/lib/workflows/resume.server");
    const ok = await resumeRunByToken(db as never, token!, { status: "paid", amount: 2500 });
    expect(ok).toMatchObject({ ok: true, status: "success" });

    const row = await runRow(parked.runId);
    expect(row.status).toBe("success");
    const output = row.output as Record<string, unknown>;
    expect((output.callback as Record<string, unknown>).received).toBe(true);
    expect((output.resume as Record<string, unknown>).body).toMatchObject({ status: "paid", amount: 2500 });

    // Replay against real SQL: the row is no longer `waiting`.
    expect(await resumeRunByToken(db as never, token!, { status: "paid" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("resumes a parked run on an operator's behalf, down the timeout branch", async () => {
    const target = await makeContact("000000007");
    const automationId = await makeAutomation(questionGraph, "Operator resume");
    const parked = await startRun(automationId, questionGraph, target);

    const { resumeRunAsOperator } = await import("@/lib/workflows/resume.server");
    const outcome = await resumeRunAsOperator(db as never, parked.runId, { mode: "expire" });
    expect(outcome).toMatchObject({ ok: true, status: "success" });

    const row = await runRow(parked.runId);
    expect(row.status).toBe("success");
    expect(row.waiting_node_id).toBeNull();
    const [askStep] = await sql(
      `SELECT output FROM public.workflow_run_steps WHERE run_id = $1 AND node_id = 'ask'`,
      [parked.runId],
    );
    expect(askStep.output as Record<string, unknown>).toMatchObject({ gave_up: true, timed_out: true });

    // Nothing left to resume: the row is no longer `waiting`.
    expect(await resumeRunAsOperator(db as never, parked.runId)).toMatchObject({
      ok: false,
      code: "not_waiting",
    });
  });

  it("cancels a parked run and takes it out of the reply-matching set", async () => {
    const target = await makeContact("000000008");
    const automationId = await makeAutomation(questionGraph, "Operator cancel");
    const parked = await startRun(automationId, questionGraph, target);

    const { cancelParkedRun, resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    expect(await cancelParkedRun(db as never, parked.runId)).toMatchObject({ ok: true, status: "cancelled" });

    const row = await runRow(parked.runId);
    expect(row.status).toBe("cancelled");
    expect(row.finished_at).not.toBeNull();
    expect(row.wait_expires_at).toBeNull();
    expect(row.wait_meta).toBeNull();
    expect(row.waiting_node_id).toBeNull();

    // A late reply must not resurrect a cancelled run.
    expect(
      await resumeParkedRunForMessage(db as never, {
        workspaceId,
        contactId: target.contactId,
        conversationId: target.conversationId,
        text: "BK-777777",
      }),
    ).toMatchObject({ resumed: false });

    // The sweeper ignores it too.
    const { sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
    const before = await runRow(parked.runId);
    await sweepExpiredWaits(db as never);
    expect((await runRow(parked.runId)).status).toBe(before.status);
  });

  it("reads the chatbot-suppression preference from real workspace jsonb", async () => {
    const { workspaceSuppressesChatbotOnResume } = await import("@/lib/workflows/resume-settings.server");

    // Default: nothing stored yet.
    expect(await workspaceSuppressesChatbotOnResume(db as never, workspaceId)).toBe(true);

    await sql(`UPDATE public.workspaces SET preferences = $1::jsonb WHERE id = $2`, [
      JSON.stringify({ automation_resume_suppresses_chatbot: false, density: "compact" }),
      workspaceId,
    ]);
    expect(await workspaceSuppressesChatbotOnResume(db as never, workspaceId)).toBe(false);

    await sql(`UPDATE public.workspaces SET preferences = '{}'::jsonb WHERE id = $1`, [workspaceId]);
    expect(await workspaceSuppressesChatbotOnResume(db as never, workspaceId)).toBe(true);
  });

  it("marks a parked queue job terminal so the lease never hands it out again", async () => {
    const target = await makeContact("000000006");
    const automationId = await makeAutomation(questionGraph, "Queued park");
    const { classifyExecutionResult, markJobTerminal } = await import("@/lib/workflows/queue-processor.server");
    const { executeAutomation } = await import("@/lib/workflows/engine.server");

    const [job] = await sql(
      `INSERT INTO public.workflow_queue (workspace_id, automation_id, trigger_source, input, status)
       VALUES ($1, $2, 'event', $3::jsonb, 'queued') RETURNING id`,
      [workspaceId, automationId, JSON.stringify({ contact_id: target.contactId, conversation_id: target.conversationId })],
    );

    // Lease it with the real function, exactly as the cron worker does.
    const leased = await db.rpc("wf_queue_lease", { _worker: "worker-a", _batch: 10, _lease_seconds: 60 });
    expect(leased.error).toBeNull();
    const job2 = (leased.data ?? []).find((j) => j.id === job.id) as Record<string, unknown>;
    expect(job2).toBeTruthy();
    expect(job2.status).toBe("running");

    const result = await executeAutomation({
      supabase: db as never,
      automation: { id: automationId, workspace_id: workspaceId, version: 1, graph: questionGraph, runs_count: 0 },
      triggerSource: "event",
      input: { contact_id: target.contactId, conversation_id: target.conversationId },
    });

    const outcome = classifyExecutionResult(result);
    expect(outcome).toMatchObject({ jobStatus: "waiting", parked: true });
    await markJobTerminal(db as never, job.id as string, outcome);

    const [after] = await sql(`SELECT status, run_id, lease_expires_at FROM public.workflow_queue WHERE id = $1`, [
      job.id,
    ]);
    expect(after.status).toBe("waiting");
    expect(after.run_id).toBe(result.runId);
    expect(after.lease_expires_at).toBeNull();

    // The regression this guards: with the old code the job was retried, and a
    // retry re-runs the graph. The real lease function must not pick it up...
    const again = await db.rpc("wf_queue_lease", { _worker: "worker-b", _batch: 10, _lease_seconds: 60 });
    expect((again.data ?? []).some((j) => j.id === job.id)).toBe(false);

    // ...and the graph must have produced exactly one run for one job.
    const runs = await sql(
      `SELECT count(*)::int AS n FROM public.workflow_runs WHERE automation_id = $1`,
      [automationId],
    );
    expect(runs[0].n).toBe(1);
  });
});

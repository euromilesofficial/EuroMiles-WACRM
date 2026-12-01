import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkflowGraph } from "@/lib/workflows/types";
import { FakeDb } from "./support/fake-supabase";

/**
 * Suspend/resume, as redesigned after review:
 *   - `reply` / `question` waits carry **no token**; an inbound WhatsApp
 *     message resumes them, matched on (workspace, contact, conversation).
 *   - `api_call` waits get a stateless signed token and are the only kind
 *     reachable from the public resume endpoint.
 *
 * The fake client is in `./support/fake-supabase`; the same code paths run
 * against real Postgres in `tests/integration/workflow-waits.postgres.test.ts`.
 */

const AUTOMATION_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const CONTACT_ID = "33333333-3333-4333-8333-333333333333";
const CONVERSATION_ID = "44444444-4444-4444-8444-444444444444";
const SECRET = "test-secret-value-that-is-long-enough-0123456789";

/** trigger → ask_question → set_variable. */
function questionGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
      {
        id: "ask",
        type: "control.ask_question",
        position: { x: 1, y: 0 },
        config: {
          message: "What is your order number?",
          validation: "regex",
          pattern: "^ORD-\\d{6}$",
          max_retries: 2,
          timeout: 24,
          timeout_unit: "hours",
          output_variable: "order_number",
        },
      },
      {
        id: "after",
        type: "logic.set_variable",
        position: { x: 2, y: 0 },
        config: { name: "seen_answer", value: "{{order_number}}" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "ask" },
      { id: "e2", source: "ask", target: "after" },
    ],
  };
}

/** trigger → wait_for_api_call → set_variable. */
function apiCallGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
      {
        id: "callback",
        type: "control.wait_for_api_call",
        position: { x: 1, y: 0 },
        config: { label: "Salesforce sync", timeout: 2, timeout_unit: "hours" },
      },
      {
        id: "after",
        type: "logic.set_variable",
        position: { x: 2, y: 0 },
        config: { key: "payload_seen", value: "{{callback.received}}" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "callback" },
      { id: "e2", source: "callback", target: "after" },
    ],
  };
}

/** trigger → logic.wait_for_reply → set_variable. */
function replyGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
      {
        id: "wait",
        type: "logic.wait_for_reply",
        position: { x: 1, y: 0 },
        config: { timeout: 24, timeout_unit: "hours", prompt: "Still interested?" },
      },
      {
        id: "after",
        type: "logic.set_variable",
        position: { x: 2, y: 0 },
        config: { name: "replied", value: "{{wait.replied}}" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "wait" },
      { id: "e2", source: "wait", target: "after" },
    ],
  };
}

function seed(db: FakeDb, graph: WorkflowGraph) {
  db.rows("automations").push({
    id: AUTOMATION_ID,
    workspace_id: WORKSPACE_ID,
    graph,
    version: 1,
    runs_count: 0,
    status: "active",
    trigger_type: "trigger.contact.created",
  });
}

async function startRun(db: FakeDb, graph: WorkflowGraph) {
  const { executeAutomation } = await import("@/lib/workflows/engine.server");
  return executeAutomation({
    supabase: db as never,
    automation: {
      id: AUTOMATION_ID,
      workspace_id: WORKSPACE_ID,
      version: 1,
      graph,
      runs_count: 0,
    },
    triggerSource: "event",
    input: {
      contact_id: CONTACT_ID,
      conversation_id: CONVERSATION_ID,
      contact: { id: CONTACT_ID },
      text: "hello",
    },
    dryRun: true, // never touch message_outbox in unit tests
  });
}

describe("suspend/resume primitive", () => {
  let db: FakeDb;

  beforeEach(() => {
    process.env.WORKFLOW_RESUME_HMAC_SECRET = SECRET;
    db = new FakeDb();
    vi.resetModules();
  });

  describe("parking", () => {
    it("parks a question run without minting a token, and records who it waits on", async () => {
      const graph = questionGraph();
      seed(db, graph);
      const result = await startRun(db, graph);

      expect(result.status).toBe("waiting");
      expect(result.wait).toMatchObject({ nodeId: "ask", kind: "question", token: null, resumePath: null });
      expect(result.wait?.expiresAt).toBeTruthy();

      const run = db.rows("workflow_runs")[0];
      expect(run.status).toBe("waiting");
      expect(run.waiting_node_id).toBe("ask");
      expect(run.wait_kind).toBe("question");
      // Whoever replies has to be matched to this run without a token.
      expect(run.contact_id).toBe(CONTACT_ID);
      expect(run.conversation_id).toBe(CONVERSATION_ID);
      expect(run.finished_at).toBeUndefined();
      // No secret material of any kind is stored on the row.
      expect(Object.keys(run).some((k) => k.includes("token"))).toBe(false);

      const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
      expect(askStep?.status).toBe("skipped");
    });

    it("mints a resumable URL for api_call waits only", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      const result = await startRun(db, graph);

      expect(result.status).toBe("waiting");
      expect(result.wait?.kind).toBe("api_call");
      expect(result.wait?.token).toMatch(/^v1\./);
      expect(result.wait?.resumePath).toBe(`/api/public/workflows/resume/${result.wait?.token}`);
      // Nothing is persisted: the token is self-describing.
      expect(db.rows("workflow_runs")[0].wait_kind).toBe("api_call");
      expect(Object.keys(db.rows("workflow_runs")[0]).some((k) => k.includes("token"))).toBe(false);
    });
  });

  describe("inbound message resume", () => {
    it("resumes the parked run from the replying contact's message", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeParkedRunForMessage(db as never, {
        workspaceId: WORKSPACE_ID,
        contactId: CONTACT_ID,
        conversationId: CONVERSATION_ID,
        text: "ORD-123456",
      });

      expect(outcome).toMatchObject({ resumed: true });
      const run = db.rows("workflow_runs")[0];
      expect(run.status).toBe("success");

      const output = run.output as Record<string, unknown>;
      // Trigger payload survived the park/resume cycle…
      expect((output.trigger as Record<string, unknown>).contact_id).toBe(CONTACT_ID);
      // …the reply is exposed as `resume.body`…
      expect((output.resume as Record<string, unknown>).body).toMatchObject({ text: "ORD-123456" });
      // …and the validated answer landed in the configured variable, which the
      // node after the wait could interpolate.
      expect(output.order_number).toBe("ORD-123456");
      expect((output.after as Record<string, unknown>).value).toBe("ORD-123456");

      const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
      expect(askStep?.status).toBe("success");
      expect(askStep?.output).toMatchObject({ attempts: 1, gave_up: false });

      // Exactly one step per node: resuming must not re-run the trigger (or any
      // other node that already executed) — those may have had side effects.
      expect(db.rows("workflow_run_steps").map((s) => s.node_id)).toEqual(["n_start", "ask", "after"]);
    });

    it("does not re-run nodes that executed before the parked one", async () => {
      // `logic.set_variable` stands in for any side-effecting node: the point
      // is that its step row is created once, at park time, and never again.
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);
      const stepsAfterPark = db.rows("workflow_run_steps").length;
      expect(stepsAfterPark).toBe(2); // trigger + the parked node

      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      await resumeParkedRunForMessage(db as never, {
        workspaceId: WORKSPACE_ID,
        contactId: CONTACT_ID,
        conversationId: CONVERSATION_ID,
        text: "ORD-123456",
      });

      const steps = db.rows("workflow_run_steps");
      expect(steps.map((s) => s.node_id)).toEqual(["n_start", "ask", "after"]);
      // The trigger step was not rewritten by the resumed pass.
      expect(steps.filter((s) => s.node_id === "n_start")).toHaveLength(1);
    });

    it("ignores messages from a different contact", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeParkedRunForMessage(db as never, {
        workspaceId: WORKSPACE_ID,
        contactId: "99999999-9999-4999-8999-999999999999",
        conversationId: CONVERSATION_ID,
        text: "ORD-123456",
      });

      expect(outcome).toMatchObject({ resumed: false, reason: "no_match" });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });

    it("ignores a message from the same contact in a different thread", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeParkedRunForMessage(db as never, {
        workspaceId: WORKSPACE_ID,
        contactId: CONTACT_ID,
        conversationId: "55555555-5555-4555-8555-555555555555",
        text: "ORD-123456",
      });

      expect(outcome).toMatchObject({ resumed: false, reason: "no_match" });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });

    it("re-prompts on an invalid answer and resumes again on the next message", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);
      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      const send = (text: string) =>
        resumeParkedRunForMessage(db as never, {
          workspaceId: WORKSPACE_ID,
          contactId: CONTACT_ID,
          conversationId: CONVERSATION_ID,
          text,
        });

      const first = await send("nope");
      expect(first).toMatchObject({ resumed: true, status: "waiting" });
      expect(db.rows("workflow_runs")[0].wait_meta).toMatchObject({ attempts: 1 });

      const second = await send("still-wrong");
      expect(second).toMatchObject({ resumed: true, status: "waiting" });

      // Third wrong answer exhausts max_retries = 2 and lets the graph continue.
      const third = await send("wrong-again");
      expect(third).toMatchObject({ resumed: true, status: "success" });
      const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
      expect(askStep?.output).toMatchObject({ gave_up: true, attempts: 3, reason: "pattern_mismatch" });
    });

    it("does not resume an expired wait from a message (the sweeper owns it)", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);
      db.rows("workflow_runs")[0].wait_expires_at = new Date(Date.now() - 60_000).toISOString();

      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeParkedRunForMessage(db as never, {
        workspaceId: WORKSPACE_ID,
        contactId: CONTACT_ID,
        conversationId: CONVERSATION_ID,
        text: "ORD-123456",
      });

      expect(outcome).toMatchObject({ resumed: false, reason: "all_expired" });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });
  });

  describe("timeout sweeper", () => {
    it("resumes an expired wait down its `timed_out` branch", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);
      db.rows("workflow_runs")[0].wait_expires_at = new Date(Date.now() - 60_000).toISOString();

      const { sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
      const swept = await sweepExpiredWaits(db as never);

      expect(swept).toMatchObject({ scanned: 1, resumed: 1, failed: 0 });
      expect(db.rows("workflow_runs")[0].status).toBe("success");
      const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
      expect(askStep?.output).toMatchObject({ gave_up: true, timed_out: true });
    });

    it("leaves waits that have not expired alone", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
      expect(await sweepExpiredWaits(db as never)).toMatchObject({ scanned: 0, resumed: 0 });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });
  });

  describe("external callback resume (api_call)", () => {
    it("resumes from a signed token exactly once", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      const started = await startRun(db, graph);
      const token = started.wait!.token!;

      const { resumeRunByToken } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeRunByToken(db as never, token, { status: "won", value: 42 });

      expect(outcome).toMatchObject({ ok: true, status: "success" });
      const run = db.rows("workflow_runs")[0];
      expect(run.status).toBe("success");
      const output = run.output as Record<string, unknown>;
      expect((output.resume as Record<string, unknown>).body).toMatchObject({ status: "won" });
      expect((output.callback as Record<string, unknown>).received).toBe(true);

      // Replay: the run is no longer waiting, so the same token is useless.
      expect(await resumeRunByToken(db as never, token, { status: "won" })).toMatchObject({
        ok: false,
        code: "not_found",
      });
    });

    it("rejects malformed and forged tokens before touching the database", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      const started = await startRun(db, graph);
      const token = started.wait!.token!;
      const [version, segment, signature] = token.split(".");
      const { resumeRunByToken } = await import("@/lib/workflows/resume.server");

      expect(await resumeRunByToken(db as never, "short", {})).toMatchObject({
        ok: false,
        code: "invalid_token",
      });
      // Tampered claims with the original signature.
      const forgedClaims = Buffer.from(JSON.stringify({ run: AUTOMATION_ID, kind: "api_call", exp: 9_999_999_999 })).toString("base64url");
      expect(await resumeRunByToken(db as never, `${version}.${forgedClaims}.${signature}`, {})).toMatchObject({
        ok: false,
        code: "invalid_token",
      });
      // Right shape, wrong signature.
      expect(await resumeRunByToken(db as never, `${version}.${segment}.${"a".repeat(43)}`, {})).toMatchObject({
        ok: false,
        code: "invalid_token",
      });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });

    it("rejects an expired token", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      const started = await startRun(db, graph);
      const { signWaitToken } = await import("@/lib/workflows/wait.server");
      const { resumeRunByToken } = await import("@/lib/workflows/resume.server");

      const expired = signWaitToken(
        { run: started.runId, kind: "api_call", exp: Math.floor(Date.now() / 1000) - 10 },
        SECRET,
      );
      expect(await resumeRunByToken(db as never, expired, {})).toMatchObject({ ok: false, code: "expired" });
    });

    it("cannot resume a `question` wait, even with a validly signed token", async () => {
      const graph = questionGraph();
      seed(db, graph);
      const started = await startRun(db, graph);
      const { signWaitToken } = await import("@/lib/workflows/wait.server");
      const { resumeRunByToken } = await import("@/lib/workflows/resume.server");

      const token = signWaitToken(
        { run: started.runId, kind: "api_call", exp: Math.floor(Date.now() / 1000) + 600 },
        SECRET,
      );
      expect(await resumeRunByToken(db as never, token, { answer: "ORD-123456" })).toMatchObject({
        ok: false,
        code: "not_found",
      });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });

    it("fails loudly, not silently, when the signing secret is missing", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      const started = await startRun(db, graph);
      delete process.env.WORKFLOW_RESUME_HMAC_SECRET;

      const { resumeRunByToken } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeRunByToken(db as never, started.wait!.token!, {});
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) expect(outcome.message).toContain("WORKFLOW_RESUME_HMAC_SECRET");
    });
  });

  describe("operator intervention", () => {
    it("resumes on an operator's behalf down the timeout branch", async () => {
      const graph = questionGraph();
      seed(db, graph);
      const parked = await startRun(db, graph);

      const { resumeRunAsOperator } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeRunAsOperator(db as never, parked.runId, { mode: "expire" });

      expect(outcome).toMatchObject({ ok: true, status: "success" });
      const run = db.rows("workflow_runs")[0];
      expect(run.status).toBe("success");
      // The operator cannot answer for the customer: the node takes its
      // timeout branch rather than pretending an answer arrived.
      const askStep = db.rows("workflow_run_steps").find((s) => s.node_id === "ask");
      expect(askStep?.output).toMatchObject({ gave_up: true, timed_out: true });
      expect((run.output as Record<string, unknown>).booking_ref ?? undefined).toBeUndefined();
    });

    it("can continue a `reply` wait with a manual payload", async () => {
      const graph = replyGraph();
      seed(db, graph);
      const parked = await startRun(db, graph);

      const { resumeRunAsOperator } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeRunAsOperator(db as never, parked.runId, { mode: "continue" });
      expect(outcome).toMatchObject({ ok: true, status: "success" });
      const output = db.rows("workflow_runs")[0].output as Record<string, unknown>;
      expect((output.resume as Record<string, unknown>).body).toMatchObject({ manual: true });
      // No text was supplied, so the node honestly reports "not replied".
      expect((output.wait as Record<string, unknown>).replied).toBe(false);
    });

    it("re-parks a `question` wait in `continue` mode, which is why the UI does not offer it", async () => {
      // An empty manual body fails validation, so the node re-prompts and parks
      // again. Documented rather than hidden: the monitoring UI only exposes
      // `mode: "expire"`, and this test pins that reason.
      const graph = questionGraph();
      seed(db, graph);
      const parked = await startRun(db, graph);

      const { resumeRunAsOperator } = await import("@/lib/workflows/resume.server");
      const outcome = await resumeRunAsOperator(db as never, parked.runId, { mode: "continue" });
      expect(outcome).toMatchObject({ ok: true, status: "waiting" });
      expect(db.rows("workflow_runs")[0].status).toBe("waiting");
    });

    it("refuses to resume a run that is not waiting", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);
      db.rows("workflow_runs")[0].status = "success";

      const { resumeRunAsOperator } = await import("@/lib/workflows/resume.server");
      expect(await resumeRunAsOperator(db as never, db.rows("workflow_runs")[0].id as string)).toMatchObject({
        ok: false,
        code: "not_waiting",
      });
    });

    it("cancels a parked run and clears the wait", async () => {
      const graph = questionGraph();
      seed(db, graph);
      const parked = await startRun(db, graph);

      const { cancelParkedRun } = await import("@/lib/workflows/resume.server");
      expect(await cancelParkedRun(db as never, parked.runId)).toMatchObject({ ok: true, status: "cancelled" });

      const run = db.rows("workflow_runs")[0];
      expect(run.status).toBe("cancelled");
      expect(run.waiting_node_id).toBeNull();
      expect(run.wait_kind).toBeNull();
      expect(run.wait_expires_at).toBeNull();
      expect(run.wait_meta).toBeNull();
      expect(run.finished_at).toBeTruthy();

      // A cancelled run is no longer a resume candidate for a reply…
      const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
      expect(
        await resumeParkedRunForMessage(db as never, {
          workspaceId: WORKSPACE_ID,
          contactId: CONTACT_ID,
          conversationId: CONVERSATION_ID,
          text: "ORD-123456",
        }),
      ).toMatchObject({ resumed: false, reason: "no_match" });

      // …and cancelling twice is reported, not silently ignored.
      expect(await cancelParkedRun(db as never, parked.runId)).toMatchObject({
        ok: false,
        code: "not_waiting",
      });
    });
  });

  describe("callback URL minting", () => {
    it("re-mints a working URL for an existing api_call wait", async () => {
      const graph = apiCallGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { mintResumePathForRun, resumeRunByToken } = await import("@/lib/workflows/resume.server");
      const minted = await mintResumePathForRun(db as never, db.rows("workflow_runs")[0].id as string);
      expect(minted.ok).toBe(true);
      if (!minted.ok) return;

      // A freshly minted token resumes the run just as the original did.
      const token = decodeURIComponent(minted.path.split("/").pop()!);
      expect(await resumeRunByToken(db as never, token, { replayed: true })).toMatchObject({ ok: true });
    });

    it("refuses to mint for a question wait", async () => {
      const graph = questionGraph();
      seed(db, graph);
      await startRun(db, graph);

      const { mintResumePathForRun } = await import("@/lib/workflows/resume.server");
      expect(await mintResumePathForRun(db as never, db.rows("workflow_runs")[0].id as string)).toMatchObject({
        ok: false,
        code: "wrong_kind",
      });
    });
  });
});

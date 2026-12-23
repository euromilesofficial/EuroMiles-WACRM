/**
 * Resume driver for parked workflow runs.
 *
 * Three entry points, one execution path:
 *   - `resumeParkedRunForMessage()` — an inbound WhatsApp message. Matched on
 *     (workspace, contact, conversation) against runs parked on `reply` or
 *     `question`. No token: the message arrives through the authenticated
 *     webhook path that already knows who sent it.
 *   - `resumeRunByToken()`  — public `POST /api/public/workflows/resume/{token}`,
 *     for `api_call` waits whose caller is genuinely external. Tokens are
 *     stateless HMACs, so nothing secret is stored.
 *   - `sweepExpiredWaits()` — cron `POST /api/public/hooks/workflow-waits`,
 *     which resumes overdue runs down their "timed out" branch.
 *
 * Every path claims the run row first (status `waiting` → `running`, wait
 * columns cleared) and only executes if the claim won, so a replayed token, a
 * double webhook delivery, or a race between a reply and the sweeper cannot
 * execute a run twice.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { WorkflowGraph } from "./types";
import type { ExecuteResult, SupabaseLike } from "./engine.server";
import { isWaitExpired, verifyWaitToken } from "./wait.server";

export type ResumeOutcome =
  | { ok: true; runId: string; status: string; result: ExecuteResult }
  | { ok: false; code: "not_found" | "expired" | "already_resumed" | "invalid_token" | "failed"; message: string };

type WaitingRunRow = {
  id: string;
  workspace_id: string;
  automation_id: string;
  version: number | null;
  status: string;
  output: Record<string, unknown> | null;
  waiting_node_id: string | null;
  wait_kind?: string | null;
  wait_expires_at: string | null;
  wait_meta: Record<string, unknown> | null;
  contact_id?: string | null;
  conversation_id?: string | null;
  runs_count?: number | null;
};

/** Columns every resume path needs; kept in one place so they cannot drift. */
const WAIT_COLUMNS =
  "id, workspace_id, automation_id, version, status, output, waiting_node_id, wait_kind, wait_expires_at, wait_meta, contact_id, conversation_id";

/**
 * Snapshot of a waiting row taken **before** claiming it.
 *
 * Claiming nulls `waiting_node_id` / `wait_kind` / `wait_expires_at` /
 * `wait_meta` (and some clients return live row objects), so the resume path
 * must not read those fields off the row after the claim — it would re-enter
 * the graph at index 0 and park again.
 */
function snapshotWaitingRun(row: WaitingRunRow): WaitingRunRow {
  return { ...row, wait_meta: row.wait_meta ? { ...row.wait_meta } : null, output: row.output };
}

/**
 * Atomically take a parked run out of `waiting`. Returns false when another
 * path won the race (reply vs. sweeper vs. replayed token).
 */
async function claimRun(
  supabase: SupabaseLike,
  run: WaitingRunRow,
): Promise<boolean> {
  const { data } = await sbAny(supabase)
    .from("workflow_runs")
    .update({
      status: "running",
      waiting_node_id: null,
      wait_kind: null,
      wait_expires_at: null,
      wait_meta: null,
    })
    .eq("id", run.id)
    .eq("status", "waiting")
    .select("id");
  return Array.isArray(data) ? data.length > 0 : !!data;
}

async function loadAutomation(supabase: SupabaseLike, automationId: string) {
  const { data, error } = await sbAny(supabase)
    .from("automations")
    .select("id, workspace_id, graph, version, runs_count")
    .eq("id", automationId)
    .single();
  if (error || !data) throw new Error(`Automation not found: ${error?.message ?? automationId}`);
  return data as {
    id: string;
    workspace_id: string;
    graph: WorkflowGraph | null;
    version: number | null;
    runs_count: number | null;
  };
}

async function resumeClaimedRun(
  supabase: SupabaseLike,
  run: WaitingRunRow,
  payload: { body?: Record<string, unknown>; timed_out?: boolean },
): Promise<ExecuteResult> {
  const automation = await loadAutomation(supabase, run.automation_id);
  const meta = (run.wait_meta ?? {}) as { stepId?: string | null; fromIndex?: number };
  const { executeAutomation } = await import("./engine.server");

  return executeAutomation({
    supabase,
    automation: {
      id: automation.id,
      workspace_id: automation.workspace_id,
      version: automation.version,
      graph: (automation.graph ?? { nodes: [], edges: [] }) as WorkflowGraph,
      runs_count: automation.runs_count,
    },
    triggerSource: "resume",
    input: { body: payload.body ?? {}, timed_out: payload.timed_out === true },
    resume: {
      runId: run.id,
      fromIndex: Number(meta.fromIndex ?? 0),
      variables: (run.output ?? {}) as Record<string, unknown>,
      stepId: meta.stepId ?? null,
      waitMeta: run.wait_meta ?? {},
    },
  });
}

/** Marks a run failed after a resume blew up, so it cannot stay stuck in `running`. */
async function failRun(supabase: SupabaseLike, runId: string, message: string): Promise<void> {
  await sbAny(supabase)
    .from("workflow_runs")
    .update({
      status: "failed",
      error: { message },
      finished_at: new Date().toISOString(),
      waiting_node_id: null,
      wait_kind: null,
      wait_expires_at: null,
      wait_meta: null,
    })
    .eq("id", runId);
}

/* ─────────────────── Inbound message → parked `reply` / `question` ─────────── */

/** Wait kinds an inbound WhatsApp message is allowed to resume. */
const MESSAGE_RESUMABLE_KINDS = ["reply", "question"];

export type InboundResumeInput = {
  workspaceId: string;
  contactId: string;
  conversationId: string | null;
  text: string;
  /** Injected for determinism in tests. */
  now?: Date;
};

export type InboundResumeResult =
  | { resumed: true; runId: string; status: string }
  | { resumed: false; reason: "no_contact" | "no_match" | "all_expired" | "raced" | "failed"; runId?: string };

/**
 * Resumes the parked run a customer's reply belongs to.
 *
 * A contact can legitimately have more than one run parked (two automations
 * both asking something). We resume the one whose wait expires **soonest**
 * — oldest deadline first — so a chatty contact cannot starve an earlier
 * automation by keeping a newer one alive. Runs parked with a *different*
 * conversation id are skipped: the answer belongs to the thread it was sent
 * in, and cross-thread answers are a bug, not a feature.
 */
export async function resumeParkedRunForMessage(
  supabase: SupabaseLike,
  input: InboundResumeInput,
): Promise<InboundResumeResult> {
  const contactId = String(input.contactId ?? "").trim();
  const text = String(input.text ?? "").trim();
  if (!contactId) return { resumed: false, reason: "no_contact" };
  if (!input.workspaceId || !text) return { resumed: false, reason: "no_match" };

  const now = input.now ?? new Date();

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(WAIT_COLUMNS)
    .eq("workspace_id", input.workspaceId)
    .eq("contact_id", contactId)
    .eq("status", "waiting")
    .in("wait_kind", MESSAGE_RESUMABLE_KINDS)
    .order("wait_expires_at", { ascending: true })
    .limit(5);

  if (error) return { resumed: false, reason: "failed" };
  const candidates = ((data ?? []) as WaitingRunRow[]).filter(
    (run) => !input.conversationId || !run.conversation_id || run.conversation_id === input.conversationId,
  );
  if (candidates.length === 0) return { resumed: false, reason: "no_match" };

  const live = candidates.filter((run) => !isWaitExpired(run.wait_expires_at, now));
  if (live.length === 0) return { resumed: false, reason: "all_expired" };

  let raced = false;
  for (const candidate of live) {
    const run = snapshotWaitingRun(candidate);
    if (!(await claimRun(supabase, run))) {
      raced = true;
      continue;
    }
    try {
      const result = await resumeClaimedRun(supabase, run, {
        body: { text, message: text, message_type: "text" },
        timed_out: false,
      });
      return { resumed: true, runId: run.id, status: result.status };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await failRun(supabase, run.id, message);
      return { resumed: false, reason: "failed", runId: run.id };
    }
  }

  return { resumed: false, reason: raced ? "raced" : "no_match" };
}

/* ─────────────────────── External callback → `api_call` ───────────────────── */

/**
 * Resume a run from a stateless signed token presented by an external caller.
 *
 * The token carries the run id, so the lookup is by primary key: a wrong or
 * forged token cannot be used to probe for runs, because signature
 * verification happens before any database access.
 */
export async function resumeRunByToken(
  supabase: SupabaseLike,
  token: string,
  body: Record<string, unknown>,
  options: { now?: Date; secret?: string } = {},
): Promise<ResumeOutcome> {
  const verdict = verifyWaitToken(token, options);
  if (!verdict.ok) {
    if (verdict.reason === "expired") {
      return { ok: false, code: "expired", message: "This wait has expired" };
    }
    if (verdict.reason === "no_secret") {
      return {
        ok: false,
        code: "failed",
        message: "Resume tokens are not configured (WORKFLOW_RESUME_HMAC_SECRET)",
      };
    }
    return { ok: false, code: "invalid_token", message: "Malformed resume token" };
  }

  const { claims } = verdict;
  const now = options.now ?? new Date();

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(WAIT_COLUMNS)
    .eq("id", claims.run)
    // Only `api_call` runs are resumable from outside; a token minted for one
    // kind must never unlock another, even if the signature is valid.
    .eq("wait_kind", "api_call")
    .eq("status", "waiting")
    .maybeSingle();

  if (error) return { ok: false, code: "failed", message: error.message };
  if (!data) return { ok: false, code: "not_found", message: "No waiting run for this token" };

  const run = snapshotWaitingRun(data as WaitingRunRow);
  if (isWaitExpired(run.wait_expires_at, now)) {
    return { ok: false, code: "expired", message: "This wait has expired" };
  }
  if (!(await claimRun(supabase, run))) {
    return { ok: false, code: "already_resumed", message: "This run is no longer waiting" };
  }

  try {
    const result = await resumeClaimedRun(supabase, run, { body, timed_out: false });
    return { ok: true, runId: run.id, status: result.status, result };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failRun(supabase, run.id, message);
    return { ok: false, code: "failed", message };
  }
}

/** Mints a fresh callback path for an existing `api_call` wait (UI "copy URL"). */
export async function mintResumePathForRun(
  supabase: SupabaseLike,
  runId: string,
  options: { secret?: string } = {},
): Promise<{ ok: true; path: string; expiresAt: string } | { ok: false; code: "not_found" | "wrong_kind" | "failed"; message: string }> {
  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select("id, status, wait_kind, wait_expires_at")
    .eq("id", runId)
    .maybeSingle();
  if (error) return { ok: false, code: "failed", message: error.message };
  if (!data) return { ok: false, code: "not_found", message: "Run not found" };
  const row = data as { status: string; wait_kind: string | null; wait_expires_at: string | null };
  if (row.status !== "waiting" || row.wait_kind !== "api_call" || !row.wait_expires_at) {
    return { ok: false, code: "wrong_kind", message: "Run is not waiting for an API callback" };
  }
  if (isWaitExpired(row.wait_expires_at)) {
    return { ok: false, code: "not_found", message: "This wait has expired" };
  }
  try {
    const { signWaitToken, waitResumePath } = await import("./wait.server");
    const token = signWaitToken(
      {
        run: runId,
        kind: "api_call",
        exp: Math.floor(Date.parse(row.wait_expires_at) / 1000),
      },
      options.secret,
    );
    return { ok: true, path: waitResumePath(token), expiresAt: row.wait_expires_at };
  } catch (err) {
    return { ok: false, code: "failed", message: err instanceof Error ? err.message : String(err) };
  }
}

/* ──────────────────────── Operator intervention (admin) ───────────────────── */

export type OperatorResumeMode = "expire" | "continue";

export type OperatorOutcome =
  | { ok: true; runId: string; status: string }
  | { ok: false; code: "not_found" | "not_waiting" | "failed"; message: string };

/**
 * Resumes a parked run on an operator's behalf.
 *
 * `mode: "expire"` (the default, and the only mode the UI exposes) ends the
 * wait down its **timeout branch** — the same path the sweeper takes. That is
 * deliberate: an operator cannot invent the customer's reply, and forwarding an
 * empty answer through `control.ask_question` would fail validation and send
 * the customer another re-prompt. "Stop waiting and continue" is the honest
 * intervention available here.
 *
 * `mode: "continue"` exists for callers that *do* have a payload (e.g. an
 * internal tool replaying a real API response through the public endpoint
 * instead). It is not offered in the monitoring UI.
 */
export async function resumeRunAsOperator(
  supabase: SupabaseLike,
  runId: string,
  options: { mode?: OperatorResumeMode; now?: Date } = {},
): Promise<OperatorOutcome> {
  const id = String(runId ?? "").trim();
  if (!id) return { ok: false, code: "not_found", message: "Run not found" };

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(WAIT_COLUMNS)
    .eq("id", id)
    .eq("status", "waiting")
    .maybeSingle();
  if (error) return { ok: false, code: "failed", message: error.message };
  if (!data) return { ok: false, code: "not_waiting", message: "This run is not waiting" };

  const run = snapshotWaitingRun(data as WaitingRunRow);
  if (!(await claimRun(supabase, run))) {
    return { ok: false, code: "not_waiting", message: "This run is no longer waiting" };
  }

  const timedOut = (options.mode ?? "expire") === "expire";
  try {
    const result = await resumeClaimedRun(supabase, run, {
      body: { manual: true, operator: true },
      timed_out: timedOut,
    });
    return { ok: true, runId: run.id, status: result.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failRun(supabase, run.id, message);
    return { ok: false, code: "failed", message };
  }
}

/**
 * Cancels a parked run: clears the wait, marks it `cancelled`.
 *
 * Deliberately refuses finished runs — cancelling a completed run would rewrite
 * history. Returns `not_waiting` so the UI can refresh instead of pretending.
 */
export async function cancelParkedRun(
  supabase: SupabaseLike,
  runId: string,
  options: { now?: Date } = {},
): Promise<OperatorOutcome> {
  const id = String(runId ?? "").trim();
  if (!id) return { ok: false, code: "not_found", message: "Run not found" };
  const now = options.now ?? new Date();

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .update({
      status: "cancelled",
      finished_at: now.toISOString(),
      error: { message: "Cancelled by operator while parked" },
      waiting_node_id: null,
      wait_kind: null,
      wait_expires_at: null,
      wait_meta: null,
    })
    .eq("id", id)
    .eq("status", "waiting")
    .select("id");

  if (error) return { ok: false, code: "failed", message: error.message };
  const updated = Array.isArray(data) ? data.length : data ? 1 : 0;
  if (updated === 0) return { ok: false, code: "not_waiting", message: "This run is not waiting" };
  return { ok: true, runId: id, status: "cancelled" };
}

/* ───────────────────────────── Timeout sweeper ────────────────────────────── */

export type SweepResult = {
  scanned: number;
  resumed: number;
  failed: number;
  skipped: number;
};

/**
 * Resume every run whose wait has expired, with `timed_out: true` so the
 * suspended node takes its fallback branch (`replied: false`, `gave_up: true`,
 * `received: false` …). `now` is injectable so the expiry path is testable
 * without waiting a day.
 */
export async function sweepExpiredWaits(
  supabase: SupabaseLike,
  options: { now?: Date; batch?: number } = {},
): Promise<SweepResult> {
  const now = options.now ?? new Date();
  const batch = Math.min(100, Math.max(1, options.batch ?? 25));

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(WAIT_COLUMNS)
    .eq("status", "waiting")
    .lte("wait_expires_at", now.toISOString())
    .limit(batch);

  if (error) throw new Error(`Sweep query failed: ${error.message}`);

  const result: SweepResult = { scanned: (data ?? []).length, resumed: 0, failed: 0, skipped: 0 };

  for (const candidate of (data ?? []) as WaitingRunRow[]) {
    const row = snapshotWaitingRun(candidate);
    if (!(await claimRun(supabase, row))) {
      result.skipped++;
      continue;
    }
    try {
      await resumeClaimedRun(supabase, row, { body: {}, timed_out: true });
      result.resumed++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      result.failed++;
      await failRun(supabase, row.id, message);
    }
  }

  return result;
}

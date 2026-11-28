/**
 * Resume driver for parked workflow runs.
 *
 * Two entry points, one code path:
 *   - `resumeRunByToken()`  — public `POST /api/public/workflows/resume/{token}`
 *   - `sweepExpiredWaits()` — cron `POST /api/public/hooks/workflow-waits`,
 *     which resumes overdue runs down their "timed out" branch.
 *
 * Both claim the run row atomically-ish first (status `waiting` → `running`,
 * token cleared) so a replayed or racing resume cannot execute twice. Anything
 * that fails the claim is reported as `already_resumed`.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { WorkflowGraph } from "./types";
import type { ExecuteResult, SupabaseLike } from "./engine.server";
import { hashWaitToken, isWaitExpired } from "./wait.server";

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
  wait_expires_at: string | null;
  wait_meta: Record<string, unknown> | null;
  runs_count?: number | null;
};

async function claimRun(
  supabase: SupabaseLike,
  run: WaitingRunRow,
): Promise<boolean> {
  const { data } = await sbAny(supabase)
    .from("workflow_runs")
    .update({ status: "running", wait_token_hash: null })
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

/** Resume a run from a plaintext wait token presented by an external caller. */
export async function resumeRunByToken(
  supabase: SupabaseLike,
  token: string,
  body: Record<string, unknown>,
): Promise<ResumeOutcome> {
  const clean = String(token ?? "").trim();
  // 32 random bytes base64url = 43 chars; reject obvious junk before hitting the DB.
  if (clean.length < 32 || clean.length > 128) {
    return { ok: false, code: "invalid_token", message: "Malformed resume token" };
  }

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(
      "id, workspace_id, automation_id, version, status, output, waiting_node_id, wait_expires_at, wait_meta",
    )
    .eq("wait_token_hash", hashWaitToken(clean))
    .eq("status", "waiting")
    .maybeSingle();

  if (error) return { ok: false, code: "failed", message: error.message };
  if (!data) return { ok: false, code: "not_found", message: "No waiting run for this token" };

  const run = data as WaitingRunRow;
  if (isWaitExpired(run.wait_expires_at)) {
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
    await sbAny(supabase)
      .from("workflow_runs")
      .update({ status: "failed", error: { message }, finished_at: new Date().toISOString() })
      .eq("id", run.id);
    return { ok: false, code: "failed", message };
  }
}

export type SweepResult = {
  scanned: number;
  resumed: number;
  failed: number;
  skipped: number;
};

/**
 * Resume every run whose wait has expired, with `timed_out: true` so the
 * suspended node takes its fallback branch (`replied: false`, `gave_up: true`,
 * `received: false` …).
 */
export async function sweepExpiredWaits(
  supabase: SupabaseLike,
  options: { now?: Date; batch?: number } = {},
): Promise<SweepResult> {
  const now = options.now ?? new Date();
  const batch = Math.min(100, Math.max(1, options.batch ?? 25));

  const { data, error } = await sbAny(supabase)
    .from("workflow_runs")
    .select(
      "id, workspace_id, automation_id, version, status, output, waiting_node_id, wait_expires_at, wait_meta",
    )
    .eq("status", "waiting")
    .lte("wait_expires_at", now.toISOString())
    .limit(batch);

  if (error) throw new Error(`Sweep query failed: ${error.message}`);

  const result: SweepResult = { scanned: (data ?? []).length, resumed: 0, failed: 0, skipped: 0 };

  for (const row of (data ?? []) as WaitingRunRow[]) {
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
      await sbAny(supabase)
        .from("workflow_runs")
        .update({ status: "failed", error: { message }, finished_at: new Date().toISOString() })
        .eq("id", row.id);
    }
  }

  return result;
}

/**
 * Queue-worker outcome handling, split out of the cron route so it can be
 * unit-tested without HTTP.
 *
 * The bug this module exists to prevent: `executeAutomation` returns
 * `status: "waiting"` when a run parks on a suspend node. Treating anything
 * other than `"success"` as a failure made the worker retry the job on its
 * exponential backoff — and a retry re-runs `executeAutomation` from scratch,
 * creating a *second* run row, a second prompt to the customer, and a second
 * parked wait, up to `max_attempts` times (default 5).
 *
 * A parked run is a completed unit of work for the queue: the graph is now
 * waiting on an external event, which the resume paths deliver. The job is
 * therefore terminal — recorded as `waiting` with its `run_id` so operators can
 * see it, but never re-leased (the lease function only picks up `queued` and
 * stale `running` rows).
 */
import type { ExecuteResult, SupabaseLike } from "./engine.server";
import { sbAny } from "@/lib/supabase/untyped";

export type QueueJobStatus = "success" | "waiting";

export type QueueOutcome = {
  /** Status written to `workflow_queue.status`. */
  jobStatus: QueueJobStatus;
  /** Run the job produced (always present for a terminal outcome). */
  runId: string;
  /** True when the run parked and will be resumed later. */
  parked: boolean;
};

/**
 * Classifies an execution result. Anything not terminal throws, which is what
 * the caller's retry/dead-letter path is for — but `waiting` is terminal.
 */
export function classifyExecutionResult(result: ExecuteResult): QueueOutcome {
  if (result.status === "success") {
    return { jobStatus: "success", runId: result.runId, parked: false };
  }
  if (result.status === "waiting") {
    return { jobStatus: "waiting", runId: result.runId, parked: true };
  }
  throw new Error(result.error?.message ?? `workflow ${result.status}`);
}

/** Applies a terminal outcome to the leased job row. */
export async function markJobTerminal(
  supabase: SupabaseLike,
  jobId: string,
  outcome: QueueOutcome,
): Promise<void> {
  await sbAny(supabase)
    .from("workflow_queue")
    .update({
      status: outcome.jobStatus,
      run_id: outcome.runId,
      last_error: null,
      lease_expires_at: null,
      leased_by: null,
    })
    .eq("id", jobId);
}

/**
 * Exponential backoff with jitter: 5s, 30s, 2m, 10m, 60m, capped at 60m.
 * Extracted so the schedule is pinned by a test rather than by comment drift.
 */
export function retryDelaySeconds(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(60 * 60, Math.round(5 * Math.pow(6, Math.max(0, attempts - 1))));
  const jitter = Math.floor(random() * Math.max(1, base * 0.2));
  return base + jitter;
}

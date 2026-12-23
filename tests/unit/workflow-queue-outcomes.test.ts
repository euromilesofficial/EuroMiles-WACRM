import { beforeEach, describe, expect, it } from "vitest";
import {
  classifyExecutionResult,
  markJobTerminal,
  retryDelaySeconds,
} from "@/lib/workflows/queue-processor.server";
import type { ExecuteResult } from "@/lib/workflows/engine.server";
import { FakeDb } from "./support/fake-supabase";

/**
 * Regression tests for the queue worker treating a parked run as a failure.
 *
 * Before the fix, `workflow-queue.ts` only accepted `status === "success"`;
 * a `waiting` result fell through to `throw`, which requeued the job with
 * exponential backoff — and a retry calls `executeAutomation()` from scratch,
 * producing a second run row, a second prompt and a second parked wait per
 * attempt (5 by default).
 */

const result = (status: ExecuteResult["status"], over: Partial<ExecuteResult> = {}): ExecuteResult => ({
  runId: "run-1",
  status,
  error: null,
  durationMs: 12,
  wait: null,
  ...over,
});

describe("queue job outcomes", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = new FakeDb();
  });

  it("treats `waiting` as terminal, not as a failure", () => {
    const outcome = classifyExecutionResult(
      result("waiting", {
        wait: { nodeId: "ask", kind: "question", expiresAt: "2026-12-01T00:00:00.000Z", token: null, resumePath: null },
      }),
    );

    expect(outcome).toEqual({ jobStatus: "waiting", runId: "run-1", parked: true });
  });

  it("keeps `success` terminal and parks nothing", () => {
    expect(classifyExecutionResult(result("success"))).toEqual({
      jobStatus: "success",
      runId: "run-1",
      parked: false,
    });
  });

  it("still throws for a genuine failure so the retry path runs", () => {
    expect(() =>
      classifyExecutionResult(result("failed", { error: { message: "boom", nodeId: "send" } })),
    ).toThrow("boom");
    expect(() => classifyExecutionResult(result("pending"))).toThrow(/workflow pending/);
  });

  it("records the run id and clears the lease when a job parks", async () => {
    db.rows("workflow_queue").push({
      id: "job-1",
      status: "running",
      attempts: 1,
      max_attempts: 5,
      run_id: null,
      lease_expires_at: "2026-11-28T23:00:00.000Z",
      leased_by: "wf-worker-1",
      last_error: { message: "previous" },
    });

    await markJobTerminal(db as never, "job-1", classifyExecutionResult(result("waiting")));

    const job = db.rows("workflow_queue")[0];
    expect(job.status).toBe("waiting");
    expect(job.run_id).toBe("run-1");
    expect(job.lease_expires_at).toBeNull();
    expect(job.leased_by).toBeNull();
    expect(job.last_error).toBeNull();
    // Attempts are untouched: nothing was retried.
    expect(job.attempts).toBe(1);
  });

  it("keeps the documented backoff schedule", () => {
    const noJitter = () => 0;
    expect([1, 2, 3, 4, 5, 6].map((n) => retryDelaySeconds(n, noJitter))).toEqual([
      5, 30, 180, 1080, 3600, 3600,
    ]);
    // Jitter never exceeds 20% of the base.
    for (const n of [1, 2, 3, 4, 5]) {
      const base = retryDelaySeconds(n, noJitter);
      const high = retryDelaySeconds(n, () => 0.999);
      expect(high).toBeGreaterThanOrEqual(base);
      expect(high).toBeLessThanOrEqual(base + Math.ceil(base * 0.2));
    }
  });
});

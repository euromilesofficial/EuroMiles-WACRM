/**
 * Workflow suspend/resume primitive — the pieces the engine needs to park a
 * run mid-graph and pick it up later from an external event.
 *
 * Server-only (uses `node:crypto`). Pure helpers that tests can exercise
 * without a database live in `answer-validation.ts` and `date-math.ts`.
 *
 * Lifecycle:
 *   1. A node throws `WorkflowSuspendSignal` instead of returning.
 *   2. `executeAutomation` catches it (never as a failure), writes
 *      `workflow_runs.status = 'waiting'` plus the node index, variables
 *      snapshot, `wait_token_hash` and `wait_expires_at`, then returns.
 *   3. `POST /api/public/workflows/resume/{token}` (or the timeout sweeper)
 *      hashes the incoming token, finds the run, and re-enters
 *      `executeAutomation` with `resume: { fromIndex, variables, … }`.
 *
 * The token is never stored in plaintext: only its SHA-256 hash is persisted,
 * so a database leak does not yield usable resume capabilities.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { WaitKind } from "./types";

export type SuspendOptions = {
  nodeId: string;
  kind: WaitKind;
  /** Milliseconds until the wait expires; `0`/undefined falls back to `DEFAULT_WAIT_MS`. */
  timeoutMs?: number;
  /** Node-specific data persisted with the wait (e.g. retry counters). */
  meta?: Record<string, unknown>;
};

/** Absolute ceiling so a malformed `timeout` cannot park a run forever. */
export const MAX_WAIT_MS = 365 * 24 * 60 * 60 * 1000;
/** Default when a node does not specify a timeout: 24 hours. */
export const DEFAULT_WAIT_MS = 24 * 60 * 60 * 1000;

/**
 * Thrown by `executeNode` to park the run. Deliberately NOT an Error subclass
 * of the "something went wrong" variety — the engine catches it before the
 * retry/timeout loop treats it as a failure.
 */
export class WorkflowSuspendSignal extends Error {
  readonly nodeId: string;
  readonly kind: WaitKind;
  readonly token: string;
  readonly expiresAt: string;
  readonly meta: Record<string, unknown>;

  constructor(options: SuspendOptions) {
    const expiresAt = new Date(
      Date.now() + normaliseTimeout(options.timeoutMs),
    ).toISOString();
    super(`Workflow suspended at ${options.nodeId} (${options.kind}) until ${expiresAt}`);
    this.name = "WorkflowSuspendSignal";
    this.nodeId = options.nodeId;
    this.kind = options.kind;
    this.token = createWaitToken();
    this.expiresAt = expiresAt;
    this.meta = options.meta ?? {};
  }
}

export function isSuspendSignal(value: unknown): value is WorkflowSuspendSignal {
  return value instanceof WorkflowSuspendSignal;
}

/** Clamps a requested timeout into `[1 minute, MAX_WAIT_MS]`; default 24 h. */
export function normaliseTimeout(timeoutMs: number | undefined | null): number {
  const raw = Number(timeoutMs);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_WAIT_MS;
  return Math.min(MAX_WAIT_MS, Math.max(60_000, Math.round(raw)));
}

/** Converts a `{ timeout, timeout_unit }` node config pair into milliseconds. */
export function timeoutToMs(value: unknown, unit: unknown): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return DEFAULT_WAIT_MS;
  const factor =
    unit === "minutes" ? 60_000
      : unit === "hours" ? 3_600_000
        : unit === "days" ? 86_400_000
          : 1_000;
  return normaliseTimeout(amount * factor);
}

/**
 * 256 bits of entropy, base64url. Unguessable and URL-path safe, so it can be
 * used directly as `POST /api/public/workflows/resume/{token}`.
 */
export function createWaitToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashWaitToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Constant-time comparison of a presented token against a stored hash. */
export function waitTokenMatches(presented: string, storedHash: string): boolean {
  if (!presented || !storedHash) return false;
  const a = Buffer.from(hashWaitToken(presented), "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

/** True when `expiresAt` is at or before `now`. Missing/invalid ⇒ expired. */
export function isWaitExpired(expiresAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return true;
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return true;
  return ts <= now.getTime();
}

/**
 * Workflow suspend/resume primitive — the pieces the engine needs to park a
 * run mid-graph and pick it up later.
 *
 * Server-only (uses `node:crypto`). Pure helpers that tests can exercise
 * without a database live in `answer-validation.ts` and `date-math.ts`.
 *
 * Lifecycle:
 *   1. A node throws `WorkflowSuspendSignal` instead of returning.
 *   2. `executeAutomation` catches it (never as a failure), writes
 *      `workflow_runs.status = 'waiting'` plus the node index and a variables
 *      snapshot, then returns.
 *   3. One of three things re-enters the run:
 *      - an inbound WhatsApp message   → `resumeParkedRunForMessage()`
 *        (`reply` / `question` waits; matched on contact + conversation, no
 *        token involved — the message already arrives through a trusted
 *        internal path that knows who sent it)
 *      - `POST /api/public/workflows/resume/{token}` → `resumeRunByToken()`
 *        (`api_call` waits only — a genuinely external caller)
 *      - the timeout sweeper (`sweepExpiredWaits()`), which resumes overdue
 *        runs down their "timed out" branch.
 *
 * Resume tokens are **stateless**: `v1.<claims>.<hmac>` signed with
 * `WORKFLOW_RESUME_HMAC_SECRET`. Nothing is stored, so a run can mint a fresh
 * callback URL at any time from its id, and a database leak yields no usable
 * capability. Replay is impossible because claiming flips the run out of
 * `waiting` before anything executes (see `resume.server.ts`).
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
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

/* ────────────────────────────── Resume tokens ─────────────────────────────── */

/** Token format version. Bumping it invalidates every outstanding token. */
const TOKEN_VERSION = "v1";

/**
 * HMAC secret for resume tokens. There is deliberately **no** fallback: a
 * silently-defaulted secret would be a public one, which is worse than a
 * misconfigured deploy that fails loudly.
 */
export function resolveWaitTokenSecret(): string {
  const secret = (process.env.WORKFLOW_RESUME_HMAC_SECRET ?? "").trim();
  if (secret.length < 32) {
    throw new Error(
      "WORKFLOW_RESUME_HMAC_SECRET is missing or shorter than 32 characters — " +
        "cannot mint or verify workflow resume tokens.",
    );
  }
  return secret;
}

export type WaitTokenClaims = {
  /** `workflow_runs.id` the token resumes. */
  run: string;
  kind: WaitKind;
  /** Expiry as epoch **seconds** (matching JWT convention so it reads the same). */
  exp: number;
  /** Single-use nonce; makes two tokens for one run distinguishable in logs. */
  nonce: string;
};

export type WaitTokenVerdict =
  | { ok: true; claims: WaitTokenClaims }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" | "no_secret" };

const b64url = (input: Buffer | string): string =>
  (Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8")).toString("base64url");

function sign(segment: string, secret: string): string {
  return b64url(createHmac("sha256", secret).update(`${TOKEN_VERSION}.${segment}`, "utf8").digest());
}

/**
 * Mints a resume token for one run. Cheap and side-effect free, so callers may
 * mint on demand (UI "copy callback URL", retry endpoints) instead of storing
 * one at park time.
 */
export function signWaitToken(
  claims: Omit<WaitTokenClaims, "nonce"> & { nonce?: string },
  secret: string = resolveWaitTokenSecret(),
): string {
  const payload: WaitTokenClaims = {
    run: claims.run,
    kind: claims.kind,
    exp: Math.floor(Number(claims.exp)),
    nonce: claims.nonce ?? b64url(randomBytes(9)),
  };
  if (!payload.run) throw new Error("signWaitToken: `run` is required");
  if (!Number.isFinite(payload.exp) || payload.exp <= 0) {
    throw new Error("signWaitToken: `exp` must be epoch seconds");
  }
  const segment = b64url(JSON.stringify(payload));
  return `${TOKEN_VERSION}.${segment}.${sign(segment, secret)}`;
}

/**
 * Verifies a presented token. Returns a reason instead of throwing so the
 * HTTP layer can answer 404/410/503 without leaking whether a run exists.
 */
export function verifyWaitToken(
  token: string,
  options: { now?: Date; secret?: string } = {},
): WaitTokenVerdict {
  const raw = String(token ?? "").trim();
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return { ok: false, reason: "malformed" };
  }
  const [, segment, signature] = parts;
  if (!segment || !signature) return { ok: false, reason: "malformed" };

  let secret: string;
  try {
    secret = options.secret ?? resolveWaitTokenSecret();
  } catch {
    return { ok: false, reason: "no_secret" };
  }

  const expected = Buffer.from(sign(segment, secret), "utf8");
  const presented = Buffer.from(signature, "utf8");
  if (expected.length !== presented.length || !timingSafeEqual(expected, presented)) {
    return { ok: false, reason: "bad_signature" };
  }

  let claims: WaitTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (
    !claims ||
    typeof claims.run !== "string" ||
    !claims.run ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp)
  ) {
    return { ok: false, reason: "malformed" };
  }

  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  if (claims.exp <= nowSeconds) return { ok: false, reason: "expired" };

  return { ok: true, claims };
}

/** Public callback path for a token (host-relative, so any origin can prefix it). */
export function waitResumePath(token: string): string {
  return `/api/public/workflows/resume/${encodeURIComponent(token)}`;
}

/** True when `expiresAt` is at or before `now`. Missing/invalid ⇒ expired. */
export function isWaitExpired(expiresAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return true;
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return true;
  return ts <= now.getTime();
}

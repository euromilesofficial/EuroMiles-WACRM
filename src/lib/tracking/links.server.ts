/**
 * Link-click tracking — signed tokens, DB recording and workflow fan-out.
 *
 * Server-only (uses `node:crypto`). Pure helpers live in `links.ts`.
 *
 * Token format mirrors the workflow resume token so there is one convention to
 * learn: `l1.<base64url(claims)>.<base64url(hmac-sha256(prefix + claims))>`.
 * Nothing is stored: the token *is* the capability, it grants only "record a
 * click and redirect to this URL", and a database leak yields no usable link.
 *
 * Configuration
 * -------------
 * - `LINK_TRACKING_HMAC_SECRET` (≥32 chars) signs tokens.
 * - `LINK_TRACKING_BASE_URL` (e.g. `https://app.example.com`) is the public
 *   origin the wrapped link points back at; it cannot be inferred at send time
 *   (campaigns are sent from a cron worker, not from a user request).
 *
 * Both must be present for rewriting to happen at all. If either is missing,
 * `trackingConfig()` returns null and messages are sent with their original
 * links — the feature degrades to "off", it never produces a dead link.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sbAny } from "@/lib/supabase/untyped";
import { enqueueEventRuns } from "@/lib/workflows/fanout.server";
import type { SupabaseLike } from "@/lib/workflows/engine.server";
import {
  CLICK_PATH,
  isSafeRedirectUrl,
  isUuid,
  rewriteLinksInText,
  rewriteStringMap,
  type ClickClaims,
  type RewriteOptions,
} from "./links";

/** The automation `trigger_type` this endpoint fans out to. */
export const LINK_CLICK_EVENT = "trigger.link.clicked";

const TOKEN_PREFIX = "l1";
const MIN_SECRET_LENGTH = 32;
/** Upper bound on a stored User-Agent, so one request cannot bloat a row. */
const MAX_USER_AGENT = 512;

export type TrackingConfig = {
  secret: string;
  baseUrl: string;
};

/**
 * Reads and validates tracking configuration.
 *
 * Returns null (feature off) rather than throwing: a workspace that has not
 * been configured for tracking must still be able to send campaigns.
 */
export function trackingConfigured(
  env: Record<string, string | undefined> = process.env,
): TrackingConfig | null {
  const secret = String(env.LINK_TRACKING_HMAC_SECRET ?? "").trim();
  const rawBase = String(env.LINK_TRACKING_BASE_URL ?? "").trim();
  if (secret.length < MIN_SECRET_LENGTH || !rawBase) return null;

  // A base URL without a scheme would produce a relative link inside a
  // WhatsApp message, which is not tappable. Require an absolute http(s) origin.
  let base: URL;
  try {
    base = new URL(rawBase);
  } catch {
    return null;
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") return null;
  return { secret, baseUrl: base.origin };
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`${TOKEN_PREFIX}.${payload}`).digest("base64url");
}

/** Mints a click token for a set of claims. Throws only on programmer error. */
export function signClickToken(claims: ClickClaims, secret: string): string {
  if (!isUuid(claims.w)) throw new Error("click token: workspace id must be a uuid");
  if (!isSafeRedirectUrl(claims.u)) throw new Error("click token: target url is not a safe redirect");
  if (!claims.n) throw new Error("click token: nonce is required");

  const payload = b64url(JSON.stringify(claims));
  return `${TOKEN_PREFIX}.${payload}.${sign(payload, secret)}`;
}

export type VerifyResult =
  | { ok: true; claims: ClickClaims }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" | "invalid_claims" };

/**
 * Verifies a click token.
 *
 * Every failure mode collapses to a reason code; the endpoint turns all of them
 * into the same generic 404 so a prober learns nothing about why a token was
 * rejected.
 */
export function verifyClickToken(
  token: string,
  secret: string,
  now: number = Date.now(),
): VerifyResult {
  const raw = String(token ?? "").trim();
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return { ok: false, reason: "malformed" };

  const [, payload, signature] = parts;
  const expected = sign(payload, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "bad_signature" };
  }

  let claims: ClickClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ClickClaims;
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (!claims || typeof claims !== "object") return { ok: false, reason: "invalid_claims" };
  if (!isUuid(claims.w) || !isSafeRedirectUrl(claims.u)) {
    return { ok: false, reason: "invalid_claims" };
  }
  if (typeof claims.n !== "string" || !claims.n) return { ok: false, reason: "invalid_claims" };
  // Optional ids are validated when present: a forged-but-otherwise-valid token
  // must not be able to smuggle a non-uuid into a foreign-key insert.
  for (const key of ["c", "r", "e", "v", "f"] as const) {
    const value = claims[key];
    if (value !== undefined && !isUuid(value)) return { ok: false, reason: "invalid_claims" };
  }
  if (claims.x !== undefined) {
    if (typeof claims.x !== "number" || !Number.isFinite(claims.x)) {
      return { ok: false, reason: "invalid_claims" };
    }
    if (claims.x * 1000 <= now) return { ok: false, reason: "expired" };
  }

  return { ok: true, claims };
}

/** The absolute tracked URL for `claims`. */
export function trackedUrlFor(claims: ClickClaims, config: TrackingConfig): string {
  return `${config.baseUrl}${CLICK_PATH}/${signClickToken(claims, config.secret)}`;
}

function newNonce(): string {
  return randomBytes(9).toString("base64url");
}

export type LinkContext = {
  workspaceId: string;
  campaignId?: string | null;
  recipientId?: string | null;
  contactId?: string | null;
  conversationId?: string | null;
  workflowRunId?: string | null;
};

function claimsFor(target: string, ctx: LinkContext, label?: string): ClickClaims {
  const claims: ClickClaims = { w: ctx.workspaceId, u: target, n: newNonce() };
  if (isUuid(ctx.campaignId)) claims.c = ctx.campaignId;
  if (isUuid(ctx.recipientId)) claims.r = ctx.recipientId;
  if (isUuid(ctx.contactId)) claims.e = ctx.contactId;
  if (isUuid(ctx.conversationId)) claims.v = ctx.conversationId;
  if (isUuid(ctx.workflowRunId)) claims.f = ctx.workflowRunId;
  if (label) claims.l = label.slice(0, 64);
  return claims;
}

/**
 * Rewrite options for one outbound message. Returns null when tracking is off,
 * so callers can skip the work entirely.
 */
export function rewriteOptionsFor(
  ctx: LinkContext,
  env: Record<string, string | undefined> = process.env,
): RewriteOptions | null {
  const config = trackingConfigured(env);
  if (!config || !isUuid(ctx.workspaceId)) return null;
  return {
    baseUrl: config.baseUrl,
    buildTrackedUrl: (target) => trackedUrlFor(claimsFor(target, ctx), config),
  };
}

/**
 * Rewrites the links in a free-text message body.
 * Returns the original text unchanged when tracking is not configured.
 */
export function trackLinksInText(
  text: string,
  ctx: LinkContext,
  env: Record<string, string | undefined> = process.env,
): { text: string; rewritten: number } {
  const options = rewriteOptionsFor(ctx, env);
  if (!options) return { text, rewritten: 0 };
  const result = rewriteLinksInText(text, options);
  return { text: result.text, rewritten: result.rewritten };
}

/**
 * Rewrites the string values of a campaign template-variable map.
 *
 * Only variables are touched, never the approved template body itself: Meta
 * reviews the body, and silently changing its text would (rightly) get the
 * template rejected. A URL placed in a variable is our own content, so wrapping
 * it is safe and is where campaign links actually live.
 */
export function trackLinksInTemplateVariables(
  variables: Record<string, unknown> | null | undefined,
  ctx: LinkContext,
  env: Record<string, string | undefined> = process.env,
): { variables: Record<string, unknown> | null | undefined; rewritten: number } {
  const options = rewriteOptionsFor(ctx, env);
  if (!options || !variables) return { variables, rewritten: 0 };
  const result = rewriteStringMap(variables, options);
  return { variables: result.variables, rewritten: result.rewritten };
}

/** The config of the graph's first node of `type`, or `{}` when there is none. */
function nodeTriggerConfig(graph: unknown, type: string): Record<string, unknown> {
  const nodes = (graph as { nodes?: unknown } | null)?.nodes;
  if (!Array.isArray(nodes)) return {};
  const node = nodes.find(
    (n): n is { type?: string; config?: Record<string, unknown> } =>
      !!n && typeof n === "object" && (n as { type?: string }).type === type,
  );
  return (node?.config ?? {}) as Record<string, unknown>;
}

export type ClickMeta = {
  userAgent?: string | null;
  ip?: string | null;
};

function hashIp(ip: string | null | undefined, secret: string): string | null {
  const value = String(ip ?? "").trim();
  if (!value) return null;
  // Salted so the stored value cannot be brute-forced back to an address,
  // while still letting one visitor's clicks be grouped.
  return createHmac("sha256", secret).update(value).digest("base64url").slice(0, 32);
}

export type RecordClickResult = {
  clickId: string | null;
  enqueued: number;
  /** Non-fatal problems, recorded rather than thrown: the redirect must happen. */
  errors: string[];
};

/**
 * Records one click and fans it out to workflows.
 *
 * Never throws: a tracking failure must not break the redirect the recipient is
 * waiting on. Problems are returned in `errors` and logged by the caller.
 */
export async function recordLinkClick(
  supabase: SupabaseLike,
  claims: ClickClaims,
  meta: ClickMeta,
  config: TrackingConfig,
): Promise<RecordClickResult> {
  const db = sbAny(supabase);
  const errors: string[] = [];
  const clickedAt = new Date().toISOString();

  const row = {
    workspace_id: claims.w,
    url: claims.u,
    link_label: claims.l ?? null,
    campaign_id: claims.c ?? null,
    campaign_recipient_id: claims.r ?? null,
    contact_id: claims.e ?? null,
    conversation_id: claims.v ?? null,
    workflow_run_id: claims.f ?? null,
    token_nonce: claims.n,
    user_agent: meta.userAgent ? meta.userAgent.slice(0, MAX_USER_AGENT) : null,
    ip_hash: hashIp(meta.ip, config.secret),
    clicked_at: clickedAt,
  };

  let clickId: string | null = null;
  const { data, error } = await db.from("link_clicks").insert(row).select("id").maybeSingle();
  if (error) {
    errors.push(`insert link_clicks: ${error.message}`);
  } else {
    clickId = ((data as { id?: string } | null)?.id ?? null) || null;
  }

  // Denormalised counters that already exist on the campaign tables. Written
  // best-effort with `increment`-free arithmetic: these are display counters,
  // `link_clicks` remains the source of truth for reporting.
  if (claims.r) {
    const { error: rErr } = await db
      .from("campaign_recipients")
      .update({ clicked_at: clickedAt })
      .eq("id", claims.r);
    if (rErr) errors.push(`update campaign_recipients: ${rErr.message}`);
  }

  let enqueued = 0;
  try {
    const result = await enqueueEventRuns(supabase, {
      workspaceId: claims.w,
      eventType: LINK_CLICK_EVENT,
      payload: {
        url: claims.u,
        link_label: claims.l ?? null,
        clicked_at: clickedAt,
        click_id: clickId,
        campaign_id: claims.c ?? null,
        campaign_recipient_id: claims.r ?? null,
        contact_id: claims.e ?? null,
        conversation_id: claims.v ?? null,
        workflow_run_id: claims.f ?? null,
      },
      // One nonce = one link instance sent to one person. A second tap on the
      // same link records a second `link_clicks` row but must not start the
      // same workflow twice.
      idempotencyKey: `link-click:${claims.n}`,
      matches: (triggerConfig, graph) => {
        // `trigger_config` is the canonical place for these filters, but a graph
        // imported through the API may carry them only on the trigger node, so
        // the node's config is the fallback (same approach as date triggers).
        const config = { ...nodeTriggerConfig(graph, LINK_CLICK_EVENT), ...triggerConfig };
        const label = String(config.link_label ?? "").trim().toLowerCase();
        if (label && !String(claims.l ?? "").toLowerCase().includes(label)) return false;
        const url = String(config.url_contains ?? "").trim().toLowerCase();
        if (url && !claims.u.toLowerCase().includes(url)) return false;
        return true;
      },
    });
    enqueued = result.enqueued;
  } catch (err) {
    errors.push(`fan-out: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { clickId, enqueued, errors };
}

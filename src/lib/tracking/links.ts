/**
 * Link-click tracking — pure helpers.
 *
 * Click tracking has to be built from the link outward, because nothing else in
 * the codebase records a click: `campaign_recipients.clicked_at` exists but is
 * never written, and `campaign_events` is only ever written with
 * `event_type` (`sent`, `retry_failed`, …) — there is no click row anywhere.
 *
 * The flow:
 *
 *   outbound message text
 *     → every http(s) URL is replaced by  <base>/api/public/links/click/<token>
 *     → token is a stateless HMAC carrying workspace + target URL + who it was
 *       sent to (`l1.<claims>.<sig>`, see `links.server.ts`)
 *     → the recipient taps the wrapped link, the endpoint verifies the token,
 *       records a `link_clicks` row and 302s to the original URL
 *     → the same endpoint fans out `trigger.link.clicked` to workflows.
 *
 * Everything in this module is pure (no crypto, no database) so the rewriting
 * and URL-safety rules can be unit-tested without a server.
 */

/** Path prefix of the redirect endpoint. Kept in one place: the route, the
 * rewriting logic and the "don't double-wrap" check all read it. */
export const CLICK_PATH = "/api/public/links/click";

/** Longest URL we will wrap. Meta rejects message bodies far below this. */
export const MAX_TRACKED_URL_LENGTH = 2000;

/**
 * Claims carried inside a click token.
 *
 * Short keys because these tokens travel inside WhatsApp message bodies, where
 * every character counts against the template/message budget.
 */
export type ClickClaims = {
  /** workspaces.id — required. */
  w: string;
  /** Target URL to redirect to — required. */
  u: string;
  /** campaigns.id, when the link came from a campaign. */
  c?: string;
  /** campaign_recipients.id. */
  r?: string;
  /** contacts.id — the person the link was sent to. */
  e?: string;
  /** conversations.id, when the link was sent inside a conversation. */
  v?: string;
  /** workflow_runs.id, when a workflow node sent it. */
  f?: string;
  /** Per-link-instance nonce: makes repeated clicks deduplicable per recipient. */
  n: string;
  /** Human label, e.g. the template variable name or `link 2`. */
  l?: string;
  /** Optional expiry, unix seconds. Absent = no expiry. */
  x?: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a string that looks like a bare uuid (claims are ids, not free text). */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Whether a URL may be used as a redirect target.
 *
 * The endpoint is public and unauthenticated (that is the whole point of a
 * click redirect), so an attacker who can make a token — or an admin who
 * pastes a bad URL into a template variable — must not be able to turn it into
 * an open redirect to a non-http scheme or a probe into the private network.
 */
export function isSafeRedirectUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const value = raw.trim();
  if (!value || value.length > MAX_TRACKED_URL_LENGTH) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  // Only ever http(s): `javascript:`, `data:` and `mailto:` are not redirects.
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  // Credentials in the URL are a phishing vector and never legitimate here.
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;

  // Loopback / private / link-local / metadata hosts: no redirect into them.
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  if (host.endsWith(".internal") || host.endsWith(".local")) return false;
  if (host === "::1" || host === "::" || host === "0.0.0.0") return false;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return false;
  if (/^169\.254\./.test(host)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
  if (/^f[cd][0-9a-f]{2}:/i.test(host)) return false; // unique-local IPv6

  return true;
}

/**
 * Pull the http(s) URLs out of a message body, in order, without duplicates.
 *
 * Deliberately conservative: WhatsApp text is plain, so the character class
 * stops at whitespace and at the punctuation that usually ends a sentence.
 */
export function extractHttpUrls(text: string): string[] {
  if (!text) return [];
  const found = text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? [];
  const cleaned: string[] = [];
  for (const raw of found) {
    // Trailing sentence punctuation is not part of the URL.
    const url = raw.replace(/[.,;:!?)\]}'"]+$/, "");
    if (url.length > 8 && !cleaned.includes(url)) cleaned.push(url);
  }
  return cleaned;
}

/** True when a URL already points at our own redirect endpoint. */
export function isAlreadyTracked(url: string, baseUrl?: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith(`${CLICK_PATH}/`)) return true;
    if (baseUrl) {
      const base = new URL(baseUrl);
      return parsed.origin === base.origin && parsed.pathname.startsWith(`${CLICK_PATH}/`);
    }
  } catch {
    return false;
  }
  return false;
}

export type RewriteOptions = {
  /** Builds the tracked URL for a target; return null to leave that link alone. */
  buildTrackedUrl: (target: string) => string | null;
  /** Optional base URL, used only to recognise links that are already wrapped. */
  baseUrl?: string;
  /** Safety valve so one pathological body cannot mint hundreds of tokens. */
  maxLinks?: number;
};

export type RewriteResult = {
  text: string;
  /** Number of URLs actually replaced. */
  rewritten: number;
  /** URLs that were left untouched (unsafe, too long, already tracked, over cap). */
  skipped: string[];
};

/**
 * Replace every safe, untracked URL in `text` with its tracked equivalent.
 *
 * Pure and idempotent: wrapping twice yields the same text as wrapping once,
 * because an already-tracked URL is skipped rather than wrapped again (which
 * would grow the token on every pass until it hit the URL length cap).
 */
export function rewriteLinksInText(text: string, options: RewriteOptions): RewriteResult {
  if (!text) return { text, rewritten: 0, skipped: [] };

  const maxLinks = Math.max(0, options.maxLinks ?? 10);
  const skipped: string[] = [];
  let rewritten = 0;

  const replaced = text.replace(/https?:\/\/[^\s<>"'`]+/gi, (match) => {
    const target = match.replace(/[.,;:!?)\]}'"]+$/, "");
    const trailing = match.slice(target.length);

    if (rewritten >= maxLinks) {
      skipped.push(target);
      return match;
    }
    if (isAlreadyTracked(target, options.baseUrl) || !isSafeRedirectUrl(target)) {
      skipped.push(target);
      return match;
    }

    const tracked = options.buildTrackedUrl(target);
    if (!tracked) {
      skipped.push(target);
      return match;
    }
    rewritten++;
    return tracked + trailing;
  });

  return { text: replaced, rewritten, skipped };
}

/**
 * Rewrite the string values of a template-variable map (campaign sends).
 *
 * Only strings are touched: numbers and booleans are not URLs, and objects are
 * dropped downstream by the sender anyway.
 */
export function rewriteStringMap(
  source: Record<string, unknown> | null | undefined,
  options: RewriteOptions,
): { variables: Record<string, unknown>; rewritten: number } {
  const out: Record<string, unknown> = {};
  let rewritten = 0;
  for (const [key, value] of Object.entries(source ?? {})) {
    if (typeof value !== "string") {
      out[key] = value;
      continue;
    }
    const result = rewriteLinksInText(value, options);
    out[key] = result.text;
    rewritten += result.rewritten;
  }
  return { variables: out, rewritten };
}

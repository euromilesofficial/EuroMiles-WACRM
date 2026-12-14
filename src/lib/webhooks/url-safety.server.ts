/**
 * Webhook destination SSRF guard — ports ElmapiCMS's WebhookUrlSafety
 * (ELMAPICMS_FULL_CATALOG.md §8: "worth carrying the safety check, not just
 * the delivery" — the webhook system itself is this CRM's own, not a port).
 *
 * dispatch.server.ts fetches endpoint.url server-side with no check at all
 * beyond webhooks.functions.ts's creation-time `.url().startsWith("https://")`
 * — a workspace admin (or anyone who compromises one account) could point a
 * webhook at an internal service (metadata endpoint, admin panel on the
 * private network, etc.) and have this server make the request for them.
 * A creation-time check alone doesn't close this: DNS rebinding lets a
 * hostname resolve to a public IP when the endpoint is created and a
 * private one when dispatch.server.ts actually sends to it later. So this
 * resolves DNS and checks the resolved address right before every send,
 * not just the URL string once at creation.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function isPrivateOrReservedIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata (169.254.169.254)
    if (a === 0) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // fc00::/7 unique local
    if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true; // fe80::/10 link-local
    return false;
  }
  return false;
}

/** Returns null if safe to fetch, else a human-readable reason to reject. */
export async function checkWebhookUrlSafety(rawUrl: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return "Not a valid URL.";
  }
  if (url.protocol !== "https:") return "Webhook URLs must use HTTPS.";

  const hostname = url.hostname;
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    return "Webhook URL cannot point at a local hostname.";
  }
  if (isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return "Webhook URL cannot point at a private or reserved IP address.";
  }

  try {
    const results = await lookup(hostname, { all: true });
    for (const { address } of results) {
      if (isPrivateOrReservedIp(address)) {
        return "Webhook URL resolves to a private or reserved IP address.";
      }
    }
  } catch {
    return "Webhook URL's hostname could not be resolved.";
  }

  return null;
}

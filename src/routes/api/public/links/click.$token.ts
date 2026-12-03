/**
 * GET /api/public/links/click/:token
 *
 * The other half of link tracking: a recipient taps a wrapped link, this route
 * records the click and redirects to the real URL.
 *
 * Authentication
 * --------------
 * None, by design: the recipient is a stranger tapping a link inside WhatsApp,
 * and a login wall on a redirect would leak nothing but lose every click. The
 * token is the capability — `l1.<claims>.<sig>` signed with
 * `LINK_TRACKING_HMAC_SECRET` (see `src/lib/tracking/links.ts`). Forged,
 * malformed and tampered tokens all get the same generic 404, so a prober
 * learns nothing; the target URL is re-validated against the open-redirect
 * rules at click time as well as at mint time, so a token cannot become a
 * redirect into a private network even if the signer was sloppy.
 *
 * Failure policy
 * --------------
 * Recording is best-effort and the redirect is unconditional. A tracking
 * outage must never show a customer an error page in place of the content they
 * were promised, so `recordLinkClick` reports problems instead of throwing and
 * they are logged here.
 *
 * Method
 * ------
 * GET (and HEAD) only — WhatsApp renders links as plain taps, and a `POST`
 * redirect cannot be tapped at all.
 */
import { createFileRoute } from "@tanstack/react-router";

const NO_STORE = {
  "Cache-Control": "no-store, max-age=0",
  // A click redirect is personal; keep it out of shared caches and referrers.
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE },
  });
}

function unavailable() {
  return new Response("Link tracking is not configured", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE },
  });
}

function clientIp(request: Request): string | null {
  // `x-forwarded-for` is a list, closest hop first. Values are only hashed.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || null;
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || null;
}

export const Route = createFileRoute("/api/public/links/click/$token")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { trackingConfigured, verifyClickToken, recordLinkClick } = await import(
          "@/lib/tracking/links.server"
        );
        const config = trackingConfigured();
        if (!config) return unavailable();

        const verified = verifyClickToken(params.token, config.secret);
        if (!verified.ok) return notFound();
        const claims = verified.claims;

        // Redirect target decided before any I/O: the customer's page should
        // not wait on our bookkeeping.
        const target = claims.u;

        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const result = await recordLinkClick(
            supabaseAdmin as never,
            claims,
            { userAgent: request.headers.get("user-agent"), ip: clientIp(request) },
            config,
          );
          if (result.errors.length > 0) {
            console.warn("[link-clicks] recorded with problems", {
              url: target,
              workspace_id: claims.w,
              errors: result.errors,
            });
          }
        } catch (err) {
          // Never block the redirect on tracking.
          console.warn("[link-clicks] recording failed", {
            url: target,
            workspace_id: claims.w,
            error: err instanceof Error ? err.message : String(err),
          });
        }

        return new Response(null, {
          status: 302,
          headers: { Location: target, ...NO_STORE },
        });
      },

      HEAD: async ({ request, params }) => {
        // Link previewers and mail scanners issue HEAD; answer without
        // recording so a preview does not count as a click.
        const { trackingConfigured, verifyClickToken } = await import("@/lib/tracking/links.server");
        const config = trackingConfigured();
        if (!config) return unavailable();
        const verified = verifyClickToken(params.token, config.secret);
        if (!verified.ok) return notFound();
        return new Response(null, {
          status: 302,
          headers: { Location: verified.claims.u, ...NO_STORE },
        });
      },
    },
  },
});

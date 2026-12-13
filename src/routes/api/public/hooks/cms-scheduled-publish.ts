/**
 * Public cron endpoint that publishes due scheduled CMS pages. Same
 * convention as process-scheduled.ts (guardCronRequest + a .server module
 * doing the real work) — invoked every minute by pg_cron.
 *
 * Wires reference/scheduled-publish.server.ts's design, which existed as
 * pure selection logic with no route ever calling it, and
 * pages.functions.ts's processDueScheduledPages, which had nothing to
 * trigger it.
 */
import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

export const Route = createFileRoute("/api/public/hooks/cms-scheduled-publish")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { processDueScheduledPages } = await import("@/features/cms/pages/pages.functions");
          const result = await processDueScheduledPages(supabaseAdmin);
          return new Response(JSON.stringify({ ok: true, ...result }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        } catch (err) {
          return new Response(JSON.stringify({ ok: false, error: String(err) }), {
            status: 500,
            headers: { "content-type": "application/json" },
          });
        }
      },
    },
  },
});

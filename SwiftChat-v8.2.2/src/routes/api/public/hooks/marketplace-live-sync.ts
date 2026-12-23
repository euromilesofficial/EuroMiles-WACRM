import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

/**
 * Marketplace live-data sync (every 6 hours via pg_cron → `_wa_cron_post`).
 * Refreshes product prices / sales / ratings and the auto KB article for every
 * workspace with products imported from CodeCanyon, ThemeForest or WrapMarket.
 * Authenticated with the private `x-cron-token` header (INTERNAL_CRON_TOKEN).
 */
export const Route = createFileRoute("/api/public/hooks/marketplace-live-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { runMarketplaceLiveCron } = await import("@/lib/commerce/marketplace-live.server");
          const result = await runMarketplaceLiveCron();
          return Response.json({ ok: true, ...result });
        } catch (e) {
          return Response.json(
            { ok: false, error: e instanceof Error ? e.message : String(e) },
            { status: 500 },
          );
        }
      },
    },
  },
});

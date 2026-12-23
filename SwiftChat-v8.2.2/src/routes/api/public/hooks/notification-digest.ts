import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

/**
 * Daily notification digest e-mail (Profile → Notifications → Digest frequency).
 *
 * Called by pg_cron via net.http_post. `/api/public/*` bypasses auth on
 * published sites; we authenticate the caller with the private
 * `x-cron-token` header matching INTERNAL_CRON_TOKEN.
 */
export const Route = createFileRoute("/api/public/hooks/notification-digest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { runNotificationDigest } = await import("@/lib/notifications/delivery.server");
          const result = await runNotificationDigest();
          return Response.json({ ok: true, ...result });
        } catch (e) {
          return new Response(
            JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            },
          );
        }
      },
    },
  },
});

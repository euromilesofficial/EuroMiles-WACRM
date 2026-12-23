import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

/**
 * Workflow wait-timeout sweeper (pg_cron, every minute).
 *
 * Finds runs parked in `status = 'waiting'` whose `wait_expires_at` has
 * passed and resumes them with `timed_out: true`, so the suspended node takes
 * its fallback branch (`replied: false` / `gave_up: true` / `received: false`).
 * Claiming is done per run (status waiting → running) so a concurrent resume
 * from a real reply wins cleanly and the sweeper skips it.
 */
export const Route = createFileRoute("/api/public/hooks/workflow-waits")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
          const result = await sweepExpiredWaits(supabaseAdmin as never);
          return Response.json({ ok: true, ...result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});

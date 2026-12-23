// Public webhook triggered by pg_cron (every 5 minutes, only when a backup schedule
// is due) — runs scheduled workspace backups and applies retention.
import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

export const Route = createFileRoute("/api/public/hooks/process-backups")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { processDueBackupSchedules } = await import("@/lib/backup/engine.server");
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const res = await processDueBackupSchedules(supabaseAdmin, 2);
          return Response.json({ ok: true, ...res });
        } catch (err) {
          return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
        }
      },
    },
  },
});

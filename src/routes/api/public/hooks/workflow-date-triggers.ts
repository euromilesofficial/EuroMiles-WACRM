import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

/**
 * Annual date-field trigger scanner (pg_cron, hourly).
 *
 * Enqueues a workflow run for every contact whose Date custom field is due
 * today for an active `trigger.contact.date_field` automation, honouring the
 * configured time of day (UTC minutes) and the per-(automation, contact, date)
 * dedupe table. Batch sizes are capped inside the runner.
 *
 * Optional body: { "today": "YYYY-MM-DD", "workspace_id": "uuid" } for
 * backfills or single-workspace reruns.
 */
export const Route = createFileRoute("/api/public/hooks/workflow-date-triggers")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          let body: { today?: string; workspace_id?: string; now_minutes?: number } = {};
          try {
            const text = await request.text();
            if (text.trim()) body = JSON.parse(text);
          } catch {
            /* empty body is normal for the pg_cron caller */
          }

          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { runDateFieldTriggers } = await import("@/lib/workflows/date-triggers.server");
          const result = await runDateFieldTriggers(supabaseAdmin as never, {
            today: typeof body.today === "string" ? body.today : undefined,
            workspaceId: typeof body.workspace_id === "string" ? body.workspace_id : undefined,
            nowMinutes: Number.isFinite(body.now_minutes) ? Number(body.now_minutes) : undefined,
          });
          return Response.json({ ok: true, ...result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});

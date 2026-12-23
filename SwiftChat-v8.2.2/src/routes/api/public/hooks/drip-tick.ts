import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";
import { sbAny } from "@/lib/supabase/untyped";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Advance drip enrollments — moves due enrollments to their next step. */
export const Route = createFileRoute("/api/public/hooks/drip-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const admin = supabaseAdmin as any;
          const now = new Date().toISOString();

          const { data: enrollments, error: enrollmentError } = await admin
            .from("drip_enrollments")
            .select("id, sequence_id, contact_id")
            .eq("status", "active")
            .lte("next_run_at", now)
            .limit(500);

          if (enrollmentError) throw enrollmentError;
          let advanced = 0;
          const errors: string[] = [];
          for (const e of (enrollments ?? []) as Array<{
            id: string;
            sequence_id: string;
            contact_id: string;
          }>) {
            const { data: staged, error } = await sbAny(admin).rpc("enqueue_due_drip_step", {
              _enrollment_id: e.id,
            });
            if (error) errors.push(e.id + ": " + error.message);
            else if (staged) advanced++;
            else {
              try {
                const { data: doneRow } = await admin
                  .from("drip_enrollments")
                  .select("status, sequence:drip_sequences(workspace_id)")
                  .eq("id", e.id)
                  .maybeSingle();
                const seqWs = (doneRow?.sequence as { workspace_id?: string } | null)?.workspace_id;
                if (doneRow?.status === "completed" && seqWs) {
                  const { enqueueWorkflowTriggerEvent } =
                    await import("@/lib/workflows/event-bridge.server");
                  await enqueueWorkflowTriggerEvent(admin, {
                    workspaceId: seqWs,
                    eventType: "trigger.marketing.drip_completed",
                    triggerSource: "drip",
                    idempotencyKey: `drip_completed:${e.id}`,
                    payload: {
                      enrollment_id: e.id,
                      sequence_id: e.sequence_id,
                      contact_id: e.contact_id,
                      contact: { id: e.contact_id },
                    },
                  });
                }
              } catch {
                /* best-effort trigger emit */
              }
            }
          }

          return new Response(JSON.stringify({ ok: errors.length === 0, advanced, errors }), {
            status: errors.length ? 500 : 200,
            headers: { "content-type": "application/json" },
          });
        } catch (err) {
          return new Response(
            JSON.stringify({ ok: false, error: String((err as Error).message ?? err) }),
            { status: 500, headers: { "content-type": "application/json" } },
          );
        }
      },
    },
  },
});

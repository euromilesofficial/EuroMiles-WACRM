/**
 * Converted from ElmapiCMS `app/Models/Webhook.php` (Laravel/PHP).
 *
 * IMPORTANT — do not build a new webhook delivery system for this. The app
 * already has a working, signed, retrying webhook dispatcher at
 * `src/lib/webhooks/dispatch.server.ts` (confirmed during the rebrand pass:
 * it already signs with `X-EuroMilesCRM-Signature`, has retry/backoff).
 * This file exists only to show ElmapiCMS's *event catalogue shape* so the
 * CMS registers its own event types into the EXISTING dispatcher, instead
 * of re-implementing signing/retries/delivery-logs from scratch.
 */

/**
 * ElmapiCMS fires on: create, update, delete, publish, unpublish, trash,
 * restore. Map 1:1 onto CMS entry lifecycle events here.
 */
export const CMS_WEBHOOK_EVENTS = [
  "cms.page.created",
  "cms.page.updated",
  "cms.page.deleted",
  "cms.page.published",
  "cms.page.unpublished",
  "cms.entry.created",
  "cms.entry.published",
  "cms.entry.unpublished",
  "cms.entry.trashed",
  "cms.entry.restored",
  "cms.form.submitted",
] as const;

export type CmsWebhookEvent = (typeof CMS_WEBHOOK_EVENTS)[number];

/**
 * Real wiring, not a new subscription model. `webhook_endpoints` /
 * `webhook_deliveries` already exist and are ORGANIZATION-scoped (not
 * workspace-scoped like every CMS table) — confirmed from
 * `src/lib/webhooks/webhooks.functions.ts`. `enqueueWebhookEvent()`
 * (`src/lib/webhooks/enqueue.server.ts`) is the real, already-built fan-out:
 * it loads every active endpoint for an org whose `events` column contains
 * `"*"` or the given event type, and upserts one `webhook_deliveries` row
 * per match (idempotent on `(endpoint_id, event_id)`). This file previously
 * stopped at the event-name catalogue and a speculative, unused
 * `CmsWebhookSubscription` type that duplicated that real table — nothing
 * ever called `enqueueWebhookEvent` for a CMS event (final audit, round 4).
 */
export async function emitCmsWebhookEvent(
  supabase: { from: (table: string) => any },
  workspaceId: string,
  eventType: CmsWebhookEvent,
  payload: Record<string, unknown>,
): Promise<void> {
  const { data: workspace } = await supabase.from("workspaces").select("organization_id").eq("id", workspaceId).maybeSingle();
  if (!workspace?.organization_id) return;

  const { enqueueWebhookEvent } = await import("@/lib/webhooks/enqueue.server");
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  await enqueueWebhookEvent(supabaseAdmin, {
    organizationId: workspace.organization_id,
    eventType,
    eventId: `${eventType}_${crypto.randomUUID()}`,
    payload,
  });
}

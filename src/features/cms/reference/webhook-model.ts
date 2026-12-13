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
  "cms.page.trashed",
  "cms.page.restored",
] as const;

export type CmsWebhookEvent = (typeof CMS_WEBHOOK_EVENTS)[number];

/**
 * Mirrors ElmapiCMS `webhooks` table (Webhook.php fillable: project_id,
 * uuid, name, description, url, secret, events (array), sources (array),
 * payload (bool), status (bool), created_by).
 *
 * Adaptation: this is NOT a new table in our app — it's the existing
 * workspace-level webhook subscription config (if one doesn't exist yet,
 * check `src/lib/webhooks/` for the current subscription model before
 * adding a new one; the dispatcher already exists, the subscription
 * table shape may already too).
 */
export type CmsWebhookSubscription = {
  id: string;
  workspaceId: string;
  name: string;
  url: string;
  events: CmsWebhookEvent[];
  /** Which content types this subscription cares about; empty = all. */
  contentTypeIds: string[];
  enabled: boolean;
};

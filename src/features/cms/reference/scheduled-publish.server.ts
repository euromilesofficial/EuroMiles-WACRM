/**
 * Scheduled publishing — follows this codebase's own documented pattern
 * exactly: a `pg_cron` job every minute calling a `/api/public/hooks/*`
 * route, same convention as `process-outbox`, `process-scheduled`, and
 * the workflow-waits/workflow-date-triggers hooks added in the Workflow
 * Builder node-gaps branch. Do not invent a different scheduler.
 *
 * New cron entry (add to a migration, same style as
 * `20261128120000_workflow_suspend_resume_and_date_triggers.sql`):
 *   SELECT cron.schedule('cms-scheduled-publish', '* * * * *',
 *     $$SELECT public._wa_cron_post('/api/public/hooks/cms-scheduled-publish');$$);
 */

export type DueScheduledEntry = {
  id: string;
  workspaceId: string;
  scheduledPublishAt: string;
};

/** Pure selection logic — the route handler just loads candidates and calls this. */
export function selectDueEntries(
  candidates: readonly DueScheduledEntry[],
  now: Date = new Date(),
): DueScheduledEntry[] {
  return candidates.filter((e) => Date.parse(e.scheduledPublishAt) <= now.getTime());
}

/**
 * Route handler shape (`src/routes/api/public/hooks/cms-scheduled-publish.ts`
 * in the target repo). Mirrors the claim-and-process pattern already used
 * by the workflow-waits sweeper: status-gated UPDATE so a race between two
 * cron ticks can't double-publish the same entry.
 *
 *   UPDATE cms_entries
 *      SET state = 'published',
 *          scheduled_publish_at = NULL,
 *          published_at = now()
 *    WHERE id = $1 AND state = 'draft' AND scheduled_publish_at <= now()
 *      -- the WHERE re-checks the condition at claim time, not just at
 *      -- selection time — same anti-double-fire discipline as the
 *      -- workflow-date-triggers dedupe table.
 *
 * Publishing here must go through the SAME versioning operation as a
 * manual publish (see content-versioning.ts's `publish()`), not a
 * shortcut UPDATE — a scheduled publish still needs an immutable
 * cms_entry_versions snapshot, same as a human clicking Publish.
 */
export async function processScheduledPublish(
  entry: DueScheduledEntry,
  deps: { publish: (entryId: string) => Promise<void> },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await deps.publish(entry.id);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

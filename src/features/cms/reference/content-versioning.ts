/**
 * Converted from ElmapiCMS `app/Models/ContentEntry.php` and
 * `app/Models/ContentEntryVersion.php` (Laravel/PHP). TypeScript port of
 * the draft/immutable-publish-version contract — the single most important
 * pattern to copy from ElmapiCMS. Not a literal code copy (different
 * language); the shape and the rule are what's being ported.
 *
 * THE RULE (unchanged from ElmapiCMS, this is the part that matters):
 *   - A "draft" row is mutable and is never served on the public/live path.
 *   - Publishing snapshots the current draft content into an IMMUTABLE
 *     version row. The entry then points at that version as "published".
 *   - Editing after publish only touches the draft again — it never
 *     mutates a past version.
 *   - Revert = point the entry's published_version back at an older,
 *     already-immutable version row. Nothing is rewritten, only re-pointed.
 */

export type CmsEntryState = "draft" | "published" | "trashed";

/**
 * Mirrors ElmapiCMS `content_entries` (ContentEntry.php fillable:
 * uuid, project_id, collection_id, locale, state, created_by, updated_by,
 * published_at, translation_group_id, published_version_id,
 * published_version_number, is_draft_dirty).
 *
 * Adaptation: "project_id" dropped — use workspace_id (this app's existing
 * tenant boundary) instead of ElmapiCMS's separate Project concept.
 */
export type CmsEntry = {
  id: string; // uuid
  workspaceId: string;
  contentTypeId: string; // ElmapiCMS: collection_id
  locale: string;
  state: CmsEntryState;
  createdBy: string;
  updatedBy: string;
  publishedAt: string | null;
  translationGroupId: string | null; // links the same entry across locales
  publishedVersionId: string | null; // FK → CmsEntryVersion.id, the live one
  publishedVersionNumber: number | null;
  /** True once the draft has unpublished edits — ElmapiCMS's "Unpublished Changes" indicator. */
  isDraftDirty: boolean;
};

/**
 * Mirrors ElmapiCMS `content_entry_versions` (ContentEntryVersion.php
 * fillable: uuid, content_entry_id, project_id, collection_id, locale,
 * translation_group_id, version_number, label, description, snapshot,
 * published_at, created_by).
 *
 * `snapshot` is the entire rendered field-value payload at publish time —
 * immutable once written. Never UPDATE a version row's `snapshot`; only
 * INSERT new ones.
 */
export type CmsEntryVersion = {
  id: string; // uuid
  entryId: string; // ElmapiCMS: content_entry_id
  workspaceId: string;
  contentTypeId: string;
  locale: string;
  translationGroupId: string | null;
  versionNumber: number; // monotonically increasing per entry
  label: string | null; // e.g. "Launch day copy"
  description: string | null;
  snapshot: Record<string, unknown>; // the full field-value payload, frozen
  publishedAt: string | null; // null until this specific version was made live
  createdBy: string;
  createdAt: string;
};

/**
 * The three operations the CMS needs, named the way ElmapiCMS names them
 * in its UI ("Publish", "Revert", "Discard"). Implement as TanStack
 * server functions against new `cms_entries` / `cms_entry_versions` tables
 * — see `migrations-sketch/` in this folder for the SQL shape.
 */
export type CmsVersioningOps = {
  /** Snapshot the current draft into a new immutable version; entry.publishedVersionId → that version. */
  publish(entryId: string, label?: string): Promise<CmsEntryVersion>;
  /** Re-point entry.publishedVersionId at an older version. Does not touch the draft. */
  revert(entryId: string, toVersionId: string): Promise<void>;
  /** Discard the current draft's unpublished edits, restoring draft content from the published version's snapshot. */
  discardDraft(entryId: string): Promise<void>;
};

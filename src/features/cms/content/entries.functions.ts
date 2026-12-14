/**
 * Content entry CRUD + draft/publish/revert versioning.
 * Ports ContentEntryVersioningService (ElmapiCMS) — see
 * ELMAPICMS_FULL_CATALOG.md §4. Entries carry mutable draft_content;
 * publish() snapshots it into an immutable cms_entry_versions row and
 * points published_version_id at it — never updates a version row after
 * it's created (same invariant the source enforces).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { emitCmsWebhookEvent } from "../reference/webhook-model";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** How many published versions to keep per entry before pruning the oldest. Mirrors ContentEntryVersioningService::retentionCap(). */
const VERSION_RETENTION_CAP = 50;

/**
 * Enforces the content type's field schema (required / min / max length)
 * against a draft payload. Ports ElmapiCMS's ContentRequest.php dynamic
 * per-schema validation — previously missing entirely, so a required field
 * could be published empty. Only requires actual values on publish, not on
 * every draft save (a draft is allowed to be incomplete).
 */
async function validateAgainstFieldSchema(supabase: Any, contentTypeId: string, content: Record<string, unknown>, strict: boolean) {
  const { data: fields, error } = await supabase.from("cms_fields").select("name, label, type, validations").eq("content_type_id", contentTypeId);
  if (error) throw error;

  const errors: string[] = [];
  for (const field of fields ?? []) {
    const v = field.validations ?? {};
    const value = content[field.name];
    const isEmpty = value === undefined || value === null || value === "";

    if (strict && v.required && isEmpty) {
      errors.push(`"${field.label}" is required`);
      continue;
    }
    if (isEmpty) continue;

    if (typeof value === "string") {
      if (v.minLength != null && value.length < v.minLength) errors.push(`"${field.label}" must be at least ${v.minLength} characters`);
      if (v.maxLength != null && value.length > v.maxLength) errors.push(`"${field.label}" must be at most ${v.maxLength} characters`);
      if (v.pattern && !new RegExp(v.pattern).test(value)) errors.push(`"${field.label}" does not match the required format`);
    }
    if (field.type === "number" && typeof value === "number") {
      if (v.min != null && value < v.min) errors.push(`"${field.label}" must be at least ${v.min}`);
      if (v.max != null && value > v.max) errors.push(`"${field.label}" must be at most ${v.max}`);
    }
  }
  if (errors.length > 0) throw new Error(errors.join("; "));
}

/** Deletes the oldest versions beyond VERSION_RETENTION_CAP for one entry. Mirrors enforceRetention(). */
async function enforceVersionRetention(supabase: Any, entryId: string) {
  const { data: versions, error } = await supabase
    .from("cms_entry_versions")
    .select("id, version_number")
    .eq("entry_id", entryId)
    .order("version_number", { ascending: false });
  if (error) throw error;
  const toPrune = (versions ?? []).slice(VERSION_RETENTION_CAP);
  if (toPrune.length > 0) {
    await supabase.from("cms_entry_versions").delete().in("id", toPrune.map((v: Any) => v.id));
  }
}

const createEntrySchema = z.object({
  workspaceId: z.string().uuid(),
  contentTypeId: z.string().uuid(),
  locale: z.string().optional().default("en"),
  draftContent: z.record(z.unknown()).optional().default({}),
});

export const createEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createEntrySchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    // is_singleton was stored and shown in the UI but never enforced (final
    // audit, round 4) — a "Site Settings" type could have unlimited entries
    // created. Ports the real check: a singleton collection allows exactly
    // one entry, ever.
    const { data: contentType } = await supabase.from("cms_content_types").select("is_singleton").eq("id", data.contentTypeId).single();
    if (contentType?.is_singleton) {
      const { count } = await supabase
        .from("cms_entries")
        .select("id", { count: "exact", head: true })
        .eq("content_type_id", data.contentTypeId)
        .neq("state", "trashed");
      if ((count ?? 0) > 0) {
        throw new Error("This content type is a singleton — it already has an entry and cannot have another.");
      }
    }

    const { data: row, error } = await supabase
      .from("cms_entries")
      .insert({
        workspace_id: data.workspaceId,
        content_type_id: data.contentTypeId,
        locale: data.locale,
        draft_content: data.draftContent,
        state: "draft",
        is_draft_dirty: false,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, data.workspaceId, "cms.entry.created", { entryId: row.id, contentTypeId: data.contentTypeId });
    return row;
  });

const updateEntryDraftSchema = z.object({
  id: z.string().uuid(),
  draftContent: z.record(z.unknown()),
});

/** Saves draft changes without publishing. Marks is_draft_dirty when the entry has a prior published version. */
export const updateEntryDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => updateEntryDraftSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: existing, error: fetchError } = await supabase
      .from("cms_entries")
      .select("published_version_id, content_type_id")
      .eq("id", data.id)
      .single();
    if (fetchError) throw fetchError;

    await validateAgainstFieldSchema(supabase, existing.content_type_id, data.draftContent, false);

    const { data: row, error } = await supabase
      .from("cms_entries")
      .update({
        draft_content: data.draftContent,
        is_draft_dirty: existing?.published_version_id != null,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const publishEntrySchema = z.object({
  id: z.string().uuid(),
  label: z.string().optional(),
  description: z.string().optional(),
});

/** Snapshots the entry's current draft_content into a new immutable version, points the entry at it, and marks it published. Mirrors ContentEntryVersioningService::publish(). */
export const publishEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => publishEntrySchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: entry, error: entryError } = await supabase
      .from("cms_entries")
      .select("*")
      .eq("id", data.id)
      .single();
    if (entryError) throw entryError;

    await validateAgainstFieldSchema(supabase, entry.content_type_id, entry.draft_content ?? {}, true);

    const { data: lastVersion } = await supabase
      .from("cms_entry_versions")
      .select("version_number")
      .eq("entry_id", data.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextVersionNumber = (lastVersion?.version_number ?? 0) + 1;

    const { data: version, error: versionError } = await supabase
      .from("cms_entry_versions")
      .insert({
        workspace_id: entry.workspace_id,
        entry_id: entry.id,
        content_type_id: entry.content_type_id,
        locale: entry.locale,
        version_number: nextVersionNumber,
        label: data.label ?? null,
        description: data.description ?? null,
        snapshot: entry.draft_content,
        published_at: new Date().toISOString(),
        created_by: userId,
      })
      .select()
      .single();
    if (versionError) throw versionError;

    const { data: updatedEntry, error: updateError } = await supabase
      .from("cms_entries")
      .update({
        state: "published",
        published_version_id: version.id,
        published_version_number: version.version_number,
        is_draft_dirty: false,
        published_at: version.published_at,
        updated_by: userId,
      })
      .eq("id", entry.id)
      .select()
      .single();
    if (updateError) throw updateError;

    await enforceVersionRetention(supabase, entry.id);

    await emitCmsWebhookEvent(supabase, entry.workspace_id, "cms.entry.published", { entryId: entry.id, versionNumber: version.version_number });

    return { entry: updatedEntry, version };
  });

/** Takes a published entry back to draft state without discarding its draft content. Mirrors ContentEntryVersioningService::unpublish(). */
export const unpublishEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: row, error } = await supabase
      .from("cms_entries")
      .update({ state: "draft", updated_by: userId, updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.entry.unpublished", { entryId: row.id });
    return row;
  });

const revertEntrySchema = z.object({
  id: z.string().uuid(),
  versionNumber: z.number().int().positive(),
});

/**
 * Restores a historical version's snapshot and immediately publishes it as
 * a new version with an auto-generated label — matches the real source's
 * revert($entry, $versionNumber), which re-publishes immediately rather
 * than leaving the restored content sitting as an unpublished draft.
 * Mirrors ContentEntryVersioningService::revert().
 */
export const revertEntryToVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => revertEntrySchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: sourceVersion, error: versionError } = await supabase
      .from("cms_entry_versions")
      .select("*")
      .eq("entry_id", data.id)
      .eq("version_number", data.versionNumber)
      .single();
    if (versionError) throw versionError;

    const { data: entry, error: entryError } = await supabase.from("cms_entries").select("*").eq("id", data.id).single();
    if (entryError) throw entryError;

    const { data: lastVersion } = await supabase
      .from("cms_entry_versions")
      .select("version_number")
      .eq("entry_id", data.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextVersionNumber = (lastVersion?.version_number ?? 0) + 1;

    const { data: newVersion, error: newVersionError } = await supabase
      .from("cms_entry_versions")
      .insert({
        workspace_id: entry.workspace_id,
        entry_id: entry.id,
        content_type_id: entry.content_type_id,
        locale: entry.locale,
        version_number: nextVersionNumber,
        label: `Revert to v${data.versionNumber}${sourceVersion.label ? ` (${sourceVersion.label})` : ""}`,
        snapshot: sourceVersion.snapshot,
        published_at: new Date().toISOString(),
        created_by: userId,
      })
      .select()
      .single();
    if (newVersionError) throw newVersionError;

    const { data: updatedEntry, error } = await supabase
      .from("cms_entries")
      .update({
        draft_content: sourceVersion.snapshot,
        state: "published",
        published_version_id: newVersion.id,
        published_version_number: newVersion.version_number,
        is_draft_dirty: false,
        published_at: newVersion.published_at,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;

    await enforceVersionRetention(supabase, data.id);
    return updatedEntry;
  });

/** Discards draft changes, resetting draft_content back to the currently-published version's snapshot. Mirrors discardUnpublishedChanges(). */
export const discardUnpublishedChanges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: entry, error: entryError } = await supabase
      .from("cms_entries")
      .select("published_version_id")
      .eq("id", data.id)
      .single();
    if (entryError) throw entryError;
    if (!entry.published_version_id) {
      throw new Error("This entry has never been published — nothing to discard back to.");
    }

    const { data: version, error: versionError } = await supabase
      .from("cms_entry_versions")
      .select("snapshot")
      .eq("id", entry.published_version_id)
      .single();
    if (versionError) throw versionError;

    const { data: updated, error } = await supabase
      .from("cms_entries")
      .update({ draft_content: version.snapshot, is_draft_dirty: false, updated_by: userId })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

export const listEntryVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ entryId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_entry_versions")
      .select("*")
      .eq("entry_id", data.entryId)
      .order("version_number", { ascending: false });
    if (error) throw error;
    return rows;
  });

const listEntriesSchema = z.object({
  contentTypeId: z.string().uuid(),
  state: z.enum(["draft", "published", "trashed"]).optional(),
});

export const listEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listEntriesSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    let query = supabase.from("cms_entries").select("*").eq("content_type_id", data.contentTypeId);
    if (data.state) query = query.eq("state", data.state);
    const { data: rows, error } = await query.order("updated_at", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const deleteEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase.from("cms_entries").update({ state: "trashed" }).eq("id", data.id).select().single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.entry.trashed", { entryId: row.id });
    return { ok: true };
  });

/** Un-trashes an entry back to draft. Ports ElmapiCMS's restore() (ELMAPICMS_FULL_CATALOG.md §3). */
export const restoreEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase.from("cms_entries").update({ state: "draft" }).eq("id", data.id).select().single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.entry.restored", { entryId: row.id });
    return row;
  });

/** Permanently deletes a trashed entry (and its versions, via FK cascade). Ports forceDestroy(). */
export const forceDeleteEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_entries").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/** Clones an entry's current draft content into a brand-new, unpublished entry. Ports duplicate(). */
export const duplicateEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: source, error: sourceError } = await supabase.from("cms_entries").select("*").eq("id", data.id).single();
    if (sourceError) throw sourceError;

    const { data: row, error } = await supabase
      .from("cms_entries")
      .insert({
        workspace_id: source.workspace_id,
        content_type_id: source.content_type_id,
        locale: source.locale,
        draft_content: source.draft_content,
        state: "draft",
        is_draft_dirty: false,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const bulkIdsSchema = z.object({ ids: z.array(z.string().uuid()).min(1) });

/** Trashes several entries at once. Ports bulkDestroy(). */
export const bulkTrashEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => bulkIdsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_entries").update({ state: "trashed" }).in("id", data.ids);
    if (error) throw error;
    return { ok: true, count: data.ids.length };
  });

const bulkPublishSchema = z.object({ ids: z.array(z.string().uuid()).min(1), label: z.string().optional() });

/** Publishes several entries at once, each getting its own version row. Ports bulkUpdate()'s publish path. */
export const bulkPublishEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => bulkPublishSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const results = [];
    for (const id of data.ids) {
      const { data: entry, error: entryError } = await supabase.from("cms_entries").select("*").eq("id", id).single();
      if (entryError) throw entryError;

      const { data: lastVersion } = await supabase
        .from("cms_entry_versions")
        .select("version_number")
        .eq("entry_id", id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextVersionNumber = (lastVersion?.version_number ?? 0) + 1;

      const { data: version, error: versionError } = await supabase
        .from("cms_entry_versions")
        .insert({
          workspace_id: entry.workspace_id,
          entry_id: entry.id,
          content_type_id: entry.content_type_id,
          locale: entry.locale,
          version_number: nextVersionNumber,
          label: data.label ?? null,
          snapshot: entry.draft_content,
          published_at: new Date().toISOString(),
          created_by: userId,
        })
        .select()
        .single();
      if (versionError) throw versionError;

      const { data: updated, error: updateError } = await supabase
        .from("cms_entries")
        .update({
          state: "published",
          published_version_id: version.id,
          published_version_number: version.version_number,
          is_draft_dirty: false,
          published_at: version.published_at,
          updated_by: userId,
        })
        .eq("id", id)
        .select()
        .single();
      if (updateError) throw updateError;
      results.push(updated);
    }
    return results;
  });

const improveFieldTextSchema = z.object({
  currentText: z.string().max(20000),
  instruction: z.string().min(1).max(300),
});

/**
 * Per-field "Ask AI" text helper — ports ElmapiCMS's ContentTextAgent
 * (ELMAPICMS_FULL_CATALOG.md §7.2: a tiny 27-line single-field improve/
 * generate helper, explicitly distinct from the big tool-calling page-
 * builder agent and from the standalone email-text generator). Same
 * single-shot generateText pattern as campaigns.functions.ts's
 * generateEmailText — reuses the real ai-gateway.server.ts, not a new
 * AI integration.
 */
export const improveFieldText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => improveFieldTextSchema.parse(v))
  .handler(async ({ data }) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

    const { createDirectGeminiProvider } = await import("@/lib/ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createDirectGeminiProvider(apiKey);
    const model = gateway("gemini-2.5-flash");

    const { text } = await generateText({
      model,
      system: "You improve or generate short pieces of content-entry field text. Respond with ONLY the resulting text — no preamble, no quotes, no markdown fences.",
      prompt: data.currentText.trim()
        ? `Current text:\n"""${data.currentText}"""\n\nInstruction: ${data.instruction}`
        : `Write new text. Instruction: ${data.instruction}`,
    });

    return { text: text.trim() };
  });

// ── Multi-locale content (ElmapiCMS: ContentEntryTranslationService) ───────
// ELMAPICMS_FULL_CATALOG.md §5: cms_entries.locale/translation_group_id
// columns already existed with no linking/creation UI or logic at all.

const linkTranslationSchema = z.object({ entryId: z.string().uuid(), targetEntryId: z.string().uuid() });

/** Joins two entries into the same translation group (same logical content, different locales). */
export const linkTranslation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => linkTranslationSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const [{ data: a, error: aError }, { data: b, error: bError }] = await Promise.all([
      supabase.from("cms_entries").select("id, content_type_id, locale, translation_group_id").eq("id", data.entryId).single(),
      supabase.from("cms_entries").select("id, content_type_id, locale, translation_group_id").eq("id", data.targetEntryId).single(),
    ]);
    if (aError) throw aError;
    if (bError) throw bError;
    if (a.content_type_id !== b.content_type_id) throw new Error("Both entries must be the same content type.");
    if (a.locale === b.locale) throw new Error("Both entries already have the same locale.");

    const groupId = a.translation_group_id ?? b.translation_group_id ?? crypto.randomUUID();
    const { error } = await supabase
      .from("cms_entries")
      .update({ translation_group_id: groupId })
      .in("id", [data.entryId, data.targetEntryId]);
    if (error) throw error;
    return { translationGroupId: groupId };
  });

const unlinkTranslationSchema = z.object({ entryId: z.string().uuid() });

export const unlinkTranslation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => unlinkTranslationSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_entries").update({ translation_group_id: null }).eq("id", data.entryId);
    if (error) throw error;
    return { ok: true };
  });

const listTranslationsSchema = z.object({ entryId: z.string().uuid() });

/** Lists the sibling locales of an entry's translation group (including itself), for the entry editor's locale switcher. */
export const listTranslations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listTranslationsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: entry, error } = await supabase.from("cms_entries").select("translation_group_id").eq("id", data.entryId).single();
    if (error) throw error;
    if (!entry.translation_group_id) return [];
    const { data: siblings, error: siblingsError } = await supabase
      .from("cms_entries")
      .select("id, locale, state")
      .eq("translation_group_id", entry.translation_group_id)
      .order("locale", { ascending: true });
    if (siblingsError) throw siblingsError;
    return siblings;
  });

const createTranslationSchema = z.object({ entryId: z.string().uuid(), locale: z.string().min(2).max(10) });

/** Spawns a new-locale copy of an entry's draft content, in the same translation group (creating one if the source has none yet). */
export const createTranslation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createTranslationSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: source, error: sourceError } = await supabase
      .from("cms_entries")
      .select("workspace_id, content_type_id, locale, translation_group_id, draft_content")
      .eq("id", data.entryId)
      .single();
    if (sourceError) throw sourceError;
    if (source.locale === data.locale) throw new Error(`This entry is already in locale "${data.locale}".`);

    const groupId = source.translation_group_id ?? crypto.randomUUID();
    if (!source.translation_group_id) {
      await supabase.from("cms_entries").update({ translation_group_id: groupId }).eq("id", data.entryId);
    }

    const { data: row, error } = await supabase
      .from("cms_entries")
      .insert({
        workspace_id: source.workspace_id,
        content_type_id: source.content_type_id,
        locale: data.locale,
        translation_group_id: groupId,
        draft_content: source.draft_content,
        state: "draft",
        is_draft_dirty: false,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

/** Recursively machine-translates every string value in a draft_content object, leaving keys/structure and non-string values untouched. */
async function translateDraftContent(draftContent: unknown, targetLocale: string): Promise<unknown> {
  const strings: string[] = [];
  const collect = (node: unknown): unknown => {
    if (typeof node === "string") {
      strings.push(node);
      return { __stringIndex: strings.length - 1 };
    }
    if (Array.isArray(node)) return node.map(collect);
    if (node && typeof node === "object") {
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, collect(v)]));
    }
    return node;
  };
  const skeleton = collect(draftContent);
  if (strings.length === 0) return draftContent;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  const { createDirectGeminiProvider } = await import("@/lib/ai-gateway.server");
  const { generateText } = await import("ai");
  const gateway = createDirectGeminiProvider(apiKey);
  const model = gateway("gemini-2.5-flash");

  const { text } = await generateText({
    model,
    system: `Translate each array item into the language with locale code "${targetLocale}". Respond with ONLY a JSON array of the same length and order, translated strings only, no commentary.`,
    prompt: JSON.stringify(strings),
  });
  let translated: string[];
  try {
    translated = JSON.parse(text.match(/\[[\s\S]*\]/)?.[0] ?? "[]");
  } catch {
    translated = strings;
  }
  if (!Array.isArray(translated) || translated.length !== strings.length) translated = strings;

  const restore = (node: unknown): unknown => {
    if (node && typeof node === "object" && "__stringIndex" in (node as Record<string, unknown>)) {
      const idx = (node as Record<string, unknown>).__stringIndex as number;
      return translated[idx] ?? strings[idx];
    }
    if (Array.isArray(node)) return node.map(restore);
    if (node && typeof node === "object") {
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, restore(v)]));
    }
    return node;
  };
  return restore(skeleton);
}

const translateWithAiSchema = z.object({ entryId: z.string().uuid(), locale: z.string().min(2).max(10) });

/**
 * Ports ContentController::translateWithAi() (ElmapiCMS) — a concrete
 * AI-backed content feature, not just schema support: creates a new-locale
 * entry (same mechanism as createTranslation) with every text field
 * machine-translated via the real ai-gateway.server.ts.
 */
export const translateWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => translateWithAiSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: source, error: sourceError } = await supabase
      .from("cms_entries")
      .select("workspace_id, content_type_id, locale, translation_group_id, draft_content")
      .eq("id", data.entryId)
      .single();
    if (sourceError) throw sourceError;
    if (source.locale === data.locale) throw new Error(`This entry is already in locale "${data.locale}".`);

    const translatedContent = await translateDraftContent(source.draft_content, data.locale);

    const groupId = source.translation_group_id ?? crypto.randomUUID();
    if (!source.translation_group_id) {
      await supabase.from("cms_entries").update({ translation_group_id: groupId }).eq("id", data.entryId);
    }

    const { data: row, error } = await supabase
      .from("cms_entries")
      .insert({
        workspace_id: source.workspace_id,
        content_type_id: source.content_type_id,
        locale: data.locale,
        translation_group_id: groupId,
        draft_content: translatedContent,
        state: "draft",
        is_draft_dirty: false,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

// ── Content export/import per content type (ElmapiCMS: ContentController
// export/import, §3; a narrower, content-only slice of the portable
// zip-package mechanism in §12 — no project/schema-template packaging,
// just "back up or move one content type's entries as JSON"). ───────────

const exportContentTypeSchema = z.object({ contentTypeId: z.string().uuid() });

export const exportContentType = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => exportContentTypeSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const [{ data: contentType, error: ctError }, { data: fields, error: fieldsError }, { data: entries, error: entriesError }] =
      await Promise.all([
        supabase.from("cms_content_types").select("name, slug, is_singleton").eq("id", data.contentTypeId).single(),
        supabase
          .from("cms_fields")
          .select("type, name, label, description, placeholder, options, validations, sort_order")
          .eq("content_type_id", data.contentTypeId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("cms_entries")
          .select("locale, state, draft_content")
          .eq("content_type_id", data.contentTypeId)
          .neq("state", "trashed"),
      ]);
    if (ctError) throw ctError;
    if (fieldsError) throw fieldsError;
    if (entriesError) throw entriesError;

    return { format: "euromiles-cms-content-export", version: 1, contentType, fields, entries };
  });

const importContentTypeEntriesSchema = z.object({
  workspaceId: z.string().uuid(),
  contentTypeId: z.string().uuid(),
  entries: z.array(z.object({ locale: z.string().optional(), draft_content: z.unknown() })).max(5000),
});

/** Imports entries (content only, not fields) into an existing content type — matching field names in draft_content already line up since cms_entries stores it as a flexible jsonb blob. */
export const importContentTypeEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => importContentTypeEntriesSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const rows = data.entries.map((e) => ({
      workspace_id: data.workspaceId,
      content_type_id: data.contentTypeId,
      locale: e.locale ?? "en",
      draft_content: e.draft_content,
      state: "draft",
      is_draft_dirty: false,
      created_by: userId,
      updated_by: userId,
    }));
    if (rows.length === 0) return { imported: 0 };

    const { error } = await supabase.from("cms_entries").insert(rows);
    if (error) throw error;
    return { imported: rows.length };
  });

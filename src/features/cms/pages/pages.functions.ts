/**
 * Page CRUD + publish. A page IS its builder_data document (Mailpurse
 * Page.php shape) — distinct from content/entries.functions.ts's typed
 * content-type entries. html_content is a cached render, refreshed via
 * ../builder/render.ts on every save, matching Mailpurse's own
 * applyBuilderHtml()-on-save pattern (MAILPURSE_CMS_CATALOG.md §1.4).
 *
 * Version history (round 6): entries.functions.ts has a real, immutable
 * publish/revert versioning system (cms_entry_versions) — pages had none,
 * every save overwrote builder_data/html_content for good. Mirrors that
 * same pattern (snapshot on publish, not on every autosave; revert
 * re-publishes as a new version rather than leaving it as a dangling
 * draft) against cms_page_versions instead of typed entries.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { validateDocument, emptyDocument, type BuilderDocument } from "../builder/schema";
import { renderDocument } from "../builder/render";
import { recomputeSubtreePaths, wouldCreateCycle, type PageNode } from "../reference/page-hierarchy";
import { buildRedirectForPathChange } from "../reference/seo-and-redirects";
import { emitCmsWebhookEvent } from "../reference/webhook-model";
import { resolveNavMenus, listMenusForEditor as resolveMenusForEditor } from "../reference/menu-builder";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const PAGE_VERSION_RETENTION_CAP = 50;

async function enforcePageVersionRetention(supabase: Any, pageId: string) {
  const { data: versions, error } = await supabase
    .from("cms_page_versions")
    .select("id, version_number")
    .eq("page_id", pageId)
    .order("version_number", { ascending: false });
  if (error) throw error;
  const toPrune = (versions ?? []).slice(PAGE_VERSION_RETENTION_CAP);
  if (toPrune.length > 0) {
    await supabase.from("cms_page_versions").delete().in("id", toPrune.map((v: Any) => v.id));
  }
}

async function snapshotPageVersion(supabase: Any, page: Any, userId: string | undefined, label: string | null = null) {
  const { data: lastVersion } = await supabase
    .from("cms_page_versions")
    .select("version_number")
    .eq("page_id", page.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersionNumber = (lastVersion?.version_number ?? 0) + 1;

  const { data: version, error } = await supabase
    .from("cms_page_versions")
    .insert({
      workspace_id: page.workspace_id,
      page_id: page.id,
      version_number: nextVersionNumber,
      label,
      builder_data: page.builder_data,
      html_content: page.html_content,
      created_by: userId ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  await enforcePageVersionRetention(supabase, page.id);
  return version;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}


const builderDocumentSchema = z.object({
  builder: z.literal("euromiles"),
  version: z.literal(1),
  meta: z.record(z.unknown()).optional(),
  style: z.record(z.unknown()).optional(),
  customCss: z.string().optional(),
  sections: z.array(z.record(z.unknown())),
}) as unknown as z.ZodType<BuilderDocument>;

const createPageSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).optional(),
});

export const createPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createPageSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const doc = emptyDocument();

    const slug = data.slug ? slugify(data.slug) : slugify(data.title);
    const newPageId = crypto.randomUUID();
    const { data: row, error } = await supabase
      .from("cms_pages")
      .insert({
        id: newPageId,
        workspace_id: data.workspaceId,
        title: data.title,
        slug,
        path: slug,
        builder_data: doc,
        html_content: renderDocument(doc, { pageId: newPageId }),
        status: "draft",
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, data.workspaceId, "cms.page.created", { pageId: row.id, title: row.title, slug: row.slug });
    return row;
  });

const seoMetaSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  featuredImage: z.string().optional(),
});

const saveDraftSchema = z.object({
  id: z.string().uuid(),
  builderData: builderDocumentSchema,
  title: z.string().min(1).max(200).optional(),
  seoMeta: seoMetaSchema.optional(),
  seoCanonicalUrl: z.string().optional(),
  seoNoindex: z.boolean().optional(),
  scheduledPublishAt: z.string().datetime().nullable().optional(),
});

/** Saves builder_data and refreshes the cached html_content — does not change publish status. */
export const savePageDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveDraftSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const validated = validateDocument(data.builderData, "page");
    const menus = await resolveNavMenus(supabase, validated);
    const html = renderDocument(validated, { menus, pageId: data.id });

    const patch: Record<string, unknown> = {
      builder_data: validated,
      html_content: html,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    };
    if (data.title) patch.title = data.title;
    if (data.seoMeta) patch.meta = data.seoMeta;
    if (data.seoCanonicalUrl !== undefined) patch.seo_canonical_url = data.seoCanonicalUrl;
    if (data.seoNoindex !== undefined) patch.seo_noindex = data.seoNoindex;
    if (data.scheduledPublishAt !== undefined) patch.scheduled_publish_at = data.scheduledPublishAt;

    const { data: row, error } = await supabase.from("cms_pages").update(patch).eq("id", data.id).select().single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.page.updated", { pageId: row.id, title: row.title, slug: row.slug });
    return row;
  });

const movePageSchema = z.object({
  id: z.string().uuid(),
  newParentPageId: z.string().uuid().nullable(),
  newSlug: z.string().min(1).max(200).optional(),
});

/**
 * Moves a page under a new parent (or to root) and/or renames its slug,
 * recomputes the full path for it and every descendant, and leaves a 301
 * redirect behind for every path that changed — wires page-hierarchy.ts
 * and seo-and-redirects.ts, which existed as pure logic but were never
 * called from anywhere.
 */
export const movePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => movePageSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: target, error: targetError } = await supabase.from("cms_pages").select("*").eq("id", data.id).single();
    if (targetError) throw targetError;

    const { data: siblings, error: siblingsError } = await supabase
      .from("cms_pages")
      .select("id, parent_page_id, slug, path, title")
      .eq("workspace_id", target.workspace_id);
    if (siblingsError) throw siblingsError;

    const allPages = new Map<string, PageNode>(
      siblings.map((p: Any) => [
        p.id,
        { id: p.id, parentPageId: p.id === data.id ? data.newParentPageId : p.parent_page_id, slug: p.id === data.id ? (data.newSlug ?? p.slug) : p.slug, path: p.path ?? p.slug, title: p.title } as PageNode,
      ]),
    );

    if (data.newParentPageId && wouldCreateCycle(data.id, data.newParentPageId, allPages)) {
      throw new Error("Can't move a page under its own descendant.");
    }

    await supabase
      .from("cms_pages")
      .update({ parent_page_id: data.newParentPageId, slug: data.newSlug ?? target.slug, updated_by: userId })
      .eq("id", data.id);

    const changedPaths = recomputeSubtreePaths(data.id, allPages);
    for (const [pageId, newPath] of changedPaths) {
      const page = siblings.find((p: Any) => p.id === pageId);
      await supabase.from("cms_pages").update({ path: newPath }).eq("id", pageId);
      const redirect = page?.path ? buildRedirectForPathChange(target.workspace_id, page.path, newPath) : null;
      if (redirect) {
        await supabase.from("cms_redirects").upsert(redirect, { onConflict: "workspace_id,from_path" });
      }
    }

    const { data: updated, error } = await supabase.from("cms_pages").select("*").eq("id", data.id).single();
    if (error) throw error;
    return updated;
  });

export const publishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: row, error } = await supabase
      .from("cms_pages")
      .update({ status: "published", published_at: new Date().toISOString(), updated_by: userId })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    await snapshotPageVersion(supabase, row, userId);
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.page.published", { pageId: row.id, title: row.title, slug: row.slug });
    return row;
  });

export const listPageVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ pageId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_page_versions")
      .select("id, version_number, label, created_at, created_by")
      .eq("page_id", data.pageId)
      .order("version_number", { ascending: false });
    if (error) throw error;
    return rows;
  });

const revertPageSchema = z.object({ id: z.string().uuid(), versionNumber: z.number().int().positive() });

/** Restores a historical version's builder_data and re-publishes it as a brand-new version — mirrors revertEntryToVersion's behavior exactly (re-publish immediately, don't leave it as a dangling unpublished draft). */
export const revertPageToVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => revertPageSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: sourceVersion, error: versionError } = await supabase
      .from("cms_page_versions")
      .select("*")
      .eq("page_id", data.id)
      .eq("version_number", data.versionNumber)
      .single();
    if (versionError) throw versionError;

    const { data: row, error } = await supabase
      .from("cms_pages")
      .update({
        builder_data: sourceVersion.builder_data,
        html_content: sourceVersion.html_content,
        status: "published",
        published_at: new Date().toISOString(),
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;

    await snapshotPageVersion(supabase, row, userId, `Revert to v${data.versionNumber}${sourceVersion.label ? ` (${sourceVersion.label})` : ""}`);
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.page.published", { pageId: row.id, title: row.title, slug: row.slug });
    return row;
  });

export const unpublishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_pages")
      .update({ status: "draft" })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    await emitCmsWebhookEvent(supabase, row.workspace_id, "cms.page.unpublished", { pageId: row.id, title: row.title, slug: row.slug });
    return row;
  });

export const listPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_pages")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const deletePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: existing } = await supabase.from("cms_pages").select("workspace_id, title, slug").eq("id", data.id).maybeSingle();
    const { error } = await supabase.from("cms_pages").delete().eq("id", data.id);
    if (error) throw error;
    if (existing) {
      await emitCmsWebhookEvent(supabase, existing.workspace_id, "cms.page.deleted", { pageId: data.id, title: existing.title, slug: existing.slug });
    }
    return { ok: true };
  });

/** Sets or clears a future publish time. The actual publish happens in processDueScheduledPages below, called by the cron route — not here. */
export const schedulePagePublish = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid(), scheduledPublishAt: z.string().datetime().nullable() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_pages")
      .update({ scheduled_publish_at: data.scheduledPublishAt })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

/**
 * Publishes every draft page whose scheduled_publish_at is due. Called by
 * the cron route (src/routes/api/public/hooks/cms-scheduled-publish.ts) —
 * status-gated per-row UPDATE so two overlapping cron ticks can't
 * double-publish the same page. Ports reference/scheduled-publish.server.ts's
 * design, which existed as pure logic with no route calling it.
 */
export async function processDueScheduledPages(supabase: Any): Promise<{ publishedIds: string[] }> {
  const { data: due, error } = await supabase
    .from("cms_pages")
    .select("id")
    .eq("status", "draft")
    .lte("scheduled_publish_at", new Date().toISOString())
    .not("scheduled_publish_at", "is", null);
  if (error) throw error;

  const publishedIds: string[] = [];
  for (const row of due ?? []) {
    const { data: claimed } = await supabase
      .from("cms_pages")
      .update({ status: "published", published_at: new Date().toISOString(), scheduled_publish_at: null })
      .eq("id", row.id)
      .eq("status", "draft")
      .select("id")
      .maybeSingle();
    if (claimed) publishedIds.push(claimed.id);
  }
  return { publishedIds };
}

/* ---------- Redirects ---------- */

export const createRedirect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) =>
    z.object({ workspaceId: z.string().uuid(), fromPath: z.string().min(1), toPath: z.string().min(1), statusCode: z.union([z.literal(301), z.literal(302)]).default(301) }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_redirects")
      .insert({ workspace_id: data.workspaceId, from_path: data.fromPath, to_path: data.toPath, status_code: data.statusCode })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const listRedirects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase.from("cms_redirects").select("*").eq("workspace_id", data.workspaceId).order("created_at", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const deleteRedirect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_redirects").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/* ---------- Menus ---------- */

export const createMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid(), name: z.string().min(1).max(100) }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase.from("cms_menus").insert({ workspace_id: data.workspaceId, name: data.name }).select().single();
    if (error) throw error;
    return row;
  });

export const listMenus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase.from("cms_menus").select("*, cms_menu_items(*)").eq("workspace_id", data.workspaceId);
    if (error) throw error;
    return rows;
  });

/** Real menus, pre-resolved into the nested {type, label, url, children} shape the nav_menu widget's own inspector expects as its `navMenus` prop. */
export const listMenusForEditor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    return resolveMenusForEditor(supabase, data.workspaceId);
  });

export const deleteMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_menus").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

const menuItemSchema = z.object({
  menuId: z.string().uuid(),
  label: z.string().min(1).max(150),
  pageId: z.string().uuid().optional(),
  externalUrl: z.string().optional(),
  parentItemId: z.string().uuid().optional(),
  sortOrder: z.number().optional().default(0),
});

export const createMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => menuItemSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    if (!data.pageId && !data.externalUrl) throw new Error("A menu item needs either a page or an external URL.");
    const { data: row, error } = await supabase
      .from("cms_menu_items")
      .insert({
        menu_id: data.menuId,
        label: data.label,
        page_id: data.pageId ?? null,
        external_url: data.externalUrl ?? null,
        parent_item_id: data.parentItemId ?? null,
        sort_order: data.sortOrder,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const deleteMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_menu_items").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/* ---------- Reusable components ("symbols") ---------- */

export const createComponent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid(), name: z.string().min(1).max(150), content: z.record(z.unknown()) }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: row, error } = await supabase
      .from("cms_components")
      .insert({ workspace_id: data.workspaceId, name: data.name, content: data.content, created_by: userId })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const updateComponent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid(), content: z.record(z.unknown()) }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_components")
      .update({ content: data.content, updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const listComponents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase.from("cms_components").select("*").eq("workspace_id", data.workspaceId).order("name");
    if (error) throw error;
    return rows;
  });

export const deleteComponent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_components").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/** Lists leads captured by this workspace's "Lead forms"-category pages — src/routes/api/public/cms-forms/submit.ts is the only writer, via the admin client (no logged-in user on the public side of a form). */
export const listFormSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_form_submissions")
      .select("id, page_id, data, created_at, cms_pages(title, slug)")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return rows;
  });

export const deleteFormSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_form_submissions").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

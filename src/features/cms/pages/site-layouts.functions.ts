/**
 * Site-wide layout blocks (header/footer/mega-menu), reused across pages.
 * Ports Mailpurse's SiteLayout.php (MAILPURSE_CMS_CATALOG.md §1.5). The
 * cms_site_layouts migration table (00000000000004_cms_pages.sql) was
 * created but never wired to any server function or screen — this closes
 * that gap, found during the audit pass.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { validateDocument, emptyDocument } from "../builder/schema";
import { renderDocument } from "../builder/render";
import { resolveNavMenus } from "../reference/menu-builder";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const createLayoutSchema = z.object({
  workspaceId: z.string().uuid(),
  type: z.enum(["header", "footer", "megamenu"]),
  name: z.string().min(1).max(200),
});

export const createSiteLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createLayoutSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const doc = emptyDocument();
    const { data: row, error } = await supabase
      .from("cms_site_layouts")
      .insert({
        workspace_id: data.workspaceId,
        type: data.type,
        name: data.name,
        builder_data: doc,
        html_content: renderDocument(doc),
        status: "draft",
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const builderDocumentSchema = z.object({
  builder: z.literal("euromiles"),
  version: z.literal(1),
  meta: z.record(z.unknown()).optional(),
  style: z.record(z.unknown()).optional(),
  customCss: z.string().optional(),
  sections: z.array(z.record(z.unknown())),
});

const saveLayoutSchema = z.object({ id: z.string().uuid(), builderData: builderDocumentSchema });

export const saveSiteLayoutDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveLayoutSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const validated = validateDocument(data.builderData as Any, "page");
    const menus = await resolveNavMenus(supabase, validated);
    const { data: row, error } = await supabase
      .from("cms_site_layouts")
      .update({ builder_data: validated, html_content: renderDocument(validated, { menus }), updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const LAYOUT_VERSION_RETENTION_CAP = 50;

async function enforceLayoutVersionRetention(supabase: Any, siteLayoutId: string): Promise<void> {
  const { data: versions } = await supabase
    .from("cms_site_layout_versions")
    .select("id")
    .eq("site_layout_id", siteLayoutId)
    .order("version_number", { ascending: false });
  const stale = (versions ?? []).slice(LAYOUT_VERSION_RETENTION_CAP);
  if (stale.length > 0) {
    await supabase.from("cms_site_layout_versions").delete().in("id", stale.map((v: Any) => v.id));
  }
}

async function snapshotLayoutVersion(supabase: Any, layout: Any, userId: string, label: string | null = null): Any {
  const { data: last } = await supabase
    .from("cms_site_layout_versions")
    .select("version_number")
    .eq("site_layout_id", layout.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersionNumber = (last?.version_number ?? 0) + 1;
  const { data: version, error } = await supabase
    .from("cms_site_layout_versions")
    .insert({
      workspace_id: layout.workspace_id,
      site_layout_id: layout.id,
      version_number: nextVersionNumber,
      label,
      builder_data: layout.builder_data,
      html_content: layout.html_content,
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw error;
  await enforceLayoutVersionRetention(supabase, layout.id);
  return version;
}

export const publishSiteLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: row, error } = await supabase
      .from("cms_site_layouts")
      .update({ status: "published" })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    await snapshotLayoutVersion(supabase, row, userId);
    return row;
  });

export const listSiteLayoutVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ siteLayoutId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_site_layout_versions")
      .select("id, version_number, label, created_at, created_by")
      .eq("site_layout_id", data.siteLayoutId)
      .order("version_number", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const revertSiteLayoutToVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid(), versionNumber: z.number().int().positive() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: sourceVersion, error: sourceError } = await supabase
      .from("cms_site_layout_versions")
      .select("builder_data, html_content, label")
      .eq("site_layout_id", data.id)
      .eq("version_number", data.versionNumber)
      .single();
    if (sourceError) throw sourceError;

    const { data: row, error } = await supabase
      .from("cms_site_layouts")
      .update({
        builder_data: sourceVersion.builder_data,
        html_content: sourceVersion.html_content,
        status: "published",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;

    await snapshotLayoutVersion(
      supabase,
      row,
      userId,
      `Revert to v${data.versionNumber}${sourceVersion.label ? ` (${sourceVersion.label})` : ""}`,
    );
    return row;
  });

export const listSiteLayouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid(), type: z.enum(["header", "footer", "megamenu"]).optional() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    let query = supabase.from("cms_site_layouts").select("*").eq("workspace_id", data.workspaceId);
    if (data.type) query = query.eq("type", data.type);
    const { data: rows, error } = await query.order("sort_order", { ascending: true });
    if (error) throw error;
    return rows;
  });

export const deleteSiteLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_site_layouts").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

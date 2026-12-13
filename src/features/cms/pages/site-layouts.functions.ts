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

export const publishSiteLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_site_layouts")
      .update({ status: "published" })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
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

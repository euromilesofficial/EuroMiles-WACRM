/**
 * Page CRUD + publish. A page IS its builder_data document (Mailpurse
 * Page.php shape) — distinct from content/entries.functions.ts's typed
 * content-type entries. html_content is a cached render, refreshed via
 * ../builder/render.ts on every save, matching Mailpurse's own
 * applyBuilderHtml()-on-save pattern (MAILPURSE_CMS_CATALOG.md §1.4).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { validateDocument, emptyDocument, type BuilderDocument } from "../builder/schema";
import { renderDocument } from "../builder/render";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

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
}) as z.ZodType<BuilderDocument>;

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

    const { data: row, error } = await supabase
      .from("cms_pages")
      .insert({
        workspace_id: data.workspaceId,
        title: data.title,
        slug: data.slug ? slugify(data.slug) : slugify(data.title),
        builder_data: doc,
        html_content: renderDocument(doc),
        status: "draft",
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const saveDraftSchema = z.object({
  id: z.string().uuid(),
  builderData: builderDocumentSchema,
  title: z.string().min(1).max(200).optional(),
});

/** Saves builder_data and refreshes the cached html_content — does not change publish status. */
export const savePageDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveDraftSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const validated = validateDocument(data.builderData, "page");
    const html = renderDocument(validated);

    const patch: Record<string, unknown> = {
      builder_data: validated,
      html_content: html,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    };
    if (data.title) patch.title = data.title;

    const { data: row, error } = await supabase.from("cms_pages").update(patch).eq("id", data.id).select().single();
    if (error) throw error;
    return row;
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
    const { error } = await supabase.from("cms_pages").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

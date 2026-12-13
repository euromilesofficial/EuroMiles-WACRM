/**
 * Content type (ElmapiCMS: "collection") CRUD. Real server functions,
 * following this repo's own real convention exactly — see
 * src/lib/marketing/marketing.functions.ts for the pattern this copies:
 * createServerFn().validator().handler(), requireSupabaseAuth middleware
 * for context.supabase/context.userId, not the older .inputValidator()
 * style (confirmed the dominant real pattern: 987 vs 30 call sites).
 *
 * Targets supabase/migrations/..._cms_core.sql's cms_content_types table.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const createContentTypeSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).optional(),
  isSingleton: z.boolean().optional().default(false),
});

export const createContentType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createContentTypeSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const slug = data.slug ? slugify(data.slug) : slugify(data.name);
    const { data: row, error } = await supabase
      .from("cms_content_types")
      .insert({
        workspace_id: data.workspaceId,
        name: data.name,
        slug,
        is_singleton: data.isSingleton,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const updateContentTypeSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  isSingleton: z.boolean().optional(),
});

export const updateContentType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => updateContentTypeSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) patch.name = data.name;
    if (data.isSingleton !== undefined) patch.is_singleton = data.isSingleton;

    const { data: row, error } = await supabase
      .from("cms_content_types")
      .update(patch)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const idSchema = z.object({ id: z.string().uuid() });

export const deleteContentType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => idSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_content_types").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

const listContentTypesSchema = z.object({ workspaceId: z.string().uuid() });

export const listContentTypes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listContentTypesSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_content_types")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return rows;
  });

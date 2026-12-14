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

// ── Content-type templates (ElmapiCMS: CollectionTemplate) ─────────────────
// Reusable field-schema starter kits — save one content type's field layout,
// reapply it to create a new content type elsewhere. Distinct from the page/
// email template gallery (cms_templates), which stores builder_data body
// content, not field schemas.

const createContentTypeTemplateSchema = z.object({
  workspaceId: z.string().uuid(),
  contentTypeId: z.string().uuid(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

/** Snapshots an existing content type's fields into a reusable template. */
export const createContentTypeTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createContentTypeTemplateSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const [{ data: contentType, error: ctError }, { data: fields, error: fieldsError }] = await Promise.all([
      supabase.from("cms_content_types").select("is_singleton").eq("id", data.contentTypeId).single(),
      supabase
        .from("cms_fields")
        .select("id, parent_field_id, type, name, label, description, placeholder, options, validations, sort_order")
        .eq("content_type_id", data.contentTypeId)
        .order("sort_order", { ascending: true }),
    ]);
    if (ctError) throw ctError;
    if (fieldsError) throw fieldsError;

    const idToIndex = new Map((fields ?? []).map((f: Any, i: number) => [f.id, i]));
    const templateFields = (fields ?? []).map((f: Any) => ({
      parent_index: f.parent_field_id != null ? (idToIndex.get(f.parent_field_id) ?? null) : null,
      type: f.type,
      name: f.name,
      label: f.label,
      description: f.description,
      placeholder: f.placeholder,
      options: f.options,
      validations: f.validations,
      sort_order: f.sort_order,
    }));

    const { data: row, error } = await supabase
      .from("cms_content_type_templates")
      .insert({
        workspace_id: data.workspaceId,
        name: data.name,
        description: data.description ?? null,
        fields: templateFields,
        is_singleton: contentType.is_singleton,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const listContentTypeTemplatesSchema = z.object({ workspaceId: z.string().uuid() });

export const listContentTypeTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listContentTypeTemplatesSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_content_type_templates")
      .select("id, name, description, is_singleton, created_at")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const deleteContentTypeTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => idSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_content_type_templates").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

const createContentTypeFromTemplateSchema = z.object({
  workspaceId: z.string().uuid(),
  templateId: z.string().uuid(),
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).optional(),
});

/** Creates a brand-new content type and fields from a saved template — fields get fresh ids, parent_index resolved back into real parent_field_id links. */
export const createContentTypeFromTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createContentTypeFromTemplateSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: template, error: templateError } = await supabase
      .from("cms_content_type_templates")
      .select("fields, is_singleton")
      .eq("id", data.templateId)
      .single();
    if (templateError) throw templateError;

    const slug = data.slug ? slugify(data.slug) : slugify(data.name);
    const { data: contentType, error: ctError } = await supabase
      .from("cms_content_types")
      .insert({ workspace_id: data.workspaceId, name: data.name, slug, is_singleton: template.is_singleton, created_by: userId })
      .select()
      .single();
    if (ctError) throw ctError;

    const templateFields = (template.fields ?? []) as Array<Record<string, Any>>;
    // Insert parentless fields first so their real ids exist before any
    // child field's parent_field_id is resolved against them.
    const newIds: (string | null)[] = new Array(templateFields.length).fill(null);
    const order = templateFields
      .map((_, i) => i)
      .sort((a, b) => (templateFields[a].parent_index == null ? 0 : 1) - (templateFields[b].parent_index == null ? 0 : 1));

    for (const i of order) {
      const f = templateFields[i];
      const parentField = f.parent_index != null ? newIds[f.parent_index] : null;
      const { data: fieldRow, error: fieldError } = await supabase
        .from("cms_fields")
        .insert({
          workspace_id: data.workspaceId,
          content_type_id: contentType.id,
          parent_field_id: parentField,
          type: f.type,
          name: f.name,
          label: f.label,
          description: f.description,
          placeholder: f.placeholder,
          options: f.options,
          validations: f.validations,
          sort_order: f.sort_order ?? 0,
        })
        .select("id")
        .single();
      if (fieldError) throw fieldError;
      newIds[i] = fieldRow.id;
    }

    return contentType;
  });

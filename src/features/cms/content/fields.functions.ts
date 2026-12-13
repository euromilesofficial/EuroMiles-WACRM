/**
 * Field-definition CRUD for a content type (ElmapiCMS: collection_fields).
 * Same real convention as content-types.functions.ts.
 * Field types come from ../reference/field-types.ts (CMS_FIELD_TYPES) —
 * validated here, not duplicated.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { CMS_FIELD_TYPES } from "../reference/field-types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const validationSchema = z
  .object({
    required: z.boolean().optional(),
    unique: z.boolean().optional(),
    minLength: z.number().optional(),
    maxLength: z.number().optional(),
    pattern: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .optional();

const createFieldSchema = z.object({
  workspaceId: z.string().uuid(),
  contentTypeId: z.string().uuid(),
  parentFieldId: z.string().uuid().optional(),
  type: z.enum(CMS_FIELD_TYPES),
  name: z.string().min(1).max(100),
  label: z.string().min(1).max(150),
  description: z.string().optional(),
  placeholder: z.string().optional(),
  options: z.record(z.unknown()).optional(),
  validations: validationSchema,
  sortOrder: z.number().optional().default(0),
});

export const createField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createFieldSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_fields")
      .insert({
        workspace_id: data.workspaceId,
        content_type_id: data.contentTypeId,
        parent_field_id: data.parentFieldId ?? null,
        type: data.type,
        name: data.name,
        label: data.label,
        description: data.description ?? null,
        placeholder: data.placeholder ?? null,
        options: data.options ?? null,
        validations: data.validations ?? null,
        sort_order: data.sortOrder,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const updateFieldSchema = z.object({
  id: z.string().uuid(),
  label: z.string().min(1).max(150).optional(),
  description: z.string().optional(),
  placeholder: z.string().optional(),
  options: z.record(z.unknown()).optional(),
  validations: validationSchema,
  sortOrder: z.number().optional(),
});

export const updateField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => updateFieldSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const patch: Record<string, unknown> = {};
    if (data.label !== undefined) patch.label = data.label;
    if (data.description !== undefined) patch.description = data.description;
    if (data.placeholder !== undefined) patch.placeholder = data.placeholder;
    if (data.options !== undefined) patch.options = data.options;
    if (data.validations !== undefined) patch.validations = data.validations;
    if (data.sortOrder !== undefined) patch.sort_order = data.sortOrder;

    const { data: row, error } = await supabase.from("cms_fields").update(patch).eq("id", data.id).select().single();
    if (error) throw error;
    return row;
  });

const idSchema = z.object({ id: z.string().uuid() });

export const deleteField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => idSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_fields").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

const reorderFieldsSchema = z.object({
  contentTypeId: z.string().uuid(),
  orderedFieldIds: z.array(z.string().uuid()).min(1),
});

export const reorderFields = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => reorderFieldsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    await Promise.all(
      data.orderedFieldIds.map((id, index) =>
        supabase.from("cms_fields").update({ sort_order: index }).eq("id", id).eq("content_type_id", data.contentTypeId),
      ),
    );
    return { ok: true };
  });

const listFieldsSchema = z.object({ contentTypeId: z.string().uuid() });

export const listFields = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listFieldsSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_fields")
      .select("*")
      .eq("content_type_id", data.contentTypeId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return rows;
  });

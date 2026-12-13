/**
 * Self-hosted template gallery CRUD + "apply to page/campaign" actions.
 * Targets supabase/migrations/..._cms_templates.sql. Built-ins have
 * workspace_id NULL; a workspace's own saved templates are scoped normally.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { renderDocument } from "../builder/render";
import { renderEmailDocument, renderPlainText } from "../email/email-renderer";
import { resolveNavMenus } from "../reference/menu-builder";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const listTemplatesSchema = z.object({
  workspaceId: z.string().uuid(),
  kind: z.enum(["page", "email"]),
});

/** Lists built-in templates (workspace_id IS NULL) plus this workspace's own saved ones. */
export const listTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => listTemplatesSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_templates")
      .select("*, cms_template_categories(name)")
      .eq("kind", data.kind)
      .eq("is_active", true)
      .or(`workspace_id.is.null,workspace_id.eq.${data.workspaceId}`)
      .order("is_built_in", { ascending: false })
      .order("usage_count", { ascending: false });
    if (error) throw error;
    return rows;
  });

const saveAsTemplateSchema = z.object({
  workspaceId: z.string().uuid(),
  kind: z.enum(["page", "email"]),
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  builderData: z.record(z.unknown()),
});

/** Saves the current page/campaign builder_data as a reusable template for this workspace. */
export const saveAsTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveAsTemplateSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const { data: row, error } = await supabase
      .from("cms_templates")
      .insert({
        workspace_id: data.workspaceId,
        kind: data.kind,
        name: data.name,
        description: data.description ?? null,
        builder_data: data.builderData,
        is_built_in: false,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

const applyToPageSchema = z.object({ templateId: z.string().uuid(), pageId: z.string().uuid() });

/** Copies a template's builder_data onto an existing page, re-rendering its cached HTML, and bumps the template's usage_count. */
export const applyTemplateToPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => applyToPageSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;

    const { data: template, error: templateError } = await supabase
      .from("cms_templates")
      .select("builder_data, usage_count")
      .eq("id", data.templateId)
      .single();
    if (templateError) throw templateError;

    const menus = await resolveNavMenus(supabase, template.builder_data as Any);
    const html = renderDocument(template.builder_data as Any, { menus, pageId: data.pageId });
    const { data: page, error } = await supabase
      .from("cms_pages")
      .update({ builder_data: template.builder_data, html_content: html, updated_by: userId, updated_at: new Date().toISOString() })
      .eq("id", data.pageId)
      .select()
      .single();
    if (error) throw error;

    await supabase.from("cms_templates").update({ usage_count: (template.usage_count ?? 0) + 1 }).eq("id", data.templateId);
    return page;
  });

const applyToCampaignSchema = z.object({ templateId: z.string().uuid(), campaignId: z.string().uuid() });

export const applyTemplateToCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => applyToCampaignSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;

    const { data: template, error: templateError } = await supabase
      .from("cms_templates")
      .select("builder_data, usage_count")
      .eq("id", data.templateId)
      .single();
    if (templateError) throw templateError;

    const html = await renderEmailDocument(template.builder_data as Any);
    const { data: campaign, error } = await supabase
      .from("cms_email_campaigns")
      .update({
        builder_data: template.builder_data,
        html_content: html,
        plain_text_content: renderPlainText(html),
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.campaignId)
      .select()
      .single();
    if (error) throw error;

    await supabase.from("cms_templates").update({ usage_count: (template.usage_count ?? 0) + 1 }).eq("id", data.templateId);
    return campaign;
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_templates").delete().eq("id", data.id).eq("is_built_in", false);
    if (error) throw error;
    return { ok: true };
  });

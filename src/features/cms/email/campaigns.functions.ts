/**
 * Email campaign composer CRUD — content only (subject/from/reply-to/
 * builder_data/variants). Sending/scheduling stays this CRM's own
 * automation/workflow layer, not rebuilt here — see
 * UNIFIED_BUILD_SPEC_V2.md §2. Targets supabase/migrations/..._cms_email.sql.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { validateDocument, emptyDocument } from "../builder/schema";
import { renderEmailDocument, renderPlainText } from "./email-renderer";
import { personalizeContent, type MergeTagRecipient } from "./merge-tags";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const createCampaignSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(300),
  fromName: z.string().optional(),
  fromEmail: z.string().email().optional(),
  replyTo: z.string().email().optional(),
});

export const createEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createCampaignSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const userId = context.userId;
    const doc = emptyDocument();
    const html = await renderEmailDocument(doc);

    const { data: row, error } = await supabase
      .from("cms_email_campaigns")
      .insert({
        workspace_id: data.workspaceId,
        name: data.name,
        subject: data.subject,
        from_name: data.fromName ?? null,
        reply_to: data.replyTo ?? null,
        from_email: data.fromEmail ?? null,
        builder_data: doc,
        html_content: html,
        plain_text_content: renderPlainText(html),
        status: "draft",
        created_by: userId,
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

const saveDraftSchema = z.object({
  id: z.string().uuid(),
  subject: z.string().min(1).max(300).optional(),
  previewText: z.string().optional(),
  builderData: builderDocumentSchema,
});

/** Saves builder_data (email mode) and refreshes the cached HTML + plain text. */
export const saveEmailCampaignDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => saveDraftSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const validated = validateDocument(data.builderData as Any, "email");
    const html = await renderEmailDocument(validated);

    const patch: Record<string, unknown> = {
      builder_data: validated,
      html_content: html,
      plain_text_content: renderPlainText(html),
      updated_at: new Date().toISOString(),
    };
    if (data.subject) patch.subject = data.subject;
    if (data.previewText !== undefined) patch.preview_text = data.previewText;

    const { data: row, error } = await supabase.from("cms_email_campaigns").update(patch).eq("id", data.id).select().single();
    if (error) throw error;
    return row;
  });

const createVariantSchema = z.object({
  campaignId: z.string().uuid(),
  name: z.string().min(1).max(50),
  subject: z.string().optional(),
  splitPercentage: z.number().min(0).max(100).optional(),
});

export const createEmailCampaignVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => createVariantSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_email_campaign_variants")
      .insert({
        campaign_id: data.campaignId,
        name: data.name,
        subject: data.subject ?? null,
        split_percentage: data.splitPercentage ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const listEmailCampaigns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ workspaceId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_email_campaigns")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return rows;
  });

export const deleteEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_email_campaigns").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

const sampleRecipientSchema = z.object({
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  email: z.string().optional(),
  full_name: z.string().optional(),
  unsubscribe_url: z.string().optional(),
  custom_fields: z.record(z.unknown()).optional(),
});

const previewSchema = z.object({
  id: z.string().uuid(),
  sampleRecipient: sampleRecipientSchema.optional(),
});

/**
 * Renders the campaign's cached HTML/subject with merge tags resolved for
 * one sample recipient — the actual consumer of merge-tags.ts's
 * personalizeContent(), previously written but never called anywhere.
 * Real per-recipient personalization at send time belongs to this CRM's
 * own sending/automation layer, which is out of scope here; this is the
 * composer-side "preview as a real subscriber would see it" action.
 */
export const previewEmailCampaignPersonalized = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => previewSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: campaign, error } = await supabase
      .from("cms_email_campaigns")
      .select("subject, html_content, plain_text_content")
      .eq("id", data.id)
      .single();
    if (error) throw error;

    const recipient: MergeTagRecipient = data.sampleRecipient ?? {
      first_name: "Jordan",
      last_name: "Lee",
      email: "jordan@example.com",
      unsubscribe_url: "#unsubscribe",
    };

    return {
      subject: personalizeContent(campaign.subject ?? "", recipient),
      html: personalizeContent(campaign.html_content ?? "", recipient),
      plainText: personalizeContent(campaign.plain_text_content ?? "", recipient),
    };
  });

const generateEmailTextSchema = z.object({
  emailType: z.string().min(1).max(100),
});

/**
 * Standalone single-shot AI email-text generator — ports
 * Customer\AiToolController::generateEmailText (Mailpurse), a separate,
 * smaller system from the tool-calling PageBuilderAiAgent (ai-agent/agent.ts).
 * No multi-turn tool-calling here, one prompt/response call via the real
 * ai-gateway.server.ts, same as src/lib/ai/conversation/language.server.ts's
 * pattern.
 */
export const generateEmailText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => generateEmailTextSchema.parse(v))
  .handler(async ({ data }) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

    const { createDirectGeminiProvider } = await import("@/lib/ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createDirectGeminiProvider(apiKey);
    const model = gateway("gemini-2.5-flash");

    const { text } = await generateText({
      model,
      system: "Write an email. Include a subject line and the email body. Respond as JSON: { \"subject\": string, \"body\": string }.",
      prompt: `Email type: ${data.emailType}.`,
    });

    try {
      const parsed = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? "{}") as { subject?: string; body?: string };
      return { subject: parsed.subject ?? "", body: parsed.body ?? text };
    } catch {
      return { subject: "", body: text };
    }
  });

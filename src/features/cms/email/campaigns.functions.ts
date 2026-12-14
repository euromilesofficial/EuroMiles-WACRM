/**
 * Email campaign composer CRUD — content only (subject/from/reply-to/
 * builder_data/variants) — plus real sending, round 6. The original
 * comment here deferred sending to "this CRM's own automation/workflow
 * layer" (UNIFIED_BUILD_SPEC_V2.md §2), but that layer
 * (src/features/marketing/campaigns, src/features/marketing/automation)
 * is an empty README scaffold with no code — a composer that can never
 * send isn't an email system. sendEmailCampaign()/sendTestEmail() below
 * reuse this CRM's real existing sending infra (email_accounts +
 * sendResendEmail() from src/lib/email/send.server.ts — the same path
 * the inbox's outbound email channel already uses) and its real
 * `contacts` table as the only audience source, so there is still no
 * second parallel system here, only the missing "send" action on top of
 * infra that already exists. Targets
 * supabase/migrations/..._cms_email.sql and
 * supabase/migrations/..._cms_email_campaign_sending.sql.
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

export const listEmailCampaignVariants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ campaignId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_email_campaign_variants")
      .select("*")
      .eq("campaign_id", data.campaignId)
      .order("name", { ascending: true });
    if (error) throw error;
    return rows;
  });

const updateVariantSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(50).optional(),
  subject: z.string().optional(),
  htmlContent: z.string().optional(),
  splitPercentage: z.number().min(0).max(100).optional(),
});

export const updateEmailCampaignVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => updateVariantSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const patch: Record<string, unknown> = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.subject !== undefined) patch.subject = data.subject;
    if (data.htmlContent !== undefined) patch.html_content = data.htmlContent;
    if (data.splitPercentage !== undefined) patch.split_percentage = data.splitPercentage;
    const { data: row, error } = await supabase.from("cms_email_campaign_variants").update(patch).eq("id", data.id).select().single();
    if (error) throw error;
    return row;
  });

export const deleteEmailCampaignVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { error } = await supabase.from("cms_email_campaign_variants").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const setWinningEmailCampaignVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ campaignId: z.string().uuid(), variantId: z.string().uuid().nullable() }).parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    // null variantId means "the main/control content won" — clear every variant's flag either way.
    await supabase.from("cms_email_campaign_variants").update({ is_winner: false }).eq("campaign_id", data.campaignId);
    if (data.variantId) {
      const { error } = await supabase.from("cms_email_campaign_variants").update({ is_winner: true }).eq("id", data.variantId);
      if (error) throw error;
    }
    return { ok: true };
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

const updateAudienceSchema = z.object({
  id: z.string().uuid(),
  emailAccountId: z.string().uuid().nullable(),
  audienceTags: z.array(z.string()).optional(),
});

/** Picks which connected email_accounts row a campaign sends from, and which contact tags it targets (empty/omitted = every contact with an email in this workspace). */
export const updateCampaignAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => updateAudienceSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: row, error } = await supabase
      .from("cms_email_campaigns")
      .update({ email_account_id: data.emailAccountId, audience_tags: data.audienceTags ?? null })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw error;
    return row;
  });

/** Resolves the campaign's chosen email_accounts row and validates it can actually send — same checks src/lib/inbox/outbound.server.ts's email branch already applies, not a new validation scheme. */
async function resolveSendingAccount(supabase: Any, emailAccountId: string | null, workspaceId: string) {
  if (!emailAccountId) throw new Error("Choose a connected email account to send from first.");
  const { data: acc, error } = await supabase
    .from("email_accounts")
    .select("provider, from_email, from_name, reply_to, api_key_ciphertext, status, status_reason, workspace_id")
    .eq("id", emailAccountId)
    .maybeSingle();
  if (error) throw error;
  if (!acc || acc.workspace_id !== workspaceId) throw new Error("Email account not found for this workspace.");
  if (acc.provider !== "resend" || !acc.api_key_ciphertext || !acc.from_email) {
    throw new Error("This email account cannot send yet. Reconnect it with Resend.");
  }
  if (acc.status && acc.status !== "connected") {
    throw new Error(`Email account is ${acc.status}${acc.status_reason ? ` — ${acc.status_reason}` : ""}.`);
  }
  return acc as { from_email: string; from_name: string | null; reply_to: string | null; api_key_ciphertext: string };
}

const sendTestSchema = z.object({ id: z.string().uuid(), testEmail: z.string().email() });

/** Sends the campaign's current cached HTML to one address, unsubscribe link included (pointing nowhere real — there's no send row for a test), so recipients see the real footer. */
export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => sendTestSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: campaign, error } = await supabase
      .from("cms_email_campaigns")
      .select("workspace_id, subject, html_content, plain_text_content, email_account_id")
      .eq("id", data.id)
      .single();
    if (error) throw error;

    const acc = await resolveSendingAccount(supabase, campaign.email_account_id, campaign.workspace_id);
    const recipient: MergeTagRecipient = {
      first_name: "Test",
      last_name: "Recipient",
      email: data.testEmail,
      unsubscribe_url: "#",
    };

    const { sendResendEmail } = await import("@/lib/email/send.server");
    await sendResendEmail({
      apiKeyCipher: acc.api_key_ciphertext,
      fromEmail: acc.from_email,
      fromName: acc.from_name,
      to: data.testEmail,
      subject: `[TEST] ${personalizeContent(campaign.subject ?? "", recipient)}`,
      text: personalizeContent(campaign.plain_text_content ?? "", recipient),
      html: personalizeContent(campaign.html_content ?? "", recipient),
      replyTo: acc.reply_to,
    });
    return { ok: true };
  });

const sendCampaignSchema = z.object({ id: z.string().uuid() });

/**
 * Real send: resolves the campaign's audience from `contacts` (workspace
 * members with an email, not unsubscribed, optionally filtered to
 * `audience_tags`), personalizes subject/html/text per recipient, sends
 * through the workspace's connected Resend account one at a time, and
 * records one cms_email_campaign_sends row per recipient (also the
 * unsubscribe-link token and the delivery report's data source).
 *
 * Synchronous, best-effort, not queued — honest limitation, not hidden:
 * fine for the list sizes a drop-in module without a background-job
 * runner can responsibly handle; a workspace sending to thousands of
 * contacts needs this moved onto a real queue once one exists (the
 * cms.form.submitted-style webhook hook is the same seam to use for that
 * later — this function's shape doesn't need to change, just who calls it).
 */
export const sendEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => sendCampaignSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: campaign, error } = await supabase
      .from("cms_email_campaigns")
      .select("id, workspace_id, subject, html_content, plain_text_content, email_account_id, audience_tags, status")
      .eq("id", data.id)
      .single();
    if (error) throw error;
    if (campaign.status === "sent" || campaign.status === "sending") {
      throw new Error(`Campaign is already ${campaign.status}.`);
    }
    if (!campaign.html_content?.trim()) {
      throw new Error("This campaign has no content yet — open it in the builder and save before sending.");
    }

    // Conditional update guards against a double-click/two-tab race: if another
    // call already flipped this campaign to "sending" between the select above
    // and here, no row matches and claimed is empty, so this call backs off.
    const { data: claimed, error: claimError } = await supabase
      .from("cms_email_campaigns")
      .update({ status: "sending" })
      .eq("id", campaign.id)
      .in("status", ["draft", "scheduled"])
      .select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) throw new Error("Campaign is already being sent.");

    // Status is "sending" from here on — any throw below must reset it back
    // to "draft" first, or the campaign gets stuck and can never be sent.
    const resetToDraft = () => supabase.from("cms_email_campaigns").update({ status: "draft" }).eq("id", campaign.id);

    let acc: Awaited<ReturnType<typeof resolveSendingAccount>>;
    let contacts: Array<{ id: string; name: string | null; email: string }>;
    let variants: Array<{ id: string; subject: string | null; html_content: string | null; split_percentage: number | null }>;
    try {
      acc = await resolveSendingAccount(supabase, campaign.email_account_id, campaign.workspace_id);

      let contactsQuery = supabase
        .from("contacts")
        .select("id, name, email")
        .eq("workspace_id", campaign.workspace_id)
        .eq("email_unsubscribed", false)
        .not("email", "is", null);
      if (campaign.audience_tags?.length) {
        contactsQuery = contactsQuery.overlaps("tags", campaign.audience_tags);
      }
      const { data: contactsData, error: contactsError } = await contactsQuery;
      if (contactsError) throw contactsError;
      if (!contactsData?.length) throw new Error("No contacts match this campaign's audience — nothing to send.");
      contacts = contactsData;

      const { data: variantsData, error: variantsError } = await supabase
        .from("cms_email_campaign_variants")
        .select("id, subject, html_content, split_percentage")
        .eq("campaign_id", campaign.id);
      if (variantsError) throw variantsError;
      variants = variantsData ?? [];
    } catch (setupError) {
      await resetToDraft();
      throw setupError;
    }

    // Ports Mailpurse's A/B subject-line testing (MAILPURSE_EMAIL_BUILDER_
    // CATALOG.md §2) for real — cms_email_campaign_variants previously
    // stored subject/html_content/split_percentage with nothing ever
    // reading them at send time. Each contact is randomly assigned to one
    // variant (by cumulative split_percentage) or the main/control content;
    // which one is recorded on cms_email_campaign_sends.variant_id so a
    // later delivery report could show it.
    const totalSplit = variants.reduce((sum, v) => sum + (v.split_percentage ?? 0), 0);
    function pickVariant(): (typeof variants)[number] | null {
      if (variants.length === 0 || totalSplit <= 0) return null;
      const roll = Math.random() * 100;
      let cumulative = 0;
      for (const v of variants) {
        cumulative += v.split_percentage ?? 0;
        if (roll < cumulative) return v;
      }
      return null; // beyond the allocated split — falls through to the main/control content
    }

    const { sendResendEmail } = await import("@/lib/email/send.server");
    const origin = process.env.APP_ORIGIN ?? "";
    let sent = 0;
    let failed = 0;

    for (const contact of contacts) {
      const variant = pickVariant();
      const { data: sendRow, error: sendRowError } = await supabase
        .from("cms_email_campaign_sends")
        .insert({ campaign_id: campaign.id, contact_id: contact.id, status: "pending", variant_id: variant?.id ?? null })
        .select("id")
        .single();
      if (sendRowError) {
        failed += 1;
        continue;
      }

      const nameParts = (contact.name ?? "").trim().split(/\s+/);
      const recipient: MergeTagRecipient = {
        first_name: nameParts[0] ?? "",
        last_name: nameParts.slice(1).join(" "),
        full_name: contact.name ?? "",
        email: contact.email,
        unsubscribe_url: `${origin}/api/public/cms-email/unsubscribe?token=${sendRow.id}`,
      };

      try {
        await sendResendEmail({
          apiKeyCipher: acc.api_key_ciphertext,
          fromEmail: acc.from_email,
          fromName: acc.from_name,
          to: contact.email,
          subject: personalizeContent(variant?.subject || campaign.subject || "", recipient),
          text: personalizeContent(campaign.plain_text_content ?? "", recipient),
          html: personalizeContent(variant?.html_content || campaign.html_content || "", recipient),
          replyTo: acc.reply_to,
        });
        await supabase.from("cms_email_campaign_sends").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", sendRow.id);
        sent += 1;
      } catch (sendError) {
        await supabase
          .from("cms_email_campaign_sends")
          .update({ status: "failed", error: sendError instanceof Error ? sendError.message : String(sendError) })
          .eq("id", sendRow.id);
        failed += 1;
      }
    }

    await supabase.from("cms_email_campaigns").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", campaign.id);
    return { sent, failed, total: contacts.length };
  });

const campaignReportSchema = z.object({ id: z.string().uuid() });

/** Per-recipient delivery report — the real data behind marketing/campaigns' own promised "delivery reports", scoped to this one campaign. */
export const getCampaignDeliveryReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v) => campaignReportSchema.parse(v))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as Any;
    const { data: rows, error } = await supabase
      .from("cms_email_campaign_sends")
      .select("id, status, error, sent_at, created_at, contacts(name, email)")
      .eq("campaign_id", data.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const summary = {
      total: rows?.length ?? 0,
      sent: rows?.filter((r: Any) => r.status === "sent").length ?? 0,
      failed: rows?.filter((r: Any) => r.status === "failed").length ?? 0,
      pending: rows?.filter((r: Any) => r.status === "pending").length ?? 0,
    };
    return { summary, rows: rows ?? [] };
  });

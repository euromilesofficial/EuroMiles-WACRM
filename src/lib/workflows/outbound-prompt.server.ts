/**
 * Outbound prompt helper for workflow nodes that need to *ask* something
 * (`logic.wait_for_reply`, `control.ask_question`).
 *
 * Kept separate from the engine so the "how do we send" question has exactly
 * one answer: enqueue a row in `message_outbox`, which the existing
 * `drainOutbox()` cron worker already delivers, retries and dead-letters.
 *
 * Never throws for a resolvable-but-unconfigured workspace: a node that cannot
 * find a channel still parks the run (a human may answer through the inbox),
 * and the step output records `sent: false` with the reason.
 */
import { sbAny } from "@/lib/supabase/untyped";
import { trackLinksInText } from "@/lib/tracking/links.server";
import type { SupabaseLike } from "./engine.server";

export type PromptSendInput = {
  workspaceId: string;
  text: string;
  contactId?: string | null;
  conversationId?: string | null;
  channelAccountId?: string | null;
  idempotencyKey?: string | null;
};

export type PromptSendResult = {
  sent: boolean;
  outbox_id?: string;
  to_address?: string;
  reason?: "no_text" | "no_contact" | "no_address" | "no_channel" | "insert_failed" | "dry_run";
  error?: string;
};

export async function sendWorkflowPrompt(
  supabase: SupabaseLike,
  input: PromptSendInput,
): Promise<PromptSendResult> {
  const rawText = String(input.text ?? "").trim();
  if (!rawText) return { sent: false, reason: "no_text" };
  // Wrap any http(s) links so a tap is recorded and can fire
  // `trigger.link.clicked`. No-op when link tracking is not configured.
  const text = trackLinksInText(rawText, {
    workspaceId: input.workspaceId,
    contactId: input.contactId ?? null,
    conversationId: input.conversationId ?? null,
  }).text;
  if (!input.contactId) return { sent: false, reason: "no_contact" };

  const db = sbAny(supabase);

  const { data: contact } = await db
    .from("contacts")
    .select("id, phone, whatsapp")
    .eq("id", input.contactId)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();

  const toAddress = String(
    (contact as { whatsapp?: string | null } | null)?.whatsapp ||
      (contact as { phone?: string | null } | null)?.phone ||
      "",
  ).trim();
  if (!toAddress) return { sent: false, reason: "no_address" };

  let channelAccountId = String(input.channelAccountId ?? "").trim();
  if (!channelAccountId) {
    // Fall back to the workspace's most recently connected channel.
    const { data: account } = await db
      .from("channel_accounts")
      .select("id")
      .eq("workspace_id", input.workspaceId)
      .eq("status", "connected")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    channelAccountId = String((account as { id?: string } | null)?.id ?? "");
  }
  if (!channelAccountId) return { sent: false, reason: "no_channel" };

  const { data: channel } = await db
    .from("channel_accounts")
    .select("id, provider")
    .eq("id", channelAccountId)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  const provider = String((channel as { provider?: string } | null)?.provider ?? "whatsapp_cloud");

  const { data: row, error } = await db
    .from("message_outbox")
    .insert({
      workspace_id: input.workspaceId,
      channel_account_id: channelAccountId,
      conversation_id: input.conversationId ?? null,
      provider,
      to_address: toAddress,
      payload: { type: "text", to: toAddress, text },
      idempotency_key: input.idempotencyKey ?? null,
      status: "queued",
    })
    .select("id")
    .single();

  if (error) return { sent: false, reason: "insert_failed", error: error.message, to_address: toAddress };
  return { sent: true, outbox_id: String((row as { id?: string } | null)?.id ?? ""), to_address: toAddress };
}

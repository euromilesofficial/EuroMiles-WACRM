/**
 * Inbound-message and delivery-receipt workflow triggers.
 *
 * Eleven registered trigger node types had no emit call site: the eight
 * `*.message.received` family members, `message.delivered`, `message.read` and
 * `template.delivered`. Every channel webhook stored its row and returned, so a
 * graph built on "when a customer sends a message" — which is what every shipped
 * messaging template starts with — could be published and would never fire.
 *
 * Two rules hold across all of them:
 *
 *   1. **Only genuine inbound messages fan out.** An echo of the agent's own
 *      reply (WhatsApp coexistence) is outbound traffic and must never look like
 *      a customer message.
 *   2. **`replied_already` is always in the payload.** A single inbound message
 *      can reach a resumed parked run, the chatbot, and now an automation. Rather
 *      than pick a winner here, the workspace's graph is told whether a parked
 *      run already consumed the turn and decides for itself. That is the
 *      deliberate answer to "one message, two engines" — see
 *      `docs/workflow-trigger-wiring-audit.md`.
 *
 * Everything here is best-effort: callers have already committed the message, so
 * a workflow problem logs and returns. It never throws.
 */
import { sbAny } from "@/lib/supabase/untyped";
import { enqueueEventRuns } from "./fanout.server";
import type { SupabaseLike } from "./engine.server";

export type InboundChannel =
  | "whatsapp"
  | "instagram"
  | "messenger"
  | "telegram"
  | "email"
  | "sms"
  | "livechat";

/**
 * Channel-specific `*.message.received` types that are registered as nodes.
 * WhatsApp has no channel-specific name in the registry — it uses the generic
 * `trigger.message.received` and `trigger.omnichannel.message.received`.
 */
const CHANNEL_EVENT: Partial<Record<InboundChannel, string>> = {
  instagram: "trigger.instagram.message.received",
  messenger: "trigger.messenger.message.received",
  telegram: "trigger.telegram.message.received",
  email: "trigger.email.received",
  sms: "trigger.sms.received",
  livechat: "trigger.livechat.message.received",
};

export type InboundMessageEvent = {
  workspaceId: string;
  channel: InboundChannel;
  conversationId?: string | null;
  /** Resolved by the caller when it already has it; otherwise looked up once. */
  contactId?: string | null;
  messageId?: string | null;
  externalMessageId?: string | null;
  text?: string | null;
  messageType?: string | null;
  /** True when a parked workflow run already answered this inbound message. */
  repliedAlready?: boolean;
  occurredAt?: string | null;
  /** Provider-specific fields merged into the payload (subject, template name…). */
  extra?: Record<string, unknown>;
};

export type DeliveryReceiptEvent = {
  workspaceId: string;
  channel: InboundChannel;
  /** Only terminal-positive states fan out: delivered / read. */
  status: "delivered" | "read";
  messageId?: string | null;
  conversationId?: string | null;
  contactId?: string | null;
  externalMessageId?: string | null;
  /** True when the delivered message was an approved template. */
  isTemplate?: boolean;
  templateName?: string | null;
  occurredAt?: string | null;
};

/**
 * The event types one inbound message maps to. Pure, so the mapping is testable
 * without a database or a webhook.
 */
export function inboundMessageEventTypes(channel: InboundChannel): string[] {
  const types = ["trigger.message.received", "trigger.omnichannel.message.received"];
  const channelType = CHANNEL_EVENT[channel];
  if (channelType) types.push(channelType);
  return types;
}

/** The event types one delivery receipt maps to. */
export function deliveryReceiptEventTypes(receipt: {
  status: "delivered" | "read";
  isTemplate?: boolean;
}): string[] {
  if (receipt.status === "read") return ["trigger.message.read"];
  const types = ["trigger.message.delivered"];
  // A template's delivery is its own node because "did the template land" is a
  // different question from "did this message land", and campaigns ask the first.
  if (receipt.isTemplate) types.push("trigger.template.delivered");
  return types;
}

async function resolveContactId(
  supabase: SupabaseLike,
  conversationId: string | null | undefined,
): Promise<string | null> {
  if (!conversationId) return null;
  try {
    const { data } = await sbAny(supabase)
      .from("conversations")
      .select("contact_id")
      .eq("id", conversationId)
      .maybeSingle();
    return ((data as { contact_id?: string | null } | null)?.contact_id ?? null) as string | null;
  } catch {
    return null;
  }
}

/**
 * Fan an inbound message out to every automation listening on it.
 *
 * Returns the number of queue rows written, and 0 for every failure — callers do
 * not branch on it.
 */
export async function emitInboundMessageTriggers(
  supabase: SupabaseLike,
  event: InboundMessageEvent,
): Promise<number> {
  try {
    const contactId = event.contactId ?? (await resolveContactId(supabase, event.conversationId));
    // One idempotency key per message: a provider redelivery must not start a
    // second run for the same automation.
    const idempotencyKey = event.messageId
      ? `inbound:${event.messageId}`
      : event.externalMessageId
        ? `inbound:${event.channel}:${event.externalMessageId}`
        : null;

    const payload: Record<string, unknown> = {
      channel: event.channel,
      conversation_id: event.conversationId ?? null,
      contact_id: contactId,
      message_id: event.messageId ?? null,
      external_message_id: event.externalMessageId ?? null,
      text: event.text ?? null,
      message_type: event.messageType ?? null,
      replied_already: event.repliedAlready === true,
      occurred_at: event.occurredAt ?? new Date().toISOString(),
      ...(event.extra ?? {}),
    };

    let enqueued = 0;
    for (const eventType of inboundMessageEventTypes(event.channel)) {
      const result = await enqueueEventRuns(supabase, {
        workspaceId: event.workspaceId,
        eventType,
        payload: { ...payload, event: eventType },
        idempotencyKey,
      });
      enqueued += result.enqueued;
    }
    return enqueued;
  } catch (err) {
    console.error(
      `[workflows] inbound trigger fan-out (${event.channel}) failed:`,
      (err as Error).message,
    );
    return 0;
  }
}

/** Fan a delivery receipt out to `message.delivered` / `message.read` / `template.delivered`. */
export async function emitDeliveryReceiptTriggers(
  supabase: SupabaseLike,
  receipt: DeliveryReceiptEvent,
): Promise<number> {
  try {
    const contactId =
      receipt.contactId ?? (await resolveContactId(supabase, receipt.conversationId));

    const payload: Record<string, unknown> = {
      channel: receipt.channel,
      status: receipt.status,
      conversation_id: receipt.conversationId ?? null,
      contact_id: contactId,
      message_id: receipt.messageId ?? null,
      external_message_id: receipt.externalMessageId ?? null,
      is_template: receipt.isTemplate === true,
      template_name: receipt.templateName ?? null,
      occurred_at: receipt.occurredAt ?? new Date().toISOString(),
    };

    // Keyed by message + status, so a redelivered webhook for the same transition
    // does not start the automation twice, while "delivered" and "read" stay
    // distinct events.
    const idempotencyKey = receipt.externalMessageId
      ? `receipt:${receipt.channel}:${receipt.externalMessageId}:${receipt.status}`
      : receipt.messageId
        ? `receipt:${receipt.messageId}:${receipt.status}`
        : null;

    let enqueued = 0;
    for (const eventType of deliveryReceiptEventTypes(receipt)) {
      const result = await enqueueEventRuns(supabase, {
        workspaceId: receipt.workspaceId,
        eventType,
        payload: { ...payload, event: eventType },
        idempotencyKey,
      });
      enqueued += result.enqueued;
    }
    return enqueued;
  } catch (err) {
    console.error(
      `[workflows] delivery receipt fan-out (${receipt.channel}/${receipt.status}) failed:`,
      (err as Error).message,
    );
    return 0;
  }
}

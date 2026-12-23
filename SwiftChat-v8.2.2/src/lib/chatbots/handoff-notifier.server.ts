/**
 * Shared server-side human handoff notification & reminder helper.
 *
 * Ensures every chatbot escalation (Live Chat widget, WhatsApp, Social DMs,
 * SMS, Email, and Studio Playground) notifies active workspace agents in
 * `public.notifications` (`category = 'livechat_handoff'`) and supports manual
 * visitor follow-up reminders while waiting in queue.
 */
import { sbAny } from "@/lib/supabase/untyped";

export type HandoffNotificationKind = "initial" | "reminder";

export interface NotifyHandoffArgs {
  workspaceId: string;
  chatbotId: string;
  sessionId: string;
  channel: string;
  conversationId?: string | null;
  reason?: string | null;
  visitorLabel?: string | null;
  kind?: HandoffNotificationKind;
  waitSeconds?: number;
  note?: string | null;
}

function formatWaitDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export async function notifyWorkspaceHandoff(args: NotifyHandoffArgs): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const db = sbAny(supabaseAdmin);

    const [{ data: members }, { data: workspace }, { data: botRow }] = await Promise.all([
      db
        .from("workspace_members")
        .select("user_id, role")
        .eq("workspace_id", args.workspaceId)
        .eq("status", "active"),
      db.from("workspaces").select("organization_id").eq("id", args.workspaceId).maybeSingle(),
      db.from("chatbots").select("name").eq("id", args.chatbotId).maybeSingle(),
    ]);

    const organizationId = (workspace as { organization_id?: string } | null)?.organization_id;
    const recipientIds = Array.from(
      new Set(
        ((members ?? []) as Array<{ user_id: string; role?: string }>)
          .filter((m) => !m.role || m.role !== "viewer")
          .map((m) => m.user_id),
      ),
    );
    if (!organizationId || recipientIds.length === 0) return;

    const botName = (botRow as { name?: string } | null)?.name || "Chatbot";
    const channelLabel = args.channel.toUpperCase();
    const visitor = args.visitorLabel?.trim() || `Session ${args.sessionId.slice(0, 8)}`;
    const isReminder = args.kind === "reminder";

    const title = isReminder
      ? `Reminder: Visitor waiting for human agent (${channelLabel})`
      : `Human agent requested · ${channelLabel}`;

    const waitStr =
      typeof args.waitSeconds === "number" ? formatWaitDuration(args.waitSeconds) : null;
    const body = isReminder
      ? `${visitor} has been waiting${waitStr ? ` ${waitStr}` : ""} in ${botName}${
          args.note?.trim() ? ` — "${args.note.trim()}"` : " — please join the chat or reply."
        }`
      : `${visitor} requested a human teammate in ${botName}${
          args.reason?.trim() ? ` (${args.reason.trim()})` : ""
        }.`;

    const actionUrl = args.conversationId
      ? `/inbox?conversationId=${args.conversationId}`
      : `/chatbots/${args.chatbotId}`;

    const { error } = await db.from("notifications").insert(
      recipientIds.map((uid) => ({
        user_id: uid,
        organization_id: organizationId,
        channel: "in_app",
        status: "unread",
        category: "livechat_handoff",
        title,
        body,
        action_url: actionUrl,
        data: {
          workspace_id: args.workspaceId,
          chatbot_id: args.chatbotId,
          session_id: args.sessionId,
          conversation_id: args.conversationId ?? null,
          channel: args.channel,
          kind: args.kind ?? "initial",
          wait_seconds: args.waitSeconds ?? null,
        },
      })),
    );
    if (error) {
      console.warn("[handoff-notifier] failed to insert notifications:", error.message);
    }
  } catch (err) {
    console.warn("[handoff-notifier] notifyWorkspaceHandoff failed:", (err as Error).message);
  }
}

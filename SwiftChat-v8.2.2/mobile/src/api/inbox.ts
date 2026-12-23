/**
 * Data access for the omnichannel inbox.
 * All queries hit the SAME tables the web app uses (conversations, messages,
 * message_attachments, conversation_notes, contacts). RLS on the server
 * enforces per-user/workspace access — no additional client checks needed.
 */
import { supabase } from "@/api/supabase";
import { inActiveWorkspace } from "@/api/scope";
import { env } from "@/lib/env";

export type InboxView =
  | "all"
  | "unread"
  | "mine"
  | "unassigned"
  | "open"
  | "pending"
  | "resolved"
  | "pinned"
  | "starred"
  | "archived";

export type InboxSort = "recent" | "oldest" | "priority" | "unread";

export type InboxFilter = {
  view?: InboxView;
  channel?: string | null; // 'whatsapp' | 'email' | 'instagram' | 'webchat' | 'sms' | ...
  sort?: InboxSort;
  q?: string; // search on subject / preview / contact name, phone, email
  workspaceId?: string | null;
};

export type ConversationRow = {
  id: string;
  subject: string | null;
  channel: string | null;
  status: string | null;
  priority: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_from: string | null;
  last_message_status?: string | null;
  unread_count: number | null;
  assignee_id: string | null;
  contact_id: string | null;
  is_archived: boolean;
  metadata: Record<string, unknown>;
  contact_display_name?: string | null;
  contact_avatar_url?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
};

export type InboxSummary = {
  totalUnread: number;
  unreadByChannel: Record<string, number>;
  viewBadges: Partial<Record<InboxView, number>>;
};

type RawContactJoin = {
  display_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  avatar_url?: string | null;
};

type RawConversationRow = {
  id: string;
  subject: string | null;
  channel: string | null;
  status: string | null;
  priority: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_from?: string | null;
  last_message_status?: string | null;
  unread_count: number | null;
  assignee_id: string | null;
  contact_id: string | null;
  is_archived?: boolean | null;
  metadata?: unknown;
  contact?: RawContactJoin | RawContactJoin[] | null;
};

type RawMessageRow = {
  id: string;
  conversation_id: string;
  direction: string | null;
  message_type: string | null;
  sent_by: string | null;
  body: string | null;
  created_at: string;
  is_internal: boolean | null;
  status: string | null;
  media_url: string | null;
  media_type: string | null;
  media_size: number | null;
  media_duration_seconds: number | null;
};

export type QuickReplyRow = {
  id: string;
  name: string;
  body: string;
  shortcut: string | null;
};

/**
 * `conversations.last_message_status` arrives with migration 20261105140000.
 * Probe once and omit the column on older schemas so the inbox query never fails.
 */
let lastMessageStatusColumn: boolean | null = null;
async function hasLastMessageStatus(): Promise<boolean> {
  if (lastMessageStatusColumn !== null) return lastMessageStatusColumn;
  const { error } = await supabase.from("conversations").select("last_message_status").limit(1);
  if (error && /last_message_status/i.test(error.message)) {
    lastMessageStatusColumn = false;
  } else if (!error) {
    lastMessageStatusColumn = true;
  } else {
    return true;
  }
  return lastMessageStatusColumn;
}

function isMetaFlag(metadata: Record<string, unknown>, key: "pinned" | "starred" | "muted"): boolean {
  const val = metadata[key];
  return val === true || val === "true";
}

function resolveContactName(c: RawContactJoin | null): string | null {
  if (!c) return null;
  const composed = [c.first_name, c.last_name].filter(Boolean).join(" ").trim();
  const candidates = [c.display_name, c.name, composed || null, c.phone, c.email];
  for (const candidate of candidates) {
    const trimmed = (candidate ?? "").trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function sanitizeSearchTerm(input: string): string {
  const withoutControls = Array.from(input, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? " " : ch;
  }).join("");
  return withoutControls
    .replace(/[,()":*%\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/** Display label for a conversation status ("open" → "Open", "in_progress" → "In progress"). */
export function conversationStatusLabel(status: string | null | undefined): string {
  const s = (status ?? "open").trim() || "open";
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
}

export async function fetchConversations(
  filter: InboxFilter,
  meUserId?: string,
): Promise<ConversationRow[]> {
  const view: InboxView = filter.view ?? "all";
  const sort: InboxSort = filter.sort ?? "recent";
  if (view === "mine" && !meUserId) return [];

  let searchOrClause: string | null = null;
  const rawSearch = filter.q?.trim() ?? "";
  if (rawSearch.length > 0) {
    const term = sanitizeSearchTerm(rawSearch);
    if (term.length > 0) {
      const like = `%${term}%`;
      const digits = term.replace(/[^\d]/g, "");
      let contactQuery = supabase
        .from("contacts")
        .select("id")
        .is("deleted_at", null)
        .or(
          [
            `display_name.ilike.${like}`,
            `first_name.ilike.${like}`,
            `last_name.ilike.${like}`,
            `phone.ilike.${like}`,
            `email.ilike.${like}`,
            ...(digits.length >= 3 ? [`phone.ilike.%${digits}%`] : []),
          ].join(","),
        )
        .limit(300);
      if (filter.workspaceId) {
        contactQuery = contactQuery.eq("workspace_id", filter.workspaceId);
      }
      const { data: matchedContacts } = await contactQuery;
      const contactIds = Array.from(
        new Set(((matchedContacts ?? []) as Array<{ id: string }>).map((c) => c.id)),
      );
      const clauses = [`subject.ilike.${like}`, `last_message_preview.ilike.${like}`];
      if (contactIds.length > 0) {
        clauses.push(`contact_id.in.(${contactIds.join(",")})`);
      }
      searchOrClause = clauses.join(",");
    }
  }

  const runQuery = async (includeLastMessageStatus: boolean) => {
    const statusCol = includeLastMessageStatus ? "last_message_status, " : "";
    let q = supabase
      .from("conversations")
      .select(
        `id, subject, channel, status, priority, last_message_at,
         last_message_preview, last_message_from, ${statusCol}unread_count,
         assignee_id:assigned_to, contact_id, is_archived, metadata,
         contact:contact_id (display_name, first_name, last_name, name, phone, email, avatar_url)`,
      )
      .is("deleted_at", null)
      .eq("is_demo", false)
      .limit(100);

    if (filter.workspaceId) {
      q = q.eq("workspace_id", filter.workspaceId);
    }

    if (view === "archived") {
      q = q.eq("is_archived", true);
    } else {
      q = q.eq("is_archived", false);
    }

    switch (view) {
      case "unread":
        q = q.gt("unread_count", 0);
        break;
      case "mine":
        if (meUserId) q = q.eq("assigned_to", meUserId);
        break;
      case "unassigned":
        q = q.is("assigned_to", null);
        break;
      case "open":
      case "pending":
      case "resolved":
        q = q.eq("status", view);
        break;
      case "pinned":
        q = q.eq("metadata->>pinned", "true");
        break;
      case "starred":
        q = q.eq("metadata->>starred", "true");
        break;
      case "archived":
      case "all":
      default:
        break;
    }

    if (filter.channel && filter.channel !== "all") {
      const normalized = filter.channel === "livechat" ? "webchat" : filter.channel;
      q = q.eq("channel", normalized);
    }

    if (searchOrClause) {
      q = q.or(searchOrClause);
    }

    switch (sort) {
      case "oldest":
        q = q
          .order("last_message_at", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true });
        break;
      case "priority":
        q = q
          .order("priority", { ascending: false })
          .order("last_message_at", { ascending: false, nullsFirst: false });
        break;
      case "unread":
        q = q
          .order("unread_count", { ascending: false })
          .order("last_message_at", { ascending: false, nullsFirst: false });
        break;
      case "recent":
      default:
        q = q
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .order("id", { ascending: false });
        break;
    }

    return q;
  };

  const withStatus = await hasLastMessageStatus();
  let { data, error } = await runQuery(withStatus);
  if (error && withStatus && /last_message_status/i.test(error.message)) {
    lastMessageStatusColumn = false;
    ({ data, error } = await runQuery(false));
  }
  if (error) throw error;

  let rows = ((data ?? []) as unknown as RawConversationRow[]).map((row): ConversationRow => {
    const contact = Array.isArray(row.contact) ? (row.contact[0] ?? null) : (row.contact ?? null);
    const meta =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {};
    return {
      id: row.id,
      subject: row.subject,
      channel: row.channel,
      status: row.status,
      priority: row.priority,
      last_message_at: row.last_message_at,
      last_message_preview: row.last_message_preview,
      last_message_from: row.last_message_from ?? null,
      last_message_status: row.last_message_status ?? null,
      unread_count: row.unread_count,
      assignee_id: row.assignee_id,
      contact_id: row.contact_id,
      is_archived: Boolean(row.is_archived),
      metadata: meta,
      contact_display_name: resolveContactName(contact),
      contact_avatar_url: contact?.avatar_url ?? null,
      contact_phone: contact?.phone ?? null,
      contact_email: contact?.email ?? null,
    };
  });

  if (view === "pinned") {
    rows = rows.filter((r) => isMetaFlag(r.metadata, "pinned"));
  } else if (view === "starred") {
    rows = rows.filter((r) => isMetaFlag(r.metadata, "starred"));
  } else if (sort === "recent") {
    const pinned = rows.filter((r) => isMetaFlag(r.metadata, "pinned"));
    if (pinned.length > 0 && pinned.length < rows.length) {
      const rest = rows.filter((r) => !isMetaFlag(r.metadata, "pinned"));
      rows = [...pinned, ...rest];
    }
  }

  return rows;
}

export async function fetchInboxSummary(
  workspaceId?: string | null,
  meUserId?: string,
): Promise<InboxSummary> {
  let unreadQ = supabase
    .from("conversations")
    .select("channel, unread_count")
    .is("deleted_at", null)
    .eq("is_demo", false)
    .eq("is_archived", false)
    .gt("unread_count", 0);
  if (workspaceId) {
    unreadQ = unreadQ.eq("workspace_id", workspaceId);
  }

  const rpcPromise = workspaceId
    ? Promise.resolve(
        supabase.rpc("get_conversation_counts", {
          _workspace_id: workspaceId,
          _inbox_id: null,
          _user_id: meUserId ?? null,
        }),
      ).catch(() => ({ data: null, error: true }))
    : Promise.resolve({ data: null, error: null });

  const [unreadRes, countsRes] = await Promise.all([unreadQ, rpcPromise]);

  const unreadByChannel: Record<string, number> = {};
  let totalUnread = 0;
  for (const row of (unreadRes.data ?? []) as Array<{
    channel: string | null;
    unread_count: number | null;
  }>) {
    const count = Number(row.unread_count) || 0;
    if (count <= 0) continue;
    totalUnread += count;
    const rawChannel = (row.channel ?? "").toLowerCase();
    const ch =
      rawChannel === "livechat" || rawChannel === "live_chat"
        ? "webchat"
        : rawChannel === "whatsapp_qr" ||
            rawChannel === "whatsapp_cloud" ||
            rawChannel === "meta_whatsapp" ||
            rawChannel === "whatsapp_business"
          ? "whatsapp"
          : rawChannel === "facebook_messenger"
            ? "messenger"
            : rawChannel;
    if (ch) {
      unreadByChannel[ch] = (unreadByChannel[ch] ?? 0) + count;
    }
  }

  const viewBadges: Partial<Record<InboxView, number>> = {};
  const rawCounts = countsRes.data as
    { badges?: Partial<Record<InboxView, number>> } | null | undefined;
  if (rawCounts?.badges && typeof rawCounts.badges === "object") {
    for (const key of [
      "all",
      "unread",
      "mine",
      "unassigned",
      "open",
      "pending",
      "resolved",
      "archived",
    ] as const) {
      const n = Number(rawCounts.badges[key]) || 0;
      if (n > 0) viewBadges[key] = n;
    }
  }

  return { totalUnread, unreadByChannel, viewBadges };
}

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_type: "agent" | "customer" | "system" | "bot" | null;
  sender_id: string | null;
  body: string | null;
  content_type: string | null;
  created_at: string;
  is_internal: boolean | null;
  status: string | null;
  attachments?: {
    id: string;
    url: string | null;
    mime_type: string | null;
    name: string | null;
    duration_ms: number | null;
    size_bytes: number | null;
  }[];
};

export async function fetchMessages(conversationId: string): Promise<MessageRow[]> {
  const { data, error } = await supabase
    .from("messages")
    .select(
      `id, conversation_id, direction, message_type, sent_by, body, created_at, is_internal, status,
       media_url, media_type, media_size, media_duration_seconds`,
    )
    .eq("conversation_id", conversationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  // Map the real `messages` columns onto the shape the conversation screen renders.
  return ((data ?? []) as unknown as RawMessageRow[]).map((m): MessageRow => ({
    id: m.id,
    conversation_id: m.conversation_id,
    sender_type:
      m.message_type === "system" ? "system" : m.direction === "outbound" ? "agent" : "customer",
    sender_id: m.sent_by ?? null,
    body: m.body,
    content_type: m.message_type,
    created_at: m.created_at,
    is_internal: m.is_internal,
    status: m.status,
    attachments: m.media_url
      ? [
          {
            id: `${m.id}-media`,
            url: m.media_url,
            mime_type: m.media_type ?? null,
            name: null,
            duration_ms: m.media_duration_seconds != null ? m.media_duration_seconds * 1000 : null,
            size_bytes: m.media_size ?? null,
          },
        ]
      : [],
  }));
}

export async function sendMessage(params: {
  conversation_id: string;
  body: string;
  is_internal?: boolean;
  attachments?: {
    url: string;
    mime_type: string;
    name: string;
    duration_ms?: number;
    size_bytes?: number;
  }[];
}) {
  // Same row shape the web composer inserts (src/hooks/use-messages.ts).
  const [{ data: convo, error: cErr }, { data: auth }] = await Promise.all([
    supabase.from("conversations").select("workspace_id").eq("id", params.conversation_id).single(),
    supabase.auth.getSession(),
  ]);
  if (cErr) throw cErr;
  const session = auth.session;
  if (!session) throw new Error("Not signed in");

  // The messages table holds one media item per row; the composer sends at most one.
  const media = params.attachments?.[0];
  const mime = media?.mime_type ?? "";
  const messageType = !media
    ? "text"
    : mime.startsWith("image")
      ? "image"
      : mime.startsWith("video")
        ? "video"
        : mime.startsWith("audio")
          ? "audio"
          : "document";

  const { data: msg, error } = await supabase
    .from("messages")
    .insert({
      workspace_id: convo.workspace_id,
      conversation_id: params.conversation_id,
      direction: "outbound",
      message_type: messageType,
      status: "queued",
      body: params.body || null,
      is_internal: params.is_internal ?? false,
      sent_by: session.user.id,
      media_url: media?.url ?? null,
      media_type: media?.mime_type ?? null,
      media_size: media?.size_bytes ?? null,
      media_duration_seconds:
        media?.duration_ms != null ? Math.round(media.duration_ms / 1000) : null,
      metadata: media?.name ? { media_name: media.name } : {},
    })
    .select("id")
    .single();
  if (error) throw error;

  // Hand the row to the web backend, which delivers it to the external channel
  // (WhatsApp, Messenger, …) exactly like the web Inbox. Internal notes are skipped there.
  const res = await fetch(`${env.API_BASE_URL}/api/mobile/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ message_id: msg.id }),
  });
  const result = (await res.json().catch(() => null)) as { status?: string; error?: string } | null;
  if (!res.ok || result?.status === "failed") {
    throw new Error(result?.error ?? `Message could not be delivered (${res.status})`);
  }
  return msg.id;
}

export async function markConversationRead(conversationId: string) {
  await supabase.from("conversations").update({ unread_count: 0 }).eq("id", conversationId);
}

export async function markConversationUnread(conversationId: string) {
  const { error } = await supabase
    .from("conversations")
    .update({ unread_count: 1 })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function toggleConversationFlag(
  conversationId: string,
  metadata: Record<string, unknown>,
  flag: "pinned" | "starred" | "muted",
) {
  const nextValue = !isMetaFlag(metadata, flag);
  const { error } = await supabase
    .from("conversations")
    .update({ metadata: { ...metadata, [flag]: nextValue } })
    .eq("id", conversationId);
  if (error) throw error;
  return nextValue;
}

export async function updateHandoffState(conversationId: string, state: "ai" | "human") {
  const { error } = await supabase
    .from("conversations")
    .update({ handoff_state: state, ai_enabled: state === "ai" })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function markConversationSpam(
  conversationId: string,
  metadata: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("conversations")
    .update({ is_archived: true, metadata: { ...metadata, spam: true } })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function softDeleteConversation(conversationId: string) {
  const { error } = await supabase
    .from("conversations")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function setConversationArchived(conversationId: string, archived: boolean) {
  const { error } = await supabase
    .from("conversations")
    .update({ is_archived: archived })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function updatePriority(
  conversationId: string,
  priority: "low" | "normal" | "high" | "urgent",
) {
  const { error } = await supabase
    .from("conversations")
    .update({ priority })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function updateAssignment(conversationId: string, assigneeId: string | null) {
  const { error } = await supabase
    .from("conversations")
    .update({ assigned_to: assigneeId })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function updateStatus(
  conversationId: string,
  status: "open" | "resolved" | "snoozed" | "pending",
) {
  const { error } = await supabase
    .from("conversations")
    .update({ status })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function fetchContact(contactId: string) {
  const { data, error } = await supabase
    .from("contacts")
    .select("*, company:company_id (id, name, industry, website)")
    .eq("id", contactId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const ownerId = (data as { owner_id?: string | null }).owner_id;
  const agentId = (data as { assigned_agent_id?: string | null }).assigned_agent_id;
  const ids = Array.from(new Set([ownerId, agentId].filter((v): v is string => Boolean(v))));
  let names: Record<string, string | null> = {};
  if (ids.length > 0) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, display_name")
      .in("id", ids);
    names = Object.fromEntries(
      ((profs ?? []) as Array<{ id: string; display_name: string | null }>).map((p) => [
        p.id,
        p.display_name,
      ]),
    );
  }
  const comp = (data as { company?: { name?: string | null } | null }).company ?? null;
  return {
    ...(data as Record<string, unknown>),
    company_name: comp?.name ?? null,
    owner_name: ownerId ? (names[ownerId] ?? null) : null,
    agent_name: agentId ? (names[agentId] ?? null) : null,
  };
}

export async function fetchProfileDisplayNames(ids: Array<string | null | undefined>) {
  const unique = Array.from(new Set(ids.filter((v): v is string => Boolean(v))));
  if (unique.length === 0) return {} as Record<string, string | null>;
  const { data } = await supabase.from("profiles").select("id, display_name").in("id", unique);
  return Object.fromEntries(
    ((data ?? []) as Array<{ id: string; display_name: string | null }>).map((p) => [
      p.id,
      p.display_name,
    ]),
  );
}

export async function fetchContactConversationStats(contactId: string) {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, status")
    .eq("contact_id", contactId)
    .is("deleted_at", null)
    .limit(200);
  if (error) return { total: 0, open: 0, resolved: 0 };
  const rows = (data ?? []) as Array<{ id: string; status: string | null }>;
  return {
    total: rows.length,
    open: rows.filter((r) => r.status !== "resolved").length,
    resolved: rows.filter((r) => r.status === "resolved").length,
  };
}

export async function fetchNotes(conversationId: string) {
  const { data, error } = await supabase
    .from("conversation_notes")
    .select("id, body, created_at, author_id")
    .eq("conversation_id", conversationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function addNote(conversationId: string, body: string) {
  // Same row the web collaboration panel writes: workspace + author are required.
  const [{ data: convo, error: cErr }, { data: auth }] = await Promise.all([
    supabase.from("conversations").select("workspace_id").eq("id", conversationId).single(),
    supabase.auth.getUser(),
  ]);
  if (cErr) throw cErr;
  const { error } = await supabase.from("conversation_notes").insert({
    workspace_id: convo.workspace_id,
    conversation_id: conversationId,
    author_id: auth.user?.id ?? null,
    body,
  });
  if (error) throw error;
}

export async function fetchQuickReplies(limit = 20): Promise<QuickReplyRow[]> {
  const { data, error } = await inActiveWorkspace(
    supabase
    // Quick replies live in their own table on the web (src/lib/inbox/quick-replies.functions.ts).
    .from("quick_replies")
    .select("id, name:title, body, shortcut")
    .is("deleted_at", null)
    .order("usage_count", { ascending: false })
    .limit(limit),
  );
  if (error) return [];
  return (data ?? []) as QuickReplyRow[];
}

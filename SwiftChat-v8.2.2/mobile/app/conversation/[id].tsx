import { useEffect, useRef, useState } from "react";
import {
  View,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  RefreshControl,
  Linking,
  Alert,
  Share,
  type TextStyle,
} from "react-native";
import { Image } from "expo-image";
import { Text, TextInput } from "@/components/AppText";
import { useLocalSearchParams, router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { RichText } from "@/components/RichText";
import { stripFormatting, toggleWrap, type RichMarker } from "@/lib/rich-text";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconBadge,
  IconButton,
  NavRow,
  SheetModal,
  SmallButton,
  Surface,
  statusTone,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { ListRow, SectionCard } from "@/components/DashboardKit";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { supabase } from "@/api/supabase";
import {
  addNote,
  conversationStatusLabel,
  fetchContact,
  fetchContactConversationStats,
  fetchMessages,
  fetchNotes,
  fetchProfileDisplayNames,
  fetchQuickReplies,
  markConversationRead,
  markConversationSpam,
  markConversationUnread,
  sendMessage,
  setConversationArchived,
  softDeleteConversation,
  toggleConversationFlag,
  updateAssignment,
  updateHandoffState,
  updatePriority,
  updateStatus,
  type MessageRow,
} from "@/api/inbox";
import { useTypingChannel } from "@/inbox/useTyping";
import { env } from "@/lib/env";
import { useMarkRead } from "@/inbox/useReadReceipts";
import { startRecording, stopRecording, uploadVoiceNote } from "@/inbox/voice";
import { AiReplySheet } from "@/components/AiReplySheet";
import { useAppStore } from "@/stores/appStore";

type ContactInfo = {
  id?: string | null;
  display_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  job_title?: string | null;
  department?: string | null;
  timezone?: string | null;
  locale?: string | null;
  lifecycle_stage?: string | null;
  customer_status?: string | null;
  status?: string | null;
  customer_lifetime_value?: number | null;
  customer_health_score?: number | null;
  tags?: string[] | null;
  address?: Record<string, unknown> | null;
  do_not_contact?: boolean | null;
  avatar_url?: string | null;
  company_name?: string | null;
  company?: {
    id?: string;
    name?: string | null;
    industry?: string | null;
    website?: string | null;
  } | null;
  owner_name?: string | null;
  agent_name?: string | null;
};

type ConversationMeta = {
  contact_id?: string | null;
  subject?: string | null;
  channel?: string | null;
  status?: string | null;
  priority?: string | null;
  external_conversation_id?: string | null;
  workspace_id?: string | null;
  assignee_id?: string | null;
  assignee_name?: string | null;
  metadata?: Record<string, unknown> | null;
  is_archived?: boolean | null;
  ai_enabled?: boolean | null;
  handoff_state?: string | null;
};

function resolveContactLabel(contact?: ContactInfo | null, fallback?: string | null): string {
  const composed = [contact?.first_name, contact?.last_name].filter(Boolean).join(" ").trim();
  return (
    contact?.display_name?.trim() ||
    composed ||
    contact?.name?.trim() ||
    contact?.phone?.trim() ||
    contact?.email?.trim() ||
    fallback?.trim() ||
    "Conversation"
  );
}

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = String(id);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();
  const listRef = useRef<FlatList<MessageRow>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [input, setInput] = useState("");
  // Message the long-press action sheet is open for (Reply / Copy / Open file / Share).
  const [actionMsg, setActionMsg] = useState<MessageRow | null>(null);
  const [callOpen, setCallOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  // Only pushed onto the TextInput right after a toolbar action, then handed back to the OS.
  const [forcedSelection, setForcedSelection] = useState<
    { start: number; end: number } | undefined
  >(undefined);
  const [internal, setInternal] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const activeWorkspace = useAppStore((s) => s.activeWorkspace);

  const msgs = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: () => fetchMessages(conversationId),
  });
  const contactQ = useQuery({
    queryKey: ["conversation-contact", conversationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select(
          "contact_id, subject, channel, status, priority, external_conversation_id, workspace_id, assignee_id:assigned_to, metadata, is_archived, ai_enabled, handoff_state",
        )
        .eq("id", conversationId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { conv: null, contact: null, stats: null };
      const assigneeId = (data as { assignee_id?: string | null }).assignee_id ?? null;
      const [contact, names, stats] = await Promise.all([
        data.contact_id ? fetchContact(data.contact_id) : Promise.resolve(null),
        assigneeId
          ? fetchProfileDisplayNames([assigneeId])
          : Promise.resolve({} as Record<string, string | null>),
        data.contact_id ? fetchContactConversationStats(data.contact_id) : Promise.resolve(null),
      ]);
      const conv: ConversationMeta = {
        ...(data as ConversationMeta),
        assignee_name: assigneeId ? (names[assigneeId] ?? null) : null,
      };
      return { conv, contact: contact as ContactInfo | null, stats };
    },
  });
  const quickReplies = useQuery({
    queryKey: ["quick-replies"],
    queryFn: () => fetchQuickReplies(30),
  });
  const notes = useQuery({
    queryKey: ["notes", conversationId],
    queryFn: () => fetchNotes(conversationId),
  });

  useRealtimeTable(
    "messages",
    ["messages", conversationId],
    `conversation_id=eq.${conversationId}`,
  );
  useRealtimeTable(
    "conversation_notes",
    ["notes", conversationId],
    `conversation_id=eq.${conversationId}`,
  );

  const { typingUserIds, sendTyping } = useTypingChannel(conversationId, user?.id);
  useMarkRead(msgs.data?.map((m) => m.id) ?? [], user?.id);

  useEffect(() => {
    markConversationRead(conversationId).catch(() => {});
  }, [conversationId]);

  useEffect(() => {
    if ((msgs.data?.length ?? 0) > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [msgs.data?.length]);

  const send = useMutation({
    mutationFn: async (opts: {
      body: string;
      attachments?: {
        url: string;
        mime_type: string;
        name: string;
        duration_ms?: number;
        size_bytes?: number;
      }[];
    }) => {
      await sendMessage({
        conversation_id: conversationId,
        body: opts.body,
        is_internal: internal,
        attachments: opts.attachments,
      });
    },
    onSuccess: () => {
      setInput("");
      setSelection({ start: 0, end: 0 });
      qc.invalidateQueries({ queryKey: ["messages", conversationId] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (e) => Alert.alert("Send failed", e instanceof Error ? e.message : "Unknown error"),
  });

  async function attachImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission required", "Allow photo library access to send images.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.9,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const url = await uploadFile(a.uri, a.mimeType ?? "image/jpeg", conversationId);
    if (!url) return;
    send.mutate({
      body: input || "",
      attachments: [
        {
          url,
          mime_type: a.mimeType ?? "image/jpeg",
          name: a.fileName ?? "image",
          size_bytes: a.fileSize ?? 0,
        },
      ],
    });
  }

  async function attachDocument() {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const url = await uploadFile(a.uri, a.mimeType ?? "application/octet-stream", conversationId);
    if (!url) return;
    send.mutate({
      body: input || a.name,
      attachments: [
        {
          url,
          mime_type: a.mimeType ?? "application/octet-stream",
          name: a.name,
          size_bytes: a.size ?? 0,
        },
      ],
    });
  }

  async function toggleRecord() {
    if (!recording) {
      try {
        await startRecording();
        setRecording(true);
      } catch (e) {
        Alert.alert("Cannot record", e instanceof Error ? e.message : "Microphone unavailable");
      }
      return;
    }
    const rec = await stopRecording();
    setRecording(false);
    if (!rec) return;
    try {
      const { url, size_bytes } = await uploadVoiceNote(rec.uri, conversationId);
      send.mutate({
        body: "",
        attachments: [
          {
            url,
            mime_type: "audio/mp4",
            name: "voice-note.m4a",
            duration_ms: rec.durationMs,
            size_bytes,
          },
        ],
      });
    } catch (e) {
      Alert.alert("Upload failed", e instanceof Error ? e.message : "Try again");
    }
  }

  function applyFormat(marker: RichMarker) {
    const res = toggleWrap(input, selection.start, selection.end, marker);
    setInput(res.text);
    setSelection({ start: res.selectionStart, end: res.selectionEnd });
    setForcedSelection({ start: res.selectionStart, end: res.selectionEnd });
    inputRef.current?.focus();
  }

  async function handleSubmit() {
    const text = input.trim();
    if (!text) return;
    Haptics.selectionAsync().catch(() => {});
    if (internal) {
      if (noteSaving) return;
      setNoteSaving(true);
      try {
        await addNote(conversationId, text);
        setInput("");
        setSelection({ start: 0, end: 0 });
        qc.invalidateQueries({ queryKey: ["notes", conversationId] });
      } catch (e) {
        Alert.alert("Could not save note", e instanceof Error ? e.message : "Try again");
      } finally {
        setNoteSaving(false);
      }
      return;
    }
    send.mutate({ body: text });
  }

  const inp = t.components.input;
  const composerActive = focused || input.trim().length > 0;
  const contact = contactQ.data?.contact;
  const conv = contactQ.data?.conv;
  const headerTitle = resolveContactLabel(contact, conv?.subject);
  const contactHandle =
    contact?.phone?.trim() || contact?.whatsapp?.trim() || contact?.email?.trim() || undefined;
  const hasBannerError = (msgs.isError && (msgs.data?.length ?? 0) > 0) || contactQ.isError;

  return (
    <Screen edges={["left", "right"]} style={{ padding: 0 }}>
      <Header
        title={headerTitle}
        subtitle={contactHandle}
        avatarUrl={contact?.avatar_url}
        channel={conv?.channel ?? undefined}
        status={conv?.status ?? undefined}
        priority={conv?.priority ?? undefined}
        isPinned={Boolean((conv?.metadata as Record<string, unknown> | null)?.pinned)}
        isStarred={Boolean((conv?.metadata as Record<string, unknown> | null)?.starred)}
        isMuted={Boolean((conv?.metadata as Record<string, unknown> | null)?.muted)}
        onCall={() => setCallOpen(true)}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/inbox"))}
        onOpenSidebar={() => setSidebarOpen(true)}
        onOpenActions={() => setActionsOpen(true)}
      />

      {hasBannerError ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            paddingHorizontal: t.spacing.lg,
            paddingVertical: t.spacing.sm,
            backgroundColor: t.colors.destructiveMuted,
            borderBottomWidth: 1,
            borderBottomColor: t.colors.hairline,
          }}
        >
          <View
            style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <Icon name="alert-circle-outline" size="xs" color={t.colors.destructiveFg} />
            <Text
              style={[t.typography.small, { color: t.colors.destructiveFg, flex: 1, minWidth: 0 }]}
              numberOfLines={1}
            >
              Could not sync latest thread updates
            </Text>
          </View>
          <SmallButton
            title="Retry"
            variant="outline"
            onPress={() => {
              void Promise.all([msgs.refetch(), contactQ.refetch(), notes.refetch()]);
            }}
          />
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <FlatList
          ref={listRef}
          data={msgs.data ?? []}
          keyExtractor={(m) => m.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.sm, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={msgs.isFetching && !msgs.isPending}
              tintColor={t.colors.primary}
              onRefresh={() => {
                void Promise.all([msgs.refetch(), contactQ.refetch(), notes.refetch()]);
              }}
            />
          }
          renderItem={({ item }) => (
            <MessageBubble
              msg={item}
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setActionMsg(item);
              }}
            />
          )}
          ListEmptyComponent={
            msgs.isError ? (
              <EmptyState
                icon="alert-circle-outline"
                text="Could not load messages"
                subtitle={
                  msgs.error instanceof Error ? msgs.error.message : "Pull down or tap retry."
                }
                actionLabel="Retry"
                onAction={() => {
                  void Promise.all([msgs.refetch(), contactQ.refetch()]);
                }}
              />
            ) : (
              <EmptyState
                icon="chatbubble-ellipses-outline"
                loading={msgs.isLoading}
                text={msgs.isLoading ? "Loading messages…" : "No messages yet"}
              />
            )
          }
        />

        {typingUserIds.length > 0 ? (
          <View style={{ paddingHorizontal: t.spacing.lg, paddingBottom: 6 }}>
            <Badge label="Typing…" tone="neutral" size="xs" dot />
          </View>
        ) : null}

        <View
          style={{
            backgroundColor: t.surfaces.header.background,
            borderTopWidth: 1,
            borderTopColor: t.colors.hairline,
            paddingHorizontal: t.spacing.md,
            paddingTop: t.spacing.sm,
            paddingBottom: Math.max(insets.bottom, t.spacing.sm),
          }}
        >
          <View
            style={[
              {
                backgroundColor: internal ? t.colors.note : t.colors.surfaceFloat,
                borderRadius: t.radius.xl,
                borderWidth: inp.borderWidth,
                borderColor: internal
                  ? t.colors.noteBorder
                  : composerActive
                    ? inp.focusBorderColor
                    : inp.borderColor,
                paddingHorizontal: t.spacing.sm + 2,
                paddingVertical: t.spacing.sm,
                gap: t.spacing.xs + 2,
              },
              focused && !internal
                ? { boxShadow: `0px 0px 0px 3px ${inp.focusHaloColor}` }
                : undefined,
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <FormatBtn label="B" hint="Bold" marker="*" onPress={applyFormat} />
              <FormatBtn label="I" hint="Italic" marker="_" onPress={applyFormat} />
              <FormatBtn label="S" hint="Strikethrough" marker="~" onPress={applyFormat} />
              <FormatBtn label="{ }" hint="Monospace" marker="`" onPress={applyFormat} />
              <View style={{ flex: 1, minWidth: 4 }} />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                <Chip
                  label={internal ? "Internal note" : "Reply"}
                  icon={internal ? "lock-closed-outline" : "chatbubble-outline"}
                  appearance={internal ? "solid" : "soft"}
                  active={internal}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setInternal((v) => !v);
                  }}
                />
              </View>
            </View>

            <View
              style={{
                borderTopWidth: 1,
                borderBottomWidth: 1,
                borderColor: internal ? t.colors.noteBorder : t.colors.hairline,
                paddingVertical: 4,
              }}
            >
              <TextInput
                ref={inputRef}
                value={input}
                onChangeText={(v) => {
                  setInput(v);
                  sendTyping();
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                selection={forcedSelection}
                onSelectionChange={(e) => {
                  setSelection(e.nativeEvent.selection);
                  if (forcedSelection) setForcedSelection(undefined);
                }}
                placeholder={internal ? "Internal note (not sent to customer)" : "Type a reply"}
                placeholderTextColor={internal ? t.colors.noteFg : inp.placeholderColor}
                multiline
                textAlignVertical="top"
                style={{
                  minWidth: 0,
                  minHeight: 38,
                  maxHeight: 120,
                  paddingHorizontal: 4,
                  paddingVertical: 6,
                  color: internal ? t.colors.noteFg : inp.text,
                  fontSize: 15,
                  letterSpacing: 0,
                }}
              />
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton
                size="sm"
                tone="ghost"
                label="Quick replies"
                icon="flash-outline"
                onPress={() => setQuickOpen(true)}
              />
              <IconButton
                size="sm"
                tone="ghost"
                label="Attach file"
                icon="attach"
                onPress={() => {
                  void attachDocument();
                }}
              />
              <IconButton
                size="sm"
                tone="ghost"
                label="Attach image"
                icon="image-outline"
                onPress={() => {
                  void attachImage();
                }}
              />
              <IconButton
                size="sm"
                label={recording ? "Stop recording" : "Record voice note"}
                icon={recording ? "stop" : "mic-outline"}
                onPress={() => {
                  void toggleRecord();
                }}
                tone={recording ? "destructive" : "ghost"}
              />
              <IconButton
                size="sm"
                tone={aiOpen ? "primary" : "ghost"}
                label="AI Reply Assistant"
                icon="sparkles-outline"
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setAiOpen(true);
                }}
              />
              <View style={{ flex: 1, minWidth: 4 }} />
              <Button
                size="sm"
                pill
                title={internal ? "Add note" : "Send"}
                iconRight={internal ? "lock-closed-outline" : "send"}
                onPress={() => {
                  void handleSubmit();
                }}
                disabled={!input.trim()}
                loading={send.isPending || noteSaving}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      <CallSheet
        open={callOpen}
        conversationId={conversationId}
        workspaceId={(conv as { workspace_id?: string | null } | null)?.workspace_id ?? activeWorkspace}
        phone={
          contact?.phone ||
          contact?.whatsapp ||
          (() => {
            const raw = conv?.external_conversation_id ?? null;
            const digits = raw?.split("@")[0]?.replace(/[^\d+]/g, "") ?? "";
            return digits.length >= 7 ? (digits.startsWith("+") ? digits : `+${digits}`) : null;
          })()
        }
        onClose={() => setCallOpen(false)}
      />

      <ConversationActionsSheet
        open={actionsOpen}
        onClose={() => setActionsOpen(false)}
        conversationId={conversationId}
        currentUserId={user?.id ?? null}
        title={headerTitle}
        conv={conv ?? null}
        contactId={contact?.id ?? conv?.contact_id ?? null}
        messages={msgs.data ?? []}
        onOpenInfo={() => {
          setActionsOpen(false);
          setSidebarOpen(true);
        }}
        onUpdated={() => {
          void qc.invalidateQueries({ queryKey: ["conversation-contact", conversationId] });
          void qc.invalidateQueries({ queryKey: ["conversations"] });
        }}
        onLeaveThread={() => {
          setActionsOpen(false);
          void qc.invalidateQueries({ queryKey: ["conversations"] });
          if (router.canGoBack()) router.back();
          else router.replace("/(tabs)/inbox");
        }}
      />

      <AiReplySheet
        visible={aiOpen}
        conversationId={conversationId}
        draft={input}
        onClose={() => setAiOpen(false)}
        onApply={(text) => {
          setInput(text);
          setTimeout(() => inputRef.current?.focus(), 250);
        }}
      />

      <MessageActionsSheet
        msg={actionMsg}
        onClose={() => setActionMsg(null)}
        onReply={(m) => {
          // WhatsApp-style quote: the first line of the message, then the cursor.
          const quote = stripFormatting(m.body ?? (m.attachments?.[0]?.name || "Attachment"))
            .split("\n")[0]
            .slice(0, 120);
          setInput((cur) => `> ${quote}\n${cur}`);
          setActionMsg(null);
          setTimeout(() => inputRef.current?.focus(), 250);
        }}
      />

      <QuickReplyPicker
        open={quickOpen}
        loading={quickReplies.isLoading}
        error={quickReplies.isError}
        replies={quickReplies.data ?? []}
        onRetry={() => {
          void quickReplies.refetch();
        }}
        onClose={() => setQuickOpen(false)}
        onPick={(body) => {
          setInput((cur) => (cur ? `${cur} ${body}` : body));
          setQuickOpen(false);
        }}
      />

      <CustomerSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversationId={conversationId}
        currentUserId={user?.id ?? null}
        contact={contact}
        conversation={conv}
        stats={contactQ.data?.stats ?? null}
        notes={notes.data ?? []}
        onUpdated={() => {
          void Promise.all([
            qc.invalidateQueries({ queryKey: ["conversation-contact", conversationId] }),
            qc.invalidateQueries({ queryKey: ["conversations"] }),
          ]);
        }}
      />
    </Screen>
  );
}

function ThreadAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const t = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  const rawUrl = avatarUrl?.trim() ?? "";
  const resolvedUrl = rawUrl
    ? /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : rawUrl.startsWith("/")
        ? env.API_BASE_URL
          ? `${env.API_BASE_URL.replace(/\/+$/, "")}${rawUrl}`
          : null
        : rawUrl
    : null;

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          overflow: "hidden",
          backgroundColor: t.colors.surfaceLevel1,
          borderWidth: 1.5,
          borderColor: t.colors.brandBorder,
          flexShrink: 0,
        }}
      >
        <Image
          source={{ uri: resolvedUrl }}
          style={{ width: 36, height: 36 }}
          contentFit="cover"
          transition={150}
          onError={() => setImgFailed(true)}
        />
      </View>
    );
  }

  const trimmedName = name.trim();
  const initials =
    trimmedName.startsWith("+") || /^\d/.test(trimmedName)
      ? trimmedName.replace(/[^\d]/g, "").slice(-2) || "?"
      : trimmedName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("") || "?";

  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: t.colors.primaryMuted,
        borderWidth: 1.5,
        borderColor: t.colors.brandBorder,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text
        style={{
          color: t.colors.primary,
          fontSize: 13,
          fontWeight: "700",
          letterSpacing: 0,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

function Header({
  title,
  subtitle,
  avatarUrl,
  channel,
  status,
  priority,
  isPinned,
  isStarred,
  isMuted,
  onCall,
  onBack,
  onOpenSidebar,
  onOpenActions,
}: {
  title: string;
  subtitle?: string;
  avatarUrl?: string | null;
  channel?: string;
  status?: string;
  priority?: string;
  isPinned?: boolean;
  isStarred?: boolean;
  isMuted?: boolean;
  /** Opens the call options (built-in SwiftChat call, or the phone dialer). */
  onCall: () => void;
  onBack: () => void;
  onOpenSidebar: () => void;
  onOpenActions: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const statusLabel = status ? conversationStatusLabel(status) : undefined;
  const channelText = channel
    ? channel.charAt(0).toUpperCase() + channel.slice(1).replace(/_/g, " ")
    : undefined;
  const metaParts = [
    priority === "urgent" || priority === "high"
      ? priority.charAt(0).toUpperCase() + priority.slice(1)
      : undefined,
    channelText,
    statusLabel,
    subtitle,
  ].filter(Boolean);
  const metaLine = metaParts.join(" · ");
  const dotColor =
    status === "resolved" || status === "closed"
      ? t.colors.success
      : status === "pending" || status === "snoozed"
        ? t.colors.warning
        : priority === "urgent"
          ? t.colors.destructive
          : t.colors.primary;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingTop: insets.top + t.spacing.sm,
        paddingBottom: t.spacing.sm + 2,
        paddingHorizontal: t.spacing.sm + 2,
        backgroundColor: t.surfaces.header.background,
        borderBottomWidth: Math.max(1, t.surfaces.header.borderWidth),
        borderBottomColor: t.surfaces.header.border,
      }}
    >
      <View style={{ flexShrink: 0 }}>
        <IconButton icon="chevron-back" label="Back" tone="ghost" size="sm" onPress={onBack} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open customer details"
        onPress={onOpenSidebar}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <ThreadAvatar name={title} avatarUrl={avatarUrl} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
            <Text
              style={[
                t.typography.title,
                { fontSize: 15.5, color: t.surfaces.header.foreground, flexShrink: 1 },
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
            {isPinned ? <Icon name="pin" size={11} color={t.colors.primary} /> : null}
            {isStarred ? <Icon name="star" size={11} color="#F59E0B" /> : null}
            {isMuted ? (
              <Icon name="notifications-off-outline" size={11} color={t.colors.mutedFg} />
            ) : null}
          </View>
          {metaLine ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, minWidth: 0 }}>
              {statusLabel ? (
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: dotColor,
                    flexShrink: 0,
                  }}
                />
              ) : null}
              <Text
                style={{
                  fontSize: 12,
                  lineHeight: 16,
                  color: t.colors.mutedFg,
                  flex: 1,
                  minWidth: 0,
                  letterSpacing: 0,
                }}
                numberOfLines={1}
              >
                {metaLine}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 }}>
        <IconButton icon="call-outline" label="Call" tone="default" size="sm" onPress={onCall} />
        <IconButton
          icon="information-circle-outline"
          label="Customer info"
          tone="default"
          size="sm"
          onPress={onOpenSidebar}
        />
        <IconButton
          icon="ellipsis-vertical"
          label="Actions"
          tone="default"
          size="sm"
          onPress={onOpenActions}
        />
      </View>
    </View>
  );
}

function ActionSheetRow({
  icon,
  tone = "neutral",
  title,
  subtitle,
  chevron = false,
  destructive = false,
  disabled = false,
  onPress,
}: {
  icon: IconName;
  tone?: IconBadgeTone;
  title: string;
  subtitle?: string;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: t.spacing.sm + 2,
        paddingVertical: t.spacing.sm,
        borderRadius: t.radius.md,
        borderWidth: 1,
        borderColor: t.colors.border,
        backgroundColor: pressed ? t.colors.muted : t.colors.card,
        opacity: disabled ? t.disabledOpacity : 1,
      })}
    >
      <IconBadge icon={icon} tone={destructive ? "rose" : tone} size={36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            t.typography.body,
            {
              fontWeight: "600",
              color: destructive ? t.colors.destructive : t.colors.foreground,
            },
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[t.typography.small, { color: t.colors.mutedFg }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {chevron ? <Icon name="chevron-forward" size={16} color={t.colors.mutedFg} /> : null}
    </Pressable>
  );
}

function ConversationActionsSheet({
  open,
  onClose,
  conversationId,
  currentUserId,
  title,
  conv,
  contactId,
  messages,
  onOpenInfo,
  onUpdated,
  onLeaveThread,
}: {
  open: boolean;
  onClose: () => void;
  conversationId: string;
  currentUserId: string | null;
  title: string;
  conv: ConversationMeta | null;
  contactId: string | null;
  messages: MessageRow[];
  onOpenInfo: () => void;
  onUpdated: () => void;
  onLeaveThread: () => void;
}) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);

  const isResolved = conv?.status === "resolved" || conv?.status === "closed";
  const isAssignedToMe = !!currentUserId && conv?.assignee_id === currentUserId;
  const meta = (conv?.metadata ?? {}) as Record<string, unknown>;
  const isPinned = meta.pinned === true || meta.pinned === "true";
  const isStarred = meta.starred === true || meta.starred === "true";
  const isMuted = meta.muted === true || meta.muted === "true";
  const isArchived = !!conv?.is_archived;
  const handoffState = conv?.handoff_state ?? "ai";
  const aiEnabled = conv?.ai_enabled ?? true;

  async function run(fn: () => Promise<unknown>, closeAfter = true) {
    if (busy) return;
    setBusy(true);
    try {
      await Haptics.selectionAsync().catch(() => {});
      await fn();
      onUpdated();
      if (closeAfter) onClose();
    } catch (e) {
      Alert.alert("Action failed", e instanceof Error ? e.message : "Could not update conversation");
    } finally {
      setBusy(false);
    }
  }

  async function exportTranscript() {
    onClose();
    const lines = messages
      .filter((m) => m.body || (m.attachments?.length ?? 0) > 0)
      .map((m) => {
        const who =
          m.is_internal
            ? "Note"
            : m.sender_type === "agent"
              ? "Agent"
              : m.sender_type === "bot"
                ? "AI"
                : m.sender_type === "system"
                  ? "System"
                  : title;
        const when = new Date(m.created_at).toLocaleString();
        const body = stripFormatting(m.body ?? "") || "[Attachment]";
        return `[${when}] ${who}: ${body}`;
      });
    const text = `Transcript — ${title}\n\n${lines.join("\n") || "No messages"}`;
    await Share.share({ message: text, title: `Transcript — ${title}` }).catch(() => {});
  }

  function confirmDestructive(heading: string, detail: string, fn: () => Promise<unknown>) {
    Alert.alert(heading, detail, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Confirm",
        style: "destructive",
        onPress: () => {
          void run(async () => {
            await fn();
            onLeaveThread();
          }, false);
        },
      },
    ]);
  }

  return (
    <SheetModal
      visible={open}
      onClose={onClose}
      title="Conversation actions"
      subtitle={title !== "Conversation" ? title : undefined}
    >
      <ScrollView
        style={{ maxHeight: 480 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
      >
        <ActionSheetRow
          icon={isResolved ? "refresh-outline" : "checkmark-circle-outline"}
          tone="emerald"
          disabled={busy}
          title={isResolved ? "Reopen conversation" : "Resolve conversation"}
          subtitle={isResolved ? "Move back to open queue" : "Mark this conversation as resolved"}
          onPress={() =>
            void run(() => updateStatus(conversationId, isResolved ? "open" : "resolved"))
          }
        />

        {currentUserId ? (
          <ActionSheetRow
            icon={isAssignedToMe ? "person-remove-outline" : "person-add-outline"}
            tone="purple"
            disabled={busy}
            title={isAssignedToMe ? "Unassign from me" : "Assign to me"}
            subtitle={isAssignedToMe ? "Release back to team queue" : "Take ownership of this thread"}
            onPress={() =>
              void run(() => updateAssignment(conversationId, isAssignedToMe ? null : currentUserId))
            }
          />
        ) : null}

        {handoffState !== "human" ? (
          <ActionSheetRow
            icon="person-outline"
            tone="amber"
            disabled={busy}
            title="Take over from AI"
            subtitle="Switch conversation to human handling"
            onPress={() => void run(() => updateHandoffState(conversationId, "human"))}
          />
        ) : aiEnabled ? (
          <ActionSheetRow
            icon="sparkles-outline"
            tone="brand"
            disabled={busy}
            title="Resume AI replies"
            subtitle="Let the AI assistant handle responses"
            onPress={() => void run(() => updateHandoffState(conversationId, "ai"))}
          />
        ) : null}

        <ActionSheetRow
          icon={isPinned ? "pin" : "pin-outline"}
          tone="brand"
          disabled={busy}
          title={isPinned ? "Unpin conversation" : "Pin conversation"}
          subtitle={isPinned ? "Remove from pinned threads" : "Keep at the top of inbox"}
          onPress={() => void run(() => toggleConversationFlag(conversationId, meta, "pinned"))}
        />

        <ActionSheetRow
          icon={isStarred ? "star" : "star-outline"}
          tone="amber"
          disabled={busy}
          title={isStarred ? "Remove star" : "Star conversation"}
          subtitle={isStarred ? "Remove from starred threads" : "Bookmark for follow-up"}
          onPress={() => void run(() => toggleConversationFlag(conversationId, meta, "starred"))}
        />

        <ActionSheetRow
          icon={isMuted ? "notifications-outline" : "notifications-off-outline"}
          tone="neutral"
          disabled={busy}
          title={isMuted ? "Unmute notifications" : "Mute notifications"}
          subtitle={isMuted ? "Resume alerts for new replies" : "Silence alerts for this thread"}
          onPress={() => void run(() => toggleConversationFlag(conversationId, meta, "muted"))}
        />

        <ActionSheetRow
          icon="mail-unread-outline"
          tone="neutral"
          disabled={busy}
          title="Mark as unread"
          subtitle="Return to inbox as unread"
          onPress={() => {
            void run(async () => {
              await markConversationUnread(conversationId);
              onLeaveThread();
            }, false);
          }}
        />

        <View style={{ paddingTop: 4, gap: 6 }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: "600",
              textTransform: "uppercase",
              color: t.colors.mutedFg,
              paddingHorizontal: 2,
            }}
          >
            Status
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {(["open", "pending", "resolved", "snoozed"] as const).map((s) => (
              <Chip
                key={s}
                label={conversationStatusLabel(s)}
                active={(conv?.status ?? "open") === s}
                onPress={() => void run(() => updateStatus(conversationId, s))}
              />
            ))}
          </View>
        </View>

        <View style={{ paddingTop: 2, paddingBottom: 4, gap: 6 }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: "600",
              textTransform: "uppercase",
              color: t.colors.mutedFg,
              paddingHorizontal: 2,
            }}
          >
            Priority
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {(["low", "normal", "high", "urgent"] as const).map((p) => (
              <Chip
                key={p}
                label={p.charAt(0).toUpperCase() + p.slice(1)}
                active={(conv?.priority ?? "normal") === p}
                onPress={() => void run(() => updatePriority(conversationId, p))}
              />
            ))}
          </View>
        </View>

        <ActionSheetRow
          icon="information-circle-outline"
          tone="blue"
          chevron
          title="Customer details"
          subtitle="Inspect profile, stats and notes"
          onPress={onOpenInfo}
        />

        {contactId ? (
          <ActionSheetRow
            icon="person-outline"
            tone="blue"
            chevron
            title="Full contact profile"
            subtitle="Open CRM contact page"
            onPress={() => {
              onClose();
              router.push({ pathname: "/crm/contact/[id]", params: { id: contactId } });
            }}
          />
        ) : null}

        <ActionSheetRow
          icon="checkbox-outline"
          tone="brand"
          chevron
          title="Tasks"
          subtitle="Open tasks & follow-ups"
          onPress={() => {
            onClose();
            router.push("/dashboard/tasks");
          }}
        />

        <ActionSheetRow
          icon="download-outline"
          tone="neutral"
          title="Export transcript"
          subtitle="Share thread messages as text"
          onPress={() => {
            void exportTranscript();
          }}
        />

        <ActionSheetRow
          icon="archive-outline"
          tone="amber"
          disabled={busy}
          title={isArchived ? "Unarchive conversation" : "Archive conversation"}
          subtitle={isArchived ? "Restore to active inbox" : "Move out of active inbox"}
          onPress={() => void run(() => setConversationArchived(conversationId, !isArchived))}
        />

        <ActionSheetRow
          icon="alert-circle-outline"
          tone="rose"
          disabled={busy}
          title="Mark as spam"
          subtitle="Archive and flag this thread as spam"
          onPress={() =>
            confirmDestructive(
              "Mark as spam?",
              "This will flag and archive the conversation.",
              () => markConversationSpam(conversationId, meta),
            )
          }
        />

        <ActionSheetRow
          icon="trash-outline"
          tone="rose"
          destructive
          disabled={busy}
          title="Move to trash"
          subtitle="Remove conversation from your inbox"
          onPress={() =>
            confirmDestructive(
              "Move to trash?",
              "This conversation will be removed from the active inbox.",
              () => softDeleteConversation(conversationId),
            )
          }
        />
      </ScrollView>
    </SheetModal>
  );
}

function MessageBubble({ msg, onLongPress }: { msg: MessageRow; onLongPress: () => void }) {
  const t = useTheme();
  const isNote = !!msg.is_internal;

  if (msg.sender_type === "system" && !isNote) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <Surface
          level={1}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: t.radius.full,
            maxWidth: "88%",
          }}
        >
          <Text
            style={[
              t.typography.caption,
              { color: t.colors.mutedFg, textAlign: "center", letterSpacing: 0 },
            ]}
          >
            {msg.body ?? ""}
          </Text>
        </Surface>
      </View>
    );
  }

  const [expanded, setExpanded] = useState(false);
  const isMe = msg.sender_type === "agent" || msg.sender_type === "bot";
  const inbox = t.components.inbox;
  const bg = isNote ? t.colors.note : isMe ? inbox.outgoingBg : inbox.incomingBg;
  const fg = isNote ? t.colors.noteFg : isMe ? inbox.outgoingText : inbox.incomingText;
  const bodyLen = msg.body?.length ?? 0;
  const lineCount = msg.body ? msg.body.split("\n").length : 0;
  const isLongBubble = bodyLen > 320 || lineCount > 6 || (msg.attachments?.length ?? 0) > 2;
  const collapsed = isLongBubble && !expanded;

  return (
    <View style={{ alignItems: isMe ? "flex-end" : "flex-start" }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={320}
        accessibilityHint="Long press for message actions"
        style={({ pressed }) => ({
          opacity: pressed ? 0.85 : 1,
          maxWidth: "82%",
          minWidth: 0,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: t.radius.lg,
          backgroundColor: bg,
          borderWidth: isNote || !isMe ? 1 : 0,
          borderColor: isNote ? t.colors.noteBorder : t.colors.rim,
          borderTopRightRadius: isMe ? 4 : t.radius.lg,
          borderTopLeftRadius: isMe ? t.radius.lg : 4,
        })}
      >
        {isNote ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <IconBadge
              icon="lock-closed"
              tone="amber"
              size={32}
              style={{ width: 22, height: 22, borderRadius: 6 }}
            />
            <Text style={{ color: fg, fontSize: 11, fontWeight: "700", letterSpacing: 0 }}>
              Internal note
            </Text>
          </View>
        ) : null}
        <View style={collapsed ? { maxHeight: 220, overflow: "hidden" } : undefined}>
          {msg.body ? (
            <RichText
              value={msg.body}
              style={{ color: fg, fontSize: 15, letterSpacing: 0 }}
              linkColor={isMe && !isNote ? t.colors.primaryFg : t.colors.primary}
            />
          ) : null}
          {msg.attachments?.map((a) => {
          const isAudio = a.mime_type?.startsWith("audio");
          const isImage = a.mime_type?.startsWith("image");
          const label = isAudio
            ? `Voice note${a.duration_ms ? ` ${Math.round(a.duration_ms / 1000)}s` : ""}`
            : isImage
              ? "Image"
              : (a.name ?? "file");
          return (
            <Pressable
              key={a.id}
              disabled={!a.url}
              onPress={() => {
                if (a.url) Linking.openURL(a.url).catch(() => {});
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 6,
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: t.radius.sm,
                minWidth: 0,
                backgroundColor:
                  isMe && !isNote ? "rgba(255,255,255,0.16)" : t.colors.surfaceLevel1,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Icon
                name={
                  isAudio ? "mic-outline" : isImage ? "image-outline" : "document-attach-outline"
                }
                size="xs"
                color={fg}
              />
              <Text
                style={{ color: fg, fontSize: 12, flexShrink: 1, minWidth: 0, letterSpacing: 0 }}
                numberOfLines={1}
              >
                {label}
              </Text>
              </Pressable>
            );
          })}
        </View>
        {isLongBubble ? (
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            hitSlop={6}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              alignSelf: "flex-start",
              gap: 4,
              marginTop: 6,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text
              style={{
                color: isNote ? fg : isMe ? fg : t.colors.primary,
                fontSize: 12.5,
                fontWeight: "700",
                letterSpacing: 0,
              }}
            >
              {expanded ? "Show less" : "Show more"}
            </Text>
            <Icon
              name={expanded ? "chevron-up" : "chevron-down"}
              size={13}
              color={isNote ? fg : isMe ? fg : t.colors.primary}
            />
          </Pressable>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 4,
            marginTop: 4,
          }}
        >
          <Text
            style={[t.tabularNums, { color: fg, opacity: 0.72, fontSize: 10.5, letterSpacing: 0 }]}
            numberOfLines={1}
          >
            {new Date(msg.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
          {isMe && !isNote && msg.status ? (
            <Icon
              name={
                msg.status === "read" || msg.status === "delivered" ? "checkmark-done" : "checkmark"
              }
              size={12}
              color={
                msg.status === "read"
                  ? inbox.tickSeenColor
                  : (inbox.tickUnseenColor ?? fg)
              }
              style={{ opacity: msg.status === "read" ? 1 : 0.72 }}
            />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/**
 * Call options. The built-in call is the web app's translated voice/video call
 * (WebRTC + live translation): it needs a browser engine, so it opens the web
 * inbox with `?startCall=<conversationId>`, which brings up the call screen for
 * this conversation where the agent sends the customer the call link.
 */
function CallSheet({
  open,
  conversationId,
  workspaceId,
  phone,
  onClose,
}: {
  open: boolean;
  conversationId: string;
  workspaceId?: string | null;
  phone: string | null;
  onClose: () => void;
}) {
  const base = env.API_BASE_URL?.replace(/\/+$/, "");
  const callUrl = base
    ? (() => {
        const params = new URLSearchParams({
          conversationId,
          startCall: conversationId,
        });
        if (workspaceId) params.set("org", workspaceId);
        return `${base}/inbox?${params.toString()}`;
      })()
    : null;

  const dialPhone = async () => {
    if (!phone) return;
    const sanitized = phone.replace(/[^\d+]/g, "");
    if (!sanitized) {
      Alert.alert("Invalid phone number", "No dialable digits were found for this contact.");
      return;
    }
    const telUrl = `tel:${sanitized}`;
    try {
      const supported = await Linking.canOpenURL(telUrl);
      if (!supported) {
        Alert.alert(
          "Dialer unavailable",
          `This device cannot place phone calls directly. Number: ${sanitized}`,
        );
        return;
      }
      await Linking.openURL(telUrl);
    } catch {
      Alert.alert("Call failed", "Could not open the phone dialer.");
    }
  };

  return (
    <SheetModal
      visible={open}
      onClose={onClose}
      title="Call"
      subtitle="Choose how to call this customer"
      variant="sheet"
    >
      <View>
        <NavRow
          first
          icon="videocam-outline"
          title="SwiftChat call (built-in)"
          subtitle="Voice or video call with live translation"
          chevron={false}
          disabled={!callUrl}
          onPress={() => {
            if (!callUrl) return;
            onClose();
            Linking.openURL(callUrl).catch(() =>
              Alert.alert("Could not open the call screen", "Check your browser settings and try again."),
            );
          }}
        />
        {callUrl ? (
          <NavRow
            icon="copy-outline"
            title="Copy call screen link"
            subtitle="Open in any browser to start or join the call"
            chevron={false}
            onPress={async () => {
              await Clipboard.setStringAsync(callUrl);
              onClose();
              Alert.alert("Link copied", "Call screen link copied to clipboard.");
            }}
          />
        ) : null}
        {phone ? (
          <NavRow
            icon="call-outline"
            title="Phone call"
            subtitle={phone}
            chevron={false}
            onPress={() => {
              onClose();
              void dialPhone();
            }}
          />
        ) : null}
      </View>
    </SheetModal>
  );
}

function MessageActionsSheet({
  msg,
  onClose,
  onReply,
}: {
  msg: MessageRow | null;
  onClose: () => void;
  onReply: (msg: MessageRow) => void;
}) {
  const text = msg?.body ? stripFormatting(msg.body) : "";
  const fileUrl = msg?.attachments?.find((a) => a.url)?.url ?? null;
  const rows: Array<{
    title: string;
    icon: Parameters<typeof NavRow>[0]["icon"];
    run: () => void;
  }> = [];
  if (msg && !msg.is_internal)
    rows.push({ title: "Reply", icon: "reply-outline", run: () => onReply(msg) });
  if (text)
    rows.push({
      title: "Copy text",
      icon: "copy-outline",
      run: () => {
        Clipboard.setStringAsync(text)
          .then(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
          .catch(() => {});
        onClose();
      },
    });
  if (fileUrl)
    rows.push({
      title: "Open / download file",
      icon: "download-outline",
      run: () => {
        Linking.openURL(fileUrl).catch(() => {});
        onClose();
      },
    });
  if (text || fileUrl)
    rows.push({
      title: "Share",
      icon: "share-outline",
      run: () => {
        onClose();
        Share.share({ message: [text, fileUrl].filter(Boolean).join("\n") }).catch(() => {});
      },
    });
  return (
    <SheetModal
      visible={!!msg}
      onClose={onClose}
      title="Message actions"
      subtitle={text ? text.slice(0, 80) : undefined}
      variant="sheet"
    >
      <View>
        {rows.map((r, i) => (
          <NavRow
            key={r.title}
            first={i === 0}
            title={r.title}
            icon={r.icon}
            chevron={false}
            onPress={r.run}
          />
        ))}
      </View>
    </SheetModal>
  );
}

function FormatBtn({
  label,
  hint,
  marker,
  onPress,
}: {
  label: string;
  hint: string;
  marker: RichMarker;
  onPress: (marker: RichMarker) => void;
}) {
  const t = useTheme();
  const extra: TextStyle =
    marker === "*"
      ? { fontWeight: "700" }
      : marker === "_"
        ? { fontStyle: "italic" }
        : marker === "~"
          ? { textDecorationLine: "line-through" }
          : { fontFamily: Platform.select({ ios: "Menlo", android: "monospace" }) };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      onPress={() => onPress(marker)}
      hitSlop={6}
      style={({ pressed }) => ({
        minWidth: 30,
        height: 28,
        paddingHorizontal: 8,
        borderRadius: t.radius.sm,
        borderWidth: 1,
        borderColor: t.colors.border,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? t.colors.muted : t.colors.card,
      })}
    >
      <Text style={[{ color: t.colors.foreground, fontSize: 12.5, letterSpacing: 0 }, extra]}>
        {label}
      </Text>
    </Pressable>
  );
}

function QuickReplyPicker({
  open,
  loading,
  error,
  replies,
  onRetry,
  onClose,
  onPick,
}: {
  open: boolean;
  loading: boolean;
  error: boolean;
  replies: Array<{ id: string; name: string; body?: string | null; shortcut?: string | null }>;
  onRetry: () => void;
  onClose: () => void;
  onPick: (body: string) => void;
}) {
  const t = useTheme();
  return (
    <SheetModal
      visible={open}
      onClose={onClose}
      title="Quick replies"
      subtitle="Tap a snippet to insert into your message"
      variant="sheet"
    >
      <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
        {error ? (
          <EmptyState
            compact
            icon="alert-circle-outline"
            text="Could not load quick replies"
            actionLabel="Retry"
            onAction={onRetry}
          />
        ) : loading ? (
          <EmptyState compact loading text="Loading quick replies…" />
        ) : replies.length === 0 ? (
          <EmptyState compact icon="flash-outline" text="No quick replies configured." />
        ) : (
          replies.map((r, i) => (
            <Pressable
              key={r.id}
              onPress={() => onPick(r.body ?? "")}
              style={({ pressed }) => ({
                paddingVertical: 12,
                paddingHorizontal: 8,
                borderRadius: t.radius.sm,
                backgroundColor: pressed ? t.colors.muted : "transparent",
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: t.colors.hairline,
                minWidth: 0,
              })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text
                  style={[t.typography.title, { color: t.colors.foreground, flex: 1, minWidth: 0 }]}
                  numberOfLines={1}
                >
                  {r.name}
                </Text>
                {r.shortcut ? (
                  <Badge label={`/${r.shortcut}`} tone="neutral" size="xs" rawLabel />
                ) : null}
              </View>
              <Text
                style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
                numberOfLines={2}
              >
                {stripFormatting(r.body)}
              </Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SheetModal>
  );
}

function CustomerSidebar({
  open,
  onClose,
  conversationId,
  currentUserId,
  contact,
  conversation,
  stats,
  notes,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  conversationId: string;
  currentUserId: string | null;
  contact: ContactInfo | null | undefined;
  conversation: ConversationMeta | null | undefined;
  stats: { total: number; open: number; resolved: number } | null;
  notes: Array<{ id: string; body: string; created_at: string }>;
  onUpdated: () => void;
}) {
  const t = useTheme();
  const displayName = resolveContactLabel(contact, "—");
  const companyLabel = [contact?.company_name ?? contact?.company?.name, contact?.company?.industry]
    .filter(Boolean)
    .join(" · ");
  const roleLabel = [contact?.job_title, contact?.department].filter(Boolean).join(" · ");
  const addr = contact?.address as Record<string, unknown> | null | undefined;
  const locationParts = addr
    ? [addr.city, addr.state, addr.country]
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter(Boolean)
    : [];
  const locationLabel = locationParts.length > 0 ? locationParts.join(", ") : null;
  const waPhone = (contact?.whatsapp ?? contact?.phone ?? "").replace(/[^\d]/g, "");
  const isResolved = conversation?.status === "resolved";
  const isMine = Boolean(currentUserId && conversation?.assignee_id === currentUserId);

  return (
    <SheetModal
      visible={open}
      onClose={onClose}
      title="Customer profile"
      subtitle={displayName !== "—" ? displayName : undefined}
      variant="sheet"
    >
      <ScrollView
        style={{ maxHeight: 480 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: t.spacing.md, paddingBottom: t.spacing.md }}
      >
        {/* Quick contact + thread actions */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {contact?.phone ? (
            <SmallButton
              title="Call"
              icon="call-outline"
              variant="outline"
              onPress={() => Linking.openURL(`tel:${contact.phone}`).catch(() => {})}
            />
          ) : null}
          {waPhone ? (
            <SmallButton
              title="WhatsApp"
              icon="logo-whatsapp"
              variant="outline"
              onPress={() => Linking.openURL(`https://wa.me/${waPhone}`).catch(() => {})}
            />
          ) : null}
          {contact?.email ? (
            <SmallButton
              title="Email"
              icon="mail-outline"
              variant="outline"
              onPress={() => Linking.openURL(`mailto:${contact.email}`).catch(() => {})}
            />
          ) : null}
          <SmallButton
            title={isResolved ? "Reopen" : "Resolve"}
            icon={isResolved ? "refresh-outline" : "checkmark-circle-outline"}
            variant="secondary"
            onPress={() => {
              void updateStatus(conversationId, isResolved ? "open" : "resolved")
                .then(onUpdated)
                .catch(() => {});
            }}
          />
          {currentUserId ? (
            <SmallButton
              title={isMine ? "Unassign" : "Assign me"}
              icon={isMine ? "person-remove-outline" : "person-add-outline"}
              variant="secondary"
              onPress={() => {
                void updateAssignment(conversationId, isMine ? null : currentUserId)
                  .then(onUpdated)
                  .catch(() => {});
              }}
            />
          ) : null}
        </View>

        <SectionCard title="Profile">
          <ListRow title="Name" subtitle={displayName} />
          <ListRow title="Email" subtitle={contact?.email ?? "—"} />
          <ListRow title="Phone" subtitle={contact?.phone ?? "—"} />
          {contact?.whatsapp && contact.whatsapp !== contact.phone ? (
            <ListRow title="WhatsApp" subtitle={contact.whatsapp} />
          ) : null}
          <ListRow title="Company" subtitle={companyLabel || "—"} />
          {roleLabel ? <ListRow title="Role & Dept" subtitle={roleLabel} /> : null}
          {locationLabel || contact?.timezone ? (
            <ListRow
              title="Location"
              subtitle={[locationLabel, contact?.timezone].filter(Boolean).join(" · ")}
            />
          ) : null}
          {contact?.lifecycle_stage || contact?.customer_status || contact?.status ? (
            <ListRow
              title="Stage & Status"
              right={
                <View style={{ flexDirection: "row", gap: 4 }}>
                  {contact?.lifecycle_stage ? (
                    <Badge label={contact.lifecycle_stage} tone="neutral" dot size="xs" />
                  ) : null}
                  {contact?.customer_status || contact?.status ? (
                    <Badge
                      label={contact.customer_status ?? contact.status ?? ""}
                      tone={statusTone(contact.customer_status ?? contact.status)}
                      size="xs"
                    />
                  ) : null}
                </View>
              }
            />
          ) : null}
          {contact?.owner_name ? <ListRow title="Owner" subtitle={contact.owner_name} /> : null}
          {contact?.customer_health_score != null || contact?.customer_lifetime_value != null ? (
            <ListRow
              title="Health & Value"
              subtitle={[
                contact.customer_health_score != null
                  ? `Health ${contact.customer_health_score}/100`
                  : null,
                contact.customer_lifetime_value != null
                  ? `LTV $${Number(contact.customer_lifetime_value).toLocaleString()}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ) : null}
          {Array.isArray(contact?.tags) && contact.tags.length > 0 ? (
            <View
              style={{
                paddingHorizontal: t.spacing.md,
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: t.colors.hairline,
                gap: 6,
              }}
            >
              <Text style={[t.typography.caption, { color: t.colors.mutedFg }]}>TAGS</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {contact.tags.map((tag) => (
                  <Badge key={tag} label={tag} tone="primary" size="xs" rawLabel />
                ))}
              </View>
            </View>
          ) : null}
          {contact?.do_not_contact ? (
            <View
              style={{
                paddingHorizontal: t.spacing.md,
                paddingVertical: 8,
                borderTopWidth: 1,
                borderTopColor: t.colors.hairline,
              }}
            >
              <Badge label="Do not contact" tone="destructive" size="xs" />
            </View>
          ) : null}
          {contact?.id ? (
            <NavRow
              title="Open Contact 360"
              subtitle="Full profile, chats, notes, tasks & deals"
              icon="person-outline"
              onPress={() => {
                onClose();
                router.push({ pathname: "/crm/contact/[id]", params: { id: String(contact.id) } });
              }}
            />
          ) : null}
        </SectionCard>

        <SectionCard title="Conversation">
          <ListRow
            title="Channel"
            right={
              conversation?.channel ? (
                <Badge label={conversation.channel} tone="neutral" size="xs" />
              ) : undefined
            }
            subtitle={!conversation?.channel ? "—" : undefined}
          />
          <ListRow
            title="Status"
            right={
              conversation?.status ? (
                <Badge
                  label={conversation.status}
                  tone={statusTone(conversation.status)}
                  size="xs"
                  dot
                />
              ) : undefined
            }
            subtitle={!conversation?.status ? "—" : undefined}
          />
          {conversation?.priority ? (
            <ListRow
              title="Priority"
              right={
                <Badge
                  label={conversation.priority}
                  tone={
                    conversation.priority === "urgent"
                      ? "destructive"
                      : conversation.priority === "high"
                        ? "warning"
                        : "neutral"
                  }
                  size="xs"
                />
              }
            />
          ) : null}
          <ListRow
            title="Assignee"
            subtitle={
              conversation?.assignee_name ??
              (conversation?.assignee_id ? "Assigned agent" : "Unassigned")
            }
            last={!stats}
          />
          {stats ? (
            <ListRow
              title="Thread history"
              subtitle={`${stats.total} total · ${stats.open} open · ${stats.resolved} resolved`}
              last
            />
          ) : null}
        </SectionCard>

        <SectionCard title={`Internal notes (${notes.length})`}>
          {notes.length === 0 ? (
            <EmptyState compact icon="document-text-outline" text="No internal notes yet." />
          ) : (
            notes.map((n) => (
              <Card
                key={n.id}
                padded
                style={{
                  backgroundColor: t.colors.note,
                  borderColor: t.colors.noteBorder,
                  minWidth: 0,
                }}
              >
                <Text style={[t.typography.small, { color: t.colors.noteFg }]}>{n.body}</Text>
                <Text
                  style={[
                    t.tabularNums,
                    {
                      color: t.colors.noteFg,
                      opacity: 0.65,
                      fontSize: 10.5,
                      marginTop: 4,
                      letterSpacing: 0,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {new Date(n.created_at).toLocaleString()}
                </Text>
              </Card>
            ))
          )}
        </SectionCard>
      </ScrollView>
    </SheetModal>
  );
}

async function uploadFile(
  uri: string,
  mime: string,
  conversationId: string,
): Promise<string | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return null;
    let wsId = useAppStore.getState().activeWorkspace;
    if (!wsId) {
      const { data: convo } = await supabase
        .from("conversations")
        .select("workspace_id")
        .eq("id", conversationId)
        .maybeSingle();
      wsId = (convo as { workspace_id?: string | null } | null)?.workspace_id ?? null;
    }
    if (!wsId) throw new Error("No active workspace");
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const bin = globalThis.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ext = mime.split("/")[1] ?? "bin";
    const path = `${wsId}/mobile/${conversationId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("attachments").upload(path, bytes, {
      contentType: mime,
      upsert: false,
    });
    if (error) throw error;
    const { data: signed } = await supabase.storage
      .from("attachments")
      .createSignedUrl(path, 60 * 60 * 24 * 7);
    return (
      signed?.signedUrl ?? supabase.storage.from("attachments").getPublicUrl(path).data.publicUrl
    );
  } catch (e) {
    Alert.alert("Upload failed", e instanceof Error ? e.message : "Try again");
    return null;
  }
}

import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { Text } from "@/components/AppText";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  EmptyState,
  FilterDropdown,
  Icon,
  IconBadge,
  SearchField,
  SheetModal,
  type FilterOption,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { useAppStore } from "@/stores/appStore";
import {
  fetchConversations,
  fetchInboxSummary,
  markConversationRead,
  markConversationUnread,
  setConversationArchived,
  toggleConversationFlag,
  updateAssignment,
  updatePriority,
  updateStatus,
  conversationStatusLabel,
  type ConversationRow,
  type InboxFilter,
  type InboxSort,
  type InboxView,
} from "@/api/inbox";

const CHANNELS = [
  "all",
  "whatsapp",
  "messenger",
  "instagram",
  "telegram",
  "viber",
  "line",
  "wechat",
  "email",
  "sms",
  "webchat",
  "facebook",
  "youtube",
  "linkedin",
  "tiktok",
] as const;

type ChannelFilter = (typeof CHANNELS)[number];

const VIEW_DEFINITIONS: Array<{
  key: InboxView;
  label: string;
  icon: IconName;
  section: string;
  countKey?: InboxView;
}> = [
  {
    key: "all",
    label: "All conversations",
    icon: "file-tray-outline",
    section: "Inbox",
    countKey: "all",
  },
  {
    key: "unread",
    label: "Unread",
    icon: "mail-unread-outline",
    section: "Inbox",
    countKey: "unread",
  },
  {
    key: "mine",
    label: "Assigned to me",
    icon: "person-outline",
    section: "Inbox",
    countKey: "mine",
  },
  {
    key: "unassigned",
    label: "Unassigned",
    icon: "person-add-outline",
    section: "Inbox",
    countKey: "unassigned",
  },
  { key: "open", label: "Open", icon: "time-outline", section: "Status", countKey: "open" },
  {
    key: "pending",
    label: "Pending",
    icon: "hourglass-outline",
    section: "Status",
    countKey: "pending",
  },
  {
    key: "resolved",
    label: "Resolved",
    icon: "checkmark-circle-outline",
    section: "Status",
    countKey: "resolved",
  },
  { key: "pinned", label: "Pinned", icon: "pin-outline", section: "Saved" },
  { key: "starred", label: "Starred", icon: "star-outline", section: "Saved" },
  {
    key: "archived",
    label: "Archived",
    icon: "archive-outline",
    section: "More",
    countKey: "archived",
  },
];

const SORT_OPTIONS: Array<{
  key: InboxSort;
  label: string;
  subtitle: string;
  icon: IconName;
}> = [
  { key: "recent", label: "Most recent", subtitle: "Newest activity first", icon: "time-outline" },
  {
    key: "oldest",
    label: "Oldest first",
    subtitle: "Longest waiting threads first",
    icon: "arrow-up-outline",
  },
  {
    key: "priority",
    label: "Priority",
    subtitle: "Urgent and high priority first",
    icon: "alert-circle-outline",
  },
  {
    key: "unread",
    label: "Unread first",
    subtitle: "Highest unread count first",
    icon: "mail-unread-outline",
  },
];

function channelMeta(channel: string | null | undefined): {
  icon: IconName;
  badgeIcon: IconName;
  badgeBg: string;
  label: string;
} {
  switch ((channel ?? "").toLowerCase()) {
    case "whatsapp":
      return {
        icon: "logo-whatsapp",
        badgeIcon: "logo-whatsapp",
        badgeBg: "#10B981",
        label: "WhatsApp",
      };
    case "email":
      return { icon: "mail-outline", badgeIcon: "mail", badgeBg: "#2563EB", label: "Email" };
    case "instagram":
      return {
        icon: "logo-instagram",
        badgeIcon: "logo-instagram",
        badgeBg: "#9333EA",
        label: "Instagram",
      };
    case "messenger":
      return {
        icon: "chatbubble-ellipses-outline",
        badgeIcon: "chatbubble-ellipses",
        badgeBg: "#0078FF",
        label: "Messenger",
      };
    case "telegram":
      return {
        icon: "paper-plane-outline",
        badgeIcon: "paper-plane",
        badgeBg: "#0284C7",
        label: "Telegram",
      };
    case "sms":
      return { icon: "chatbox-outline", badgeIcon: "chatbox", badgeBg: "#D97706", label: "SMS" };
    case "webchat":
    case "livechat":
    case "live_chat":
      return {
        icon: "chatbubbles-outline",
        badgeIcon: "chatbubbles",
        badgeBg: "#F97316",
        label: "Live Chat",
      };
    case "viber":
      return { icon: "call-outline", badgeIcon: "call", badgeBg: "#7360F2", label: "Viber" };
    case "line":
      return {
        icon: "chatbubble-outline",
        badgeIcon: "chatbubble",
        badgeBg: "#06C755",
        label: "LINE",
      };
    case "wechat":
      return {
        icon: "chatbubbles-outline",
        badgeIcon: "chatbubbles",
        badgeBg: "#07C160",
        label: "WeChat",
      };
    case "facebook":
      return {
        icon: "logo-facebook",
        badgeIcon: "logo-facebook",
        badgeBg: "#1877F2",
        label: "Facebook",
      };
    case "youtube":
      return {
        icon: "logo-youtube",
        badgeIcon: "logo-youtube",
        badgeBg: "#EF4444",
        label: "YouTube",
      };
    case "linkedin":
      return {
        icon: "logo-linkedin",
        badgeIcon: "logo-linkedin",
        badgeBg: "#0A66C2",
        label: "LinkedIn",
      };
    case "tiktok":
      return { icon: "logo-tiktok", badgeIcon: "logo-tiktok", badgeBg: "#18181B", label: "TikTok" };
    case "voice":
      return { icon: "call-outline", badgeIcon: "call", badgeBg: "#0F766E", label: "Voice" };
    default:
      return {
        icon: "globe-outline",
        badgeIcon: "chatbubble",
        badgeBg: "#64748B",
        label: channel ?? "Chat",
      };
  }
}

export default function Inbox() {
  const t = useTheme();
  const qc = useQueryClient();
  const { user } = useAuth();
  const online = useAppStore((s) => s.networkOnline);
  const workspaceId = useAppStore((s) => s.activeWorkspace);

  const [view, setView] = useState<InboxView>("all");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [sort, setSort] = useState<InboxSort>("recent");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [activeConversation, setActiveConversation] = useState<ConversationRow | null>(null);

  const invalidateInbox = () => qc.invalidateQueries({ queryKey: ["conversations"] });

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setDebouncedQ("");
      return;
    }
    const timer = setTimeout(() => setDebouncedQ(trimmed), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const filter: InboxFilter = useMemo(
    () => ({
      view,
      channel: channel === "all" ? null : channel,
      sort,
      q: debouncedQ,
      workspaceId,
    }),
    [view, channel, sort, debouncedQ, workspaceId],
  );

  const query = useQuery({
    queryKey: ["conversations", filter],
    queryFn: () => fetchConversations(filter, user?.id),
  });

  const summaryQuery = useQuery({
    queryKey: ["conversations", "summary", workspaceId, user?.id],
    queryFn: () => fetchInboxSummary(workspaceId, user?.id),
  });

  useRealtimeTable("conversations", ["conversations"]);
  useRealtimeTable("messages", ["conversations"]);

  const viewOptions = useMemo<FilterOption<InboxView>[]>(() => {
    const badges = summaryQuery.data?.viewBadges;
    return VIEW_DEFINITIONS.map((def) => ({
      key: def.key,
      label: def.label,
      icon: def.icon,
      section: def.section,
      badge: def.countKey && badges?.[def.countKey] ? badges[def.countKey] : undefined,
    }));
  }, [summaryQuery.data?.viewBadges]);

  const totalUnread = summaryQuery.data?.totalUnread ?? 0;

  const channelOptions = useMemo<FilterOption<ChannelFilter>[]>(() => {
    const byChannel = summaryQuery.data?.unreadByChannel;
    return CHANNELS.map((c) => {
      if (c === "all") {
        return {
          key: c,
          label: "All channels",
          icon: "file-tray-outline" as IconName,
          badge: totalUnread > 0 ? totalUnread : undefined,
        };
      }
      const meta = channelMeta(c);
      const chUnread = byChannel?.[c];
      return {
        key: c,
        label: meta.label,
        icon: meta.icon,
        badge: chUnread && chUnread > 0 ? chUnread : undefined,
      };
    });
  }, [summaryQuery.data?.unreadByChannel, totalUnread]);

  const hasActiveFilters =
    view !== "all" || channel !== "all" || sort !== "recent" || q.trim().length > 0;

  const resetFilters = () => {
    setView("all");
    setChannel("all");
    setSort("recent");
    setQ("");
    setDebouncedQ("");
  };

  return (
    <Screen style={{ padding: 0 }}>
      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 8,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <FilterDropdown
            title="Inbox view"
            value={view}
            options={viewOptions}
            onChange={setView}
            isDefault={view === "all"}
            iconColor={t.colors.primary}
            trailingIcon="chevrons"
            height={40}
            fullWidth
            style={{ paddingHorizontal: 9 }}
          />
          <FilterDropdown
            title="Channels"
            value={channel}
            options={channelOptions}
            onChange={setChannel}
            isDefault={channel === "all"}
            rightBadge={totalUnread > 0 ? totalUnread : undefined}
            trailingIcon="chevron"
            height={40}
            fullWidth
            style={{ paddingHorizontal: 9 }}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchField value={q} onChangeText={setQ} placeholder="Search conversations" />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sort and filter options"
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setOptionsOpen(true);
            }}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: t.components.input.radius,
              borderWidth: t.components.input.borderWidth,
              borderColor:
                sort !== "recent" ? t.colors.brandBorder : t.components.input.borderColor,
              backgroundColor: pressed
                ? t.colors.muted
                : sort !== "recent"
                  ? t.colors.primaryMuted
                  : t.isDark
                    ? t.colors.surfaceLevel1
                    : t.colors.card,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            })}
          >
            <Icon
              name="options-outline"
              size={21}
              color={sort !== "recent" ? t.colors.primary : t.colors.foreground}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Inbox actions"
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setActionsOpen(true);
            }}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: t.components.input.radius,
              borderWidth: t.components.input.borderWidth,
              borderColor: t.components.input.borderColor,
              backgroundColor: pressed
                ? t.colors.muted
                : t.isDark
                  ? t.colors.surfaceLevel1
                  : t.colors.card,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              position: "relative",
            })}
          >
            <Icon name="ellipsis-vertical" size={20} color={t.colors.foreground} />
            <View
              style={{
                position: "absolute",
                top: 6,
                right: 6,
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: online ? t.colors.primary : t.colors.warning,
              }}
            />
          </Pressable>
        </View>
      </View>

      {!online ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: t.spacing.lg,
            paddingVertical: t.spacing.sm,
            backgroundColor: t.colors.warningMuted,
            borderBottomWidth: 1,
            borderBottomColor: t.colors.hairline,
          }}
        >
          <Icon name="cloud-offline-outline" size="xs" color={t.colors.warningFg} />
          <Text
            style={[
              t.typography.small,
              { color: t.colors.warningFg, fontWeight: "500", flex: 1, minWidth: 0 },
            ]}
            numberOfLines={1}
          >
            Offline — showing cached conversations
          </Text>
        </View>
      ) : null}

      <FlatList
        data={query.data ?? []}
        keyExtractor={(i) => i.id}
        removeClippedSubviews
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        style={{ flex: 1, backgroundColor: t.colors.card }}
        contentContainerStyle={{
          paddingBottom: 24,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isFetching && !query.isPending}
            onRefresh={() => {
              void Promise.all([query.refetch(), summaryQuery.refetch()]);
            }}
            tintColor={t.colors.primary}
          />
        }
        renderItem={({ item }) => (
          <ConversationItem
            item={item}
            currentUserId={user?.id ?? null}
            onOpen={() => router.push({ pathname: "/conversation/[id]", params: { id: item.id } })}
            onResolve={async () => {
              const nextStatus = item.status === "resolved" ? "open" : "resolved";
              await updateStatus(item.id, nextStatus);
              await invalidateInbox();
            }}
            onAssignSelf={async () => {
              if (!user) return;
              const nextAssignee = item.assignee_id === user.id ? null : user.id;
              await updateAssignment(item.id, nextAssignee);
              await invalidateInbox();
            }}
            onOpenMore={() => setActiveConversation(item)}
          />
        )}
        ListEmptyComponent={
          query.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text="Could not load conversations"
              subtitle={
                query.error instanceof Error
                  ? query.error.message
                  : "Pull down or tap retry to sync."
              }
              actionLabel="Retry"
              onAction={() => {
                void query.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon="chatbubbles-outline"
              loading={query.isLoading}
              text={
                query.isLoading
                  ? "Loading conversations…"
                  : debouncedQ
                    ? "No matching conversations"
                    : "No conversations"
              }
              subtitle={
                !query.isLoading
                  ? hasActiveFilters
                    ? "Try clearing a filter or search term."
                    : "Pull down to refresh."
                  : undefined
              }
              actionLabel={!query.isLoading && hasActiveFilters ? "Reset filters" : undefined}
              onAction={!query.isLoading && hasActiveFilters ? resetFilters : undefined}
            />
          )
        }
      />

      <SheetModal
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title="Options"
        subtitle="Sort order and filters"
      >
        <ScrollView
          style={{ maxHeight: 360 }}
          contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
          showsVerticalScrollIndicator={false}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: "600",
              letterSpacing: 0,
              textTransform: "uppercase",
              color: t.colors.mutedFg,
              paddingHorizontal: 4,
              paddingBottom: 2,
            }}
          >
            Sort by
          </Text>
          {SORT_OPTIONS.map((opt) => {
            const on = sort === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSort(opt.key);
                  setOptionsOpen(false);
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 48,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: t.radius.md,
                  borderWidth: on ? 1 : 0,
                  borderColor: on ? t.colors.brandBorder : "transparent",
                  backgroundColor: pressed
                    ? t.colors.muted
                    : on
                      ? t.colors.primaryMuted
                      : t.isDark
                        ? t.colors.surfaceLevel1
                        : t.colors.card,
                })}
              >
                <IconBadge icon={opt.icon} tone={on ? "brand" : "neutral"} size={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={[
                      t.typography.title,
                      {
                        fontSize: 15.5,
                        fontWeight: on ? "600" : "500",
                        color: on ? t.colors.primary : t.colors.foreground,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text numberOfLines={1} style={[t.typography.small, { color: t.colors.mutedFg }]}>
                    {opt.subtitle}
                  </Text>
                </View>
                {on ? <Icon name="checkmark-circle" size={18} color={t.colors.primary} /> : null}
              </Pressable>
            );
          })}

          <View style={{ height: 1, backgroundColor: t.colors.hairline, marginVertical: 4 }} />

          <SheetActionRow
            icon="close-circle-outline"
            tone="neutral"
            label="Reset filters"
            subtitle={hasActiveFilters ? "Back to all conversations" : "Already showing defaults"}
            disabled={!hasActiveFilters}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              resetFilters();
              setOptionsOpen(false);
            }}
          />
        </ScrollView>
      </SheetModal>

      <SheetModal
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
        title="Inbox actions"
        subtitle={online ? "Live sync active" : "Offline mode"}
      >
        <View style={{ gap: 8 }}>
          <SheetActionRow
            icon="refresh-outline"
            tone="brand"
            label="Refresh now"
            subtitle="Sync latest messages and counts"
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setActionsOpen(false);
              void Promise.all([query.refetch(), summaryQuery.refetch()]);
            }}
          />
          <SheetActionRow
            icon="mail-unread-outline"
            tone="emerald"
            label="Show unread only"
            subtitle={
              view === "unread" ? "Currently viewing unread threads" : "Filter to unread threads"
            }
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setView("unread");
              setActionsOpen(false);
            }}
          />
          <SheetActionRow
            icon="close-circle-outline"
            tone="neutral"
            label="Reset filters"
            subtitle="Clear search, channel, view, and sort"
            disabled={!hasActiveFilters}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              resetFilters();
              setActionsOpen(false);
            }}
          />
        </View>
      </SheetModal>

      <ConversationActionsSheet
        item={activeConversation}
        currentUserId={user?.id ?? null}
        onClose={() => setActiveConversation(null)}
        onDone={async () => {
          setActiveConversation(null);
          await invalidateInbox();
        }}
      />
    </Screen>
  );
}

function SheetActionRow({
  icon,
  tone,
  label,
  subtitle,
  disabled = false,
  onPress,
}: {
  icon: IconName;
  tone: IconBadgeTone;
  label: string;
  subtitle?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 48,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: t.radius.md,
        backgroundColor: pressed
          ? t.colors.muted
          : t.isDark
            ? t.colors.surfaceLevel1
            : t.colors.card,
        opacity: disabled ? t.disabledOpacity : 1,
      })}
    >
      <IconBadge icon={icon} tone={tone} size={32} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={[
            t.typography.title,
            { fontSize: 15.5, fontWeight: "500", color: t.colors.foreground },
          ]}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[t.typography.small, { color: t.colors.mutedFg }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function ConversationActionsSheet({
  item,
  currentUserId,
  onClose,
  onDone,
}: {
  item: ConversationRow | null;
  currentUserId: string | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const t = useTheme();
  if (!item) return null;

  const meta = item.metadata ?? {};
  const pinned = meta.pinned === true || meta.pinned === "true";
  const starred = meta.starred === true || meta.starred === "true";
  const isResolved = item.status === "resolved";
  const isMine = Boolean(currentUserId && item.assignee_id === currentUserId);
  const hasUnread = (item.unread_count ?? 0) > 0;
  const title =
    item.contact_display_name ??
    item.subject ??
    item.contact_phone ??
    item.contact_email ??
    "Conversation";

  const run = (fn: () => Promise<unknown>) => {
    Haptics.selectionAsync().catch(() => {});
    void fn()
      .then(() => onDone())
      .catch(() => onClose());
  };

  return (
    <SheetModal
      visible={Boolean(item)}
      onClose={onClose}
      title={title}
      subtitle={`${channelMeta(item.channel).label} · ${conversationStatusLabel(item.status)}`}
    >
      <ScrollView
        style={{ maxHeight: 420 }}
        contentContainerStyle={{ gap: 8, paddingBottom: 6 }}
        showsVerticalScrollIndicator={false}
      >
        <SheetActionRow
          icon="chatbubbles-outline"
          tone="brand"
          label="Open conversation"
          subtitle="Reply and view message history"
          onPress={() => {
            onClose();
            router.push({ pathname: "/conversation/[id]", params: { id: item.id } });
          }}
        />
        {item.contact_id ? (
          <SheetActionRow
            icon="person-outline"
            tone="blue"
            label="Customer profile"
            subtitle="Contact details, tags, tasks & deals"
            onPress={() => {
              onClose();
              router.push({
                pathname: "/crm/contact/[id]",
                params: { id: item.contact_id! },
              });
            }}
          />
        ) : null}
        <SheetActionRow
          icon={isResolved ? "refresh-outline" : "checkmark-circle-outline"}
          tone="emerald"
          label={isResolved ? "Reopen conversation" : "Resolve conversation"}
          subtitle={isResolved ? "Move back to open queue" : "Mark this thread as resolved"}
          onPress={() => run(() => updateStatus(item.id, isResolved ? "open" : "resolved"))}
        />
        <SheetActionRow
          icon={isMine ? "person-remove-outline" : "person-add-outline"}
          tone="purple"
          label={isMine ? "Unassign from me" : "Assign to me"}
          subtitle={isMine ? "Release back to team queue" : "Take ownership of this thread"}
          disabled={!currentUserId}
          onPress={() => run(() => updateAssignment(item.id, isMine ? null : currentUserId))}
        />
        <SheetActionRow
          icon={hasUnread ? "mail-open-outline" : "mail-unread-outline"}
          tone="neutral"
          label={hasUnread ? "Mark as read" : "Mark as unread"}
          onPress={() =>
            run(() => (hasUnread ? markConversationRead(item.id) : markConversationUnread(item.id)))
          }
        />
        <SheetActionRow
          icon={pinned ? "pin" : "pin-outline"}
          tone="brand"
          label={pinned ? "Unpin conversation" : "Pin conversation"}
          onPress={() => run(() => toggleConversationFlag(item.id, meta, "pinned"))}
        />
        <SheetActionRow
          icon={starred ? "star" : "star-outline"}
          tone="amber"
          label={starred ? "Remove star" : "Star conversation"}
          onPress={() => run(() => toggleConversationFlag(item.id, meta, "starred"))}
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
            Priority
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {(["low", "normal", "high", "urgent"] as const).map((p) => {
              const active = (item.priority ?? "normal") === p;
              return (
                <Pressable
                  key={p}
                  accessibilityRole="button"
                  onPress={() => run(() => updatePriority(item.id, p))}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 32,
                    borderRadius: t.radius.sm,
                    borderWidth: 1,
                    borderColor: active ? t.colors.brandBorder : t.colors.border,
                    backgroundColor: pressed
                      ? t.colors.muted
                      : active
                        ? t.colors.primaryMuted
                        : t.colors.card,
                    alignItems: "center",
                    justifyContent: "center",
                  })}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: active ? "600" : "500",
                      color: active ? t.colors.primary : t.colors.foreground,
                    }}
                  >
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <SheetActionRow
          icon="archive-outline"
          tone="rose"
          label={item.is_archived ? "Unarchive conversation" : "Archive conversation"}
          onPress={() => run(() => setConversationArchived(item.id, !item.is_archived))}
        />
      </ScrollView>
    </SheetModal>
  );
}

function ConversationItem({
  item,
  currentUserId,
  onOpen,
  onResolve,
  onAssignSelf,
  onOpenMore,
}: {
  item: ConversationRow;
  currentUserId: string | null;
  onOpen: () => void;
  onResolve: () => Promise<void>;
  onAssignSelf: () => Promise<void>;
  onOpenMore: () => void;
}) {
  const t = useTheme();
  const swipeRef = useRef<ComponentRef<typeof Swipeable>>(null);

  const isResolved = item.status === "resolved";
  const isMine = Boolean(currentUserId && item.assignee_id === currentUserId);
  const rightActions = () => (
    <Pressable
      onPress={() => {
        swipeRef.current?.close();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        void onResolve().catch(() => {});
      }}
      style={{
        backgroundColor: t.colors.success,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 20,
        gap: 4,
      }}
    >
      <Icon
        name={isResolved ? "refresh-outline" : "checkmark-circle-outline"}
        size="sm"
        color="#FFFFFF"
      />
      <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700", letterSpacing: 0 }}>
        {isResolved ? "Reopen" : "Resolve"}
      </Text>
    </Pressable>
  );

  const leftActions = () => (
    <Pressable
      onPress={() => {
        swipeRef.current?.close();
        Haptics.selectionAsync().catch(() => {});
        void onAssignSelf().catch(() => {});
      }}
      style={{
        backgroundColor: t.colors.primary,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 20,
        gap: 4,
      }}
    >
      <Icon name="person-add-outline" size="sm" color={t.colors.primaryFg} />
      <Text
        style={{ color: t.colors.primaryFg, fontSize: 12, fontWeight: "700", letterSpacing: 0 }}
      >
        Assign me
      </Text>
    </Pressable>
  );

  const name =
    item.contact_display_name ??
    item.subject ??
    item.contact_phone ??
    item.contact_email ??
    "Unknown contact";
  const unreadCount = item.unread_count ?? 0;
  const hasUnread = unreadCount > 0;
  const ch = channelMeta(item.channel);
  const meta = item.metadata ?? {};
  const pinned = meta.pinned === true || meta.pinned === "true";
  const starred = meta.starred === true || meta.starred === "true";
  const unsolved = (meta.unsolved === true || meta.unsolved === "true") && !isResolved;
  const outbound = item.last_message_from === "agent" || item.last_message_from === "bot";
  const isUrgentOrHigh = item.priority === "urgent" || item.priority === "high";
  const timestamp = formatCompactRelativeTime(item.last_message_at);

  const statusPill =
    item.status === "pending"
      ? { label: "Pending", tone: "warning" as const }
      : item.status === "resolved"
        ? { label: "Resolved", tone: "success" as const }
        : item.status === "snoozed"
          ? { label: "Snoozed", tone: "neutral" as const }
          : null;
  const priorityPill =
    item.priority === "urgent"
      ? { label: "Urgent", tone: "destructive" as const }
      : item.priority === "high"
        ? { label: "High", tone: "warning" as const }
        : null;

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={rightActions}
      renderLeftActions={leftActions}
      overshootLeft={false}
      overshootRight={false}
      // Owner: scrolling the list kept opening Assign / Reopen. The default 10px start
      // let a slightly diagonal scroll grab the row; now a swipe starts only after a
      // clear 32px sideways drag (the list's vertical scroll wins first), the row
      // follows the finger a bit slower, and it snaps open only past 64px.
      dragOffsetFromLeft={32}
      dragOffsetFromRight={-32}
      friction={1.4}
      leftThreshold={64}
      rightThreshold={64}
    >
      <Pressable
        onPress={onOpen}
        onLongPress={() => {
          Haptics.selectionAsync().catch(() => {});
          onOpenMore();
        }}
        style={({ pressed }) => ({
          paddingHorizontal: 16,
          paddingVertical: 14,
          backgroundColor: pressed ? t.colors.muted : t.colors.card,
          borderBottomWidth: 1,
          borderBottomColor: t.isDark ? "rgba(255, 255, 255, 0.10)" : t.colors.border,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ position: "relative", width: 42, height: 42, flexShrink: 0 }}>
            <Avatar name={name} avatarUrl={item.contact_avatar_url} unread={hasUnread} />
            <View
              style={{
                position: "absolute",
                right: -2,
                bottom: -2,
                width: 19,
                height: 19,
                borderRadius: 9.5,
                backgroundColor: ch.badgeBg,
                borderWidth: 1.5,
                borderColor: t.colors.card,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name={ch.badgeIcon} size={10} color="#FFFFFF" />
            </View>
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 16.5,
                    fontWeight: "600",
                    letterSpacing: 0,
                    color: t.colors.foreground,
                    flexShrink: 1,
                  }}
                  numberOfLines={1}
                >
                  {name}
                </Text>
                {pinned ? <Icon name="pin" size={12} color={t.colors.primary} /> : null}
                {starred ? <Icon name="star" size={12} color="#F59E0B" /> : null}
                {unsolved ? (
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: "#F59E0B",
                      flexShrink: 0,
                    }}
                  />
                ) : null}
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                {isUrgentOrHigh ? <Icon name="alert-circle" size={13} color="#EF4444" /> : null}
                {timestamp ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      t.tabularNums,
                      {
                        fontSize: 13,
                        color: t.colors.mutedFg,
                        letterSpacing: 0,
                      },
                    ]}
                  >
                    {timestamp}
                  </Text>
                ) : null}
              </View>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 4,
                marginTop: 4,
              }}
            >
              {outbound && item.last_message_status === "failed" ? (
                <Icon name="alert-circle" size={13} color="#EF4444" style={{ marginTop: 2.5 }} />
              ) : outbound ? (
                <Icon
                  name="checkmark-done"
                  size={14}
                  color={item.last_message_status === "read" ? "#0EA5E9" : t.colors.mutedFg}
                  style={{ marginTop: 2.5 }}
                />
              ) : null}
              <Text
                numberOfLines={2}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: 14.5,
                  lineHeight: 20,
                  letterSpacing: 0,
                  color: hasUnread ? t.colors.foreground : t.colors.mutedFg,
                  fontWeight: hasUnread ? "500" : "400",
                }}
              >
                {item.last_message_preview?.trim() ? item.last_message_preview : "No messages yet"}
              </Text>
              {/* Owner: the inline icon row looked cluttered. Every row action (resolve,
                  assign, pin, star, profile, read, priority, archive) lives in this one
                  menu; pin/star state still shows beside the name, and swipe keeps the
                  quick resolve/assign. */}
              <View style={{ marginRight: -6, marginTop: -3 }}>
                <RowActionIcon
                  icon="ellipsis-horizontal"
                  label="More chat actions"
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onOpenMore();
                  }}
                />
              </View>
            </View>

            {statusPill || priorityPill || hasUnread ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 8,
                }}
              >
                {statusPill ? (
                  <Badge label={statusPill.label} tone={statusPill.tone} size="xs" />
                ) : null}
                {priorityPill ? (
                  <Badge label={priorityPill.label} tone={priorityPill.tone} size="xs" />
                ) : null}
                {hasUnread ? (
                  <View
                    style={{
                      minWidth: 20,
                      height: 20,
                      backgroundColor: t.colors.primary,
                      borderRadius: t.radius.sm,
                      paddingHorizontal: 6,
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Text
                      style={[
                        t.tabularNums,
                        {
                          color: t.colors.primaryFg,
                          fontSize: 11,
                          fontWeight: "700",
                          letterSpacing: 0,
                        },
                      ]}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Swipeable>
  );
}

function RowActionIcon({
  icon,
  label,
  active = false,
  activeColor,
  activeBg,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  activeColor?: string;
  activeBg?: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={(e) => {
        e.stopPropagation?.();
        onPress();
      }}
      // Minimal: a bare glyph in a round hit area — no border, no box.
      style={({ pressed }) => ({
        width: 26,
        height: 26,
        borderRadius: 13,
        // State is carried by the glyph colour alone; a tint per "on" button made
        // neighbouring circles merge into blobs.
        backgroundColor: pressed
          ? active
            ? (activeBg ?? t.colors.primaryMuted)
            : t.colors.muted
          : "transparent",
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Icon
        name={icon}
        size={14}
        color={active ? (activeColor ?? t.colors.primary) : t.colors.mutedFg}
      />
    </Pressable>
  );
}

function Avatar({
  name,
  avatarUrl,
  unread,
}: {
  name: string;
  avatarUrl?: string | null;
  unread?: boolean;
}) {
  const t = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const trimmedUrl = avatarUrl?.trim();
  if (trimmedUrl && !imgFailed) {
    return (
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          overflow: "hidden",
          backgroundColor: t.colors.surfaceLevel1,
        }}
      >
        <Image
          source={{ uri: trimmedUrl }}
          style={{ width: 42, height: 42 }}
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
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: unread ? t.colors.primaryMuted : t.colors.surfaceLevel1,
        borderWidth: 1,
        borderColor: unread ? t.colors.brandBorder : t.colors.border,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: unread ? t.colors.primary : t.colors.foreground,
          fontWeight: "700",
          fontSize: 14,
          letterSpacing: 0,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

function formatCompactRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return "";

  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 60) return "now";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

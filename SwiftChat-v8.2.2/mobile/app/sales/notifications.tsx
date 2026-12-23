import { useMemo, useState } from "react";
import { View, FlatList, RefreshControl, Linking } from "react-native";
import { Text } from "@/components/AppText";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Stack, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  EmptyState,
  FilterDropdown,
  IconBadge,
  IconButton,
  ItemCard,
  ItemLine,
  type FilterOption,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { queryClient } from "@/api/queryClient";
import { listNotifications, markNotificationRead, type Notification } from "@/api/sales";

type NotifFilter = "all" | "unread" | "read";

const FILTER_OPTIONS: FilterOption<NotifFilter>[] = [
  { key: "all", label: "All notifications", icon: "notifications-outline" },
  { key: "unread", label: "Unread", icon: "mail-unread-outline" },
  { key: "read", label: "Read", icon: "checkmark-done-outline" },
];

function isUnread(n: Notification): boolean {
  return !n.read_at && n.status !== "read";
}

export default function NotificationsScreen() {
  const t = useTheme();
  const { user } = useAuth();
  const [filter, setFilter] = useState<NotifFilter>("all");

  useRealtimeTable(
    "notifications",
    ["sales", "notif-list"],
    user?.id ? `user_id=eq.${user.id}` : undefined,
  );
  const q = useQuery({
    queryKey: ["sales", "notif-list"],
    queryFn: () => (user?.id ? listNotifications(user.id) : Promise.resolve([] as Notification[])),
    enabled: !!user?.id,
  });

  const allItems = useMemo(() => q.data ?? [], [q.data]);
  const unreadItems = useMemo(() => allItems.filter(isUnread), [allItems]);
  const unreadCount = unreadItems.length;

  const filtered = useMemo(() => {
    if (filter === "unread") return allItems.filter(isUnread);
    if (filter === "read") return allItems.filter((n) => !isUnread(n));
    return allItems;
  }, [allItems, filter]);

  const markAll = useMutation({
    mutationFn: async () => {
      await Promise.all(unreadItems.map((n) => markNotificationRead(n.id)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales", "notif-list"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const openNotification = async (item: Notification) => {
    if (isUnread(item)) {
      Haptics.selectionAsync().catch(() => {});
      await markNotificationRead(item.id).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["sales", "notif-list"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
    const url = item.action_url?.trim();
    if (!url) return;
    if (/^https?:\/\//i.test(url)) {
      Linking.openURL(url).catch(() => {});
    } else if (url.startsWith("/")) {
      router.push(url as never);
    }
  };

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Notifications",
          headerRight:
            unreadCount > 0
              ? () => (
                  <IconButton
                    icon="checkmark-done-outline"
                    label="Mark all as read"
                    tone="ghost"
                    size="sm"
                    disabled={markAll.isPending}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      markAll.mutate();
                    }}
                  />
                )
              : undefined,
        }}
      />

      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <FilterDropdown
          title="Filter notifications"
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          isDefault={filter === "all"}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={40}
          rightBadge={unreadCount > 0 ? unreadCount : undefined}
          fullWidth
        />
      </View>

      <FlatList<Notification>
        data={filtered}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{
          paddingHorizontal: t.spacing.lg,
          paddingTop: t.spacing.md,
          paddingBottom: 32,
          flexGrow: 1,
        }}
        ItemSeparatorComponent={() => <View style={{ height: t.spacing.sm }} />}
        refreshControl={
          <RefreshControl
            refreshing={q.isFetching && !q.isPending}
            tintColor={t.colors.primary}
            onRefresh={() => {
              void q.refetch();
            }}
          />
        }
        ListEmptyComponent={
          q.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text="Could not load notifications"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          ) : !q.isLoading && filter !== "all" ? (
            <EmptyState
              icon="notifications-off-outline"
              text={filter === "unread" ? "No unread notifications" : "No read notifications"}
              subtitle="Switch filter to view all notifications."
              actionLabel="Show all"
              onAction={() => setFilter("all")}
            />
          ) : (
            <EmptyState
              icon="notifications-off-outline"
              loading={q.isLoading}
              text={q.isLoading ? "Loading notifications…" : "You're all caught up."}
            />
          )
        }
        renderItem={({ item }) => {
          const unread = isUnread(item);
          return (
            <ItemCard
              title={item.title || "Notification"}
              highlight={unread ? "primary" : undefined}
              right={
                item.category ? (
                  <Badge
                    label={item.category}
                    tone={unread ? "primary" : "neutral"}
                    dot={unread}
                    size="xs"
                  />
                ) : unread ? (
                  <Badge label="Unread" tone="primary" dot size="xs" />
                ) : undefined
              }
              onPress={() => {
                void openNotification(item);
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 2 }}>
                <IconBadge
                  icon={unread ? "notifications" : "notifications-outline"}
                  tone={unread ? "brand" : "neutral"}
                  size={32}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  {item.body ? <ItemLine muted left={item.body} /> : null}
                  <Text
                    style={[t.typography.caption, t.tabularNums, { color: t.colors.mutedFg }]}
                    numberOfLines={1}
                  >
                    {new Date(item.created_at).toLocaleString()}
                  </Text>
                </View>
              </View>
            </ItemCard>
          );
        }}
      />
    </Screen>
  );
}

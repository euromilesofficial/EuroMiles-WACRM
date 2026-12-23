import { useEffect, useMemo, useState } from "react";
import { View, FlatList, Pressable, RefreshControl, Linking } from "react-native";
import { Text } from "@/components/AppText";
import { Stack, router } from "expo-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/api/supabase";
import { queryClient } from "@/api/queryClient";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { Button } from "@/components/Button";
import {
  Badge,
  EmptyState,
  FilterDropdown,
  IconBadge,
  IconButton,
  type FilterOption,
  type IconName,
} from "@/components/ui";
import { Screen } from "@/components/Screen";
import { CATEGORY_META, type NotificationCategory } from "@/notifications/push";

type Notification = {
  id: string;
  title: string | null;
  body: string | null;
  category: string | null;
  action_url: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};

type NotificationFilter = "all" | "unread" | NotificationCategory;

const CATEGORY_ICONS: Partial<Record<NotificationCategory, IconName>> = {
  messages: "chatbubbles-outline",
  assignments: "person-add-outline",
  mentions: "at-outline",
  appointments: "calendar-outline",
  deals: "briefcase-outline",
  payments: "card-outline",
  tickets: "pricetag-outline",
  ai: "sparkles-outline",
  workflows: "git-network-outline",
  announcements: "megaphone-outline",
  general: "notifications-outline",
};

async function fetchNotifications(): Promise<Notification[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from("notifications")
    .select("id, title, body, category, action_url, data, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Notification[];
}

export default function NotificationCenter() {
  const t = useTheme();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const setUnreadStore = useAppStore((s) => s.setUnreadNotifications);

  const q = useQuery({ queryKey: ["notifications"], queryFn: fetchNotifications });
  const allItems = useMemo(() => q.data ?? [], [q.data]);
  const unreadCount = useMemo(
    () => allItems.filter((n) => !n.read_at).length,
    [allItems],
  );

  useEffect(() => {
    if (q.data) setUnreadStore(unreadCount);
  }, [q.data, unreadCount, setUnreadStore]);

  const markAll = useMutation({
    mutationFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      setUnreadStore(0);
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  useEffect(() => {
    let sub: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      sub = supabase
        .channel(`notif-center-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        )
        .subscribe();
    })();
    return () => {
      if (sub) supabase.removeChannel(sub);
    };
  }, []);

  const filterOptions = useMemo<FilterOption<NotificationFilter>[]>(() => {
    const base: FilterOption<NotificationFilter>[] = [
      {
        key: "all",
        label: "All notifications",
        icon: "notifications-outline",
        section: "Status",
        badge: allItems.length > 0 ? allItems.length : undefined,
      },
      {
        key: "unread",
        label: "Unread only",
        icon: "mail-unread-outline",
        section: "Status",
        badge: unreadCount > 0 ? unreadCount : undefined,
      },
    ];

    const categoryCounts = new Map<NotificationCategory, number>();
    for (const item of allItems) {
      const cat = (item.category ?? "general") as NotificationCategory;
      if (cat in CATEGORY_META) {
        categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
      }
    }

    const activeCat =
      filter !== "all" && filter !== "unread" ? filter : null;
    if (activeCat && !categoryCounts.has(activeCat)) {
      categoryCounts.set(activeCat, 0);
    }

    const categories: FilterOption<NotificationFilter>[] = Array.from(categoryCounts.entries()).map(
      ([cat, count]) => ({
        key: cat,
        label: CATEGORY_META[cat].name,
        icon: CATEGORY_ICONS[cat] ?? "notifications-outline",
        section: "Categories",
        badge: count > 0 ? count : undefined,
      }),
    );

    return [...base, ...categories];
  }, [allItems, unreadCount, filter]);

  const filtered = useMemo(() => {
    if (filter === "all") return allItems;
    if (filter === "unread") return allItems.filter((n) => !n.read_at);
    return allItems.filter((n) => (n.category ?? "general") === filter);
  }, [allItems, filter]);

  const onPress = (n: Notification) => {
    if (!n.read_at) markRead.mutate(n.id);
    const url = n.action_url?.trim();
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
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
          headerRight: () => (
            <View style={{ paddingRight: 4 }}>
              <IconButton
                icon="settings-outline"
                label="Notification settings"
                tone="ghost"
                size="sm"
                onPress={() => router.push("/notification-preferences")}
              />
            </View>
          ),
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
          options={filterOptions}
          onChange={setFilter}
          isDefault={filter === "all"}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={38}
          rightBadge={unreadCount > 0 ? unreadCount : undefined}
          fullWidth
        />
        <Button
          title="Mark all read"
          size="sm"
          variant="light"
          icon="checkmark-done-outline"
          disabled={unreadCount === 0 || markAll.isPending}
          loading={markAll.isPending}
          style={{ height: 38, flexShrink: 0 }}
          onPress={() => markAll.mutate()}
        />
      </View>

      <FlatList
        style={{ flex: 1, backgroundColor: t.colors.background }}
        contentContainerStyle={{
          paddingHorizontal: t.spacing.lg,
          paddingTop: t.spacing.md,
          paddingBottom: 32,
          gap: t.spacing.sm,
          flexGrow: 1,
        }}
        data={filtered}
        keyExtractor={(n) => n.id}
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
              subtitle={
                q.error instanceof Error ? q.error.message : "Pull down or tap retry."
              }
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon="notifications-off-outline"
              loading={q.isLoading}
              text={
                q.isLoading
                  ? "Loading notifications…"
                  : filter === "unread"
                    ? "No unread notifications"
                    : filter !== "all"
                      ? "No notifications in this category"
                      : "You're all caught up"
              }
              subtitle={
                !q.isLoading && filter !== "all"
                  ? "Switch back to All notifications to see history."
                  : undefined
              }
              actionLabel={!q.isLoading && filter !== "all" ? "Show all" : undefined}
              onAction={!q.isLoading && filter !== "all" ? () => setFilter("all") : undefined}
            />
          )
        }
        renderItem={({ item }) => {
          const cat = (item.category ?? "general") as NotificationCategory;
          const meta = CATEGORY_META[cat] ?? CATEGORY_META.general;
          const unread = !item.read_at;
          return (
            <Pressable
              onPress={() => onPress(item)}
              style={({ pressed }) => [
                t.card,
                {
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: t.spacing.md,
                  borderColor: unread ? t.colors.brandBorder : t.colors.border,
                  backgroundColor: pressed ? t.colors.muted : t.colors.card,
                },
              ]}
            >
              <IconBadge
                icon={
                  unread
                    ? "notifications"
                    : CATEGORY_ICONS[cat] ?? "notifications-outline"
                }
                tone={unread ? "brand" : "neutral"}
                size={36}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    minWidth: 0,
                  }}
                >
                  <Text
                    style={[
                      t.typography.title,
                      {
                        color: t.colors.foreground,
                        flex: 1,
                        minWidth: 0,
                        letterSpacing: 0,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.title ?? meta.name}
                  </Text>
                  <Badge
                    label={meta.name}
                    tone={unread ? "primary" : "neutral"}
                    size="xs"
                    dot={unread}
                  />
                </View>
                {item.body ? (
                  <Text
                    style={[t.typography.small, { color: t.colors.mutedFg, letterSpacing: 0 }]}
                    numberOfLines={2}
                  >
                    {item.body}
                  </Text>
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[
                    t.typography.caption,
                    t.tabularNums,
                    { color: t.colors.mutedFg, letterSpacing: 0 },
                  ]}
                >
                  {new Date(item.created_at).toLocaleString()}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

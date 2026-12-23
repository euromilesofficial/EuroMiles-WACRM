import { useMemo } from "react";
import { View, Pressable, ScrollView, RefreshControl } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  EmptyState,
  IconBadge,
  ItemCard,
  ItemLine,
  NavRow,
  SectionHeader,
  Surface,
  statusTone,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { MetricCard } from "@/components/DashboardKit";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import {
  fetchSalesDashboard,
  listAppointments,
  listNotifications,
  markNotificationRead,
  formatCurrency,
  type Notification,
} from "@/api/sales";
import { queryClient } from "@/api/queryClient";

export default function SalesTab() {
  const t = useTheme();
  const { user } = useAuth();

  // Realtime — refresh dashboard on any mutation to core tables.
  useRealtimeTable("deals", ["sales", "dashboard"]);
  useRealtimeTable("quotes", ["sales", "dashboard"]);
  useRealtimeTable("invoices", ["sales", "dashboard"]);
  useRealtimeTable("booking_appointments", ["sales", "dashboard"]);
  useRealtimeTable("booking_appointments", ["sales", "upcoming"]);
  useRealtimeTable("notifications", ["sales", "notifications"]);

  const stats = useQuery({
    queryKey: ["sales", "dashboard"],
    queryFn: () => fetchSalesDashboard(user?.id),
  });
  const upcoming = useQuery({
    queryKey: ["sales", "upcoming"],
    queryFn: () =>
      listAppointments({
        from: new Date().toISOString(),
        to: new Date(Date.now() + 7 * 864e5).toISOString(),
      }),
  });
  const notifs = useQuery({
    queryKey: ["sales", "notifications"],
    queryFn: () => (user?.id ? listNotifications(user.id) : Promise.resolve([] as Notification[])),
    enabled: !!user?.id,
  });

  const unreadNotifs = useMemo(
    () => (notifs.data ?? []).filter((n) => n.status === "unread").length,
    [notifs.data],
  );
  const refreshing =
    (stats.isFetching && !stats.isPending) ||
    (upcoming.isFetching && !upcoming.isPending) ||
    (notifs.isFetching && !notifs.isPending);

  const KPIS: {
    label: string;
    value: string;
    sub?: string;
    tone: IconBadgeTone;
    hintTone?: "up" | "down" | "muted";
    icon: IconName;
    to: Href;
  }[] = [
    {
      label: "Open deals",
      value: String(stats.data?.openDeals ?? "—"),
      sub: stats.data ? formatCurrency(stats.data.openValue, "USD") : undefined,
      tone: "emerald",
      hintTone: (stats.data?.openDeals ?? 0) > 0 ? "up" : "muted",
      icon: "git-branch-outline",
      to: "/sales/kanban",
    },
    {
      label: "Won this month",
      value: String(stats.data?.wonThisMonth ?? "—"),
      sub: stats.data ? formatCurrency(stats.data.wonValue, "USD") : undefined,
      tone: "brand",
      hintTone: (stats.data?.wonThisMonth ?? 0) > 0 ? "up" : "muted",
      icon: "trophy-outline",
      to: "/sales/kanban",
    },
    {
      label: "Open quotes",
      value: String(stats.data?.quotesOpen ?? "—"),
      tone: "blue",
      icon: "document-text-outline",
      to: "/sales/quotes",
    },
    {
      label: "Unpaid invoices",
      value: String(stats.data?.invoicesUnpaid ?? "—"),
      sub: stats.data?.invoicesOverdue ? `${stats.data.invoicesOverdue} overdue` : "All current",
      tone: stats.data?.invoicesOverdue ? "rose" : "neutral",
      hintTone: stats.data?.invoicesOverdue ? "down" : "muted",
      icon: "receipt-outline",
      to: "/sales/invoices",
    },
    {
      label: "Today’s meetings",
      value: String(stats.data?.apptsToday ?? "—"),
      tone: "purple",
      icon: "calendar-outline",
      to: "/sales/appointments",
    },
    {
      label: "Tasks due",
      value: String(stats.data?.tasksDue ?? "—"),
      tone: "amber",
      icon: "checkbox-outline",
      to: "/dashboard/tasks",
    },
  ];

  const QUICK_LINKS: { label: string; to: Href; icon: IconName; badge?: number }[] = [
    { label: "Pipeline", to: "/sales/kanban", icon: "git-branch-outline" },
    { label: "Quotes", to: "/sales/quotes", icon: "document-text-outline" },
    { label: "Invoices", to: "/sales/invoices", icon: "receipt-outline" },
    { label: "Appointments", to: "/sales/appointments", icon: "calendar-outline" },
    { label: "Calendar", to: "/sales/calendar", icon: "today-outline" },
    {
      label: "Notifications",
      to: "/sales/notifications",
      icon: "notifications-outline",
      badge: unreadNotifs,
    },
  ];

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => queryClient.invalidateQueries({ queryKey: ["sales"] })}
            tintColor={t.colors.primary}
          />
        }
      >
        {/* KPI grid inside Surface level 1 */}
        <Surface level={1} padded>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
            {KPIS.map((k) => (
              <MetricCard
                key={k.label}
                label={k.label}
                icon={k.icon}
                tone={k.tone}
                loading={stats.isLoading}
                value={k.value}
                hint={k.sub}
                hintTone={k.hintTone}
                onPress={() => router.push(k.to)}
              />
            ))}
          </View>
        </Surface>

        {stats.isError ? (
          <Card
            padded
            style={{
              backgroundColor: t.colors.destructiveMuted,
              borderColor: t.colors.destructive,
            }}
          >
            <Text style={[t.typography.small, { color: t.colors.destructiveFg, letterSpacing: 0 }]}>
              Could not load sales metrics: {(stats.error as Error)?.message ?? "Try refreshing."}
            </Text>
          </Card>
        ) : null}

        {/* Quick links */}
        <View style={{ gap: 8, minWidth: 0 }}>
          <SectionHeader title="Workspace tools" />
          <Card>
            {QUICK_LINKS.map((q, i) => (
              <NavRow
                key={q.label}
                first={i === 0}
                title={q.label}
                icon={q.icon}
                badge={q.badge}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(q.to);
                }}
              />
            ))}
          </Card>
        </View>

        {/* Upcoming meetings */}
        <View style={{ gap: 8, minWidth: 0 }}>
          <SectionHeader
            title="Upcoming meetings"
            right={
              <Pressable onPress={() => router.push("/sales/appointments")} hitSlop={8}>
                <Text style={[t.typography.label, { color: t.colors.primary, letterSpacing: 0 }]}>
                  See all
                </Text>
              </Pressable>
            }
          />
          {upcoming.isError ? (
            <Card>
              <EmptyState
                compact
                icon="alert-circle-outline"
                text="Could not load meetings"
                actionLabel="Retry"
                onAction={() => {
                  void upcoming.refetch();
                }}
              />
            </Card>
          ) : upcoming.isLoading || (upcoming.data ?? []).length === 0 ? (
            <Card>
              <EmptyState
                compact
                icon="calendar-outline"
                loading={upcoming.isLoading}
                text={
                  upcoming.isLoading ? "Loading meetings…" : "Nothing scheduled in the next 7 days"
                }
              />
            </Card>
          ) : (
            (upcoming.data ?? []).slice(0, 5).map((a) => (
              <ItemCard
                key={a.id}
                title={a.customer_name}
                right={<Badge label={a.status} tone={statusTone(a.status)} dot size="xs" />}
                onPress={() => router.push("/sales/appointments")}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                  <IconBadge icon="calendar-outline" tone="purple" size={32} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ItemLine
                      muted
                      left={new Date(a.start_at).toLocaleString([], {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    />
                  </View>
                </View>
              </ItemCard>
            ))
          )}
        </View>

        {/* Recent notifications */}
        <View style={{ gap: 8, minWidth: 0 }}>
          <SectionHeader
            title="Notifications"
            right={
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
                {unreadNotifs > 0 ? (
                  <Badge label={`${unreadNotifs} new`} tone="primary" size="xs" rawLabel />
                ) : null}
                <Pressable onPress={() => router.push("/sales/notifications")} hitSlop={8}>
                  <Text style={[t.typography.label, { color: t.colors.primary, letterSpacing: 0 }]}>
                    See all
                  </Text>
                </Pressable>
              </View>
            }
          />
          {notifs.isError ? (
            <Card>
              <EmptyState
                compact
                icon="alert-circle-outline"
                text="Could not load notifications"
                actionLabel="Retry"
                onAction={() => {
                  void notifs.refetch();
                }}
              />
            </Card>
          ) : (notifs.data ?? []).length === 0 ? (
            <Card>
              <EmptyState
                compact
                icon="notifications-off-outline"
                loading={notifs.isLoading}
                text={notifs.isLoading ? "Loading notifications…" : "No notifications yet"}
              />
            </Card>
          ) : (
            (notifs.data ?? []).slice(0, 5).map((n) => (
              <ItemCard
                key={n.id}
                title={n.title}
                highlight={n.status === "unread" ? "primary" : undefined}
                right={
                  n.category ? (
                    <Badge
                      label={n.category}
                      tone={n.status === "unread" ? "primary" : "neutral"}
                      dot={n.status === "unread"}
                      size="xs"
                    />
                  ) : undefined
                }
                onPress={async () => {
                  if (n.status === "unread") {
                    await markNotificationRead(n.id);
                    queryClient.invalidateQueries({ queryKey: ["sales", "notifications"] });
                  }
                }}
              >
                {n.body ? <ItemLine muted left={n.body} /> : null}
                <Text
                  numberOfLines={1}
                  style={[
                    t.typography.caption,
                    t.tabularNums,
                    { color: t.colors.mutedFg, letterSpacing: 0 },
                  ]}
                >
                  {new Date(n.created_at).toLocaleString()}
                </Text>
              </ItemCard>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

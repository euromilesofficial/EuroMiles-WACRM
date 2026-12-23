import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { ListRow, MetricCard, SectionCard } from "@/components/DashboardKit";
import {
  Badge,
  Card,
  EmptyState,
  FilterDropdown,
  IconBadge,
  SectionHeader,
  Surface,
  statusTone,
  type FilterOption,
} from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { fetchUpcomingAppointments } from "@/api/dashboard";

type ApptFilter = "all" | "today" | "confirmed";

type AppointmentItem = {
  id: string;
  start_at: string;
  end_at?: string | null;
  title?: string | null;
  customer_name?: string | null;
  status?: string | null;
};

const FILTER_OPTIONS: FilterOption<ApptFilter>[] = [
  { key: "all", label: "All upcoming (7d)", icon: "calendar-outline" },
  { key: "today", label: "Today", icon: "today-outline" },
  { key: "confirmed", label: "Confirmed", icon: "checkmark-circle-outline" },
];

const SECTION_TITLE: Record<ApptFilter, string> = {
  all: "Next 7 days",
  today: "Today's schedule",
  confirmed: "Confirmed meetings",
};

function isSameLocalDay(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export default function AppointmentsDashboard() {
  const t = useTheme();
  const wid = useAppStore((s) => s.activeWorkspace);
  const [filter, setFilter] = useState<ApptFilter>("all");

  const q = useQuery({
    queryKey: ["dashboard", "appointments", wid],
    queryFn: () => fetchUpcomingAppointments(wid!),
    enabled: Boolean(wid),
  });

  const items = useMemo(() => (q.data ?? []) as AppointmentItem[], [q.data]);
  const todayCount = useMemo(() => {
    const now = new Date();
    return items.filter((a) => isSameLocalDay(a.start_at, now)).length;
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === "today") {
      const now = new Date();
      return items.filter((a) => isSameLocalDay(a.start_at, now));
    }
    if (filter === "confirmed") {
      return items.filter((a) => (a.status ?? "").toLowerCase() === "confirmed");
    }
    return items;
  }, [items, filter]);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Appointments",
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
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
          title="Filter appointments"
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          isDefault={filter === "all"}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={38}
          rightBadge={filtered.length > 0 ? filtered.length : undefined}
          fullWidth
        />
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: t.colors.background }}
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={q.isFetching && !q.isPending}
            onRefresh={() => void q.refetch()}
            tintColor={t.colors.primary}
          />
        }
      >
        <SectionHeader title="Upcoming schedule" subtitle="Next 7 days" />

        <Surface level={1} padded>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.sm, minWidth: 0 }}>
            <MetricCard
              label="Upcoming (7d)"
              icon="calendar-outline"
              tone="purple"
              loading={q.isPending}
              value={items.length}
              hint={items.length === 1 ? "1 meeting" : `${items.length} meetings`}
            />
            <MetricCard
              label="Today"
              icon="today-outline"
              tone={todayCount > 0 ? "brand" : "neutral"}
              hintTone={todayCount > 0 ? "up" : "muted"}
              hint={todayCount > 0 ? "Scheduled today" : "Clear today"}
              loading={q.isPending}
              value={todayCount}
            />
          </View>
        </Surface>

        {q.isError ? (
          <Card>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load appointments"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          </Card>
        ) : (
          <SectionCard
            title={SECTION_TITLE[filter]}
            subtitle={`${filtered.length} ${filtered.length === 1 ? "appointment" : "appointments"}`}
          >
            {q.isPending || filtered.length === 0 ? (
              <EmptyState
                compact
                icon="calendar-outline"
                loading={q.isPending}
                text={
                  q.isPending
                    ? "Loading appointments…"
                    : filter === "today"
                      ? "No appointments today"
                      : filter === "confirmed"
                        ? "No confirmed appointments"
                        : "No upcoming appointments"
                }
                subtitle={
                  q.isPending
                    ? undefined
                    : filter === "all"
                      ? "Scheduled meetings for the next 7 days will appear here."
                      : "Switch back to All upcoming (7d) to view the full week."
                }
                actionLabel={!q.isPending && filter !== "all" ? "Show all upcoming" : undefined}
                onAction={!q.isPending && filter !== "all" ? () => setFilter("all") : undefined}
              />
            ) : (
              filtered.map((appt, idx) => {
                const start = new Date(appt.start_at);
                const validStart = !Number.isNaN(start.getTime());
                return (
                  <ListRow
                    key={appt.id}
                    last={idx === filtered.length - 1}
                    left={<IconBadge icon="calendar-outline" tone="purple" size={32} />}
                    title={appt.title ?? appt.customer_name ?? "Appointment"}
                    subtitle={
                      validStart
                        ? `${start.toLocaleDateString()} · ${start.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`
                        : "Time TBD"
                    }
                    right={
                      appt.status ? (
                        <Badge
                          label={appt.status}
                          tone={statusTone(appt.status)}
                          dot
                          size="xs"
                        />
                      ) : undefined
                    }
                  />
                );
              })
            )}
          </SectionCard>
        )}
      </ScrollView>
    </Screen>
  );
}

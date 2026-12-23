import { useState } from "react";
import { View, FlatList, RefreshControl, Alert, Linking } from "react-native";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  EmptyState,
  FilterDropdown,
  IconBadge,
  InlineButton,
  ItemCard,
  ItemLine,
  statusTone,
  type FilterOption,
} from "@/components/ui";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { queryClient } from "@/api/queryClient";
import { listAppointments, cancelAppointment, type Appointment } from "@/api/sales";

type Range = "upcoming" | "today" | "week" | "past";

const RANGE_OPTIONS: FilterOption<Range>[] = [
  { key: "upcoming", label: "Upcoming (60d)", icon: "calendar-outline" },
  { key: "today", label: "Today", icon: "today-outline" },
  { key: "week", label: "This week", icon: "calendar-clear-outline" },
  { key: "past", label: "Past 30 days", icon: "time-outline" },
];

function rangeToDates(range: Range) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === "today")
    return { from: start.toISOString(), to: new Date(+start + 864e5).toISOString() };
  if (range === "week")
    return { from: start.toISOString(), to: new Date(+start + 7 * 864e5).toISOString() };
  if (range === "past")
    return { from: new Date(+start - 30 * 864e5).toISOString(), to: now.toISOString() };
  return { from: now.toISOString(), to: new Date(+now + 60 * 864e5).toISOString() };
}

export default function AppointmentsScreen() {
  const t = useTheme();
  const [range, setRange] = useState<Range>("upcoming");
  useRealtimeTable("booking_appointments", ["sales", "appts-list", range]);
  const q = useQuery({
    queryKey: ["sales", "appts-list", range],
    queryFn: () => listAppointments(rangeToDates(range)),
  });

  const openMeeting = (a: Appointment) => {
    if (!a.join_url) return;
    Haptics.selectionAsync();
    Linking.openURL(a.join_url).catch(() => Alert.alert("Cannot open meeting link"));
  };

  const cancel = (a: Appointment) => {
    Alert.alert("Cancel appointment", `Cancel meeting with ${a.customer_name}?`, [
      { text: "Back", style: "cancel" },
      {
        text: "Cancel meeting",
        style: "destructive",
        onPress: async () => {
          await cancelAppointment(a.id);
          queryClient.invalidateQueries({ queryKey: ["sales"] });
        },
      },
    ]);
  };

  const count = q.data?.length ?? 0;

  return (
    <Screen style={{ padding: 0 }}>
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
          title="Appointment range"
          value={range}
          options={RANGE_OPTIONS}
          onChange={setRange}
          isDefault={range === "upcoming"}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={40}
          rightBadge={count > 0 ? count : undefined}
          fullWidth
        />
      </View>

      <FlatList<Appointment>
        data={q.data ?? []}
        keyExtractor={(a) => a.id}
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
            onRefresh={() =>
              queryClient.invalidateQueries({ queryKey: ["sales", "appts-list"] })
            }
          />
        }
        ListEmptyComponent={
          q.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text="Could not load appointments"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon="calendar-outline"
              loading={q.isLoading}
              text={q.isLoading ? "Loading appointments…" : "No appointments scheduled"}
              subtitle={
                !q.isLoading && range !== "upcoming"
                  ? "Try switching back to Upcoming (60d)."
                  : undefined
              }
              actionLabel={!q.isLoading && range !== "upcoming" ? "Show upcoming" : undefined}
              onAction={
                !q.isLoading && range !== "upcoming" ? () => setRange("upcoming") : undefined
              }
            />
          )
        }
        renderItem={({ item }) => {
          const start = new Date(item.start_at);
          const end = new Date(item.end_at);
          const canCancel = item.status !== "cancelled" && item.status !== "completed";
          return (
            <ItemCard
              title={item.customer_name}
              right={<Badge label={item.status} tone={statusTone(item.status)} dot size="xs" />}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                <IconBadge icon="calendar-outline" tone="purple" size={32} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <ItemLine
                    left={`${start.toLocaleString([], {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })} – ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
                  />
                  {item.customer_email ? <ItemLine muted left={item.customer_email} /> : null}
                </View>
              </View>
              {item.join_url || canCancel ? (
                <View style={{ flexDirection: "row", marginTop: 8, gap: 8 }}>
                  {item.join_url ? (
                    <InlineButton
                      title="Join"
                      icon="videocam-outline"
                      variant="primary"
                      onPress={() => openMeeting(item)}
                    />
                  ) : null}
                  {canCancel ? (
                    <InlineButton
                      title="Cancel"
                      icon="close-outline"
                      variant="destructive"
                      onPress={() => cancel(item)}
                    />
                  ) : null}
                </View>
              ) : null}
            </ItemCard>
          );
        }}
      />
    </Screen>
  );
}

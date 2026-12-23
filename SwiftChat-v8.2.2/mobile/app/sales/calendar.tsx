import { useMemo, useState } from "react";
import { View, Pressable, ScrollView, RefreshControl } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  EmptyState,
  IconBadge,
  IconButton,
  InlineButton,
  ItemCard,
  ItemLine,
  SectionHeader,
  Surface,
  statusTone,
} from "@/components/ui";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { listAppointments, type Appointment } from "@/api/sales";

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function daysInMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function localDateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CalendarScreen() {
  const t = useTheme();
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState<Date>(() => new Date());

  const monthStart = startOfMonth(cursor);
  const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
  const monthKey = localDateKey(monthStart).slice(0, 7);

  useRealtimeTable("booking_appointments", ["sales", "appts-cal", monthKey]);
  const q = useQuery({
    queryKey: ["sales", "appts-cal", monthKey],
    queryFn: () => listAppointments({ from: monthStart.toISOString(), to: monthEnd.toISOString() }),
  });

  const byDay = useMemo(() => {
    const m: Record<string, Appointment[]> = {};
    for (const a of q.data ?? []) {
      const dt = new Date(a.start_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = localDateKey(dt);
      (m[key] ||= []).push(a);
    }
    return m;
  }, [q.data]);

  const totalDays = daysInMonth(cursor);
  const firstWeekday = monthStart.getDay();
  const cells: (Date | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from(
      { length: totalDays },
      (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1),
    ),
  ];

  const now = new Date();
  const selKey = localDateKey(selected);
  const todayKey = localDateKey(now);
  const isViewingToday = selKey === todayKey && monthKey === todayKey.slice(0, 7);
  const selApts = byDay[selKey] ?? [];

  const jumpToToday = () => {
    const today = new Date();
    Haptics.selectionAsync().catch(() => {});
    setCursor(today);
    setSelected(today);
  };

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={q.isFetching && !q.isPending}
            onRefresh={() => void q.refetch()}
            tintColor={t.colors.primary}
          />
        }
      >
        <Surface level={1} padded>
          <Card padded style={{ gap: t.spacing.sm }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <IconButton
                icon="chevron-back"
                size="sm"
                label="Previous month"
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
                }}
              />
              <Text
                style={[
                  t.typography.h3,
                  { color: t.colors.foreground, textAlign: "center", flex: 1, minWidth: 0 },
                ]}
                numberOfLines={1}
              >
                {cursor.toLocaleString([], { month: "long", year: "numeric" })}
              </Text>
              <IconButton
                icon="chevron-forward"
                size="sm"
                label="Next month"
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
                }}
              />
            </View>

            <View
              style={{
                flexDirection: "row",
                paddingTop: t.spacing.xs,
                paddingBottom: 2,
                borderBottomWidth: 1,
                borderBottomColor: t.colors.hairline,
              }}
            >
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <Text
                  key={i}
                  style={[
                    t.typography.caption,
                    { flex: 1, minWidth: 0, textAlign: "center", color: t.colors.mutedFg },
                  ]}
                >
                  {d}
                </Text>
              ))}
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {cells.map((d, idx) => {
                if (!d) return <View key={idx} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
                const key = localDateKey(d);
                const count = (byDay[key] ?? []).length;
                const isSel = key === selKey;
                const isToday = key === todayKey;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={d.toLocaleDateString()}
                    accessibilityState={{ selected: isSel }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSelected(d);
                    }}
                    style={({ pressed }) => ({
                      width: `${100 / 7}%`,
                      aspectRatio: 1,
                      padding: 3,
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    <View
                      style={{
                        flex: 1,
                        borderRadius: t.radius.sm,
                        backgroundColor: isSel
                          ? t.colors.primary
                          : isToday
                            ? t.colors.primaryMuted
                            : "transparent",
                        borderColor: isToday && !isSel ? t.colors.brandBorder : "transparent",
                        borderWidth: 1,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={[
                          t.tabularNums,
                          {
                            fontSize: 13,
                            letterSpacing: 0,
                            color: isSel
                              ? t.colors.primaryFg
                              : isToday
                                ? t.colors.primary
                                : t.colors.foreground,
                            fontWeight: isSel || isToday ? "700" : "500",
                          },
                        ]}
                      >
                        {d.getDate()}
                      </Text>
                      {count > 0 ? (
                        <View
                          style={{
                            position: "absolute",
                            bottom: 4,
                            width: 4,
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: isSel ? t.colors.primaryFg : t.colors.primary,
                          }}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        </Surface>

        <View style={{ gap: t.spacing.sm }}>
          <SectionHeader
            title={selected.toLocaleDateString([], {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
            subtitle={
              selApts.length
                ? `${selApts.length} meeting${selApts.length === 1 ? "" : "s"}`
                : undefined
            }
            right={
              !isViewingToday ? (
                <InlineButton title="Today" icon="today-outline" onPress={jumpToToday} />
              ) : undefined
            }
          />

          {q.isError ? (
            <Card>
              <EmptyState
                compact
                icon="alert-circle-outline"
                text="Could not load schedule"
                subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
                actionLabel="Retry"
                onAction={() => {
                  void q.refetch();
                }}
              />
            </Card>
          ) : q.isLoading || selApts.length === 0 ? (
            <Card>
              <EmptyState
                compact
                icon="calendar-outline"
                loading={q.isLoading}
                text={q.isLoading ? "Loading schedule…" : "Nothing scheduled"}
              />
            </Card>
          ) : (
            selApts.map((a) => (
              <ItemCard
                key={a.id}
                title={a.customer_name}
                right={<Badge label={a.status} tone={statusTone(a.status)} dot size="xs" />}
                onPress={() => router.push("/sales/appointments")}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                  <IconBadge icon="calendar-outline" tone="purple" size={32} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ItemLine
                      muted
                      left={
                        <Text
                          style={[t.typography.small, t.tabularNums, { color: t.colors.mutedFg }]}
                          numberOfLines={1}
                        >
                          {`${new Date(a.start_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – ${new Date(a.end_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
                        </Text>
                      }
                      right={a.join_url ? "Join link" : undefined}
                      rightColor={t.colors.primary}
                    />
                  </View>
                </View>
              </ItemCard>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

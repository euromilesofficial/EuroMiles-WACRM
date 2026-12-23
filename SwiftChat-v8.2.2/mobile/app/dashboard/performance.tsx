import { RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { MetricCard, ProgressRow, SectionCard } from "@/components/DashboardKit";
import { Card, EmptyState, SectionHeader, Surface } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useAppStore } from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { fetchPerformance } from "@/api/dashboard";

export default function Performance() {
  const t = useTheme();
  const { user } = useAuth();
  const wid = useAppStore((s) => s.activeWorkspace);
  const { role } = useRole();

  const q = useQuery({
    queryKey: ["dashboard", "perf", wid, user?.id],
    queryFn: () => fetchPerformance(wid!, user!.id),
    enabled: Boolean(wid && user && CAN.viewPerformance(role)),
  });

  if (!CAN.viewPerformance(role)) {
    return (
      <Screen>
        <Stack.Screen
          options={{
            title: "Performance",
            headerStyle: { backgroundColor: t.surfaces.header.background },
            headerShadowVisible: false,
          }}
        />
        <EmptyState
          icon="lock-closed-outline"
          text="Access restricted"
          subtitle="You don't have access to performance metrics."
        />
      </Screen>
    );
  }

  const d = q.data;
  const csatScore = d?.csatAvg ?? 0;

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Performance",
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
        }}
      />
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
        <SectionHeader title="Personal metrics" subtitle="Last 30 days" />

        {q.isError ? (
          <Card>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load performance metrics"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          </Card>
        ) : (
          <>
            <Surface level={1} padded>
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.sm, minWidth: 0 }}
              >
                <MetricCard
                  label="Messages sent"
                  icon="send-outline"
                  tone="blue"
                  loading={q.isPending}
                  value={d?.messagesSent ?? "—"}
                />
                <MetricCard
                  label="Tasks completed"
                  icon="checkmark-circle-outline"
                  tone="emerald"
                  loading={q.isPending}
                  value={d?.tasksDone ?? "—"}
                />
                <MetricCard
                  label="Deals closed"
                  icon="briefcase-outline"
                  tone="purple"
                  loading={q.isPending}
                  value={d?.dealsClosed ?? "—"}
                />
                <MetricCard
                  label="CSAT avg"
                  icon="star-outline"
                  tone="brand"
                  loading={q.isPending}
                  value={d?.csatAvg != null ? d.csatAvg.toFixed(2) : "—"}
                  hint={d?.csatCount ? `${d.csatCount} responses` : "No ratings yet"}
                  hintTone={d?.csatCount ? "up" : "muted"}
                />
              </View>
            </Surface>

            <SectionCard
              title="Customer satisfaction"
              subtitle={
                d?.csatCount
                  ? `Based on ${d.csatCount} ${d.csatCount === 1 ? "response" : "responses"}`
                  : "No ratings collected in the last 30 days"
              }
            >
              <ProgressRow
                label="CSAT score"
                value={q.isPending || d?.csatAvg == null ? 0 : csatScore}
                max={5}
                valueLabel={
                  q.isPending ? "—" : d?.csatAvg != null ? `${d.csatAvg.toFixed(2)} / 5` : "—"
                }
                tone={csatScore >= 4 ? "emerald" : csatScore >= 3 ? "brand" : "amber"}
              />
            </SectionCard>
          </>
        )}

        <SectionCard title="Insights">
          <Text
            style={[
              t.typography.small,
              { color: t.colors.mutedFg, lineHeight: 20, letterSpacing: 0 },
            ]}
          >
            Your own activity over the last 30 days. Team and workspace totals are in the analytics
            tabs.
          </Text>
        </SectionCard>
      </ScrollView>
    </Screen>
  );
}

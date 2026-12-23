import { RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { MetricCard, ProgressRow, SectionCard } from "@/components/DashboardKit";
import { Card, EmptyState, SectionHeader, Surface } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useAppStore } from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { fetchSalesAnalytics } from "@/api/dashboard";
import { formatCurrency } from "@/api/sales";

export default function SalesAnalytics() {
  const t = useTheme();
  const wid = useAppStore((s) => s.activeWorkspace);
  const { role } = useRole();
  const enabled = Boolean(wid && CAN.viewSalesAnalytics(role));
  const q = useQuery({
    queryKey: ["dashboard", "sales-analytics", wid],
    queryFn: () => fetchSalesAnalytics(wid!),
    enabled,
  });

  if (!CAN.viewSalesAnalytics(role)) {
    return (
      <Screen>
        <Stack.Screen
          options={{
            title: "Sales",
            headerStyle: { backgroundColor: t.surfaces.header.background },
            headerShadowVisible: false,
          }}
        />
        <EmptyState
          icon="lock-closed-outline"
          text="Access restricted"
          subtitle="You don't have access to sales analytics."
        />
      </Screen>
    );
  }

  const d = q.data;
  const winRate = Math.round(d?.winRate ?? 0);
  const closedTotal = (d?.wonCount ?? 0) + (d?.lostCount ?? 0);

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Sales",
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
        <SectionHeader title="Revenue & pipeline" subtitle="Month-to-date" />

        {q.isError ? (
          <Card>
            <EmptyState
              compact
              icon="alert-circle-outline"
              text="Could not load sales analytics"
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
                  label="Pipeline"
                  icon="layers-outline"
                  tone="blue"
                  loading={q.isPending}
                  value={formatCurrency(d?.pipelineValue ?? 0, "USD")}
                  hint={`${d?.pipelineCount ?? 0} open`}
                />
                <MetricCard
                  label="Won"
                  icon="trophy-outline"
                  tone="emerald"
                  loading={q.isPending}
                  value={formatCurrency(d?.wonAmount ?? 0, "USD")}
                  hint={`${d?.wonCount ?? 0} deals`}
                  hintTone={(d?.wonCount ?? 0) > 0 ? "up" : "muted"}
                />
                <MetricCard
                  label="Lost"
                  icon="close-circle-outline"
                  tone="rose"
                  loading={q.isPending}
                  value={formatCurrency(d?.lostAmount ?? 0, "USD")}
                  hint={`${d?.lostCount ?? 0} deals`}
                  hintTone={(d?.lostCount ?? 0) > 0 ? "down" : "muted"}
                />
                <MetricCard
                  label="Win rate"
                  icon="stats-chart-outline"
                  tone="brand"
                  loading={q.isPending}
                  value={`${(d?.winRate ?? 0).toFixed(0)}%`}
                />
              </View>
            </Surface>

            <SectionCard
              title="Conversion rate"
              subtitle={
                closedTotal > 0
                  ? `${d?.wonCount ?? 0} won of ${closedTotal} closed deals`
                  : "No closed deals yet"
              }
            >
              <ProgressRow
                label="Win rate"
                value={q.isPending ? 0 : winRate}
                max={100}
                valueLabel={q.isPending ? "—" : `${winRate}%`}
                tone={winRate >= 50 ? "emerald" : winRate >= 25 ? "brand" : "amber"}
              />
            </SectionCard>
          </>
        )}

        <SectionCard title="Notes">
          <Text
            style={[
              t.typography.small,
              { color: t.colors.mutedFg, lineHeight: 20, letterSpacing: 0 },
            ]}
          >
            Numbers respect RLS. Owners/admins see workspace-wide totals; agents see deals they own.
          </Text>
        </SectionCard>
      </ScrollView>
    </Screen>
  );
}

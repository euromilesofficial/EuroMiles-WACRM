import { useAppStore } from "@/stores/appStore";
import { useMemo, useState } from "react";
import { View, Pressable, ScrollView, FlatList, RefreshControl } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  EmptyState,
  FilterDropdown,
  NavRow,
  SheetModal,
  Surface,
  type FilterOption,
} from "@/components/ui";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { queryClient } from "@/api/queryClient";
import {
  listPipelines,
  listStages,
  listDealsByPipeline,
  moveDealToStage,
  formatCurrency,
  type Deal,
  type Stage,
} from "@/api/sales";

export default function KanbanScreen() {
  const t = useTheme();
  const [pipelineId, setPipelineId] = useState<string | null>(null);
  const [moveMode, setMoveMode] = useState<{ deal: Deal } | null>(null);

  const wid = useAppStore((s) => s.activeWorkspace);
  const pipelines = useQuery({ queryKey: ["sales", "pipelines", wid], queryFn: listPipelines });
  const defaultPipelineId =
    pipelines.data?.find((p) => p.is_default)?.id ?? pipelines.data?.[0]?.id ?? null;
  const activePipeline = pipelineId ?? defaultPipelineId;

  const stages = useQuery({
    queryKey: ["sales", "stages", activePipeline],
    queryFn: () => (activePipeline ? listStages(activePipeline) : Promise.resolve([] as Stage[])),
    enabled: !!activePipeline,
  });
  const deals = useQuery({
    queryKey: ["sales", "deals", activePipeline],
    queryFn: () =>
      activePipeline ? listDealsByPipeline(activePipeline) : Promise.resolve([] as Deal[]),
    enabled: !!activePipeline,
  });

  useRealtimeTable(
    "deals",
    ["sales", "deals", activePipeline],
    activePipeline ? `pipeline_id=eq.${activePipeline}` : undefined,
  );
  useRealtimeTable("deal_stages", ["sales", "stages", activePipeline]);

  const byStage = useMemo(() => {
    const map: Record<string, Deal[]> = {};
    for (const d of deals.data ?? []) {
      if (!d.stage_id) continue;
      (map[d.stage_id] ||= []).push(d);
    }
    return map;
  }, [deals.data]);

  const move = async (deal: Deal, stageId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMoveMode(null);
    // Optimistic
    queryClient.setQueryData<Deal[]>(["sales", "deals", activePipeline], (prev) =>
      (prev ?? []).map((d) => (d.id === deal.id ? { ...d, stage_id: stageId } : d)),
    );
    try {
      await moveDealToStage(deal.id, stageId);
    } finally {
      queryClient.invalidateQueries({ queryKey: ["sales", "deals", activePipeline] });
    }
  };

  const pipelineOptions = useMemo<FilterOption<string>[]>(
    () =>
      (pipelines.data ?? []).map((p) => ({
        key: p.id,
        label: p.name,
        subtitle: p.is_default ? "Default pipeline" : undefined,
        icon: "git-branch-outline",
      })),
    [pipelines.data],
  );

  const dealCount = deals.data?.length ?? 0;

  return (
    <Screen style={{ padding: 0 }}>
      {/* Pipeline selector */}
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
          title="Select pipeline"
          value={activePipeline ?? ""}
          options={pipelineOptions}
          onChange={setPipelineId}
          icon="git-branch-outline"
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={40}
          rightBadge={dealCount > 0 ? dealCount : undefined}
          placeholder="Select pipeline"
          isDefault={!pipelineId || activePipeline === defaultPipelineId}
          fullWidth
        />
      </View>

      {pipelines.isLoading || stages.isLoading || deals.isLoading ? (
        <EmptyState loading text="Loading pipeline…" />
      ) : pipelines.isError || stages.isError || deals.isError ? (
        <EmptyState
          icon="alert-circle-outline"
          text="Could not load pipeline"
          subtitle="Pull down or tap retry to sync."
          actionLabel="Retry"
          onAction={() => {
            void queryClient.invalidateQueries({ queryKey: ["sales"] });
          }}
        />
      ) : (pipelines.data ?? []).length === 0 ? (
        <EmptyState
          icon="git-branch-outline"
          text="No pipelines yet"
          subtitle="Create a pipeline on the web app to start tracking deals here."
        />
      ) : (stages.data ?? []).length === 0 ? (
        <EmptyState
          icon="git-branch-outline"
          text="No stages in this pipeline"
          subtitle="Add stages on the web app to start tracking deals here."
        />
      ) : (
        <ScrollView
          horizontal
          pagingEnabled={false}
          contentContainerStyle={{
            paddingHorizontal: 12,
            paddingTop: t.spacing.md,
            paddingBottom: 24,
          }}
          refreshControl={
            <RefreshControl
              refreshing={deals.isFetching && !deals.isPending}
              tintColor={t.colors.primary}
              onRefresh={() => queryClient.invalidateQueries({ queryKey: ["sales"] })}
            />
          }
        >
          {(stages.data ?? []).map((s) => {
            const items = byStage[s.id] ?? [];
            const total = items.reduce((sum, d) => sum + Number(d.amount ?? 0), 0);
            const dotColor =
              s.color ??
              (s.is_won ? t.colors.success : s.is_lost ? t.colors.destructive : t.colors.primary);
            return (
              <Surface
                key={s.id}
                level={1}
                padded
                style={{
                  width: 300,
                  marginHorizontal: 6,
                  alignSelf: "flex-start",
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: dotColor,
                      flexShrink: 0,
                    }}
                  />
                  <Text
                    style={[t.typography.title, { color: t.colors.foreground, flex: 1, minWidth: 0 }]}
                    numberOfLines={1}
                  >
                    {s.name}
                  </Text>
                  <Badge label={String(items.length)} size="xs" rawLabel />
                </View>
                <Text
                  style={[
                    t.typography.small,
                    t.tabularNums,
                    { color: t.colors.mutedFg, marginBottom: 4 },
                  ]}
                  numberOfLines={1}
                >
                  {formatCurrency(total, items[0]?.currency ?? "USD")}
                </Text>

                <FlatList
                  data={items}
                  keyExtractor={(d) => d.id}
                  scrollEnabled={false}
                  ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                  ListEmptyComponent={
                    <Card padded>
                      <Text
                        style={[
                          t.typography.small,
                          { color: t.colors.mutedFg, textAlign: "center", paddingVertical: 12 },
                        ]}
                      >
                        No deals in stage
                      </Text>
                    </Card>
                  }
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => router.push(`/sales/deal/${item.id}`)}
                      onLongPress={() => {
                        Haptics.selectionAsync();
                        setMoveMode({ deal: item });
                      }}
                      style={({ pressed }) => [
                        t.card,
                        {
                          backgroundColor: pressed ? t.colors.muted : t.colors.card,
                          borderColor:
                            moveMode?.deal.id === item.id ? t.colors.primary : t.colors.border,
                          padding: 12,
                          gap: 6,
                        },
                      ]}
                    >
                      <Text
                        style={[t.typography.title, { color: t.colors.foreground }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text
                          style={[
                            t.typography.small,
                            t.tabularNums,
                            { color: t.colors.primary, fontWeight: "600", flex: 1, minWidth: 0 },
                          ]}
                          numberOfLines={1}
                        >
                          {formatCurrency(item.amount, item.currency)}
                        </Text>
                        {item.probability != null ? (
                          <Badge
                            label={`${Number(item.probability)}%`}
                            tone="neutral"
                            size="xs"
                            rawLabel
                          />
                        ) : null}
                      </View>
                      {item.expected_close_date ? (
                        <Text style={[t.typography.caption, t.tabularNums, { color: t.colors.mutedFg }]}>
                          Close {new Date(item.expected_close_date).toLocaleDateString()}
                        </Text>
                      ) : null}
                    </Pressable>
                  )}
                />
              </Surface>
            );
          })}
        </ScrollView>
      )}

      {/* Move sheet */}
      <SheetModal
        visible={Boolean(moveMode)}
        onClose={() => setMoveMode(null)}
        title={moveMode?.deal.name}
        subtitle="Move deal to stage"
      >
        {moveMode ? (
          <View style={{ gap: t.spacing.md }}>
            <ScrollView style={{ maxHeight: 320 }}>
              <Card>
                {(stages.data ?? []).map((s, idx) => {
                  const isCurrent = moveMode.deal.stage_id === s.id;
                  return (
                    <NavRow
                      key={s.id}
                      first={idx === 0}
                      title={s.name}
                      icon={isCurrent ? "checkmark-circle" : "git-branch-outline"}
                      right={isCurrent ? <Badge label="Current" tone="primary" dot size="xs" /> : undefined}
                      chevron={!isCurrent}
                      onPress={() => move(moveMode.deal, s.id)}
                    />
                  );
                })}
              </Card>
            </ScrollView>
            <Button
              title="Cancel"
              variant="outline"
              size="sm"
              pill
              fullWidth
              onPress={() => setMoveMode(null)}
            />
          </View>
        ) : null}
      </SheetModal>
    </Screen>
  );
}

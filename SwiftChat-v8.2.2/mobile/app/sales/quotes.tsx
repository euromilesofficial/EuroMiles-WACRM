import { useState } from "react";
import { View, FlatList, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import {
  Badge,
  EmptyState,
  FilterDropdown,
  IconBadge,
  ItemCard,
  ItemLine,
  statusTone,
  type FilterOption,
} from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { queryClient } from "@/api/queryClient";
import { listQuotes, formatCurrency, type Quote } from "@/api/sales";

const QUOTE_FILTER_OPTIONS: FilterOption<string>[] = [
  { key: "all", label: "All quotes", icon: "document-text-outline" },
  { key: "draft", label: "Draft", icon: "create-outline" },
  { key: "sent", label: "Sent", icon: "paper-plane-outline" },
  { key: "accepted", label: "Accepted", icon: "checkmark-circle-outline" },
  { key: "rejected", label: "Rejected", icon: "close-circle-outline" },
];

export default function QuotesScreen() {
  const t = useTheme();
  const [filter, setFilter] = useState<string | undefined>(undefined);
  useRealtimeTable("quotes", ["sales", "quotes-list", filter ?? "all"]);
  const q = useQuery({
    queryKey: ["sales", "quotes-list", filter ?? "all"],
    queryFn: () => listQuotes({ status: filter }),
  });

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
          title="Filter quotes"
          value={filter ?? "all"}
          options={QUOTE_FILTER_OPTIONS}
          onChange={(k) => setFilter(k === "all" ? undefined : k)}
          isDefault={!filter}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={40}
          rightBadge={count > 0 ? count : undefined}
          fullWidth
        />
      </View>

      <FlatList<Quote>
        data={q.data ?? []}
        keyExtractor={(item) => item.id}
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
            onRefresh={() => queryClient.invalidateQueries({ queryKey: ["sales", "quotes-list"] })}
          />
        }
        ListEmptyComponent={
          q.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text="Could not load quotes"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon="document-text-outline"
              loading={q.isLoading}
              text={q.isLoading ? "Loading quotes…" : "No quotes found"}
              subtitle={!q.isLoading && filter ? "Try switching back to All quotes." : undefined}
              actionLabel={!q.isLoading && filter ? "Show all quotes" : undefined}
              onAction={!q.isLoading && filter ? () => setFilter(undefined) : undefined}
            />
          )
        }
        renderItem={({ item }) => (
          <ItemCard
            title={`#${item.quote_number} · ${item.title}`}
            right={<Badge label={item.status} tone={statusTone(item.status)} dot size="xs" />}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
              <IconBadge icon="document-text-outline" tone="blue" size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ItemLine
                  left={formatCurrency(item.total, item.currency)}
                  right={
                    item.valid_until
                      ? `Valid until ${new Date(item.valid_until).toLocaleDateString()}`
                      : undefined
                  }
                />
              </View>
            </View>
          </ItemCard>
        )}
      />
    </Screen>
  );
}

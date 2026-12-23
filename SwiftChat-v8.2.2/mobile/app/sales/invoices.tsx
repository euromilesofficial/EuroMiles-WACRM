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
import { listInvoices, formatCurrency, type Invoice } from "@/api/sales";

const INVOICE_FILTER_OPTIONS: FilterOption<string>[] = [
  { key: "all", label: "All invoices", icon: "receipt-outline" },
  { key: "draft", label: "Draft", icon: "create-outline" },
  { key: "sent", label: "Sent", icon: "paper-plane-outline" },
  { key: "partial", label: "Partial", icon: "pie-chart-outline" },
  { key: "paid", label: "Paid", icon: "checkmark-circle-outline" },
  { key: "overdue", label: "Overdue", icon: "alert-circle-outline" },
  { key: "void", label: "Void", icon: "ban-outline" },
];

export default function InvoicesScreen() {
  const t = useTheme();
  const [filter, setFilter] = useState<string | undefined>(undefined);
  useRealtimeTable("invoices", ["sales", "invoices-list", filter ?? "all"]);
  const q = useQuery({
    queryKey: ["sales", "invoices-list", filter ?? "all"],
    queryFn: () => listInvoices({ status: filter }),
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
          title="Filter invoices"
          value={filter ?? "all"}
          options={INVOICE_FILTER_OPTIONS}
          onChange={(k) => setFilter(k === "all" ? undefined : k)}
          isDefault={!filter}
          iconColor={t.colors.primary}
          trailingIcon="chevron"
          height={40}
          rightBadge={count > 0 ? count : undefined}
          fullWidth
        />
      </View>

      <FlatList<Invoice>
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
            onRefresh={() =>
              queryClient.invalidateQueries({ queryKey: ["sales", "invoices-list"] })
            }
          />
        }
        ListEmptyComponent={
          q.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text="Could not load invoices"
              subtitle={q.error instanceof Error ? q.error.message : "Pull down or tap retry."}
              actionLabel="Retry"
              onAction={() => {
                void q.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon="receipt-outline"
              loading={q.isLoading}
              text={q.isLoading ? "Loading invoices…" : "No invoices found"}
              subtitle={!q.isLoading && filter ? "Try switching back to All invoices." : undefined}
              actionLabel={!q.isLoading && filter ? "Show all invoices" : undefined}
              onAction={!q.isLoading && filter ? () => setFilter(undefined) : undefined}
            />
          )
        }
        renderItem={({ item }) => {
          const overdue =
            !!item.due_date &&
            new Date(item.due_date) < new Date() &&
            item.status !== "paid" &&
            item.status !== "void";
          const status = overdue ? "overdue" : item.status;
          return (
            <ItemCard
              title={`#${item.invoice_number}`}
              right={<Badge label={status} tone={statusTone(status)} dot size="xs" />}
              highlight={overdue ? "destructive" : undefined}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                <IconBadge
                  icon="receipt-outline"
                  tone={overdue ? "rose" : item.amount_due > 0 ? "amber" : "emerald"}
                  size={32}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <ItemLine
                    left={formatCurrency(item.total, item.currency)}
                    right={
                      item.amount_due > 0
                        ? `${formatCurrency(item.amount_due, item.currency)} due`
                        : "Paid"
                    }
                    rightColor={item.amount_due > 0 ? t.colors.destructive : t.colors.success}
                  />
                  <ItemLine
                    muted
                    left={`Issued ${new Date(item.issue_date).toLocaleDateString()}${item.due_date ? ` · Due ${new Date(item.due_date).toLocaleDateString()}` : ""}`}
                  />
                </View>
              </View>
            </ItemCard>
          );
        }}
      />
    </Screen>
  );
}

import { useState } from "react";
import { View, FlatList, RefreshControl, Linking } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "@/components/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  EmptyState,
  IconBadge,
  ItemCard,
  ItemLine,
  Segmented,
  statusTone,
  type IconName,
} from "@/components/ui";
import { formatCurrency } from "@/api/sales";
import {
  listOrders,
  listProducts,
  listPaymentLinks,
  type OrderRow,
  type ProductRow,
  type PaymentLinkRow,
} from "@/api/commerce";

type Tab = "orders" | "products" | "links";

const TABS: { key: Tab; label: string }[] = [
  { key: "orders", label: "Orders" },
  { key: "products", label: "Products" },
  { key: "links", label: "Links" },
];

const SECTION_LABEL: Record<Tab, string> = {
  orders: "Orders",
  products: "Products",
  links: "Payment links",
};

const ICON: Record<Tab, IconName> = {
  orders: "bag-handle-outline",
  products: "cube-outline",
  links: "link-outline",
};

const EMPTY: Record<Tab, string> = {
  orders: "No orders yet",
  products: "No products yet",
  links: "No payment links yet",
};

export default function Commerce() {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>("orders");

  const orders = useQuery({
    queryKey: ["commerce", "orders"],
    queryFn: listOrders,
    enabled: tab === "orders",
  });
  const products = useQuery({
    queryKey: ["commerce", "products"],
    queryFn: listProducts,
    enabled: tab === "products",
  });
  const links = useQuery({
    queryKey: ["commerce", "links"],
    queryFn: listPaymentLinks,
    enabled: tab === "links",
  });

  const active = tab === "orders" ? orders : tab === "products" ? products : links;
  const items = (active.data as Array<OrderRow | ProductRow | PaymentLinkRow>) ?? [];

  return (
    <Screen style={{ padding: 0 }}>
      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <Segmented options={TABS} value={tab} onChange={setTab} />
      </View>

      <FlatList<OrderRow | ProductRow | PaymentLinkRow>
        style={{ flex: 1, backgroundColor: t.colors.background }}
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: t.spacing.lg,
          paddingTop: t.spacing.md,
          paddingBottom: 32,
          flexGrow: 1,
        }}
        ItemSeparatorComponent={() => <View style={{ height: t.spacing.sm }} />}
        ListHeaderComponent={
          items.length > 0 ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: t.spacing.sm,
                minWidth: 0,
              }}
            >
              <Text
                numberOfLines={1}
                style={[t.typography.caption, { color: t.colors.mutedFg, letterSpacing: 0 }]}
              >
                {SECTION_LABEL[tab]}
              </Text>
              <Text
                style={[
                  t.typography.caption,
                  t.tabularNums,
                  { color: t.colors.mutedFg, letterSpacing: 0 },
                ]}
              >
                {items.length} {items.length === 1 ? "item" : "items"}
              </Text>
            </View>
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={active.isFetching && !active.isPending}
            tintColor={t.colors.primary}
            onRefresh={() => {
              void active.refetch();
            }}
          />
        }
        ListEmptyComponent={
          active.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text={`Could not load ${SECTION_LABEL[tab].toLowerCase()}`}
              subtitle={
                active.error instanceof Error
                  ? active.error.message
                  : "Pull down or tap retry."
              }
              actionLabel="Retry"
              onAction={() => {
                void active.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon={ICON[tab]}
              loading={active.isLoading}
              text={
                active.isLoading
                  ? `Loading ${SECTION_LABEL[tab].toLowerCase()}…`
                  : EMPTY[tab]
              }
            />
          )
        }
        renderItem={({ item }) => {
          if (tab === "orders") {
            const o = item as OrderRow;
            return (
              <ItemCard
                title={`#${o.order_number ?? o.id.slice(0, 8)}`}
                right={<Badge label={o.status} tone={statusTone(o.status)} dot size="xs" />}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                  <IconBadge icon="bag-handle-outline" tone="emerald" size={32} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <ItemLine
                      left={formatCurrency(o.total, o.currency)}
                      right={new Date(o.placed_at ?? o.created_at).toLocaleDateString()}
                    />
                    <ItemLine
                      muted
                      left={`Payment: ${o.payment_status ?? "—"} · Fulfillment: ${o.fulfillment_status ?? "—"}${o.channel ? ` · ${o.channel}` : ""}`}
                    />
                  </View>
                </View>
              </ItemCard>
            );
          }

          if (tab === "products") {
            const p = item as ProductRow;
            const onSale = p.sale_price != null && p.sale_price < (p.price ?? 0);
            return (
              <ItemCard
                title={p.name}
                right={
                  p.status ? (
                    <Badge label={p.status} tone={statusTone(p.status)} dot size="xs" />
                  ) : undefined
                }
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                  <IconBadge icon="cube-outline" tone="blue" size={32} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <ItemLine
                      left={
                        <Text
                          style={[
                            t.typography.body,
                            t.tabularNums,
                            { color: t.colors.foreground, letterSpacing: 0 },
                          ]}
                        >
                          {formatCurrency(onSale ? p.sale_price : p.price, p.currency)}
                          {onSale ? (
                            <Text
                              style={[
                                t.tabularNums,
                                {
                                  color: t.colors.mutedFg,
                                  textDecorationLine: "line-through",
                                  letterSpacing: 0,
                                },
                              ]}
                            >
                              {`  ${formatCurrency(p.price, p.currency)}`}
                            </Text>
                          ) : null}
                        </Text>
                      }
                      right={p.track_inventory ? `Stock ${p.stock_quantity ?? 0}` : undefined}
                    />
                    {p.sku ? <ItemLine muted left={`SKU ${p.sku}`} /> : null}
                  </View>
                </View>
              </ItemCard>
            );
          }

          const l = item as PaymentLinkRow;
          const safeUrl = l.url && /^https?:\/\//i.test(l.url.trim()) ? l.url.trim() : null;
          return (
            <ItemCard
              title={l.customer_name || l.description || "Payment link"}
              right={<Badge label={l.status} tone={statusTone(l.status)} dot size="xs" />}
              onPress={safeUrl ? () => void Linking.openURL(safeUrl).catch(() => {}) : undefined}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
                <IconBadge icon="link-outline" tone="purple" size={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <ItemLine
                    left={formatCurrency(l.amount, l.currency)}
                    right={`Paid ${formatCurrency(l.paid_amount, l.currency)}`}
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

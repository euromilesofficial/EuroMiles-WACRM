import { useMemo, useState } from "react";
import { View, Pressable, FlatList, RefreshControl } from "react-native";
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
  Icon,
  IconBadge,
  ItemCard,
  ItemLine,
  SearchField,
  statusTone,
  type FilterOption,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { useAppStore } from "@/stores/appStore";
import { pending as pendingOutbox } from "@/offline/outbox";
import { formatCurrency } from "@/api/sales";
import {
  listContacts,
  listCompanies,
  listLeads,
  listDeals,
  listTasks,
  completeTask,
  type ContactRow,
  type CompanyRow,
  type LeadRow,
  type DealRow,
  type TaskRow,
} from "@/api/crm";

type Tab = "contacts" | "companies" | "leads" | "deals" | "tasks";
type ContactScope = "all" | "mine";

const TABS: FilterOption<Tab>[] = [
  { key: "contacts", label: "Contacts", icon: "people-outline" },
  { key: "companies", label: "Companies", icon: "business-outline" },
  { key: "leads", label: "Leads", icon: "locate-outline" },
  { key: "deals", label: "Deals", icon: "briefcase-outline" },
  { key: "tasks", label: "Tasks", icon: "checkbox-outline" },
];

const CONTACT_SCOPE_OPTIONS: FilterOption<ContactScope>[] = [
  { key: "all", label: "All contacts", icon: "people-outline" },
  { key: "mine", label: "Assigned to me", icon: "person-outline" },
];

export default function CRM() {
  const t = useTheme();
  const { user } = useAuth();
  const online = useAppStore((s) => s.networkOnline);
  const [tab, setTab] = useState<Tab>("contacts");
  const [q, setQ] = useState("");
  const [mineOnly, setMineOnly] = useState(false);

  useRealtimeTable("contacts", ["crm", "contacts"]);
  useRealtimeTable("deals", ["crm", "deals"]);
  useRealtimeTable("tasks", ["crm", "tasks"]);

  const contacts = useQuery({
    queryKey: ["crm", "contacts", q, mineOnly],
    queryFn: () => listContacts(q, mineOnly ? "me" : null, user?.id),
    enabled: tab === "contacts",
  });
  const companies = useQuery({
    queryKey: ["crm", "companies", q],
    queryFn: () => listCompanies(q),
    enabled: tab === "companies",
  });
  const leads = useQuery({
    queryKey: ["crm", "leads", q],
    queryFn: () => listLeads(q),
    enabled: tab === "leads",
  });
  const deals = useQuery({
    queryKey: ["crm", "deals", q],
    queryFn: () => listDeals(q),
    enabled: tab === "deals",
  });
  const tasks = useQuery({
    queryKey: ["crm", "tasks"],
    queryFn: () => listTasks(),
    enabled: tab === "tasks",
  });

  const active = { contacts, companies, leads, deals, tasks }[tab];
  const pendingCount = pendingOutbox().length;

  const listData = useMemo(() => {
    const rows = (active?.data ?? []) as Array<
      ContactRow | CompanyRow | LeadRow | DealRow | TaskRow
    >;
    if (tab !== "tasks") return rows;
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return (rows as TaskRow[]).filter(
      (task) =>
        task.title.toLowerCase().includes(needle) ||
        (task.description ?? "").toLowerCase().includes(needle),
    );
  }, [active?.data, q, tab]);

  return (
    <Screen style={{ padding: 0 }}>
      <View
        style={{
          backgroundColor: t.surfaces.header.background,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.hairline,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <FilterDropdown
            title="CRM section"
            value={tab}
            options={TABS}
            onChange={setTab}
            isDefault={tab === "contacts"}
            iconColor={t.colors.primary}
            trailingIcon="chevrons"
            height={40}
            rightBadge={listData.length > 0 ? listData.length : undefined}
            fullWidth
            style={tab === "contacts" ? { paddingHorizontal: 9 } : undefined}
          />
          {tab === "contacts" ? (
            <FilterDropdown
              title="Contact scope"
              value={mineOnly ? "mine" : "all"}
              options={CONTACT_SCOPE_OPTIONS}
              onChange={(next) => setMineOnly(next === "mine")}
              isDefault={!mineOnly}
              trailingIcon="chevron"
              height={40}
              fullWidth
              style={{ paddingHorizontal: 9 }}
            />
          ) : null}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchField value={q} onChangeText={setQ} placeholder={`Search ${tab}`} />
          </View>
          <Button
            title="New"
            icon="add"
            size="sm"
            variant="primary"
            onPress={() => {
              router.push(
                tab === "companies"
                  ? "/crm/new?kind=company"
                  : tab === "leads"
                    ? "/crm/new?kind=lead"
                    : "/crm/new",
              );
            }}
          />
        </View>

        {!online || pendingCount > 0 ? (
          <Card
            padded
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              backgroundColor: online ? t.colors.warningMuted : t.colors.destructiveMuted,
              borderColor: online ? t.colors.warning : t.colors.destructive,
            }}
          >
            <IconBadge
              icon={online ? "cloud-upload-outline" : "cloud-offline-outline"}
              tone={online ? "amber" : "rose"}
              size={32}
            />
            <Text
              style={[
                t.typography.small,
                {
                  color: online ? t.colors.warningFg : t.colors.destructiveFg,
                  fontWeight: "500",
                  letterSpacing: 0,
                  flex: 1,
                  minWidth: 0,
                },
              ]}
              numberOfLines={2}
            >
              {online
                ? `${pendingCount} change(s) queued — syncing automatically`
                : pendingCount > 0
                  ? `Offline — ${pendingCount} pending change(s) queued`
                  : "Offline — changes queue until reconnected"}
            </Text>
          </Card>
        ) : null}
      </View>

      <FlatList
        style={{ flex: 1 }}
        removeClippedSubviews
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        contentContainerStyle={{
          paddingHorizontal: t.spacing.lg,
          paddingTop: t.spacing.md,
          paddingBottom: 32,
          gap: t.spacing.sm,
          flexGrow: 1,
        }}
        data={listData}
        keyExtractor={(i) => i.id}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(active?.isFetching && !active?.isPending)}
            onRefresh={() => {
              void active?.refetch();
            }}
            tintColor={t.colors.primary}
          />
        }
        renderItem={({ item }) => {
          if (tab === "contacts") return <ContactCard item={item as ContactRow} />;
          if (tab === "companies") return <CompanyCard item={item as CompanyRow} />;
          if (tab === "leads") return <LeadCard item={item as LeadRow} />;
          if (tab === "deals") return <DealCard item={item as DealRow} />;
          return <TaskCard item={item as TaskRow} />;
        }}
        ListEmptyComponent={
          active?.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              text={`Could not load ${tab}`}
              subtitle={
                active.error instanceof Error
                  ? active.error.message
                  : "Pull down or tap retry to sync."
              }
              actionLabel="Retry"
              onAction={() => {
                void active.refetch();
              }}
            />
          ) : (
            <EmptyState
              icon={
                tab === "contacts"
                  ? "people-outline"
                  : tab === "companies"
                    ? "business-outline"
                    : tab === "leads"
                      ? "locate-outline"
                      : tab === "deals"
                        ? "briefcase-outline"
                        : "checkbox-outline"
              }
              loading={active?.isLoading}
              text={active?.isLoading ? `Loading ${tab}…` : `No ${tab} found`}
              subtitle={q ? "Try adjusting your search query." : undefined}
            />
          )
        }
      />
    </Screen>
  );
}

function ContactCard({ item }: { item: ContactRow }) {
  const t = useTheme();
  const name =
    item.display_name ??
    ([item.first_name, item.last_name].filter(Boolean).join(" ") || item.email || "(no name)");
  const sub = [item.company_name, item.email, item.phone].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/crm/contact/[id]", params: { id: item.id } })}
      style={({ pressed }) => ({
        backgroundColor: pressed ? t.colors.muted : t.colors.card,
        borderRadius: t.radius.lg,
        padding: t.spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      })}
    >
      <Avatar name={name} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
          {name}
        </Text>
        {sub ? (
          <Text
            style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]}
            numberOfLines={1}
          >
            {sub}
          </Text>
        ) : null}
      </View>
      {item.lifecycle_stage ? (
        <Badge label={item.lifecycle_stage} tone="neutral" dot size="xs" />
      ) : null}
    </Pressable>
  );
}

function CompanyCard({ item }: { item: CompanyRow }) {
  const t = useTheme();
  const details = [item.industry, item.city, item.country].filter(Boolean).join(" · ") || "—";
  return (
    <View
      style={{
        backgroundColor: t.colors.card,
        borderRadius: t.radius.lg,
        padding: t.spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <IconBadge icon="business-outline" tone="blue" size={36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.typography.title, { color: t.colors.foreground }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]} numberOfLines={1}>
          {details}
        </Text>
      </View>
    </View>
  );
}

function LeadCard({ item }: { item: LeadRow }) {
  return (
    <ItemCard
      title={item.name ?? item.email ?? "Lead"}
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {item.status ? (
            <Badge label={item.status} tone={statusTone(item.status)} dot size="xs" />
          ) : null}
          {item.score != null ? (
            <Badge label={String(item.score)} tone="primary" size="xs" rawLabel />
          ) : null}
        </View>
      }
    >
      <ItemLine muted left={item.source ?? item.email ?? "Lead"} />
    </ItemCard>
  );
}

function DealCard({ item }: { item: DealRow }) {
  const t = useTheme();
  const amount = item.amount != null ? formatCurrency(item.amount, item.currency ?? "USD") : "—";
  return (
    <ItemCard
      title={item.name}
      onPress={() => router.push(`/sales/deal/${item.id}`)}
      right={
        <Text style={[t.typography.title, t.tabularNums, { color: t.colors.primary, flexShrink: 0 }]}>
          {amount}
        </Text>
      }
    >
      <ItemLine
        muted
        left={
          item.expected_close_date
            ? `Close ${new Date(item.expected_close_date).toLocaleDateString()}`
            : "No close date"
        }
      />
    </ItemCard>
  );
}

function TaskCard({ item }: { item: TaskRow }) {
  const t = useTheme();
  const done = item.status === "completed";
  const priorityTone =
    item.priority === "high" || item.priority === "urgent" ? "warning" : "neutral";
  return (
    <View
      style={{
        backgroundColor: t.colors.card,
        borderRadius: t.radius.lg,
        padding: t.spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        hitSlop={8}
        onPress={() => {
          if (done) return;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          completeTask(item.id);
        }}
        style={({ pressed }) => ({
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: done ? t.colors.success : t.colors.borderStrong,
          backgroundColor: done ? t.colors.success : pressed ? t.colors.muted : "transparent",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        })}
      >
        {done ? <Icon name="checkmark" size="xs" color="#FFFFFF" /> : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            t.typography.title,
            {
              color: t.colors.foreground,
              textDecorationLine: done ? "line-through" : "none",
              opacity: done ? 0.6 : 1,
            },
          ]}
          numberOfLines={1}
        >
          {item.title}
        </Text>
        <Text style={[t.typography.small, { color: t.colors.mutedFg, marginTop: 2 }]} numberOfLines={1}>
          {item.due_date ? `Due ${new Date(item.due_date).toLocaleDateString()}` : "No due date"}
        </Text>
      </View>
      {item.priority ? <Badge label={item.priority} tone={priorityTone} dot size="xs" /> : null}
    </View>
  );
}

function Avatar({ name }: { name: string }) {
  const t = useTheme();
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: t.colors.primaryMuted,
        borderWidth: 1,
        borderColor: t.colors.brandBorder,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text style={[t.typography.label, { color: t.colors.primary }]}>{initials || "?"}</Text>
    </View>
  );
}

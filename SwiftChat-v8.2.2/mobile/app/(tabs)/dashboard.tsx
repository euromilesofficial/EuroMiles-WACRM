import { ScrollView, View, Pressable, RefreshControl } from "react-native";
import { Text } from "@/components/AppText";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import {
  ListRow,
  MetricCard,
  ProgressRow,
  SectionCard,
} from "@/components/DashboardKit";
import { SyncStatusBar } from "@/components/SyncStatusBar";
import { useTheme } from "@/theme/ThemeProvider";
import {
  Badge,
  Card,
  EmptyState,
  FilterDropdown,
  IconBadge,
  NavRow,
  SectionHeader,
  Surface,
  statusTone,
  type IconBadgeTone,
  type IconName,
} from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { listWorkspaces, type Workspace } from "@/auth/workspaces";
import { useAppStore } from "@/stores/appStore";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";
import { fetchDashboardOverview } from "@/api/dashboard";
import { conversationStatusLabel } from "@/api/inbox";
import { useRealtimeTable } from "@/realtime/useRealtimeTable";
import { formatCurrency, listDealsByPipeline, listPipelines, listStages } from "@/api/sales";

const STAGE_TONES: IconBadgeTone[] = ["brand", "blue", "purple", "amber", "emerald"];

/** Same quick actions, in the same order, as the web dashboard header. */
const QUICK_ACTIONS: { label: string; icon: IconName; href: Href }[] = [
  { label: "New Lead", icon: "locate-outline", href: "/crm/new?kind=lead" },
  { label: "New Contact", icon: "person-add-outline", href: "/crm/new?kind=contact" },
  { label: "New Company", icon: "business-outline", href: "/crm/new?kind=company" },
  { label: "New Deal", icon: "briefcase-outline", href: "/sales/kanban" },
  { label: "New Task", icon: "calendar-outline", href: "/dashboard/tasks" },
  { label: "Open Inbox", icon: "chatbubbles-outline", href: "/(tabs)/inbox" },
  { label: "AI Studio", icon: "sparkles-outline", href: "/(tabs)/ai" },
];

function SeeAll({ href }: { href: Href }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => router.push(href)} hitSlop={8}>
      <Text style={[t.typography.label, { color: t.colors.primary }]}>See all</Text>
    </Pressable>
  );
}

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

export default function Dashboard() {
  const t = useTheme();
  const { user } = useAuth();
  const workspaceId = useAppStore((s) => s.activeWorkspace);
  const { role } = useRole();
  // Show which workspace and account the numbers belong to: the header shows the platform
  // brand, so a second account looked like the web's workspace with "wrong" numbers.
  const { data: workspaces } = useQuery({
    queryKey: ["workspaces", user?.id],
    queryFn: () => (user ? listWorkspaces(user.id) : Promise.resolve<Workspace[]>([])),
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
  });
  const workspaceName = workspaces?.find((w) => w.id === workspaceId)?.name;

  const q = useQuery({
    queryKey: ["dashboard", "overview", workspaceId, user?.id],
    queryFn: () => fetchDashboardOverview(workspaceId!, user!.id),
    enabled: Boolean(workspaceId && user),
    // Same cadence as the web dashboard: deadlines move and pm_tasks has no Realtime.
    refetchInterval: 60_000,
  });
  // Changes made on the web (or another phone) refresh the cards right away.
  useRealtimeTable("contacts", ["dashboard"]);
  useRealtimeTable("leads", ["dashboard"]);
  useRealtimeTable("deals", ["dashboard"]);
  useRealtimeTable("tasks", ["dashboard"]);
  useRealtimeTable("conversations", ["dashboard"]);
  const pipelineQuery = useQuery({
    queryKey: ["dashboard", "pipeline-summary", workspaceId],
    enabled: Boolean(workspaceId && user),
    queryFn: async () => {
      const pipelines = await listPipelines();
      if (!pipelines.length) {
        return {
          pipelineName: null as string | null,
          currency: "USD",
          stages: [] as { id: string; name: string; count: number; amount: number }[],
          totalOpen: 0,
        };
      }
      const activePipeline = pipelines.find((p) => p.is_default) ?? pipelines[0];
      const [stages, deals] = await Promise.all([
        listStages(activePipeline.id),
        listDealsByPipeline(activePipeline.id),
      ]);
      const openStages = stages.filter((s) => !s.is_won && !s.is_lost);
      const counts = new Map<string, { count: number; amount: number }>();
      for (const deal of deals) {
        if (!deal.stage_id) continue;
        const prev = counts.get(deal.stage_id) ?? { count: 0, amount: 0 };
        prev.count += 1;
        prev.amount += Number(deal.amount ?? 0);
        counts.set(deal.stage_id, prev);
      }
      const rows = openStages.map((s) => {
        const agg = counts.get(s.id) ?? { count: 0, amount: 0 };
        return { id: s.id, name: s.name, count: agg.count, amount: agg.amount };
      });
      return {
        pipelineName: activePipeline.name,
        currency: deals[0]?.currency ?? activePipeline.default_currency ?? "USD",
        stages: rows,
        totalOpen: rows.reduce((sum, r) => sum + r.count, 0),
      };
    },
  });
  const d = q.data;
  const totalCustomers = d?.customers.total ?? 0;
  const activeCustomers = d?.customers.active ?? 0;
  const atRiskCustomers = d?.customers.atRisk ?? 0;
  const pipelineData = pipelineQuery.data;
  const pipelineStages = pipelineData?.stages ?? [];
  const maxStageCount = Math.max(...pipelineStages.map((s) => s.count), 1);

  const insightLinks: { title: string; subtitle?: string; icon: IconName; href: Href }[] = [
    ...(CAN.viewPerformance(role)
      ? [
          {
            title: "Performance",
            subtitle: "Your activity and response times",
            icon: "speedometer-outline" as IconName,
            href: "/dashboard/performance" as Href,
          },
        ]
      : []),
    {
      title: "Appointments",
      subtitle: "Upcoming meetings",
      icon: "calendar-outline",
      href: "/dashboard/appointments",
    },
    ...(CAN.viewConversationAnalytics(role)
      ? [
          {
            title: "Conversation analytics",
            icon: "chatbubbles-outline" as IconName,
            href: "/dashboard/conversation-analytics" as Href,
          },
        ]
      : []),
    ...(CAN.viewSalesAnalytics(role)
      ? [
          {
            title: "Sales analytics",
            icon: "trending-up-outline" as IconName,
            href: "/dashboard/sales-analytics" as Href,
          },
        ]
      : []),
    ...(CAN.viewQuickReports(role)
      ? [
          {
            title: "Quick reports",
            icon: "document-text-outline" as IconName,
            href: "/dashboard/quick-reports" as Href,
          },
        ]
      : []),
  ];

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={
              (q.isFetching && !q.isPending) || (pipelineQuery.isFetching && !pipelineQuery.isPending)
            }
            onRefresh={() => {
              void q.refetch();
              void pipelineQuery.refetch();
            }}
            tintColor={t.colors.primary}
          />
        }
      >
        <SectionHeader
          title="Overview"
          subtitle={
            workspaceName
              ? [workspaceName, user?.email].filter(Boolean).join(" · ")
              : "Live workspace pulse"
          }
          right={<SyncStatusBar />}
        />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <FilterDropdown
            title="Quick actions"
            value=""
            placeholder="Quick actions"
            icon="flash-outline"
            height={38}
            options={QUICK_ACTIONS.map((a) => ({
              key: a.label,
              label: a.label,
              icon: a.icon,
            }))}
            onChange={(label) => {
              const target = QUICK_ACTIONS.find((a) => a.label === label);
              if (target) router.push(target.href);
            }}
            fullWidth
            style={{ flexShrink: 1, minWidth: 0 }}
          />
          <Button
            variant="light"
            size="sm"
            icon="chatbubbles-outline"
            title="Inbox"
            style={{ flexShrink: 0 }}
            onPress={() => router.push("/(tabs)/inbox")}
          />
          <Button
            variant="primary"
            size="sm"
            icon="add"
            title="New Lead"
            style={{ flexShrink: 0 }}
            onPress={() => router.push("/crm/new?kind=lead")}
          />
        </View>

        {q.isError ? (
          <Card
            padded
            style={{
              backgroundColor: t.colors.destructiveMuted,
              borderColor: t.colors.destructive,
            }}
          >
            <Text style={[t.typography.small, { color: t.colors.destructiveFg }]}>
              Could not load the dashboard: {(q.error as Error)?.message}
            </Text>
          </Card>
        ) : null}

        <Surface level={1} padded style={{ gap: t.spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.sm }}>
            <MetricCard
              label="New leads · 7d"
              icon="locate-outline"
              tone="brand"
              loading={q.isPending}
              value={d?.newLeads7d ?? "—"}
              hint={`${d?.assignedLeads ?? 0} assigned to you`}
              onPress={() => router.push("/(tabs)/crm")}
            />
            <MetricCard
              label="Active customers"
              icon="people-outline"
              tone="blue"
              loading={q.isPending}
              value={d?.customers.active ?? "—"}
              hint={`${totalCustomers} total · ${atRiskCustomers} at risk`}
              hintTone={atRiskCustomers > 0 ? "down" : "muted"}
              onPress={() => router.push("/(tabs)/crm")}
            />
            <MetricCard
              label="Open pipeline"
              icon="cash-outline"
              tone="emerald"
              loading={q.isPending}
              value={d ? formatCurrency(d.openPipeline.amount, d.openPipeline.currency) : "—"}
              hint={
                d
                  ? d.openPipeline.count
                    ? `${d.openPipeline.count} open deals`
                    : "No open deals"
                  : q.isPending
                    ? "Loading…"
                    : undefined
              }
              hintTone={(d?.openPipeline.count ?? 0) > 0 ? "up" : "muted"}
              onPress={() => router.push("/sales/kanban")}
            />
            <MetricCard
              label="Upcoming tasks"
              icon="calendar-outline"
              tone={(d?.overdueTasks ?? 0) > 0 ? "amber" : "neutral"}
              loading={q.isPending}
              value={d?.upcomingTasks ?? "—"}
              hint={d?.overdueTasks ? `${d.overdueTasks} overdue` : "On schedule"}
              hintTone={(d?.overdueTasks ?? 0) > 0 ? "down" : "muted"}
              onPress={() => router.push("/dashboard/tasks")}
            />
          </View>

          {totalCustomers > 0 ? (
            <Card padded style={{ gap: 6 }}>
              <ProgressRow
                label="Customer health"
                value={activeCustomers}
                max={totalCustomers}
                valueLabel={`${activeCustomers}/${totalCustomers} active${atRiskCustomers > 0 ? ` · ${atRiskCustomers} at risk` : ""}`}
                tone={atRiskCustomers > 0 ? "amber" : "emerald"}
              />
            </Card>
          ) : null}
        </Surface>

        <SectionCard title="Upcoming tasks" action={<SeeAll href="/dashboard/tasks" />}>
          {d?.tasks.length ? (
            d.tasks.map((x, idx) => (
              <ListRow
                key={x.id}
                last={idx === d.tasks.length - 1}
                left={
                  <IconBadge
                    icon="checkbox-outline"
                    tone={x.priority === "high" || x.priority === "urgent" ? "amber" : "brand"}
                    size={32}
                  />
                }
                title={x.title}
                subtitle={`Due ${when(x.due_at)}`}
                right={
                  x.priority ? (
                    <Badge
                      label={x.priority}
                      dot
                      size="xs"
                      tone={x.priority === "high" || x.priority === "urgent" ? "warning" : "neutral"}
                    />
                  ) : undefined
                }
                onPress={() => router.push("/dashboard/tasks")}
              />
            ))
          ) : (
            <EmptyState
              compact
              icon="checkmark-done-outline"
              loading={q.isPending}
              text={q.isPending ? "Loading tasks…" : "No upcoming tasks"}
              actionLabel={!q.isPending ? "View tasks" : undefined}
              onAction={!q.isPending ? () => router.push("/dashboard/tasks") : undefined}
            />
          )}
        </SectionCard>

        <SectionCard title="Recent conversations" action={<SeeAll href="/(tabs)/inbox" />}>
          {d?.conversations.length ? (
            d.conversations.map((c, idx) => (
              <ListRow
                key={c.id}
                last={idx === d.conversations.length - 1}
                left={
                  <IconBadge
                    icon="chatbubbles-outline"
                    tone={c.unread_count ? "brand" : "neutral"}
                    size={32}
                  />
                }
                title={c.name}
                subtitle={`${conversationStatusLabel(c.status)}${c.last_message_at ? ` · ${when(c.last_message_at)}` : ""}`}
                right={
                  c.unread_count ? (
                    <Badge label={String(c.unread_count)} tone="primary" size="xs" rawLabel />
                  ) : (
                    <Badge label={c.status} tone={statusTone(c.status)} dot size="xs" />
                  )
                }
                onPress={() =>
                  router.push({ pathname: "/conversation/[id]", params: { id: c.id } })
                }
              />
            ))
          ) : (
            <EmptyState
              compact
              icon="chatbubbles-outline"
              loading={q.isPending}
              text={q.isPending ? "Loading conversations…" : "No conversations yet"}
              actionLabel={!q.isPending ? "Open Inbox" : undefined}
              onAction={!q.isPending ? () => router.push("/(tabs)/inbox") : undefined}
            />
          )}
        </SectionCard>

        <SectionCard
          title="Pipeline summary"
          subtitle={pipelineData?.pipelineName ?? "Deals by stage"}
          action={<SeeAll href="/sales/kanban" />}
        >
          {pipelineStages.length ? (
            <View style={{ gap: 12 }}>
              {pipelineStages.map((s, idx) => (
                <ProgressRow
                  key={s.id}
                  label={s.name}
                  value={s.count}
                  max={maxStageCount}
                  valueLabel={`${s.count} · ${formatCurrency(s.amount, pipelineData?.currency)}`}
                  tone={STAGE_TONES[idx % STAGE_TONES.length]}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              compact
              icon="git-branch-outline"
              loading={pipelineQuery.isPending}
              text={
                pipelineQuery.isPending
                  ? "Loading pipeline…"
                  : pipelineQuery.isError
                    ? "Could not load pipeline"
                    : "No active pipeline stages"
              }
              actionLabel={!pipelineQuery.isPending ? "Open pipeline" : undefined}
              onAction={!pipelineQuery.isPending ? () => router.push("/sales/kanban") : undefined}
            />
          )}
        </SectionCard>

        <SectionCard title="New leads" action={<SeeAll href="/(tabs)/crm" />}>
          {d?.leads.length ? (
            d.leads.map((l, idx) => (
              <ListRow
                key={l.id}
                last={idx === d.leads.length - 1}
                left={<IconBadge icon="locate-outline" tone="purple" size={32} />}
                title={l.name}
                subtitle={l.sub ?? undefined}
                onPress={() => router.push("/(tabs)/crm")}
              />
            ))
          ) : (
            <EmptyState
              compact
              icon="locate-outline"
              loading={q.isPending}
              text={q.isPending ? "Loading leads…" : "No new leads in the last 7 days"}
              actionLabel={!q.isPending ? "Add lead" : undefined}
              onAction={!q.isPending ? () => router.push("/crm/new?kind=lead") : undefined}
            />
          )}
        </SectionCard>

        <SectionCard title="Recently added contacts" action={<SeeAll href="/(tabs)/crm" />}>
          {d?.contacts.length ? (
            d.contacts.map((c, idx) => (
              <ListRow
                key={c.id}
                last={idx === d.contacts.length - 1}
                left={<IconBadge icon="person-outline" tone="blue" size={32} />}
                title={c.name}
                subtitle={c.sub ?? undefined}
                onPress={() => router.push({ pathname: "/crm/contact/[id]", params: { id: c.id } })}
              />
            ))
          ) : (
            <EmptyState
              compact
              icon="people-outline"
              loading={q.isPending}
              text={q.isPending ? "Loading contacts…" : "No contacts yet"}
              actionLabel={!q.isPending ? "Add contact" : undefined}
              onAction={!q.isPending ? () => router.push("/crm/new?kind=contact") : undefined}
            />
          )}
        </SectionCard>

        <View style={{ gap: t.spacing.sm }}>
          <SectionHeader title="Insights" />
          <Card>
            {insightLinks.map((item, idx) => (
              <NavRow
                key={item.title}
                first={idx === 0}
                title={item.title}
                subtitle={item.subtitle}
                icon={item.icon}
                onPress={() => router.push(item.href)}
              />
            ))}
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}

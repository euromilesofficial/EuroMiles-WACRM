import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trans, useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  MessageSquare,
  MessageCircle,
  CheckCircle2,
  Clock,
  Timer,
  Users,
  UserPlus,
  Trophy,
  TrendingDown,
  DollarSign,
  Megaphone,
  Sparkles,
  Workflow,
  HardDrive,
  Zap,
  CreditCard,
  HeartPulse,
  Settings2,
  Radio,
  GripVertical,
  Eye,
  EyeOff,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BiMetricWidget } from "./bi-metric-widget";
import {
  getExecutiveOverview,
  getActivityFeed,
  type ExecutiveOverview,
  type ActivityFeedItem,
} from "@/lib/bi/executive.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/shared/components/stat-card";

type WidgetId =
  | "total-conversations"
  | "active-conversations"
  | "resolved-conversations"
  | "response-time"
  | "first-response-time"
  | "resolution-time"
  | "total-customers"
  | "new-leads"
  | "won-deals"
  | "lost-deals"
  | "revenue"
  | "campaign-performance"
  | "ai-usage"
  | "workflow-executions"
  | "storage-usage"
  | "api-requests"
  | "subscription-status"
  | "system-health"
  | "realtime-activity";

type WidgetLabelKey =
  | "executiveDashboard.widgets.totalConversations"
  | "executiveDashboard.widgets.activeConversations"
  | "executiveDashboard.widgets.resolvedConversations"
  | "executiveDashboard.widgets.responseTime"
  | "executiveDashboard.widgets.firstResponseTime"
  | "executiveDashboard.widgets.resolutionTime"
  | "executiveDashboard.widgets.totalCustomers"
  | "executiveDashboard.widgets.newLeads"
  | "executiveDashboard.widgets.wonDeals"
  | "executiveDashboard.widgets.lostDeals"
  | "executiveDashboard.widgets.revenue"
  | "executiveDashboard.widgets.campaignPerformance"
  | "executiveDashboard.widgets.aiUsage"
  | "executiveDashboard.widgets.workflowExecutions"
  | "executiveDashboard.widgets.storageUsage"
  | "executiveDashboard.widgets.apiRequests"
  | "executiveDashboard.widgets.subscriptionStatus"
  | "executiveDashboard.widgets.systemHealth"
  | "executiveDashboard.widgets.realtimeActivity";

interface WidgetDef {
  id: WidgetId;
  labelKey: WidgetLabelKey;
  icon: typeof Activity;
  group: "conversations" | "sla" | "customers" | "sales" | "marketing" | "system";
  span?: "sm" | "md" | "lg" | "xl"; // grid column span
}

const WIDGETS: WidgetDef[] = [
  {
    id: "total-conversations",
    labelKey: "executiveDashboard.widgets.totalConversations",
    icon: MessageSquare,
    group: "conversations",
  },
  {
    id: "active-conversations",
    labelKey: "executiveDashboard.widgets.activeConversations",
    icon: MessageCircle,
    group: "conversations",
  },
  {
    id: "resolved-conversations",
    labelKey: "executiveDashboard.widgets.resolvedConversations",
    icon: CheckCircle2,
    group: "conversations",
  },
  {
    id: "response-time",
    labelKey: "executiveDashboard.widgets.responseTime",
    icon: Clock,
    group: "sla",
  },
  {
    id: "first-response-time",
    labelKey: "executiveDashboard.widgets.firstResponseTime",
    icon: Timer,
    group: "sla",
  },
  {
    id: "resolution-time",
    labelKey: "executiveDashboard.widgets.resolutionTime",
    icon: Timer,
    group: "sla",
  },
  {
    id: "total-customers",
    labelKey: "executiveDashboard.widgets.totalCustomers",
    icon: Users,
    group: "customers",
  },
  {
    id: "new-leads",
    labelKey: "executiveDashboard.widgets.newLeads",
    icon: UserPlus,
    group: "customers",
  },
  {
    id: "won-deals",
    labelKey: "executiveDashboard.widgets.wonDeals",
    icon: Trophy,
    group: "sales",
  },
  {
    id: "lost-deals",
    labelKey: "executiveDashboard.widgets.lostDeals",
    icon: TrendingDown,
    group: "sales",
  },
  {
    id: "revenue",
    labelKey: "executiveDashboard.widgets.revenue",
    icon: DollarSign,
    group: "sales",
    span: "md",
  },
  {
    id: "campaign-performance",
    labelKey: "executiveDashboard.widgets.campaignPerformance",
    icon: Megaphone,
    group: "marketing",
    span: "md",
  },
  {
    id: "ai-usage",
    labelKey: "executiveDashboard.widgets.aiUsage",
    icon: Sparkles,
    group: "system",
  },
  {
    id: "workflow-executions",
    labelKey: "executiveDashboard.widgets.workflowExecutions",
    icon: Workflow,
    group: "system",
  },
  {
    id: "storage-usage",
    labelKey: "executiveDashboard.widgets.storageUsage",
    icon: HardDrive,
    group: "system",
  },
  {
    id: "api-requests",
    labelKey: "executiveDashboard.widgets.apiRequests",
    icon: Zap,
    group: "system",
  },
  {
    id: "subscription-status",
    labelKey: "executiveDashboard.widgets.subscriptionStatus",
    icon: CreditCard,
    group: "system",
    span: "md",
  },
  {
    id: "system-health",
    labelKey: "executiveDashboard.widgets.systemHealth",
    icon: HeartPulse,
    group: "system",
    span: "md",
  },
  {
    id: "realtime-activity",
    labelKey: "executiveDashboard.widgets.realtimeActivity",
    icon: Radio,
    group: "system",
    span: "xl",
  },
];

const DEFAULT_LAYOUT: WidgetId[] = WIDGETS.map((w) => w.id);

function useLayout(workspaceId: string) {
  const key = `bi.exec.layout.${workspaceId}`;
  const [layout, setLayout] = useState<WidgetId[]>(DEFAULT_LAYOUT);
  const [hidden, setHidden] = useState<Set<WidgetId>>(new Set());

  useEffect(() => {
    if (typeof window === "undefined" || !workspaceId) return;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { order?: WidgetId[]; hidden?: WidgetId[] };
        const known = new Set(DEFAULT_LAYOUT);
        const order = (parsed.order ?? []).filter((id) => known.has(id));
        const missing = DEFAULT_LAYOUT.filter((id) => !order.includes(id));
        setLayout([...order, ...missing]);
        setHidden(new Set((parsed.hidden ?? []).filter((id) => known.has(id))));
      }
    } catch {
      /* ignore */
    }
  }, [key, workspaceId]);

  const persist = (order: WidgetId[], h: Set<WidgetId>) => {
    if (typeof window === "undefined" || !workspaceId) return;
    localStorage.setItem(key, JSON.stringify({ order, hidden: [...h] }));
  };

  return {
    layout,
    hidden,
    toggle: (id: WidgetId) =>
      setHidden((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        persist(layout, next);
        return next;
      }),
    move: (id: WidgetId, dir: -1 | 1) =>
      setLayout((prev) => {
        const idx = prev.indexOf(id);
        if (idx < 0) return prev;
        const swap = idx + dir;
        if (swap < 0 || swap >= prev.length) return prev;
        const next = [...prev];
        [next[idx], next[swap]] = [next[swap], next[idx]];
        persist(next, hidden);
        return next;
      }),
    reset: () => {
      setLayout(DEFAULT_LAYOUT);
      setHidden(new Set());
      if (typeof window !== "undefined" && workspaceId) localStorage.removeItem(key);
    },
  };
}

function formatDuration(ms: number) {
  if (!ms) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function ActivityFeed({ items }: { items: ActivityFeedItem[] }) {
  const { t: tr } = useTranslation("dashboard");
  const fmtZoned = useZonedDateFormatter();
  const iconFor = (t: ActivityFeedItem["type"]) =>
    t === "message"
      ? MessageSquare
      : t === "deal"
        ? Trophy
        : t === "lead"
          ? UserPlus
          : t === "contact"
            ? Users
            : t === "workflow"
              ? Workflow
              : Megaphone;
  return (
    <div className="layer-2 p-4 h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary" />
          <h3 className="text-md font-semibold">{tr("executiveDashboard.activityFeed.title")}</h3>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />{" "}
          {tr("executiveDashboard.activityFeed.live")}
        </span>
      </div>
      <ScrollArea type="hover" viewportClassName="max-h-80 [&>div]:!block">
        <div className="space-y-2 pr-1">
          <AnimatePresence initial={false}>
            {items.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tr("executiveDashboard.activityFeed.empty")}
              </p>
            ) : (
              items.map((it) => {
                const Icon = iconFor(it.type);
                return (
                  <motion.div
                    key={it.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    className="flex items-start gap-3 rounded-control p-2 hover:bg-surface-elevated transition-colors"
                  >
                    <div className="h-7 w-7 rounded-control bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-medium truncate">{it.title}</p>
                      {it.subtitle && (
                        <p className="text-xs text-muted-foreground truncate">{it.subtitle}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {fmtZoned(new Date(it.createdAt), { hour: "numeric", minute: "2-digit" })} ·{" "}
                        {it.type}
                        {it.status ? ` · ${it.status}` : ""}
                      </p>
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </ScrollArea>
    </div>
  );
}

function CustomizeSheet({
  open,
  onClose,
  layout,
  hidden,
  onToggle,
  onMove,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  layout: WidgetId[];
  hidden: Set<WidgetId>;
  onToggle: (id: WidgetId) => void;
  onMove: (id: WidgetId, dir: -1 | 1) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-96 p-5 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <SheetTitle>{t("executiveDashboard.sheet.title")}</SheetTitle>
            <p className="text-xs text-muted-foreground">
              {t("executiveDashboard.sheet.subtitle")}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onReset} className="text-brand">
            {t("executiveDashboard.sheet.reset")}
          </Button>
        </div>
        <ScrollArea type="hover" className="flex-1 min-h-0">
          <div className="space-y-1">
            {layout.map((id) => {
              const def = WIDGETS.find((w) => w.id === id);
              if (!def) return null;
              const isHidden = hidden.has(id);
              return (
                <div
                  key={id}
                  className="flex items-center gap-2 rounded-[12px] bg-[var(--bg-layer-2)] p-2"
                >
                  <GripVertical className="h-4 w-4 text-muted-foreground" />
                  <def.icon className="h-4 w-4 text-primary" />
                  <span
                    className={`flex-1 text-base ${isHidden ? "text-muted-foreground line-through" : ""}`}
                  >
                    {t(def.labelKey)}
                  </span>
                  <button
                    onClick={() => onMove(id, -1)}
                    aria-label={t("executiveDashboard.sheet.moveUpAria")}
                    className="text-xs text-muted-foreground hover:text-foreground px-1"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => onMove(id, 1)}
                    aria-label={t("executiveDashboard.sheet.moveDownAria")}
                    className="text-xs text-muted-foreground hover:text-foreground px-1"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => onToggle(id)}
                    className={`p-1 rounded hover:bg-surface-elevated ${isHidden ? "text-muted-foreground" : "text-primary"}`}
                    aria-label={
                      isHidden
                        ? t("executiveDashboard.sheet.showWidgetAria")
                        : t("executiveDashboard.sheet.hideWidgetAria")
                    }
                  >
                    {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
        <Button onClick={onClose} className="mt-4 w-full">
          {t("executiveDashboard.sheet.done")}
        </Button>
      </SheetContent>
    </Sheet>
  );
}

const SUB_STATUS_KEYS = {
  active: "executiveDashboard.subscription.status.active",
  trialing: "executiveDashboard.subscription.status.trialing",
  past_due: "executiveDashboard.subscription.status.pastDue",
  canceled: "executiveDashboard.subscription.status.canceled",
  unknown: "executiveDashboard.subscription.status.unknown",
} as const;

const DB_STATUS_KEYS = {
  healthy: "healthStrip.status.healthy",
  degraded: "healthStrip.status.degraded",
  down: "executiveDashboard.systemHealth.down",
} as const;

export function ExecutiveDashboard({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtInt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const { layout, hidden, toggle, move, reset } = useLayout(workspaceId);
  const [customizing, setCustomizing] = useState(false);
  const fmtZoned = useZonedDateFormatter();

  const overviewFn = useServerFn(getExecutiveOverview);
  const feedFn = useServerFn(getActivityFeed);

  const { data: overview } = useQuery({
    queryKey: ["bi.exec.overview", workspaceId],
    queryFn: () => overviewFn({ data: { workspaceId } }) as Promise<ExecutiveOverview>,
    refetchInterval: 30_000,
    staleTime: 15_000,
    enabled: !!workspaceId,
  });

  const { data: feed, refetch: refetchFeed } = useQuery({
    queryKey: ["bi.exec.feed", workspaceId],
    queryFn: () => feedFn({ data: { workspaceId, limit: 25 } }) as Promise<ActivityFeedItem[]>,
    refetchInterval: 20_000,
    enabled: !!workspaceId,
  });

  // Realtime — refresh feed and overview on relevant table changes
  useEffect(() => {
    if (!workspaceId) return;
    const channel = supabase
      .channel(`bi-exec-${workspaceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => refetchFeed(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "deals", filter: `workspace_id=eq.${workspaceId}` },
        () => refetchFeed(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads", filter: `workspace_id=eq.${workspaceId}` },
        () => refetchFeed(),
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "workflow_runs",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => refetchFeed(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [workspaceId, refetchFeed]);

  const visible = useMemo(() => layout.filter((id) => !hidden.has(id)), [layout, hidden]);

  const spanClass = (span?: WidgetDef["span"]) =>
    span === "xl"
      ? "col-span-1 sm:col-span-2 lg:col-span-4"
      : span === "lg"
        ? "col-span-1 sm:col-span-2 lg:col-span-3"
        : span === "md"
          ? "col-span-1 sm:col-span-2 lg:col-span-2"
          : "col-span-1";

  const renderWidget = (id: WidgetId) => {
    const def = WIDGETS.find((w) => w.id === id);
    if (!def) return null;
    const wrapperClass = spanClass(def.span);
    switch (id) {
      case "total-conversations":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="conversations.total"
              title={t("executiveDashboard.widgets.totalConversations")}
              chart="line"
            />
          </div>
        );
      case "active-conversations":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="conversations.open"
              title={t("executiveDashboard.widgets.activeConversations")}
              chart="area"
            />
          </div>
        );
      case "resolved-conversations":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="conversations.resolved"
              title={t("executiveDashboard.widgets.resolvedConversations")}
              chart="bar"
            />
          </div>
        );
      case "response-time":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Clock className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.avgResponseTime")}
              value={overview ? formatDuration(overview.responseTime.avgFirstResponseMs) : ""}
              timeframe={
                overview
                  ? t("executiveDashboard.kpis.slaBreaches", {
                      count: overview.responseTime.slaBreaches,
                    })
                  : ""
              }
              tone={overview && overview.responseTime.slaBreaches > 5 ? "warning" : "brand"}
            />
          </div>
        );
      case "first-response-time":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.firstResponse")}
              value={overview ? formatDuration(overview.responseTime.avgFirstResponseMs) : ""}
              timeframe={t("executiveDashboard.kpis.medianSlas")}
            />
          </div>
        );
      case "resolution-time":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.widgets.resolutionTime")}
              value={overview ? formatDuration(overview.responseTime.avgResolutionMs) : ""}
              timeframe={t("executiveDashboard.kpis.avgTimeToResolve")}
            />
          </div>
        );
      case "total-customers":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Users className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.widgets.totalCustomers")}
              value={overview ? fmtInt(overview.customers.total) : ""}
              timeframe={
                overview
                  ? t("executiveDashboard.kpis.new30d", { count: overview.customers.new30d })
                  : ""
              }
              tone="success"
            />
          </div>
        );
      case "new-leads":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="leads.new"
              title={t("executiveDashboard.widgets.newLeads")}
              chart="line"
            />
          </div>
        );
      case "won-deals":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Trophy className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.wonDeals30d")}
              value={overview ? fmtInt(overview.deals.won30d) : ""}
              timeframe={
                overview
                  ? t("executiveDashboard.kpis.winRatePct", {
                      pct: overview.deals.winRate.toFixed(1),
                    })
                  : ""
              }
              tone="success"
            />
          </div>
        );
      case "lost-deals":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<TrendingDown className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.lostDeals30d")}
              value={overview ? fmtInt(overview.deals.lost30d) : ""}
              tone="danger"
              timeframe=""
            />
          </div>
        );
      case "revenue":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="deals.revenue"
              title={t("executiveDashboard.kpis.revenueWon")}
              chart="area"
              unit="currency"
            />
          </div>
        );
      case "campaign-performance":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="campaigns.delivered"
              title={t("executiveDashboard.widgets.campaignPerformance")}
              chart="bar"
            />
          </div>
        );
      case "ai-usage":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="ai.requests"
              title={t("executiveDashboard.widgets.aiUsage")}
              chart="line"
            />
          </div>
        );
      case "workflow-executions":
        return (
          <div key={id} className={wrapperClass}>
            <BiMetricWidget
              workspaceId={workspaceId}
              metric="workflow.runs"
              title={t("executiveDashboard.widgets.workflowExecutions")}
              chart="area"
            />
          </div>
        );
      case "storage-usage":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<HardDrive className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.storage")}
              value={overview ? formatBytes(overview.storage.totalBytes) : ""}
              timeframe={
                overview
                  ? t("executiveDashboard.kpis.filesCount", { count: overview.storage.fileCount })
                  : ""
              }
            />
          </div>
        );
      case "api-requests":
        return (
          <div key={id} className={wrapperClass}>
            <StatCard
              icon={<Zap className="h-4.5 w-4.5" />}
              label={t("executiveDashboard.kpis.apiRequests24h")}
              value={overview ? fmtInt(overview.api.requests24h) : ""}
              timeframe={
                overview
                  ? t("executiveDashboard.kpis.errorsPct", {
                      pct: overview.api.errorRate.toFixed(1),
                    })
                  : ""
              }
              tone={overview && overview.api.errorRate > 5 ? "warning" : "brand"}
            />
          </div>
        );
      case "subscription-status": {
        const s = overview?.subscription;
        const statusKey =
          s?.status && s.status in SUB_STATUS_KEYS
            ? SUB_STATUS_KEYS[s.status as keyof typeof SUB_STATUS_KEYS]
            : SUB_STATUS_KEYS.unknown;
        return (
          <div key={id} className={wrapperClass}>
            <div className="layer-2 p-4 h-full flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                <h3 className="text-md font-semibold">
                  {t("executiveDashboard.subscription.title")}
                </h3>
              </div>
              <p className="text-2xl font-display font-semibold capitalize">{s?.plan ?? "—"}</p>
              <div className="flex flex-wrap gap-2 text-xs">
                <span
                  className={`px-2 py-0.5 rounded-control font-medium ${s?.status === "active" ? "bg-(--brand-soft) text-emerald-500" : s?.status === "trialing" ? "bg-amber-500/10 text-amber-500" : "bg-muted text-muted-foreground"}`}
                >
                  {t(statusKey)}
                </span>
                {s?.seats != null && (
                  <Badge variant="neutral">
                    {t("executiveDashboard.subscription.seats", { count: s.seats })}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-auto">
                {s?.currentPeriodEnd
                  ? t("executiveDashboard.subscription.renews", {
                      date: fmtZoned(new Date(s.currentPeriodEnd), { dateStyle: "medium" }),
                    })
                  : s?.trialEndsAt
                    ? t("executiveDashboard.subscription.trialEnds", {
                        date: fmtZoned(new Date(s.trialEndsAt), { dateStyle: "medium" }),
                      })
                    : ""}
              </p>
            </div>
          </div>
        );
      }
      case "system-health": {
        const h = overview?.systemHealth;
        const tone =
          h?.dbStatus === "healthy" ? "success" : h?.dbStatus === "degraded" ? "warn" : "danger";
        const toneClass =
          tone === "success"
            ? "text-emerald-500"
            : tone === "warn"
              ? "text-amber-500"
              : "text-rose-500";
        const dbStatusLabel =
          h?.dbStatus && h.dbStatus in DB_STATUS_KEYS
            ? t(DB_STATUS_KEYS[h.dbStatus as keyof typeof DB_STATUS_KEYS])
            : (h?.dbStatus ?? "");
        return (
          <div key={id} className={wrapperClass}>
            <div className="layer-2 p-4 h-full flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <HeartPulse className={`h-4 w-4 ${toneClass}`} />
                <h3 className="text-md font-semibold">
                  {t("executiveDashboard.widgets.systemHealth")}
                </h3>
                <span className={`ml-auto text-xs capitalize font-medium ${toneClass}`}>
                  {dbStatusLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs mt-1">
                <div className="rounded-control bg-surface-elevated p-2">
                  <p className="text-muted-foreground">
                    {t("executiveDashboard.systemHealth.queueBacklog")}
                  </p>
                  <p className="font-semibold text-base">{h?.queueBacklog ?? 0}</p>
                </div>
                <div className="rounded-control bg-surface-elevated p-2">
                  <p className="text-muted-foreground">
                    {t("executiveDashboard.systemHealth.failedWorkflows")}
                  </p>
                  <p className="font-semibold text-base">{h?.failedWorkflows24h ?? 0}</p>
                </div>
                <div className="rounded-control bg-surface-elevated p-2">
                  <p className="text-muted-foreground">
                    {t("executiveDashboard.systemHealth.failedMessages")}
                  </p>
                  <p className="font-semibold text-base">{h?.failedMessages24h ?? 0}</p>
                </div>
                <div className="rounded-control bg-surface-elevated p-2">
                  <p className="text-muted-foreground">
                    {t("executiveDashboard.systemHealth.aiIssues")}
                  </p>
                  <p className="font-semibold text-base">{h?.aiProviderIssues ?? 0}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {h
                  ? t("executiveDashboard.systemHealth.checked", {
                      time: fmtZoned(new Date(h.lastCheckedAt), {
                        hour: "numeric",
                        minute: "2-digit",
                        second: "2-digit",
                      }),
                    })
                  : ""}
              </p>
            </div>
          </div>
        );
      }
      case "realtime-activity":
        return (
          <div key={id} className={wrapperClass}>
            <ActivityFeed items={feed ?? []} />
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="pro-section-title">{t("executiveDashboard.title")}</h2>
          <p className="text-xs text-muted-foreground">{t("executiveDashboard.subtitle")}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setCustomizing(true)}>
          <Settings2 className="h-4 w-4" /> {t("executiveDashboard.customizeBtn")}
        </Button>
      </div>

      <motion.div layout className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatePresence>{visible.map(renderWidget)}</AnimatePresence>
      </motion.div>

      {visible.length === 0 && (
        <div className="rounded-control border border-dashed border-border p-8 text-center">
          <p className="text-base text-muted-foreground">
            <Trans
              t={t}
              i18nKey="executiveDashboard.allHidden"
              components={{
                btn: (
                  <button onClick={() => setCustomizing(true)} className="text-primary underline" />
                ),
              }}
            />
          </p>
        </div>
      )}

      <CustomizeSheet
        open={customizing}
        onClose={() => setCustomizing(false)}
        layout={layout}
        hidden={hidden}
        onToggle={toggle}
        onMove={move}
        onReset={reset}
      />
    </div>
  );
}

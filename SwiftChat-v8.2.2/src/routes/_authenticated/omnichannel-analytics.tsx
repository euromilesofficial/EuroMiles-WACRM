import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/shared/components/stat-card";
import { EmptyState } from "@/shared/components/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  channelLabel,
  formatSeconds,
  useAnalyticsSummary,
  type AnalyticsDay,
} from "@/hooks/use-analytics-summary";
import { DEMO_MODE_ENABLED } from "@/lib/demo/mode";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw, Radio } from "lucide-react";

export const Route = createFileRoute("/_authenticated/omnichannel-analytics")({
  component: OmnichannelAnalyticsPage,
});

// ---------- Channels (real data) ----------
const CHANNELS = [
  "WhatsApp",
  "Instagram",
  "Messenger",
  "Telegram",
  "Email",
  "SMS",
  "Live Chat",
  "Other",
] as const;
const CHANNEL_COLORS: Record<string, string> = {
  WhatsApp: "#25D366",
  Instagram: "#E4405F",
  Messenger: "#0084FF",
  Telegram: "#26A5E4",
  Email: "#075E54",
  SMS: "#F59E0B",
  "Live Chat": "#6366F1",
  Other: "#94A3B8",
};

type SeriesRow = Record<string, number | string | null>;

/** One real day from `analytics_daily_summary`, shaped for the charts below. */
function toSeriesRow(r: AnalyticsDay): SeriesRow {
  const row: SeriesRow = { day: r.day };
  for (const c of CHANNELS) row[c] = 0;
  for (const [key, count] of Object.entries(r.byChannel)) {
    const label = channelLabel(key);
    row[label] = ((row[label] as number) ?? 0) + count;
  }
  row.total = r.messages;
  row.conversations = r.conversations;
  row.responseSec = r.avgFirstResponseSec == null ? null : Math.round(r.avgFirstResponseSec);
  row.resolutionMin = r.avgResolutionMin == null ? null : Math.round(r.avgResolutionMin);
  row.csat = r.csatAvg == null ? null : +r.csatAvg.toFixed(2);
  return row;
}

// ---------- Sample dataset (DEMO MODE ONLY) ----------
// Everything below this line up to the helpers is fabricated and is rendered
// only when the deployment runs with APP_MODE=demo. The tabs it feeds (agents,
// AI usage, revenue, journey, funnel, retention) have no real data source yet,
// so production hides them rather than showing invented numbers.
function seedSeries(
  days = 30,
  fmtDay: (d: Date) => string = (d) =>
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
) {
  const out: Array<Record<string, number | string>> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const row: Record<string, number | string> = {
      day: fmtDay(d),
    };
    let total = 0;
    for (const c of CHANNELS) {
      const v = Math.round(80 + Math.random() * 220 + (c === "WhatsApp" ? 220 : 0));
      row[c] = v;
      total += v;
    }
    row.total = total;
    row.conversations = Math.round(total / 6);
    row.responseSec = Math.round(60 + Math.random() * 240);
    row.resolutionMin = Math.round(15 + Math.random() * 90);
    row.csat = +(4.2 + Math.random() * 0.7).toFixed(2);
    row.aiTokens = Math.round(20_000 + Math.random() * 60_000);
    row.revenue = Math.round(1_500 + Math.random() * 8_500);
    out.push(row);
  }
  return out;
}

const AGENTS = [
  { name: "Sara Kim", handled: 342, avgResp: "1m 44s", csat: 4.9, resolved: 318 },
  { name: "Diego Ruiz", handled: 289, avgResp: "2m 12s", csat: 4.7, resolved: 260 },
  { name: "Amina Yusuf", handled: 271, avgResp: "1m 58s", csat: 4.8, resolved: 251 },
  { name: "Jonas Berg", handled: 244, avgResp: "3m 05s", csat: 4.5, resolved: 210 },
  { name: "Priya Patel", handled: 228, avgResp: "2m 30s", csat: 4.6, resolved: 205 },
];

const FUNNEL = [
  { name: "Visitors", value: 24_500, fill: "#0B090A" },
  { name: "Engaged", value: 12_300, fill: "#128C7E" },
  { name: "Qualified", value: 6_400, fill: "#075E54" },
  { name: "Opportunity", value: 2_800, fill: "#BA181B" },
  { name: "Customer", value: 940, fill: "#25D366" },
];

const RETENTION = [
  { cohort: "Wk 0", retained: 100 },
  { cohort: "Wk 1", retained: 78 },
  { cohort: "Wk 2", retained: 62 },
  { cohort: "Wk 3", retained: 54 },
  { cohort: "Wk 4", retained: 49 },
  { cohort: "Wk 6", retained: 41 },
  { cohort: "Wk 8", retained: 37 },
  { cohort: "Wk 12", retained: 31 },
];

const JOURNEY = [
  { step: "First touch (Instagram)", customers: 4210 },
  { step: "WhatsApp reply", customers: 2870 },
  { step: "Email nurture", customers: 1980 },
  { step: "Live chat session", customers: 1240 },
  { step: "Purchase", customers: 640 },
  { step: "Repeat purchase", customers: 312 },
];

// ---------- Helpers ----------
function toCSV(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join(
    "\n",
  );
}
function downloadCSV(name: string, rows: Array<Record<string, unknown>>) {
  const blob = new Blob([toCSV(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const CHART_TOOLTIP = {
  contentStyle: {
    background: "var(--color-surface-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: 8,
    fontSize: 12,
  },
} as const;

function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="layer-2 p-5">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-display font-semibold">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function ExportBtn({ name, rows }: { name: string; rows: Array<Record<string, unknown>> }) {
  return (
    <Button
      size="sm"
      variant="light"
      className="h-9 rounded-full"
      onClick={() => downloadCSV(name, rows)}
    >
      <Download className="h-3.5 w-3.5 mr-1.5" /> CSV
    </Button>
  );
}

// ---------- Page ----------
const CHANNEL_I18N_KEYS = {
  Email: "omnichannelAnalytics.channels.email",
  "Live Chat": "omnichannelAnalytics.channels.liveChat",
  Other: "omnichannelAnalytics.channels.other",
} as const;

const FUNNEL_STAGE_KEYS = {
  Visitors: "omnichannelAnalytics.sample.funnel.visitors",
  Engaged: "omnichannelAnalytics.sample.funnel.engaged",
  Qualified: "omnichannelAnalytics.sample.funnel.qualified",
  Opportunity: "omnichannelAnalytics.sample.funnel.opportunity",
  Customer: "omnichannelAnalytics.sample.funnel.customer",
} as const;

const JOURNEY_STEP_KEYS = {
  "First touch (Instagram)": "omnichannelAnalytics.sample.journey.firstTouch",
  "WhatsApp reply": "omnichannelAnalytics.sample.journey.whatsappReply",
  "Email nurture": "omnichannelAnalytics.sample.journey.emailNurture",
  "Live chat session": "omnichannelAnalytics.sample.journey.liveChatSession",
  Purchase: "omnichannelAnalytics.sample.journey.purchase",
  "Repeat purchase": "omnichannelAnalytics.sample.journey.repeatPurchase",
} as const;

function OmnichannelAnalyticsPage() {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtInt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const translateChannel = (c: string) =>
    c in CHANNEL_I18N_KEYS ? t(CHANNEL_I18N_KEYS[c as keyof typeof CHANNEL_I18N_KEYS]) : c;
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const [live, setLive] = useState(false);
  const [lastEvent, setLastEvent] = useState<string | null>(null);
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;
  const queryClient = useQueryClient();
  const fmtZoned = useZonedDateFormatter();

  // Real data — every mode.
  const {
    rows,
    totals: real,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useAnalyticsSummary(days);
  const series = useMemo<SeriesRow[]>(() => rows.map(toSeriesRow), [rows]);

  // Fabricated data — demo mode only (feeds the sample-only tabs).
  const [sampleSeries, setSampleSeries] = useState<Array<Record<string, number | string>>>(() =>
    DEMO_MODE_ENABLED ? seedSeries(30, (d) => fmtZoned(d, { month: "short", day: "numeric" })) : [],
  );
  useEffect(() => {
    if (DEMO_MODE_ENABLED)
      setSampleSeries(seedSeries(days, (d) => fmtZoned(d, { month: "short", day: "numeric" })));
  }, [days, fmtZoned]);

  // Realtime: a new message in this workspace invalidates the real series so
  // the charts re-query. Debounced — an import or campaign can insert in bursts.
  useEffect(() => {
    if (!workspaceId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(`omni-analytics:${workspaceId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => {
          setLive(true);
          setLastEvent(
            fmtZoned(new Date(), { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          );
          clearTimeout(timer);
          timer = setTimeout(() => {
            queryClient.invalidateQueries({ queryKey: ["analytics-daily-summary", workspaceId] });
          }, 1500);
        },
      )
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [workspaceId, queryClient]);

  // Per-channel totals over the selected window.
  const channelTotals = useMemo(() => {
    const tMap: Record<string, number> = {};
    for (const c of CHANNELS) tMap[c] = 0;
    for (const row of series) for (const c of CHANNELS) tMap[c] += (row[c] as number) ?? 0;
    return tMap;
  }, [series]);

  // Sample-only aggregates (demo mode).
  const sampleTotals = useMemo(() => {
    let revenue = 0,
      ai = 0;
    for (const row of sampleSeries) {
      revenue += row.revenue as number;
      ai += row.aiTokens as number;
    }
    return { revenue, ai };
  }, [sampleSeries]);

  const channelBreakdown = CHANNELS.map((c) => ({
    key: c,
    name: translateChannel(c),
    value: channelTotals[c],
    fill: CHANNEL_COLORS[c],
  }));
  const mostUsed = [...channelBreakdown].sort((a, b) => b.value - a.value)[0];
  const mostUsedName = mostUsed && mostUsed.value > 0 ? mostUsed.name : "—";
  const conversionRate = ((FUNNEL.at(-1)!.value / FUNNEL[0].value) * 100).toFixed(2);
  const empty = !isLoading && !isError && real.messages === 0 && real.conversations === 0;
  const translatedFunnel = useMemo(
    () =>
      FUNNEL.map((item) => ({
        ...item,
        name:
          item.name in FUNNEL_STAGE_KEYS
            ? t(FUNNEL_STAGE_KEYS[item.name as keyof typeof FUNNEL_STAGE_KEYS])
            : item.name,
      })),
    [t],
  );
  const translatedJourney = useMemo(
    () =>
      JOURNEY.map((item) => ({
        ...item,
        step:
          item.step in JOURNEY_STEP_KEYS
            ? t(JOURNEY_STEP_KEYS[item.step as keyof typeof JOURNEY_STEP_KEYS])
            : item.step,
      })),
    [t],
  );

  return (
    <>
      <AppTopbar
        title={t("omnichannelAnalytics.title")}
        subtitle={t("omnichannelAnalytics.subtitle")}
        actions={
          <>
            <Select value={range} onValueChange={(v) => setRange(v as typeof range)}>
              <SelectTrigger className="h-9 min-w-[144px] w-auto rounded-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="7d">{t("ranges.last7d")}</SelectItem>
                <SelectItem value="30d">{t("ranges.last30d")}</SelectItem>
                <SelectItem value="90d">{t("ranges.last90d")}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              className="h-9 rounded-full"
              disabled={isFetching}
              onClick={() => {
                if (DEMO_MODE_ENABLED)
                  setSampleSeries(
                    seedSeries(days, (d) => fmtZoned(d, { month: "short", day: "numeric" })),
                  );
                void refetch();
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />{" "}
              {t("omnichannelAnalytics.refresh")}
            </Button>
            <ExportBtn name="omnichannel-volume" rows={series} />
          </>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {live && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1.5">
              <Radio className="h-3 w-3 text-[color:var(--color-accent)] animate-pulse" />
              {t("omnichannelAnalytics.liveBadge", { time: lastEvent })}
            </Badge>
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="rounded-control border border-destructive/40 bg-destructive/5 p-4 text-base"
          >
            {t("analyticsPage.loadError", {
              message: error instanceof Error ? error.message : t("common.unknownError"),
            })}
          </div>
        )}
        {empty && (
          <div className="layer-2">
            <EmptyState title={t("omnichannelAnalytics.empty", { days })} variant="compact" />
          </div>
        )}

        {/* Top KPIs — real figures; a dash means there is nothing to average yet. */}
        <div
          className={`grid grid-cols-2 gap-3 ${DEMO_MODE_ENABLED ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}
        >
          <StatCard
            label={t("omnichannelAnalytics.kpis.messages")}
            value={isLoading ? "" : fmtInt(real.messages)}
          />
          <StatCard
            label={t("omnichannelAnalytics.kpis.conversations")}
            value={isLoading ? "" : fmtInt(real.conversations)}
          />
          <StatCard
            label={t("analyticsPage.kpis.avgFirstResponse")}
            value={isLoading ? "" : formatSeconds(real.avgFirstResponseSec)}
          />
          <StatCard
            label={t("omnichannelAnalytics.kpis.avgResolution")}
            value={
              isLoading
                ? ""
                : real.avgResolutionMin == null
                  ? "—"
                  : t("common.durationShort.minutes", { value: Math.round(real.avgResolutionMin) })
            }
          />
          <StatCard
            label={t("analyticsPage.kpis.csat")}
            value={
              isLoading
                ? ""
                : real.csat == null
                  ? "—"
                  : t("analyticsPage.csatValue", { score: real.csat.toFixed(2) })
            }
            timeframe={
              real.csatCount > 0
                ? t("omnichannelAnalytics.kpis.responsesCount", { count: real.csatCount })
                : undefined
            }
          />
          {DEMO_MODE_ENABLED && (
            <StatCard
              label={t("omnichannelAnalytics.kpis.revenueSample")}
              value={`$${fmtInt(sampleTotals.revenue)}`}
              timeframe={t("omnichannelAnalytics.kpis.conversionShort", { pct: conversionRate })}
            />
          )}
        </div>

        <Tabs defaultValue="messages">
          <ScrollArea orientation="horizontal" type="hover" className="w-full">
            <TabsList className="w-max">
              <TabsTrigger value="messages">{t("omnichannelAnalytics.tabs.messages")}</TabsTrigger>
              <TabsTrigger value="volume">{t("omnichannelAnalytics.tabs.volume")}</TabsTrigger>
              <TabsTrigger value="channels">{t("omnichannelAnalytics.tabs.channels")}</TabsTrigger>
              <TabsTrigger value="response">{t("omnichannelAnalytics.tabs.response")}</TabsTrigger>
              <TabsTrigger value="csat">{t("omnichannelAnalytics.tabs.csat")}</TabsTrigger>
              {DEMO_MODE_ENABLED && (
                <>
                  <TabsTrigger value="agents">
                    {t("omnichannelAnalytics.tabs.agentsSample")}
                  </TabsTrigger>
                  <TabsTrigger value="ai">{t("omnichannelAnalytics.tabs.aiSample")}</TabsTrigger>
                  <TabsTrigger value="revenue">
                    {t("omnichannelAnalytics.tabs.revenueSample")}
                  </TabsTrigger>
                  <TabsTrigger value="journey">
                    {t("omnichannelAnalytics.tabs.journeySample")}
                  </TabsTrigger>
                  <TabsTrigger value="funnel">
                    {t("omnichannelAnalytics.tabs.funnelSample")}
                  </TabsTrigger>
                  <TabsTrigger value="retention">
                    {t("omnichannelAnalytics.tabs.retentionSample")}
                  </TabsTrigger>
                </>
              )}
            </TabsList>
          </ScrollArea>

          {/* MESSAGES */}
          <TabsContent value="messages" className="mt-4">
            <Panel
              title={t("omnichannelAnalytics.messages.title")}
              subtitle={t("omnichannelAnalytics.messages.subtitle")}
              action={<ExportBtn name="messages-by-channel" rows={series} />}
            >
              <div className="h-80">
                <ResponsiveContainer>
                  <BarChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis
                      fontSize={11}
                      allowDecimals={false}
                      stroke="var(--color-muted-foreground)"
                    />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {CHANNELS.map((c) => (
                      <Bar
                        key={c}
                        dataKey={c}
                        name={translateChannel(c)}
                        stackId="a"
                        fill={CHANNEL_COLORS[c]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </TabsContent>

          {/* VOLUME */}
          <TabsContent value="volume" className="mt-4">
            <Panel
              title={t("omnichannelAnalytics.volume.title")}
              subtitle={t("omnichannelAnalytics.volume.subtitle")}
              action={<ExportBtn name="conversation-volume" rows={series} />}
            >
              <div className="h-80">
                <ResponsiveContainer>
                  <AreaChart data={series}>
                    <defs>
                      <linearGradient id="gv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Area
                      type="monotone"
                      dataKey="conversations"
                      name={t("omnichannelAnalytics.series.conversations")}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      fill="url(#gv)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </TabsContent>

          {/* CHANNELS */}
          <TabsContent value="channels" className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Panel
              title={t("omnichannelAnalytics.channelsPanel.usageTitle")}
              subtitle={t("omnichannelAnalytics.channelsPanel.mostUsed", { name: mostUsedName })}
              action={<ExportBtn name="channel-usage" rows={channelBreakdown} />}
            >
              <div className="h-72">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={channelBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={100}
                    >
                      {channelBreakdown.map((c) => (
                        <Cell key={c.key} fill={c.fill} />
                      ))}
                    </Pie>
                    <Tooltip {...CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel
              title={t("omnichannelAnalytics.channelsPanel.tableTitle")}
              subtitle={t("omnichannelAnalytics.channelsPanel.tableSubtitle")}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-base">
                  <thead className="text-xs text-muted-foreground text-left border-b border-border">
                    <tr>
                      <th className="py-2">{t("omnichannelAnalytics.columns.channel")}</th>
                      <th>{t("omnichannelAnalytics.columns.messages")}</th>
                      <th>{t("omnichannelAnalytics.columns.share")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...channelBreakdown]
                      .sort((a, b) => b.value - a.value)
                      .map((c) => (
                        <tr key={c.key} className="border-b border-border/60">
                          <td className="py-2 flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ background: c.fill }} />
                            {c.name}
                          </td>
                          <td>{fmtInt(c.value)}</td>
                          <td>
                            {real.messages > 0
                              ? `${((c.value / real.messages) * 100).toFixed(1)}%`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </TabsContent>

          {/* RESPONSE */}
          <TabsContent value="response" className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Panel
              title={t("omnichannelAnalytics.responsePanel.responseTitle")}
              subtitle={t("omnichannelAnalytics.responsePanel.responseSubtitle")}
              action={<ExportBtn name="response-time" rows={series} />}
            >
              <div className="h-72">
                <ResponsiveContainer>
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Line
                      type="monotone"
                      dataKey="responseSec"
                      name={t("omnichannelAnalytics.series.responseSeconds")}
                      stroke="#075E54"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel
              title={t("omnichannelAnalytics.responsePanel.resolutionTitle")}
              subtitle={t("omnichannelAnalytics.responsePanel.resolutionSubtitle")}
              action={<ExportBtn name="resolution-time" rows={series} />}
            >
              <div className="h-72">
                <ResponsiveContainer>
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Line
                      type="monotone"
                      dataKey="resolutionMin"
                      name={t("omnichannelAnalytics.series.resolutionMinutes")}
                      stroke="#25D366"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </TabsContent>

          {/* CSAT */}
          <TabsContent value="csat" className="mt-4">
            <Panel
              title={t("omnichannelAnalytics.csatPanel.title")}
              subtitle={t("omnichannelAnalytics.csatPanel.subtitle")}
              action={<ExportBtn name="csat" rows={series} />}
            >
              <div className="h-80">
                <ResponsiveContainer>
                  <AreaChart data={series}>
                    <defs>
                      <linearGradient id="gc" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22c55e" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis domain={[0, 5]} fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Area
                      type="monotone"
                      dataKey="csat"
                      name={t("analyticsPage.kpis.csat")}
                      stroke="#22c55e"
                      strokeWidth={2}
                      fill="url(#gc)"
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </TabsContent>

          {/* ------------------------------------------------------------------
              SAMPLE-ONLY TABS (demo mode). No real data source is wired for
              these yet, so production renders none of them.
              ------------------------------------------------------------------ */}
          {DEMO_MODE_ENABLED && (
            <>
              {/* AGENTS */}
              <TabsContent value="agents" className="mt-4">
                <Panel
                  title={t("omnichannelAnalytics.sample.agents.title")}
                  subtitle={t("omnichannelAnalytics.sample.agents.subtitle")}
                  action={<ExportBtn name="agent-performance" rows={AGENTS} />}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-base">
                      <thead className="text-xs text-muted-foreground text-left border-b border-border">
                        <tr>
                          <th className="py-2">{t("omnichannelAnalytics.columns.agent")}</th>
                          <th>{t("omnichannelAnalytics.columns.handled")}</th>
                          <th>{t("omnichannelAnalytics.columns.resolved")}</th>
                          <th>{t("omnichannelAnalytics.columns.avgResponse")}</th>
                          <th>{t("analyticsPage.kpis.csat")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {AGENTS.map((a) => (
                          <tr key={a.name} className="border-b border-border/60">
                            <td className="py-2 font-medium">{a.name}</td>
                            <td>{a.handled}</td>
                            <td>{a.resolved}</td>
                            <td>{a.avgResp}</td>
                            <td>{a.csat}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              </TabsContent>

              {/* AI USAGE */}
              <TabsContent value="ai" className="mt-4">
                <Panel
                  title={t("omnichannelAnalytics.sample.ai.title")}
                  subtitle={t("omnichannelAnalytics.sample.ai.subtitle", {
                    total: fmtInt(sampleTotals.ai),
                  })}
                  action={<ExportBtn name="ai-usage" rows={sampleSeries} />}
                >
                  <div className="h-80">
                    <ResponsiveContainer>
                      <BarChart data={sampleSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                        <YAxis fontSize={11} stroke="var(--color-muted-foreground)" />
                        <Tooltip {...CHART_TOOLTIP} />
                        <Bar
                          dataKey="aiTokens"
                          name={t("omnichannelAnalytics.series.aiTokens")}
                          fill="#6366F1"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </TabsContent>

              {/* REVENUE */}
              <TabsContent value="revenue" className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Panel
                  title={t("omnichannelAnalytics.sample.revenue.title")}
                  subtitle={t("omnichannelAnalytics.sample.revenue.subtitle")}
                  action={<ExportBtn name="revenue" rows={sampleSeries} />}
                >
                  <div className="h-72">
                    <ResponsiveContainer>
                      <AreaChart data={sampleSeries}>
                        <defs>
                          <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#075E54" stopOpacity={0.4} />
                            <stop offset="100%" stopColor="#075E54" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis dataKey="day" fontSize={11} stroke="var(--color-muted-foreground)" />
                        <YAxis fontSize={11} stroke="var(--color-muted-foreground)" />
                        <Tooltip {...CHART_TOOLTIP} />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          name={t("omnichannelAnalytics.series.revenue")}
                          stroke="#075E54"
                          strokeWidth={2}
                          fill="url(#gr)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel
                  title={t("omnichannelAnalytics.sample.conversion.title")}
                  subtitle={t("omnichannelAnalytics.sample.conversion.subtitle")}
                >
                  <div className="flex flex-col items-center justify-center h-72">
                    <div className="text-6xl font-display font-semibold">{conversionRate}%</div>
                    <div className="text-base text-muted-foreground mt-2">
                      {t("omnichannelAnalytics.sample.conversion.visitorToCustomer")}
                    </div>
                    <div className="text-xs text-muted-foreground mt-6">
                      {t("omnichannelAnalytics.sample.conversion.mostUsedChannel")}{" "}
                      <span className="font-medium text-foreground">{mostUsedName}</span>
                    </div>
                  </div>
                </Panel>
              </TabsContent>

              {/* JOURNEY */}
              <TabsContent value="journey" className="mt-4">
                <Panel
                  title={t("omnichannelAnalytics.sample.journeyPanel.title")}
                  subtitle={t("omnichannelAnalytics.sample.journeyPanel.subtitle")}
                  action={<ExportBtn name="customer-journey" rows={translatedJourney} />}
                >
                  <div className="h-80">
                    <ResponsiveContainer>
                      <BarChart data={translatedJourney} layout="vertical" margin={{ left: 40 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis type="number" fontSize={11} stroke="var(--color-muted-foreground)" />
                        <YAxis
                          type="category"
                          dataKey="step"
                          fontSize={11}
                          width={180}
                          stroke="var(--color-muted-foreground)"
                        />
                        <Tooltip {...CHART_TOOLTIP} />
                        <Bar
                          dataKey="customers"
                          name={t("omnichannelAnalytics.series.customers")}
                          fill="#075E54"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </TabsContent>

              {/* FUNNEL */}
              <TabsContent value="funnel" className="mt-4">
                <Panel
                  title={t("omnichannelAnalytics.sample.funnelPanel.title")}
                  subtitle={t("omnichannelAnalytics.sample.funnelPanel.subtitle")}
                  action={<ExportBtn name="funnel" rows={translatedFunnel} />}
                >
                  <div className="h-96">
                    <ResponsiveContainer>
                      <FunnelChart>
                        <Tooltip {...CHART_TOOLTIP} />
                        <Funnel dataKey="value" data={translatedFunnel} isAnimationActive>
                          <LabelList
                            position="right"
                            fill="var(--color-foreground)"
                            stroke="none"
                            dataKey="name"
                          />
                        </Funnel>
                      </FunnelChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </TabsContent>

              {/* RETENTION */}
              <TabsContent value="retention" className="mt-4">
                <Panel
                  title={t("omnichannelAnalytics.sample.retentionPanel.title")}
                  subtitle={t("omnichannelAnalytics.sample.retentionPanel.subtitle")}
                  action={<ExportBtn name="retention" rows={RETENTION} />}
                >
                  <div className="h-80">
                    <ResponsiveContainer>
                      <LineChart data={RETENTION}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis
                          dataKey="cohort"
                          fontSize={11}
                          stroke="var(--color-muted-foreground)"
                        />
                        <YAxis
                          domain={[0, 100]}
                          unit="%"
                          fontSize={11}
                          stroke="var(--color-muted-foreground)"
                        />
                        <Tooltip {...CHART_TOOLTIP} />
                        <Line
                          type="monotone"
                          dataKey="retained"
                          name={t("omnichannelAnalytics.series.retained")}
                          stroke="#075E54"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </TabsContent>
            </>
          )}
        </Tabs>
      </main>
    </>
  );
}

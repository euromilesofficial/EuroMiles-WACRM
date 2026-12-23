import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import {
  Activity,
  CheckCheck,
  Clock,
  Loader2,
  MessageCircle,
  MessageSquare,
  Send,
  Smile,
  TrendingUp,
  Users,
  XCircle,
  Zap,
  Radio,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/shared/components/stat-card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getWhatsAppAnalytics } from "@/lib/bi/whatsapp-analytics.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

const CHART_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 173 58% 39%))",
  "hsl(var(--chart-3, 197 37% 24%))",
  "hsl(var(--chart-4, 43 74% 66%))",
  "hsl(var(--chart-5, 27 87% 67%))",
  "hsl(var(--destructive))",
  "hsl(var(--muted-foreground))",
];

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

const DAY_KEYS = [
  "common.weekdaysShort.sun",
  "common.weekdaysShort.mon",
  "common.weekdaysShort.tue",
  "common.weekdaysShort.wed",
  "common.weekdaysShort.thu",
  "common.weekdaysShort.fri",
  "common.weekdaysShort.sat",
] as const;

function HeatCell({ intensity, value }: { intensity: number; value: number }) {
  const { t } = useTranslation("dashboard");
  return (
    <div
      className="h-6 rounded-control border border-border/40 transition-colors"
      style={{
        backgroundColor: `hsl(var(--primary) / ${Math.min(0.85, intensity * 0.85 + (value > 0 ? 0.08 : 0))})`,
      }}
      title={t("whatsappAnalytics.messagesCount", { count: value })}
    />
  );
}

export function WhatsAppAnalytics({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtNumber = (n: number) => new Intl.NumberFormat(locale).format(Math.round(n));
  const fmtDuration = (seconds: number) => {
    if (!seconds || seconds < 0) return "—";
    if (seconds < 60) return t("common.durationShort.seconds", { value: Math.round(seconds) });
    if (seconds < 3600)
      return t("common.durationShort.minutes", { value: (seconds / 60).toFixed(1) });
    if (seconds < 86400)
      return t("common.durationShort.hours", { value: (seconds / 3600).toFixed(1) });
    return t("common.durationShort.days", { value: (seconds / 86400).toFixed(1) });
  };
  const [days, setDays] = useState(30);
  const [live, setLive] = useState(true);
  const fn = useServerFn(getWhatsAppAnalytics);
  const qc = useQueryClient();
  const fmtZoned = useZonedDateFormatter();

  const key = ["bi.whatsapp", workspaceId, days];
  const { data, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: key,
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId, days } }),
    staleTime: 30_000,
    refetchInterval: live ? 30_000 : false,
    refetchOnWindowFocus: false,
  });

  // Realtime invalidation on new messages/conversations
  useEffect(() => {
    if (!workspaceId || !live) return;
    let scheduled: ReturnType<typeof setTimeout> | null = null;
    const bump = () => {
      if (scheduled) return;
      scheduled = setTimeout(() => {
        scheduled = null;
        qc.invalidateQueries({ queryKey: ["bi.whatsapp", workspaceId] });
      }, 2000);
    };
    const channel = supabase
      .channel(`bi-whatsapp-${workspaceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        bump,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        bump,
      )
      .subscribe();
    return () => {
      if (scheduled) clearTimeout(scheduled);
      supabase.removeChannel(channel);
    };
  }, [workspaceId, live, qc]);

  const maxHeat = useMemo(
    () => Math.max(1, ...(data?.peakDayHour ?? []).map((c) => c.messages)),
    [data],
  );

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent className="p-6 text-base text-muted-foreground">
          {t("whatsappAnalytics.loadError")}
        </CardContent>
      </Card>
    );
  }

  const sentimentData = [
    {
      name: t("whatsappAnalytics.sentiment.positive"),
      value: data.csat.positive,
      color: "hsl(142 71% 45%)",
    },
    {
      name: t("whatsappAnalytics.sentiment.neutral"),
      value: data.csat.neutral,
      color: "hsl(var(--muted-foreground))",
    },
    {
      name: t("whatsappAnalytics.sentiment.negative"),
      value: data.csat.negative,
      color: "hsl(var(--destructive))",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {t("whatsappAnalytics.title")}
            {live && (
              <Badge variant="success" className="gap-1">
                <Radio className="h-3 w-3 animate-pulse" /> {t("whatsappAnalytics.live")}
              </Badge>
            )}
          </h2>
          <p className="text-base text-muted-foreground">
            {t("whatsappAnalytics.subtitle", { days })}
            {dataUpdatedAt && (
              <span className="ml-2">
                {t("whatsappAnalytics.updatedAt", {
                  time: fmtZoned(new Date(dataUpdatedAt), {
                    hour: "numeric",
                    minute: "2-digit",
                    second: "2-digit",
                  }),
                })}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLive((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors ${
              live
                ? "border-emerald-500/40 bg-(--brand-soft) text-emerald-500"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${live ? "animate-pulse" : ""}`} />
            {live ? t("whatsappAnalytics.live") : t("whatsappAnalytics.paused")}
          </button>
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">{t("ranges.last24h")}</SelectItem>
              <SelectItem value="7">{t("ranges.last7d")}</SelectItem>
              <SelectItem value="30">{t("ranges.last30d")}</SelectItem>
              <SelectItem value="90">{t("ranges.last90d")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <StatCard
          icon={<Send className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.messagesSent")}
          value={fmtNumber(data.messages.sent)}
          timeframe={t("whatsappAnalytics.kpis.outboundTotal", {
            count: fmtNumber(data.messages.outbound),
          })}
        />
        <StatCard
          icon={<CheckCheck className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.deliveryRate")}
          value={fmtPct(data.messages.deliveryRate)}
          timeframe={t("whatsappAnalytics.kpis.deliveredCount", {
            count: fmtNumber(data.messages.delivered),
          })}
          tone={data.messages.deliveryRate >= 95 ? "success" : "neutral"}
        />
        <StatCard
          icon={<MessageCircle className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.readRate")}
          value={fmtPct(data.messages.readRate)}
          timeframe={t("whatsappAnalytics.kpis.readCount", {
            count: fmtNumber(data.messages.read),
          })}
        />
        <StatCard
          icon={<XCircle className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.failed")}
          value={fmtNumber(data.messages.failed)}
          timeframe={fmtPct(data.messages.failureRate)}
          tone={data.messages.failureRate > 5 ? "danger" : "neutral"}
        />
        <StatCard
          icon={<Clock className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.avgFirstResponse")}
          value={fmtDuration(data.conversations.avgResponseSeconds)}
        />
        <StatCard
          icon={<Zap className="h-4.5 w-4.5" />}
          label={t("whatsappAnalytics.kpis.avgResolution")}
          value={fmtDuration(data.conversations.avgResolutionSeconds)}
          timeframe={t("whatsappAnalytics.kpis.resolvedPct", {
            pct: fmtPct(data.conversations.resolutionRate),
          })}
        />
      </div>

      <Tabs defaultValue="volume" className="space-y-4">
        <ScrollArea orientation="horizontal" type="hover" className="w-full">
          <TabsList className="w-max">
            <TabsTrigger value="volume">{t("whatsappAnalytics.tabs.volume")}</TabsTrigger>
            <TabsTrigger value="response">{t("whatsappAnalytics.tabs.response")}</TabsTrigger>
            <TabsTrigger value="peak">{t("whatsappAnalytics.tabs.peak")}</TabsTrigger>
            <TabsTrigger value="agents">{t("whatsappAnalytics.tabs.agents")}</TabsTrigger>
            <TabsTrigger value="insights">{t("whatsappAnalytics.tabs.insights")}</TabsTrigger>
          </TabsList>
        </ScrollArea>

        {/* VOLUME */}
        <TabsContent value="volume" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4" /> {t("whatsappAnalytics.volume.conversationVolume")}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.volume}>
                  <defs>
                    <linearGradient id="sentG" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_COLORS[0]} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={CHART_COLORS[0]} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="inG" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_COLORS[1]} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={CHART_COLORS[1]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="sent"
                    stroke={CHART_COLORS[0]}
                    fill="url(#sentG)"
                    strokeWidth={2}
                    name={t("whatsappAnalytics.series.sent")}
                  />
                  <Area
                    type="monotone"
                    dataKey="inbound"
                    stroke={CHART_COLORS[1]}
                    fill="url(#inG)"
                    strokeWidth={2}
                    name={t("whatsappAnalytics.series.inbound")}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("whatsappAnalytics.volume.deliveryBreakdown")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.volume}>
                    <CartesianGrid strokeOpacity={0.2} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="delivered"
                      name={t("whatsappAnalytics.series.delivered")}
                      stackId="a"
                      fill={CHART_COLORS[1]}
                    />
                    <Bar
                      dataKey="read"
                      name={t("whatsappAnalytics.series.read")}
                      stackId="a"
                      fill={CHART_COLORS[0]}
                    />
                    <Bar
                      dataKey="failed"
                      name={t("whatsappAnalytics.series.failed")}
                      stackId="a"
                      fill="hsl(var(--destructive))"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("whatsappAnalytics.volume.messageStatusSummary")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    {
                      key: "sent",
                      label: t("whatsappAnalytics.series.sent"),
                      value: data.messages.sent,
                      color: CHART_COLORS[0],
                    },
                    {
                      key: "delivered",
                      label: t("whatsappAnalytics.series.delivered"),
                      value: data.messages.delivered,
                      color: CHART_COLORS[1],
                    },
                    {
                      key: "read",
                      label: t("whatsappAnalytics.series.read"),
                      value: data.messages.read,
                      color: "hsl(142 71% 45%)",
                    },
                    {
                      key: "queued",
                      label: t("whatsappAnalytics.series.queued"),
                      value: data.messages.queued,
                      color: CHART_COLORS[4],
                    },
                    {
                      key: "failed",
                      label: t("whatsappAnalytics.series.failed"),
                      value: data.messages.failed,
                      color: "hsl(var(--destructive))",
                    },
                  ].map((row) => {
                    const total = Math.max(1, data.messages.outbound);
                    const pct = (row.value / total) * 100;
                    return (
                      <div key={row.key}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="font-medium">{row.label}</span>
                          <span className="text-muted-foreground">
                            {fmtNumber(row.value)} · {fmtPct(pct)}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-control bg-muted">
                          <div
                            className="h-full rounded-control transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: row.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* RESPONSE */}
        <TabsContent value="response" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard
              icon={<Clock className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.kpis.avgFirstResponse")}
              value={fmtDuration(data.conversations.avgResponseSeconds)}
            />
            <StatCard
              icon={<Zap className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.kpis.avgResolution")}
              value={fmtDuration(data.conversations.avgResolutionSeconds)}
            />
            <StatCard
              icon={<MessageSquare className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.response.avgConversation")}
              value={fmtDuration(data.conversations.avgDurationSeconds)}
            />
            <StatCard
              icon={<TrendingUp className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.response.resolutionRate")}
              value={fmtPct(data.conversations.resolutionRate)}
              timeframe={`${data.conversations.resolved}/${data.conversations.total}`}
              tone={data.conversations.resolutionRate >= 70 ? "success" : "neutral"}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("whatsappAnalytics.response.trendsTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.responseTrend}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v: number) =>
                      t("common.minutesShortValue", { value: v.toFixed(1) })
                    }
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="avgResponseMinutes"
                    stroke={CHART_COLORS[0]}
                    strokeWidth={2}
                    dot={false}
                    name={t("whatsappAnalytics.series.firstResponse")}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgResolutionMinutes"
                    stroke={CHART_COLORS[1]}
                    strokeWidth={2}
                    dot={false}
                    name={t("whatsappAnalytics.series.resolution")}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PEAK HOURS */}
        <TabsContent value="peak" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("whatsappAnalytics.peak.title")}</CardTitle>
            </CardHeader>
            <CardContent className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.peakHours}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}:00`} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip labelFormatter={(v) => `${v}:00`} />
                  <Legend />
                  <Bar
                    dataKey="messages"
                    name={t("whatsappAnalytics.series.messages")}
                    fill={CHART_COLORS[0]}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="conversations"
                    name={t("whatsappAnalytics.series.conversations")}
                    fill={CHART_COLORS[1]}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("whatsappAnalytics.peak.heatmapTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="mb-1 grid grid-cols-[40px_repeat(24,minmax(0,1fr))] gap-1 pl-1 text-xs text-muted-foreground">
                  <div />
                  {Array.from({ length: 24 }).map((_, h) => (
                    <div key={h} className="text-center">
                      {h}
                    </div>
                  ))}
                </div>
                {DAY_KEYS.map((dayKey, day) => (
                  <div
                    key={day}
                    className="mb-1 grid grid-cols-[40px_repeat(24,minmax(0,1fr))] items-center gap-1"
                  >
                    <div className="text-xs text-muted-foreground">{t(dayKey)}</div>
                    {Array.from({ length: 24 }).map((_, h) => {
                      const cell = data.peakDayHour.find((c) => c.day === day && c.hour === h);
                      const v = cell?.messages ?? 0;
                      return <HeatCell key={h} value={v} intensity={v / maxHeat} />;
                    })}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* AGENTS */}
        <TabsContent value="agents" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> {t("whatsappAnalytics.agents.title")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("whatsappAnalytics.columns.agent")}</TableHead>
                    <TableHead className="text-right">
                      {t("whatsappAnalytics.columns.conversations")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("whatsappAnalytics.columns.messages")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("whatsappAnalytics.columns.avgResponse")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("whatsappAnalytics.columns.resolved")}
                    </TableHead>
                    <TableHead>{t("whatsappAnalytics.columns.utilization")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.agents.map((a) => (
                    <TableRow key={a.userId}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell className="text-right">{a.conversations}</TableCell>
                      <TableCell className="text-right">{fmtNumber(a.messages)}</TableCell>
                      <TableCell className="text-right">
                        {a.avgResponseMinutes > 0
                          ? t("common.minutesShortValue", {
                              value: a.avgResponseMinutes.toFixed(1),
                            })
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-emerald-500">{a.resolved}</TableCell>
                      <TableCell className="min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-control bg-muted">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${a.utilization}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-xs text-muted-foreground">
                            {a.utilization.toFixed(0)}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.agents.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        {t("whatsappAnalytics.agents.empty")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* INSIGHTS */}
        <TabsContent value="insights" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard
              icon={<Smile className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.insights.avgCsat")}
              value={
                data.csat.avgScore > 0
                  ? t("whatsappAnalytics.insights.csatOutOf5", {
                      score: data.csat.avgScore.toFixed(1),
                    })
                  : "—"
              }
              timeframe={t("whatsappAnalytics.insights.analyzedCount", {
                count: data.csat.sampled,
              })}
              tone={data.csat.avgScore >= 4 ? "success" : "neutral"}
            />
            <StatCard
              icon={<Smile className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.sentiment.positive")}
              value={fmtNumber(data.csat.positive)}
              tone="success"
            />
            <StatCard
              icon={<Activity className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.sentiment.neutral")}
              value={fmtNumber(data.csat.neutral)}
            />
            <StatCard
              icon={<XCircle className="h-4.5 w-4.5" />}
              label={t("whatsappAnalytics.sentiment.negative")}
              value={fmtNumber(data.csat.negative)}
              tone="danger"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("whatsappAnalytics.insights.sentimentDistribution")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                {data.csat.sampled === 0 ? (
                  <p className="flex h-full items-center justify-center text-base text-muted-foreground">
                    {t("whatsappAnalytics.insights.noSentiment")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip formatter={(v: number) => fmtNumber(v)} />
                      <Pie
                        data={sentimentData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={50}
                        outerRadius={100}
                        paddingAngle={2}
                      >
                        {sentimentData.map((s, i) => (
                          <Cell key={i} fill={s.color} />
                        ))}
                      </Pie>
                      <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("whatsappAnalytics.insights.categoriesTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("whatsappAnalytics.columns.category")}</TableHead>
                      <TableHead className="text-right">
                        {t("whatsappAnalytics.columns.count")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("whatsappAnalytics.columns.sentiment")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.categories.map((c) => (
                      <TableRow key={c.category}>
                        <TableCell className="font-medium">{c.category}</TableCell>
                        <TableCell className="text-right">{c.count}</TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant={
                              c.avgSentiment > 0.2
                                ? "default"
                                : c.avgSentiment < -0.2
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {c.avgSentiment.toFixed(2)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    {data.categories.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          {t("whatsappAnalytics.insights.noCategories")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("whatsappAnalytics.insights.topIssues")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {data.topIssues.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("whatsappAnalytics.insights.noIssues")}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {data.topIssues.map((issue) => (
                      <Badge
                        key={issue.topic}
                        variant="secondary"
                        className="text-xs"
                        style={{
                          fontSize: `${Math.min(1.1, 0.75 + issue.count / 40)}rem`,
                        }}
                      >
                        {issue.topic}
                        <span className="ml-1 text-muted-foreground">{issue.count}</span>
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

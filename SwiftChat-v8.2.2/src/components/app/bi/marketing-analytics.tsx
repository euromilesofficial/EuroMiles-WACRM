import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trans, useTranslation } from "react-i18next";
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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Send,
  CheckCircle2,
  Eye,
  MessageCircle,
  MousePointerClick,
  Target,
  UserMinus,
  Users,
  TrendingUp,
  DollarSign,
  Trophy,
  Loader2,
  Percent,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiTile } from "@/components/ui/pro-patterns";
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
import { getMarketingAnalytics } from "@/lib/bi/marketing.functions";
import { useCurrencyFormatter } from "@/hooks/use-currency";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 173 58% 39%))",
  "hsl(var(--chart-3, 197 37% 24%))",
  "hsl(var(--chart-4, 43 74% 66%))",
  "hsl(var(--chart-5, 27 87% 67%))",
  "hsl(var(--destructive))",
];

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

const CAMPAIGN_STATUS_KEYS = {
  draft: "marketingAnalytics.campaignStatus.draft",
  scheduled: "marketingAnalytics.campaignStatus.scheduled",
  sending: "marketingAnalytics.campaignStatus.sending",
  sent: "marketingAnalytics.campaignStatus.sent",
  completed: "marketingAnalytics.campaignStatus.completed",
  paused: "marketingAnalytics.campaignStatus.paused",
  failed: "marketingAnalytics.campaignStatus.failed",
  cancelled: "marketingAnalytics.campaignStatus.cancelled",
} as const;

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "success" | "warning" | "destructive";
}) {
  const toneClass =
    tone === "success"
      ? "text-emerald-500"
      : tone === "warning"
        ? "text-amber-500"
        : tone === "destructive"
          ? "text-destructive"
          : "text-primary";
  return (
    <KpiTile
      label={label}
      value={<span className="block truncate">{value}</span>}
      hint={hint}
      icon={<Icon className={`h-5 w-5 ${toneClass}`} />}
      tone={
        tone === "success"
          ? "emerald"
          : tone === "warning"
            ? "amber"
            : tone === "destructive"
              ? "rose"
              : "brand"
      }
    />
  );
}

export function MarketingAnalytics({ workspaceId }: { workspaceId: string }) {
  const { t: tr, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtNum = (n: number) => new Intl.NumberFormat(locale).format(Math.round(n));
  // Campaign revenue and spend are the tenant's own money, not dollars.
  const fmtCur = useCurrencyFormatter({ maximumFractionDigits: 0 });
  const [days, setDays] = useState(30);
  const call = useServerFn(getMarketingAnalytics);
  const { data, isLoading } = useQuery({
    queryKey: ["bi.marketing", workspaceId, days],
    enabled: !!workspaceId,
    queryFn: () => call({ data: { workspaceId, days } }),
    staleTime: 60_000,
  });

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const t = data.totals;
  const campaignStatusLabel = (status: string) =>
    status in CAMPAIGN_STATUS_KEYS
      ? tr(CAMPAIGN_STATUS_KEYS[status as keyof typeof CAMPAIGN_STATUS_KEYS])
      : status;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold">{tr("marketingAnalytics.title")}</h2>
          <p className="text-base text-muted-foreground">
            {tr("marketingAnalytics.subtitle", { days })}
          </p>
        </div>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="h-9 w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">{tr("ranges.last7d")}</SelectItem>
            <SelectItem value="30">{tr("ranges.last30d")}</SelectItem>
            <SelectItem value="60">{tr("ranges.last60d")}</SelectItem>
            <SelectItem value="90">{tr("ranges.last90d")}</SelectItem>
            <SelectItem value="180">{tr("ranges.last6m")}</SelectItem>
            <SelectItem value="365">{tr("ranges.last12m")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <KpiCard
          icon={Send}
          label={tr("marketingAnalytics.kpis.sent")}
          value={fmtNum(t.sent)}
          hint={tr("marketingAnalytics.kpis.campaignsCount", { count: t.campaigns })}
        />
        <KpiCard
          icon={CheckCircle2}
          label={tr("marketingAnalytics.kpis.delivered")}
          value={fmtPct(t.deliveryRate)}
          hint={fmtNum(t.delivered)}
          tone="success"
        />
        <KpiCard
          icon={Eye}
          label={tr("marketingAnalytics.kpis.readRate")}
          value={fmtPct(t.readRate)}
          hint={fmtNum(t.read)}
        />
        <KpiCard
          icon={MessageCircle}
          label={tr("marketingAnalytics.kpis.responseRate")}
          value={fmtPct(t.responseRate)}
          hint={fmtNum(t.replied)}
        />
        <KpiCard
          icon={MousePointerClick}
          label={tr("marketingAnalytics.kpis.clickRate")}
          value={fmtPct(t.clickRate)}
          hint={fmtNum(t.clicked)}
        />
        <KpiCard
          icon={Target}
          label={tr("marketingAnalytics.kpis.conversion")}
          value={fmtPct(t.conversionRate)}
          tone="success"
        />
        <KpiCard
          icon={UserMinus}
          label={tr("marketingAnalytics.kpis.optOutRate")}
          value={fmtPct(t.optOutRate)}
          hint={fmtNum(t.optedOut)}
          tone={t.optOutRate > 2 ? "warning" : "default"}
        />
      </div>

      <Tabs defaultValue="performance" className="w-full">
        <ScrollArea orientation="horizontal" type="hover" className="w-full">
          <TabsList className="w-max">
            <TabsTrigger value="performance">
              {tr("marketingAnalytics.tabs.performance")}
            </TabsTrigger>
            <TabsTrigger value="audience">{tr("marketingAnalytics.tabs.audience")}</TabsTrigger>
            <TabsTrigger value="revenue">{tr("marketingAnalytics.tabs.revenue")}</TabsTrigger>
            <TabsTrigger value="templates">{tr("marketingAnalytics.tabs.templates")}</TabsTrigger>
            <TabsTrigger value="segments">{tr("marketingAnalytics.tabs.segments")}</TabsTrigger>
            <TabsTrigger value="ab">{tr("marketingAnalytics.tabs.ab")}</TabsTrigger>
          </TabsList>
        </ScrollArea>

        {/* PERFORMANCE */}
        <TabsContent value="performance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.performance.deliveryTrendTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={data.performanceTrend}>
                  <defs>
                    {(["sent", "delivered", "read", "replied"] as const).map((k, i) => (
                      <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COLORS[i]} stopOpacity={0.5} />
                        <stop offset="95%" stopColor={COLORS[i]} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="sent"
                    stroke={COLORS[0]}
                    fill="url(#g-sent)"
                    name={tr("marketingAnalytics.series.sent")}
                  />
                  <Area
                    type="monotone"
                    dataKey="delivered"
                    stroke={COLORS[1]}
                    fill="url(#g-delivered)"
                    name={tr("marketingAnalytics.series.delivered")}
                  />
                  <Area
                    type="monotone"
                    dataKey="read"
                    stroke={COLORS[2]}
                    fill="url(#g-read)"
                    name={tr("marketingAnalytics.series.read")}
                  />
                  <Area
                    type="monotone"
                    dataKey="replied"
                    stroke={COLORS[3]}
                    fill="url(#g-replied)"
                    name={tr("marketingAnalytics.series.replied")}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.performance.ratesTrendTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={data.rateTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(v) => `${v.toFixed(0)}%`}
                  />
                  <Tooltip
                    formatter={(v: number) => `${v.toFixed(1)}%`}
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="deliveryRate"
                    stroke={COLORS[1]}
                    name={tr("marketingAnalytics.series.delivery")}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="readRate"
                    stroke={COLORS[2]}
                    name={tr("marketingAnalytics.series.read")}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="responseRate"
                    stroke={COLORS[3]}
                    name={tr("marketingAnalytics.series.response")}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="clickRate"
                    stroke={COLORS[4]}
                    name={tr("marketingAnalytics.series.click")}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="optOutRate"
                    stroke={COLORS[5]}
                    name={tr("marketingAnalytics.series.optOut")}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-4 w-4" />{" "}
                {tr("marketingAnalytics.performance.topCampaignsTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("marketingAnalytics.columns.campaign")}</TableHead>
                    <TableHead>{tr("marketingAnalytics.columns.status")}</TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.sent")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.delivered")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.readPct")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.responsePct")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.clickPct")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.optOutPct")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topCampaigns.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        {tr("marketingAnalytics.performance.noCampaigns")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.topCampaigns.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{campaignStatusLabel(c.status)}</Badge>
                        </TableCell>
                        <TableCell className="text-right ">{fmtNum(c.sent)}</TableCell>
                        <TableCell className="text-right ">{fmtNum(c.delivered)}</TableCell>
                        <TableCell className="text-right ">{fmtPct(c.readRate)}</TableCell>
                        <TableCell className="text-right ">{fmtPct(c.responseRate)}</TableCell>
                        <TableCell className="text-right ">{fmtPct(c.clickRate)}</TableCell>
                        <TableCell className="text-right ">{fmtPct(c.optOutRate)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* AUDIENCE */}
        <TabsContent value="audience" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard
              icon={Users}
              label={tr("marketingAnalytics.audience.activeSubscribers")}
              value={fmtNum(data.audienceTotals.activeSubscribers)}
            />
            <KpiCard
              icon={TrendingUp}
              label={tr("marketingAnalytics.audience.optedIn")}
              value={fmtNum(data.audienceTotals.optedInPeriod)}
              tone="success"
            />
            <KpiCard
              icon={UserMinus}
              label={tr("marketingAnalytics.audience.optedOut")}
              value={fmtNum(data.audienceTotals.optedOutPeriod)}
              tone="warning"
            />
            <KpiCard
              icon={Percent}
              label={tr("marketingAnalytics.audience.netGrowth")}
              value={fmtPct(data.audienceTotals.growthRate)}
              hint={`${data.audienceTotals.netGrowth >= 0 ? "+" : ""}${fmtNum(data.audienceTotals.netGrowth)}`}
              tone={data.audienceTotals.netGrowth >= 0 ? "success" : "destructive"}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.audience.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={data.audienceGrowth}>
                  <defs>
                    <linearGradient id="g-cum" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[0]} stopOpacity={0.5} />
                      <stop offset="95%" stopColor={COLORS[0]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="cumulative"
                    stroke={COLORS[0]}
                    fill="url(#g-cum)"
                    name={tr("marketingAnalytics.series.cumulativeNet")}
                  />
                  <Bar
                    dataKey="optedIn"
                    fill={COLORS[1]}
                    name={tr("marketingAnalytics.series.optIn")}
                  />
                  <Bar
                    dataKey="optedOut"
                    fill={COLORS[5]}
                    name={tr("marketingAnalytics.series.optOut")}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* REVENUE */}
        <TabsContent value="revenue" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard
              icon={DollarSign}
              label={tr("marketingAnalytics.revenue.revenue")}
              value={fmtCur(t.revenue)}
              tone="success"
            />
            <KpiCard
              icon={DollarSign}
              label={tr("marketingAnalytics.revenue.spend")}
              value={fmtCur(t.cost)}
            />
            <KpiCard
              icon={TrendingUp}
              label={tr("marketingAnalytics.revenue.roi")}
              value={t.cost > 0 ? fmtPct(t.roi) : "—"}
              tone={t.roi >= 0 ? "success" : "destructive"}
            />
            <KpiCard
              icon={Target}
              label={tr("marketingAnalytics.revenue.conversions")}
              value={fmtNum(t.replied + t.clicked)}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.revenue.byCampaignTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.campaignRevenue.every((c) => c.revenue === 0 && c.cost === 0) ? (
                <p className="text-base text-muted-foreground">
                  <Trans
                    t={tr}
                    i18nKey="marketingAnalytics.revenue.noAttribution"
                    components={{ code1: <code />, code2: <code /> }}
                  />
                </p>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={data.campaignRevenue} layout="vertical" margin={{ left: 100 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      type="number"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickFormatter={(v) => fmtCur(v as number)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      width={140}
                    />
                    <Tooltip
                      formatter={(v: number) => fmtCur(v)}
                      contentStyle={{
                        background: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                      }}
                    />
                    <Legend />
                    <Bar
                      dataKey="revenue"
                      fill={COLORS[1]}
                      name={tr("marketingAnalytics.series.revenue")}
                      radius={[0, 4, 4, 0]}
                    />
                    <Bar
                      dataKey="cost"
                      fill={COLORS[5]}
                      name={tr("marketingAnalytics.series.spend")}
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.revenue.roiLeaderboardTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("marketingAnalytics.columns.campaign")}</TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.revenue")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.spend")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.conversions")}
                    </TableHead>
                    <TableHead className="text-right">
                      {tr("marketingAnalytics.columns.roi")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.campaignRevenue.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        {tr("marketingAnalytics.revenue.noCampaigns")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.campaignRevenue.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell className="text-right ">{fmtCur(c.revenue)}</TableCell>
                        <TableCell className="text-right ">{fmtCur(c.cost)}</TableCell>
                        <TableCell className="text-right ">{fmtNum(c.conversions)}</TableCell>
                        <TableCell className="text-right ">
                          <Badge variant={c.roi >= 0 ? "default" : "destructive"}>
                            {c.cost > 0 ? fmtPct(c.roi) : "—"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TEMPLATES */}
        <TabsContent value="templates" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.templates.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.templates.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  {tr("marketingAnalytics.templates.empty")}
                </p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={data.templates.slice(0, 10)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="name"
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        interval={0}
                        angle={-20}
                        height={60}
                        textAnchor="end"
                      />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickFormatter={(v) => `${v.toFixed(0)}%`}
                      />
                      <Tooltip
                        formatter={(v: number) => `${v.toFixed(1)}%`}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="readRate"
                        fill={COLORS[2]}
                        name={tr("marketingAnalytics.series.readRate")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="responseRate"
                        fill={COLORS[3]}
                        name={tr("marketingAnalytics.series.responseRate")}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{tr("marketingAnalytics.columns.template")}</TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.campaigns")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.delivered")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.readPct")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.responsePct")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.templates.map((t2) => (
                        <TableRow key={t2.id}>
                          <TableCell className="font-medium">{t2.name}</TableCell>
                          <TableCell className="text-right ">{t2.campaigns}</TableCell>
                          <TableCell className="text-right ">{fmtNum(t2.delivered)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(t2.readRate)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(t2.responseRate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SEGMENTS */}
        <TabsContent value="segments" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{tr("marketingAnalytics.segments.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.segments.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  {tr("marketingAnalytics.segments.empty")}
                </p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={data.segments.slice(0, 10)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="name"
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        interval={0}
                        angle={-20}
                        height={60}
                        textAnchor="end"
                      />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickFormatter={(v) => `${v.toFixed(0)}%`}
                      />
                      <Tooltip
                        formatter={(v: number) => `${v.toFixed(1)}%`}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="readRate"
                        fill={COLORS[2]}
                        name={tr("marketingAnalytics.series.readRate")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="responseRate"
                        fill={COLORS[3]}
                        name={tr("marketingAnalytics.series.responseRate")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="conversionRate"
                        fill={COLORS[1]}
                        name={tr("marketingAnalytics.series.conversionRate")}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{tr("marketingAnalytics.columns.segmentList")}</TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.campaigns")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.delivered")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.readPct")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.responsePct")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.conversionPct")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.segments.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-right ">{s.campaigns}</TableCell>
                          <TableCell className="text-right ">{fmtNum(s.delivered)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(s.readRate)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(s.responseRate)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(s.conversionRate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* A/B TESTING */}
        <TabsContent value="ab" className="space-y-4">
          {data.abTests.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-base text-muted-foreground">
                {tr("marketingAnalytics.ab.empty")}
              </CardContent>
            </Card>
          ) : (
            data.abTests.map((test) => (
              <Card key={test.campaignId}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="truncate">{test.campaignName}</span>
                    {test.winnerId ? (
                      <Badge className="gap-1">
                        <Trophy className="h-3 w-3" />{" "}
                        {tr("marketingAnalytics.ab.winnerSelected", { lift: fmtPct(test.lift) })}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{tr("marketingAnalytics.ab.running")}</Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={test.variants}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickFormatter={(v) => `${v.toFixed(0)}%`}
                      />
                      <Tooltip
                        formatter={(v: number) => `${v.toFixed(1)}%`}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="readRate"
                        name={tr("marketingAnalytics.series.readRate")}
                        radius={[4, 4, 0, 0]}
                      >
                        {test.variants.map((v, i) => (
                          <Cell
                            key={v.id}
                            fill={v.isWinner ? COLORS[1] : COLORS[i % COLORS.length]}
                          />
                        ))}
                      </Bar>
                      <Bar
                        dataKey="responseRate"
                        name={tr("marketingAnalytics.series.responseRate")}
                        fill={COLORS[3]}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="clickRate"
                        name={tr("marketingAnalytics.series.clickRate")}
                        fill={COLORS[4]}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{tr("marketingAnalytics.columns.variant")}</TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.weight")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.sent")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.readPct")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.responsePct")}
                        </TableHead>
                        <TableHead className="text-right">
                          {tr("marketingAnalytics.columns.clickPct")}
                        </TableHead>
                        <TableHead>{tr("marketingAnalytics.columns.result")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {test.variants.map((v) => (
                        <TableRow key={v.id}>
                          <TableCell className="font-medium">{v.name}</TableCell>
                          <TableCell className="text-right ">{v.weight}%</TableCell>
                          <TableCell className="text-right ">{fmtNum(v.sent)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(v.readRate)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(v.responseRate)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(v.clickRate)}</TableCell>
                          <TableCell>
                            {v.isWinner ? (
                              <Badge className="gap-1">
                                <Trophy className="h-3 w-3" /> {tr("marketingAnalytics.ab.winner")}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

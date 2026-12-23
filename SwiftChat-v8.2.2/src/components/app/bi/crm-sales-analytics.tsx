import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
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
import {
  TrendingUp,
  Target,
  DollarSign,
  Users,
  Activity,
  Percent,
  Timer,
  Award,
  Trophy,
  XCircle,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard, type StatCardTone } from "@/shared/components/stat-card";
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
import { getCrmSalesAnalytics } from "@/lib/bi/crm-sales.functions";
import { useCurrencyFormatter } from "@/hooks/use-currency";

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

export function CrmSalesAnalytics({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtNumber = (n: number) => new Intl.NumberFormat(locale).format(Math.round(n));
  const fmtDays = (n: number) => t("common.daysShortValue", { value: n.toFixed(1) });
  // Pipeline, LTV and CAC are tenant-level aggregates, so they render in the
  // tenant's currency rather than a hardcoded USD.
  const fmtCurrency = useCurrencyFormatter({ maximumFractionDigits: 0 });
  const [days, setDays] = useState(90);
  const fn = useServerFn(getCrmSalesAnalytics);
  const { data, isLoading, error } = useQuery({
    queryKey: ["bi.crm-sales", workspaceId, days],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId, days } }),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const funnelData = useMemo(
    () =>
      (data?.funnel ?? [])
        .filter((f) => f.deals > 0)
        .sort((a, b) => a.position - b.position)
        .map((f, i) => ({ ...f, fill: CHART_COLORS[i % CHART_COLORS.length] })),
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
          {t("crmSalesAnalytics.loadError")}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("crmSalesAnalytics.title")}</h2>
          <p className="text-base text-muted-foreground">
            {t("crmSalesAnalytics.subtitle", { days })}
          </p>
        </div>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">{t("ranges.last7d")}</SelectItem>
            <SelectItem value="30">{t("ranges.last30d")}</SelectItem>
            <SelectItem value="90">{t("ranges.last90d")}</SelectItem>
            <SelectItem value="180">{t("ranges.last6m")}</SelectItem>
            <SelectItem value="365">{t("ranges.last12m")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPI strip */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <StatCard
          icon={<DollarSign className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.pipelineValue")}
          value={fmtCurrency(data.pipeline.totalValue)}
          timeframe={t("crmSalesAnalytics.kpis.weightedAmount", {
            amount: fmtCurrency(data.pipeline.weightedValue),
          })}
        />
        <StatCard
          icon={<Trophy className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.revenueWon")}
          value={fmtCurrency(data.winLoss.wonValue)}
          tone="success"
          timeframe={t("crmSalesAnalytics.kpis.dealsCount", { count: data.winLoss.won })}
        />
        <StatCard
          icon={<Percent className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.winRate")}
          value={fmtPct(data.winLoss.winRate)}
          timeframe={t("crmSalesAnalytics.kpis.wonLostSummary", {
            won: data.winLoss.won,
            lost: data.winLoss.lost,
          })}
        />
        <StatCard
          icon={<Target className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.avgDealSize")}
          value={fmtCurrency(data.pipeline.avgDealSize)}
          timeframe=""
        />
        <StatCard
          icon={<Timer className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.salesCycle")}
          value={fmtDays(data.winLoss.avgSalesCycleDays)}
          timeframe={t("crmSalesAnalytics.kpis.velocityPerStage", {
            duration: fmtDays(data.pipeline.avgVelocityDays),
          })}
        />
        <StatCard
          icon={<Users className="h-4.5 w-4.5" />}
          label={t("crmSalesAnalytics.kpis.customerLtv")}
          value={fmtCurrency(data.ltv.avgLtv)}
          timeframe={t("crmSalesAnalytics.kpis.customersCount", { count: data.ltv.totalCustomers })}
        />
      </div>

      <Tabs defaultValue="pipeline" className="space-y-4">
        <ScrollArea orientation="horizontal" type="hover" className="w-full">
          <TabsList className="w-max">
            <TabsTrigger value="pipeline">{t("crmSalesAnalytics.tabs.pipeline")}</TabsTrigger>
            <TabsTrigger value="leads">{t("crmSalesAnalytics.tabs.leads")}</TabsTrigger>
            <TabsTrigger value="performance">{t("crmSalesAnalytics.tabs.performance")}</TabsTrigger>
            <TabsTrigger value="revenue">{t("crmSalesAnalytics.tabs.revenue")}</TabsTrigger>
            <TabsTrigger value="forecast">{t("crmSalesAnalytics.tabs.forecast")}</TabsTrigger>
          </TabsList>
        </ScrollArea>

        {/* PIPELINE & FUNNEL */}
        <TabsContent value="pipeline" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4" /> {t("crmSalesAnalytics.pipeline.salesFunnel")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[320px]">
                {funnelData.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-base text-muted-foreground">
                    {t("crmSalesAnalytics.pipeline.empty")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <FunnelChart>
                      <Tooltip
                        formatter={(value: number, name: string) =>
                          name === "value" ? fmtCurrency(value) : fmtNumber(value)
                        }
                      />
                      <Funnel dataKey="deals" data={funnelData} isAnimationActive>
                        <LabelList
                          position="right"
                          dataKey="stage"
                          className="fill-foreground text-xs"
                          stroke="none"
                        />
                        <LabelList
                          position="center"
                          dataKey="deals"
                          className="fill-primary-foreground text-xs font-semibold"
                          stroke="none"
                        />
                      </Funnel>
                    </FunnelChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("crmSalesAnalytics.pipeline.valueByStage")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnelData} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid horizontal={false} strokeOpacity={0.2} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => fmtCurrency(v as number)}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis dataKey="stage" type="category" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                    <Bar
                      dataKey="value"
                      name={t("crmSalesAnalytics.series.value")}
                      radius={[0, 4, 4, 0]}
                    >
                      {funnelData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <StatCard
              icon={<Activity className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.kpis.openDeals")}
              value={fmtNumber(data.pipeline.openDeals)}
              timeframe=""
            />
            <StatCard
              icon={<TrendingUp className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.kpis.weightedPipeline")}
              value={fmtCurrency(data.pipeline.weightedValue)}
              timeframe=""
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.kpis.avgStageVelocity")}
              value={fmtDays(data.pipeline.avgVelocityDays)}
              timeframe=""
            />
            <StatCard
              icon={<XCircle className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.kpis.stagnantDeals")}
              value={fmtNumber(data.pipeline.stagnantDeals)}
              tone={data.pipeline.stagnantDeals > 0 ? "danger" : "neutral"}
              timeframe={t("crmSalesAnalytics.kpis.idleOver30d")}
            />
          </div>
        </TabsContent>

        {/* LEADS */}
        <TabsContent value="leads" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard
              icon={<Users className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.leads.totalLeads")}
              value={fmtNumber(data.leadConversion.total)}
              timeframe=""
            />
            <StatCard
              icon={<Target className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.leads.qualificationRate")}
              value={fmtPct(data.leadConversion.qualificationRate)}
              timeframe={t("crmSalesAnalytics.leads.qualifiedCount", {
                count: data.leadConversion.qualified,
              })}
            />
            <StatCard
              icon={<Trophy className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.leads.conversionRate")}
              value={fmtPct(data.leadConversion.conversionRate)}
              tone="success"
              timeframe={t("crmSalesAnalytics.leads.convertedCount", {
                count: data.leadConversion.converted,
              })}
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.leads.avgTimeToConvert")}
              value={fmtDays(data.leadConversion.avgDaysToConvert)}
              timeframe=""
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="text-base">
                  {t("crmSalesAnalytics.leads.leadSources")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.leadSources}>
                      <CartesianGrid strokeOpacity={0.2} vertical={false} />
                      <XAxis dataKey="source" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="total"
                        name={t("crmSalesAnalytics.series.leads")}
                        fill={CHART_COLORS[0]}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="converted"
                        name={t("crmSalesAnalytics.series.converted")}
                        fill={CHART_COLORS[1]}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">
                  {t("crmSalesAnalytics.leads.sourcePerformance")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("crmSalesAnalytics.columns.source")}</TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.leads")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.convRate")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.leadSources.slice(0, 8).map((s) => (
                      <TableRow key={s.source}>
                        <TableCell className="font-medium">{s.source}</TableCell>
                        <TableCell className="text-right">{fmtNumber(s.total)}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant={s.conversionRate > 20 ? "default" : "secondary"}>
                            {fmtPct(s.conversionRate)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    {data.leadSources.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          {t("crmSalesAnalytics.leads.noLeads")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* PERFORMANCE */}
        <TabsContent value="performance" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="h-4 w-4" /> {t("crmSalesAnalytics.performance.topSalesAgents")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("crmSalesAnalytics.columns.agent")}</TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.won")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.lost")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.open")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.winPct")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("crmSalesAnalytics.columns.revenue")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.agents.map((a) => (
                      <TableRow key={a.ownerId}>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell className="text-right text-emerald-500">{a.won}</TableCell>
                        <TableCell className="text-right text-destructive">{a.lost}</TableCell>
                        <TableCell className="text-right">{a.open}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant={a.winRate >= 50 ? "default" : "secondary"}>
                            {fmtPct(a.winRate)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {fmtCurrency(a.revenue)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {data.agents.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground">
                          {t("crmSalesAnalytics.performance.noAgentActivity")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <XCircle className="h-4 w-4" /> {t("crmSalesAnalytics.performance.lossReasons")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[300px]">
                {data.lossReasons.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-base text-muted-foreground">
                    {t("crmSalesAnalytics.performance.noLostDeals")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip formatter={(v: number) => fmtNumber(v)} />
                      <Pie
                        data={data.lossReasons}
                        dataKey="count"
                        nameKey="reason"
                        outerRadius={100}
                        innerRadius={50}
                        paddingAngle={2}
                      >
                        {data.lossReasons.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Legend
                        verticalAlign="bottom"
                        wrapperStyle={{ fontSize: 11 }}
                        formatter={(v) => v}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* REVENUE */}
        <TabsContent value="revenue" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard
              icon={<DollarSign className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.revenue.totalRevenue")}
              value={fmtCurrency(data.ltv.totalRevenue)}
              tone="success"
              timeframe=""
            />
            <StatCard
              icon={<Users className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.revenue.payingCustomers")}
              value={fmtNumber(data.ltv.totalCustomers)}
              timeframe=""
            />
            <StatCard
              icon={<TrendingUp className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.kpis.customerLtv")}
              value={fmtCurrency(data.ltv.avgLtv)}
              timeframe=""
            />
            <StatCard
              icon={<Target className="h-4.5 w-4.5" />}
              label={t("crmSalesAnalytics.revenue.estCac")}
              value={fmtCurrency(data.cac.estimatedCac)}
              timeframe={t("crmSalesAnalytics.revenue.spendAmount", {
                amount: fmtCurrency(data.cac.totalSpend),
              })}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("crmSalesAnalytics.revenue.revenueTrend")}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.revenueTrend}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v as number)} />
                  <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    name={t("crmSalesAnalytics.series.revenue")}
                    stroke={CHART_COLORS[0]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {data.dealSizeTrend.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("crmSalesAnalytics.revenue.avgDealSizeTrend")}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dealSizeTrend}>
                    <CartesianGrid strokeOpacity={0.2} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => fmtCurrency(v as number)}
                    />
                    <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                    <Bar
                      dataKey="avg"
                      name={t("crmSalesAnalytics.series.avgDealSize")}
                      fill={CHART_COLORS[1]}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* FORECAST */}
        <TabsContent value="forecast" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4" /> {t("crmSalesAnalytics.forecast.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.forecast}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v as number)} />
                  <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                  <Legend />
                  <Bar
                    dataKey="projected"
                    name={t("crmSalesAnalytics.series.projectedPipeline")}
                    fill={CHART_COLORS[2]}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="weightedPipeline"
                    name={t("crmSalesAnalytics.series.weightedProbability")}
                    fill={CHART_COLORS[0]}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("crmSalesAnalytics.forecast.detailsTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("crmSalesAnalytics.columns.month")}</TableHead>
                    <TableHead className="text-right">
                      {t("crmSalesAnalytics.columns.projected")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("crmSalesAnalytics.columns.weightedProbability")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("crmSalesAnalytics.columns.confidence")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.forecast.map((f) => {
                    const conf = f.projected > 0 ? (f.weightedPipeline / f.projected) * 100 : 0;
                    return (
                      <TableRow key={f.month}>
                        <TableCell className="font-medium">{f.month}</TableCell>
                        <TableCell className="text-right">{fmtCurrency(f.projected)}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {fmtCurrency(f.weightedPipeline)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={conf >= 60 ? "default" : "secondary"}>
                            {fmtPct(conf)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  Sparkles,
  Coins,
  Zap,
  CheckCircle2,
  XCircle,
  Timer,
  Activity,
  DollarSign,
  Cpu,
  Workflow,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAiAutomationAnalytics } from "@/lib/bi/ai-automation.functions";
import { StatCard } from "@/shared/components/stat-card";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 173 58% 39%))",
  "hsl(var(--chart-3, 197 37% 24%))",
  "hsl(var(--chart-4, 43 74% 66%))",
  "hsl(var(--chart-5, 27 87% 67%))",
  "hsl(var(--destructive))",
];

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

/** Adapts a plain numeric delta into the shared StatCard's {value, direction, goodWhen} shape. */
function toDelta(
  value: number | null | undefined,
  suffix = "%",
  invert = false,
): { value: string; direction: "up" | "down" | "flat"; goodWhen?: "up" | "down" } | undefined {
  if (value == null || !isFinite(value)) return undefined;
  const direction: "up" | "down" = value >= 0 ? "up" : "down";
  return {
    value: `${value >= 0 ? "+" : ""}${value.toFixed(1)}${suffix}`,
    direction,
    goodWhen: invert ? "down" : "up",
  };
}

export function AiAutomationAnalytics({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fmtNum = (n: number) => new Intl.NumberFormat(locale).format(Math.round(n));
  const fmtCurrency = (n: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: n < 1 ? 4 : 2,
    }).format(n);
  const fmtDuration = (ms: number) =>
    ms < 1000
      ? t("common.durationShort.milliseconds", { value: Math.round(ms) })
      : t("common.durationShort.seconds", { value: (ms / 1000).toFixed(1) });
  const fmtHours = (secs: number) => {
    const h = secs / 3600;
    if (h >= 1) return t("common.durationShort.hours", { value: h.toFixed(1) });
    return t("common.durationShort.minutes", { value: Math.round(secs / 60) });
  };
  const [days, setDays] = useState(30);
  const [compare, setCompare] = useState(true);
  const call = useServerFn(getAiAutomationAnalytics);
  const { data, isLoading } = useQuery({
    queryKey: ["bi.ai-automation", workspaceId, days, compare],
    enabled: !!workspaceId,
    queryFn: () => call({ data: { workspaceId, days, compare } }),
    staleTime: 60_000,
  });

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const ai = data.ai;
  const wf = data.workflow;
  const hourlyAssumption = fmtCurrency(40);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold">{t("aiAutomationAnalytics.title")}</h2>
          <p className="text-base text-muted-foreground">
            {t("aiAutomationAnalytics.subtitle")}
            {data.compareRange ? ` ${t("aiAutomationAnalytics.comparedPrevious")}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="cmp" checked={compare} onCheckedChange={setCompare} />
            <Label htmlFor="cmp" className="text-base">
              {t("aiAutomationAnalytics.compareVsPrevious")}
            </Label>
          </div>
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="h-9 w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">{t("ranges.last7d")}</SelectItem>
              <SelectItem value="14">{t("ranges.last14d")}</SelectItem>
              <SelectItem value="30">{t("ranges.last30d")}</SelectItem>
              <SelectItem value="60">{t("ranges.last60d")}</SelectItem>
              <SelectItem value="90">{t("ranges.last90d")}</SelectItem>
              <SelectItem value="180">{t("ranges.last6m")}</SelectItem>
              <SelectItem value="365">{t("ranges.last12m")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs defaultValue="ai" className="w-full">
        <ScrollArea orientation="horizontal" type="hover" className="w-full">
          <TabsList className="w-max">
            <TabsTrigger value="ai">
              <Sparkles className="h-4 w-4 " /> {t("aiAutomationAnalytics.tabs.ai")}
            </TabsTrigger>
            <TabsTrigger value="workflow">
              <Workflow className="h-4 w-4 " /> {t("aiAutomationAnalytics.tabs.workflow")}
            </TabsTrigger>
            <TabsTrigger value="savings">
              <Timer className="h-4 w-4 " /> {t("aiAutomationAnalytics.tabs.savings")}
            </TabsTrigger>
          </TabsList>
        </ScrollArea>

        {/* AI TAB */}
        <TabsContent value="ai" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <StatCard
              icon={<Sparkles className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.requests")}
              value={fmtNum(ai.totals.requests)}
              delta={toDelta(ai.delta?.requests)}
              timeframe=""
            />
            <StatCard
              icon={<Cpu className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.totalTokens")}
              value={fmtNum(ai.totals.totalTokens)}
              delta={toDelta(ai.delta?.totalTokens)}
              timeframe={t("aiAutomationAnalytics.kpis.inOutTokens", {
                in: fmtNum(ai.totals.promptTokens),
                out: fmtNum(ai.totals.completionTokens),
              })}
            />
            <StatCard
              icon={<DollarSign className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.cost")}
              value={fmtCurrency(ai.totals.costUsd)}
              delta={toDelta(ai.delta?.costUsd, "%", true)}
              timeframe=""
            />
            <StatCard
              icon={<CheckCircle2 className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.acceptance")}
              value={fmtPct(ai.totals.acceptanceRate)}
              delta={toDelta(ai.delta?.acceptanceRate, t("aiAutomationAnalytics.ppUnit"))}
              tone="success"
              timeframe=""
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.avgLatency")}
              value={fmtDuration(ai.totals.avgLatencyMs)}
              timeframe=""
            />
            <StatCard
              icon={<Activity className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.timeSaved")}
              value={fmtHours(ai.totals.savedSeconds)}
              delta={toDelta(ai.delta?.savedSeconds)}
              tone="success"
              timeframe={t("aiAutomationAnalytics.kpis.acceptedCount", {
                count: fmtNum(ai.totals.successRequests),
              })}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("aiAutomationAnalytics.ai.requestsCostTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={ai.trend}>
                  <defs>
                    <linearGradient id="ai-req" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[0]} stopOpacity={0.5} />
                      <stop offset="95%" stopColor={COLORS[0]} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="ai-cost" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[3]} stopOpacity={0.5} />
                      <stop offset="95%" stopColor={COLORS[3]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" fontSize={12} stroke="hsl(var(--muted-foreground))" />
                  <YAxis yAxisId="l" fontSize={12} stroke="hsl(var(--muted-foreground))" />
                  <YAxis
                    yAxisId="r"
                    orientation="right"
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) => `$${v.toFixed(0)}`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Area
                    yAxisId="l"
                    type="monotone"
                    dataKey="requests"
                    stroke={COLORS[0]}
                    fill="url(#ai-req)"
                    name={t("aiAutomationAnalytics.series.requests")}
                  />
                  <Area
                    yAxisId="l"
                    type="monotone"
                    dataKey="failedRequests"
                    stroke={COLORS[5]}
                    fill={COLORS[5]}
                    fillOpacity={0.2}
                    name={t("aiAutomationAnalytics.series.failed")}
                  />
                  <Line
                    yAxisId="r"
                    type="monotone"
                    dataKey="costUsd"
                    stroke={COLORS[3]}
                    strokeWidth={2}
                    dot={false}
                    name={t("aiAutomationAnalytics.series.costUsd")}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("aiAutomationAnalytics.ai.tokenUsageTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={ai.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" fontSize={12} stroke="hsl(var(--muted-foreground))" />
                    <YAxis fontSize={12} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalTokens"
                      stroke={COLORS[1]}
                      fill={COLORS[1]}
                      fillOpacity={0.25}
                      name={t("aiAutomationAnalytics.series.totalTokens")}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("aiAutomationAnalytics.ai.providerMixTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {ai.providers.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("aiAutomationAnalytics.ai.noRequests")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie
                        data={ai.providers}
                        dataKey="requests"
                        nameKey="name"
                        innerRadius={50}
                        outerRadius={90}
                      >
                        {ai.providers.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: number) => fmtNum(v)}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("aiAutomationAnalytics.ai.providersModelsTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("aiAutomationAnalytics.columns.providerModel")}</TableHead>
                    <TableHead className="text-right">
                      {t("aiAutomationAnalytics.columns.requests")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("aiAutomationAnalytics.columns.share")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("aiAutomationAnalytics.columns.tokens")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("aiAutomationAnalytics.columns.cost")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ai.providers.map((p) => (
                    <TableRow key={`${p.providerId}-${p.name}`}>
                      <TableCell className="font-medium">
                        {p.name}{" "}
                        <span className="text-muted-foreground text-xs">
                          {p.providerKind ?? ""}
                        </span>
                      </TableCell>
                      <TableCell className="text-right ">{fmtNum(p.requests)}</TableCell>
                      <TableCell className="text-right ">{fmtPct(p.share)}</TableCell>
                      <TableCell className="text-right ">{fmtNum(p.totalTokens)}</TableCell>
                      <TableCell className="text-right ">{fmtCurrency(p.costUsd)}</TableCell>
                    </TableRow>
                  ))}
                  {ai.models.map((m) => (
                    <TableRow key={m.model}>
                      <TableCell className="pl-8 text-muted-foreground">↳ {m.model}</TableCell>
                      <TableCell className="text-right ">{fmtNum(m.requests)}</TableCell>
                      <TableCell className="text-right  text-muted-foreground">—</TableCell>
                      <TableCell className="text-right ">{fmtNum(m.totalTokens)}</TableCell>
                      <TableCell className="text-right ">{fmtCurrency(m.costUsd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("aiAutomationAnalytics.ai.topPromptsTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {ai.topPrompts.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("aiAutomationAnalytics.ai.noPrompts")}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("aiAutomationAnalytics.columns.prompt")}</TableHead>
                        <TableHead className="text-right">
                          {t("aiAutomationAnalytics.columns.requests")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("aiAutomationAnalytics.columns.tokens")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("aiAutomationAnalytics.columns.cost")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("aiAutomationAnalytics.columns.accept")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ai.topPrompts.map((p) => (
                        <TableRow key={p.key}>
                          <TableCell className="font-medium truncate max-w-[220px]">
                            {p.name}
                          </TableCell>
                          <TableCell className="text-right ">{fmtNum(p.requests)}</TableCell>
                          <TableCell className="text-right ">{fmtNum(p.totalTokens)}</TableCell>
                          <TableCell className="text-right ">{fmtCurrency(p.costUsd)}</TableCell>
                          <TableCell className="text-right ">{fmtPct(p.acceptanceRate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("aiAutomationAnalytics.ai.costByFeatureTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {ai.costByFeature.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("aiAutomationAnalytics.ai.noFeatures")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={ai.costByFeature} layout="vertical" margin={{ left: 80 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        type="number"
                        fontSize={12}
                        stroke="hsl(var(--muted-foreground))"
                        tickFormatter={(v) => `$${v.toFixed(1)}`}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        fontSize={12}
                        width={120}
                        stroke="hsl(var(--muted-foreground))"
                      />
                      <Tooltip
                        formatter={(v: number) => fmtCurrency(v)}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Bar
                        dataKey="costUsd"
                        name={t("aiAutomationAnalytics.series.cost")}
                        fill={COLORS[3]}
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* WORKFLOW TAB */}
        <TabsContent value="workflow" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <StatCard
              icon={<Zap className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.executions")}
              value={fmtNum(wf.totals.runs)}
              delta={toDelta(wf.delta?.runs)}
              timeframe=""
            />
            <StatCard
              icon={<CheckCircle2 className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.successRate")}
              value={fmtPct(wf.totals.successRate)}
              delta={toDelta(wf.delta?.successRate, t("aiAutomationAnalytics.ppUnit"))}
              tone="success"
              timeframe=""
            />
            <StatCard
              icon={<XCircle className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.failures")}
              value={fmtNum(wf.totals.failed)}
              delta={toDelta(wf.delta?.failed, "%", true)}
              tone={wf.totals.failed > 0 ? "warning" : "brand"}
              timeframe=""
            />
            <StatCard
              icon={<Activity className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.running")}
              value={fmtNum(wf.totals.running)}
              timeframe=""
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.avgDuration")}
              value={fmtDuration(wf.totals.avgDurationMs)}
              timeframe=""
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.kpis.timeSaved")}
              value={fmtHours(wf.totals.savedSeconds)}
              delta={toDelta(wf.delta?.savedSeconds)}
              tone="success"
              timeframe=""
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("aiAutomationAnalytics.workflow.executionsTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={wf.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" fontSize={12} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={12} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Bar
                    dataKey="succeeded"
                    stackId="s"
                    fill={COLORS[1]}
                    name={t("aiAutomationAnalytics.series.succeeded")}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="failed"
                    stackId="s"
                    fill={COLORS[5]}
                    name={t("aiAutomationAnalytics.series.failed")}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("aiAutomationAnalytics.workflow.statusMixTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {wf.statusMix.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("aiAutomationAnalytics.workflow.noRuns")}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie
                        data={wf.statusMix}
                        dataKey="count"
                        nameKey="status"
                        innerRadius={50}
                        outerRadius={90}
                      >
                        {wf.statusMix.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />{" "}
                  {t("aiAutomationAnalytics.workflow.failureHotspotsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {wf.failures.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("aiAutomationAnalytics.workflow.noFailures")}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("aiAutomationAnalytics.columns.workflow")}</TableHead>
                        <TableHead className="text-right">
                          {t("aiAutomationAnalytics.columns.failed")}
                        </TableHead>
                        <TableHead>{t("aiAutomationAnalytics.columns.lastError")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wf.failures.map((f) => (
                        <TableRow key={f.automationId}>
                          <TableCell className="font-medium truncate max-w-[160px]">
                            {f.name}
                          </TableCell>
                          <TableCell className="text-right ">
                            <Badge variant="destructive">{f.failed}</Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground truncate max-w-[240px]">
                            {f.lastError ?? "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("aiAutomationAnalytics.workflow.topWorkflowsTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {wf.topWorkflows.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  {t("aiAutomationAnalytics.workflow.noWorkflowRuns")}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("aiAutomationAnalytics.columns.workflow")}</TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.runs")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.succeeded")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.failed")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.successPct")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.avgDuration")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("aiAutomationAnalytics.columns.saved")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {wf.topWorkflows.map((w) => (
                      <TableRow key={w.automationId}>
                        <TableCell className="font-medium">{w.name}</TableCell>
                        <TableCell className="text-right ">{fmtNum(w.runs)}</TableCell>
                        <TableCell className="text-right ">{fmtNum(w.succeeded)}</TableCell>
                        <TableCell className="text-right ">{fmtNum(w.failed)}</TableCell>
                        <TableCell className="text-right ">
                          <Badge
                            variant={
                              w.successRate >= 90
                                ? "default"
                                : w.successRate >= 60
                                  ? "outline"
                                  : "destructive"
                            }
                          >
                            {fmtPct(w.successRate)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right ">
                          {fmtDuration(w.avgDurationMs)}
                        </TableCell>
                        <TableCell className="text-right ">{fmtHours(w.savedSeconds)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SAVINGS TAB */}
        <TabsContent value="savings" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              icon={<Sparkles className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.savings.aiTimeSaved")}
              value={fmtHours(ai.totals.savedSeconds)}
              delta={toDelta(ai.delta?.savedSeconds)}
              tone="success"
              timeframe={t("aiAutomationAnalytics.kpis.acceptedCount", {
                count: fmtNum(ai.totals.successRequests),
              })}
            />
            <StatCard
              icon={<Workflow className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.savings.workflowTimeSaved")}
              value={fmtHours(wf.totals.savedSeconds)}
              delta={toDelta(wf.delta?.savedSeconds)}
              tone="success"
              timeframe={t("aiAutomationAnalytics.savings.runsCount", {
                count: fmtNum(wf.totals.succeeded),
              })}
            />
            <StatCard
              icon={<Timer className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.savings.totalSaved")}
              value={fmtHours(ai.totals.savedSeconds + wf.totals.savedSeconds)}
              tone="success"
              timeframe=""
            />
            <StatCard
              icon={<Coins className="h-4.5 w-4.5" />}
              label={t("aiAutomationAnalytics.savings.estimatedValue")}
              value={fmtCurrency(((ai.totals.savedSeconds + wf.totals.savedSeconds) / 3600) * 40)}
              tone="success"
              timeframe={t("aiAutomationAnalytics.savings.hourlyAssumption", {
                amount: hourlyAssumption,
              })}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t("aiAutomationAnalytics.savings.breakdownTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={[
                    ...ai.topPrompts
                      .slice(0, 5)
                      .map((p) => ({ name: p.name, seconds: p.requests * 45, kind: "AI" })),
                    ...wf.topWorkflows
                      .slice(0, 5)
                      .map((w) => ({ name: w.name, seconds: w.savedSeconds, kind: "Workflow" })),
                  ]}
                  layout="vertical"
                  margin={{ left: 100 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    type="number"
                    fontSize={12}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) => `${Math.round(v / 60)}m`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    fontSize={12}
                    width={140}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip
                    formatter={(v: number) => fmtHours(v)}
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                    }}
                  />
                  <Bar
                    dataKey="seconds"
                    name={t("aiAutomationAnalytics.series.timeSaved")}
                    radius={[0, 4, 4, 0]}
                  >
                    {[...ai.topPrompts.slice(0, 5), ...wf.topWorkflows.slice(0, 5)].map((_, i) => (
                      <Cell key={i} fill={i < 5 ? COLORS[0] : COLORS[1]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <p className="text-xs text-muted-foreground mt-2">
                {t("aiAutomationAnalytics.savings.methodology")}
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

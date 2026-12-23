import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  Activity,
  Database,
  Radio,
  Workflow,
  Webhook,
  Server,
  Sparkles,
  MessageSquare,
  HardDrive,
  Cpu,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Bell,
  ScrollText,
  Waypoints,
  LineChart,
  RefreshCcw,
  Table2,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { requirePlatformRole } from "@/lib/rbac";

import {
  getMonitoringSnapshot,
  type HealthCheck,
  type HealthStatus,
} from "@/lib/monitoring/monitoring-center.functions";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/monitoring-center")({
  // Platform-wide numbers: staff only. The server function re-checks the role.
  beforeLoad: requirePlatformRole("superadmin", "support"),
  head: () => ({
    meta: [
      { title: "Monitoring Center" },
      {
        name: "description",
        content:
          "Platform health: database, queues, webhooks, API, AI, message delivery, storage and workers — measured, not simulated.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MonitoringCenter,
});

const DOMAIN_ICON: Record<HealthCheck["id"], typeof Activity> = {
  application: Activity,
  database: Database,
  realtime: Radio,
  queue: Workflow,
  webhook: Webhook,
  api: Server,
  "ai-provider": Sparkles,
  "whatsapp-provider": MessageSquare,
  storage: HardDrive,
  worker: Cpu,
};

function statusColor(s: HealthStatus) {
  if (s === "healthy") return "text-emerald-500";
  if (s === "degraded") return "text-amber-500";
  if (s === "down") return "text-red-500";
  return "text-muted-foreground";
}
function statusDot(s: HealthStatus) {
  if (s === "healthy") return "bg-emerald-500";
  if (s === "degraded") return "bg-amber-500";
  if (s === "down") return "bg-red-500";
  return "bg-muted-foreground";
}

const ms = (v: number | null) => (v == null ? "—" : `${v.toLocaleString()}ms`);
const pct = (v: number | null, digits = 2) => (v == null ? "—" : `${(v * 100).toFixed(digits)}%`);

function uptime(seconds: number | null): string {
  if (seconds == null) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function MonitoringCenter() {
  const { t: tx } = useTranslation("features");
  const fetchSnap = useServerFn(getMonitoringSnapshot);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["monitoring-snapshot"],
    queryFn: () => fetchSnap(),
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });

  const [logFilter, setLogFilter] = useState("");
  const filteredLogs = useMemo(() => {
    if (!data) return [];
    const q = logFilter.trim().toLowerCase();
    return q
      ? data.logs.filter(
          (l) => l.message.toLowerCase().includes(q) || l.service.toLowerCase().includes(q),
        )
      : data.logs;
  }, [data, logFilter]);

  const firing = data ? data.alerts.filter((a) => a.firing) : [];

  return (
    <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Activity className="h-6 w-6" /> {tx("monitoringCenter.monitoringCenter")}
          </h1>
          <p className="text-base text-muted-foreground mt-1">
            {tx("monitoringCenter.platformHealthAcrossEveryTenant")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCcw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          {tx("monitoringCenter.refresh")}
        </Button>
      </header>

      {isError ? (
        <Card>
          <CardContent role="alert" className="p-6 text-base">
            <div className="font-medium flex items-center gap-2">
              <XCircle className="h-4 w-4 text-red-500" />{" "}
              {tx("monitoringCenter.couldnTLoadTheMonitoring")}
            </div>
            <p className="text-muted-foreground mt-1">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          </CardContent>
        </Card>
      ) : isLoading || !data ? (
        <Card>
          <CardContent className="p-10 text-center text-muted-foreground">
            {tx("monitoringCenter.loadingMonitoringSnapshot")}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{tx("monitoringCenter.overallStatus")}</CardDescription>
                <CardTitle
                  className={`text-2xl capitalize flex items-center gap-2 ${statusColor(data.overallStatus)}`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full ${statusDot(data.overallStatus)}`}
                  />
                  {data.overallStatus}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Progress value={data.healthScore ?? 0} className="h-2" />
                <p className="text-xs text-muted-foreground mt-2">
                  {data.healthScore == null
                    ? "No check has a signal yet"
                    : `Health score ${data.healthScore}/100`}
                  {data.unmeasured > 0 &&
                    ` · ${data.unmeasured} of ${data.checks.length} checks unmeasured`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{tx("monitoringCenter.apiRequestsMin5m")}</CardDescription>
                <CardTitle className="text-3xl">
                  {data.metrics.requestsPerMin.toLocaleString()}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                p50 {ms(data.metrics.p50Ms)} · p95 {ms(data.metrics.p95Ms)} · p99{" "}
                {ms(data.metrics.p99Ms)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{tx("monitoringCenter.api5xxRate5m")}</CardDescription>
                <CardTitle className="text-3xl">{pct(data.metrics.errorRate)}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {tx("monitoringCenter.activeUsers15m")} {data.metrics.activeUsers.toLocaleString()}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>{tx("monitoringCenter.alertsFiringNow")}</CardDescription>
                <CardTitle className={`text-3xl ${firing.length > 0 ? "text-red-500" : ""}`}>
                  {firing.length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {tx("monitoringCenter.ofRulesEvaluatedOnEach", { length: data.alerts.length })}
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="health">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="health">{tx("monitoringCenter.healthChecks")}</TabsTrigger>
              <TabsTrigger value="errors">
                {tx("monitoringCenter.errors")}
                {data.errors.length > 0 ? ` (${data.errors.length})` : ""}
              </TabsTrigger>
              <TabsTrigger value="traces">{tx("monitoringCenter.recentActivity")}</TabsTrigger>
              <TabsTrigger value="logs">{tx("monitoringCenter.logs")}</TabsTrigger>
              <TabsTrigger value="metrics">{tx("monitoringCenter.metrics")}</TabsTrigger>
              <TabsTrigger value="alerts">
                {tx("monitoringCenter.alerts")}
                {firing.length > 0 ? ` (${firing.length})` : ""}
              </TabsTrigger>
              <TabsTrigger value="sources">{tx("monitoringCenter.dataSources")}</TabsTrigger>
            </TabsList>

            <TabsContent value="health" className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.checks.map((c) => {
                const Icon = DOMAIN_ICON[c.id];
                return (
                  <Card key={c.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Icon className="h-4 w-4" /> {c.label}
                        </CardTitle>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs capitalize ${statusColor(c.status)}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${statusDot(c.status)}`} />
                          {c.status}
                        </span>
                      </div>
                      <CardDescription>{c.detail}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-4 gap-2 text-xs">
                      <div>
                        <div className="text-muted-foreground">
                          {tx("monitoringCenter.latency")}
                        </div>
                        <div className="font-medium">{ms(c.latencyMs)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">
                          {tx("monitoringCenter.failures")}
                        </div>
                        <div className="font-medium">{pct(c.errorRate)}</div>
                      </div>
                      {c.metrics.slice(0, 2).map((m) => (
                        <div key={m.label}>
                          <div className="text-muted-foreground truncate" title={m.label}>
                            {m.label}
                          </div>
                          <div className="font-medium">{m.value}</div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </TabsContent>

            <TabsContent value="errors" className="mt-4 space-y-3">
              {data.errors.length === 0 && (
                <Card>
                  <CardContent className="p-8 text-center text-base text-muted-foreground flex flex-col items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    {tx("monitoringCenter.noErrorsOrWarningsRecorded")}
                  </CardContent>
                </Card>
              )}
              {data.errors.map((e) => (
                <Card key={e.id}>
                  <CardContent className="p-4 flex items-start gap-3">
                    {e.level === "warning" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap gap-2 items-center">
                        <span className="font-medium text-base break-words">{e.message}</span>
                        <Badge variant="outline" className="text-xs">
                          {e.service}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          ×{e.count}
                        </Badge>
                      </div>
                      {e.detail && (
                        <p className="text-xs text-muted-foreground mt-1 font-mono break-words">
                          {e.detail}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {tx("monitoringCenter.lastSeen")}{" "}
                        {formatDistanceToNow(new Date(e.lastSeen), { addSuffix: true })}
                        {e.count > 1 && (
                          <>
                            {" "}
                            {tx("monitoringCenter.firstSeen")}{" "}
                            {formatDistanceToNow(new Date(e.firstSeen), { addSuffix: true })}
                          </>
                        )}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="traces" className="mt-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Waypoints className="h-4 w-4" /> {tx("monitoringCenter.recentActivity")}
                  </CardTitle>
                  <CardDescription>{tx("monitoringCenter.theLatestApiRequestsAi")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {data.traces.length === 0 && (
                    <p className="text-base text-muted-foreground py-6 text-center">
                      {tx("monitoringCenter.nothingHasRunInThe")}
                    </p>
                  )}
                  {data.traces.map((t) => (
                    <div
                      key={t.traceId}
                      className="flex items-center justify-between p-2 border rounded-control text-base gap-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.status === "ok" ? "bg-emerald-500" : "bg-red-500"}`}
                        />
                        <span className="font-mono text-xs text-muted-foreground shrink-0">
                          {t.traceId}
                        </span>
                        <span className="font-medium truncate">{t.name}</span>
                        <Badge variant="outline" className="text-xs shrink-0">
                          {t.service}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground shrink-0 flex gap-3">
                        {t.spans > 1 && (
                          <span>{tx("monitoringCenter.steps", { spans: t.spans })}</span>
                        )}
                        <span>
                          {formatDistanceToNow(new Date(t.startedAt), { addSuffix: true })}
                        </span>
                        <span className="font-medium">
                          {t.durationMs.toLocaleString()}
                          {tx("monitoringCenter.ms")}
                        </span>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="logs" className="mt-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ScrollText className="h-4 w-4" /> {tx("monitoringCenter.logViewer")}
                  </CardTitle>
                  <CardDescription>
                    {tx("monitoringCenter.providerLogsAiCallsInbound")}
                  </CardDescription>
                  <div className="pt-2">
                    <Input
                      placeholder={tx("monitoringCenter.filterByMessageOrService")}
                      value={logFilter}
                      onChange={(e) => setLogFilter(e.target.value)}
                    />
                  </div>
                </CardHeader>
                <CardContent className="font-mono text-xs space-y-1 max-h-[420px] overflow-auto">
                  {filteredLogs.map((l, i) => (
                    <div key={`${l.ts}-${i}`} className="flex gap-2">
                      <span className="text-muted-foreground shrink-0">
                        {new Date(l.ts).toLocaleTimeString()}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-xs ${l.level === "error" ? "border-red-500 text-red-500" : l.level === "warn" ? "border-amber-500 text-amber-500" : ""}`}
                      >
                        {l.level}
                      </Badge>
                      <span className="text-muted-foreground shrink-0">{l.service}</span>
                      <span className="truncate" title={l.message}>
                        {l.message}
                      </span>
                    </div>
                  ))}
                  {filteredLogs.length === 0 && (
                    <div className="text-muted-foreground">
                      {data.logs.length === 0
                        ? "No log lines in the last 24 hours."
                        : "No logs match filter."}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="metrics" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <LineChart className="h-4 w-4" /> {tx("monitoringCenter.metrics")}
                  </CardTitle>
                  <CardDescription>{tx("monitoringCenter.apiFiguresAreForThe")}</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Metric label="Req/min" value={data.metrics.requestsPerMin.toLocaleString()} />
                  <Metric label="p50" value={ms(data.metrics.p50Ms)} />
                  <Metric label="p95" value={ms(data.metrics.p95Ms)} />
                  <Metric label="p99" value={ms(data.metrics.p99Ms)} />
                  <Metric
                    label={tx("monitoringCenter.text5xxRate")}
                    value={pct(data.metrics.errorRate)}
                  />
                  <Metric
                    label={tx("monitoringCenter.activeUsers15m")}
                    value={data.metrics.activeUsers.toLocaleString()}
                  />
                  <Metric
                    label={tx("monitoringCenter.healthScore")}
                    value={data.healthScore == null ? "—" : `${data.healthScore}/100`}
                  />
                  <Metric
                    label={tx("monitoringCenter.serverProcessUptime")}
                    value={uptime(data.metrics.processUptimeSeconds)}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="alerts" className="mt-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                {tx("monitoringCenter.theseRulesAreEvaluatedAgainst")}
              </p>
              {data.alerts.map((a) => (
                <Card key={a.id} className={a.firing ? "border-red-500/50" : undefined}>
                  <CardContent className="p-4 flex items-center gap-3">
                    <Bell
                      className={`h-4 w-4 shrink-0 ${a.firing ? (a.severity === "critical" ? "text-red-500" : "text-amber-500") : "text-muted-foreground"}`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-base">{a.name}</span>
                        <Badge variant="outline" className="text-xs">
                          {a.domain}
                        </Badge>
                        <Badge variant="secondary" className="text-xs capitalize">
                          {a.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{a.condition}</p>
                    </div>
                    <div className="text-xs text-right shrink-0">
                      <div className="text-muted-foreground">{a.current}</div>
                      {a.firing ? (
                        <span className="text-red-500 inline-flex items-center gap-1 font-medium">
                          <AlertTriangle className="h-3 w-3" /> {tx("monitoringCenter.firing")}
                        </span>
                      ) : (
                        <span className="text-emerald-500 inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> {tx("monitoringCenter.clear")}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="sources" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Table2 className="h-4 w-4" /> {tx("monitoringCenter.dataSources")}
                  </CardTitle>
                  <CardDescription>{tx("monitoringCenter.whatThisPageReadsA")}</CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-base">
                    <thead className="text-xs text-muted-foreground text-left border-b border-border">
                      <tr>
                        <th className="py-2">{tx("monitoringCenter.source")}</th>
                        <th>{tx("monitoringCenter.rows24h")}</th>
                        <th>{tx("monitoringCenter.lastEvent")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.sources.map((s) => (
                        <tr key={s.id} className="border-b border-border/60">
                          <td className="py-2">
                            <div className="font-medium">{s.label}</div>
                            <div className="text-xs text-muted-foreground font-mono">{s.id}</div>
                          </td>
                          <td>{s.rows24h.toLocaleString()}</td>
                          <td className="text-muted-foreground">
                            {s.lastAt
                              ? formatDistanceToNow(new Date(s.lastAt), { addSuffix: true })
                              : "Never"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <p className="text-xs text-muted-foreground text-right">
            {tx("monitoringCenter.generated")} {new Date(data.generatedAt).toLocaleString()}
          </p>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-control border">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}

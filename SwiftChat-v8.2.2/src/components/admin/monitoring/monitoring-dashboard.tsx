import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  Database,
  HardDrive,
  Loader2,
  MessageSquare,
  RefreshCw,
  Server,
  Signal,
  Sparkles,
  Timer,
  Webhook,
  Wifi,
  Zap,
} from "lucide-react";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IconBadge, SectionHeader, Surface } from "@/components/ui/pro-patterns";
import { ProPagination } from "@/components/ui/pro-pagination";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import {
  getMonitoringSnapshot,
  retryFailedJobs,
  type MonitoringSnapshot,
  type SystemStatus,
} from "@/lib/admin/monitoring.functions";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

type BadgeVariant = "success" | "warning" | "danger" | "neutral";
type IconTone = "brand" | "rose" | "purple" | "blue" | "emerald" | "amber" | "neutral";

const statusBadgeVariant: Record<SystemStatus, BadgeVariant> = {
  healthy: "success",
  degraded: "warning",
  down: "danger",
  unknown: "neutral",
};

const statusLabels: Record<SystemStatus, string> = {
  healthy: "Healthy",
  degraded: "Degraded",
  down: "Down",
  unknown: "Unknown",
};

function StatusDot({
  status,
  size = "default",
}: {
  status: SystemStatus;
  size?: "default" | "xs";
}) {
  return (
    <Badge
      variant={statusBadgeVariant[status]}
      size={size}
      dot
      className="shrink-0 whitespace-nowrap"
    >
      {statusLabels[status]}
    </Badge>
  );
}

function formatBytes(n: number | null): string {
  if (n == null) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n,
    i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

const metricToneMap: Record<"default" | "warn" | "danger" | "ok", IconTone> = {
  default: "neutral",
  ok: "emerald",
  warn: "amber",
  danger: "rose",
};

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  progress,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string; width?: number; height?: number }>;
  label: string;
  value: string;
  sub?: string;
  progress?: number | null;
  tone?: "default" | "warn" | "danger" | "ok";
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="flex items-start justify-between gap-2.5">
          <span
            className="min-w-0 flex-1 truncate pt-1 text-[11px] font-semibold uppercase text-muted-foreground"
            title={label}
          >
            {label}
          </span>
          <IconBadge tone={metricToneMap[tone]} size={36}>
            <Icon width={16} height={16} aria-hidden />
          </IconBadge>
        </div>
        <div>
          <div className="font-display text-2xl font-semibold text-foreground tabular-nums">
            {value}
          </div>
          {sub && (
            <div className="mt-1 truncate text-xs text-muted-foreground" title={sub}>
              {sub}
            </div>
          )}
        </div>
        {progress != null && <Progress value={progress} className="h-1.5" />}
      </CardContent>
    </Card>
  );
}

function ProviderRow({ p }: { p: MonitoringSnapshot["aiProviders"][number] }) {
  const { t } = useTranslation("admin");
  return (
    <div className="px-3.5 py-2.5 pro-control hover:bg-[var(--bg-row-hover)]">
      <div className="flex items-center justify-between gap-2.5">
        <span
          className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground"
          title={p.name}
        >
          {p.name}
        </span>
        <StatusDot status={p.status} size="xs" />
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span
          className="min-w-0 flex-1 truncate"
          title={p.message ? `${p.kind} · ${p.message}` : p.kind}
        >
          <span className="font-mono text-[11px] text-foreground/75">{p.kind}</span>
          {p.message && <span> · {p.message}</span>}
        </span>
        {(p.latencyMs != null || p.successRate != null) && (
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
            {p.latencyMs != null ? t("providerRow.ms", { latencyMs: p.latencyMs }) : ""}
            {p.latencyMs != null && p.successRate != null ? " · " : ""}
            {p.successRate != null ? `${p.successRate.toFixed(1)}%` : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function ProviderHealthCard({
  title,
  icon: HeaderIcon,
  tone,
  items,
  emptyLabel,
  pageSize = 5,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; width?: number; height?: number }>;
  tone: IconTone;
  items: MonitoringSnapshot["aiProviders"];
  emptyLabel: string;
  pageSize?: number;
}) {
  const [page, setPage] = useState(1);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = clampPage(page, total, pageSize);
  const visible = pageSlice(items, currentPage, pageSize);
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, total);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-center justify-between gap-2.5 space-y-0 p-4 pb-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <IconBadge tone={tone} size={36}>
            <HeaderIcon width={16} height={16} aria-hidden />
          </IconBadge>
          <CardTitle className="min-w-0 flex-1 truncate">{title}</CardTitle>
        </div>
        <Badge variant="neutral" size="xs" className="shrink-0 tabular-nums">
          {total}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col p-4 pt-0">
        {total === 0 ? (
          <Surface
            level={1}
            className="flex flex-1 items-center justify-center rounded-[12px] px-4 py-6 text-center text-xs text-muted-foreground"
          >
            {emptyLabel}
          </Surface>
        ) : (
          <Surface
            level={1}
            className="divide-y divide-[var(--hairline)] overflow-hidden rounded-[12px]"
          >
            {visible.map((p) => (
              <ProviderRow key={p.id} p={p} />
            ))}
          </Surface>
        )}
        {total > pageSize && (
          <div className="mt-auto pt-3 border-t border-[var(--hairline)] flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {from}–{to} of {total}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="iconXS"
                variant="ghost"
                aria-label={`Previous ${title} page`}
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft width={14} height={14} className="w-3.5 h-3.5" aria-hidden />
              </Button>
              <span className="px-1.5 tabular-nums font-medium text-foreground">
                {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                size="iconXS"
                variant="ghost"
                aria-label={`Next ${title} page`}
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight width={14} height={14} className="w-3.5 h-3.5" aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const INCIDENTS_PAGE_SIZE = 6;

export function MonitoringDashboard() {
  const { t } = useTranslation("admin");
  const fetchSnapshot = useServerFn(getMonitoringSnapshot);
  const retry = useServerFn(retryFailedJobs);
  const qc = useQueryClient();
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [incidentPage, setIncidentPage] = useState(1);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin-monitoring-snapshot"],
    queryFn: () => fetchSnapshot(),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (data) setLastUpdated(new Date());
  }, [data]);

  // Realtime — invalidate when queue tables change
  useEffect(() => {
    const channel = supabase
      .channel("admin-monitoring")
      .on("postgres_changes", { event: "*", schema: "public", table: "workflow_queue" }, () =>
        qc.invalidateQueries({ queryKey: ["admin-monitoring-snapshot"] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "message_outbox" }, () =>
        qc.invalidateQueries({ queryKey: ["admin-monitoring-snapshot"] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "webhook_events" }, () =>
        qc.invalidateQueries({ queryKey: ["admin-monitoring-snapshot"] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "ai_provider_health" }, () =>
        qc.invalidateQueries({ queryKey: ["admin-monitoring-snapshot"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  const totalFailed = useMemo(() => {
    if (!data) return 0;
    return (
      data.queues.workflow.failed +
      data.queues.campaigns.failed +
      data.queues.outbox.failed +
      data.queues.webhooks.failed
    );
  }, [data]);

  async function handleRetry(queue: "workflow" | "campaigns" | "outbox" | "webhooks") {
    try {
      const res = await retry({ data: { queue } });
      toast.success(`Retried ${res.retried} failed job${res.retried === 1 ? "" : "s"}`);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    }
  }

  if (isLoading || !data) {
    return (
      <div className="grid place-items-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <StatusDot status={data.system.status} />
          <span className="text-base text-muted-foreground">
            {t("monitoringDashboard.updated")} {lastUpdated?.toLocaleTimeString() ?? "—"}{" "}
            {t("monitoringDashboard.autoRefresh5s")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {totalFailed > 0 && (
            <Badge variant="danger" dot className="tabular-nums">
              {t("monitoringDashboard.failed", { totalFailed })}
            </Badge>
          )}
          <Button size="sm" variant="light" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw
              width={14}
              height={14}
              className={cn("w-3.5 h-3.5", isFetching && "animate-spin")}
              aria-hidden
            />
            {t("monitoringDashboard.refresh")}
          </Button>
        </div>
      </div>

      {/* Core metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        <MetricCard
          icon={Cpu}
          label={t("monitoringDashboard.cpuUsage")}
          value={data.system.cpuUsagePct != null ? `${data.system.cpuUsagePct}%` : "—"}
          sub="Compute instance"
          progress={data.system.cpuUsagePct}
          tone={data.system.cpuUsagePct && data.system.cpuUsagePct > 80 ? "danger" : "default"}
        />
        <MetricCard
          icon={Server}
          label={t("monitoringDashboard.memoryUsage")}
          value={data.system.memoryUsagePct != null ? `${data.system.memoryUsagePct}%` : "—"}
          sub="RAM saturation"
          progress={data.system.memoryUsagePct}
          tone={
            data.system.memoryUsagePct && data.system.memoryUsagePct > 85 ? "danger" : "default"
          }
        />
        <MetricCard
          icon={Database}
          label={t("monitoringDashboard.database")}
          value={formatBytes(data.database.sizeBytes)}
          sub={
            data.database.connections != null
              ? `${data.database.connections}/${data.database.maxConnections ?? "?"} connections`
              : "Postgres"
          }
          progress={data.database.usagePct}
        />
        <MetricCard
          icon={HardDrive}
          label={t("monitoringDashboard.storage")}
          value={formatBytes(data.storage.usedBytes)}
          sub={`${data.storage.fileCount.toLocaleString()} files`}
        />
        <MetricCard
          icon={Signal}
          label={t("monitoringDashboard.bandwidth")}
          value={data.system.bandwidthMbps != null ? `${data.system.bandwidthMbps} Mbps` : "—"}
          sub="Egress"
        />
        <MetricCard
          icon={Wifi}
          label={t("monitoringDashboard.realtime")}
          value={data.realtime.connections.toLocaleString()}
          sub={`${data.realtime.activeConversations} active conversations`}
          tone="ok"
        />
        <MetricCard
          icon={Timer}
          label={t("monitoringDashboard.responseTime")}
          value={data.api.avgResponseMs != null ? `${data.api.avgResponseMs}ms` : "—"}
          sub={data.api.p95ResponseMs != null ? `p95 ${data.api.p95ResponseMs}ms` : "Last 5m"}
        />
        <MetricCard
          icon={Activity}
          label={t("monitoringDashboard.apiHealth")}
          value={`${(100 - data.api.errorRatePct).toFixed(1)}%`}
          sub={`${data.api.requestsLast5m} req · ${data.api.errorsLast5m} errors`}
          tone={data.api.errorRatePct > 5 ? "danger" : data.api.errorRatePct > 1 ? "warn" : "ok"}
        />
      </div>

      {/* Queues */}
      <div className="space-y-3">
        <SectionHeader title={t("monitoringDashboard.queuesJobs")} />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 [&>*]:min-w-0">
          {(
            [
              { key: "workflow", label: "Workflow Queue", icon: Zap, q: data.queues.workflow },
              {
                key: "campaigns",
                label: "Campaign Dispatch",
                icon: MessageSquare,
                q: data.queues.campaigns,
              },
              {
                key: "outbox",
                label: "Message Outbox",
                icon: MessageSquare,
                q: { ...data.queues.outbox, running: 0 },
              },
              {
                key: "webhooks",
                label: "Webhook Queue",
                icon: Webhook,
                q: { ...data.queues.webhooks, running: 0 },
              },
            ] as const
          ).map(({ key, label, icon: Icon, q }) => {
            const runningCount = "running" in q ? q.running : 0;
            const queueTone: IconTone =
              q.failed > 0 ? "rose" : runningCount > 0 ? "blue" : "neutral";
            return (
              <Card key={key} className="flex h-full flex-col">
                <CardHeader className="flex-row items-center gap-2.5 space-y-0 p-4 pb-3">
                  <IconBadge tone={queueTone} size={32}>
                    <Icon width={15} height={15} aria-hidden />
                  </IconBadge>
                  <CardTitle className="min-w-0 flex-1 truncate text-[14px]" title={label}>
                    {label}
                  </CardTitle>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col p-4 pt-0">
                  <Surface
                    level={1}
                    className="flex flex-1 flex-col overflow-hidden rounded-[12px]"
                  >
                    <div className="grid grid-cols-3 divide-x divide-[var(--hairline)]">
                      <div className="px-3 py-2.5">
                        <div className="truncate text-[11px] font-medium text-muted-foreground">
                          {t("monitoringDashboard.pending")}
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold leading-tight text-foreground tabular-nums">
                          {q.pending}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="truncate text-[11px] font-medium text-muted-foreground">
                          {t("monitoringDashboard.running")}
                        </div>
                        <div
                          className={cn(
                            "mt-0.5 text-[18px] font-semibold leading-tight tabular-nums",
                            runningCount > 0 ? "text-sky-600 dark:text-sky-400" : "text-foreground",
                          )}
                        >
                          {runningCount}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="truncate text-[11px] font-medium text-muted-foreground">
                          {t("monitoringDashboard.failed2")}
                        </div>
                        <div
                          className={cn(
                            "mt-0.5 text-[18px] font-semibold leading-tight tabular-nums",
                            q.failed > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground",
                          )}
                        >
                          {q.failed}
                        </div>
                      </div>
                    </div>

                    <div className="mt-auto flex min-h-[38px] items-center justify-between gap-2 border-t border-[var(--hairline)] px-3 py-1.5 text-xs">
                      {q.failed > 0 ? (
                        <>
                          <span className="min-w-0 flex-1 truncate font-medium text-rose-700 dark:text-rose-300">
                            {q.failed} failed waiting
                          </span>
                          <Button
                            type="button"
                            size="xs"
                            variant="light"
                            className="shrink-0"
                            onClick={() => handleRetry(key)}
                          >
                            {t("monitoringDashboard.retryAll")}
                          </Button>
                        </>
                      ) : runningCount > 0 ? (
                        <span className="truncate font-medium text-sky-700 dark:text-sky-300">
                          Processing active jobs
                        </span>
                      ) : q.pending > 0 ? (
                        <span className="truncate text-muted-foreground">
                          {q.pending} queued for dispatch
                        </span>
                      ) : (
                        <span className="truncate text-muted-foreground">Queue healthy</span>
                      )}
                    </div>
                  </Surface>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Providers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch [&>*]:min-w-0">
        <ProviderHealthCard
          title={t("monitoringDashboard.aiProviders")}
          icon={Sparkles}
          tone="purple"
          items={data.aiProviders}
          emptyLabel={t("monitoringDashboard.noProvidersConfigured")}
        />
        <ProviderHealthCard
          title={t("monitoringDashboard.whatsappProviders")}
          icon={MessageSquare}
          tone="emerald"
          items={data.whatsappProviders}
          emptyLabel={t("monitoringDashboard.noChannelsConnected")}
        />
        <ProviderHealthCard
          title={t("monitoringDashboard.paymentGateways")}
          icon={CreditCard}
          tone="blue"
          items={data.paymentProviders}
          emptyLabel={t("monitoringDashboard.noGatewaysConfigured")}
        />
      </div>

      {/* Incidents */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 p-4 pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <IconBadge tone={data.incidents.length > 0 ? "amber" : "emerald"} size={36}>
              <AlertTriangle width={16} height={16} aria-hidden />
            </IconBadge>
            <CardTitle className="min-w-0 flex-1 truncate">
              {t("monitoringDashboard.recentIncidents")}
            </CardTitle>
          </div>
          <Badge variant="neutral" size="xs" className="shrink-0">
            {t("monitoringDashboard.lastHour")}
          </Badge>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {data.incidents.length === 0 ? (
            <Surface
              level={1}
              className="flex items-center justify-center gap-2 rounded-[12px] px-4 py-5 text-sm text-muted-foreground"
            >
              <CheckCircle2
                width={16}
                height={16}
                className="w-4 h-4 text-emerald-500"
                aria-hidden
              />
              {t("monitoringDashboard.noIncidentsReported")}
            </Surface>
          ) : (
            <>
              <Surface
                level={1}
                className="divide-y divide-[var(--hairline)] overflow-hidden rounded-[12px]"
              >
                {pageSlice(data.incidents, incidentPage, INCIDENTS_PAGE_SIZE).map(
                  (i: MonitoringSnapshot["incidents"][number]) => (
                    <div
                      key={i.id}
                      className="flex items-center gap-3 px-3.5 py-2.5 pro-control hover:bg-[var(--bg-row-hover)]"
                    >
                      <StatusDot status={i.severity} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold text-foreground">
                          {i.source}
                        </div>
                        <div className="truncate text-xs text-muted-foreground" title={i.message}>
                          {i.message}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                        {new Date(i.at).toLocaleTimeString()}
                      </span>
                    </div>
                  ),
                )}
              </Surface>
              {data.incidents.length > INCIDENTS_PAGE_SIZE && (
                <div className="mt-3 pt-3 border-t border-[var(--hairline)]">
                  <ProPagination
                    page={clampPage(incidentPage, data.incidents.length, INCIDENTS_PAGE_SIZE)}
                    pageSize={INCIDENTS_PAGE_SIZE}
                    total={data.incidents.length}
                    onPage={setIncidentPage}
                    itemLabel="incidents"
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

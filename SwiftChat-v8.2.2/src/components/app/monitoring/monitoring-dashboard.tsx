import { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Webhook,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Zap,
  Server,
  Radio,
  ShieldAlert,
  FileText,
  KeyRound,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  Signal,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { EmptyState as SharedEmptyState } from "@/shared/components/empty-state";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  useMonitoringOverview,
  useOutboxJobs,
  useWebhookEvents,
  useProviderLogs,
  useApiKeyUsage,
  useRetryOutbox,
  useRetryWebhook,
} from "@/hooks/use-monitoring";
import { useTranslation } from "react-i18next";

export type TabId = "overview" | "api" | "webhooks" | "queues" | "logs" | "health" | "alerts";

type BadgeTone = "success" | "danger" | "warning" | "muted";
type HealthStatus = "healthy" | "degraded" | "critical";

interface MonitoringAccount {
  id: string;
  healthy?: boolean;
  display_name?: string | null;
  phone_number?: string | null;
  provider?: string | null;
  status?: string | null;
  last_verified_at?: string | null;
}

interface MonitoringBucket {
  hour: string;
  sent: number;
  failed: number;
  wh: number;
  whFail: number;
}

interface MonitoringOverviewData {
  outbox: {
    total?: number;
    successRate: number;
    failureRate: number;
    avgLatencyMs: number;
    p95: number;
    pending: number;
    retrying: number;
  };
  webhooks: {
    total?: number;
    processed?: number;
    deadLetter: number;
    invalidSignature: number;
  };
  messages: { total: number; inbound: number; outbound: number };
  syncs: { failed: number };
  providerLogs: { errors: number };
  timeSeries?: MonitoringBucket[];
  accounts?: MonitoringAccount[];
}

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  revoked_at?: string | null;
  expires_at?: string | null;
  last_used_at?: string | null;
}

interface WebhookEventRow {
  id: string;
  processed?: boolean;
  signature_valid?: boolean;
  dead_letter_at?: string | null;
  event_type?: string | null;
  provider?: string | null;
  attempts: number;
  last_error?: string | null;
  last_error_kind?: string | null;
  received_at: string;
  external_event_id?: string | null;
}

interface OutboxJobRow {
  id: string;
  status: string;
  to_address?: string | null;
  attempts: number;
  max_attempts: number;
  last_error?: string | null;
  last_error_code?: string | null;
  created_at: string;
  next_attempt_at?: string | null;
}

interface ProviderLogRow {
  id: string;
  level: string;
  created_at: string;
  provider?: string | null;
  scope?: string | null;
  message?: string | null;
}

const TABS: { id: TabId; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "api", label: "API", icon: KeyRound },
  { id: "webhooks", label: "Webhooks", icon: Webhook },
  { id: "queues", label: "Queues & Retry", icon: RefreshCw },
  { id: "logs", label: "Error Logs", icon: FileText },
  { id: "health", label: "Health Checks", icon: Server },
  { id: "alerts", label: "Alerts", icon: AlertTriangle },
];

export function MonitoringTabs({ tab, onChange }: { tab: TabId; onChange: (tab: TabId) => void }) {
  return (
    <div className="px-6 pt-5 max-w-7xl w-full mx-auto">
      <Tabs value={tab} onValueChange={(v) => onChange(v as TabId)}>
        <TabsList>
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <TabsTrigger key={t.id} value={t.id}>
                <Icon className="w-4 h-4" /> {t.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </div>
  );
}

export function MonitoringDashboard({
  tab,
  onChangeTab,
}: {
  tab: TabId;
  onChangeTab?: (tab: TabId) => void;
}) {
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id;
  const overview = useMonitoringOverview(workspaceId);

  return (
    <div className="flex flex-col gap-6">
      {tab === "overview" && <OverviewTab data={overview.data} loading={overview.isLoading} />}
      {tab === "api" && <ApiTab workspaceId={workspaceId} />}
      {tab === "webhooks" && <WebhooksTab workspaceId={workspaceId} />}
      {tab === "queues" && <QueuesTab workspaceId={workspaceId} />}
      {tab === "logs" && <LogsTab workspaceId={workspaceId} />}
      {tab === "health" && <HealthTab data={overview.data} loading={overview.isLoading} />}
      {tab === "alerts" && (
        <AlertsTab data={overview.data} loading={overview.isLoading} onChangeTab={onChangeTab} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

function OverviewTab({
  data,
  loading,
}: {
  data: MonitoringOverviewData | undefined;
  loading: boolean;
}) {
  const { t: tx } = useTranslation("features");
  if (loading || !data) return <SkeletonGrid />;
  const o = data.outbox;
  const w = data.webhooks;
  const series = (data.timeSeries ?? []).map((b) => ({
    hour: new Date(b.hour).toLocaleTimeString([], { hour: "2-digit" }),
    sent: b.sent,
    failed: b.failed,
    wh: b.wh,
    whFail: b.whFail,
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi
          icon={Zap}
          label={tx("overviewTab.successRate")}
          value={`${o.successRate}%`}
          trend={o.successRate >= 95 ? "up" : "down"}
          tone={o.successRate >= 95 ? "success" : "warning"}
        />
        <Kpi
          icon={XCircle}
          label={tx("overviewTab.failureRate")}
          value={`${o.failureRate}%`}
          trend={o.failureRate < 5 ? "up" : "down"}
          tone={o.failureRate < 5 ? "success" : "danger"}
        />
        <Kpi
          icon={Clock}
          label={tx("overviewTab.avgLatency")}
          value={`${o.avgLatencyMs}ms`}
          sub={`p95 ${o.p95}ms`}
        />
        <Kpi
          icon={Radio}
          label={tx("overviewTab.messages24h")}
          value={data.messages.total.toLocaleString()}
          sub={`${data.messages.inbound} in · ${data.messages.outbound} out`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard
          title={tx("overviewTab.messageThroughput")}
          subtitle={tx("overviewTab.sentVsFailedLast24")}
          className="lg:col-span-2"
        >
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={series}>
              <defs>
                <linearGradient id="grad-sent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.6} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-fail" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--destructive))" stopOpacity={0.6} />
                  <stop offset="100%" stopColor="hsl(var(--destructive))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
              <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="sent"
                stroke="hsl(var(--primary))"
                fill="url(#grad-sent)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="failed"
                stroke="hsl(var(--destructive))"
                fill="url(#grad-fail)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={tx("overviewTab.webhookHealth")}
          subtitle={tx("overviewTab.receivedVsFailed")}
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={series}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
              <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="wh" name="Received" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
              <Bar
                dataKey="whFail"
                name="Failed"
                fill="hsl(var(--destructive))"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat
          icon={Server}
          label={tx("overviewTab.queueLength")}
          value={o.pending + o.retrying}
          accent="warning"
        />
        <MiniStat
          icon={RefreshCw}
          label={tx("overviewTab.retryQueue")}
          value={o.retrying}
          accent="primary"
        />
        <MiniStat
          icon={ShieldAlert}
          label={tx("overviewTab.deadLetter")}
          value={w.deadLetter}
          accent="danger"
        />
        <MiniStat
          icon={Signal}
          label={tx("overviewTab.connectedAccounts")}
          value={`${(data.accounts ?? []).filter((a) => a.healthy).length}/${(data.accounts ?? []).length}`}
          accent="success"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

function ApiTab({ workspaceId }: { workspaceId: string | undefined }) {
  const { t: tx } = useTranslation("features");
  const keys = useApiKeyUsage(workspaceId);
  const overview = useMonitoringOverview(workspaceId);
  const o = overview.data?.outbox;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={Zap} label={tx("apiTab.apiCalls24h")} value={String(o?.total ?? 0)} />
        <Kpi
          icon={CheckCircle2}
          label={tx("apiTab.successRate")}
          value={`${o?.successRate ?? 100}%`}
          tone="success"
        />
        <Kpi icon={Gauge} label={tx("apiTab.rateLimit")} value="—" sub="Meta enforced per-number" />
        <Kpi icon={Clock} label={tx("apiTab.p95Latency")} value={`${o?.p95 ?? 0}ms`} />
      </div>

      <Panel title={tx("apiTab.apiKeys")} subtitle={tx("apiTab.personalAccessTokensForThe")}>
        {keys.isLoading ? (
          <RowSkeleton />
        ) : (
          <div className="divide-y divide-border">
            {(keys.data?.rows ?? []).length === 0 && (
              <SharedEmptyState
                icon={KeyRound}
                title={tx("apiTab.noApiKeysYet")}
                variant="compact"
              />
            )}
            {((keys.data?.rows ?? []) as ApiKeyRow[]).map((k) => {
              const revoked = !!k.revoked_at;
              const expired = k.expires_at && new Date(k.expires_at) < new Date();
              return (
                <div key={k.id} className="flex items-center justify-between py-3 text-base">
                  <div>
                    <div className="font-medium">{k.name}</div>
                    <div className="text-xs text-muted-foreground font-mono">{k.prefix}••••</div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      {tx("apiTab.lastUsed")}{" "}
                      {k.last_used_at
                        ? formatDistanceToNow(new Date(k.last_used_at), { addSuffix: true })
                        : "never"}
                    </span>
                    <Badge tone={revoked ? "danger" : expired ? "warning" : "success"}>
                      {revoked ? "revoked" : expired ? "expired" : "active"}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

function WebhooksTab({ workspaceId }: { workspaceId: string | undefined }) {
  const { t: tx } = useTranslation("features");
  const [onlyFailures, setOnlyFailures] = useState(false);
  const events = useWebhookEvents(workspaceId, onlyFailures);
  const retry = useRetryWebhook(workspaceId);
  const overview = useMonitoringOverview(workspaceId);
  const w = overview.data?.webhooks;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={Webhook} label={tx("webhooksTab.received24h")} value={String(w?.total ?? 0)} />
        <Kpi
          icon={CheckCircle2}
          label={tx("webhooksTab.processed")}
          value={String(w?.processed ?? 0)}
          tone="success"
        />
        <Kpi
          icon={ShieldAlert}
          label={tx("webhooksTab.invalidSignature")}
          value={String(w?.invalidSignature ?? 0)}
          tone={w?.invalidSignature ? "danger" : undefined}
        />
        <Kpi
          icon={XCircle}
          label={tx("webhooksTab.deadLetter")}
          value={String(w?.deadLetter ?? 0)}
          tone={w?.deadLetter ? "danger" : undefined}
        />
      </div>

      <Panel
        title={tx("webhooksTab.webhookEvents")}
        subtitle={tx("webhooksTab.liveStreamOfProviderCallbacks")}
        action={
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              id="only-failures"
              checked={onlyFailures}
              onCheckedChange={(v) => setOnlyFailures(v === true)}
            />
            <Label htmlFor="only-failures" className="font-normal text-xs text-muted-foreground">
              {tx("webhooksTab.failuresOnly")}
            </Label>
          </div>
        }
      >
        {events.isLoading ? (
          <RowSkeleton />
        ) : (
          <div className="divide-y divide-border max-h-[520px] overflow-auto">
            {(events.data?.rows ?? []).length === 0 && (
              <SharedEmptyState
                icon={Webhook}
                title={tx("webhooksTab.noWebhookEvents")}
                variant="compact"
              />
            )}
            {((events.data?.rows ?? []) as WebhookEventRow[]).map((e) => {
              const ok = e.processed && e.signature_valid && !e.dead_letter_at;
              const tone: BadgeTone = e.dead_letter_at
                ? "danger"
                : !e.signature_valid
                  ? "warning"
                  : ok
                    ? "success"
                    : "muted";
              return (
                <div key={e.id} className="flex items-start justify-between py-3 gap-4 text-base">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={tone}>{e.event_type ?? "event"}</Badge>
                      <span className="text-xs text-muted-foreground">{e.provider}</span>
                      {e.attempts > 1 && (
                        <span className="text-xs text-muted-foreground">× {e.attempts}</span>
                      )}
                    </div>
                    {e.last_error && (
                      <div className="text-xs text-destructive/80 mt-1 truncate">
                        {e.last_error_kind}: {e.last_error}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(e.received_at), { addSuffix: true })}
                      {e.external_event_id && (
                        <span className="ml-2 font-mono">
                          id: {String(e.external_event_id).slice(0, 12)}
                        </span>
                      )}
                    </div>
                  </div>
                  {(e.dead_letter_at || !e.processed) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => retry.mutate(e.id)}
                      disabled={retry.isPending}
                    >
                      <RefreshCw className="w-3 h-3" /> {tx("webhooksTab.retry")}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Queues / Retry
// ---------------------------------------------------------------------------

function QueuesTab({ workspaceId }: { workspaceId: string | undefined }) {
  const { t: tx } = useTranslation("features");
  const [status, setStatus] = useState<string | undefined>(undefined);
  const jobs = useOutboxJobs(workspaceId, status);
  const retry = useRetryOutbox(workspaceId);

  return (
    <div className="space-y-6">
      <Panel
        title={tx("queuesTab.outboxQueue")}
        subtitle={tx("queuesTab.outboundMessagePipeline")}
        action={
          <Select
            value={status ?? "all"}
            onValueChange={(v) => setStatus(v === "all" ? undefined : v)}
          >
            <SelectTrigger
              aria-label={tx("queuesTab.statusFilterAria")}
              className="h-9 min-w-[156px] w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="all">{tx("queuesTab.statuses.all")}</SelectItem>
              <SelectItem value="pending">{tx("queuesTab.statuses.pending")}</SelectItem>
              <SelectItem value="sending">{tx("queuesTab.statuses.sending")}</SelectItem>
              <SelectItem value="sent">{tx("queuesTab.statuses.sent")}</SelectItem>
              <SelectItem value="failed">{tx("queuesTab.statuses.failed")}</SelectItem>
            </SelectContent>
          </Select>
        }
      >
        {jobs.isLoading ? (
          <RowSkeleton />
        ) : (
          <div className="divide-y divide-border max-h-[520px] overflow-auto">
            {(jobs.data?.rows ?? []).length === 0 && (
              <SharedEmptyState
                icon={Server}
                title={tx("queuesTab.nothingQueued")}
                variant="compact"
              />
            )}
            {((jobs.data?.rows ?? []) as OutboxJobRow[]).map((j) => {
              const tone: BadgeTone =
                j.status === "failed"
                  ? "danger"
                  : j.status === "sent"
                    ? "success"
                    : j.status === "pending"
                      ? "warning"
                      : "muted";
              return (
                <div key={j.id} className="flex items-start justify-between py-3 gap-4 text-base">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={tone}>{j.status}</Badge>
                      <span className="font-mono text-xs">{j.to_address}</span>
                      <span className="text-xs text-muted-foreground">
                        {tx("queuesTab.attempt", {
                          attempts: j.attempts,
                          max_attempts: j.max_attempts,
                        })}
                      </span>
                    </div>
                    {j.last_error && (
                      <div className="text-xs text-destructive/80 mt-1 truncate">
                        {j.last_error_code}: {j.last_error}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground mt-1">
                      {tx("queuesTab.created")}{" "}
                      {formatDistanceToNow(new Date(j.created_at), { addSuffix: true })}
                      {j.next_attempt_at && j.status !== "sent" && (
                        <span className="ml-2">
                          {tx("queuesTab.next")}{" "}
                          {formatDistanceToNow(new Date(j.next_attempt_at), { addSuffix: true })}
                        </span>
                      )}
                    </div>
                  </div>
                  {(j.status === "failed" || j.status === "pending") && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => retry.mutate(j.id)}
                      disabled={retry.isPending}
                    >
                      {retry.isPending ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      {tx("queuesTab.retryNow")}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Logs
// ---------------------------------------------------------------------------

function LogsTab({ workspaceId }: { workspaceId: string | undefined }) {
  const { t: tx } = useTranslation("features");
  const [level, setLevel] = useState<string | undefined>("error");
  const logs = useProviderLogs(workspaceId, level);

  return (
    <div className="space-y-4">
      <Panel
        title={tx("logsTab.providerLogs")}
        subtitle={tx("logsTab.structuredEventStreamFromProviders")}
        action={
          <Select
            value={level ?? "all"}
            onValueChange={(v) => setLevel(v === "all" ? undefined : v)}
          >
            <SelectTrigger
              aria-label={tx("logsTab.levelFilterAria")}
              className="h-9 min-w-[150px] w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="all">{tx("logsTab.levels.all")}</SelectItem>
              <SelectItem value="error">{tx("logsTab.levels.error")}</SelectItem>
              <SelectItem value="warn">{tx("logsTab.levels.warn")}</SelectItem>
              <SelectItem value="info">{tx("logsTab.levels.info")}</SelectItem>
              <SelectItem value="debug">{tx("logsTab.levels.debug")}</SelectItem>
            </SelectContent>
          </Select>
        }
      >
        {logs.isLoading ? (
          <RowSkeleton />
        ) : (
          <div className="max-h-[540px] overflow-auto font-mono text-xs">
            {(logs.data?.rows ?? []).length === 0 && (
              <SharedEmptyState
                icon={FileText}
                title={tx("logsTab.noLogEntries")}
                variant="compact"
              />
            )}
            {((logs.data?.rows ?? []) as ProviderLogRow[]).map((l) => {
              const tone =
                l.level === "error"
                  ? "text-destructive"
                  : l.level === "warn" || l.level === "warning"
                    ? "text-amber-500"
                    : l.level === "info"
                      ? "text-primary"
                      : "text-muted-foreground";
              return (
                <div
                  key={l.id}
                  className="grid grid-cols-[auto_auto_1fr] gap-3 py-1.5 border-b border-border/50"
                >
                  <span className="text-muted-foreground shrink-0">
                    {new Date(l.created_at).toLocaleTimeString()}
                  </span>
                  <span className={cn("uppercase text-[11px] font-semibold shrink-0 w-12", tone)}>
                    {l.level}
                  </span>
                  <div className="min-w-0">
                    <span className="text-muted-foreground">
                      [{l.provider}/{l.scope}]
                    </span>{" "}
                    <span className="text-foreground">{l.message}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

function HealthTab({
  data,
  loading,
}: {
  data: MonitoringOverviewData | undefined;
  loading: boolean;
}) {
  const { t: tx } = useTranslation("features");
  if (loading || !data) return <SkeletonGrid />;
  const accounts = data.accounts ?? [];
  const checks: { name: string; status: HealthStatus; detail: string }[] = [
    {
      name: "Message outbox",
      status: data.outbox.failureRate < 5 ? "healthy" : "degraded",
      detail: `${data.outbox.failureRate}% failure rate`,
    },
    {
      name: "Webhook receiver",
      status: data.webhooks.deadLetter === 0 ? "healthy" : "degraded",
      detail: `${data.webhooks.deadLetter} dead letters`,
    },
    {
      name: "Sync services",
      status: data.syncs.failed === 0 ? "healthy" : "degraded",
      detail: `${data.syncs.failed} failed jobs`,
    },
    {
      name: "Signature validation",
      status: data.webhooks.invalidSignature === 0 ? "healthy" : "critical",
      detail: `${data.webhooks.invalidSignature} invalid signatures`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {checks.map((c) => (
          <div key={c.name} className="layer-2 p-4">
            <div className="flex items-center justify-between">
              <div className="text-base font-semibold">{c.name}</div>
              <StatusPill status={c.status} />
            </div>
            <div className="text-xs text-muted-foreground mt-2">{c.detail}</div>
          </div>
        ))}
      </div>

      <Panel
        title={tx("healthTab.connectionStatus")}
        subtitle={tx("healthTab.whatsappBusinessAccounts")}
      >
        <div className="divide-y divide-border">
          {accounts.length === 0 && (
            <SharedEmptyState
              icon={Server}
              title={tx("healthTab.noChannelAccounts")}
              variant="compact"
            />
          )}
          {accounts.map((a) => (
            <div key={a.id} className="flex items-center justify-between py-3 text-base">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "w-2 h-2 rounded-full",
                    a.healthy ? "bg-success" : "bg-destructive",
                  )}
                />
                <div>
                  <div className="font-medium">{a.display_name || a.phone_number}</div>
                  <div className="text-xs text-muted-foreground">
                    {a.provider} · {a.phone_number}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={a.healthy ? "success" : "danger"}>{a.status}</Badge>
                <span className="text-xs text-muted-foreground">
                  {a.last_verified_at
                    ? `verified ${formatDistanceToNow(new Date(a.last_verified_at), { addSuffix: true })}`
                    : "not verified"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

function AlertsTab({
  data,
  loading,
  onChangeTab,
}: {
  data: MonitoringOverviewData | undefined;
  loading: boolean;
  onChangeTab?: (tab: TabId) => void;
}) {
  const { t: tx } = useTranslation("features");
  if (loading || !data) return <SkeletonGrid />;
  const alerts: {
    severity: "critical" | "warning" | "info";
    title: string;
    detail: string;
    targetTab?: TabId;
    actionLabel?: string;
    meta?: string[];
  }[] = [];
  if (data.outbox.failureRate >= 10)
    alerts.push({
      severity: "critical",
      title: tx("alertsTab.elevatedFailureRate"),
      detail: tx("alertsTab.failureRateDetail", { rate: data.outbox.failureRate }),
      targetTab: "queues",
      actionLabel: tx("alertsTab.inspectQueues"),
    });
  else if (data.outbox.failureRate >= 5)
    alerts.push({
      severity: "warning",
      title: tx("alertsTab.risingFailures"),
      detail: tx("alertsTab.failureRateDetail", { rate: data.outbox.failureRate }),
      targetTab: "queues",
      actionLabel: tx("alertsTab.inspectQueues"),
    });
  if (data.webhooks.deadLetter > 0)
    alerts.push({
      severity: "critical",
      title: tx("alertsTab.webhooksDeadLetter"),
      detail: tx("alertsTab.webhooksDeadLetterDetail", { count: data.webhooks.deadLetter }),
      targetTab: "webhooks",
      actionLabel: tx("alertsTab.inspectWebhooks"),
    });
  if (data.webhooks.invalidSignature > 0)
    alerts.push({
      severity: "critical",
      title: tx("alertsTab.invalidSignatures"),
      detail: tx("alertsTab.invalidSignaturesDetail", { count: data.webhooks.invalidSignature }),
      targetTab: "webhooks",
      actionLabel: tx("alertsTab.inspectWebhooks"),
    });
  if (data.outbox.p95 > 5000)
    alerts.push({
      severity: "warning",
      title: tx("alertsTab.highP95Latency"),
      detail: tx("alertsTab.highP95Detail", { p95: data.outbox.p95 }),
      targetTab: "queues",
      actionLabel: tx("alertsTab.inspectQueues"),
    });
  const unhealthyAccounts = (data.accounts ?? []).filter((a) => !a.healthy);
  if (unhealthyAccounts.length)
    alerts.push({
      severity: "warning",
      title:
        unhealthyAccounts.length === 1
          ? tx("alertsTab.unhealthyAccountSingle")
          : tx("alertsTab.unhealthyAccountMulti", { count: unhealthyAccounts.length }),
      detail: tx("alertsTab.unhealthyAccountDetail"),
      meta: unhealthyAccounts.map((a) => {
        const label = a.display_name || a.phone_number || "Channel account";
        const extra = [a.provider, a.status].filter(Boolean).join(" · ");
        return extra ? `${label} (${extra})` : label;
      }),
      targetTab: "health",
      actionLabel: tx("alertsTab.inspectHealth"),
    });
  if (data.providerLogs.errors > 20)
    alerts.push({
      severity: "warning",
      title: tx("alertsTab.providerErrorSpike"),
      detail: tx("alertsTab.providerErrorSpikeDetail", { count: data.providerLogs.errors }),
      targetTab: "logs",
      actionLabel: tx("alertsTab.inspectLogs"),
    });

  return (
    <Panel
      title={tx("alertsTab.activeAlerts")}
      subtitle={tx("alertsTab.autoGeneratedFromThresholds")}
    >
      {alerts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-2 text-center">
          <CheckCircle2 className="w-8 h-8 text-success" />
          <div className="font-medium">{tx("alertsTab.allSystemsNominal")}</div>
          <div className="text-xs text-muted-foreground">
            {tx("alertsTab.noThresholdsCrossedInThe")}
          </div>
        </div>
      ) : (
        <div className="py-4 space-y-3">
          {alerts.map((a, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className={cn(
                "flex flex-wrap items-start justify-between gap-4 p-4 rounded-[14px] border",
                a.severity === "critical"
                  ? "border-destructive/35 bg-destructive/[0.06]"
                  : a.severity === "warning"
                    ? "border-amber-500/35 bg-amber-500/[0.06]"
                    : "border-[var(--hairline)] bg-[var(--bg-layer-1)]",
              )}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span
                  className={cn(
                    "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px]",
                    a.severity === "critical"
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                  )}
                >
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-foreground">{a.title}</span>
                    <Badge tone={a.severity === "critical" ? "danger" : "warning"}>
                      {a.severity}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{a.detail}</p>
                  {a.meta && a.meta.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {a.meta.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center rounded-full border border-[var(--hairline)] bg-background/85 px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {a.targetTab && onChangeTab && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onChangeTab(a.targetTab!)}
                  className="shrink-0"
                >
                  {a.actionLabel}
                </Button>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone,
  trend,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  sub?: string;
  tone?: "success" | "warning" | "danger";
  trend?: "up" | "down";
}) {
  const toneCls =
    tone === "success"
      ? "text-success"
      : tone === "danger"
        ? "text-destructive"
        : tone === "warning"
          ? "text-amber-500"
          : "text-foreground";
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="layer-2 p-4"
    >
      <div className="flex items-center justify-between">
        <div className="text-xs text-muted-foreground ">{label}</div>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className={cn("mt-2 text-2xl font-display font-semibold", toneCls)}>{value}</div>
      <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
        {trend === "up" && <ArrowUpRight className="w-3 h-3 text-success" />}
        {trend === "down" && <ArrowDownRight className="w-3 h-3 text-destructive" />}
        {sub}
      </div>
    </motion.div>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: typeof Activity;
  label: string;
  value: string | number;
  accent: "success" | "warning" | "danger" | "primary";
}) {
  const cls =
    accent === "success"
      ? "bg-(--brand-soft) text-success"
      : accent === "danger"
        ? "bg-destructive/10 text-destructive"
        : accent === "warning"
          ? "bg-amber-500/10 text-amber-500"
          : "bg-primary/10 text-primary";
  return (
    <div className="layer-2 p-4 flex items-center gap-3">
      <div className={cn("w-9 h-9 grid place-items-center", cls)}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-lg font-semibold">{value}</div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("layer-2 p-4", className)}>
      <div className="mb-3">
        <div className="text-base font-semibold">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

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
    <div className="layer-2">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div>
          <div className="text-base font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {action}
      </div>
      <div className="px-4">{children}</div>
    </div>
  );
}

function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  const cls =
    tone === "success"
      ? "bg-(--brand-soft) text-success"
      : tone === "danger"
        ? "bg-destructive/10 text-destructive"
        : tone === "warning"
          ? "bg-amber-500/10 text-amber-500"
          : "bg-muted text-muted-foreground";
  return (
    <span className={cn("px-2 py-0.5 rounded-control font-medium uppercase text-[11px]", cls)}>
      {children}
    </span>
  );
}

function StatusPill({ status }: { status: "healthy" | "degraded" | "critical" }) {
  const map = {
    healthy: { cls: "bg-(--brand-soft) text-success", label: "Healthy" },
    degraded: { cls: "bg-amber-500/10 text-amber-500", label: "Degraded" },
    critical: { cls: "bg-destructive/10 text-destructive", label: "Critical" },
  } as const;
  const v = map[status];
  return (
    <span className={cn("px-2 py-0.5 rounded-control font-medium uppercase text-[11px]", v.cls)}>
      {v.label}
    </span>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="layer-2 p-4 h-24 animate-pulse" />
      ))}
    </div>
  );
}

function RowSkeleton() {
  return (
    <div className="py-4 space-y-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-10 rounded-control bg-muted/50 animate-pulse" />
      ))}
    </div>
  );
}

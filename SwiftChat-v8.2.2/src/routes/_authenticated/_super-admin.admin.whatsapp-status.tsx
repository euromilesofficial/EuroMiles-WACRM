import { useMemo, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HeartPulse,
  Inbox,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { WhatsAppIntegrationStatus } from "@/components/app/whatsapp/whatsapp-integration-status";
import { WhatsAppHealthChecks } from "@/components/app/whatsapp/whatsapp-health-checks";
import { WhatsAppSecretsChecklist } from "@/components/app/whatsapp/whatsapp-secrets-checklist";
import { WhatsAppWebhookPanel } from "@/components/app/whatsapp/whatsapp-webhook-panel";
import { WhatsAppWebhookDeliveries } from "@/components/app/whatsapp/whatsapp-webhook-deliveries";
import { WhatsAppDeadLetterQueue } from "@/components/app/whatsapp/whatsapp-dead-letter-queue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useChannelAccounts, type ChannelAccountRow } from "@/hooks/use-channel-accounts";
import { useWhatsAppHealth } from "@/hooks/use-whatsapp-health";
import {
  getWhatsAppWebhookStats,
  listWhatsAppFailedWebhooks,
} from "@/lib/messaging/webhook-stats.functions";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/whatsapp-status")({
  head: () => ({
    meta: [
      { title: "WhatsApp Status — Webhooks & Deliveries" },
      {
        name: "description",
        content:
          "Live WhatsApp webhook configuration, health checks, required secrets, and delivery diagnostics for the active workspace.",
      },
      {
        property: "og:title",
        content: "WhatsApp Status — Webhooks & Deliveries",
      },
      {
        property: "og:description",
        content:
          "Callback URL, subscription fields, health probes, and inbound webhook deliveries for the active workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { data: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;
  const { data: accountsData, isLoading: accountsLoading } = useChannelAccounts(workspaceId);
  const health = useWhatsAppHealth(true);
  const statsFn = useServerFn(getWhatsAppWebhookStats);
  const dlqFn = useServerFn(listWhatsAppFailedWebhooks);

  const statsQuery = useQuery({
    queryKey: ["whatsapp-webhook-stats", workspaceId],
    queryFn: () => statsFn({ data: { workspaceId: workspaceId! } }),
    enabled: Boolean(workspaceId),
    refetchInterval: 60_000,
  });

  const dlqQuery = useQuery({
    queryKey: ["whatsapp-webhook-dead-letters", workspaceId, 100],
    queryFn: () => dlqFn({ data: { workspaceId: workspaceId!, limit: 100, includePayload: true } }),
    enabled: Boolean(workspaceId),
    refetchInterval: 60_000,
  });

  const cloudAccounts = useMemo(
    () =>
      ((accountsData?.accounts ?? []) as unknown as ChannelAccountRow[]).filter(
        (a) => a.provider === "whatsapp_cloud" || a.phone_number_id || a.waba_id,
      ),
    [accountsData?.accounts],
  );
  const connectedCount = useMemo(
    () => cloudAccounts.filter((a) => a.status === "connected").length,
    [cloudAccounts],
  );

  const envelopeTotals = useMemo(() => {
    let total = 0;
    let processed = 0;
    let failed = 0;
    for (const s of statsQuery.data?.accounts ?? []) {
      total += s.total ?? 0;
      processed += s.processed ?? 0;
      failed += s.failed ?? 0;
    }
    return { total, processed, failed };
  }, [statsQuery.data]);

  const probeStats = useMemo(() => {
    const accounts = health.data?.accounts ?? [];
    const total = accounts.reduce((n, a) => n + a.checks.length, 0);
    const errors = accounts.reduce(
      (n, a) => n + a.checks.filter((c) => c.status === "error").length,
      0,
    );
    const warnings = accounts.reduce(
      (n, a) => n + a.checks.filter((c) => c.status === "warn").length,
      0,
    );
    return { total, passed: Math.max(0, total - errors - warnings), errors, warnings };
  }, [health.data]);

  const dlqSummary = dlqQuery.data?.summary;

  return (
    <AdminPageShell
      title="WhatsApp Status"
      description="Live webhooks, health probes, required secrets, and delivery diagnostics for the active workspace."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {workspace?.name ? (
            <Badge variant="outline" className="h-9 gap-1.5 px-3 text-xs font-medium">
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
              {workspace.name}
            </Badge>
          ) : null}
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to="/admin/whatsapp">All tenants</Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <StatusKpi
            label="Cloud accounts"
            value={accountsLoading ? null : String(cloudAccounts.length)}
            hint={`${connectedCount} connected`}
            icon={MessageSquare}
          />
          <StatusKpi
            label="Live health probes"
            value={
              health.isLoading && !health.data
                ? null
                : probeStats.total > 0
                  ? `${probeStats.passed}/${probeStats.total}`
                  : "—"
            }
            hint={
              probeStats.errors > 0
                ? `${probeStats.errors} failing · ${probeStats.warnings} warning`
                : probeStats.warnings > 0
                  ? `${probeStats.warnings} warning`
                  : "All checks passing"
            }
            icon={probeStats.errors > 0 ? AlertTriangle : HeartPulse}
            tone={
              probeStats.errors > 0
                ? "text-rose-600 dark:text-rose-400"
                : probeStats.warnings > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
            }
          />
          <StatusKpi
            label="7d envelopes"
            value={statsQuery.isLoading ? null : String(envelopeTotals.total)}
            hint={`${envelopeTotals.processed} processed · ${envelopeTotals.failed} failed`}
            icon={Inbox}
            tone={
              envelopeTotals.failed > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            }
          />
          <StatusKpi
            label="Dead-letter queue"
            value={dlqQuery.isLoading ? null : String(dlqSummary?.total ?? 0)}
            hint={`${dlqSummary?.deadLettered ?? 0} dead-lettered · ${dlqSummary?.retrying ?? 0} retrying`}
            icon={(dlqSummary?.deadLettered ?? 0) > 0 ? ShieldAlert : CheckCircle2}
            tone={
              (dlqSummary?.deadLettered ?? 0) > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            }
          />
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="h-10 flex-wrap">
            <TabsTrigger value="overview">Overview &amp; Health</TabsTrigger>
            <TabsTrigger value="webhooks">Webhooks &amp; Secrets</TabsTrigger>
            <TabsTrigger value="deliveries">Deliveries</TabsTrigger>
            <TabsTrigger value="dlq" className="gap-1.5">
              Dead-Letter Queue
              {(dlqSummary?.total ?? 0) > 0 && (
                <Badge
                  variant={(dlqSummary?.deadLettered ?? 0) > 0 ? "destructive" : "secondary"}
                  className="ml-0.5 h-5 px-1.5 text-[11px]"
                >
                  {dlqSummary?.total}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 mt-0">
            <WhatsAppIntegrationStatus />
            <WhatsAppHealthChecks />
          </TabsContent>

          <TabsContent value="webhooks" className="space-y-6 mt-0">
            <WhatsAppWebhookPanel />
            <WhatsAppSecretsChecklist />
          </TabsContent>

          <TabsContent value="deliveries" className="mt-0">
            <WhatsAppWebhookDeliveries limit={100} />
          </TabsContent>

          <TabsContent value="dlq" className="mt-0">
            <WhatsAppDeadLetterQueue limit={100} />
          </TabsContent>
        </Tabs>
      </div>
    </AdminPageShell>
  );
}

function StatusKpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | null;
  hint?: string;
  icon: ComponentType<{ className?: string }>;
  tone?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Icon className={`h-4 w-4 shrink-0 ${tone ?? "text-muted-foreground"}`} />
        </div>
        {value === null ? (
          <Skeleton className="mt-2 h-7 w-16" />
        ) : (
          <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
        )}
        {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
      </CardContent>
    </Card>
  );
}

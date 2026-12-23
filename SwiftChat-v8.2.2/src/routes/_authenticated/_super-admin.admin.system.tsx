import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Server, Loader2, RefreshCw, Wrench, ExternalLink } from "lucide-react";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getMonitoringSnapshot, retryFailedJobs } from "@/lib/admin/monitoring.functions";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/system")({
  head: () => ({
    meta: [{ title: "Super Admin — System Ops" }, { name: "robots", content: "noindex" }],
  }),
  component: SystemOpsPage,
});

const QUEUES = [
  { key: "workflow" as const, label: "Workflow queue" },
  { key: "campaigns" as const, label: "Campaign dispatch" },
  { key: "outbox" as const, label: "Message outbox" },
  { key: "webhooks" as const, label: "Webhook events" },
];

function QueueDiagnostics() {
  const { t } = useTranslation("admin");
  const runSnapshot = useServerFn(getMonitoringSnapshot);
  const runRetry = useServerFn(retryFailedJobs);
  const [retrying, setRetrying] = useState<string | null>(null);
  const snapshot = useQuery({
    queryKey: ["admin-system-ops-snapshot"],
    queryFn: () => runSnapshot(),
    refetchInterval: 15_000,
  });

  const failedCount = (queue: (typeof QUEUES)[number]["key"]) => {
    const q = snapshot.data?.queues;
    if (!q) return null;
    if (queue === "workflow") return q.workflow.failed;
    if (queue === "campaigns") return q.campaigns.failed;
    if (queue === "outbox") return q.outbox.failed;
    return q.webhooks.failed;
  };

  async function retry(queue: (typeof QUEUES)[number]["key"]) {
    setRetrying(queue);
    try {
      const r = await runRetry({ data: { queue } });
      toast.success(r.retried > 0 ? `Re-queued ${r.retried} job(s)` : "No failed jobs to retry");
      snapshot.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setRetrying(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="p-3 border-b border-[var(--hairline)] flex items-center justify-between">
        <div className="text-base font-semibold">{t("queueDiagnostics.backgroundJobQueues")}</div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => snapshot.refetch()}
          disabled={snapshot.isFetching}
        >
          <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", snapshot.isFetching && "animate-spin")} />
          {t("queueDiagnostics.refresh")}
        </Button>
      </div>
      <div className="divide-y divide-[var(--hairline)]">
        {QUEUES.map((q) => {
          const failed = failedCount(q.key);
          return (
            <div key={q.key} className="p-3 flex items-center justify-between">
              <div>
                <div className="text-base">{q.label}</div>
                <div className="text-xs text-muted-foreground">
                  {failed == null ? "—" : `${failed} failed job(s)`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {failed != null && failed > 0 && (
                  <Badge variant="warning">{t("queueDiagnostics.needsAttention")}</Badge>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={retrying === q.key || !failed}
                  onClick={() => retry(q.key)}
                >
                  {retrying === q.key && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                  {t("queueDiagnostics.retryFailed")}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function SystemOpsPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("systemOpsPage.systemOperations")}
      description={t("systemOpsPage.backgroundJobDiagnosticsAndFailed")}
    >
      <div className="space-y-6">
        <QueueDiagnostics />

        <Card className="p-4">
          <div className="flex items-start gap-3">
            <Wrench className="w-4 h-4 text-muted-foreground mt-0.5" />
            <div className="text-base">
              <div className="font-medium">{t("systemOpsPage.maintenanceMode")}</div>
              <p className="text-muted-foreground text-xs mt-1 max-w-prose">
                {t("systemOpsPage.takingThePlatformOfflineFor")}
              </p>
              <Link
                to="/admin/settings"
                className="inline-flex items-center gap-1 text-primary hover:underline text-xs mt-2"
              >
                {t("systemOpsPage.openSettings")} <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </Card>

        {/*
         * Cache purge and index/migration triggers have no backing in this
         * codebase: there is no server-side cache layer to invalidate (this
         * app is Supabase + edge functions, not a cached read-through
         * service), and running migrations from an admin UI button would be
         * genuinely dangerous without a reviewed, gated workflow. Rather than
         * faking those buttons, this page only exposes the two system-ops
         * actions that have real, safe backing: queue diagnostics/retry
         * (above) and a link to the maintenance-mode setting that already
         * exists. See also: Super Admin → Monitoring for live
         * CPU/memory/provider health.
         */}
        <Card className="p-4 flex items-start gap-3">
          <Server className="w-4 h-4 text-muted-foreground mt-0.5" />
          <p className="text-xs text-muted-foreground max-w-prose">
            {t("systemOpsPage.reindexingAndCachePurgesAren")}{" "}
            <Link to="/admin/monitoring" className="text-primary hover:underline">
              {t("systemOpsPage.monitoring")}
            </Link>
            .
          </p>
        </Card>
      </div>
    </AdminPageShell>
  );
}

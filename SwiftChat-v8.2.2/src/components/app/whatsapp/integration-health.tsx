/**
 * WhatsApp Integration health overview.
 * Ties together account status, outbox/webhook lag, and sync state.
 */
import { useChannelAccounts } from "@/hooks/use-channel-accounts";
import { useMonitoringOverview } from "@/hooks/use-monitoring";
import { useSyncJobs } from "@/hooks/use-sync";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Activity,
  Inbox,
  Webhook,
  RefreshCw,
} from "lucide-react";
import { useTranslation } from "react-i18next";

function StatusPill({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) {
  const Icon = ok ? CheckCircle2 : warn ? AlertTriangle : XCircle;
  const cls = ok ? "text-emerald-600" : warn ? "text-amber-600" : "text-red-600";
  return (
    <div className="flex items-center gap-2 text-base">
      <Icon className={`w-4 h-4 ${cls}`} />
      <span>{label}</span>
    </div>
  );
}

export function WhatsAppIntegrationHealth() {
  const { t } = useTranslation("whatsapp");
  const { data: ws } = useCurrentWorkspace();
  const wsId = ws?.id;
  const accountsQ = useChannelAccounts(wsId);
  const overviewQ = useMonitoringOverview(wsId);
  const jobsQ = useSyncJobs(wsId);

  const accountsData: any = accountsQ.data;
  const accounts: any[] = Array.isArray(accountsData)
    ? accountsData
    : (accountsData?.accounts ?? []);
  const jobsData: any = jobsQ.data;
  const jobs: any[] = Array.isArray(jobsData) ? jobsData : (jobsData?.jobs ?? []);
  const overview: any = overviewQ.data;

  const connected = accounts.filter((a) => a.status === "connected").length;
  const total = accounts.length;
  const failing = accounts.filter((a) => a.health_status && a.health_status !== "healthy").length;

  const outboxLag = overview?.outbox?.pending ?? 0;
  const webhookLag = overview?.webhooks?.pending ?? 0;
  const successRate: number | null = overview?.outbox?.successRate ?? null;
  const recentFailedSync = jobs.find((j) => j.status === "failed");

  return (
    <div className="space-y-6">
      <header>
        <h2 className="font-bold text-xl">{t("whatsAppIntegrationHealth.integrationHealth")}</h2>
        <p className="text-base text-muted-foreground">
          {t("whatsAppIntegrationHealth.endToEndStatusFor")}
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          icon={Activity}
          title={t("whatsAppIntegrationHealth.accounts")}
          value={`${connected}/${total}`}
          sub={failing ? `${failing} unhealthy` : "all healthy"}
          tone={failing ? "warn" : "ok"}
        />
        <Card
          icon={Inbox}
          title={t("whatsAppIntegrationHealth.outboxLag")}
          value={String(outboxLag)}
          sub="queued messages"
          tone={outboxLag > 100 ? "warn" : "ok"}
        />
        <Card
          icon={Webhook}
          title={t("whatsAppIntegrationHealth.webhookQueue")}
          value={String(webhookLag)}
          sub="pending events"
          tone={webhookLag > 100 ? "warn" : "ok"}
        />
        <Card
          icon={RefreshCw}
          title={t("whatsAppIntegrationHealth.success24h")}
          value={successRate != null ? `${(successRate * 100).toFixed(1)}%` : "—"}
          sub="delivery rate"
          tone={successRate != null && successRate < 0.95 ? "warn" : "ok"}
        />
      </div>

      <section className="layer-2 p-4 space-y-3">
        <h3 className="font-medium">{t("whatsAppIntegrationHealth.backgroundWorkers")}</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <StatusPill ok label={t("whatsAppIntegrationHealth.outboxDrainEveryMinute")} />
          <StatusPill ok label={t("whatsAppIntegrationHealth.webhookProcessorEveryMinute")} />
          <StatusPill ok label={t("whatsAppIntegrationHealth.scheduledMessagesEveryMinute")} />
          <StatusPill ok label={t("whatsAppIntegrationHealth.incrementalSyncsEvery5Minutes")} />
          <StatusPill ok label={t("whatsAppIntegrationHealth.expiredMediaCleanupHourly")} />
          <StatusPill
            ok={!recentFailedSync}
            warn={!!recentFailedSync}
            label={recentFailedSync ? "Recent sync failure — check logs" : "No sync failures"}
          />
        </div>
      </section>

      <section className="layer-2 p-4 space-y-2">
        <h3 className="font-medium">
          {t("whatsAppIntegrationHealth.enterpriseReadinessChecklist")}
        </h3>
        <ul className="text-base space-y-1.5 text-foreground/90">
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.signedWebhooksHmacSha256Timing")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.idempotentWebhookProcessingWithSha")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.exponentialBackoffRetryDeadLetter")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.providerAbstractionWhatsappCloudFutu")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.encryptedApiTokensPerWorkspace")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.signedShortLivedMediaUrls")}
          </li>
          <li className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />
            {t("whatsAppIntegrationHealth.realtimeConversationMessageStatusUpd")}
          </li>
          <li className="flex gap-2">
            <Badge variant="outline" className="mt-0.5">
              {t("whatsAppIntegrationHealth.next")}
            </Badge>
            {t("whatsAppIntegrationHealth.aiPoweredAutoReplyRouting")}
          </li>
        </ul>
      </section>
    </div>
  );
}

function Card({
  icon: Icon,
  title,
  value,
  sub,
  tone,
}: {
  icon: any;
  title: string;
  value: string;
  sub: string;
  tone: "ok" | "warn";
}) {
  const toneCls = tone === "warn" ? "text-amber-600" : "text-emerald-600";
  return (
    <div className="layer-2 p-4">
      <div className="flex items-center gap-2 text-base text-muted-foreground">
        <Icon className={`w-4 h-4 ${toneCls}`} />
        {title}
      </div>
      <div className="mt-2 font-display text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

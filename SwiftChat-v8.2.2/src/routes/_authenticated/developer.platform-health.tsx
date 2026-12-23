import { AppTopbar } from "@/components/app/app-topbar";
import { requireOrgRole } from "@/lib/rbac";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getPlatformHealth } from "@/lib/api/platform-health.functions";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Zap,
  Webhook,
  KeyRound,
  ShieldCheck,
  Boxes,
  Timer,
} from "lucide-react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer/platform-health")({
  beforeLoad: requireOrgRole("owner", "admin"),
  staticData: { breadcrumb: "Platform Health" },
  head: () => ({
    meta: [
      { title: "Platform Health" },
      {
        name: "description",
        content:
          "Enterprise integration platform readiness — API, OAuth, webhooks, keys, and integrations.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlatformHealthPage,
  errorComponent: function RouteErrorComponent({ error }) {
    const { t } = useTranslation("developer");
    return (
      <div className="p-6" role="alert">
        <h1 className="font-display text-xl font-semibold">{t("page.platformHealth")}</h1>
        <p className="text-base text-destructive mt-2">{String((error as Error).message)}</p>
      </div>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("developer");
    return <div className="p-6">{t("page.notFound")}</div>;
  },
});

function pct(n: number) {
  return `${(n * 100).toFixed(2)}%`;
}

function StatusPill({ status }: { status: "operational" | "degraded" | "down" }) {
  const map = {
    operational: {
      icon: CheckCircle2,
      variant: "success" as const,
      label: "Operational",
    },
    degraded: {
      icon: AlertTriangle,
      variant: "warning" as const,
      label: "Degraded",
    },
    down: { icon: XCircle, variant: "danger" as const, label: "Down" },
  }[status];
  const Icon = map.icon;
  return (
    <Badge variant={map.variant} className="gap-1.5">
      <Icon className="w-3.5 h-3.5" /> {map.label}
    </Badge>
  );
}

function PlatformHealthPage() {
  const { t } = useTranslation("developer");
  const formatZoned = useZonedDateFormatter();
  const fn = useServerFn(getPlatformHealth);
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform-health"],
    queryFn: () => fn(),
    refetchInterval: 30_000,
  });

  if (isLoading || !data) {
    return (
      <div className="p-6 text-base text-muted-foreground">
        {t("platformHealthPage.loadingPlatformHealth")}
      </div>
    );
  }

  return (
    <>
      <AppTopbar
        title={t("platformHealthPage.platformHealth")}
        subtitle={t("platformHealthPage.apiOauthWebhooksKeysAnd")}
        actions={
          <div className="flex items-center gap-3">
            <DeveloperOrgSwitcher />
            <StatusPill status={data.status} />
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Refreshing" : "Refresh"}
            </Button>
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi
            icon={Zap}
            label={t("platformHealthPage.apiSuccess")}
            value={pct(data.api.success_rate)}
            sub={`${data.api.total.toLocaleString()} requests`}
          />
          <Kpi
            icon={Timer}
            label={t("platformHealthPage.avgLatency")}
            value={`${data.api.avg_latency_ms} ms`}
            sub={`${data.api.rate_limit_hits} rate-limited`}
          />
          <Kpi
            icon={Webhook}
            label={t("platformHealthPage.webhookDelivery")}
            value={pct(data.webhooks.delivery_rate)}
            sub={`${data.webhooks.deliveries.toLocaleString()} attempts`}
          />
          <Kpi
            icon={ShieldCheck}
            label={t("platformHealthPage.activeOauthTokens")}
            value={data.oauth.active_tokens.toLocaleString()}
            sub={`${data.oauth.clients} clients`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="w-4 h-4" /> {t("platformHealthPage.apiGateway")}
              </CardTitle>
              <CardDescription>
                {t("platformHealthPage.versionedRestApiTrafficAcross")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>{t("platformHealthPage.successRate")}</span>
                  <span className="font-mono">{pct(data.api.success_rate)}</span>
                </div>
                <Progress value={data.api.success_rate * 100} />
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Stat
                  label={t("platformHealthPage.text2xx3xx")}
                  value={data.api.success}
                  tone="ok"
                />
                <Stat label="4xx" value={data.api.errors_4xx} tone="warn" />
                <Stat label="5xx" value={data.api.errors_5xx} tone="err" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Webhook className="w-4 h-4" /> {t("platformHealthPage.webhooks")}
              </CardTitle>
              <CardDescription>
                {t("platformHealthPage.outboundDeliveryReliabilityWithHmac")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>{t("platformHealthPage.deliveryRate")}</span>
                  <span className="font-mono">{pct(data.webhooks.delivery_rate)}</span>
                </div>
                <Progress value={data.webhooks.delivery_rate * 100} />
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Stat
                  label={t("platformHealthPage.delivered")}
                  value={data.webhooks.delivered}
                  tone="ok"
                />
                <Stat
                  label={t("platformHealthPage.failed")}
                  value={data.webhooks.failed}
                  tone="err"
                />
                <Stat
                  label={t("platformHealthPage.pending")}
                  value={data.webhooks.pending}
                  tone="warn"
                />
              </div>
              <div className="text-xs text-muted-foreground">
                {t("platformHealthPage.endpointsActive", {
                  active_endpoints: data.webhooks.active_endpoints,
                  endpoints: data.webhooks.endpoints,
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="w-4 h-4" /> {t("platformHealthPage.apiKeys")}
              </CardTitle>
              <CardDescription>
                {t("platformHealthPage.sha256HashedScopedRotatable")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <Stat label={t("platformHealthPage.total")} value={data.keys.total} />
                <Stat label={t("platformHealthPage.active")} value={data.keys.active} tone="ok" />
                <Stat
                  label={t("platformHealthPage.expiring14d")}
                  value={data.keys.expiring_soon}
                  tone="warn"
                />
                <Stat label={t("platformHealthPage.revoked")} value={data.keys.revoked} />
              </div>
              {data.keys.expiring_soon > 0 && (
                <div className="mt-3 text-xs text-amber-600 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />{" "}
                  {t("platformHealthPage.rotateKeysExpiringInThe")}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Boxes className="w-4 h-4" /> {t("platformHealthPage.integrations")}
              </CardTitle>
              <CardDescription>
                {t("platformHealthPage.modularProvidersRegisteredThroughThe")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Stat
                  label={t("platformHealthPage.installed")}
                  value={data.integrations.installed}
                  tone="ok"
                />
                <Stat
                  label={t("platformHealthPage.available")}
                  value={data.integrations.available}
                />
                <Stat
                  label={t("platformHealthPage.oauthCodes24h")}
                  value={data.oauth.codes_last_24h}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("platformHealthPage.productionReadinessChecklist")}
            </CardTitle>
            <CardDescription>
              {t("platformHealthPage.automatedChecksEachItemReflects")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="text-base space-y-2">
              <Check ok={data.api.success_rate >= 0.99}>
                {t("platformHealthPage.apiSuccessRate99")}
              </Check>
              <Check ok={data.api.avg_latency_ms < 500}>
                {t("platformHealthPage.averageApiLatency500Ms")}
              </Check>
              <Check ok={data.webhooks.delivery_rate >= 0.98 || data.webhooks.deliveries === 0}>
                {t("platformHealthPage.webhookDeliveryRate98")}
              </Check>
              <Check ok={data.keys.expiring_soon === 0}>
                {t("platformHealthPage.noApiKeysExpiringIn")}
              </Check>
              <Check ok={data.webhooks.pending < 100}>
                {t("platformHealthPage.webhookQueueDrained100Pending")}
              </Check>
              <Check ok={data.api.errors_5xx === 0}>
                {t("platformHealthPage.no5xxErrorsInThe")}
              </Check>
            </ul>
            <div className="mt-4 text-xs text-muted-foreground">
              {t("platformHealthPage.checkedAt")}{" "}
              {formatZoned(new Date(data.checked_at), { dateStyle: "short", timeStyle: "medium" })}
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon className="w-3.5 h-3.5" /> {label}
        </div>
        <div className="font-display text-2xl font-semibold mt-1">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "ok" | "warn" | "err";
}) {
  const cls =
    tone === "ok"
      ? "text-emerald-600"
      : tone === "warn"
        ? "text-amber-600"
        : tone === "err"
          ? "text-red-600"
          : "";
  return (
    <div className=" rounded-[12px] bg-card border p-2.5">
      <div className={`font-mono text-lg font-semibold ${cls}`}>{value.toLocaleString()}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const { t } = useTranslation("developer");
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
      ) : (
        <AlertTriangle className="w-4 h-4 text-amber-600" />
      )}
      <span className={ok ? "" : "text-amber-700"}>{children}</span>
      {!ok && (
        <Badge variant="outline" className="ml-auto text-xs">
          {t("check.actionNeeded")}
        </Badge>
      )}
    </li>
  );
}

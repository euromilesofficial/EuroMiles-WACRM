/**
 * Gateway health/status widget for the tenant Billing area.
 *
 * Shows, for each gateway available to the active workspace: current
 * connection state, when the last webhook arrived and how many deliveries
 * failed in the selected window. Credentials, webhook URLs and raw error text
 * stay server-side — this widget only renders counters and timestamps.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getWorkspaceGatewayHealth,
  type WorkspaceGatewayHealth,
} from "@/lib/billing/workspace-gateways.functions";

const STATE_META: Record<
  WorkspaceGatewayHealth["state"],
  {
    labelKey:
      | "billing.gatewayHealth.states.healthy"
      | "billing.gatewayHealth.states.degraded"
      | "billing.gatewayHealth.states.failing"
      | "billing.gatewayHealth.states.idle"
      | "billing.gatewayHealth.states.disabled";
    variant: "default" | "secondary" | "destructive" | "outline";
    Icon: typeof Activity;
    tone: string;
  }
> = {
  healthy: {
    labelKey: "billing.gatewayHealth.states.healthy",
    variant: "default",
    Icon: CheckCircle2,
    tone: "text-primary",
  },
  degraded: {
    labelKey: "billing.gatewayHealth.states.degraded",
    variant: "secondary",
    Icon: AlertTriangle,
    tone: "text-muted-foreground",
  },
  failing: {
    labelKey: "billing.gatewayHealth.states.failing",
    variant: "destructive",
    Icon: AlertTriangle,
    tone: "text-destructive",
  },
  idle: {
    labelKey: "billing.gatewayHealth.states.idle",
    variant: "outline",
    Icon: Clock,
    tone: "text-muted-foreground",
  },
  disabled: {
    labelKey: "billing.gatewayHealth.states.disabled",
    variant: "outline",
    Icon: CircleSlash,
    tone: "text-muted-foreground",
  },
};

const WINDOWS = [
  { value: "24", labelKey: "billing.gatewayHealth.windows.h24" },
  { value: "168", labelKey: "billing.gatewayHealth.windows.d7" },
  { value: "720", labelKey: "billing.gatewayHealth.windows.d30" },
] as const;

function relative(iso: string | null, language: string, neverLabel: string, justNowLabel: string) {
  if (!iso) return neverLabel;
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(language || "en", { numeric: "auto", style: "narrow" });
  if (mins < 60) return rtf.format(-mins, "minute");
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return rtf.format(-hrs, "hour");
  return rtf.format(-Math.round(hrs / 24), "day");
}

export function GatewayHealthWidget({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("settings");
  const healthFn = useServerFn(getWorkspaceGatewayHealth);
  const [windowHours, setWindowHours] = useState("24");

  const q = useQuery({
    queryKey: ["billing", "gateway-health", workspaceId, windowHours],
    queryFn: () =>
      healthFn({ data: { workspace_id: workspaceId, window_hours: Number(windowHours) } }),
    refetchInterval: 60_000,
  });

  const gateways = q.data?.gateways ?? [];
  const failing = gateways.filter((g) => g.state === "failing").length;
  const neverLabel = t("billing.gatewayHealth.never");
  const justNowLabel = t("billing.gatewayHealth.justNow");

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4 shrink-0" />
            {t("billing.gatewayHealth.title")}
          </CardTitle>
          <CardDescription>
            {t("billing.gatewayHealth.description")}
            {failing > 0 && (
              <span className="text-destructive">
                {" "}
                {t("billing.gatewayHealth.failingCount", { count: failing })}
              </span>
            )}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Select value={windowHours} onValueChange={setWindowHours}>
            <SelectTrigger className="h-8 w-[150px] rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOWS.map((w) => (
                <SelectItem key={w.value} value={w.value}>
                  {t(w.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="iconSM"
            variant="outline"
            className="rounded-full shrink-0"
            onClick={() => q.refetch()}
            disabled={q.isFetching}
            aria-label={t("billing.gatewayHealth.refreshAria")}
          >
            {q.isFetching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-2">
        {q.isLoading && (
          <>
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </>
        )}

        {q.isError && (
          <p className="text-base text-destructive">{t("billing.gatewayHealth.loadError")}</p>
        )}

        {!q.isLoading && !q.isError && gateways.length === 0 && (
          <p className="text-base text-muted-foreground">{t("billing.gatewayHealth.empty")}</p>
        )}

        {gateways.map((g) => {
          const meta = STATE_META[g.state];
          return (
            <div key={g.id} className="layer-2 p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <meta.Icon className={`w-4 h-4 shrink-0 ${meta.tone}`} />
                <div className="min-w-0">
                  <div className="text-base font-medium truncate">
                    {g.displayName}
                    {g.isDefault && (
                      <Badge variant="outline" className="ml-2 text-xs">
                        {t("billing.gatewayHealth.defaultBadge")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground capitalize">
                    {t("billing.gatewayHealth.mode", { mode: g.mode })}
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <div className="text-muted-foreground">
                  {t("billing.gatewayHealth.lastWebhook")}
                </div>
                <div className="font-medium">
                  {relative(g.lastWebhookAt, i18n.language, neverLabel, justNowLabel)}
                </div>
              </div>

              <div className="text-xs">
                <div className="text-muted-foreground">{t("billing.gatewayHealth.failures")}</div>
                <div className={`font-medium ${g.failures > 0 ? "text-destructive" : ""}`}>
                  {g.failures} / {g.deliveries}
                </div>
              </div>

              <Badge variant={meta.variant}>{t(meta.labelKey)}</Badge>
            </div>
          );
        })}

        {q.data && (
          <p className="text-xs text-muted-foreground pt-1">
            {t("billing.gatewayHealth.windowFooter", {
              hours: q.data.windowHours,
              when: relative(q.data.generatedAt, i18n.language, neverLabel, justNowLabel),
            })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

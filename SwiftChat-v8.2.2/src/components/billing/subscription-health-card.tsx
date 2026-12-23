/**
 * SubscriptionHealthCard — compact status snapshot of the active org's
 * subscription. Highlights trial expiry, past-due, grace period, and
 * cancellation. Data is realtime-friendly (uses the shared
 * `my-subscription` query key so mutations elsewhere refresh it).
 */
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, CreditCard, Pause, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrganization } from "@/hooks/use-organization";
import { getMySubscription } from "@/lib/billing/plans.functions";

interface Sub {
  status?: string;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean | null;
  grace_period_ends_at?: string | null;
  suspended_at?: string | null;
  plan?: { name?: string; tier?: string } | null;
}

interface StatusMeta {
  label: string;
  tone: "default" | "secondary" | "destructive" | "outline";
  icon: ReactNode;
  detail?: string;
}

function formatRemaining(iso: string, locale: string): string {
  const diffSec = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
  if (diffSec < 60) return rtf.format(diffSec, "second");
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return rtf.format(mins, "minute");
  const hours = Math.round(mins / 60);
  if (hours < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

export function SubscriptionHealthCard({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation("settings");
  const locale = i18n.language || "en";
  const { active } = useActiveOrganization();
  const fetchSub = useServerFn(getMySubscription);
  const q = useQuery({
    queryKey: ["my-subscription", active?.id],
    queryFn: () => fetchSub({ data: { organization_id: active!.id } }),
    enabled: !!active?.id,
    staleTime: 30_000,
  });

  if (q.isLoading) return <Skeleton className="h-32 w-full" />;
  const sub = (q.data as Sub | null) ?? null;
  const meta = describe(sub, t, locale);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-base font-medium">
          <span className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden />
            {t("billing.subscriptionHealth.title")}
          </span>
          <Badge variant={meta.tone} className="gap-1 capitalize">
            {meta.icon}
            {meta.label}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <p className="text-lg font-semibold">
            {sub?.plan?.name ?? t("billing.subscriptionHealth.noPlan")}
          </p>
          {meta.detail && <p className="text-xs text-muted-foreground">{meta.detail}</p>}
        </div>
        {!compact && (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link to="/portal">{t("billing.subscriptionHealth.manageBilling")}</Link>
            </Button>
            {sub?.status !== "active" && (
              <Button asChild size="sm" variant="outline">
                <Link to="/portal">{t("billing.subscriptionHealth.upgrade")}</Link>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function describe(sub: Sub | null, t: TFunction<"settings">, locale: string): StatusMeta {
  if (!sub) {
    return {
      label: t("billing.subscriptionHealth.statuses.none"),
      tone: "outline",
      icon: <AlertTriangle className="h-3 w-3" aria-hidden />,
    };
  }
  const now = Date.now();

  if (sub.suspended_at) {
    return {
      label: t("billing.subscriptionHealth.statuses.suspended"),
      tone: "destructive",
      icon: <ShieldAlert className="h-3 w-3" aria-hidden />,
      detail: t("billing.subscriptionHealth.details.suspended"),
    };
  }
  if (sub.grace_period_ends_at && new Date(sub.grace_period_ends_at).getTime() > now) {
    return {
      label: t("billing.subscriptionHealth.statuses.gracePeriod"),
      tone: "destructive",
      icon: <ShieldAlert className="h-3 w-3" aria-hidden />,
      detail: t("billing.subscriptionHealth.details.graceEnds", {
        when: formatRemaining(sub.grace_period_ends_at, locale),
      }),
    };
  }
  if (sub.status === "trialing" && sub.trial_ends_at) {
    return {
      label: t("billing.subscriptionHealth.statuses.trial"),
      tone: "secondary",
      icon: <Clock className="h-3 w-3" aria-hidden />,
      detail: t("billing.subscriptionHealth.details.trialEnds", {
        when: formatRemaining(sub.trial_ends_at, locale),
      }),
    };
  }
  if (sub.status === "past_due") {
    return {
      label: t("billing.subscriptionHealth.statuses.pastDue"),
      tone: "destructive",
      icon: <AlertTriangle className="h-3 w-3" aria-hidden />,
      detail: t("billing.subscriptionHealth.details.pastDue"),
    };
  }
  if (sub.status === "paused") {
    return {
      label: t("billing.subscriptionHealth.statuses.paused"),
      tone: "secondary",
      icon: <Pause className="h-3 w-3" aria-hidden />,
      detail: t("billing.subscriptionHealth.details.paused"),
    };
  }
  if (sub.status === "canceled") {
    return {
      label: t("billing.subscriptionHealth.statuses.canceled"),
      tone: "outline",
      icon: <AlertTriangle className="h-3 w-3" aria-hidden />,
    };
  }
  if (sub.status === "active") {
    const renew = sub.current_period_end
      ? t("billing.subscriptionHealth.details.renews", {
          when: formatRemaining(sub.current_period_end, locale),
        })
      : undefined;
    const detail = sub.cancel_at_period_end
      ? t("billing.subscriptionHealth.details.cancelsAtPeriodEnd")
      : renew;
    return {
      label: t("billing.subscriptionHealth.statuses.active"),
      tone: "default",
      icon: <CheckCircle2 className="h-3 w-3" aria-hidden />,
      detail,
    };
  }
  return {
    label: sub.status ?? t("billing.subscriptionHealth.statuses.unknown"),
    tone: "outline",
    icon: <AlertTriangle className="h-3 w-3" aria-hidden />,
  };
}

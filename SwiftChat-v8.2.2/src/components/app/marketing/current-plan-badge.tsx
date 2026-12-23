/**
 * "You're on <plan>" banner + per-card current-plan marker for the public
 * pricing surfaces. Renders nothing for signed-out visitors.
 */

import { Link } from "@tanstack/react-router";
import { BadgeCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import { planStatusDetail, planStatusLabel, type MyPlanSummary } from "@/lib/billing/public-plans";
import { useTranslation } from "react-i18next";

/** Banner shown above the plan cards. */
export function CurrentPlanBanner({ subscription }: { subscription: MyPlanSummary | null }) {
  const { t } = useTranslation("campaigns");
  if (!subscription) return null;
  const detail = planStatusDetail(subscription);
  const isTrial = subscription.status === "trialing";

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-none border-t border-border bg-muted/50 px-4 py-2 text-base">
      <BadgeCheck className="w-4 h-4 text-accent shrink-0" aria-hidden />
      <span className="text-foreground">
        {t("currentPlanBanner.youReOn")}{" "}
        <strong className="text-base font-semibold">{subscription.plan_name ?? "your current plan"}</strong>
      </span>
      <Badge
        variant={isTrial ? "brand" : "neutral"}
        appearance={isTrial ? "solid" : "soft"}
        className="uppercase text-[11px]"
      >
        {planStatusLabel(subscription.status)}
      </Badge>
      {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
      <Link to="/billing" className="text-accent hover:underline text-xs font-medium">
        {t("currentPlanBanner.manageBilling")}
      </Link>
    </div>
  );
}

/** True when a catalog plan is the visitor's active plan. */
export function isCurrentPlan(planCode: string, subscription: MyPlanSummary | null): boolean {
  return Boolean(subscription?.plan_code && subscription.plan_code === planCode);
}

/** Small pill rendered inside the matching plan card. */
export function CurrentPlanPill({ subscription }: { subscription: MyPlanSummary | null }) {
  const { t } = useTranslation("campaigns");
  if (!subscription) return null;
  return (
    <Badge variant="brand" className="gap-1 uppercase text-[11px]">
      <BadgeCheck className="w-3 h-3" aria-hidden /> {t("currentPlanPill.currentPlan")}
    </Badge>
  );
}

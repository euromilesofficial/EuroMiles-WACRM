import { useTranslation } from "react-i18next";
import { WidgetCard, type WidgetCardProps } from "./widget-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "./format";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useTenantCurrency } from "@/hooks/use-currency";

export type SubscriptionCardProps = Omit<WidgetCardProps, "children"> & {
  planName: string;
  status?: "active" | "trialing" | "past_due" | "canceled";
  amount?: number;
  currency?: string;
  interval?: "month" | "year";
  seats?: { used: number; total: number };
  renewsAt?: Date | string;
  features?: string[];
  onManage?: () => void;
  onUpgrade?: () => void;
  cta?: ReactNode;
};

const statusStyles: Record<NonNullable<SubscriptionCardProps["status"]>, string> = {
  active: "bg-success-muted text-success",
  trialing: "bg-info-muted text-info",
  past_due: "bg-danger-muted text-danger",
  canceled: "bg-muted text-muted-foreground",
};

const statusKeys: Record<
  NonNullable<SubscriptionCardProps["status"]>,
  | "widgets.subscriptionCard.status.active"
  | "widgets.subscriptionCard.status.trialing"
  | "widgets.subscriptionCard.status.past_due"
  | "widgets.subscriptionCard.status.canceled"
> = {
  active: "widgets.subscriptionCard.status.active",
  trialing: "widgets.subscriptionCard.status.trialing",
  past_due: "widgets.subscriptionCard.status.past_due",
  canceled: "widgets.subscriptionCard.status.canceled",
};

const intervalKeys: Record<
  NonNullable<SubscriptionCardProps["interval"]>,
  "widgets.subscriptionCard.intervals.month" | "widgets.subscriptionCard.intervals.year"
> = {
  month: "widgets.subscriptionCard.intervals.month",
  year: "widgets.subscriptionCard.intervals.year",
};

export function SubscriptionCard({
  planName,
  status = "active",
  amount,
  currency,
  interval = "month",
  seats,
  renewsAt,
  features,
  onManage,
  onUpgrade,
  cta,
  ...card
}: SubscriptionCardProps) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  // The caller may omit `currency`; the tenant's fills in rather than dollars.
  const tenantCurrency = useTenantCurrency();
  const resolvedCurrency = currency ?? tenantCurrency;
  return (
    <WidgetCard {...card}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-semibold text-foreground">{planName}</span>
            <Badge variant="secondary" className={cn("border-0", statusStyles[status])}>
              {t(statusKeys[status])}
            </Badge>
          </div>
          {amount !== undefined && (
            <div className="mt-1 text-base text-muted-foreground">
              <span className="font-display text-2xl font-semibold  text-foreground">
                {formatCurrency(amount, resolvedCurrency, locale)}
              </span>
              <span> / {t(intervalKeys[interval])}</span>
            </div>
          )}
        </div>
        {seats && (
          <div className="text-right text-xs text-muted-foreground">
            <div className="font-display text-lg font-semibold text-foreground ">
              {seats.used}
              <span className="text-base font-normal text-muted-foreground"> / {seats.total}</span>
            </div>
            {t("widgets.subscriptionCard.seatsUsed")}
          </div>
        )}
      </div>

      {features && features.length > 0 && (
        <ul className="mt-4 grid gap-1.5">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-2 text-xs text-foreground">
              <Check className="h-3.5 w-3.5 text-success" aria-hidden />
              {f}
            </li>
          ))}
        </ul>
      )}

      {renewsAt && (
        <div className="mt-4 text-xs text-muted-foreground">
          {t("widgets.subscriptionCard.renews", {
            date: new Intl.DateTimeFormat(locale).format(new Date(renewsAt)),
          })}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        {cta ?? (
          <>
            {onManage && (
              <Button variant="outline" size="sm" onClick={onManage}>
                {t("widgets.subscriptionCard.managePlan")}
              </Button>
            )}
            {onUpgrade && (
              <Button size="sm" onClick={onUpgrade}>
                {t("widgets.subscriptionCard.upgrade")}
              </Button>
            )}
          </>
        )}
      </div>
    </WidgetCard>
  );
}

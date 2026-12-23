/**
 * Upgrade / downgrade dialog.
 *
 * Step 1 — pick a plan (monthly / yearly)
 * Step 2 — review the change: direction, proration, what you gain or lose,
 *          and whether the gateway will ask for payment
 * Step 3 — confirm → applied locally, scheduled for renewal, or redirected to
 *          the hosted checkout page (which returns to /billing?checkout=)
 */

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownRight, ArrowUpRight, Check, ExternalLink, Loader2, Minus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/shared/components/segmented-control";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { beginPlanChange, previewPlanChange } from "@/lib/billing/plan-change.functions";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
export type CatalogPlan = {
  code: string;
  name: string;
  price_cents: number;
  currency: string;
  interval: string;
  tier: string;
  highlight: boolean;
};

export function PlanChangeDialog({
  open,
  onOpenChange,
  plans,
  currentCode,
  organizationId,
  workspaceId,
  initialPlanCode,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plans: CatalogPlan[];
  currentCode: string | null;
  organizationId: string;
  workspaceId?: string | null;
  initialPlanCode?: string | undefined;
  onApplied: () => void;
}) {
  const { t, i18n } = useTranslation("settings");
  const money = useCurrencyFormatter({
    locale: i18n.language || "en",
    fromCents: true,
    maximumFractionDigits: 0,
  });
  const zonedDate = useZonedDateFormatter();
  const [interval, setBillingInterval] = useState<"month" | "year">("month");
  const [selected, setSelected] = useState<string | null>(initialPlanCode ?? null);
  const [atPeriodEnd, setAtPeriodEnd] = useState<boolean | null>(null);

  const previewFn = useServerFn(previewPlanChange);
  const beginFn = useServerFn(beginPlanChange);

  useEffect(() => {
    if (!open) return;
    setSelected(initialPlanCode ?? null);
    setAtPeriodEnd(null);
    const p = plans.find((x) => x.code === initialPlanCode);
    if (p?.interval === "year") setBillingInterval("year");
  }, [open, initialPlanCode, plans]);

  const previewQ = useQuery({
    queryKey: ["plan-change-preview", organizationId, workspaceId, selected],
    queryFn: () =>
      previewFn({
        data: {
          organization_id: organizationId,
          workspace_id: workspaceId ?? null,
          plan_code: selected!,
        },
      }),
    enabled: open && !!selected,
  });
  const preview = previewQ.data;

  const effectiveAtPeriodEnd = atPeriodEnd ?? preview?.recommended_at_period_end ?? false;
  // Paid plan with no gateway to sell it: only the platform team can activate it.
  const manualActivationNeeded =
    !!preview && !preview.requires_checkout && Number(preview.target_plan.price_cents ?? 0) > 0;

  const beginMut = useMutation({
    mutationFn: () =>
      beginFn({
        data: {
          organization_id: organizationId,
          workspace_id: workspaceId ?? null,
          plan_code: selected!,
          at_period_end: effectiveAtPeriodEnd,
          return_url: `${window.location.origin}/billing`,
          cancel_url: `${window.location.origin}/billing`,
        },
      }),
    onSuccess: (res) => {
      if (res.mode === "checkout") {
        toast.info(t("billing.planChange.toasts.redirecting"));
        window.location.assign(res.url);
        return;
      }
      onOpenChange(false);
      toast.success(
        res.mode === "scheduled"
          ? res.effective_date
            ? t("billing.planChange.toasts.scheduledFor", {
                date: zonedDate(res.effective_date, { dateStyle: "short" }),
              })
            : t("billing.planChange.toasts.scheduledRenewal")
          : t("billing.planChange.toasts.updated"),
      );
      onApplied();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const items = useMemo(() => plans.filter((p) => p.interval === interval), [plans, interval]);

  const formatInterval = (val: string) => {
    if (val === "month") return t("billing.planChange.unitInterval.month");
    if (val === "year") return t("billing.planChange.unitInterval.year");
    return val;
  };

  const formatDirection = (dir: string) => {
    if (dir === "upgrade") return t("billing.planChange.directions.upgrade");
    if (dir === "downgrade") return t("billing.planChange.directions.downgrade");
    if (dir === "same") return t("billing.planChange.directions.same");
    return dir;
  };

  const dirIcon =
    preview?.direction === "upgrade" ? (
      <ArrowUpRight className="size-4 text-whatsapp" />
    ) : preview?.direction === "downgrade" ? (
      <ArrowDownRight className="size-4 text-muted-foreground" />
    ) : (
      <Minus className="size-4 text-muted-foreground" />
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {selected ? t("billing.planChange.title.review") : t("billing.planChange.title.change")}
          </DialogTitle>
          <DialogDescription>
            {selected
              ? t("billing.planChange.description.review")
              : t("billing.planChange.description.change")}
          </DialogDescription>
        </DialogHeader>

        {!selected ? (
          <>
            <div className="flex justify-center">
              <SegmentedControl
                ariaLabel={t("billing.planChange.intervalAria")}
                value={interval}
                onChange={(v) => setBillingInterval(v)}
                options={[
                  { value: "month", label: t("billing.planChange.intervals.month") },
                  { value: "year", label: t("billing.planChange.intervals.year") },
                ]}
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {items.map((p) => {
                const isCurrent = p.code === currentCode;
                return (
                  <button
                    key={p.code}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setSelected(p.code)}
                    className={`layer-2 p-4 text-left transition disabled:opacity-60 ${
                      p.highlight ? "outline-2 outline-[var(--brand-primary)]" : ""
                    } ${isCurrent ? "" : "hover:bg-[var(--bg-row-hover)]"}`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs capitalize text-muted-foreground">{p.tier}</div>
                      </div>
                      {isCurrent ? (
                        <Badge variant="outline">{t("billing.planChange.badges.current")}</Badge>
                      ) : p.highlight ? (
                        <Badge variant="secondary">{t("billing.planChange.badges.popular")}</Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 text-base">
                      {money(p.price_cents, p.currency)} / {formatInterval(p.interval)}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : previewQ.isLoading ? (
          <div className="flex items-center gap-2 p-6 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("billing.planChange.calculating")}
          </div>
        ) : previewQ.isError ? (
          <p className="p-4 text-base text-destructive">{(previewQ.error as Error).message}</p>
        ) : preview ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 layer-2 p-4">
              <span className="text-base text-muted-foreground">
                {preview.current_plan?.name ?? t("billing.planChange.noPlan")}
              </span>
              {dirIcon}
              <span className="font-medium">{preview.target_plan.name}</span>
              <Badge
                variant={preview.direction === "downgrade" ? "outline" : "secondary"}
                className="capitalize"
              >
                {formatDirection(preview.direction)}
              </Badge>
              <span className="ml-auto text-base">
                {money(preview.target_plan.price_cents, preview.target_plan.currency)} /{" "}
                {formatInterval(preview.target_plan.interval)}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="layer-2 p-4 text-base">
                <p className="font-medium">{t("billing.planChange.billingTitle")}</p>
                {preview.proration_credit_cents > 0 && (
                  <p className="mt-1 text-muted-foreground">
                    {t("billing.planChange.unusedCredit", {
                      amount: money(preview.proration_credit_cents, preview.currency),
                    })}
                  </p>
                )}
                <p className="mt-1 text-muted-foreground">
                  {effectiveAtPeriodEnd
                    ? t("billing.planChange.billingNotes.atRenewal")
                    : preview.requires_checkout
                      ? t("billing.planChange.billingNotes.dueToday", {
                          amount: money(preview.amount_due_now_cents, preview.currency),
                        })
                      : manualActivationNeeded
                        ? t("billing.planChange.billingNotes.manualActivation")
                        : t("billing.planChange.billingNotes.noPayment")}
                </p>
                {preview.checkout_provider && !effectiveAtPeriodEnd && (
                  <p className="mt-1 text-xs text-muted-foreground capitalize">
                    {t("billing.planChange.viaProvider", { provider: preview.checkout_provider })}
                  </p>
                )}
              </div>
              <div className="layer-2 p-4 text-base">
                <p className="font-medium">{t("billing.planChange.takesEffect")}</p>
                <p className="mt-1 text-muted-foreground">
                  {effectiveAtPeriodEnd && preview.effective_date
                    ? zonedDate(preview.effective_date, { dateStyle: "short" })
                    : effectiveAtPeriodEnd
                      ? t("billing.planChange.effectWhen.atRenewal")
                      : t("billing.planChange.effectWhen.immediately")}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant={!effectiveAtPeriodEnd ? "default" : "outline"}
                    onClick={() => setAtPeriodEnd(false)}
                  >
                    {t("billing.planChange.buttons.now")}
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveAtPeriodEnd ? "default" : "outline"}
                    onClick={() => setAtPeriodEnd(true)}
                    disabled={!preview.current_plan}
                  >
                    {t("billing.planChange.buttons.atRenewal")}
                  </Button>
                </div>
              </div>
            </div>

            {(preview.gains.length > 0 || preview.losses.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {preview.gains.length > 0 && (
                  <ul className="space-y-1 text-base">
                    {preview.gains.map((g) => (
                      <li
                        key={g}
                        className="flex items-start gap-2 capitalize text-muted-foreground"
                      >
                        <Check className="mt-0.5 size-4 shrink-0 text-whatsapp" /> {g}
                      </li>
                    ))}
                  </ul>
                )}
                {preview.losses.length > 0 && (
                  <ul className="space-y-1 text-base">
                    {preview.losses.map((l) => (
                      <li
                        key={l}
                        className="flex items-start gap-2 capitalize text-muted-foreground"
                      >
                        <Minus className="mt-0.5 size-4 shrink-0 text-destructive" />{" "}
                        {t("billing.planChange.youLose", { item: l })}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : null}

        <DialogFooter>
          {selected && (
            <Button
              variant="outline"
              onClick={() => setSelected(null)}
              disabled={beginMut.isPending}
            >
              {t("billing.planChange.buttons.back")}
            </Button>
          )}
          <Button
            disabled={
              !selected || previewQ.isLoading || beginMut.isPending || preview?.direction === "same"
            }
            onClick={() => beginMut.mutate()}
          >
            {beginMut.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {preview?.requires_checkout && !effectiveAtPeriodEnd ? (
              <>
                {t("billing.planChange.buttons.continueCheckout")}{" "}
                <ExternalLink className="ml-1 size-3.5" />
              </>
            ) : effectiveAtPeriodEnd ? (
              t("billing.planChange.buttons.scheduleChange")
            ) : (
              t("billing.planChange.buttons.confirmChange")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  CreditCard,
  Pause,
  Play,
  XCircle,
  Sparkles,
  Loader2,
  ArrowUpRight,
} from "lucide-react";

import { AppTopbar } from "@/components/app/app-topbar";
import { useActiveOrganization } from "@/hooks/use-organization";
import {
  listPublicPlans,
  getMySubscription,
  cancelSubscriptionForOrg,
  pauseSubscription,
  resumeSubscription,
  startTrial,
  recommendPlan,
} from "@/lib/billing/plans.functions";
import { PlanChangeDialog } from "@/components/app/billing/plan-change-dialog";
import { CheckoutReturnBanner } from "@/components/app/billing/checkout-return-banner";

import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/pro-patterns";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { toast } from "sonner";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
type BillingSearch = { plan?: string; checkout?: "success" | "cancel"; intent?: string };

export const Route = createFileRoute("/_authenticated/billing")({
  staticData: { breadcrumb: "Billing" },
  validateSearch: (search: Record<string, unknown>): BillingSearch => ({
    plan: typeof search["plan"] === "string" ? (search["plan"] as string) : undefined,
    checkout:
      search["checkout"] === "success" || search["checkout"] === "cancel"
        ? (search["checkout"] as "success" | "cancel")
        : undefined,
    intent: typeof search["intent"] === "string" ? (search["intent"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Billing" },
      { name: "description", content: "Manage your subscription, seats, and invoices." },
    ],
  }),
  component: BillingPage,
});

function BillingPage() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const fmt = useCurrencyFormatter({
    locale: i18n.language || "en",
    fromCents: true,
    maximumFractionDigits: 0,
  });
  const zonedDate = useZonedDateFormatter();
  const orgs = useActiveOrganization();
  const orgId = orgs.active?.id;

  const listPlansFn = useServerFn(listPublicPlans);
  const getSubFn = useServerFn(getMySubscription);
  const recFn = useServerFn(recommendPlan);
  const cancelFn = useServerFn(cancelSubscriptionForOrg);
  const pauseFn = useServerFn(pauseSubscription);
  const resumeFn = useServerFn(resumeSubscription);
  const trialFn = useServerFn(startTrial);

  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const [changeOpen, setChangeOpen] = useState(false);
  const [presetPlan, setPresetPlan] = useState<string | undefined>(undefined);

  // Deep link: /billing?plan=professional opens the review step directly.
  useEffect(() => {
    if (!search.plan) return;
    setPresetPlan(search.plan);
    setChangeOpen(true);
    void navigate({
      search: (prev: BillingSearch) => ({ ...prev, plan: undefined }),
      replace: true,
    });
  }, [search.plan, navigate]);

  const plansQ = useQuery({ queryKey: ["public-plans"], queryFn: () => listPlansFn() });
  const subQ = useQuery({
    queryKey: ["my-subscription", orgId],
    queryFn: () => getSubFn({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
  });
  const recQ = useQuery({
    queryKey: ["plan-recommendation", orgId],
    queryFn: () => recFn({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["my-subscription", orgId] });
    qc.invalidateQueries({ queryKey: ["plan-recommendation", orgId] });
  };

  const cancelMut = useMutation({
    mutationFn: (v: { at_period_end: boolean; reason?: string }) =>
      cancelFn({ data: { organization_id: orgId!, ...v } }),
    onSuccess: () => {
      toast.success(t("settings:routes.billingPage.toasts.canceled"));
      invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const pauseMut = useMutation({
    mutationFn: () => pauseFn({ data: { organization_id: orgId! } }),
    onSuccess: () => {
      toast.success(t("settings:routes.billingPage.toasts.paused"));
      invalidate();
    },
  });
  const resumeMut = useMutation({
    mutationFn: () => resumeFn({ data: { organization_id: orgId! } }),
    onSuccess: () => {
      toast.success(t("settings:routes.billingPage.toasts.resumed"));
      invalidate();
    },
  });
  const trialMut = useMutation({
    mutationFn: (plan_code: string) => trialFn({ data: { organization_id: orgId!, plan_code } }),
    onSuccess: () => {
      toast.success(t("settings:routes.billingPage.toasts.trialStarted"));
      invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const sub = subQ.data as null | {
    id: string;
    status: string;
    trial_ends_at: string | null;
    cancel_at: string | null;
    current_period_end: string | null;
    plan: {
      id: string;
      code: string;
      name: string;
      tier: string;
      price_cents: number;
      currency: string;
      interval: string;
      features: Record<string, unknown>;
      limits: Record<string, unknown>;
    };
  };
  const plans = (plansQ.data ?? []) as Array<{
    id: string;
    code: string;
    name: string;
    tier: string;
    price_cents: number;
    currency: string;
    interval: string;
    highlight: boolean;
  }>;
  const rec = recQ.data as
    | {
        recommended_plan: { code: string; name: string } | null;
        reason: string;
        observed_peak: number;
      }
    | undefined;

  const featureBullets = useMemo(() => {
    if (!sub?.plan) return [] as string[];
    const l = sub.plan.limits as Record<string, unknown>;
    const f = sub.plan.features as Record<string, unknown>;
    const items: string[] = [];
    const loc = i18n.language || "en";
    if (l.messages_per_month)
      items.push(
        l.messages_per_month === -1
          ? t("settings:routes.billingPage.features.unlimitedMessages")
          : t("settings:routes.billingPage.features.messagesPerMonth", {
              countFormatted: Number(l.messages_per_month).toLocaleString(loc),
            }),
      );
    if (l.agents)
      items.push(
        l.agents === -1
          ? t("settings:routes.billingPage.features.unlimitedAgents")
          : t("settings:routes.billingPage.features.agents", { count: Number(l.agents) }),
      );
    if (f.ai) items.push(t("settings:routes.billingPage.features.aiStudio"));
    if (f.automations) items.push(t("settings:routes.billingPage.features.automations"));
    if (f.api) items.push(t("settings:routes.billingPage.features.apiAccess"));
    return items;
  }, [sub, t, i18n.language]);

  const formatInterval = (interval: string) => {
    if (interval === "month") return t("settings:billing.planChange.unitInterval.month");
    if (interval === "year") return t("settings:billing.planChange.unitInterval.year");
    return interval;
  };

  const statusBadge = (s: string) => {
    const map: Record<
      string,
      { variant: "default" | "secondary" | "outline" | "destructive"; label: string }
    > = {
      active: { variant: "default", label: t("settings:routes.billing.subStatuses.active") },
      trialing: { variant: "secondary", label: t("settings:routes.billing.subStatuses.trialing") },
      paused: { variant: "outline", label: t("settings:routes.billing.subStatuses.paused") },
      canceled: {
        variant: "destructive",
        label: t("settings:routes.billing.subStatuses.canceled"),
      },
      past_due: {
        variant: "destructive",
        label: t("settings:routes.billing.subStatuses.past_due"),
      },
    };
    const meta = map[s];
    return (
      <Badge variant={(meta?.variant ?? "outline") as never}>
        {meta?.label ?? s.replace(/_/g, " ")}
      </Badge>
    );
  };

  const isPaused = sub?.status === "paused";
  const isActive = sub?.status === "active" || sub?.status === "trialing";

  return (
    <>
      <AppTopbar
        title={t("settings:routes.billingPage.title")}
        subtitle={t("settings:routes.billingPage.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl mx-auto">
        {search.checkout && search.intent && orgId && (
          <CheckoutReturnBanner
            organizationId={orgId}
            intentId={search.intent}
            canceled={search.checkout === "cancel"}
            onSettled={invalidate}
            onDismiss={() =>
              void navigate({
                search: (prev: BillingSearch) => ({
                  ...prev,
                  checkout: undefined,
                  intent: undefined,
                }),
                replace: true,
              })
            }
          />
        )}
        {orgs.isLoading || subQ.isLoading ? (
          <div className="layer-2 p-8 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />{" "}
            {t("settings:routes.billing.currentPlan.loading")}
          </div>
        ) : !orgId ? (
          <div className="rounded-control border border-destructive/30 bg-destructive/5 p-6">
            <h3 className="font-display text-lg font-semibold">
              {t("settings:routes.billingPage.orgSetupTitle")}
            </h3>
            <p className="mt-1 text-base text-muted-foreground">
              {t("settings:routes.billingPage.orgSetupDescription")}
            </p>
          </div>
        ) : !sub ? (
          <NoSubscription
            plans={plans}
            onStartTrial={(code) => trialMut.mutate(code)}
            pending={trialMut.isPending}
          />
        ) : (
          <>
            <section className="layer-2 p-6">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="uppercase text-[11px] text-accent font-medium">
                      {t("settings:routes.billing.currentPlan.title")}
                    </p>
                    {statusBadge(sub.status)}
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-semibold">{sub.plan.name}</h3>
                  <p className="text-base text-muted-foreground mt-1">
                    {fmt(sub.plan.price_cents, sub.plan.currency)} /{" "}
                    {formatInterval(sub.plan.interval)}
                    {sub.current_period_end &&
                      ` · ${t("settings:routes.billingPage.renewsAt", {
                        date: zonedDate(sub.current_period_end, { dateStyle: "short" }),
                      })}`}
                    {sub.trial_ends_at &&
                      sub.status === "trialing" &&
                      ` · ${t("settings:routes.billingPage.trialEndsAt", {
                        date: zonedDate(sub.trial_ends_at, { dateStyle: "short" }),
                      })}`}
                  </p>
                  {sub.cancel_at && (
                    <p className="mt-1 text-base text-destructive">
                      {t("settings:routes.billingPage.cancelsOn", {
                        date: zonedDate(sub.cancel_at, { dateStyle: "short" }),
                      })}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setChangeOpen(true)}
                  >
                    {t("settings:routes.billingPage.changePlan")}
                  </Button>

                  {isActive && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() => pauseMut.mutate()}
                      disabled={pauseMut.isPending}
                    >
                      <Pause className="w-4 h-4 " /> {t("settings:routes.billingPage.pause")}
                    </Button>
                  )}
                  {isPaused && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() => resumeMut.mutate()}
                      disabled={resumeMut.isPending}
                    >
                      <Play className="w-4 h-4 " /> {t("settings:routes.billingPage.resume")}
                    </Button>
                  )}
                  {isActive && !sub.cancel_at && (
                    <CancelDialog
                      onCancel={(reason, immediate) =>
                        cancelMut.mutate({ at_period_end: !immediate, reason })
                      }
                      pending={cancelMut.isPending}
                    />
                  )}
                </div>
              </div>
              {featureBullets.length > 0 && (
                <ul className="mt-4 grid sm:grid-cols-2 gap-2 text-base">
                  {featureBullets.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-muted-foreground">
                      <Check className="w-4 h-4 text-accent" /> {f}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {rec?.recommended_plan && rec.recommended_plan.code !== sub.plan.code && (
              <section className="rounded-[12px] border border-[var(--brand-border)] bg-[var(--brand-soft)] p-5 flex items-start gap-3">
                <IconBadge size={36}>
                  <Sparkles className="w-4 h-4" />
                </IconBadge>
                <div className="flex-1">
                  <h4 className="font-medium">
                    {t("settings:routes.billingPage.recommended", {
                      plan: rec.recommended_plan.name,
                    })}
                  </h4>
                  <p className="text-base text-muted-foreground mt-1">{rec.reason}</p>
                </div>
                <Button
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    setPresetPlan(rec.recommended_plan!.code);
                    setChangeOpen(true);
                  }}
                >
                  {t("settings:routes.billingPage.switchButton")}{" "}
                  <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </section>
            )}
          </>
        )}

        <section className="layer-2 p-6">
          <h3 className="pro-section-title flex items-center gap-2">
            <CreditCard className="w-4 h-4" /> {t("settings:routes.billingPage.paymentMethodTitle")}
          </h3>
          <p className="text-base text-muted-foreground mt-2">
            {t("settings:routes.billingPage.paymentMethodEmpty")}
          </p>
        </section>

        {orgId && (
          <PlanChangeDialog
            open={changeOpen}
            onOpenChange={(v) => {
              setChangeOpen(v);
              if (!v) setPresetPlan(undefined);
            }}
            plans={plans}
            currentCode={sub?.plan.code ?? null}
            organizationId={orgId}
            initialPlanCode={presetPlan}
            onApplied={invalidate}
          />
        )}
      </main>
    </>
  );
}

function NoSubscription({
  plans,
  onStartTrial,
  pending,
}: {
  plans: Array<{
    code: string;
    name: string;
    price_cents: number;
    currency: string;
    highlight: boolean;
    interval: string;
  }>;
  onStartTrial: (code: string) => void;
  pending: boolean;
}) {
  const { t, i18n } = useTranslation("settings");
  const fmt = useCurrencyFormatter({
    locale: i18n.language || "en",
    fromCents: true,
    maximumFractionDigits: 0,
  });
  const monthly = plans.filter((p) => p.interval === "month");
  return (
    <div className="layer-2 p-8 text-center">
      <h3 className="pro-section-title">{t("routes.billingPage.noSub.title")}</h3>
      <p className="text-base text-muted-foreground mt-1">
        {t("routes.billingPage.noSub.description")}
      </p>
      <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {monthly.map((p) => (
          <button
            key={p.code}
            onClick={() => onStartTrial(p.code)}
            disabled={pending}
            className={`rounded-[12px] border bg-[var(--bg-layer-1)] p-4 text-left transition-colors hover:bg-[var(--bg-row-hover)] disabled:opacity-50 ${p.highlight ? "border-[var(--brand-border)]" : "border-[var(--hairline)]"}`}
          >
            <div className="uppercase text-[11px] text-muted-foreground">{p.code}</div>
            <div className="mt-1 font-medium">{p.name}</div>
            <div className="mt-1 text-base text-muted-foreground">
              {t("routes.billingPage.noSub.pricePerMonth", {
                price: fmt(p.price_cents, p.currency),
              })}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function CancelDialog({
  onCancel,
  pending,
}: {
  onCancel: (reason: string, immediate: boolean) => void;
  pending: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [immediate, setImmediate] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-destructive hover:text-destructive"
        >
          <XCircle className="w-4 h-4 " /> {t("common:actions.cancel")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings:routes.billingPage.cancelDialog.title")}</DialogTitle>
        </DialogHeader>
        <p className="text-base text-muted-foreground">
          {t("settings:routes.billingPage.cancelDialog.description")}
        </p>
        <RichTextarea
          placeholder={t("settings:routes.billingPage.cancelDialog.reasonPlaceholder")}
          value={reason}
          onChange={(v) => setReason(v)}
          rows={3}
        />
        <div className="flex items-center gap-2 text-base">
          <Checkbox
            id="cancel-immediate-billing"
            checked={immediate}
            onCheckedChange={(v) => setImmediate(v === true)}
          />
          <Label htmlFor="cancel-immediate-billing" className="font-normal">
            {t("settings:routes.billingPage.cancelDialog.immediateLabel")}
          </Label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("settings:routes.billingPage.cancelDialog.keepButton")}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onCancel(reason, immediate);
              setOpen(false);
            }}
            disabled={pending}
          >
            {t("settings:routes.billingPage.cancelDialog.confirmButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

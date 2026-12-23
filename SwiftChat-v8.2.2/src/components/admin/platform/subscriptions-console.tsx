/**
 * Super Admin — Subscriptions console.
 *
 * Cross-tenant subscription ledger with lifecycle actions (plan change, seat
 * change, trial extension, pause, cancel, resume). Every mutation is a single
 * guarded request with an explicit pending state and cache invalidation.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Loader2,
  Search,
  RefreshCw,
  Users,
  TrendingUp,
  AlertTriangle,
  Clock,
  Ban,
  PlayCircle,
  PauseCircle,
  BadgeCheck,
  CalendarX2,
} from "lucide-react";

import {
  getPlatformSubscriptions,
  updatePlatformSubscription,
  type PlatformSubscriptionRow,
  type SubscriptionActionInput,
} from "@/lib/admin/platform-modules.functions";
import { adminApplyPlan } from "@/lib/billing/plan-change.functions";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { ProPagination } from "@/components/ui/pro-pagination";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, footerButtonSizing } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";
const STATUS_BADGE: Record<string, "success" | "info" | "warning" | "neutral" | "danger"> = {
  active: "success",
  trialing: "info",
  past_due: "warning",
  paused: "neutral",
  canceled: "danger",
  incomplete: "neutral",
};

export function SubscriptionsConsole() {
  const { t } = useTranslation("admin");
  const money = useCurrencyFormatter({ fromCents: true, maximumFractionDigits: 0 });
  const zonedDate = useZonedDateFormatter();
  const when = (iso: string | null) =>
    iso ? zonedDate(iso, { year: "numeric", month: "short", day: "numeric" }) : "—";
  const qc = useQueryClient();
  const fetchSubs = useServerFn(getPlatformSubscriptions);
  const mutateSub = useServerFn(updatePlatformSubscription);

  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [editing, setEditing] = React.useState<PlatformSubscriptionRow | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["admin", "subscriptions"],
    queryFn: () => fetchSubs(),
    staleTime: 30_000,
  });

  const action = useMutation({
    mutationFn: (input: SubscriptionActionInput) => mutateSub({ data: input }),
    onSuccess: (_res, vars) => {
      toast.success(`Subscription updated (${vars.action.replace(/_/g, " ")})`);
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin", "subscriptions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (!q) return true;
      return (
        r.organization_name.toLowerCase().includes(q) ||
        r.organization_slug.toLowerCase().includes(q) ||
        (r.billing_email ?? "").toLowerCase().includes(q) ||
        r.plan_name.toLowerCase().includes(q)
      );
    });
  }, [data?.rows, search, status]);

  const visibleRows = React.useMemo(() => pageSlice(rows, page, pageSize), [rows, page, pageSize]);
  const safePage = clampPage(page, rows.length, pageSize);

  React.useEffect(() => {
    setPage(1);
  }, [search, status]);

  if (error) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="p-6 text-base">
          <div className="flex items-center gap-2 text-destructive font-medium">
            <AlertTriangle className="w-4 h-4" />{" "}
            {t("subscriptionsConsole.couldNotLoadSubscriptions")}
          </div>
          <p className="text-muted-foreground mt-1">{(error as Error).message}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> {t("subscriptionsConsole.retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const k = data?.kpis;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t("subscriptionsConsole.monthlyRecurringRevenue")}
          value={isLoading ? null : money(k?.mrrCents ?? 0)}
          icon={TrendingUp}
          tone="text-emerald-600"
        />
        <Kpi
          label={t("subscriptionsConsole.activeSubscriptions")}
          value={isLoading ? null : String(k?.active ?? 0)}
          icon={Users}
        />
        <Kpi
          label={t("subscriptionsConsole.onTrial")}
          value={isLoading ? null : String(k?.trialing ?? 0)}
          icon={Clock}
          tone="text-sky-600"
        />
        <Kpi
          label={t("subscriptionsConsole.needsAttention")}
          value={isLoading ? null : String((k?.pastDue ?? 0) + (k?.paused ?? 0))}
          icon={AlertTriangle}
          tone="text-amber-600"
          hint={`${k?.renewingSoon ?? 0} renewing within 7 days`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("subscriptionsConsole.searchOrganizationSlugBillingEmail")}
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("subscriptionsConsole.allStatuses")}</SelectItem>
            <SelectItem value="active">{t("subscriptionsConsole.active")}</SelectItem>
            <SelectItem value="trialing">{t("subscriptionsConsole.trialing")}</SelectItem>
            <SelectItem value="past_due">{t("subscriptionsConsole.pastDue")}</SelectItem>
            <SelectItem value="paused">{t("subscriptionsConsole.paused")}</SelectItem>
            <SelectItem value="canceled">{t("subscriptionsConsole.canceled")}</SelectItem>
            <SelectItem value="incomplete">{t("subscriptionsConsole.incomplete")}</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("subscriptionsConsole.refresh")}
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-base">
            <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.organization")}
                </th>
                <th className="text-left font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.plan")}
                </th>
                <th className="text-left font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.status")}
                </th>
                <th className="text-right font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.seats")}
                </th>
                <th className="text-right font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.mrr")}
                </th>
                <th className="text-left font-medium px-4 py-2.5">
                  {t("subscriptionsConsole.renewsEnds")}
                </th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-t border-[var(--hairline)]">
                    <td colSpan={7} className="px-4 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))}

              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    {data?.rows.length
                      ? "No subscriptions match the current filters."
                      : "No subscriptions exist yet. They appear here as soon as a tenant starts a plan or trial."}
                  </td>
                </tr>
              )}

              {visibleRows.map((r) => (
                <tr
                  key={r.id}
                  className="border-t border-[var(--hairline)] hover:bg-[var(--bg-row-hover)] transition-colors"
                >
                  <td className="px-4 py-2.5">
                    <div className="font-medium truncate max-w-[220px]">{r.organization_name}</div>
                    <div className="text-xs text-muted-foreground truncate max-w-[220px]">
                      {r.billing_email ?? r.organization_slug}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div>{r.plan_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {money(r.price_cents, r.currency)} / {r.plan_interval}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant={STATUS_BADGE[r.status] ?? "neutral"} dot className="capitalize">
                      {r.status.replace(/_/g, " ")}
                    </Badge>
                    {r.cancel_at && (
                      <div className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                        {t("subscriptionsConsole.cancels")} {when(r.cancel_at)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.seats}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {money(r.mrr_cents, r.currency)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {r.status === "trialing"
                      ? `Trial ends ${when(r.trial_ends_at)}`
                      : when(r.current_period_end)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button variant="outline" size="sm" onClick={() => setEditing(r)}>
                      {t("subscriptionsConsole.manage")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && rows.length > 0 && (
            <div className="border-t border-[var(--hairline)] px-4 py-3">
              <ProPagination
                page={safePage}
                pageSize={pageSize}
                total={rows.length}
                onPage={setPage}
                onPageSize={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="subscriptions"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <ManageDialog
        row={editing}
        plans={data?.plans ?? []}
        onClose={() => setEditing(null)}
        pending={action.isPending}
        onAction={(input) => {
          if (action.isPending) return;
          action.mutate(input);
        }}
      />
    </div>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: string | null;
  icon: React.ComponentType<{ className?: string }>;
  tone?: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Icon className={`w-4 h-4 ${tone ?? "text-muted-foreground"}`} />
        </div>
        {value === null ? (
          <Skeleton className="h-7 w-20 mt-2" />
        ) : (
          <div className="text-2xl font-semibold mt-1 ">{value}</div>
        )}
        {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
      </CardContent>
    </Card>
  );
}

function ManageDialog({
  row,
  plans,
  onClose,
  onAction,
  pending,
}: {
  row: PlatformSubscriptionRow | null;
  plans: Array<{
    id: string;
    name: string;
    interval: string;
    price_cents: number;
    currency: string;
    is_active: boolean;
  }>;
  onClose: () => void;
  onAction: (input: SubscriptionActionInput) => void;
  pending: boolean;
}) {
  const { t } = useTranslation("admin");
  const money = useCurrencyFormatter({ fromCents: true, maximumFractionDigits: 0 });
  const zonedDateFmt = useZonedDateFormatter();
  const when = (iso: string | null) =>
    iso ? zonedDateFmt(iso, { year: "numeric", month: "short", day: "numeric" }) : "—";
  const [planId, setPlanId] = React.useState("");
  const [seats, setSeats] = React.useState("1");
  const [trialDays, setTrialDays] = React.useState("14");

  React.useEffect(() => {
    if (!row) return;
    setPlanId(row.plan_id);
    setSeats(String(row.seats));
    setTrialDays("14");
  }, [row]);

  if (!row) return null;

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row.organization_name}</DialogTitle>
          <DialogDescription>
            {row.plan_name} · {row.status.replace(/_/g, " ")} {t("manageDialog.created")}{" "}
            {when(row.created_at)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t("manageDialog.plan")}
            </label>
            <div className="flex gap-2">
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder={t("manageDialog.selectAPlan")} />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={p.id} disabled={!p.is_active}>
                      {p.name} — {money(p.price_cents, p.currency)}/{p.interval}
                      {!p.is_active ? " (inactive)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                disabled={pending || !planId || planId === row.plan_id}
                onClick={() => onAction({ action: "change_plan", id: row.id, planId })}
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Apply"}
              </Button>
            </div>
          </div>

          <ApplyPlanSection row={row} plans={plans} disabled={pending} onApplied={onClose} />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t("manageDialog.seats")}
            </label>
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="outline"
                disabled={pending || Number(seats) < 1 || Number(seats) === row.seats}
                onClick={() => onAction({ action: "set_seats", id: row.id, seats: Number(seats) })}
              >
                {t("manageDialog.update")}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t("manageDialog.extendTrialByDays")}
            </label>
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                max={365}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="outline"
                disabled={pending || Number(trialDays) < 1}
                onClick={() =>
                  onAction({ action: "extend_trial", id: row.id, days: Number(trialDays) })
                }
              >
                <Clock className="w-3.5 h-3.5 mr-1.5" /> {t("manageDialog.extend")}
              </Button>
            </div>
          </div>

          <div className="border-t border-[var(--hairline)] pt-4 space-y-2.5">
            <div className="text-xs font-medium text-muted-foreground">
              {t("manageDialog.lifecycle")}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {row.status !== "active" && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => onAction({ action: "resume", id: row.id })}
                >
                  <PlayCircle className="w-3.5 h-3.5" /> {t("manageDialog.activate")}
                </Button>
              )}
              {row.status === "active" && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => onAction({ action: "pause", id: row.id })}
                >
                  <PauseCircle className="w-3.5 h-3.5" /> {t("manageDialog.pause")}
                </Button>
              )}
              {row.status !== "canceled" && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => onAction({ action: "cancel", id: row.id, immediate: false })}
                  >
                    <CalendarX2 className="w-3.5 h-3.5" /> {t("manageDialog.cancelAtPeriodEnd")}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() => onAction({ action: "cancel", id: row.id, immediate: true })}
                  >
                    <Ban className="w-3.5 h-3.5" /> {t("manageDialog.cancelNow")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className={footerButtonSizing}>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {t("manageDialog.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Apply plan (mark as paid)" — for tenants who paid offline (bank transfer,
 * invoice, cash). Moves the org onto the plan now, starts a fresh billing
 * period, and records a `plan.manual_applied` billing event with the note.
 */
function ApplyPlanSection({
  row,
  plans,
  disabled,
  onApplied,
}: {
  row: PlatformSubscriptionRow;
  plans: Array<{
    id: string;
    name: string;
    interval: string;
    price_cents: number;
    currency: string;
    is_active: boolean;
  }>;
  disabled: boolean;
  onApplied: () => void;
}) {
  const { t } = useTranslation("admin");
  const money = useCurrencyFormatter({ fromCents: true, maximumFractionDigits: 0 });
  const zonedDateFmt = useZonedDateFormatter();
  const when = (iso: string | null) =>
    iso ? zonedDateFmt(iso, { year: "numeric", month: "short", day: "numeric" }) : "—";
  const qc = useQueryClient();
  const applyFn = useServerFn(adminApplyPlan);
  const [planId, setPlanId] = React.useState(row.plan_id);
  const [note, setNote] = React.useState("");
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    setPlanId(row.plan_id);
    setNote("");
    setConfirming(false);
  }, [row]);

  const plan = plans.find((p) => p.id === planId) ?? null;

  const apply = useMutation({
    mutationFn: () =>
      applyFn({
        data: {
          organization_id: row.organization_id,
          plan_id: planId,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      }),
    onSuccess: (res) => {
      toast.success(
        `${row.organization_name} is now on ${res.plan_name}` +
          (res.current_period_end ? ` until ${when(res.current_period_end)}` : ""),
      );
      setConfirming(false);
      qc.invalidateQueries({ queryKey: ["admin", "subscriptions"] });
      onApplied();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const busy = disabled || apply.isPending;

  return (
    <div className="space-y-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-4">
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <BadgeCheck className="w-3.5 h-3.5 text-[var(--brand-primary)]" />{" "}
          {t("applyPlanSection.applyPlanMarkAsPaid")}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("applyPlanSection.useAfterReceivingPaymentOffline")}
        </p>
      </div>
      <Select value={planId} onValueChange={setPlanId}>
        <SelectTrigger>
          <SelectValue placeholder={t("applyPlanSection.selectAPlan")} />
        </SelectTrigger>
        <SelectContent>
          {plans.map((p) => (
            <SelectItem key={p.id} value={p.id} disabled={!p.is_active}>
              {p.name} — {money(p.price_cents, p.currency)}/{p.interval}
              {!p.is_active ? " (inactive)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex flex-col sm:flex-row gap-2">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          placeholder={t("applyPlanSection.noteOptionalEGBank")}
          className="flex-1"
        />
        <Button
          size="sm"
          className="sm:h-11 shrink-0"
          disabled={busy || !plan || !plan.is_active}
          onClick={() => setConfirming(true)}
        >
          {apply.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Apply plan"}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={(o) => !apply.isPending && setConfirming(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("applyPlanSection.apply")} {plan?.name ?? "plan"}{" "}
              {t("applyPlanSection.to", { organization_name: row.organization_name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {plan ? `${money(plan.price_cents, plan.currency)}/${plan.interval}. ` : ""}
              {t("applyPlanSection.confirmYouHaveReceivedPayment")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={apply.isPending}>
              {t("applyPlanSection.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={apply.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!apply.isPending) apply.mutate();
              }}
            >
              {apply.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              {t("applyPlanSection.markAsPaidApply")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * Cross-tenant payment ledger — search/filter, refund, retry, and sync
 * payment attempts against their provider. Extracted out of `GatewayManager`
 * so the Billing admin page (previously an empty-state stub) can show the
 * same real, working payments list without duplicating ~200 lines of state
 * and markup.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Undo2, Loader2 } from "lucide-react";

import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { Button, footerButtonSizing } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { SearchBox } from "@/shared/components/search-box";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

import { listGateways } from "@/lib/billing/gateways.functions";
import {
  listPayments,
  refundPayment,
  retryPayment,
  syncPaymentStatus,
} from "@/lib/billing/payments.functions";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

type PaymentRow = {
  id: string;
  organization_id: string;
  provider: string;
  provider_payment_id: string;
  amount_cents: number;
  currency: string;
  status: string;
  failure_message: string | null;
  retry_count: number | null;
  refunded_amount_cents: number | null;
  created_at: string;
};

const statusVariant: Record<string, { label: string; tone: string }> = {
  succeeded: { label: "Succeeded", tone: "badge-soft-emerald" },
  processing: { label: "Processing", tone: "badge-soft-blue" },
  pending: { label: "Pending", tone: "badge-soft-amber" },
  requires_action: { label: "Requires action", tone: "badge-soft-amber" },
  failed: { label: "Failed", tone: "badge-soft-rose" },
  canceled: { label: "Canceled", tone: "badge-soft-neutral" },
  refunded: { label: "Refunded", tone: "badge-soft-purple" },
  partially_refunded: { label: "Partial refund", tone: "badge-soft-purple" },
};

/** `fallback` is required so an empty gateway currency cannot quietly mean dollars. */
function fmt(cents: number, currency: string, fallback: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || fallback,
  }).format(cents / 100);
}

export function PaymentsLedger() {
  const { t } = useTranslation("admin");
  const tenantCurrency = useTenantCurrency();
  const zonedDate = useZonedDateFormatter();
  const qc = useQueryClient();
  const gatewaysFn = useServerFn(listGateways);
  const listFn = useServerFn(listPayments);
  const refundFn = useServerFn(refundPayment);
  const retryFn = useServerFn(retryPayment);
  const syncFn = useServerFn(syncPaymentStatus);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [refundAmount, setRefundAmount] = useState<string>("");

  const gatewaysQ = useQuery({
    queryKey: ["billing", "gateways"],
    queryFn: () => gatewaysFn(),
  });
  const gateways = gatewaysQ.data ?? [];

  const paymentsQ = useQuery({
    queryKey: ["billing", "payments", statusFilter, providerFilter],
    queryFn: () =>
      listFn({
        data: {
          limit: 100,
          status: statusFilter === "all" ? undefined : statusFilter,
          provider: providerFilter === "all" ? undefined : providerFilter,
        },
      }),
  });

  const rows = useMemo(() => {
    const all: PaymentRow[] = (paymentsQ.data?.rows ?? []) as PaymentRow[];
    if (!q.trim()) return all;
    const needle = q.trim().toLowerCase();
    return all.filter(
      (r) =>
        r.provider_payment_id?.toLowerCase().includes(needle) ||
        r.organization_id?.toLowerCase().includes(needle),
    );
  }, [paymentsQ.data, q]);

  useEffect(() => {
    setPage(1);
  }, [q, statusFilter, providerFilter]);

  const safePage = clampPage(page, rows.length, pageSize);
  const visibleRows = useMemo(
    () => pageSlice(rows, safePage, pageSize),
    [rows, safePage, pageSize],
  );

  const refundMut = useMutation({
    mutationFn: (vars: { payment_id: string; amount_cents?: number }) =>
      refundFn({ data: { ...vars, reason: "requested_by_customer" } }),
    onSuccess: (res) => {
      toast.success(res.fully_refunded ? "Refund completed" : "Partial refund issued");
      setRefunding(null);
      setRefundAmount("");
      qc.invalidateQueries({ queryKey: ["billing", "payments"] });
    },
    onError: (e: Error) => toast.error(`Refund failed: ${e.message}`),
  });

  const retryMut = useMutation({
    mutationFn: (payment_id: string) => retryFn({ data: { payment_id } }),
    onSuccess: (res) => {
      toast.success(`Retry status: ${res.status}`);
      qc.invalidateQueries({ queryKey: ["billing", "payments"] });
    },
    onError: (e: Error) => toast.error(`Retry failed: ${e.message}`),
  });

  const syncMut = useMutation({
    mutationFn: (payment_id: string) => syncFn({ data: { payment_id } }),
    onSuccess: () => {
      toast.success(t("paymentsLedger.toastSyncedFromProvider"));
      qc.invalidateQueries({ queryKey: ["billing", "payments"] });
    },
    onError: (e: Error) => toast.error(`Sync failed: ${e.message}`),
  });

  return (
    <div className="space-y-4">
      <div className="layer-2 p-3 flex flex-col lg:flex-row lg:items-center gap-3">
        <SearchBox
          value={q}
          onValueChange={setQ}
          placeholder={t("paymentsLedger.searchPaymentOrgId")}
          size="sm"
          className="w-full lg:w-72 shrink-0 [&_input]:!h-10"
        />
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger className="h-10 w-full sm:w-44 text-[13px]">
              <SelectValue placeholder={t("paymentsLedger.provider")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("paymentsLedger.allProviders")}</SelectItem>
              {gateways.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-10 w-full sm:w-44 text-[13px]">
              <SelectValue placeholder={t("paymentsLedger.status")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("paymentsLedger.allStatuses")}</SelectItem>
              {Object.keys(statusVariant).map((s) => (
                <SelectItem key={s} value={s}>
                  {statusVariant[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            onClick={() => paymentsQ.refetch()}
            disabled={paymentsQ.isFetching}
            aria-label="Refresh payments"
          >
            <RefreshCw className={`w-4 h-4 ${paymentsQ.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <Table className="min-w-[760px]">
          <TableHeader className="bg-[var(--bg-group-header)]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4">{t("paymentsLedger.date")}</TableHead>
              <TableHead>{t("paymentsLedger.provider")}</TableHead>
              <TableHead className="text-right">{t("paymentsLedger.amount")}</TableHead>
              <TableHead>{t("paymentsLedger.status")}</TableHead>
              <TableHead className="text-right">{t("paymentsLedger.retries")}</TableHead>
              <TableHead className="text-right px-4">{t("paymentsLedger.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paymentsQ.isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  {t("paymentsLedger.loading")}
                </TableCell>
              </TableRow>
            )}
            {!paymentsQ.isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  {t("paymentsLedger.noPaymentsMatchTheseFilters")}
                </TableCell>
              </TableRow>
            )}
            {visibleRows.map((r) => {
              const s = statusVariant[r.status] ?? { label: r.status, tone: "badge-soft-neutral" };
              const canRefund = r.status === "succeeded" || r.status === "partially_refunded";
              const canRetry = r.status === "failed" || r.status === "requires_action";
              return (
                <TableRow key={r.id}>
                  <TableCell className="px-4 text-xs whitespace-nowrap text-muted-foreground">
                    {zonedDate(r.created_at, { dateStyle: "medium", timeStyle: "short" })}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium capitalize text-foreground">{r.provider}</div>
                    <div className="text-muted-foreground font-mono truncate max-w-[180px]">
                      {r.provider_payment_id}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div className="font-medium text-foreground">
                      {fmt(r.amount_cents, r.currency, tenantCurrency)}
                    </div>
                    {!!r.refunded_amount_cents && (
                      <div className="text-xs text-muted-foreground">
                        − {fmt(r.refunded_amount_cents, r.currency, tenantCurrency)}{" "}
                        {t("paymentsLedger.refunded")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={`status-badge ${s.tone}`}>{s.label}</span>
                    {r.failure_message && (
                      <div className="text-xs text-destructive mt-0.5 max-w-[220px] truncate">
                        {r.failure_message}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {r.retry_count ?? 0}
                  </TableCell>
                  <TableCell className="px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        size="iconSM"
                        variant="ghost"
                        onClick={() => syncMut.mutate(r.id)}
                        disabled={syncMut.isPending}
                        aria-label={t("paymentsLedger.syncFromProvider")}
                        title={t("paymentsLedger.syncFromProvider")}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </Button>
                      {canRetry && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => retryMut.mutate(r.id)}
                          disabled={retryMut.isPending}
                        >
                          {t("paymentsLedger.retry")}
                        </Button>
                      )}
                      {canRefund && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRefunding(r);
                            setRefundAmount("");
                          }}
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          {t("paymentsLedger.refund")}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!paymentsQ.isLoading && rows.length > 0 && (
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
              itemLabel="payments"
            />
          </div>
        )}
      </Card>

      <Dialog open={!!refunding} onOpenChange={(o) => !o && setRefunding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("paymentsLedger.refundPayment")}</DialogTitle>
            <DialogDescription>
              Issue a full or partial refund for this payment attempt via the provider.
            </DialogDescription>
          </DialogHeader>
          {refunding && (
            <div className="space-y-3 text-base">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("paymentsLedger.originalAmount")}</span>
                <span className="tabular-nums font-medium">
                  {fmt(refunding.amount_cents, refunding.currency, tenantCurrency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("paymentsLedger.alreadyRefunded")}</span>
                <span className="tabular-nums">
                  {fmt(refunding.refunded_amount_cents ?? 0, refunding.currency, tenantCurrency)}
                </span>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">
                  {t("paymentsLedger.refundAmountLeaveBlankFor", { currency: refunding.currency })}
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder={t("paymentsLedger.fullRefund")}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter className={footerButtonSizing}>
            <Button variant="ghost" onClick={() => setRefunding(null)}>
              {t("paymentsLedger.cancel")}
            </Button>
            <Button
              disabled={refundMut.isPending}
              onClick={() => {
                if (!refunding) return;
                const cents = refundAmount ? Math.round(parseFloat(refundAmount) * 100) : undefined;
                refundMut.mutate({ payment_id: refunding.id, amount_cents: cents });
              }}
            >
              {refundMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {t("paymentsLedger.confirmRefund")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

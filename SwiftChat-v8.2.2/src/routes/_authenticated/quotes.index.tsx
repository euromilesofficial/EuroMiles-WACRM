import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Search, FileText, Trash2, RotateCcw, ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  useQuotes,
  useDeleteQuote,
  useRestoreQuote,
  usePurgeQuote,
  useDuplicateQuote,
  QUOTE_STATUS_META,
  type QuoteStatus,
  type QuoteRow,
} from "@/hooks/use-quotes";
import { useSalesRealtime } from "@/hooks/use-sales-realtime";
import { useTenantCurrency } from "@/hooks/use-currency";
import { QuoteFormDialog } from "@/components/app/quotes/quote-form-dialog";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/quotes/")({
  component: QuotesPage,
  staticData: { breadcrumb: "Quotes" },
  head: () => ({
    meta: [
      { title: "Quotes" },
      {
        name: "description",
        content: "Draft, send, and track sales quotes with approvals, versions and PDF preview.",
      },
    ],
  }),
});

function QuotesPage() {
  const { t } = useTranslation("salesdocs");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<QuoteStatus | "all">("all");
  const [open, setOpen] = useState(false);
  const [trashed, setTrashed] = useState(false);
  const [deleting, setDeleting] = useState<QuoteRow | null>(null);
  const [restoring, setRestoring] = useState<QuoteRow | null>(null);
  const [purging, setPurging] = useState<QuoteRow | null>(null);
  const { data: quotes, isLoading } = useQuotes({ search, status, trashed });
  // Rows written before a currency was stored fall back to the tenant's
  // currency, never a hardcoded USD — see use-currency.ts.
  const tenantCurrency = useTenantCurrency();
  const del = useDeleteQuote();
  const restore = useRestoreQuote();
  const purge = usePurgeQuote();
  const duplicate = useDuplicateQuote();
  const navigate = useNavigate();
  useSalesRealtime();

  return (
    <div className="flex flex-col h-full">
      <AppTopbar
        title={trashed ? "Quotes — Trash" : "Quotes"}
        subtitle={
          trashed
            ? "Soft-deleted quotes. Restore to bring them back to the active list."
            : "Create beautiful proposals with line items, taxes, discounts, and approval flows."
        }
        actions={
          trashed ? (
            <ActionBar
              primary={[
                <Button key="back" variant="outline" onClick={() => setTrashed(false)}>
                  <ArrowLeft className="h-4 w-4 " /> {t("quotesPage.backToQuotes")}
                </Button>,
              ]}
            />
          ) : (
            <ActionBar
              primary={[
                <Button key="new-quote" onClick={() => setOpen(true)}>
                  <Plus className="h-4 w-4 " /> {t("quotesPage.newQuote")}
                </Button>,
                <Button key="trash" variant="outline" onClick={() => setTrashed(true)}>
                  <Trash2 className="h-4 w-4 " /> {t("quotesPage.trash")}
                </Button>,
              ]}
            />
          )
        }
      />
      <div className="flex-1 overflow-auto p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ExpandableSearch
            value={search}
            onChange={setSearch}
            placeholder={t("quotesPage.searchByNumberOrTitle")}
          />
          <FiltersPopover
            count={status !== "all" ? 1 : 0}
            onClear={() => setStatus("all")}
            label={t("quotesPage.filters", { defaultValue: "Filters" })}
            clearLabel={t("quotesPage.clearFilters", { defaultValue: "Clear filters" })}
          >
            <FilterField label={t("quotesPage.status", { defaultValue: "Status" })}>
              <Select value={status} onValueChange={(v) => setStatus(v as QuoteStatus | "all")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("quotesPage.allStatuses")}</SelectItem>
                  {Object.entries(QUOTE_STATUS_META).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
          </FiltersPopover>
        </div>

        <Card className="overflow-hidden">
          <div className="grid grid-cols-12 gap-2 px-4 py-2 border-b text-xs  text-muted-foreground">
            <div className="col-span-3">{t("quotesPage.number")}</div>
            <div className="col-span-4">{t("quotesPage.title")}</div>
            <div className="col-span-2">{t("quotesPage.status")}</div>
            <div className="col-span-2 text-right">{t("quotesPage.total")}</div>
            <div className="col-span-1"></div>
          </div>
          {isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (quotes?.length ?? 0) === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <FileText className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p>{trashed ? "Trash is empty." : "No quotes yet. Create your first proposal."}</p>
            </div>
          ) : (
            <div>
              {quotes!.map((q) => {
                const meta = QUOTE_STATUS_META[q.status];
                const money = new Intl.NumberFormat(undefined, {
                  style: "currency",
                  currency: q.currency || tenantCurrency,
                }).format(Number(q.total));
                const rowContent = (
                  <>
                    <div className="col-span-3 font-mono text-base">
                      {q.quote_number}{" "}
                      <span className="text-xs text-muted-foreground">v{q.version}</span>
                    </div>
                    <div className="col-span-4 truncate">{q.title}</div>
                    <div className="col-span-2">
                      <span
                        className={`inline-block rounded-control px-2 py-0.5 text-xs font-medium ${meta.tone}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="col-span-2 text-right ">{money}</div>
                    <div className="col-span-1 flex justify-end">
                      {trashed ? (
                        <div className="flex items-center gap-0.5">
                          <Button
                            size="icon"
                            variant="outline"
                            title={t("quotesPage.restore")}
                            onClick={(e) => {
                              e.preventDefault();
                              setRestoring(q);
                            }}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title={t("quotesPage.deletePermanently")}
                            className="text-destructive hover:text-destructive"
                            onClick={(e) => {
                              e.preventDefault();
                              setPurging(q);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5">
                          <Button
                            size="icon"
                            variant="outline"
                            title={t("quotesPage.duplicate")}
                            disabled={duplicate.isPending}
                            onClick={async (e) => {
                              e.preventDefault();
                              try {
                                const newId = await duplicate.mutateAsync(q.id);
                                toast.success(t("quotesPage.toastQuoteDuplicated"));
                                navigate({ to: "/quotes/$quoteId", params: { quoteId: newId } });
                              } catch (err) {
                                toast.error((err as Error).message);
                              }
                            }}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title={t("quotesPage.delete")}
                            onClick={(e) => {
                              e.preventDefault();
                              setDeleting(q);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </>
                );
                return trashed ? (
                  <div
                    key={q.id}
                    className="grid grid-cols-12 gap-2 items-center px-4 py-3 border-b hover:bg-muted/40 transition-colors opacity-80"
                  >
                    {rowContent}
                  </div>
                ) : (
                  <Link
                    key={q.id}
                    to="/quotes/$quoteId"
                    params={{ quoteId: q.id }}
                    className="grid grid-cols-12 gap-2 items-center px-4 py-3 border-b hover:bg-muted/40 transition-colors"
                  >
                    {rowContent}
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <QuoteFormDialog open={open} onOpenChange={setOpen} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("quotesPage.deleteQuote")}
        description={
          deleting ? (
            <>
              {t("quotesPage.quote")} <strong>{deleting.quote_number}</strong>{" "}
              {t("quotesPage.willBeMovedToTrash")}
            </>
          ) : (
            "This quote will be soft-deleted and can be restored later."
          )
        }
        confirmLabel={t("quotesPage.delete")}
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await del.mutateAsync(deleting.id);
            toast.success(t("quotesPage.toastQuoteMovedToTrash"));
          } catch (err) {
            toast.error((err as Error).message);
            throw err;
          } finally {
            setDeleting(null);
          }
        }}
      />
      <ConfirmDialog
        open={!!restoring}
        onOpenChange={(o) => !o && setRestoring(null)}
        title={t("quotesPage.restoreQuote")}
        description={
          restoring ? (
            <>
              {t("quotesPage.quote")} <strong>{restoring.quote_number}</strong>{" "}
              {t("quotesPage.willBeRestoredAndMoved")}
            </>
          ) : (
            "This quote will be restored."
          )
        }
        confirmLabel={t("quotesPage.restore")}
        onConfirm={async () => {
          if (!restoring) return;
          try {
            await restore.mutateAsync(restoring.id);
            toast.success(t("quotesPage.toastQuoteRestored"));
          } catch (err) {
            toast.error((err as Error).message);
            throw err;
          } finally {
            setRestoring(null);
          }
        }}
      />
      <ConfirmDialog
        open={!!purging}
        onOpenChange={(o) => !o && setPurging(null)}
        title={t("quotesPage.deletePermanently2")}
        description={
          purging ? (
            <>
              {t("quotesPage.quote")} <strong>{purging.quote_number}</strong>{" "}
              {t("quotesPage.willBePermanentlyDeletedThis")}
            </>
          ) : (
            "This quote will be permanently deleted. This cannot be undone."
          )
        }
        confirmLabel={t("quotesPage.deletePermanently")}
        destructive
        onConfirm={async () => {
          if (!purging) return;
          try {
            await purge.mutateAsync(purging.id);
            toast.success(t("quotesPage.toastQuotePermanentlyDeleted"));
          } catch (err) {
            toast.error((err as Error).message);
            throw err;
          } finally {
            setPurging(null);
          }
        }}
      />
    </div>
  );
}

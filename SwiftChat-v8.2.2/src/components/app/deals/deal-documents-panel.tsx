import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, Receipt, Plus, ExternalLink } from "lucide-react";
import { useQuotes, type QuoteStatus } from "@/hooks/use-quotes";
import { useInvoices, type InvoiceStatus } from "@/hooks/use-invoices";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";

const QUOTE_STATUS_KEYS = {
  draft: "dealDocuments.quoteStatuses.draft",
  sent: "dealDocuments.quoteStatuses.sent",
  viewed: "dealDocuments.quoteStatuses.viewed",
  accepted: "dealDocuments.quoteStatuses.accepted",
  rejected: "dealDocuments.quoteStatuses.rejected",
  expired: "dealDocuments.quoteStatuses.expired",
  revised: "dealDocuments.quoteStatuses.revised",
} as const satisfies Record<QuoteStatus, string>;

const INVOICE_STATUS_KEYS = {
  draft: "dealDocuments.invoiceStatuses.draft",
  sent: "dealDocuments.invoiceStatuses.sent",
  viewed: "dealDocuments.invoiceStatuses.viewed",
  partial: "dealDocuments.invoiceStatuses.partial",
  paid: "dealDocuments.invoiceStatuses.paid",
  overdue: "dealDocuments.invoiceStatuses.overdue",
  void: "dealDocuments.invoiceStatuses.void",
  refunded: "dealDocuments.invoiceStatuses.refunded",
} as const satisfies Record<InvoiceStatus, string>;

function lookupKey<T extends Record<string, string>>(map: T, value: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? map[value as keyof T] : null;
}

export function DealDocumentsPanel({ dealId }: { dealId: string }) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const money = useCurrencyFormatter({ locale });
  const tz = useTenantTimezone();
  const { data: quotes = [], isLoading: qLoading } = useQuotes({ dealId });
  const { data: invoices = [], isLoading: iLoading } = useInvoices({ dealId });

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-md font-semibold flex items-center gap-1.5">
            <FileText className="w-4 h-4" /> {t("dealDocuments.quotes.title")}
            <span className="text-xs text-muted-foreground font-normal">({quotes.length})</span>
          </h3>
          <Link to="/quotes">
            <Button size="sm" variant="outline">
              <Plus className="w-3.5 h-3.5 " /> {t("dealDocuments.quotes.new")}
            </Button>
          </Link>
        </div>
        {qLoading ? (
          <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
        ) : quotes.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("dealDocuments.quotes.empty")}</p>
        ) : (
          <ul className="divide-y divide-border/50 -mx-1">
            {quotes.map((q) => {
              const statusKey = lookupKey(QUOTE_STATUS_KEYS, q.status);
              return (
                <li key={q.id}>
                  <Link
                    to="/quotes/$quoteId"
                    params={{ quoteId: q.id }}
                    className="flex items-center gap-3 px-1 py-2 hover:bg-muted/50 rounded transition-colors"
                  >
                    <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-medium truncate">
                        {q.quote_number} — {q.title ?? t("dealDocuments.quotes.fallbackTitle")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("dealDocuments.quotes.versionMeta", {
                          amount: money(Number(q.total ?? 0), q.currency),
                          version: q.version ?? 1,
                        })}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {statusKey ? t(statusKey) : q.status}
                    </Badge>
                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-md font-semibold flex items-center gap-1.5">
            <Receipt className="w-4 h-4" /> {t("dealDocuments.invoices.title")}
            <span className="text-xs text-muted-foreground font-normal">({invoices.length})</span>
          </h3>
          <Link to="/invoices">
            <Button size="sm" variant="outline">
              <Plus className="w-3.5 h-3.5 " /> {t("dealDocuments.invoices.new")}
            </Button>
          </Link>
        </div>
        {iLoading ? (
          <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
        ) : invoices.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("dealDocuments.invoices.empty")}</p>
        ) : (
          <ul className="divide-y divide-border/50 -mx-1">
            {invoices.map((i) => {
              const statusKey = lookupKey(INVOICE_STATUS_KEYS, i.status);
              const overdue = i.status === "overdue";
              return (
                <li key={i.id}>
                  <Link
                    to="/invoices/$invoiceId"
                    params={{ invoiceId: i.id }}
                    className="flex items-center gap-3 px-1 py-2 hover:bg-muted/50 rounded transition-colors"
                  >
                    <Receipt
                      className={`w-4 h-4 flex-shrink-0 ${overdue ? "text-destructive" : "text-muted-foreground"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-medium truncate">
                        {i.invoice_number} — {money(Number(i.total ?? 0), i.currency)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {i.due_date
                          ? t("dealDocuments.invoices.dueWithDate", {
                              amount: money(Number(i.amount_due ?? 0), i.currency),
                              date: formatInTimezone(i.due_date, tz, {}, locale),
                            })
                          : t("dealDocuments.invoices.dueAmount", {
                              amount: money(Number(i.amount_due ?? 0), i.currency),
                            })}
                      </div>
                    </div>
                    <Badge variant={overdue ? "destructive" : "outline"} className="text-xs">
                      {statusKey ? t(statusKey) : i.status}
                    </Badge>
                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2, Receipt } from "lucide-react";
import { listMyInvoices } from "@/lib/client-portal/portal.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
export const Route = createFileRoute("/_authenticated/client/invoices")({
  component: InvoicesPage,
});

function InvoicesPage() {
  const { t } = useTranslation("portal");
  const money = useCurrencyFormatter({ locale: "en-US" });
  const fn = useServerFn(listMyInvoices);
  const q = useQuery({ queryKey: ["portal-invoices"], queryFn: () => fn() });
  const invs = q.data ?? [];

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-2xl font-semibold">{t("invoicesPage.invoices")}</h2>
        <p className="text-base text-muted-foreground">
          {t("invoicesPage.downloadOrPayYourInvoices")}
        </p>
      </header>

      {q.isLoading ? (
        <div className="p-8 flex items-center gap-2 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("invoicesPage.loading")}
        </div>
      ) : invs.length === 0 ? (
        <div className="layer-2 p-10 text-center">
          <Receipt className="w-8 h-8 mx-auto text-muted-foreground/50" />
          <p className="mt-3 text-base text-muted-foreground">{t("invoicesPage.noInvoices")}</p>
        </div>
      ) : (
        <div className="layer-2 overflow-hidden">
          <table className="w-full text-base">
            <thead className="bg-background/60 text-xs text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">{t("invoicesPage.invoice")}</th>
                <th className="text-left px-4 py-2.5 font-medium">{t("invoicesPage.issued")}</th>
                <th className="text-left px-4 py-2.5 font-medium">{t("invoicesPage.due")}</th>
                <th className="text-right px-4 py-2.5 font-medium">{t("invoicesPage.amount")}</th>
                <th className="text-left px-4 py-2.5 font-medium">{t("invoicesPage.status")}</th>
                <th className="text-right px-4 py-2.5 font-medium">{t("invoicesPage.action")}</th>
              </tr>
            </thead>
            <tbody>
              {invs.map((i) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="px-4 py-3 font-mono text-xs">{i.invoice_number}</td>
                  <td className="px-4 py-3">
                    {i.issue_date ? new Date(i.issue_date).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {i.due_date ? new Date(i.due_date).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">{money(i.total, i.currency)}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        i.status === "paid"
                          ? "default"
                          : i.status === "overdue"
                            ? "destructive"
                            : "outline"
                      }
                      className="capitalize"
                    >
                      {i.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {i.public_token && (
                      <a
                        href={`/invoices/public/${i.public_token}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="ghost">
                          <Download className="w-3.5 h-3.5 " /> {t("invoicesPage.view")}
                        </Button>
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

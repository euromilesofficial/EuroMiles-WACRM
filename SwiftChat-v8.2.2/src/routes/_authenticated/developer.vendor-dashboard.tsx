import { createFileRoute } from "@tanstack/react-router";
import { requireOrgRole } from "@/lib/rbac";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getVendorDashboard } from "@/lib/plugins/licensing.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/shared/components/stat-card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DollarSign, Download, Key, Package, TrendingUp } from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";
export const Route = createFileRoute("/_authenticated/developer/vendor-dashboard")({
  beforeLoad: requireOrgRole("owner", "admin"),
  staticData: { breadcrumb: "Vendor Dashboard" },
  head: () => ({ meta: [{ title: "Vendor Dashboard — the Marketplace" }] }),
  component: VendorDashboard,
});

function VendorDashboard() {
  const { t } = useTranslation("developer");
  const fmt = useCurrencyFormatter({ locale: "en-US", fromCents: true });
  const formatZoned = useZonedDateFormatter();
  const fn = useServerFn(getVendorDashboard);
  const { data, isLoading } = useQuery({ queryKey: ["vendor-dashboard"], queryFn: () => fn() });

  if (isLoading || !data)
    return (
      <div className="p-8 text-muted-foreground">{t("vendorDashboard.loadingVendorDashboard")}</div>
    );
  const s = data.stats;

  return (
    <>
      <AppTopbar
        title={t("vendorDashboard.vendorDashboard")}
        subtitle={t("vendorDashboard.revenueInstallsAndLicensingFor")}
        actions={<DeveloperOrgSwitcher />}
      />
      <div className="container max-w-6xl py-8 space-y-6 mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            icon={<DollarSign className="h-4.5 w-4.5" />}
            label={t("vendorDashboard.grossRevenue30d")}
            value={fmt(s.grossRevenue)}
            timeframe=""
          />
          <StatCard
            icon={<TrendingUp className="h-4.5 w-4.5" />}
            label={t("vendorDashboard.netEarned")}
            value={fmt(s.netRevenue)}
            timeframe={`Pending ${fmt(s.pendingRevenue)}`}
          />
          <StatCard
            icon={<Key className="h-4.5 w-4.5" />}
            label={t("vendorDashboard.activeLicenses")}
            value={String(s.activeLicenses)}
            timeframe=""
          />
          <StatCard
            icon={<Download className="h-4.5 w-4.5" />}
            label={t("vendorDashboard.downloads30d")}
            value={String(s.downloadCount30d)}
            timeframe=""
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4" />{" "}
              {t("vendorDashboard.yourPlugins", { totalPlugins: s.totalPlugins })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("vendorDashboard.plugin")}</TableHead>
                  <TableHead>{t("vendorDashboard.price")}</TableHead>
                  <TableHead>{t("vendorDashboard.model")}</TableHead>
                  <TableHead>{t("vendorDashboard.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.plugins.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>
                      {p.pricing_model !== "free" ? fmt(p.price_cents ?? 0, p.currency) : "Free"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{p.pricing_model ?? "free"}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge>{p.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data.plugins.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      {t("vendorDashboard.noPluginsPublishedYet")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("vendorDashboard.recentSalesLast30Days")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("vendorDashboard.date")}</TableHead>
                  <TableHead>{t("vendorDashboard.amount")}</TableHead>
                  <TableHead>{t("vendorDashboard.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentSales.slice(0, 20).map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell>
                      {formatZoned(new Date(sale.purchased_at), { dateStyle: "short" })}
                    </TableCell>
                    <TableCell>{fmt(sale.amount_cents, sale.currency)}</TableCell>
                    <TableCell>
                      <Badge variant={sale.status === "paid" ? "default" : "secondary"}>
                        {sale.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data.recentSales.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      {t("vendorDashboard.noSalesYet")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("vendorDashboard.payouts")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("vendorDashboard.period")}</TableHead>
                  <TableHead>{t("vendorDashboard.amount")}</TableHead>
                  <TableHead>{t("vendorDashboard.status")}</TableHead>
                  <TableHead>{t("vendorDashboard.paid")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.payouts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {formatZoned(new Date(p.period_start), { dateStyle: "short" })} →{" "}
                      {formatZoned(new Date(p.period_end), { dateStyle: "short" })}
                    </TableCell>
                    <TableCell>{fmt(p.total_cents, p.currency)}</TableCell>
                    <TableCell>
                      <Badge>{p.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {p.paid_at ? formatZoned(new Date(p.paid_at), { dateStyle: "short" }) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {data.payouts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      {t("vendorDashboard.noPayoutsScheduled")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

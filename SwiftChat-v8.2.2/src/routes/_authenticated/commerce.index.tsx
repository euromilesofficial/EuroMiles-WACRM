import { createFileRoute, Link } from "@tanstack/react-router";
import { KpiTile } from "@/components/ui/pro-patterns";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ShoppingBag,
  CreditCard,
  Clock,
  TrendingUp,
  Package,
  Link2,
  Percent,
  Sparkles,
} from "lucide-react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { getCommerceOverview } from "@/lib/commerce/commerce.functions";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/commerce/")({
  component: CommercePage,
  staticData: { breadcrumb: "Commerce" },
  head: () => ({
    meta: [
      { title: "Commerce" },
      { name: "description", content: "Catalog, orders, and payment links for WhatsApp Commerce." },
    ],
  }),
});

function CommercePage() {
  const { t } = useTranslation("commerce");
  const { active } = useCurrentWorkspace();
  // Overview totals come back without a currency of their own, so the tenant's
  // is the right label — it was showing dollars to every tenant before.
  const money = useCurrencyFormatter({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const zonedDate = useZonedDateFormatter();
  const overview = useServerFn(getCommerceOverview);
  const { data, isLoading } = useQuery({
    queryKey: ["commerce-overview", active?.id],
    enabled: !!active?.id,
    queryFn: () => overview({ data: { workspaceId: active!.id } }),
  });

  return (
    <>
      <AppTopbar title={t("commercePage.commerce")} />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <KpiCard
            icon={<ShoppingBag className="h-4 w-4" />}
            label={t("commercePage.ordersThisMonth")}
            value={data?.ordersThisMonth ?? 0}
            loading={isLoading}
          />
          <KpiCard
            icon={<TrendingUp className="h-4 w-4" />}
            label={t("commercePage.revenue")}
            value={money(data?.revenueThisMonth ?? 0)}
            loading={isLoading}
          />
          <KpiCard
            icon={<Clock className="h-4 w-4" />}
            label={t("commercePage.pendingOrders")}
            value={data?.pendingOrders ?? 0}
            loading={isLoading}
          />
          <KpiCard
            icon={<CreditCard className="h-4 w-4" />}
            label={t("commercePage.activePaymentLinks")}
            value={data?.activePaymentLinks ?? 0}
            loading={isLoading}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <QuickCard
            to="/commerce/orders"
            icon={<Package className="h-5 w-5" />}
            title={t("commercePage.orders")}
            description={t("commercePage.viewFulfillAndTrackOrders")}
          />
          <QuickCard
            to="/products"
            icon={<ShoppingBag className="h-5 w-5" />}
            title={t("commercePage.catalog")}
            description={t("commercePage.manageProductsVariantsAndPricing")}
          />
          <QuickCard
            to="/commerce/payment-links"
            icon={<Link2 className="h-5 w-5" />}
            title={t("commercePage.paymentLinks")}
            description={t("commercePage.createTokenizedPaymentLinksTo")}
          />
          <QuickCard
            to="/commerce/promotions"
            icon={<Percent className="h-5 w-5" />}
            title={t("commercePage.promotions")}
            description={t("commercePage.couponsBxgyBundlesAndAutomatic")}
          />
          <QuickCard
            to="/commerce/ai"
            icon={<Sparkles className="h-5 w-5" />}
            title={t("commercePage.aiCommerce")}
            description={t("commercePage.recommendationsForecastsAndAbandoned")}
          />
        </div>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-md font-semibold">{t("commercePage.recentOrders")}</h3>
            <Button asChild size="sm" variant="outline">
              <Link to="/commerce/orders">{t("commercePage.viewAll")}</Link>
            </Button>
          </div>
          {isLoading && <Skeleton className="h-24 w-full" />}
          {!isLoading && !data?.recentOrders?.length && (
            <p className="text-base text-muted-foreground py-6 text-center">
              {t("commercePage.noOrdersYetCreateYour")}
            </p>
          )}
          <div className="space-y-2">
            {(data?.recentOrders ?? [])
              .slice(0, 8)
              .map(
                (o: {
                  id: string;
                  total?: number;
                  status?: string;
                  payment_status?: string;
                  created_at?: string;
                }) => (
                  <Link
                    key={o.id}
                    to="/commerce/orders/$orderId"
                    params={{ orderId: o.id }}
                    className="flex items-center justify-between p-3 rounded-control border hover:bg-muted"
                  >
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">{o.status ?? "pending"}</Badge>
                      <span className="text-base">
                        {o.created_at ? zonedDate(o.created_at, { dateStyle: "short" }) : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={o.payment_status === "paid" ? "default" : "secondary"}>
                        {o.payment_status}
                      </Badge>
                      <span className="font-medium">{money(o.total ?? 0)}</span>
                    </div>
                  </Link>
                ),
              )}
          </div>
        </Card>
      </div>
    </>
  );
}

function KpiCard({
  icon,
  label,
  value,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  loading?: boolean;
}) {
  return (
    <KpiTile
      label={label}
      value={loading ? <Skeleton className="h-8 w-20" /> : value}
      icon={icon}
    />
  );
}

function QuickCard({
  to,
  icon,
  title,
  description,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link to={to} className="block">
      <Card className="p-4 hover:border-primary transition-colors h-full">
        <div className="flex items-center gap-2 mb-2">
          {icon}
          <h3 className="text-md font-semibold">{title}</h3>
        </div>
        <p className="text-base text-muted-foreground">{description}</p>
      </Card>
    </Link>
  );
}

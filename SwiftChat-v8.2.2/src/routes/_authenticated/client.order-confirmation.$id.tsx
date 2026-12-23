import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Package } from "lucide-react";
import { myGetOrder } from "@/lib/commerce/client-checkout.functions";
import { Button } from "@/components/ui/button";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
export const Route = createFileRoute("/_authenticated/client/order-confirmation/$id")({
  component: ConfirmationPage,
});

function ConfirmationPage() {
  const { t } = useTranslation("portal");
  const money = useCurrencyFormatter({ locale: "en-US" });
  const { id } = useParams({ from: "/_authenticated/client/order-confirmation/$id" });
  const getOrder = useServerFn(myGetOrder);
  const q = useQuery({
    queryKey: ["client-order", id],
    queryFn: () => getOrder({ data: { orderId: id } }),
  });

  if (q.isLoading)
    return (
      <div className="p-8">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  const order = q.data?.order as
    | {
        order_number: string;
        total: number;
        currency: string;
        status: string;
        payment_status: string;
        channel: string | null;
        notes: string | null;
        shipping_address: unknown;
      }
    | undefined;
  const items = q.data?.items ?? [];
  if (!order) return <div className="p-6">{t("confirmationPage.orderNotFound")}</div>;
  const shipAddr = order.shipping_address as {
    street1?: string;
    city?: string;
    region?: string;
    postal_code?: string;
    country?: string;
  } | null;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="layer-2 p-6 text-center">
        <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
        <h2 className="font-display text-2xl font-semibold mt-2">
          {t("confirmationPage.thanksForYourOrder")}
        </h2>
        <p className="text-base text-muted-foreground mt-1">
          {t("confirmationPage.confirmationNumber")}{" "}
          <span className="font-mono">{order.order_number}</span>
        </p>
        <p className="text-base text-muted-foreground">
          {t("confirmationPage.placedVia")} {order.channel ?? "portal"}{" "}
          {t("confirmationPage.status", { status: order.status })}
        </p>
      </div>

      <div className="layer-2 p-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Package className="w-4 h-4" /> {t("confirmationPage.items")}
        </h3>
        <div className="mt-3 divide-y divide-border">
          {items.map((i: { id: string; name: string; quantity: number; total: number }) => (
            <div key={i.id} className="py-2 flex justify-between text-base">
              <span>
                {i.name} × {i.quantity}
              </span>
              <span>{money(i.total, order.currency)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-border pt-3 flex justify-between font-semibold">
          <span>{t("confirmationPage.total")}</span>
          <span>{money(order.total, order.currency)}</span>
        </div>
      </div>

      {shipAddr?.street1 && (
        <div className="layer-2 p-4 text-base">
          <h3 className="text-md font-semibold">{t("confirmationPage.shippingTo")}</h3>
          <p className="mt-1 text-muted-foreground">
            {shipAddr.street1}, {shipAddr.city} {shipAddr.region ?? ""} {shipAddr.postal_code},{" "}
            {shipAddr.country}
          </p>
        </div>
      )}

      <div className="flex gap-2 justify-center">
        <Button asChild variant="outline">
          <Link to="/client/orders">{t("confirmationPage.viewOrders")}</Link>
        </Button>
        <Button asChild>
          <Link to="/client">{t("confirmationPage.backToDashboard")}</Link>
        </Button>
      </div>
    </div>
  );
}

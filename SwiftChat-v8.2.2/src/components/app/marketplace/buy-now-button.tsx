import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  listPluginPaymentOptions,
  startPluginCheckout,
} from "@/lib/marketplace/plugin-checkout.functions";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/**
 * `currency` is the listing's own, resolved by the caller against the tenant —
 * this helper no longer substitutes dollars for a missing one.
 */
export function formatPluginPrice(
  priceCents: number,
  currency: string,
  pricingModel: string,
): string {
  if (!priceCents) return "Free";
  const amount = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(priceCents / 100);
  return pricingModel === "subscription" ? `${amount}/mo` : amount;
}

type Props = {
  pluginId: string;
  priceCents: number;
  currency: string;
  pricingModel: string;
  size?: "sm" | "default";
  className?: string;
  onFreeGranted?: () => void;
  disabled?: boolean;
  disabledReason?: string;
};

type Gateway = "stripe" | "paypal" | "manual" | "custom";
type Option = { id: Gateway; label: string; description: string; ready: boolean; reason?: string };

/**
 * Buy now. Free listings are granted at once. Paid listings use the gateways
 * enabled in Super Admin → Payment Gateways: with a single ready gateway
 * checkout starts straight away, otherwise the buyer picks one.
 */
export function BuyNowButton({
  pluginId,
  priceCents,
  currency,
  pricingModel,
  size = "default",
  className,
  onFreeGranted,
  disabled = false,
  disabledReason,
}: Props) {
  const { t } = useTranslation("features");
  const tenantCurrency = useTenantCurrency();
  const checkout = useServerFn(startPluginCheckout);
  const loadOptions = useServerFn(listPluginPaymentOptions);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [choice, setChoice] = useState<Gateway | null>(null);
  const [pendingRef, setPendingRef] = useState<string | null>(null);

  const buy = useMutation({
    mutationFn: (gateway?: Gateway) =>
      checkout({ data: { pluginId, origin: window.location.origin, gateway } }),
    onSuccess: (res) => {
      if (res.free) {
        toast.success(t("buyNowButton.toastLicenseGrantedThisListingIs"));
        onFreeGranted?.();
        return;
      }
      if (res.pending) {
        setOptions(null);
        setPendingRef(res.reference ?? "");
        if (res.url) window.open(res.url, "_blank", "noopener");
        return;
      }
      if (res.url) {
        window.location.href = res.url;
        return;
      }
      toast.error("The payment provider did not return a checkout page.");
    },
    onError: (e: unknown) => toast.error((e as Error)?.message ?? "Could not start checkout"),
  });

  const pick = useMutation({
    mutationFn: () => loadOptions(),
    onSuccess: (list) => {
      if (list.length === 0) {
        toast.error("No payment method is enabled yet. Ask the platform admin to turn one on.");
        return;
      }
      const ready = list.filter((o) => o.ready);
      if (list.length === 1 && ready.length === 1) {
        buy.mutate(ready[0].id);
        return;
      }
      setChoice(ready[0]?.id ?? null);
      setOptions(list);
    },
    onError: (e: unknown) => toast.error((e as Error)?.message ?? "Could not load payment methods"),
  });

  const isFree = priceCents <= 0;
  const price = formatPluginPrice(priceCents, currency || tenantCurrency, pricingModel);
  const label = isFree ? "Get for free" : `Buy · ${price}`;
  const busy = buy.isPending || pick.isPending;

  return (
    <>
      <Button
        size={size}
        className={className}
        onClick={() => (isFree ? buy.mutate(undefined) : pick.mutate())}
        disabled={busy || disabled}
        title={disabledReason}
      >
        {busy ? (
          <Loader2 className="size-4 mr-2 animate-spin" />
        ) : (
          <CreditCard className="size-4 mr-2" />
        )}
        {busy ? "Opening checkout" : label}
      </Button>

      <Dialog open={options !== null} onOpenChange={(o) => !o && setOptions(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Choose how to pay</DialogTitle>
            <DialogDescription>{price}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2" role="radiogroup" aria-label="Payment method">
            {(options ?? []).map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={choice === o.id}
                disabled={!o.ready}
                onClick={() => setChoice(o.id)}
                className={cn(
                  "w-full rounded-control border p-3 text-left transition",
                  choice === o.id ? "border-primary bg-primary/5" : "border-border",
                  !o.ready && "cursor-not-allowed opacity-50",
                )}
              >
                <div className="font-medium">{o.label}</div>
                <div className="text-sm text-muted-foreground">
                  {o.ready ? o.description : o.reason}
                </div>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOptions(null)}>
              Cancel
            </Button>
            <Button
              disabled={!choice || buy.isPending}
              onClick={() => choice && buy.mutate(choice)}
            >
              {buy.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pendingRef !== null} onOpenChange={(o) => !o && setPendingRef(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-success" /> Payment request sent
            </DialogTitle>
            <DialogDescription>
              Reference <span className="font-mono font-medium">{pendingRef}</span>. Quote it when
              you pay. Your license is issued as soon as the payment is confirmed, and you will get
              a notification.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setPendingRef(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

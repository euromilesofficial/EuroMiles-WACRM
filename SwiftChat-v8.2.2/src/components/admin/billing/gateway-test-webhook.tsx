/**
 * Send test webhook (super admins only).
 *
 * Fires an unsigned synthetic delivery at the platform's own billing webhook
 * endpoint and shows the resulting delivery row immediately. The endpoint
 * rejects the unsigned payload by design, so no billing data is affected.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Loader2, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/pro-patterns";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sendGatewayTestWebhook } from "@/lib/billing/gateway-webhook-test.functions";
import { useTranslation } from "react-i18next";

type TestResult = Awaited<ReturnType<typeof sendGatewayTestWebhook>>;

const STATUS_STYLE: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" }
> = {
  processed: { label: "Delivered", variant: "default" },
  misconfigured: { label: "Misconfigured", variant: "secondary" },
  failed: { label: "Failed", variant: "destructive" },
};

export function GatewayTestWebhook({ gatewayIds }: { gatewayIds: string[] }) {
  const { t } = useTranslation("admin");
  const sendFn = useServerFn(sendGatewayTestWebhook);
  const [providerId, setProviderId] = useState(gatewayIds[0] ?? "");
  const [result, setResult] = useState<TestResult | null>(null);

  const mutation = useMutation({
    mutationFn: (id: string) => sendFn({ data: { provider_id: id } }),
    onSuccess: (data) => {
      setResult(data);
      if (data.status === "processed")
        toast.success(t("gatewayTestWebhook.toastTestWebhookDelivered"));
      else if (data.status === "misconfigured")
        toast.warning(t("gatewayTestWebhook.toastEndpointReachableButMisconfigur"));
      else toast.error(t("gatewayTestWebhook.toastTestWebhookFailed"));
    },
    onError: (error: Error) => toast.error(error.message || "Could not send test webhook"),
  });

  const style = result ? (STATUS_STYLE[result.status] ?? STATUS_STYLE["failed"]!) : null;

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-md font-semibold">{t("gatewayTestWebhook.sendTestWebhook")}</h3>
          <p className="text-base text-muted-foreground">
            {t("gatewayTestWebhook.firesAnUnsignedTestDelivery")}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">{t("gatewayTestWebhook.gateway")}</Label>
          <Select value={providerId} onValueChange={setProviderId}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder={t("gatewayTestWebhook.selectGateway")} />
            </SelectTrigger>
            <SelectContent>
              {gatewayIds.map((id) => (
                <SelectItem key={id} value={id}>
                  {id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          disabled={!providerId || mutation.isPending}
          onClick={() => mutation.mutate(providerId)}
        >
          {mutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {t("gatewayTestWebhook.sendTestWebhook")}
        </Button>
      </div>

      {result && style ? (
        <Surface level={1} className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {result.status === "processed" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : result.status === "misconfigured" ? (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            ) : (
              <XCircle className="h-4 w-4 text-destructive" />
            )}
            <Badge variant={style.variant}>{style.label}</Badge>
            <span className="text-xs text-muted-foreground">
              HTTP {result.httpStatus ?? "—"} · {result.latencyMs ?? "—"}{" "}
              {t("gatewayTestWebhook.ms")}{" "}
              {result.receivedAt ? new Date(result.receivedAt).toLocaleString() : "not recorded"}
            </span>
          </div>
          <dl className="grid gap-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("gatewayTestWebhook.deliveryRow")}</dt>
              <dd className="font-mono break-all">{result.deliveryId ?? "not recorded"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gatewayTestWebhook.eventId")}</dt>
              <dd className="font-mono break-all">{result.eventId}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">{t("gatewayTestWebhook.endpoint")}</dt>
              <dd className="font-mono break-all">{result.endpoint}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gatewayTestWebhook.webhookSecret")}</dt>
              <dd>{result.secretConfigured ? "Configured" : "Missing"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gatewayTestWebhook.reachable")}</dt>
              <dd>{result.reachable ? "Yes" : "No"}</dd>
            </div>
          </dl>
          {result.errorMessage ? (
            <p className="text-xs text-destructive break-words">{result.errorMessage}</p>
          ) : null}
        </Surface>
      ) : null}
    </Card>
  );
}

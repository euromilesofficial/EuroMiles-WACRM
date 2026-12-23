import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CreditCard, Globe, Star } from "lucide-react";

import { GatewaySettingsPanel } from "@/components/admin/billing/gateway-settings-panel";
import { GatewayPermissionNotice } from "@/components/admin/billing/gateway-permission-notice";
import { GatewayAuditLog } from "@/components/admin/billing/gateway-audit-log";
import { GatewayTestWebhook } from "@/components/admin/billing/gateway-test-webhook";
import { GatewayWebhookHealth } from "@/components/admin/billing/gateway-webhook-health";
import { GatewayWebhookReplay } from "@/components/admin/billing/gateway-webhook-replay";
import { PaymentsLedger } from "@/components/admin/billing/payments-ledger";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/shared/components/page-header";
import { StatCard } from "@/shared/components/stat-card";
import { listGateways } from "@/lib/billing/gateways.functions";
import { useTranslation } from "react-i18next";

export function GatewayManager() {
  const { t } = useTranslation("admin");
  const gatewaysFn = useServerFn(listGateways);
  const gatewaysQ = useQuery({
    queryKey: ["billing", "gateways"],
    queryFn: () => gatewaysFn(),
  });

  const gateways = useMemo(() => gatewaysQ.data ?? [], [gatewaysQ.data]);

  const stats = useMemo(() => {
    let enabled = 0;
    let live = 0;
    let builtIn = 0;
    let defaultGw: (typeof gateways)[number] | undefined;
    for (const g of gateways) {
      if (g.enabled) enabled++;
      if (g.mode === "live") live++;
      if (g.builtIn) builtIn++;
      if (g.isDefault) defaultGw = g;
    }
    return {
      total: gateways.length,
      enabled,
      disabled: gateways.length - enabled,
      live,
      sandbox: gateways.length - live,
      builtIn,
      custom: gateways.length - builtIn,
      defaultGw,
    };
  }, [gateways]);

  const gatewayIds = useMemo(() => gateways.map((g) => g.id), [gateways]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("gatewayManager.paymentGateways")}
        description={t("gatewayManager.manageProviderCapabilitiesPaymentHis")}
      />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Gateways"
          value={stats.total}
          icon={<CreditCard className="w-4 h-4" />}
          tone="brand"
          loading={gatewaysQ.isLoading}
          timeframe={`${stats.builtIn} built-in · ${stats.custom} custom`}
        />
        <StatCard
          label="Enabled Gateways"
          value={stats.enabled}
          icon={<CheckCircle2 className="w-4 h-4" />}
          tone="success"
          loading={gatewaysQ.isLoading}
          timeframe={stats.disabled > 0 ? `${stats.disabled} inactive` : "All active"}
        />
        <StatCard
          label="Live Mode"
          value={stats.live}
          icon={<Globe className="w-4 h-4" />}
          tone="neutral"
          loading={gatewaysQ.isLoading}
          timeframe={`${stats.sandbox} in sandbox`}
        />
        <StatCard
          label="Default Gateway"
          value={stats.defaultGw?.displayName ?? "None"}
          icon={<Star className="w-4 h-4" />}
          tone="brand"
          loading={gatewaysQ.isLoading}
          timeframe={stats.defaultGw ? `${stats.defaultGw.mode} mode` : "No default selected"}
        />
      </div>

      {gatewaysQ.isError && <GatewayPermissionNotice error={gatewaysQ.error} />}

      {!gatewaysQ.isError && (
        <Tabs defaultValue="gateways" className="space-y-4">
          <TabsList>
            <TabsTrigger value="gateways">Gateways ({stats.total})</TabsTrigger>
            <TabsTrigger value="payments">{t("gatewayManager.paymentHistory")}</TabsTrigger>
            <TabsTrigger value="webhooks">Webhooks &amp; Audit</TabsTrigger>
          </TabsList>

          <TabsContent value="gateways" className="space-y-4">
            <GatewaySettingsPanel showTools={false} />
          </TabsContent>

          <TabsContent value="payments" className="space-y-4">
            <PaymentsLedger />
          </TabsContent>

          <TabsContent value="webhooks" className="space-y-6">
            <GatewayWebhookHealth />
            <GatewayTestWebhook gatewayIds={gatewayIds} />
            <GatewayWebhookReplay gatewayIds={gatewayIds} />
            <GatewayAuditLog />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

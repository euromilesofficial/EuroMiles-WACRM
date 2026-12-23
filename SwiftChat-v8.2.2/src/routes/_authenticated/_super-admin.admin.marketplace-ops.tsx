import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { MarketplaceOpsConsole } from "@/components/admin/marketplace/marketplace-ops-console";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/marketplace-ops")({
  head: () => ({
    meta: [
      { title: "Super Admin — Marketplace Operations" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: function RouteComponent() {
    const { t } = useTranslation("admin");
    return (
      <AdminPageShell
        title={t("page.marketplaceOperations")}
        description={t("page.analyticsModerationApprovalsSecurity")}
      >
        <MarketplaceOpsConsole />
      </AdminPageShell>
    );
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { SecurityCenter } from "@/components/admin/security/security-center";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/security")({
  head: () => ({
    meta: [{ title: "Super Admin — Security Center" }, { name: "robots", content: "noindex" }],
  }),
  component: function RouteComponent() {
    const { t } = useTranslation("admin");
    return (
      <AdminPageShell
        title={t("page.securityCenter")}
        description={t("page.suspiciousActivityIpDeviceTracking")}
      >
        <SecurityCenter />
      </AdminPageShell>
    );
  },
});

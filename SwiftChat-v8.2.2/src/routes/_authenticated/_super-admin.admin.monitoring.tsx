import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { MonitoringDashboard } from "@/components/admin/monitoring/monitoring-dashboard";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/monitoring")({
  head: () => ({
    meta: [{ title: "Super Admin — Monitoring" }, { name: "robots", content: "noindex" }],
  }),
  component: function RouteComponent() {
    const { t } = useTranslation("admin");
    return (
      <AdminPageShell
        title={t("page.systemMonitoring")}
        description={t("page.realtimeHealthOfComputeDatabase")}
      >
        <MonitoringDashboard />
      </AdminPageShell>
    );
  },
});

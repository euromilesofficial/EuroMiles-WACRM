import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AuditLogsExplorer } from "@/components/admin/security/audit-logs-explorer";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/audit-logs")({
  head: () => ({
    meta: [{ title: "Super Admin — Audit & Logs" }, { name: "robots", content: "noindex" }],
  }),
  component: function RouteComponent() {
    const { t } = useTranslation("admin");
    return (
      <AdminPageShell
        title={t("page.auditLogs")}
        description={t("page.unifiedSearchableTrailAcrossAudit")}
      >
        <AuditLogsExplorer />
      </AdminPageShell>
    );
  },
});

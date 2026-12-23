import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { SupportTicketsManager } from "@/components/admin/comms/support-tickets-manager";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/support")({
  head: () => ({
    meta: [{ title: "Super Admin — Support Center" }, { name: "robots", content: "noindex" }],
  }),
  component: SupportCenterPage,
});

function SupportCenterPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("supportCenterPage.supportCenter")}
      description={t("supportCenterPage.everyOpenTicketSlaTimer")}
    >
      <SupportTicketsManager />
    </AdminPageShell>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { CrmConsole } from "@/components/admin/operations/crm-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/crm")({
  head: () => ({
    meta: [{ title: "CRM & Sales — Super Admin" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminPageShell
      title="CRM & Sales Control Plane"
      description="Oversee leads, deals pipeline, quotes, invoices, catalog products, and public digital cards across every workspace."
    >
      <CrmConsole />
    </AdminPageShell>
  ),
});

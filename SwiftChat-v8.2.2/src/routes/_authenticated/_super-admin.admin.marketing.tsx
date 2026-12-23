import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { MarketingConsole } from "@/components/admin/operations/marketing-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/marketing")({
  head: () => ({
    meta: [{ title: "Marketing Governance — Super Admin" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminPageShell
      title="Marketing Governance Hub"
      description="Approve or pause campaigns, control drip sequences, moderate scheduled social posts, and manage audience presets across tenants."
    >
      <MarketingConsole />
    </AdminPageShell>
  ),
});

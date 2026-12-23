import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AutomationConsole } from "@/components/admin/operations/automation-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/automation")({
  head: () => ({
    meta: [{ title: "Automation & Bots — Super Admin" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminPageShell
      title="Automation, Bots & Knowledge Base"
      description="Control workflow automations, inspect run failures, trigger emergency chatbot kill switches, and govern KB AI training."
    >
      <AutomationConsole />
    </AdminPageShell>
  ),
});

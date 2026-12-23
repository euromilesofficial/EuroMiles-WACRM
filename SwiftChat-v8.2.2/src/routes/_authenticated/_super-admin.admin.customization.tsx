import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { CustomizationConsole } from "@/components/admin/platform/customization-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/customization")({
  head: () => ({
    meta: [
      { title: "Customization & Themes — Super Admin" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <AdminPageShell
      title="Customization & White-Label Governance"
      description="Verify custom domains, strip unsafe CSS/JS overrides, govern custom fields, moderate themes, and jump to platform defaults."
    >
      <CustomizationConsole />
    </AdminPageShell>
  ),
});

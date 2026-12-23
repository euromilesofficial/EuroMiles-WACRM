import { createFileRoute } from "@tanstack/react-router";
import { PlanManager } from "@/components/admin/plans/plan-manager";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/plans")({
  staticData: { breadcrumb: "Plans" },
  head: () => ({
    meta: [{ title: "Super Admin — Plans" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
      <PlanManager />
    </main>
  ),
});

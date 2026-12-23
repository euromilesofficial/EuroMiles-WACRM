import { createFileRoute } from "@tanstack/react-router";
import { FeatureManager } from "@/components/admin/features/feature-manager";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/features")({
  staticData: { breadcrumb: "Plan Features" },
  head: () => ({
    meta: [{ title: "Super Admin — Plan Features" }, { name: "robots", content: "noindex" }],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <main className="p-4 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl w-full min-w-0 mx-auto">
      <FeatureManager />
    </main>
  );
}

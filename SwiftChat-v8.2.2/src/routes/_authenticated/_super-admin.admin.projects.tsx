import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { ProjectsConsole } from "@/components/admin/operations/projects-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/projects")({
  head: () => ({
    meta: [{ title: "Project Management — Super Admin" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminPageShell
      title="Project Management Control Plane"
      description="Monitor and govern tenant projects, task progress, overdue bottlenecks, and holds."
    >
      <ProjectsConsole />
    </AdminPageShell>
  ),
});

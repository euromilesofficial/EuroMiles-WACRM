/**
 * Super Admin — Cross-Tenant Project Management Control Plane.
 *
 * Governs `pm_projects` and `pm_tasks` across workspaces: track velocity,
 * override blocked/runaway projects (activate / on_hold / complete / archive),
 * adjust urgent task priorities/statuses, or clean up abandoned records.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  requireAdminRead,
  requireAdminWrite,
  resolveWorkspaceNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export interface PmProjectAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  description: string | null;
  status: "planning" | "active" | "on_hold" | "completed" | "archived";
  color: string;
  startDate: string | null;
  dueDate: string | null;
  taskCount: number;
  doneTaskCount: number;
  memberCount: number;
  createdAt: string;
}

export interface PmTaskAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  projectId: string;
  projectName: string;
  title: string;
  status: "backlog" | "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  dueDate: string | null;
  overdue: boolean;
  createdAt: string;
}

export interface ProjectsAdminOverview {
  kpis: {
    totalProjects: number;
    activeProjects: number;
    onHoldProjects: number;
    totalTasks: number;
    doneTasks: number;
    urgentTasks: number;
    overdueTasks: number;
  };
  projects: PmProjectAdminItem[];
  tasks: PmTaskAdminItem[];
  tableNotices: string[];
}

export const getProjectsAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ProjectsAdminOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [projectRows, taskRows, memberRows] = await Promise.all([
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        name: string;
        description: string | null;
        status: PmProjectAdminItem["status"];
        color: string;
        start_date: string | null;
        due_date: string | null;
        created_at: string;
      }>(
        "pm_projects",
        () =>
          admin
            .from("pm_projects")
            .select(
              "id, workspace_id, name, description, status, color, start_date, due_date, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        project_id: string;
        title: string;
        status: PmTaskAdminItem["status"];
        priority: PmTaskAdminItem["priority"];
        due_date: string | null;
        created_at: string;
      }>(
        "pm_tasks",
        () =>
          admin
            .from("pm_tasks")
            .select("id, workspace_id, project_id, title, status, priority, due_date, created_at")
            .order("created_at", { ascending: false })
            .limit(300),
        tableNotices,
      ),
      safeAdminQuery<{ project_id: string }>(
        "pm_project_members",
        () => admin.from("pm_project_members").select("project_id").limit(1000),
        tableNotices,
      ),
    ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [...projectRows.map((p) => p.workspace_id), ...taskRows.map((t) => t.workspace_id)],
      tableNotices,
    );

    const projectNameMap = new Map(projectRows.map((p) => [p.id, p.name]));
    const taskStats = new Map<string, { total: number; done: number }>();
    for (const t of taskRows) {
      const s = taskStats.get(t.project_id) ?? { total: 0, done: 0 };
      s.total += 1;
      if (t.status === "done") s.done += 1;
      taskStats.set(t.project_id, s);
    }

    const memberCounts = new Map<string, number>();
    for (const m of memberRows) {
      memberCounts.set(m.project_id, (memberCounts.get(m.project_id) ?? 0) + 1);
    }

    const projects: PmProjectAdminItem[] = projectRows.map((p) => {
      const ts = taskStats.get(p.id) ?? { total: 0, done: 0 };
      return {
        id: p.id,
        workspaceId: p.workspace_id,
        workspaceName: workspaceLabel(wsMap, p.workspace_id),
        name: p.name,
        description: p.description,
        status: p.status,
        color: p.color,
        startDate: p.start_date,
        dueDate: p.due_date,
        taskCount: ts.total,
        doneTaskCount: ts.done,
        memberCount: memberCounts.get(p.id) ?? 0,
        createdAt: p.created_at,
      };
    });

    const today = new Date().toISOString().slice(0, 10);
    const tasks: PmTaskAdminItem[] = taskRows.map((t) => ({
      id: t.id,
      workspaceId: t.workspace_id,
      workspaceName: workspaceLabel(wsMap, t.workspace_id),
      projectId: t.project_id,
      projectName: projectNameMap.get(t.project_id) ?? t.project_id.slice(0, 8),
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.due_date,
      overdue: Boolean(t.due_date && t.due_date < today && t.status !== "done"),
      createdAt: t.created_at,
    }));

    return {
      kpis: {
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === "active").length,
        onHoldProjects: projects.filter((p) => p.status === "on_hold").length,
        totalTasks: tasks.length,
        doneTasks: tasks.filter((t) => t.status === "done").length,
        urgentTasks: tasks.filter(
          (t) => (t.priority === "urgent" || t.priority === "high") && t.status !== "done",
        ).length,
        overdueTasks: tasks.filter((t) => t.overdue).length,
      },
      projects,
      tasks,
      tableNotices,
    };
  });

export const mutatePmProjectAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["planning", "active", "on_hold", "completed", "archived"]).optional(),
        remove: z.boolean().optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    if (data.remove) {
      const { error } = await admin.from("pm_projects").delete().eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (!data.status) throw new Error("Status is required");
    const { error } = await admin
      .from("pm_projects")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const mutatePmTaskAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["backlog", "todo", "in_progress", "review", "done"]).optional(),
        priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
        remove: z.boolean().optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    if (data.remove) {
      const { error } = await admin.from("pm_tasks").delete().eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.status) patch.status = data.status;
    if (data.priority) patch.priority = data.priority;
    const { error } = await admin.from("pm_tasks").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

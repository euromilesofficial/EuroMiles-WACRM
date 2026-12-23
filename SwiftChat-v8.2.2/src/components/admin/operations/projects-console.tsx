import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  PauseCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";

import {
  getProjectsAdminOverview,
  mutatePmProjectAdmin,
  mutatePmTaskAdmin,
  type PmProjectAdminItem,
  type PmTaskAdminItem,
} from "@/lib/admin/projects.functions";
import { OP_STATUS_TONE, OpErrorBanner, OpKpiCard, OpNoticesBanner, fmtWhen } from "./shared-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ConfirmPm =
  | { kind: "project"; id: string; title: string; remove?: boolean }
  | { kind: "task"; id: string; title: string; remove?: boolean }
  | null;

export function ProjectsConsole() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getProjectsAdminOverview);
  const mutateProjectFn = useServerFn(mutatePmProjectAdmin);
  const mutateTaskFn = useServerFn(mutatePmTaskAdmin);

  const [tab, setTab] = React.useState<"projects" | "tasks">("projects");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [confirmDelete, setConfirmDelete] = React.useState<ConfirmPm>(null);

  const query = useQuery({
    queryKey: ["admin", "projects-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const projectMutation = useMutation({
    mutationFn: (input: { id: string; status?: PmProjectAdminItem["status"]; remove?: boolean }) =>
      mutateProjectFn({ data: input }),
    onSuccess: () => {
      toast.success("Project updated.");
      setConfirmDelete(null);
      void qc.invalidateQueries({ queryKey: ["admin", "projects-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const taskMutation = useMutation({
    mutationFn: (input: {
      id: string;
      status?: PmTaskAdminItem["status"];
      priority?: PmTaskAdminItem["priority"];
      remove?: boolean;
    }) => mutateTaskFn({ data: input }),
    onSuccess: () => {
      toast.success("Task updated.");
      setConfirmDelete(null);
      void qc.invalidateQueries({ queryKey: ["admin", "projects-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const q = search.trim().toLowerCase();

  const projects = React.useMemo(
    () =>
      (query.data?.projects ?? []).filter((p) => {
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (!q) return true;
        return [p.name, p.workspaceName, p.description ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.projects, q, statusFilter],
  );

  const tasks = React.useMemo(
    () =>
      (query.data?.tasks ?? []).filter((t) => {
        if (statusFilter === "overdue") {
          if (!t.overdue) return false;
        } else if (statusFilter !== "all" && t.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [t.title, t.projectName, t.workspaceName, t.priority].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.tasks, q, statusFilter],
  );

  const totalCount = tab === "projects" ? projects.length : tasks.length;
  const safePage = clampPage(page, totalCount, pageSize);
  const pagedProjects = React.useMemo(
    () => pageSlice(projects, safePage, pageSize),
    [projects, safePage, pageSize],
  );
  const pagedTasks = React.useMemo(
    () => pageSlice(tasks, safePage, pageSize),
    [tasks, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Total Projects"
          value={query.isLoading ? null : String(k?.totalProjects ?? 0)}
          icon={FolderKanban}
          hint={`${k?.activeProjects ?? 0} active`}
        />
        <OpKpiCard
          label="On Hold Projects"
          value={query.isLoading ? null : String(k?.onHoldProjects ?? 0)}
          icon={PauseCircle}
          tone={
            (k?.onHoldProjects ?? 0) > 0
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground"
          }
          hint="Blocked or paused workspaces"
        />
        <OpKpiCard
          label="Total Project Tasks"
          value={query.isLoading ? null : String(k?.totalTasks ?? 0)}
          icon={ListTodo}
          tone="text-sky-600 dark:text-sky-400"
          hint={`${k?.doneTasks ?? 0} completed`}
        />
        <OpKpiCard
          label="Urgent / Overdue"
          value={query.isLoading ? null : String((k?.overdueTasks ?? 0) || (k?.urgentTasks ?? 0))}
          icon={AlertTriangle}
          tone={
            (k?.overdueTasks ?? 0) > 0
              ? "text-rose-600 dark:text-rose-400"
              : "text-muted-foreground"
          }
          hint={`${k?.overdueTasks ?? 0} overdue · ${k?.urgentTasks ?? 0} urgent/high`}
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as "projects" | "tasks");
          setStatusFilter("all");
          setPage(1);
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-10">
            <TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger>
            <TabsTrigger value="tasks">Tasks Backlog ({tasks.length})</TabsTrigger>
          </TabsList>
          <SearchBox
            value={search}
            onValueChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
            placeholder="Search workspace, project name, or task title..."
            className="flex-1 min-w-[220px] [&_input]:!h-10"
          />
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-10 w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {tab === "projects" ? (
                <>
                  <SelectItem value="planning">Planning</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </>
              ) : (
                <>
                  <SelectItem value="backlog">Backlog</SelectItem>
                  <SelectItem value="todo">Todo</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="review">Review</SelectItem>
                  <SelectItem value="done">Done</SelectItem>
                  <SelectItem value="overdue">Overdue Only</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh projects"
          >
            <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <TabsContent value="projects" className="mt-4 space-y-2.5">
          {query.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
          ) : pagedProjects.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No projects found across workspaces.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedProjects.map((p) => (
                <Card key={p.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-medium truncate">{p.name}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[p.status] ?? ""}>
                          {p.status}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{p.workspaceName}</span>
                        <span>
                          · {p.doneTaskCount}/{p.taskCount} tasks done
                        </span>
                        <span>· {p.memberCount} members</span>
                        {p.dueDate && <span>· Due {p.dueDate}</span>}
                        <span>· Created {fmtWhen(p.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        value={p.status}
                        disabled={projectMutation.isPending}
                        onValueChange={(status) =>
                          projectMutation.mutate({
                            id: p.id,
                            status: status as PmProjectAdminItem["status"],
                          })
                        }
                      >
                        <SelectTrigger className="h-9 w-[140px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="planning">Planning</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="on_hold">On Hold</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() =>
                          setConfirmDelete({ kind: "project", id: p.id, title: p.name })
                        }
                        aria-label={`Delete project ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={projects.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="projects"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="tasks" className="mt-4 space-y-2.5">
          {pagedTasks.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No project tasks match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedTasks.map((t) => (
                <Card key={t.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{t.title}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[t.status] ?? ""}>
                          {t.status}
                        </Badge>
                        <Badge variant="outline" className={OP_STATUS_TONE[t.priority] ?? ""}>
                          {t.priority}
                        </Badge>
                        {t.overdue && (
                          <Badge variant="outline" className={OP_STATUS_TONE.failed}>
                            Overdue
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{t.workspaceName}</span>
                        <span>· Project: {t.projectName}</span>
                        {t.dueDate && <span>· Due {t.dueDate}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        value={t.status}
                        disabled={taskMutation.isPending}
                        onValueChange={(status) =>
                          taskMutation.mutate({
                            id: t.id,
                            status: status as PmTaskAdminItem["status"],
                          })
                        }
                      >
                        <SelectTrigger className="h-9 w-[135px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="backlog">Backlog</SelectItem>
                          <SelectItem value="todo">Todo</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="review">Review</SelectItem>
                          <SelectItem value="done">Done</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={taskMutation.isPending}
                        onClick={() => taskMutation.mutate({ id: t.id, status: "done" })}
                        aria-label={`Complete task ${t.title}`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setConfirmDelete({ kind: "task", id: t.id, title: t.title })}
                        aria-label={`Delete task ${t.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={tasks.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="tasks"
                />
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {confirmDelete?.kind} &ldquo;{confirmDelete?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the record from the tenant workspace.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={projectMutation.isPending || taskMutation.isPending}
              onClick={() => {
                if (!confirmDelete) return;
                if (confirmDelete.kind === "project") {
                  projectMutation.mutate({ id: confirmDelete.id, remove: true });
                } else {
                  taskMutation.mutate({ id: confirmDelete.id, remove: true });
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

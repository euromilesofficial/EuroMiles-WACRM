import { useState } from "react";
import { FolderKanban, Loader2, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buildProjectUpdate } from "@/lib/inbox/project-update";
import {
  usePmProjects,
  usePmTasks,
  type PmProject,
  type PmTaskStatus,
} from "@/lib/project-management/client";

const TASK_STATUS_KEYS = {
  backlog: "projectPicker.taskStatus.backlog",
  todo: "projectPicker.taskStatus.todo",
  in_progress: "projectPicker.taskStatus.inProgress",
  review: "projectPicker.taskStatus.review",
  done: "projectPicker.taskStatus.done",
} as const satisfies Record<PmTaskStatus, string>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  onInsert: (message: string) => void;
};

function ProjectTasks({
  project,
  workspaceId,
  onInsert,
}: {
  project: PmProject;
  workspaceId: string;
  onInsert: (message: string) => void;
}) {
  const { t, i18n } = useTranslation("inbox");
  const tasksQuery = usePmTasks(workspaceId, project.id);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [taskSearch, setTaskSearch] = useState("");
  const tasks = (tasksQuery.data ?? []).filter(
    (task) => task.project_id === project.id && task.workspace_id === workspaceId,
  );
  const visibleTasks = tasks.filter((task) =>
    task.title.toLowerCase().includes(taskSearch.trim().toLowerCase()),
  );
  const selectedTasks = tasks.filter((task) => selectedIds.includes(task.id));
  const preview = buildProjectUpdate(project, selectedTasks);

  const formatDueDate = (value: string) => {
    const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
    return Number.isNaN(date.valueOf())
      ? value.slice(0, 10)
      : new Intl.DateTimeFormat(i18n.language || "en", {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(date);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-control bg-[var(--bg-recessed)] bg-card border p-3">
        <div className="flex items-start gap-2">
          <FolderKanban className="mt-0.5 h-4 w-4 text-primary" />
          <div>
            <p className="text-base font-semibold">{project.name}</p>
            <p className="text-xs text-muted-foreground">{t("projectPicker.tasksHint")}</p>
          </div>
        </div>
      </div>
      <Input
        aria-label={t("projectPicker.searchTasksAria")}
        value={taskSearch}
        onChange={(event) => setTaskSearch(event.target.value)}
        placeholder={t("projectPicker.searchTasksPlaceholder")}
      />
      <div className="max-h-48 space-y-1 overflow-y-auto layer-2 p-2">
        {tasksQuery.isLoading ? (
          <p className="flex items-center gap-2 p-2 text-base text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("projectPicker.loadingTasks")}
          </p>
        ) : tasksQuery.isError ? (
          <p className="p-2 text-base text-destructive">{t("projectPicker.loadTasksError")}</p>
        ) : visibleTasks.length === 0 ? (
          <p className="p-2 text-base text-muted-foreground">{t("projectPicker.noMatchingTasks")}</p>
        ) : (
          visibleTasks.map((task) => (
            <label
              key={task.id}
              className="flex cursor-pointer items-start gap-3 rounded-control p-2 hover:bg-muted"
            >
              <Checkbox
                aria-label={t("projectPicker.includeTaskAria", { title: task.title })}
                checked={selectedIds.includes(task.id)}
                onCheckedChange={(checked) =>
                  setSelectedIds((current) =>
                    checked ? [...current, task.id] : current.filter((id) => id !== task.id),
                  )
                }
              />
              <span className="min-w-0 text-base">
                <span className="block break-words font-medium">{task.title}</span>
                <span className="text-xs text-muted-foreground">
                  {t(TASK_STATUS_KEYS[task.status])}
                  {task.due_date
                    ? t("projectPicker.dueSuffix", { date: formatDueDate(task.due_date) })
                    : ""}
                </span>
              </span>
            </label>
          ))
        )}
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">
          {t("projectPicker.messagePreview")}
        </p>
        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-control bg-[var(--bg-recessed)] bg-card border p-3 font-sans text-base">
          {preview}
        </pre>
      </div>
      <DialogFooter>
        <Button type="button" onClick={() => onInsert(preview)}>
          {t("projectPicker.addToMessage")}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function ProjectUpdatePicker({ open, onOpenChange, workspaceId, onInsert }: Props) {
  const { t } = useTranslation("inbox");
  const projectsQuery = usePmProjects(open ? workspaceId : null);
  const [search, setSearch] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const projects = (projectsQuery.data ?? []).filter(
    (project) => project.workspace_id === workspaceId && project.status !== "archived",
  );
  const selectedProject = projects.find((project) => project.id === selectedProjectId);
  const visibleProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const close = () => {
    setSearch("");
    setSelectedProjectId(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("projectPicker.title")}</DialogTitle>
          <DialogDescription>{t("projectPicker.description")}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            aria-label={t("projectPicker.searchProjectsAria")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("projectPicker.searchProjectsPlaceholder")}
            className="pl-9"
          />
        </div>
        <div className="max-h-40 space-y-1 overflow-y-auto layer-2 p-2">
          {projectsQuery.isLoading ? (
            <p className="flex items-center gap-2 p-2 text-base text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("projectPicker.loadingProjects")}
            </p>
          ) : projectsQuery.isError ? (
            <p className="p-2 text-base text-destructive">{t("projectPicker.loadProjectsError")}</p>
          ) : visibleProjects.length === 0 ? (
            <p className="p-2 text-base text-muted-foreground">{t("projectPicker.noProjects")}</p>
          ) : (
            visibleProjects.map((project) => (
              <Button
                key={project.id}
                type="button"
                variant={project.id === selectedProjectId ? "secondary" : "ghost"}
                className="h-auto w-full justify-start whitespace-normal text-left px-4 py-2"
                onClick={() => setSelectedProjectId(project.id)}
              >
                <FolderKanban className="mr-2 h-4 w-4 shrink-0" /> {project.name}
              </Button>
            ))
          )}
        </div>
        {selectedProject && (
          <ProjectTasks
            key={selectedProject.id}
            project={selectedProject}
            workspaceId={workspaceId}
            onInsert={(message) => {
              onInsert(message);
              close();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

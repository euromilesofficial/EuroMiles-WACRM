import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FolderKanban, Loader2, ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";
import {
  usePmProjects,
  useCreatePmTask,
  type PmTaskPriority,
  type PmTaskStatus,
} from "@/lib/project-management/client";
import type { ConversationRow } from "@/hooks/use-conversations";
import type { UnifiedConversationTask } from "@/hooks/use-conversation-tasks";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: UnifiedConversationTask | null;
  conversation?: ConversationRow;
  workspaceId?: string;
};

const mapPriorityToPm = (p?: string): PmTaskPriority => {
  if (p === "urgent") return "urgent";
  if (p === "high") return "high";
  if (p === "low") return "low";
  return "medium";
};

export function ConvertTaskToProjectDialog({
  open,
  onOpenChange,
  task,
  conversation,
  workspaceId,
}: Props) {
  const { t } = useTranslation(["inbox", "common"]);
  const qc = useQueryClient();
  const effectiveWorkspaceId = workspaceId || conversation?.workspace_id;
  const projects = usePmProjects(open ? effectiveWorkspaceId : null);
  const createPmTask = useCreatePmTask();

  const [projectId, setProjectId] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [status, setStatus] = useState<PmTaskStatus>("todo");
  const [priority, setPriority] = useState<PmTaskPriority>("medium");
  const [due, setDue] = useState<string>("");

  useEffect(() => {
    if (open && task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setPriority(mapPriorityToPm(task.priority));
      setStatus("todo");
      setDue(task.due ? task.due.slice(0, 10) : "");
    }
  }, [open, task]);

  // Pre-select first project if only one exists or when loaded
  useEffect(() => {
    if (open && projects.data && projects.data.length > 0 && !projectId) {
      setProjectId(projects.data[0].id);
    }
  }, [open, projects.data, projectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !projectId || !effectiveWorkspaceId) return;

    const selectedProject = (projects.data ?? []).find((p) => p.id === projectId);

    try {
      // 1. Create the task in Project Management (pm_tasks)
      await createPmTask.mutateAsync({
        workspace_id: effectiveWorkspaceId,
        project_id: projectId,
        title: title.trim(),
        description: description.trim() || null,
        priority,
        status,
        due_date: due || null,
        conversation_id: conversation?.id,
        contact_id: conversation?.contact_id,
      });

      // 2. Mark the CRM task as completed with reference to project
      if (task.id) {
        await (sbAny(supabase).from("tasks") as any)
          .update({
            status: "completed",
            custom_fields: {
              converted_to_pm: true,
              target_project_id: projectId,
              target_project_name: selectedProject?.name,
              converted_at: new Date().toISOString(),
            },
          })
          .eq("id", task.id);
      }

      // 3. Invalidate relevant queries
      qc.invalidateQueries({ queryKey: ["unified-conversation-tasks"] });
      qc.invalidateQueries({ queryKey: ["conversation-tasks"] });
      qc.invalidateQueries({ queryKey: ["pm", "tasks"] });
      qc.invalidateQueries({ queryKey: ["contact-tasks"] });
      qc.invalidateQueries({ queryKey: ["task-board"] });

      toast.success(
        t("convertProject.movedToast", {
          project: selectedProject?.name || t("convertProject.defaultProjectName"),
        }),
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("convertProject.moveFailed"));
    }
  };

  const isSubmitting = createPmTask.isPending;
  const canSubmit = !isSubmitting && title.trim().length > 0 && !!projectId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md min-w-0 w-[calc(100vw-2rem)] sm:w-full">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-control bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <FolderKanban className="h-4 w-4" />
            </span>
            <span>{t("convertProject.title")}</span>
          </DialogTitle>
          <DialogDescription>{t("convertProject.description")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* Project Picker */}
          <div className="space-y-1.5">
            <Label htmlFor="pm-select-project" className="text-xs font-semibold">
              {t("convertProject.selectProjectLabel")} <span className="text-destructive">*</span>
            </Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger id="pm-select-project" className="w-full h-9">
                <SelectValue placeholder={t("convertProject.chooseProject")} />
              </SelectTrigger>
              <SelectContent>
                {(projects.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs">
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!projects.isLoading && (projects.data ?? []).length === 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                {t("convertProject.noActiveProjects")}
              </p>
            )}
          </div>

          {/* Task Title */}
          <div className="space-y-1.5">
            <Label htmlFor="pm-task-title" className="text-xs font-semibold">
              {t("convertProject.taskTitleLabel")}
            </Label>
            <Input
              id="pm-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-xs h-9"
              placeholder={t("convertProject.taskTitlePlaceholder")}
              required
            />
          </div>

          {/* Priority & Status */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{t("convertProject.statusLabel")}</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as PmTaskStatus)}>
                <SelectTrigger className="w-full h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todo" className="text-xs">
                    {t("convertProject.status.todo")}
                  </SelectItem>
                  <SelectItem value="in_progress" className="text-xs">
                    {t("convertProject.status.inProgress")}
                  </SelectItem>
                  <SelectItem value="backlog" className="text-xs">
                    {t("convertProject.status.backlog")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{t("convertProject.priorityLabel")}</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as PmTaskPriority)}>
                <SelectTrigger className="w-full h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="urgent" className="text-xs text-rose-600">
                    {t("convertProject.priority.urgent")}
                  </SelectItem>
                  <SelectItem value="high" className="text-xs text-amber-600">
                    {t("convertProject.priority.high")}
                  </SelectItem>
                  <SelectItem value="medium" className="text-xs text-blue-600">
                    {t("convertProject.priority.medium")}
                  </SelectItem>
                  <SelectItem value="low" className="text-xs text-muted-foreground">
                    {t("convertProject.priority.low")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="pm-task-desc" className="text-xs font-semibold">
              {t("convertProject.descriptionLabel")}
            </Label>
            <Textarea
              id="pm-task-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("convertProject.descriptionPlaceholder")}
              className="text-xs"
            />
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!canSubmit}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5" />
              )}
              {t("convertProject.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

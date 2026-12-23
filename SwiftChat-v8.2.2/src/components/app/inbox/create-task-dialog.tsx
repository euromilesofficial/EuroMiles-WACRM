import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, CalendarIcon, Loader2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { RichTextarea } from "@/shared/components/rich-textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";
import { useAuth } from "@/hooks/use-auth";
import {
  usePmProjects,
  useCreatePmTask,
  type PmTaskPriority,
} from "@/lib/project-management/client";
import type { ConversationRow } from "@/hooks/use-conversations";
import { SelectMenu } from "@/components/ui/select-menu";

type Priority = "low" | "normal" | "high" | "urgent";
type Status = "open" | "in_progress" | "completed" | "cancelled";
type Target = "crm" | "project";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversation: ConversationRow;
};

type Draft = {
  title: string;
  description: string;
  priority: Priority;
  status: Status;
  due: string;
};

const EMPTY: Draft = {
  title: "",
  description: "",
  priority: "normal",
  status: "open",
  due: "",
};

const pmPriority: Record<Priority, PmTaskPriority> = {
  low: "low",
  normal: "medium",
  high: "high",
  urgent: "urgent",
};

export function CreateTaskDialog({ open, onOpenChange, conversation }: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [target, setTarget] = useState<Target>("crm");
  const [projectId, setProjectId] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const projects = usePmProjects(open ? conversation.workspace_id : null);

  const createCrmTask = useMutation({
    mutationFn: async (input: Draft) => {
      if (!user?.id) throw new Error(t("createTask.notSignedIn"));
      const { error } = await (sbAny(supabase).from("tasks") as any).insert({
        workspace_id: conversation.workspace_id,
        created_by: user.id,
        owner_id: user.id,
        assigned_to: user.id,
        entity_type: "conversation",
        entity_id: conversation.id,
        title: input.title.trim(),
        description: input.description.trim() || null,
        priority: input.priority,
        status: input.status,
        due_at: input.due ? new Date(`${input.due}T09:00:00`).toISOString() : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("createTask.crmCreatedToast"));
      // Refresh everything that shows this task: the conversation's task list,
      // the inbox row badge, and the Tasks board.
      qc.invalidateQueries({ queryKey: ["conversation-tasks", conversation.id] });
      qc.invalidateQueries({ queryKey: ["conversation-open-task-counts"] });
      qc.invalidateQueries({ queryKey: ["task-board"] });
      qc.invalidateQueries({ queryKey: ["dash", "task-summary", conversation.workspace_id] });
      setDraft(EMPTY);
      onOpenChange(false);
    },
    // Supabase errors are plain objects, not Error instances, so read .message directly.
    onError: (e) => {
      const msg = (e as { message?: string } | null)?.message;
      toast.error(
        msg
          ? t("createTask.createFailedWithMessage", { message: msg })
          : t("createTask.createFailed"),
      );
    },
  });

  const createPmTask = useCreatePmTask();

  const create = {
    isPending: createCrmTask.isPending || createPmTask.isPending,
    mutate: (input: Draft) => {
      if (target === "crm") {
        createCrmTask.mutate(input);
        return;
      }
      if (!projectId) return;
      createPmTask.mutate(
        {
          workspace_id: conversation.workspace_id,
          project_id: projectId,
          title: input.title.trim(),
          description: input.description.trim() || null,
          priority: pmPriority[input.priority],
          status: input.status === "completed" ? "done" : "todo",
          due_date: input.due || null,
          contact_id: conversation.contact_id ?? null,
          conversation_id: conversation.id,
        },
        {
          onSuccess: () => {
            toast.success(t("createTask.projectCreatedToast"));
            qc.invalidateQueries({ queryKey: ["contact-tasks"] });
            setDraft(EMPTY);
            onOpenChange(false);
          },
          onError: (e) => {
            const msg = (e as { message?: string } | null)?.message;
            toast.error(
              msg
                ? t("createTask.createFailedWithMessage", { message: msg })
                : t("createTask.createFailed"),
            );
          },
        },
      );
    },
  };

  const canSubmit =
    draft.title.trim().length > 0 && !create.isPending && (target === "crm" || !!projectId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md min-w-0 w-[calc(100vw-2rem)] sm:w-full">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4" />
            {t("createTask.title")}
          </DialogTitle>
          <DialogDescription>{t("createTask.description")}</DialogDescription>
        </DialogHeader>

        <form
          className="min-w-0 w-full space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) create.mutate(draft);
          }}
        >
          <div className="space-y-1.5">
            <Label>{t("createTask.assignTo")}</Label>
            <Tabs value={target} onValueChange={(v) => setTarget(v as Target)}>
              <TabsList className="grid w-full min-w-0 grid-cols-2">
                <TabsTrigger value="crm">{t("createTask.crmTask")}</TabsTrigger>
                <TabsTrigger value="project">{t("createTask.projectTask")}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {target === "project" && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="task-project">{t("createTask.project")}</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger id="task-project" className="min-w-0 max-w-full overflow-hidden [&>span]:min-w-0 [&>span]:truncate">
                  <SelectValue placeholder={t("createTask.chooseProject")} />
                </SelectTrigger>
                <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]">
                  {(projects.data ?? []).map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                      title={p.name}
                      className="min-w-0 [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1 [&>span:last-child]:truncate"
                    >
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!projects.isLoading && (projects.data ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">{t("createTask.noProjects")}</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="task-title">{t("createTask.fields.title")}</Label>
            <Input
              id="task-title"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-description">{t("createTask.fields.description")}</Label>
            <RichTextarea
              id="task-description"
              className="min-w-0 w-full"
              value={draft.description}
              onChange={(v) => setDraft({ ...draft, description: v })}
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="task-priority">{t("createTask.fields.priority")}</Label>
              <SelectMenu
                id="task-priority"
                className="w-full"
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}
              >
                <option value="low">{t("createTask.priority.low")}</option>
                <option value="normal">{t("createTask.priority.normal")}</option>
                <option value="high">{t("createTask.priority.high")}</option>
                <option value="urgent">{t("createTask.priority.urgent")}</option>
              </SelectMenu>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="task-status">{t("createTask.fields.status")}</Label>
              <SelectMenu
                id="task-status"
                className="w-full"
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
              >
                <option value="open">{t("createTask.status.open")}</option>
                <option value="in_progress">{t("createTask.status.inProgress")}</option>
                <option value="completed">{t("createTask.status.completed")}</option>
                <option value="cancelled">{t("createTask.status.cancelled")}</option>
              </SelectMenu>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-due">{t("createTask.fields.dueDate")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  id="task-due"
                  type="button"
                  variant="outline"
                  className="w-full justify-start font-normal"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {draft.due
                    ? new Intl.DateTimeFormat(i18n.language || "en", { dateStyle: "long" }).format(
                        parseISO(draft.due),
                      )
                    : t("createTask.pickDate")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={draft.due ? parseISO(draft.due) : undefined}
                  onSelect={(d) => setDraft({ ...draft, due: d ? format(d, "yyyy-MM-dd") : "" })}
                  initialFocus
                />
                {draft.due && (
                  <div className="border-t p-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => setDraft({ ...draft, due: "" })}
                    >
                      {t("createTask.clearDate")}
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {create.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              {t("createTask.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

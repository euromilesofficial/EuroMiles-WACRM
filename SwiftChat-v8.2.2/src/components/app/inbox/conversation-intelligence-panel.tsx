import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";

import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  Ban,
  Flame,
  Smile,
  Frown,
  Meh,
  Zap,
  Target,
  Heart,
  Loader2,
  X,
  ListTodo,
  StickyNote,
  Plus,
  Copy,
  Check,
  ArrowDownToLine,
  Clock,
  Pin,
  FolderKanban,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { EmptyState as SharedEmptyState } from "@/shared/components/empty-state";
import { useConversationIntelligence } from "@/hooks/use-conversation-intelligence";
import { AI_TASK_SIGNATURE } from "@/lib/ai/conversation-actions-core";
import {
  useUnifiedConversationTasks,
  type UnifiedConversationTask,
} from "@/hooks/use-conversation-tasks";
import {
  useConversationNotes,
  useCreateNote,
  type ConversationNote,
} from "@/hooks/use-collaboration";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { CreateTaskDialog } from "./create-task-dialog";
import { ConvertTaskToProjectDialog } from "./convert-task-to-project-dialog";
import { AiActionSuggestionsBar } from "./ai-action-suggestions-bar";
import type { ConversationRow } from "@/hooks/use-conversations";
import type { ConversationInsight } from "@/lib/ai/intelligence.functions";

const SENTIMENT_KEYS = {
  positive: "intelligence.values.sentiment.positive",
  neutral: "intelligence.values.sentiment.neutral",
  negative: "intelligence.values.sentiment.negative",
  mixed: "intelligence.values.sentiment.mixed",
} as const;

const URGENCY_KEYS = {
  low: "intelligence.values.urgency.low",
  medium: "intelligence.values.urgency.medium",
  high: "intelligence.values.urgency.high",
  critical: "intelligence.values.urgency.critical",
} as const;

const PRIORITY_KEYS = {
  low: "intelligence.values.priority.low",
  normal: "intelligence.values.priority.normal",
  medium: "intelligence.values.priority.medium",
  high: "intelligence.values.priority.high",
  urgent: "intelligence.values.priority.urgent",
} as const;

const TASK_STATUS_KEYS = {
  open: "intelligence.values.status.open",
  pending: "intelligence.values.status.pending",
  todo: "intelligence.values.status.todo",
  backlog: "intelligence.values.status.backlog",
  in_progress: "intelligence.values.status.in_progress",
  review: "intelligence.values.status.review",
  blocked: "intelligence.values.status.blocked",
  completed: "intelligence.values.status.completed",
  done: "intelligence.values.status.done",
  cancelled: "intelligence.values.status.cancelled",
} as const;

function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (!Number.isFinite(diffSeconds)) return "";

  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });

  if (absSeconds < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffSeconds / 3600);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffSeconds / 86400);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, "month");
  return rtf.format(Math.round(diffDays / 365), "year");
}

function formatDueDate(due: string, locale: string): string {
  const date = new Date(due);
  if (Number.isNaN(date.getTime())) return due;
  return new Intl.DateTimeFormat(locale || "en", { month: "short", day: "numeric" }).format(date);
}

type Props = {
  conversationId: string;
  conversation?: ConversationRow;
  onClose?: () => void;
};

export function ConversationIntelligencePanel({ conversationId, conversation, onClose }: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const locale = i18n.language || "en";
  const { insight, loading, analyzing, analyze } = useConversationIntelligence(conversationId);
  const { active: workspace } = useCurrentWorkspace();
  const { data: tasks = [], isLoading: tasksLoading } = useUnifiedConversationTasks(
    conversationId,
    conversation?.contact_id,
    workspace?.id,
  );
  const { data: notes = [], isLoading: notesLoading } = useConversationNotes(conversationId);
  const createNote = useCreateNote(conversationId, workspace?.id);

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [taskToConvert, setTaskToConvert] = useState<UnifiedConversationTask | null>(null);
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [newNoteBody, setNewNoteBody] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const pickItem = async (text: string, kind: "task" | "note") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore clipboard unavailability */
    }
    window.dispatchEvent(new CustomEvent("inbox:insert-text", { detail: { text } }));
    toast.success(
      kind === "task" ? t("intelligence.toasts.pickedTask") : t("intelligence.toasts.pickedNote"),
    );
  };

  const copyItem = async (text: string, id: string, kind: "taskTitle" | "note") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
      toast.success(
        kind === "taskTitle"
          ? t("intelligence.toasts.copiedTaskTitle")
          : t("intelligence.toasts.copiedNote"),
      );
    } catch {
      toast.error(
        kind === "taskTitle"
          ? t("intelligence.toasts.copyTaskTitleFailed")
          : t("intelligence.toasts.copyNoteFailed"),
      );
    }
  };

  const submitNote = () => {
    if (!newNoteBody.trim()) return;
    createNote.mutate(
      { body: newNoteBody.trim() },
      {
        onSuccess: () => {
          setNewNoteBody("");
          setIsAddingNote(false);
          toast.success(t("intelligence.toasts.noteAdded"));
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : t("intelligence.toasts.noteAddFailed"));
        },
      },
    );
  };

  return (
    <aside className="w-full min-w-0 flex flex-col min-h-0 border-l border-border bg-background">
      <div className="flex items-center shrink-0 h-12 border-b border-border px-4 justify-between">
        <div className="flex items-center gap-2 text-base font-semibold">
          <Sparkles className="h-4 w-4 text-primary" />
          {t("intelligence.title")}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            className="gap-1"
            onClick={() => analyze()}
            disabled={analyzing}
          >
            {analyzing ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
            ) : (
              <RefreshCw className="h-2.5 w-2.5" />
            )}
            <span className="text-xs">{t("intelligence.analyze")}</span>
          </Button>
          {onClose && (
            <Button
              variant="close"
              size="iconXS"
              onClick={onClose}
              aria-label={t("intelligence.closePanelAriaLabel")}
              title={t("common:actions.close")}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <ScrollArea
        className="flex-1 max-h-full min-h-0 w-full"
        viewportClassName="[&>div]:!block [&>div]:!w-full"
      >
        <div className="p-4 space-y-4 min-w-0">
          {loading && !insight ? (
            <LoadingState />
          ) : !insight || !insight.summary ? (
            <>
              <SharedEmptyState
                icon={Sparkles}
                title={t("intelligence.empty.title")}
                description={t("intelligence.empty.description")}
                action={
                  <Button
                    size="sm"
                    onClick={() => analyze()}
                    disabled={analyzing}
                    className="gap-2"
                  >
                    {analyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {t("intelligence.empty.action")}
                  </Button>
                }
              />
              <Separator />
            </>
          ) : (
            <InsightBody insight={insight} stale={insight.needsReanalysis} />
          )}

          {conversation && <AiActionSuggestionsBar conversation={conversation} variant="panel" />}

          {/* Latest Tasks Section (Unified: CRM Tasks + Project Tasks) */}
          <Section
            title={t("intelligence.tasks.title")}
            icon={<ListTodo className="h-3.5 w-3.5 text-primary" />}
            action={
              conversation && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setCreateTaskOpen(true)}
                  className="h-6 text-xs gap-1 px-2 rounded-full hover:bg-muted/60"
                  title={t("intelligence.tasks.createTooltip")}
                >
                  <Plus className="h-3 w-3" /> {t("common:actions.add")}
                </Button>
              )
            }
          >
            <div className="space-y-2 pt-1">
              {tasksLoading ? (
                <div className="space-y-1.5">
                  <Skeleton className="h-10 w-full rounded-control" />
                  <Skeleton className="h-10 w-full rounded-control" />
                </div>
              ) : tasks.length === 0 ? (
                <div className="rounded-control border border-dashed border-border/80 p-3 text-center">
                  <p className="text-xs text-muted-foreground">{t("intelligence.tasks.empty")}</p>
                  {conversation && (
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => setCreateTaskOpen(true)}
                      className="text-xs mt-1 h-auto p-0"
                    >
                      {t("intelligence.tasks.createLink")}
                    </Button>
                  )}
                </div>
              ) : (
                tasks.slice(0, 8).map((task) => {
                  const priorityKey =
                    task.priority in PRIORITY_KEYS
                      ? PRIORITY_KEYS[task.priority as keyof typeof PRIORITY_KEYS]
                      : null;
                  const statusKey =
                    task.status in TASK_STATUS_KEYS
                      ? TASK_STATUS_KEYS[task.status as keyof typeof TASK_STATUS_KEYS]
                      : null;
                  return (
                    <div
                      key={`${task.kind}-${task.id}`}
                      className="group relative rounded-control border border-border/80 bg-card p-2.5 hover:border-primary/40 transition-colors duration-150"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <span className="flex items-start gap-1 text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                          {task.description?.includes(AI_TASK_SIGNATURE) && (
                            <Sparkles
                              className="mt-0.5 h-3 w-3 shrink-0 text-violet-500"
                              aria-hidden="true"
                            />
                          )}
                          <span>{task.title}</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {/* 1-Click Move to Project Button for CRM tasks */}
                          {task.kind === "crm" && task.status !== "completed" && (
                            <Button
                              size="xs"
                              variant="outline"
                              className="h-6 px-2 text-[10px] font-medium gap-1 rounded-full text-violet-600 dark:text-violet-400 border-violet-500/30 hover:bg-violet-500/10"
                              onClick={() => setTaskToConvert(task)}
                              title={t("intelligence.tasks.moveToProjectTooltip")}
                            >
                              <FolderKanban className="h-3 w-3" />{" "}
                              {t("intelligence.tasks.toProject")}
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="outline"
                            className="h-6 px-2 text-[10px] font-medium gap-1 rounded-full text-primary hover:bg-primary/10 border-primary/30"
                            onClick={() => pickItem(task.title, "task")}
                            title={t("intelligence.pickTooltip")}
                          >
                            <ArrowDownToLine className="h-3 w-3" /> {t("intelligence.pick")}
                          </Button>
                          <Button
                            size="iconXS"
                            variant="ghost"
                            className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                            onClick={() => copyItem(task.title, task.id, "taskTitle")}
                            title={t("intelligence.tasks.copyTitle")}
                          >
                            {copiedId === task.id ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        {/* Kind Badge: CRM vs Project */}
                        {task.kind === "project" ? (
                          <span className="px-1.5 py-0.5 rounded-full font-semibold text-[9px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 truncate max-w-[130px]">
                            {t("intelligence.tasks.projectBadge", { name: task.projectName })}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-full font-semibold text-[9px] bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                            {t("intelligence.tasks.crmTask")}
                          </span>
                        )}

                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded-full font-medium uppercase text-[11px]",
                            task.priority === "urgent"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              : task.priority === "high"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : task.priority === "normal" || task.priority === "medium"
                                  ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                                  : "bg-muted text-muted-foreground",
                          )}
                        >
                          {priorityKey ? t(priorityKey) : task.priority}
                        </span>
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded-full font-medium capitalize",
                            task.status === "completed" || task.status === "done"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : task.status === "in_progress"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {statusKey ? t(statusKey) : task.status.replace("_", " ")}
                        </span>
                        {task.due && (
                          <span className="flex items-center gap-1 text-muted-foreground ml-auto">
                            <Clock className="h-2.5 w-2.5" />
                            {formatDueDate(task.due, locale)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Section>

          {/* Latest Notes Section */}
          <Section
            title={t("intelligence.notes.title")}
            icon={<StickyNote className="h-3.5 w-3.5 text-amber-500" />}
            action={
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setIsAddingNote((v) => !v)}
                className="h-6 text-xs gap-1 px-2 rounded-full hover:bg-muted/60"
                title={t("intelligence.notes.addTooltip")}
              >
                <Plus className="h-3 w-3" /> {t("common:actions.add")}
              </Button>
            }
          >
            <div className="space-y-2 pt-1">
              {isAddingNote && (
                <div className="rounded-control border border-border bg-muted/20 p-2.5 space-y-2 animate-in fade-in duration-150">
                  <Textarea
                    placeholder={t("intelligence.notes.placeholder")}
                    rows={2}
                    value={newNoteBody}
                    onChange={(e) => setNewNoteBody(e.target.value)}
                    className="text-xs bg-card"
                    autoFocus
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setIsAddingNote(false);
                        setNewNoteBody("");
                      }}
                      className="h-6 text-xs"
                    >
                      {t("common:actions.cancel")}
                    </Button>
                    <Button
                      size="xs"
                      onClick={submitNote}
                      disabled={createNote.isPending || !newNoteBody.trim()}
                      className="h-6 text-xs"
                    >
                      {createNote.isPending && (
                        <Loader2 className="h-2.5 w-2.5 mr-1 animate-spin" />
                      )}
                      {t("intelligence.notes.save")}
                    </Button>
                  </div>
                </div>
              )}

              {notesLoading ? (
                <div className="space-y-1.5">
                  <Skeleton className="h-12 w-full rounded-control" />
                  <Skeleton className="h-12 w-full rounded-control" />
                </div>
              ) : notes.length === 0 && !isAddingNote ? (
                <div className="rounded-control border border-dashed border-border/80 p-3 text-center">
                  <p className="text-xs text-muted-foreground">{t("intelligence.notes.empty")}</p>
                  <Button
                    variant="link"
                    size="xs"
                    onClick={() => setIsAddingNote(true)}
                    className="text-xs mt-1 h-auto p-0"
                  >
                    {t("intelligence.notes.addLink")}
                  </Button>
                </div>
              ) : (
                notes.slice(0, 5).map((n) => (
                  <div
                    key={n.id}
                    className="group relative rounded-control border border-border/80 bg-card p-2.5 hover:border-amber-500/40 transition-colors duration-150"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed break-words flex-1 line-clamp-3">
                        {n.body}
                      </p>
                      <div className="flex items-center gap-1 shrink-0 ml-1">
                        <Button
                          size="xs"
                          variant="outline"
                          className="h-6 px-2 text-[10px] font-medium gap-1 rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 border-amber-500/30"
                          onClick={() => pickItem(n.body, "note")}
                          title={t("intelligence.pickTooltip")}
                        >
                          <ArrowDownToLine className="h-3 w-3" /> {t("intelligence.pick")}
                        </Button>
                        <Button
                          size="iconXS"
                          variant="ghost"
                          className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                          onClick={() => copyItem(n.body, n.id, "note")}
                          title={t("intelligence.notes.copyTooltip")}
                        >
                          {copiedId === n.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      {n.is_pinned && <Pin className="h-2.5 w-2.5 text-amber-500 fill-amber-500" />}
                      <span className="font-medium text-foreground/75 truncate">
                        {n.author?.display_name || t("intelligence.notes.teamMemberFallback")}
                      </span>
                      <span>·</span>
                      <span>{formatRelativeTime(n.created_at, locale)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Section>
        </div>
      </ScrollArea>

      {/* Task Creation Modal (Supports both CRM and Project task creation) */}
      {conversation && (
        <CreateTaskDialog
          open={createTaskOpen}
          onOpenChange={setCreateTaskOpen}
          conversation={conversation}
        />
      )}

      {/* Convert/Move CRM Task to Project Task Modal */}
      <ConvertTaskToProjectDialog
        open={!!taskToConvert}
        onOpenChange={(open) => !open && setTaskToConvert(null)}
        task={taskToConvert}
        conversation={conversation}
        workspaceId={workspace?.id}
      />
    </aside>
  );
}

function LoadingState() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-6 w-3/4" />
    </div>
  );
}

function InsightBody({ insight, stale }: { insight: ConversationInsight; stale: boolean }) {
  const { t, i18n } = useTranslation("inbox");
  const locale = i18n.language || "en";
  const pctFmt = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const modelName = insight.model?.split("/").pop();
  const sentimentValue = insight.sentiment ? t(SENTIMENT_KEYS[insight.sentiment]) : "—";
  const urgencyValue = insight.urgency ? t(URGENCY_KEYS[insight.urgency]) : "—";
  const priorityValue = insight.priority ? t(PRIORITY_KEYS[insight.priority]) : "—";

  return (
    <>
      {stale && (
        <div className="rounded-control bg-warning/10 border border-warning/30 px-3 py-2 text-xs text-warning-foreground flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5" />
          {t("intelligence.staleNotice")}
        </div>
      )}

      {insight.isSpam && (
        <div className="rounded-control bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs flex items-center gap-2">
          <Ban className="h-3.5 w-3.5 text-destructive" />
          <span className="font-medium">{t("intelligence.spamFlagged")}</span>
          {typeof insight.spamScore === "number" && (
            <span className="text-muted-foreground ml-auto">
              {pctFmt.format(insight.spamScore)}
            </span>
          )}
        </div>
      )}

      {/* Summary */}
      <Section title={t("intelligence.sections.summary")}>
        <p className="text-base leading-relaxed break-words">{insight.summary}</p>
        {insight.analyzedAt && (
          <p className="text-xs text-muted-foreground mt-2">
            {modelName
              ? t("intelligence.analyzedMetaWithModel", {
                  time: formatRelativeTime(insight.analyzedAt, locale),
                  messages: t("intelligence.messagesCount", { count: insight.messagesAnalyzed }),
                  model: modelName,
                })
              : t("intelligence.analyzedMeta", {
                  time: formatRelativeTime(insight.analyzedAt, locale),
                  messages: t("intelligence.messagesCount", { count: insight.messagesAnalyzed }),
                })}
          </p>
        )}
      </Section>

      {/* Key points */}
      {insight.keyPoints.length > 0 && (
        <Section title={t("intelligence.sections.keyPoints")}>
          <ul className="space-y-1.5">
            {insight.keyPoints.map((kp, i) => (
              <li key={i} className="text-xs flex gap-2 min-w-0">
                <span className="text-primary shrink-0">•</span>
                <span className="break-words min-w-0">{kp}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Signals grid */}
      <Section title={t("intelligence.sections.signals")}>
        <div className="grid grid-cols-2 gap-2">
          <SignalTile
            icon={<SentimentIcon s={insight.sentiment} />}
            label={t("intelligence.signals.sentiment")}
            value={sentimentValue}
            tint={sentimentTint(insight.sentiment)}
          />
          <SignalTile
            icon={<Flame className="h-3.5 w-3.5" />}
            label={t("intelligence.signals.urgency")}
            value={urgencyValue}
            tint={urgencyTint(insight.urgency)}
          />
          <SignalTile
            icon={<Zap className="h-3.5 w-3.5" />}
            label={t("intelligence.signals.priority")}
            value={priorityValue}
            tint={priorityTint(insight.priority)}
          />
          <SignalTile
            icon={<Target className="h-3.5 w-3.5" />}
            label={t("intelligence.signals.intent")}
            value={insight.intent ?? "—"}
          />
          <SignalTile
            icon={<Heart className="h-3.5 w-3.5" />}
            label={t("intelligence.signals.emotion")}
            value={insight.emotion ?? "—"}
          />
          <SignalTile
            icon={<Sparkles className="h-3.5 w-3.5" />}
            label={t("intelligence.signals.category")}
            value={insight.category ?? "—"}
          />
        </div>
      </Section>

      {/* Scores */}
      {(typeof insight.satisfactionScore === "number" || typeof insight.riskScore === "number") && (
        <Section title={t("intelligence.sections.predictions")}>
          {typeof insight.satisfactionScore === "number" && (
            <ScoreRow
              label={t("intelligence.predictions.satisfaction")}
              value={insight.satisfactionScore}
              accent="success"
              hint={insight.satisfactionPrediction ?? undefined}
            />
          )}
          {typeof insight.riskScore === "number" && (
            <ScoreRow
              label={t("intelligence.predictions.risk")}
              value={insight.riskScore}
              accent="destructive"
              hint={insight.riskReasons.length > 0 ? insight.riskReasons.join(" · ") : undefined}
            />
          )}
        </Section>
      )}

      {/* Risk reasons */}
      {insight.riskReasons.length > 0 && (
        <Section
          title={t("intelligence.sections.riskFactors")}
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
        >
          <div className="flex flex-wrap gap-1">
            {insight.riskReasons.map((r, i) => (
              <Badge key={i} variant="outline" className="text-xs font-normal">
                {r}
              </Badge>
            ))}
          </div>
        </Section>
      )}

      {/* Topics */}
      {insight.topics.length > 0 && (
        <Section title={t("intelligence.sections.topics")}>
          <div className="flex flex-wrap gap-1">
            {insight.topics.map((topic) => (
              <Badge key={topic} variant="secondary" className="text-xs">
                {topic}
              </Badge>
            ))}
          </div>
        </Section>
      )}

      {insight.language && (
        <div className="text-xs text-muted-foreground pt-2">
          <Trans
            t={t}
            i18nKey="intelligence.detectedLanguage"
            values={{ language: insight.language }}
            components={{ value: <span className="font-medium" /> }}
          />
        </div>
      )}
    </>
  );
}

function Section({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-xs font-semibold text-foreground mb-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {icon}
          {title}
        </div>
        {action}
      </div>
      {children}
      <Separator className="mt-4" />
    </div>
  );
}

function SignalTile({
  icon,
  label,
  value,
  tint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tint?: string;
}) {
  return (
    <div className={cn("rounded-control border border-border p-2 space-y-0.5", tint)}>
      <div className="text-xs text-muted-foreground flex items-center gap-1">
        {icon}
        {label}
      </div>
      <div className="text-xs font-medium capitalize truncate">{value}</div>
    </div>
  );
}

function ScoreRow({
  label,
  value,
  accent,
  hint,
}: {
  label: string;
  value: number;
  accent: "success" | "destructive";
  hint?: string;
}) {
  const { i18n } = useTranslation("inbox");
  const pct = Math.round(value * 100);
  const formattedPct = new Intl.NumberFormat(i18n.language || "en", {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value);
  return (
    <div className="space-y-1 mb-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-base font-semibold">{formattedPct}</span>
      </div>
      <Progress
        value={pct}
        className={cn("h-1.5", accent === "destructive" && "[&>div]:bg-destructive")}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SentimentIcon({ s }: { s: ConversationInsight["sentiment"] }) {
  if (s === "positive") return <Smile className="h-3.5 w-3.5" />;
  if (s === "negative") return <Frown className="h-3.5 w-3.5" />;
  return <Meh className="h-3.5 w-3.5" />;
}

function sentimentTint(s: ConversationInsight["sentiment"]) {
  if (s === "positive") return "bg-success/5 border-success/30";
  if (s === "negative") return "bg-destructive/5 border-destructive/30";
  if (s === "mixed") return "bg-warning/5 border-warning/30";
  return "";
}
function urgencyTint(u: ConversationInsight["urgency"]) {
  if (u === "critical") return "bg-destructive/5 border-destructive/30";
  if (u === "high") return "bg-warning/5 border-warning/30";
  return "";
}
function priorityTint(p: ConversationInsight["priority"]) {
  if (p === "urgent") return "bg-destructive/5 border-destructive/30";
  if (p === "high") return "bg-warning/5 border-warning/30";
  return "";
}

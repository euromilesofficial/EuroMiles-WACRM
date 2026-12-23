import { CheckCheck, Loader2, Plus, Sparkles, StickyNote, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useApplyConversationActionSuggestion,
  useDismissConversationActionSuggestion,
  usePendingActionSuggestions,
} from "@/hooks/use-ai-conversation-actions";
import { cn } from "@/lib/utils";

type Props = {
  conversation: { id: string; metadata?: unknown };
  variant: "banner" | "panel";
};

/**
 * Displays pending AI-detected task/note suggestions for 1-click approval or
 * dismissal. Renders nothing when no suggestions are queued.
 */
export function AiActionSuggestionsBar({ conversation, variant }: Props) {
  const { t } = useTranslation("inbox");
  const suggestions = usePendingActionSuggestions(conversation);
  const apply = useApplyConversationActionSuggestion(conversation.id);
  const dismiss = useDismissConversationActionSuggestion(conversation.id);

  if (suggestions.length === 0) return null;
  const busy = apply.isPending || dismiss.isPending;

  if (variant === "panel") {
    return (
      <div className="rounded-control border border-violet-500/25 bg-violet-500/[0.04] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-violet-500" />
            <span>{t("aiActions.title")}</span>
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
              {suggestions.length}
            </Badge>
          </div>
          {suggestions.length > 1 && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={busy}
                onClick={() => apply.mutate({ all: true })}
                className="h-6 px-2 text-[10px] rounded-full"
              >
                <CheckCheck className="h-3 w-3 mr-1" />
                {t("aiActions.addAll")}
              </Button>
              <Button
                type="button"
                size="iconXS"
                variant="ghost"
                disabled={busy}
                onClick={() => dismiss.mutate({ all: true })}
                title={t("aiActions.dismissAll")}
                aria-label={t("aiActions.dismissAll")}
                className="h-6 w-6 rounded-full text-muted-foreground"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          {suggestions.map((s) => (
            <div
              key={s.id}
              className="rounded-control border border-border/80 bg-card p-2 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    {s.kind === "task" ? (
                      <Badge
                        variant="outline"
                        className="h-4 px-1.5 text-[9px] border-primary/30 text-primary"
                      >
                        {t("aiActions.taskBadge")}
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="h-4 px-1.5 text-[9px] border-amber-500/30 text-amber-600 dark:text-amber-400"
                      >
                        {t("aiActions.noteBadge")}
                      </Badge>
                    )}
                    {s.kind === "task" && s.due_date && (
                      <span className="text-[10px] text-muted-foreground">
                        {t("aiActions.due", { date: s.due_date })}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-foreground break-words leading-snug">
                    {s.kind === "task" ? s.title : s.body}
                  </p>
                  {s.kind === "task" && s.description && (
                    <p className="text-[11px] text-muted-foreground break-words line-clamp-2">
                      {s.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={busy}
                    onClick={() => apply.mutate({ suggestionId: s.id })}
                    className="h-6 px-2 text-[10px] rounded-full border-primary/30 text-primary hover:bg-primary/10"
                  >
                    {apply.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3 mr-0.5" />
                    )}
                    {t("aiActions.add")}
                  </Button>
                  <Button
                    type="button"
                    size="iconXS"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => dismiss.mutate({ suggestionId: s.id })}
                    title={t("aiActions.dismiss")}
                    aria-label={t("aiActions.dismiss")}
                    className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-border bg-muted/30 px-3 py-2 flex flex-wrap items-center gap-1.5">
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground mr-1">
        <Sparkles className="h-3.5 w-3.5 text-violet-500 shrink-0" />
        <span>{t("aiActions.title")}</span>
      </div>

      {suggestions.map((s) => (
        <div
          key={s.id}
          className={cn(
            "inline-flex items-center gap-1.5 max-w-full rounded-full border bg-card pl-2.5 pr-1 py-0.5 text-xs",
            s.kind === "task" ? "border-primary/25" : "border-amber-500/25",
          )}
        >
          {s.kind === "task" ? (
            <Sparkles className="h-3 w-3 text-violet-500 shrink-0" aria-hidden="true" />
          ) : (
            <StickyNote className="h-3 w-3 text-amber-500 shrink-0" aria-hidden="true" />
          )}
          <span className="font-semibold uppercase text-[11px] text-muted-foreground shrink-0">
            {s.kind === "task" ? t("aiActions.taskBadge") : t("aiActions.noteBadge")}
          </span>
          <span className="truncate max-w-[220px] sm:max-w-[280px] text-foreground">
            {s.kind === "task" ? s.title : s.body}
          </span>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={busy}
            onClick={() => apply.mutate({ suggestionId: s.id })}
            className="h-5 px-2 rounded-full text-[11px] font-medium text-primary hover:bg-primary/10"
          >
            <Plus className="h-3 w-3 mr-0.5" />
            {t("aiActions.add")}
          </Button>
          <button
            type="button"
            disabled={busy}
            onClick={() => dismiss.mutate({ suggestionId: s.id })}
            title={t("aiActions.dismiss")}
            aria-label={t("aiActions.dismiss")}
            className="h-5 w-5 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}

      {suggestions.length > 1 && (
        <div className="flex items-center gap-1 ml-auto">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={busy}
            onClick={() => apply.mutate({ all: true })}
            className="h-6 px-2.5 text-[11px] rounded-full"
          >
            <CheckCheck className="h-3 w-3 mr-1" />
            {t("aiActions.addAll")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={busy}
            onClick={() => dismiss.mutate({ all: true })}
            className="h-6 px-2 text-[11px] rounded-full text-muted-foreground"
          >
            {t("aiActions.dismissAll")}
          </Button>
        </div>
      )}
    </div>
  );
}

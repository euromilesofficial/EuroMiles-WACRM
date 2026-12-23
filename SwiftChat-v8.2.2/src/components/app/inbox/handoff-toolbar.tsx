/**
 * Compact handoff control for the conversation header.
 * One chip shows the current owner (AI / Queued / Human); its menu holds
 * Take Over, Resume AI and Transfer so the header stays uncluttered.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Bot,
  Hand,
  ArrowRightLeft,
  Loader2,
  PlayCircle,
  Users,
  ChevronDown,
  UserPlus,
  CheckCircle2,
  Clock,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HandoffDialog } from "./handoff-dialog";
import { useTakeOver, useResumeAi } from "@/hooks/use-handoff";
import { cn } from "@/lib/utils";

type HandoffState = "ai" | "human" | "queued";

type Props = {
  conversationId: string;
  handoffState: HandoffState;
  aiEnabled: boolean;
  className?: string;
  onAssign?: () => void;
  onResolve?: () => void;
  isResolved?: boolean;
};

const STATE_META = {
  ai: {
    labelKey: "handoff.toolbar.states.ai",
    hintKey: "handoff.toolbar.hints.ai",
    Icon: Bot,
  },
  queued: {
    labelKey: "handoff.toolbar.states.queued",
    hintKey: "handoff.toolbar.hints.queued",
    Icon: Users,
  },
  human: {
    labelKey: "handoff.toolbar.states.human",
    hintKey: "handoff.toolbar.hints.human",
    Icon: Hand,
  },
} as const satisfies Record<HandoffState, { labelKey: string; hintKey: string; Icon: typeof Bot }>;

export function HandoffToolbar({
  conversationId,
  handoffState,
  aiEnabled,
  className,
  onAssign,
  onResolve,
  isResolved,
}: Props) {
  const { t } = useTranslation("inbox");
  const [dialogOpen, setDialogOpen] = useState(false);
  const takeOver = useTakeOver(conversationId);
  const resume = useResumeAi(conversationId);
  const { labelKey, hintKey, Icon } = STATE_META[handoffState];
  const busy = takeOver.isPending || resume.isPending;

  return (
    <div className={cn("flex items-center", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="hdr-ghost-trigger control-focus flex h-9 items-center gap-1.5 px-3 text-xs"
            aria-label={t("handoff.toolbar.optionsAriaLabel")}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Icon className="h-3.5 w-3.5" />
            )}
            {t(labelKey)}
            <ChevronDown className="select-chevron h-3 w-3 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <div className="px-2 py-1.5 text-xs text-muted-foreground">
            {t(hintKey)}
          </div>
          <DropdownMenuSeparator />
          {handoffState !== "human" && (
            <DropdownMenuItem onClick={() => takeOver.mutate()} disabled={takeOver.isPending}>
              <Hand className="h-4 w-4 mr-2" /> {t("handoff.toolbar.takeOver")}
            </DropdownMenuItem>
          )}
          {handoffState === "human" && aiEnabled && (
            <DropdownMenuItem onClick={() => resume.mutate(undefined)} disabled={resume.isPending}>
              <PlayCircle className="h-4 w-4 mr-2" /> {t("handoff.toolbar.resumeAi")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDialogOpen(true)}>
            <ArrowRightLeft className="h-4 w-4 mr-2" /> {t("handoff.toolbar.transfer")}
          </DropdownMenuItem>
          {onAssign && (
            <DropdownMenuItem onClick={onAssign}>
              <UserPlus className="h-4 w-4 mr-2" /> {t("handoff.toolbar.assign")}
            </DropdownMenuItem>
          )}
          {onResolve && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onResolve}>
                {isResolved ? (
                  <Clock className="h-4 w-4 mr-2" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                )}
                {isResolved ? t("handoff.toolbar.reopen") : t("handoff.toolbar.resolve")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <HandoffDialog
        conversationId={conversationId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  GitBranch,
  Keyboard,
  MailOpen,
  MessageSquare,
  Pin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useMyProfile } from "@/hooks/use-profile";
import { useConversationCounts } from "@/hooks/use-conversations";
import type { InboxView } from "@/lib/inbox/inbox-views";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type InboxEmptyPaneProps = {
  inboxId?: string | null;
  onSelectView: (view: InboxView) => void;
  onOpenNextConversation: () => void;
  onSearchQuery: (query: string) => void;
  onToggleList?: () => void;
  listCollapsed?: boolean;
};

/**
 * Calm, interactive empty-state canvas shown on desktop when no conversation
 * is selected yet: personal greeting, 4 quick-triage workflow cards, a live
 * command / filter bar, and one-click shortcut chips.
 */
export function InboxEmptyPane({
  inboxId,
  onSelectView,
  onOpenNextConversation,
  onSearchQuery,
  onToggleList,
  listCollapsed = false,
}: InboxEmptyPaneProps) {
  const { t } = useTranslation(["inbox", "common"]);
  const { user } = useAuth();
  const { data: myProfile } = useMyProfile();
  const { data: counts } = useConversationCounts(inboxId);
  const [query, setQuery] = useState("");

  const rawName =
    myProfile?.display_name?.trim() ||
    myProfile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split("@")[0]?.trim() ||
    "";
  const firstName = rawName.split(/\s+/)[0] || "";
  const unreadCount = counts?.badges?.unread ?? counts?.unread ?? 0;
  const mineCount = counts?.badges?.mine ?? counts?.mine ?? 0;

  const submitSearchOrNext = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      onSearchQuery(trimmed);
    } else {
      onOpenNextConversation();
    }
  };

  const openShortcuts = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "?" }));

  const openAdvancedSearch = () =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));

  const workflowCards: Array<{
    view: InboxView;
    title: string;
    description: string;
    icon: typeof MailOpen;
    iconClass: string;
    badgeClass?: string;
    count?: number;
  }> = [
    {
      view: "unread",
      title: t("page.empty.workflowCards.unread.title"),
      description: t("page.empty.workflowCards.unread.description"),
      icon: MailOpen,
      iconClass: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      count: unreadCount,
    },
    {
      view: "mine",
      title: t("page.empty.workflowCards.mine.title"),
      description: t("page.empty.workflowCards.mine.description"),
      icon: UserCheck,
      iconClass: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
      badgeClass: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
      count: mineCount,
    },
    {
      view: "starred",
      title: t("page.empty.workflowCards.starred.title"),
      description: t("page.empty.workflowCards.starred.description"),
      icon: Star,
      iconClass: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    },
    {
      view: "queue",
      title: t("page.empty.workflowCards.queue.title"),
      description: t("page.empty.workflowCards.queue.description"),
      icon: GitBranch,
      iconClass: "bg-teal-500/12 text-teal-600 dark:text-teal-400",
    },
  ];

  const quickChips: Array<{
    key: string;
    label: string;
    icon: typeof MessageSquare;
    onClick: () => void;
  }> = [
    {
      key: "openLatest",
      label: t("page.empty.chips.openLatest"),
      icon: MessageSquare,
      onClick: onOpenNextConversation,
    },
    {
      key: "triageUnread",
      label: t("page.empty.chips.triageUnread"),
      icon: MailOpen,
      onClick: () => onSelectView("unread"),
    },
    {
      key: "reviewStarred",
      label: t("page.empty.chips.reviewStarred"),
      icon: Star,
      onClick: () => onSelectView("starred"),
    },
    {
      key: "viewShortcuts",
      label: t("page.empty.chips.viewShortcuts"),
      icon: Keyboard,
      onClick: openShortcuts,
    },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="@container relative flex flex-1 min-h-0 flex-col items-center justify-center overflow-y-auto bg-gradient-to-b from-muted/25 via-background to-background px-5 py-7 sm:px-8 sm:py-10 select-none">
        <div className="relative z-10 flex w-full max-w-[820px] flex-col items-center space-y-6 @[660px]:space-y-7">
          {/* Personalized Header */}
          <div className="w-full max-w-2xl space-y-2 text-center px-2">
            <h2 className="font-display text-2xl @[600px]:text-[28px] font-semibold tracking-tight leading-tight text-foreground">
              {firstName
                ? t("page.empty.greetingNamed", { name: firstName })
                : t("page.empty.greeting")}
            </h2>
            <p className="mx-auto max-w-xl text-xs @[600px]:text-[13.5px] leading-relaxed text-muted-foreground">
              {t("page.empty.subtitle")}
            </p>
          </div>

          {/* 4 Spacious Workflow Cards (2x2 on narrow/split panes, 4-across when pane >= 720px) */}
          <div className="grid w-full grid-cols-1 gap-3 @[400px]:grid-cols-2 @[720px]:grid-cols-4 @[720px]:gap-3.5">
            {workflowCards.map((card) => {
              const Icon = card.icon;
              const badgeCount = card.count ?? 0;
              return (
                <button
                  key={card.view}
                  type="button"
                  onClick={() => onSelectView(card.view)}
                  className="group flex min-h-[118px] cursor-pointer flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 text-left transition-[border-color,background-color,transform] duration-300 hover:-translate-y-0.25 hover:border-border hover:bg-muted/20 control-focus"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "grid h-8 w-8 shrink-0 place-items-center rounded-xl",
                        card.iconClass,
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    {badgeCount > 0 ? (
                      <span
                        className={cn(
                          "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                          card.badgeClass,
                        )}
                      >
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                    ) : (
                      <ArrowRight
                        className="h-3.5 w-3.5 -translate-x-1 text-muted-foreground/45 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-foreground/75 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                        aria-hidden
                      />
                    )}
                  </div>
                  <div className="mt-3.5 space-y-1">
                    <div className="text-[13.5px] font-semibold leading-snug text-foreground">
                      {card.title}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {card.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Command / Search Box + Suggestion Pills */}
          <div className="flex w-full max-w-[660px] flex-col items-center space-y-3.5 pt-1">
            <form
              onSubmit={submitSearchOrNext}
              className="w-full rounded-2xl border-2 border-border/85 bg-card px-4 py-3 transition-colors focus-within:border-primary"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("page.empty.commandBar.placeholder")}
                  aria-label={t("page.empty.commandBar.placeholder")}
                  className="h-9 min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/80 outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      onSearchQuery("");
                    }}
                    aria-label={t("list.clearSearch")}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground control-focus"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={openAdvancedSearch}
                        aria-label={t("list.options.advancedSearch")}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground control-focus"
                      >
                        <Search className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="text-xs">
                      {t("list.options.advancedSearch")}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => onSelectView("pinned")}
                        aria-label={t("listItem.pinned")}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground control-focus"
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="text-xs">{t("listItem.pinned")}</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          onSearchQuery("");
                          onSelectView("all");
                        }}
                        aria-label={t("list.empty.showAll")}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground control-focus"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="text-xs">{t("list.empty.showAll")}</TooltipContent>
                  </Tooltip>
                </div>

                <div className="flex items-center gap-1.5">
                  {onToggleList && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={onToggleList}
                          aria-label={
                            listCollapsed ? t("list.expandSidebar") : t("list.collapseSidebar")
                          }
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground control-focus"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="text-xs">
                        {listCollapsed ? t("list.expandSidebar") : t("list.collapseSidebar")}
                      </TooltipContent>
                    </Tooltip>
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={openShortcuts}
                        aria-label={t("page.empty.shortcuts.allShortcuts")}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground control-focus"
                      >
                        <Keyboard className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="text-xs">
                      {t("page.empty.shortcuts.allShortcuts")}
                    </TooltipContent>
                  </Tooltip>

                  <button
                    type="submit"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 control-focus"
                  >
                    {query.trim() ? (
                      <>
                        <Search className="h-3.5 w-3.5" aria-hidden />
                        <span>{t("common:actions.search")}</span>
                      </>
                    ) : (
                      <>
                        <span>{t("page.empty.commandBar.openNext")}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Quick-Action Suggestion Chips */}
            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              {quickChips.map((chip) => {
                const ChipIcon = chip.icon;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onClick}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border/75 bg-card/90 px-3 py-1.5 text-xs text-foreground/90 transition-colors hover:border-border hover:bg-muted/55 hover:text-foreground control-focus"
                  >
                    <ChipIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    <span>{chip.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

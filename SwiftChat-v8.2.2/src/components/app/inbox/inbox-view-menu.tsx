import { useTranslation } from "react-i18next";
import {
  AlertOctagon,
  Archive,
  AtSign,
  CheckCircle2,
  ChevronsUpDown,
  Clock,
  Inbox,
  Pin,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users2,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConversationCounts } from "@/hooks/use-conversations";
import { useHandoffQueue } from "@/hooks/use-handoff";
import type { InboxView } from "@/lib/inbox/inbox-views";
import { cn } from "@/lib/utils";

type ViewItemKey =
  | "viewMenu.items.all"
  | "viewMenu.items.unread"
  | "viewMenu.items.mine"
  | "viewMenu.items.unassigned"
  | "viewMenu.items.open"
  | "viewMenu.items.pending"
  | "viewMenu.items.resolved"
  | "viewMenu.items.queue"
  | "viewMenu.items.pinned"
  | "viewMenu.items.starred"
  | "viewMenu.items.favorites"
  | "viewMenu.items.archived"
  | "viewMenu.items.spam"
  | "viewMenu.items.trash";

type ViewGroupKey =
  | "viewMenu.groups.inbox"
  | "viewMenu.groups.status"
  | "viewMenu.groups.saved"
  | "viewMenu.groups.more";

type ViewItem = { id: InboxView; labelKey: ViewItemKey; icon: LucideIcon; countKey?: string };

const GROUPS: { titleKey: ViewGroupKey; items: ViewItem[] }[] = [
  {
    titleKey: "viewMenu.groups.inbox",
    items: [
      { id: "all", labelKey: "viewMenu.items.all", icon: Inbox, countKey: "all" },
      { id: "unread", labelKey: "viewMenu.items.unread", icon: AtSign, countKey: "unread" },
      { id: "mine", labelKey: "viewMenu.items.mine", icon: UserCheck, countKey: "mine" },
      {
        id: "unassigned",
        labelKey: "viewMenu.items.unassigned",
        icon: UserPlus,
        countKey: "unassigned",
      },
    ],
  },
  {
    titleKey: "viewMenu.groups.status",
    items: [
      { id: "open", labelKey: "viewMenu.items.open", icon: Clock, countKey: "open" },
      { id: "pending", labelKey: "viewMenu.items.pending", icon: Clock, countKey: "pending" },
      {
        id: "resolved",
        labelKey: "viewMenu.items.resolved",
        icon: CheckCircle2,
        countKey: "resolved",
      },
      { id: "queue", labelKey: "viewMenu.items.queue", icon: Users2, countKey: "queue" },
    ],
  },
  {
    titleKey: "viewMenu.groups.saved",
    items: [
      { id: "pinned", labelKey: "viewMenu.items.pinned", icon: Pin },
      { id: "starred", labelKey: "viewMenu.items.starred", icon: Star },
      { id: "favorites", labelKey: "viewMenu.items.favorites", icon: Star },
    ],
  },
  {
    titleKey: "viewMenu.groups.more",
    items: [
      { id: "archived", labelKey: "viewMenu.items.archived", icon: Archive, countKey: "archived" },
      { id: "spam", labelKey: "viewMenu.items.spam", icon: AlertOctagon },
      { id: "trash", labelKey: "viewMenu.items.trash", icon: Trash2 },
    ],
  },
];

const VIEW_ITEMS = GROUPS.flatMap((group) => group.items);

export function InboxViewMenu({
  view,
  onChange,
  inboxId,
  className,
}: {
  view: InboxView;
  onChange: (view: InboxView) => void;
  inboxId?: string | null;
  className?: string;
}) {
  const { t } = useTranslation("inbox");
  const { data: counts } = useConversationCounts(inboxId ?? undefined);
  const { data: queueItems } = useHandoffQueue("waiting");
  const countByView: Record<string, number> = {
    ...((counts?.badges as Record<string, number> | undefined) ?? {}),
    queue: queueItems?.length ?? 0,
  };
  const active = VIEW_ITEMS.find((item) => item.id === view) ?? VIEW_ITEMS[0];
  const ActiveIcon = active.icon;
  const activeLabel = t(active.labelKey);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "atlas-select-trigger control-focus flex h-14 w-full items-center justify-start gap-2.5 rounded-[12px] px-3 text-left max-sm:h-10 max-sm:gap-1.5 max-sm:px-2",
            className,
          )}
          aria-label={t("viewMenu.ariaLabel", { view: activeLabel })}
        >
          <ActiveIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {/* Secondary caption — dropped on phones so the trigger fits one line. */}
            <span className="block text-xs font-normal text-muted-foreground max-sm:hidden">
              {t("viewMenu.caption")}
            </span>
            <span className="block truncate text-base font-medium">{activeLabel}</span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="max-h-[min(70vh,34rem)] w-[--radix-dropdown-menu-trigger-width] min-w-64 max-w-[calc(100vw-1.5rem)]"
      >
        <DropdownMenuRadioGroup
          value={view}
          onValueChange={(value) => onChange(value as InboxView)}
        >
          {GROUPS.map((group, index) => (
            <div key={group.titleKey}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel className="text-muted-foreground">
                {t(group.titleKey)}
              </DropdownMenuLabel>
              {group.items.map((item) => {
                const Icon = item.icon;
                const count = item.countKey ? countByView[item.countKey] : undefined;
                return (
                  <DropdownMenuRadioItem key={item.id} value={item.id} className="min-h-9 gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{t(item.labelKey)}</span>
                    {typeof count === "number" && count > 0 && (
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </DropdownMenuRadioItem>
                );
              })}
            </div>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import {
  LayoutGrid,
  FileText,
  Zap,
  BarChart3,
  Users,
  Building2,
  ChevronDown,
  Smile,
  Check,
  Settings2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/satisfaction")({
  head: () => ({
    meta: [
      { title: "Satisfaction" },
      {
        name: "description",
        content:
          "CSAT, NPS, CES, feedback forms, agent & department ratings — with survey automation and analytics.",
      },
    ],
  }),
  component: SatisfactionLayout,
});

type NavLeaf = {
  to: string;
  label: string;
  icon: LucideIcon;
  description?: string;
  exact?: boolean;
};
type NavGroup = { key: string; label: string; icon: LucideIcon; items: NavLeaf[] };

const GROUPS: NavGroup[] = [
  {
    key: "surveys",
    label: "Surveys",
    icon: LayoutGrid,
    items: [
      {
        to: "/satisfaction",
        label: "Surveys",
        icon: LayoutGrid,
        description: "Active surveys & responses",
        exact: true,
      },
      {
        to: "/satisfaction/templates",
        label: "Templates",
        icon: FileText,
        description: "Start from a preset",
      },
      {
        to: "/satisfaction/automations",
        label: "Automations",
        icon: Zap,
        description: "Trigger & schedule surveys",
      },
    ],
  },
  {
    key: "analytics",
    label: "Analytics",
    icon: BarChart3,
    items: [
      {
        to: "/satisfaction/analytics",
        label: "Analytics",
        icon: BarChart3,
        description: "Volume, trends & insights",
      },
      {
        to: "/satisfaction/agents",
        label: "Agent Ratings",
        icon: Users,
        description: "Agent leaderboard & CSAT",
      },
      {
        to: "/satisfaction/departments",
        label: "Department Ratings",
        icon: Building2,
        description: "Department performance",
      },
    ],
  },
];

function SatisfactionLayout() {
  const { t } = useTranslation("helpdesk");
  const loc = useLocation();
  const isActive = (n: NavLeaf) =>
    n.exact ? loc.pathname === n.to : loc.pathname.startsWith(n.to);
  const activeLeaf = GROUPS.flatMap((g) => g.items).find(isActive);

  return (
    <>
      <AppTopbar
        title={t("satisfactionLayout.satisfaction")}
        subtitle={t("satisfactionLayout.csatNpsCesReviewsAutomation")}
      />
      <div className="border-b bg-background sticky top-[var(--topbar-height,var(--header-height))] z-10">
        <nav
          className="max-w-7xl w-full mx-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 sm:px-6 sm:flex sm:flex-wrap"
          aria-label={t("satisfactionLayout.satisfaction")}
        >
          <div className="atlas-track flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 sm:overflow-visible">
            {GROUPS.map((group) => {
              const groupActive = group.items.some(isActive);
              const GroupIcon = group.icon;
              return (
                <DropdownMenu key={group.key}>
                  <DropdownMenuTrigger
                    className={cn(
                      "control-focus flex shrink-0 items-center gap-2 rounded-full px-2.5 sm:px-3.5 py-1.5 text-base whitespace-nowrap outline-none transition-colors",
                      groupActive
                        ? "bg-white dark:bg-[#242428] text-foreground font-semibold shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                      "data-[state=open]:bg-white/70 dark:data-[state=open]:bg-[var(--bg-row-hover)] data-[state=open]:text-foreground",
                    )}
                    aria-label={group.label}
                  >
                    <GroupIcon className={cn("h-4 w-4 shrink-0", groupActive && "text-primary")} />
                    <span className="hidden sm:inline">{group.label}</span>
                    {groupActive && (
                      <span className="hidden sm:inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/15 px-1 text-xs font-semibold text-primary">
                        •
                      </span>
                    )}
                    <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                  </DropdownMenuTrigger>

                  <DropdownMenuContent
                    align="start"
                    sideOffset={4}
                    className="w-[min(16rem,calc(100vw-1.5rem))]"
                  >
                    <DropdownMenuLabel className="text-muted-foreground font-normal">
                      {group.label}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {group.items.map((leaf) => {
                      const Icon = leaf.icon;
                      const active = isActive(leaf);
                      return (
                        <DropdownMenuItem key={leaf.to} asChild>
                          <Link
                            to={leaf.to}
                            className={cn(
                              "relative flex items-start gap-2.5 cursor-pointer px-2 transition-colors",
                              active ? "bg-primary/10 text-primary" : "hover:bg-muted",
                            )}
                            aria-current={active ? "page" : undefined}
                          >
                            <Icon
                              className={cn("h-4 w-4 mt-0.5 shrink-0", active && "text-primary")}
                            />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span
                                className={cn(
                                  "text-base font-medium truncate",
                                  active && "font-semibold",
                                )}
                              >
                                {leaf.label}
                              </span>
                              {leaf.description && (
                                <span
                                  className={cn(
                                    "text-xs truncate",
                                    active ? "text-primary/80" : "text-muted-foreground",
                                  )}
                                >
                                  {leaf.description}
                                </span>
                              )}
                            </span>
                            {active && <Check className="h-4 w-4 shrink-0 text-primary mt-0.5" />}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2 py-2 sm:ml-auto sm:pl-3">
            {activeLeaf && (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Settings2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">Current:</span>
                <span className="font-medium text-foreground truncate max-w-[10rem]">
                  {activeLeaf.label}
                </span>
              </span>
            )}
          </div>
        </nav>
      </div>
      <div className="max-w-7xl mx-auto p-6 w-full">
        <Outlet />
      </div>
      <Smile className="hidden" />
    </>
  );
}

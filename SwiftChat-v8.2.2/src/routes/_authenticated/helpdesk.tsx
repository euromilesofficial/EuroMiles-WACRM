import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import {
  LifeBuoy,
  ListTree,
  Zap,
  Timer,
  BarChart3,
  Star,
  Tags,
  Users,
  ShieldCheck,
  ChevronDown,
  Inbox,
  SlidersHorizontal,
  Check,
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

export const Route = createFileRoute("/_authenticated/helpdesk")({
  head: () => ({
    meta: [
      { title: "Helpdesk" },
      {
        name: "description",
        content:
          "Enterprise ticketing, SLA management, escalations and CSAT — fully integrated with Omnichannel Inbox, CRM and AI.",
      },
    ],
  }),
  component: HelpdeskLayout,
});

/** DOM id of the right-hand toolbar slot in the tab row. */
const HELPDESK_TOOLBAR_SLOT = "helpdesk-toolbar-slot";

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
    key: "tickets",
    label: "Tickets",
    icon: Inbox,
    items: [
      {
        to: "/helpdesk",
        label: "Queue",
        icon: LifeBuoy,
        description: "Live ticket queue",
        exact: true,
      },
      {
        to: "/helpdesk/manage",
        label: "Manage",
        icon: ListTree,
        description: "Bulk actions & triage",
      },
      {
        to: "/helpdesk/organization",
        label: "Organization",
        icon: Users,
        description: "Teams, groups & assignees",
      },
    ],
  },
  {
    key: "sla",
    label: "SLA & Automation",
    icon: SlidersHorizontal,
    items: [
      {
        to: "/helpdesk/sla",
        label: "SLA Monitor",
        icon: Timer,
        description: "Real-time SLA health",
      },
      {
        to: "/helpdesk/sla-management",
        label: "SLA Setup",
        icon: Timer,
        description: "Policies & escalations",
      },
      { to: "/helpdesk/macros", label: "Macros", icon: Zap, description: "One-click responses" },
      {
        to: "/helpdesk/categories",
        label: "Categories",
        icon: Tags,
        description: "Taxonomy & routing",
      },
    ],
  },
  {
    key: "insights",
    label: "Insights",
    icon: BarChart3,
    items: [
      { to: "/helpdesk/csat", label: "CSAT", icon: Star, description: "Customer satisfaction" },
      {
        to: "/helpdesk/analytics",
        label: "Analytics",
        icon: BarChart3,
        description: "Volume, SLA, performance",
      },
      {
        to: "/helpdesk/readiness",
        label: "Readiness",
        icon: ShieldCheck,
        description: "Compliance & health",
      },
    ],
  },
];

function HelpdeskLayout() {
  const { t } = useTranslation("helpdesk");
  const loc = useLocation();
  const isActive = (n: NavLeaf) =>
    n.exact ? loc.pathname === n.to : loc.pathname.startsWith(n.to);

  return (
    <>
      <AppTopbar
        title={t("helpdeskLayout.helpdesk")}
        subtitle={t("helpdeskLayout.ticketsSlasEscalationsCustomerSatisf")}
      />
      <div className="border-b bg-background sticky top-[var(--topbar-height,var(--header-height))] z-10">
        <nav
          className="max-w-7xl w-full mx-auto flex flex-wrap items-center gap-x-3 px-3 py-2 sm:px-6"
          aria-label={t("helpdeskLayout.helpdesk")}
        >
          <div className="atlas-track flex min-w-0 max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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

          {/* Pages portal their search + filters here (see helpdesk.index.tsx) so
              tabs (left) and filters (right) share one row. */}
          <div
            id={HELPDESK_TOOLBAR_SLOT}
            className="flex w-full min-w-0 flex-wrap items-center gap-2 py-0.5 empty:hidden sm:w-auto sm:flex-1 sm:flex-nowrap sm:justify-end"
          />
        </nav>
      </div>
      <div className="p-6 max-w-7xl mx-auto w-full">
        <Outlet />
      </div>
    </>
  );
}

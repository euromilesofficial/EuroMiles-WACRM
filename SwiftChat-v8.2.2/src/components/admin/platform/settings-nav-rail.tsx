import * as React from "react";
import {
  BarChart3,
  Bell,
  Code2,
  CreditCard,
  FileText,
  Flag,
  Globe,
  HardDrive,
  KeyRound,
  Languages,
  Mail,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PlugZap,
  Receipt,
  Settings2,
  Shield,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useNavLabel } from "@/lib/i18n/nav-label";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type PlatformSettingTabItem = {
  id: string;
  label: string;
  icon: LucideIcon;
};

export type PlatformSettingGroup = {
  group: string;
  items: PlatformSettingTabItem[];
};

export const PLATFORM_SETTINGS_GROUPS: PlatformSettingGroup[] = [
  {
    group: "Core & Identity",
    items: [
      { id: "general", label: "General", icon: Settings2 },
      { id: "branding", label: "Branding", icon: Palette },
      { id: "localization", label: "Localization", icon: Languages },
      { id: "landing", label: "Landing Page", icon: Globe },
    ],
  },
  {
    group: "Messaging & Storage",
    items: [
      { id: "smtp", label: "SMTP Mailer", icon: Mail },
      { id: "email_templates", label: "Email Templates", icon: FileText },
      { id: "notifications", label: "Notifications", icon: Bell },
      { id: "storage", label: "Storage", icon: HardDrive },
    ],
  },
  {
    group: "Security & Access",
    items: [
      { id: "security", label: "Security", icon: Shield },
      { id: "authentication", label: "Authentication", icon: KeyRound },
      { id: "maintenance", label: "Maintenance", icon: Wrench },
    ],
  },
  {
    group: "Billing & Growth",
    items: [
      { id: "billing", label: "Billing", icon: Receipt },
      { id: "payments", label: "Payments", icon: CreditCard },
      { id: "analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    group: "Providers, AI & API",
    items: [
      { id: "whatsapp", label: "WhatsApp", icon: MessageSquare },
      { id: "ai", label: "AI Providers", icon: Sparkles },
      { id: "api", label: "Provider API & Gateway", icon: Code2 },
      { id: "integrations", label: "Integrations (OAuth)", icon: PlugZap },
      { id: "feature_flags", label: "Feature Toggles", icon: Flag },
    ],
  },
];

const SETTINGS_RAIL_COLLAPSED_KEY = "swiftchat:admin-settings-rail-collapsed";

function readInitialRailCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SETTINGS_RAIL_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function SettingsStickyRail({
  activeTab,
  onSelect,
}: {
  activeTab: string;
  onSelect: (tabId: string) => void;
}) {
  // Group/item labels stay English (stable ids); translate at render.
  const navLabel = useNavLabel();
  const { t } = useTranslation("admin");
  const [filter, setFilter] = React.useState("");
  const [collapsed, setCollapsed] = React.useState<boolean>(readInitialRailCollapsed);
  const q = filter.trim().toLowerCase();

  const toggleCollapsed = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SETTINGS_RAIL_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage write errors in restricted browsing contexts.
      }
      return next;
    });
  }, []);

  const visibleGroups = React.useMemo(() => {
    if (!q || collapsed) return PLATFORM_SETTINGS_GROUPS;
    return PLATFORM_SETTINGS_GROUPS.map((g) => ({
      ...g,
      items:
        g.group.toLowerCase().includes(q) || navLabel(g.group).toLowerCase().includes(q)
          ? g.items
          : g.items.filter(
              (it) =>
                it.label.toLowerCase().includes(q) ||
                navLabel(it.label).toLowerCase().includes(q) ||
                it.id.toLowerCase().includes(q),
            ),
    })).filter((g) => g.items.length > 0);
  }, [collapsed, q, navLabel]);

  return (
    <TooltipProvider delayDuration={200}>
      {/* Mobile / Tablet compact grouped selector */}
      <div className="lg:hidden">
        <Select value={activeTab} onValueChange={onSelect}>
          <SelectTrigger className="w-full" aria-label={t("settingsRail.chooseSection")}>
            <SelectValue placeholder={t("settingsRail.chooseSectionShort")} />
          </SelectTrigger>
          <SelectContent>
            {PLATFORM_SETTINGS_GROUPS.map((g) => (
              <SelectGroup key={g.group}>
                <SelectLabel count={g.items.length}>{navLabel(g.group)}</SelectLabel>
                {g.items.map((it) => (
                  <SelectItem key={it.id} value={it.id}>
                    {navLabel(it.label)}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Desktop Sticky Left Navigation Rail */}
      <aside
        aria-label={t("settingsRail.platformSettings")}
        data-collapsed={collapsed || undefined}
        className={cn(
          "hidden lg:flex lg:flex-col lg:sticky lg:top-6 lg:self-start lg:max-h-[calc(100dvh-116px)] transition-[width] duration-200 ease-out",
          collapsed ? "lg:w-[60px]" : "lg:w-[260px]",
        )}
      >
        <Card className="flex min-h-0 max-h-[inherit] flex-col overflow-hidden px-0 py-2.5">
          <div
            className={cn(
              "flex shrink-0 items-center",
              collapsed ? "mb-2 w-full justify-center px-2" : "mb-2 gap-1.5 px-2.5",
            )}
          >
            {!collapsed && (
              <SearchBox
                size="sm"
                value={filter}
                onValueChange={setFilter}
                placeholder={t("settingsRail.filterSettings")}
                aria-label={t("settingsRail.filterSections")}
                className="min-w-0 flex-1"
              />
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size={collapsed ? "iconSM" : "iconXS"}
                  onClick={toggleCollapsed}
                  aria-expanded={!collapsed}
                  aria-label={
                    collapsed ? t("settingsRail.expandMenu") : t("settingsRail.collapseMenu")
                  }
                  className={cn(
                    "shrink-0 text-muted-foreground hover:text-foreground",
                    collapsed && "h-9 w-9 rounded-lg",
                  )}
                >
                  {collapsed ? (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" aria-hidden />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {collapsed ? t("settingsRail.expandMenu") : t("settingsRail.collapseMenu")}
              </TooltipContent>
            </Tooltip>
          </div>

          <ScrollArea
            type="hover"
            className="flex-1 min-h-0 w-full"
            viewportClassName="max-h-[calc(100dvh-190px)] [&>div]:!block [&>div]:w-full"
            scrollBarClassName={collapsed ? "w-1.5 right-0 py-1" : "w-1.5 right-0.5 py-1"}
            scrollThumbClassName="bg-muted-foreground/25 hover:bg-muted-foreground/50 transition-colors"
          >
            <nav
              aria-label={t("settingsRail.sections")}
              className={cn(
                "w-full min-w-0",
                collapsed ? "flex flex-col items-center space-y-2 px-2" : "px-2.5 space-y-3",
              )}
            >
              {visibleGroups.length === 0 ? (
                <p className="px-2 py-4 text-xs text-muted-foreground text-center">
                  {t("settingsRail.noMatch")}
                </p>
              ) : (
                visibleGroups.map((group, idx) => (
                  <div
                    key={group.group}
                    className={cn(
                      collapsed && "flex w-full flex-col items-center",
                      idx > 0 && "pt-2 border-t border-[var(--hairline)]",
                    )}
                  >
                    {!collapsed && (
                      <div className="menu-group-label px-2.5 pt-0 pb-1 select-none">
                        {navLabel(group.group)}
                      </div>
                    )}
                    <div
                      className={cn("space-y-1", collapsed && "flex w-full flex-col items-center")}
                    >
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        const button = (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelect(item.id)}
                            aria-label={collapsed ? navLabel(item.label) : undefined}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "side-nav-btn flex cursor-pointer items-center",
                              collapsed
                                ? "!min-h-0 !p-0 h-9 w-9 shrink-0 justify-center rounded-lg"
                                : "min-h-9 w-full gap-2.5 px-3 py-1.5 text-left text-[13.5px]",
                              active && "active",
                            )}
                          >
                            <Icon
                              width={15}
                              height={15}
                              className={cn(
                                "size-[16px] shrink-0",
                                active ? "text-brand" : "text-muted-foreground",
                              )}
                              aria-hidden
                            />
                            {!collapsed && (
                              <span className="min-w-0 flex-1 truncate">
                                {navLabel(item.label)}
                              </span>
                            )}
                          </button>
                        );

                        if (!collapsed) return button;
                        return (
                          <Tooltip key={item.id}>
                            <TooltipTrigger asChild>{button}</TooltipTrigger>
                            <TooltipContent side="right">{navLabel(item.label)}</TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </nav>
          </ScrollArea>
        </Card>
      </aside>
    </TooltipProvider>
  );
}

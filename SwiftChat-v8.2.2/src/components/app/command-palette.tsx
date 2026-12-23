import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useLayout } from "@/shared/contexts/layout-context";
import { useTheme } from "@/shared/providers/theme-provider";
import { NAV_ITEMS, NAV_GROUPS, navKey } from "./nav-config";
import { useEffectiveFeatures } from "@/hooks/use-platform-runtime";
import { isRouteEnabled } from "@/lib/admin/platform-features";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import {
  LogOut,
  Moon,
  Sun,
  Monitor,
  PanelLeftClose,
  User,
  Building2,
  Target,
  DollarSign,
  CheckSquare,
  ArrowRight,
} from "lucide-react";
import { useCrmSearch, type SearchEntity } from "@/hooks/use-crm-search";
import { useTranslation } from "react-i18next";
import { useNavLabel } from "@/lib/i18n/nav-label";

const ENTITY_ORDER: SearchEntity[] = ["contact", "company", "lead", "deal", "task"];
const ENTITY_ICON: Record<SearchEntity, React.ComponentType<{ className?: string }>> = {
  contact: User,
  company: Building2,
  lead: Target,
  deal: DollarSign,
  task: CheckSquare,
};
const ENTITY_ROUTE: Record<SearchEntity, (id: string) => string> = {
  contact: (id) => `/contacts/${id}`,
  company: (id) => `/companies/${id}`,
  lead: (id) => `/leads/${id}`,
  deal: () => `/deals`,
  task: () => `/dashboard`,
};

export function CommandPalette() {
  const { t } = useTranslation(["shell", "common"]);
  const navLabel = useNavLabel();
  const { commandOpen, setCommandOpen, toggleSidebar } = useLayout();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { setTheme } = useTheme();
  const [q, setQ] = useState("");
  // Platform toggles plus plugin install gating for this workspace.
  const { features: effectiveFeatures } = useEffectiveFeatures();
  const { data: results, isFetching } = useCrmSearch(q);

  const entityLabel: Record<SearchEntity, string> = {
    contact: t("palette.entities.contact"),
    company: t("palette.entities.company"),
    lead: t("palette.entities.lead"),
    deal: t("palette.entities.deal"),
    task: t("palette.entities.task"),
  };

  function run(fn: () => void | Promise<void>) {
    setCommandOpen(false);
    setQ("");
    void fn();
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const hasHits =
    results && (Object.keys(results) as SearchEntity[]).some((e) => (results[e] ?? []).length > 0);

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
      <CommandInput placeholder={t("palette.placeholder")} value={q} onValueChange={setQ} />
      <CommandList className="max-h-[70vh]">
        <CommandEmpty>
          {q.length < 2
            ? t("palette.typeToSearch")
            : isFetching
              ? t("palette.searching")
              : t("common:status.noResults")}
        </CommandEmpty>

        {q.length >= 2 && hasHits && (
          <>
            {ENTITY_ORDER.map((e) => {
              const hits = results?.[e] ?? [];
              if (!hits.length) return null;
              const Icon = ENTITY_ICON[e];
              return (
                <CommandGroup key={e} heading={entityLabel[e]}>
                  {hits.map((h) => (
                    <CommandItem
                      key={`${e}:${h.id}`}
                      value={`${e} ${entityLabel[e]} ${h.title} ${h.subtitle ?? ""} ${h.extra ?? ""}`}
                      onSelect={() => run(() => navigate({ to: ENTITY_ROUTE[e](h.id) }))}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="truncate">{h.title}</div>
                        {(h.subtitle || h.extra) && (
                          <div className="truncate text-base text-muted-foreground">
                            {[h.subtitle, h.extra].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
            <CommandItem
              value={`__see-all ${q}`}
              onSelect={() => run(() => navigate({ to: "/search", search: { q } as never }))}
            >
              <ArrowRight className="h-4 w-4" /> {t("palette.seeAllResults", { query: q })}
            </CommandItem>
            <CommandSeparator />
          </>
        )}

        {NAV_GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((n) => n.group === group.id).filter((n) =>
            isRouteEnabled(effectiveFeatures, n.to),
          );
          if (!items.length) return null;
          const groupTitle = navLabel(group.label);
          return (
            <CommandGroup key={group.id} heading={groupTitle}>
              {items.map((item) => {
                const itemTitle = navLabel(item.label);
                return (
                  <CommandItem
                    key={navKey(item)}
                    value={`${groupTitle} ${itemTitle} ${group.label} ${item.label}`}
                    onSelect={() =>
                      item.external
                        ? run(() => {
                            window.open(item.to, "_blank", "noopener,noreferrer");
                          })
                        : run(() => navigate({ to: item.to }))
                    }
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{itemTitle}</span>
                    {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          );
        })}

        <CommandSeparator />

        <CommandGroup heading={t("palette.preferences")}>
          <CommandItem onSelect={() => run(() => toggleSidebar())}>
            <PanelLeftClose className="h-4 w-4" /> {t("palette.toggleSidebar")}
          </CommandItem>
          <CommandItem onSelect={() => run(() => setTheme("light"))}>
            <Sun className="h-4 w-4" /> {t("palette.lightTheme")}
          </CommandItem>
          <CommandItem onSelect={() => run(() => setTheme("dark"))}>
            <Moon className="h-4 w-4" /> {t("palette.darkTheme")}
          </CommandItem>
          <CommandItem onSelect={() => run(() => setTheme("system"))}>
            <Monitor className="h-4 w-4" /> {t("palette.systemTheme")}
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading={t("palette.account")}>
          <CommandItem onSelect={() => run(signOut)} className="text-destructive">
            <LogOut className="h-4 w-4" /> {t("palette.signOut")}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

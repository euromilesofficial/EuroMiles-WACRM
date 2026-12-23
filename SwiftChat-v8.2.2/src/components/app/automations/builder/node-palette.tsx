import * as React from "react";
import * as Icons from "lucide-react";
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  PanelLeftClose,
  Plus,
  Search,
  X,
} from "lucide-react";
import { NODE_REGISTRY, type NodeDefinition, type NodeKind } from "@/lib/workflows/node-registry";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import { nodeChannel } from "./node-channel";
import {
  PALETTE_DOMAINS,
  classifyNodeForPalette,
  getPaletteSubGroupMeta,
  groupNodesForPalette,
  type PaletteDomainMeta,
} from "./node-palette-groups";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

const KIND_COLORS: Record<string, string> = {
  trigger: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/12",
  action: "text-sky-600 dark:text-sky-400 bg-sky-500/12",
  logic: "text-amber-600 dark:text-amber-400 bg-amber-500/12",
  ai: "text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/12",
};

const KIND_DOT: Record<string, string> = {
  trigger: "bg-emerald-500",
  action: "bg-sky-500",
  logic: "bg-amber-500",
  ai: "bg-fuchsia-500",
};

const KIND_BADGE: Record<NodeKind, { cls: string; key: string }> = {
  trigger: {
    cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    key: "nodePalette.kindShort.trigger",
  },
  action: {
    cls: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    key: "nodePalette.kindShort.action",
  },
  logic: {
    cls: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
    key: "nodePalette.kindShort.logic",
  },
  ai: {
    cls: "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300",
    key: "nodePalette.kindShort.ai",
  },
};

type KindFilter = "all" | NodeKind;

function DomainBadgeIcon({ meta }: { meta: PaletteDomainMeta }) {
  if (meta.icon === "whatsapp") {
    return (
      <span className="w-7 h-7 rounded-[8px] bg-emerald-500/10 grid place-items-center shrink-0">
        <ChannelIcon channel="whatsapp" className="w-4 h-4 shrink-0" />
      </span>
    );
  }
  const Icon =
    (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[meta.icon] ||
    Icons.Box;
  return (
    <span className="w-7 h-7 rounded-[8px] bg-[var(--bg-layer-2)] grid place-items-center shrink-0">
      <Icon className={cn("w-3.5 h-3.5 shrink-0", meta.iconClass)} />
    </span>
  );
}

export const NodePalette = React.memo(function NodePalette({
  onAdd,
  onCollapse,
}: {
  onAdd: (def: NodeDefinition) => void;
  onCollapse?: () => void;
}) {
  const { t } = useTranslation("automations");
  const tx = React.useCallback((key: string) => (t as unknown as (k: string) => string)(key), [t]);
  const [q, setQ] = React.useState("");
  const [kindFilter, setKindFilter] = React.useState<KindFilter>("all");
  // Default to keeping only WhatsApp expanded so the full domain directory stays breathable and scannable.
  const [expandedDomains, setExpandedDomains] = React.useState<Record<string, boolean>>({
    whatsapp: true,
  });

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return NODE_REGISTRY.filter((n) => {
      if (kindFilter !== "all" && n.kind !== kindFilter) return false;
      if (!needle) return true;

      const { domain, subGroup } = classifyNodeForPalette(n);
      const domainMeta = PALETTE_DOMAINS[domain];
      const subMeta = getPaletteSubGroupMeta(subGroup);
      const domainLabel = tx(domainMeta.labelKey).toLowerCase();
      const subLabel = tx(subMeta.labelKey).toLowerCase();

      return (
        n.label.toLowerCase().includes(needle) ||
        n.description.toLowerCase().includes(needle) ||
        n.category.toLowerCase().includes(needle) ||
        n.type.toLowerCase().includes(needle) ||
        domainLabel.includes(needle) ||
        domainMeta.keywords.includes(needle) ||
        subLabel.includes(needle) ||
        subMeta.keywords.includes(needle)
      );
    });
  }, [q, kindFilter, tx]);

  const grouped = React.useMemo(() => groupNodesForPalette(filtered), [filtered]);

  const isSearching = q.trim().length > 0;
  const autoExpandAll =
    isSearching || kindFilter === "logic" || kindFilter === "ai" || grouped.length <= 2;

  const isDomainExpanded = (domainId: string) =>
    autoExpandAll ? true : Boolean(expandedDomains[domainId]);

  const anyExpanded = grouped.some((g) => isDomainExpanded(g.meta.id));

  const toggleDomain = (domainId: string) => {
    setExpandedDomains((prev) => ({ ...prev, [domainId]: !prev[domainId] }));
  };

  const toggleAllGroups = () => {
    if (anyExpanded) {
      setExpandedDomains({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of grouped) next[g.meta.id] = true;
      setExpandedDomains(next);
    }
  };

  const kindChips: Array<{ id: KindFilter; label: string }> = [
    { id: "all", label: t("nodePalette.kindAll") },
    { id: "trigger", label: t("nodePalette.kindTrigger") },
    { id: "action", label: t("nodePalette.kindAction") },
    { id: "logic", label: t("nodePalette.kindLogic") },
    { id: "ai", label: t("nodePalette.kindAi") },
  ];

  const renderNodeItem = (n: NodeDefinition, showKindTag: boolean) => {
    const Icon =
      (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[n.icon] ||
      Icons.Box;
    const badge = KIND_BADGE[n.kind];

    return (
      <div
        key={`${n.type}:${n.category}:${n.label}`}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("application/reactflow", n.type);
          e.dataTransfer.effectAllowed = "move";
        }}
        className={cn(
          "group w-full flex items-start gap-2 rounded-[10px] px-2.5 py-2 transition-colors duration-150",
          "hover:bg-[var(--bg-layer-2)]/85",
        )}
        title={t("nodePalette.dragToCanvasOrDouble")}
      >
        <button
          type="button"
          onDoubleClick={() => onAdd(n)}
          onClick={() => onAdd(n)}
          className="min-w-0 flex-1 flex items-start gap-2.5 text-left cursor-grab active:cursor-grabbing rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
        >
          {nodeChannel(n.type) ? (
            <ChannelIcon channel={nodeChannel(n.type)} boxed className="w-8 h-8 shrink-0 mt-0.5" />
          ) : (
            <div
              className={cn(
                "w-8 h-8 rounded-[9px] grid place-items-center shrink-0 mt-0.5",
                KIND_COLORS[n.kind] ?? KIND_COLORS.action,
              )}
            >
              <Icon className="w-3.5 h-3.5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[13px] font-medium leading-snug text-foreground truncate">
                {n.label}
              </span>
              {showKindTag && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-1.5 py-[1px] text-[10px] font-medium leading-tight",
                    badge.cls,
                  )}
                >
                  {tx(badge.key)}
                </span>
              )}
            </div>
            <div className="text-[11.5px] leading-[1.35] text-muted-foreground line-clamp-2 mt-0.5 break-words">
              {n.description}
            </div>
          </div>
        </button>
        <div className="shrink-0 flex items-center gap-0.5 mt-1">
          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/35 group-hover:text-muted-foreground/80 transition-colors" />
          <button
            type="button"
            onClick={() => onAdd(n)}
            aria-label={t("nodePalette.addNode", { label: n.label })}
            title={t("nodePalette.addNode", { label: n.label })}
            className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--brand-soft)] hover:text-brand transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside className="w-[316px] shrink-0 border-r border-[var(--hairline)] bg-background flex flex-col h-full min-h-0">
      <div className="px-3.5 pt-3 pb-3 border-b border-[var(--hairline)] space-y-2.5 shrink-0">
        <div className="h-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base font-semibold text-foreground">
              {t("nodePalette.nodes")}
            </span>
            <span className="inline-flex items-center justify-center rounded-full bg-[var(--bg-recessed)] bg-card border px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground tabular-nums">
              {filtered.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {grouped.length > 1 && !autoExpandAll && (
              <button
                type="button"
                onClick={toggleAllGroups}
                className="h-8 text-[11.5px] font-medium text-muted-foreground hover:text-foreground px-2.5 rounded-full hover:bg-[var(--bg-row-hover)] transition-colors"
              >
                {anyExpanded ? t("nodePalette.collapseAll") : t("nodePalette.expandAll")}
              </button>
            )}
            {onCollapse && (
              <Button
                type="button"
                size="iconSM"
                variant="ghost"
                onClick={onCollapse}
                aria-label={t("nodePalette.collapsePalette")}
                title={t("nodePalette.collapsePalette")}
              >
                <PanelLeftClose className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("nodePalette.searchNodes")}
            className="w-full pl-8 pr-8 h-8 text-[13px] rounded-full border-[var(--hairline)] bg-[var(--bg-layer-2)]/70 focus-visible:bg-background"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("nodePalette.clearSearch")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground hover:bg-[var(--bg-row-hover)] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {kindChips.map((chip) => (
            <FilterChip
              key={chip.id}
              active={kindFilter === chip.id}
              onClick={() => setKindFilter(chip.id)}
              className="h-7 px-2.5 text-[11.5px]"
            >
              {chip.label}
            </FilterChip>
          ))}
        </div>
      </div>

      <ScrollArea type="hover" className="flex-1 min-h-0" viewportClassName="[&>div]:!block">
        <div className="divide-y divide-[var(--hairline)]">
          {grouped.map((group) => {
            const { meta, items, subGroups } = group;
            const expanded = isDomainExpanded(meta.id);
            const hasSubGroups = subGroups.length > 1;

            return (
              <div key={meta.id} className="bg-background">
                <button
                  type="button"
                  onClick={() => toggleDomain(meta.id)}
                  aria-expanded={expanded}
                  className={cn(
                    "w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors",
                    expanded
                      ? "bg-[var(--bg-layer-2)]/55 text-foreground"
                      : "hover:bg-[var(--bg-layer-2)]/45",
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <DomainBadgeIcon meta={meta} />
                    <span className="text-md font-semibold text-foreground truncate">
                      {tx(meta.labelKey)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-muted-foreground/80 tabular-nums">
                      {items.length}
                    </span>
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground/70" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground/70" />
                    )}
                  </span>
                </button>

                {expanded && (
                  <div className="px-2 pt-1 pb-2.5 space-y-2 border-t border-[var(--hairline)] bg-background">
                    {hasSubGroups
                      ? subGroups.map((sub) => {
                          const distinctKinds = new Set(sub.items.map((x) => x.kind));
                          const showKindTag = kindFilter === "all" && distinctKinds.size > 1;
                          const dotClass =
                            (sub.meta.accentKind && KIND_DOT[sub.meta.accentKind]) ||
                            KIND_DOT[sub.items[0]?.kind ?? "action"];

                          return (
                            <div key={sub.meta.id} className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2 px-2.5 pt-2 pb-1">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClass)}
                                  />
                                  <span className="text-[11.5px] font-medium text-muted-foreground truncate">
                                    {tx(sub.meta.labelKey)}
                                  </span>
                                </span>
                                <span className="text-[11px] font-medium text-muted-foreground/70 tabular-nums shrink-0">
                                  {sub.items.length}
                                </span>
                              </div>
                              <div className="space-y-0.5">
                                {sub.items.map((n) => renderNodeItem(n, showKindTag))}
                              </div>
                            </div>
                          );
                        })
                      : (() => {
                          const distinctKinds = new Set(items.map((x) => x.kind));
                          const showKindTag = kindFilter === "all" && distinctKinds.size > 1;
                          return (
                            <div className="space-y-0.5 pt-1">
                              {items.map((n) => renderNodeItem(n, showKindTag))}
                            </div>
                          );
                        })()}
                  </div>
                )}
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="m-3 text-center text-xs text-muted-foreground py-12 px-4 rounded-[12px] border border-dashed border-[var(--hairline)]">
              {t("nodePalette.noNodesFound")}
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="px-3.5 py-2.5 border-t border-[var(--hairline)] text-[11.5px] text-muted-foreground shrink-0 bg-[var(--bg-layer-1)]/60">
        {t("nodePalette.hint")}
      </div>
    </aside>
  );
});

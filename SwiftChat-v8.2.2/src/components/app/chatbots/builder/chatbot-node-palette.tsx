import * as React from "react";
import { NODE_DEFS, type ChatbotNodeDef, type NodeKind } from "@/lib/chatbots/flow-types";
import { GripVertical, PanelLeftClose, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SearchBox } from "@/shared/components/search-box";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";

type GroupFilter = "all" | "message" | "input" | "logic" | "action";

const PALETTE_GROUPS: Array<{
  key: string;
  label: string;
  types: ChatbotNodeDef["type"][];
}> = [
  { key: "entry", label: "Entry & Exit", types: ["start", "end"] },
  { key: "messages", label: "Messages & Choices", types: ["message", "button", "quick_reply"] },
  { key: "inputs", label: "Collect Info", types: ["question", "form"] },
  { key: "ai_logic", label: "AI & Branching", types: ["ai", "condition"] },
  { key: "actions", label: "Actions & Handoff", types: ["webhook", "delay", "transfer"] },
];

function matchesFilter(kind: NodeKind, filter: GroupFilter): boolean {
  if (filter === "all") return true;
  if (filter === "message") return kind === "message";
  if (filter === "input") return kind === "input";
  if (filter === "logic") return kind === "logic" || kind === "ai";
  if (filter === "action") return kind === "action" || kind === "trigger" || kind === "terminal";
  return true;
}

export function ChatbotNodePalette({
  onAdd,
  onCollapse,
}: {
  onAdd: (def: ChatbotNodeDef) => void;
  onCollapse?: () => void;
}) {
  const { t } = useTranslation("chatbots");
  const [q, setQ] = React.useState("");
  const [filter, setFilter] = React.useState<GroupFilter>("all");

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return NODE_DEFS.filter((d) => {
      if (!matchesFilter(d.kind, filter)) return false;
      if (!needle) return true;
      return (
        d.label.toLowerCase().includes(needle) ||
        d.description.toLowerCase().includes(needle) ||
        d.type.toLowerCase().includes(needle)
      );
    });
  }, [q, filter]);

  const byType = React.useMemo(() => new Map(filtered.map((d) => [d.type, d])), [filtered]);

  return (
    <aside className="w-[264px] border-r border-[var(--hairline)] bg-background flex flex-col shrink-0 select-none">
      <div className="px-3.5 pt-3 pb-2.5 border-b border-[var(--hairline)] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase  text-muted-foreground">
              {t("chatbotNodePalette.nodes")}
            </span>
            <Badge variant="neutral" size="xs" className="tabular-nums">
              {filtered.length}
            </Badge>
          </div>
          {onCollapse && (
            <Button
              type="button"
              variant="ghost"
              size="iconXS"
              onClick={onCollapse}
              title="Hide nodes panel"
              aria-label="Hide nodes panel"
              className="text-muted-foreground hover:text-foreground"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        <SearchBox
          size="sm"
          value={q}
          onValueChange={setQ}
          placeholder={t("chatbotNodePalette.search")}
          className="w-full"
        />

        <div
          role="tablist"
          aria-label="Filter node categories"
          className="grid grid-cols-5 gap-0.5 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-0.5"
        >
          {(
            [
              ["all", "All"],
              ["message", "Reply"],
              ["input", "Input"],
              ["logic", "Logic"],
              ["action", "Action"],
            ] as const
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(key)}
                className={cn(
                  "h-6 rounded-[8px] text-[11px] font-medium transition-all cursor-pointer truncate px-1",
                  active
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <ScrollArea type="hover" className="flex-1 min-h-0" viewportClassName="[&>div]:!block">
        <div className="p-3 space-y-4">
          {filtered.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--hairline)] p-4 text-center text-xs text-muted-foreground">
              {t("chatbotNodePalette.noNodesMatch", { query: q })}
            </div>
          ) : (
            PALETTE_GROUPS.map((group) => {
              const items = group.types
                .map((type) => byType.get(type))
                .filter((d): d is ChatbotNodeDef => Boolean(d));
              if (items.length === 0) return null;
              return (
                <div key={group.key} className="space-y-1.5">
                  <div className="px-1 font-semibold uppercase text-[11px]  text-muted-foreground/85">
                    {group.label}
                  </div>
                  <div className="space-y-1.5">
                    {items.map((d) => {
                      const Icon = d.icon;
                      return (
                        <button
                          key={d.type}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("application/reactflow", d.type);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onClick={() => onAdd(d)}
                          className={cn(
                            "group w-full text-left cursor-grab active:cursor-grabbing rounded-[12px]",
                            "border border-[var(--hairline)] bg-[var(--bg-layer-1)]/60",
                            "hover:bg-background hover:border-[var(--control-border-hover)] hover:shadow-xs",
                            "px-2.5 py-2 flex items-center gap-2.5 transition-all",
                          )}
                        >
                          <div
                            className={cn(
                              "w-8 h-8 rounded-[10px] border grid place-items-center shrink-0",
                              d.color,
                            )}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-foreground truncate">
                              {d.label}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {d.description}
                            </div>
                          </div>
                          <span className="opacity-0 group-hover:opacity-100 text-muted-foreground flex items-center gap-0.5 shrink-0 transition-opacity">
                            <Plus className="w-3 h-3" />
                            <GripVertical className="w-3 h-3 opacity-60" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      <div className="px-3.5 py-2 border-t border-[var(--hairline)] text-[11px] text-muted-foreground shrink-0 bg-[var(--bg-layer-1)]/40">
        {t("chatbotNodePalette.dragOntoTheCanvasOr")}
      </div>
    </aside>
  );
}

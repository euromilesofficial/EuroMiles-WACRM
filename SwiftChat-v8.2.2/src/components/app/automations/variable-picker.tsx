import * as React from "react";
import { Check, Copy, Braces, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchBox } from "@/shared/components/search-box";
import { cn } from "@/lib/utils";
import {
  FUNCTION_SUGGESTIONS,
  MERGE_FIELD_SUGGESTIONS,
  type FunctionSuggestion,
} from "@/lib/workflows/variables";

export type UpstreamVariableGroup = {
  nodeId: string;
  label: string;
  kind?: string;
  fields: string[];
};

export interface VariableCatalogTabsProps {
  mode?: "insert" | "copy";
  onSelect?: (token: string) => void;
  upstreamNodes?: UpstreamVariableGroup[];
  extraFields?: Array<{ group: string; path: string; description: string }>;
  maxHeightClassName?: string;
}

function groupBy<T>(items: T[], getKey: (item: T) => string): Array<[string, T[]]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = getKey(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return Array.from(map.entries());
}

const VARIABLE_PICKER_DEFAULTS: Record<string, string> = {
  "variablePicker.mergeFields": "Merge fields",
  "variablePicker.functions": "Functions",
  "variablePicker.openSearch": "Search variables and functions",
  "variablePicker.closeSearch": "Close search",
  "variablePicker.searchFieldsPlaceholder": "Search fields (e.g. contact, deal, post)...",
  "variablePicker.searchFunctionsPlaceholder": "Search functions (e.g. date, math, str)...",
  "variablePicker.noMatchingFields": "No matching fields found.",
  "variablePicker.noMatchingFunctions": "No matching functions found.",
  "variablePicker.copied": "Copied {{token}}",
  "variablePicker.insertVariable": "Insert variable or function",
};

/**
 * Shared filterable catalog of CRM/Workflow/Bot merge fields & built-in functions.
 * Used by VariableManager reference panel, ExpressionBuilder, NodeInspector, and Chatbots.
 */
export function VariableCatalogTabs({
  mode = "insert",
  onSelect,
  upstreamNodes = [],
  extraFields = [],
  maxHeightClassName = "max-h-72",
}: VariableCatalogTabsProps) {
  const { t } = useTranslation("automations");
  const tx = React.useCallback(
    (key: string, opts?: Record<string, unknown>) =>
      (t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, {
        defaultValue: VARIABLE_PICKER_DEFAULTS[key] ?? key,
        ...opts,
      }),
    [t],
  );
  const [tab, setTab] = React.useState<"fields" | "functions">("fields");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!searchOpen) return;
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [searchOpen]);

  const needle = query.trim().toLowerCase();

  const handlePick = (token: string) => {
    if (mode === "copy") {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(token);
      }
      setCopiedToken(token);
      toast.success(tx("variablePicker.copied", { token }));
      window.setTimeout(() => {
        setCopiedToken((prev) => (prev === token ? null : prev));
      }, 1500);
    }
    onSelect?.(token);
  };

  const filteredUpstream = React.useMemo(
    () =>
      upstreamNodes
        .map((u) => ({
          ...u,
          fields: u.fields.filter(
            (f) =>
              !needle ||
              `${u.nodeId}.${f}`.toLowerCase().includes(needle) ||
              u.label.toLowerCase().includes(needle),
          ),
        }))
        .filter((u) => u.fields.length > 0),
    [upstreamNodes, needle],
  );

  const allFields = React.useMemo(() => {
    const merged = [...extraFields, ...MERGE_FIELD_SUGGESTIONS];
    return merged.filter(
      (f) =>
        !needle ||
        f.path.toLowerCase().includes(needle) ||
        f.group.toLowerCase().includes(needle) ||
        f.description.toLowerCase().includes(needle),
    );
  }, [extraFields, needle]);

  const fieldGroups = React.useMemo(() => groupBy(allFields, (f) => f.group), [allFields]);

  const filteredFunctions = React.useMemo(
    () =>
      FUNCTION_SUGGESTIONS.filter(
        (fn) =>
          !needle ||
          fn.name.toLowerCase().includes(needle) ||
          fn.signature.toLowerCase().includes(needle) ||
          fn.group.toLowerCase().includes(needle) ||
          fn.description.toLowerCase().includes(needle),
      ),
    [needle],
  );

  const fnGroups = React.useMemo<Array<[string, FunctionSuggestion[]]>>(
    () => groupBy(filteredFunctions, (fn) => fn.group),
    [filteredFunctions],
  );

  const totalFieldsCount =
    allFields.length + filteredUpstream.reduce((s, u) => s + u.fields.length, 0);
  const searchPlaceholder =
    tab === "fields"
      ? tx("variablePicker.searchFieldsPlaceholder")
      : tx("variablePicker.searchFunctionsPlaceholder");

  return (
    <div className="space-y-2.5">
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as "fields" | "functions")}
        className="pb-2.5 border-b border-[var(--hairline)]"
      >
        <div className="flex items-center justify-between gap-2">
          <TabsList size="sm" className="min-w-0">
            <TabsTrigger value="fields">
              {tx("variablePicker.mergeFields")} ({totalFieldsCount})
            </TabsTrigger>
            <TabsTrigger value="functions">
              {tx("variablePicker.functions")} ({filteredFunctions.length})
            </TabsTrigger>
          </TabsList>

          <Button
            type="button"
            variant="outline"
            size="iconSM"
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setQuery("");
                return !prev;
              });
            }}
            aria-expanded={searchOpen}
            aria-label={
              searchOpen ? tx("variablePicker.closeSearch") : tx("variablePicker.openSearch")
            }
            title={searchOpen ? tx("variablePicker.closeSearch") : tx("variablePicker.openSearch")}
            className={cn(
              "h-9 w-9 shrink-0",
              searchOpen &&
                "!bg-[var(--brand-soft)] !text-brand !border-[var(--brand-border)] hover:!bg-[var(--brand-soft-strong)]",
            )}
          >
            {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </Button>
        </div>

        {searchOpen && (
          <div className="mt-2">
            <SearchBox
              ref={searchInputRef}
              size="sm"
              value={query}
              onValueChange={setQuery}
              placeholder={searchPlaceholder}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setQuery("");
                  setSearchOpen(false);
                }
              }}
              className="w-full"
            />
          </div>
        )}
      </Tabs>

      <ScrollArea type="hover" viewportClassName={cn(maxHeightClassName, "pr-2 [&>div]:!block")}>
        {tab === "fields" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {filteredUpstream.map((u) => (
              <div key={u.nodeId} className="space-y-1">
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                  {u.label} ({u.nodeId})
                </div>
                {u.fields.map((f) => {
                  const token = `{{${u.nodeId}.${f}}}`;
                  return (
                    <button
                      key={token}
                      type="button"
                      onClick={() => handlePick(token)}
                      className="w-full text-left flex items-start justify-between gap-2 rounded-[8px] px-2 py-1 hover:bg-[var(--bg-row-hover)] transition-colors"
                    >
                      <code className="font-mono text-primary break-all">{token}</code>
                      {mode === "copy" &&
                        (copiedToken === token ? (
                          <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                        ) : (
                          <Copy className="w-3 h-3 text-muted-foreground shrink-0 mt-0.5 opacity-60" />
                        ))}
                    </button>
                  );
                })}
              </div>
            ))}

            {fieldGroups.map(([group, rows]) => (
              <div key={group} className="space-y-1">
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                  {group}
                </div>
                {rows.map((f) => {
                  const token = `{{${f.path}}}`;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => handlePick(token)}
                      className="w-full text-left rounded-[8px] px-2 py-1 hover:bg-[var(--bg-row-hover)] transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <code className="font-mono text-primary">{token}</code>
                        {mode === "copy" &&
                          (copiedToken === f.path || copiedToken === token ? (
                            <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                          ) : (
                            <Copy className="w-3 h-3 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-70" />
                          ))}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{f.description}</div>
                    </button>
                  );
                })}
              </div>
            ))}

            {filteredUpstream.length === 0 && fieldGroups.length === 0 && (
              <div className="col-span-full py-4 text-center text-muted-foreground">
                {tx("variablePicker.noMatchingFields")}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {fnGroups.map(([group, rows]) => (
              <div key={group} className="space-y-1">
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                  {group}
                </div>
                {rows.map((fn) => (
                  <button
                    key={fn.name}
                    type="button"
                    onClick={() => handlePick(fn.example)}
                    className="w-full text-left rounded-[8px] px-2 py-1 hover:bg-[var(--bg-row-hover)] transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-primary">{fn.signature}</code>
                      {mode === "copy" &&
                        (copiedToken === fn.example ? (
                          <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-70" />
                        ))}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{fn.description}</div>
                  </button>
                ))}
              </div>
            ))}

            {fnGroups.length === 0 && (
              <div className="col-span-full py-4 text-center text-muted-foreground">
                {tx("variablePicker.noMatchingFunctions")}
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

/** Compact `{{…}}` popover button for inserting variables & functions into text fields. */
export function InlineVariableInserter({
  onInsert,
  extraFields = [],
  disabled,
  label,
}: {
  onInsert: (token: string) => void;
  extraFields?: Array<{ group: string; path: string; description: string }>;
  disabled?: boolean;
  label?: string;
}) {
  const { t } = useTranslation("automations");
  const resolvedLabel =
    label ??
    (t as unknown as (key: string, opts?: Record<string, unknown>) => string)(
      "variablePicker.insertVariable",
      { defaultValue: VARIABLE_PICKER_DEFAULTS["variablePicker.insertVariable"] },
    );
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={disabled}
          className="h-6 px-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground gap-1"
          title={resolvedLabel}
        >
          <Braces className="w-3 h-3" />
          {"{{…}}"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[460px] max-w-[92vw] p-3">
        <VariableCatalogTabs
          mode="insert"
          extraFields={extraFields}
          maxHeightClassName="max-h-64"
          onSelect={(token) => {
            onInsert(token);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

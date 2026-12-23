import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SearchBox } from "@/shared/components/search-box";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export type LocaleOption = { value: string; label: string; hint?: string; group?: string };

/**
 * Concise dropdown multi-select for large reference lists (currencies,
 * timezones, languages). Matches SelectTrigger sizing inside narrow grid
 * columns (`min-w-0`, `grid-cols-1`) and houses search, selected chips, Clear,
 * and the scrollable checklist inside the dropdown popover.
 */
export function LocaleMultiSelect({
  label,
  description,
  options,
  selected,
  onChange,
  emptyHint = "Nothing selected — everything is available.",
}: {
  label: string;
  description?: string;
  options: LocaleOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  emptyHint?: string;
}) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const optionByValue = useMemo(() => {
    const map = new Map<string, LocaleOption>();
    for (const opt of options) map.set(opt.value, opt);
    return map;
  }, [options]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return options
        .filter(
          (o) =>
            o.value.toLowerCase().includes(q) ||
            o.label.toLowerCase().includes(q) ||
            (o.hint ?? "").toLowerCase().includes(q),
        )
        .slice(0, 200);
    }
    // Keep checked items at the top when browsing so active choices are easy to review or toggle.
    const active = options.filter((o) => selectedSet.has(o.value));
    const rest = options.filter((o) => !selectedSet.has(o.value));
    return [...active, ...rest].slice(0, 200);
  }, [options, query, selectedSet]);

  const toggle = (value: string) => {
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(Array.from(next));
  };

  const optionLabel = (value: string) => optionByValue.get(value)?.label ?? value;

  const triggerSummary = useMemo(() => {
    if (selected.length === 0) return emptyHint;
    const preview = selected.slice(0, 2).join(", ");
    return selected.length > 2 ? `${preview} +${selected.length - 2}` : preview;
  }, [emptyHint, selected]);

  const selectedCountText = t("localeMultiSelect.selected", { length: selected.length });

  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5 content-start [&>*]:min-w-0">
      <Label className="truncate">{label}</Label>

      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-expanded={open}
            className="atlas-select-trigger control-focus flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-[8px] px-3.5 py-2 text-left text-base font-normal"
          >
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                selected.length === 0 && "text-muted-foreground",
              )}
            >
              {triggerSummary}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-[290px] p-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-3 py-2 text-[11.5px] text-muted-foreground">
            <span className="truncate">{description ?? label}</span>
            <span className="shrink-0 font-medium">{selectedCountText}</span>
          </div>
          <div className="flex items-center gap-1.5 border-b border-[var(--hairline)] p-2">
            <SearchBox
              size="sm"
              value={query}
              onValueChange={setQuery}
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              className="min-w-0 flex-1"
            />
            {selected.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-7 shrink-0 px-2 text-[11.5px] text-muted-foreground hover:text-foreground"
                onClick={() => onChange([])}
              >
                {t("localeMultiSelect.clear")}
              </Button>
            )}
          </div>

          {selected.length > 0 && (
            <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto border-b border-[var(--hairline)] bg-[var(--bg-layer-1)] px-2.5 py-2">
              {selected.map((v) => (
                <Badge
                  key={v}
                  variant="secondary"
                  className="h-6 gap-1 rounded-full pl-2 pr-1 text-[11.5px] font-normal"
                >
                  <span className="max-w-[10rem] truncate">{optionLabel(v)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${optionLabel(v)}`}
                    onClick={() => toggle(v)}
                    className="control-focus cursor-pointer rounded-full p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}

          <ScrollArea
            type="hover"
            className="h-60"
            viewportClassName="p-1 [&>div]:!block [&>div]:w-full"
          >
            {filtered.length === 0 && (
              <p className="p-3 text-xs text-muted-foreground">
                {t("localeMultiSelect.noMatches")}
              </p>
            )}
            {filtered.map((o) => {
              const active = selectedSet.has(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => toggle(o.value)}
                  className={cn(
                    "menu-row pro-control flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-[13px] control-focus",
                    active && "is-active",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border",
                      active
                        ? "border-transparent bg-brand text-white"
                        : "border-[var(--control-border-hover)]",
                    )}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && (
                    <span className="shrink-0 text-[11px] text-muted-foreground">{o.hint}</span>
                  )}
                </button>
              );
            })}
            {!query && options.length > filtered.length && (
              <p className="p-2 text-center text-[11px] text-muted-foreground">
                {t("localeMultiSelect.showingFirstOfSearchTo", {
                  length: filtered.length,
                  length2: options.length,
                })}
              </p>
            )}
          </ScrollArea>
        </PopoverContent>
      </Popover>
    </div>
  );
}

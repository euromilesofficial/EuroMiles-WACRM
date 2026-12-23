import * as React from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Pro UI in-place drill-down overflow menu (`•••`).
 * Root shows categories with right-aligned counts + chevrons; choosing one
 * swaps to a subview inside the same popover with a `← Back` light button.
 * Destructive categories sit below a hairline divider (`danger: true`).
 */
export type DrillDownItem = {
  label: React.ReactNode;
  icon?: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
};

export type DrillDownCategory = {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  danger?: boolean;
  items: DrillDownItem[];
};

export interface DrillDownMenuProps {
  trigger: React.ReactNode;
  categories: DrillDownCategory[];
  align?: "start" | "center" | "end";
  className?: string;
}

export function DrillDownMenu({
  trigger,
  categories,
  align = "end",
  className,
}: DrillDownMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState<string | null>(null);
  const current = categories.find((c) => c.id === active) ?? null;
  const normal = categories.filter((c) => !c.danger);
  const danger = categories.filter((c) => c.danger);

  const row = (c: DrillDownCategory) => (
    <button
      key={c.id}
      type="button"
      data-ui="menu-item"
      onClick={() => setActive(c.id)}
      className={cn(
        "menu-row pro-control flex w-full items-center justify-between gap-2.5 px-[11px] py-2 text-left",
        c.danger && "menu-row-danger",
      )}
    >
      <span className="inline-flex items-center gap-2.5 [&_svg]:size-[15px] [&_svg]:text-muted-foreground">
        {c.icon}
        {c.label}
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        {c.items.length}
        <ChevronRight width={14} height={14} className="h-3.5 w-3.5" />
      </span>
    </button>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setActive(null);
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} sideOffset={8} className={cn("w-[268px] p-2", className)}>
        {current ? (
          <div className="space-y-1">
            <div className="mb-1 flex items-center gap-2 border-b border-[var(--hairline)] px-1 pb-2">
              <Button type="button" variant="light" size="xs" onClick={() => setActive(null)}>
                <ArrowLeft width={13} height={13} className="h-[13px] w-[13px]" />
                Back
              </Button>
              <span className="truncate text-[13.5px] font-semibold">{current.label}</span>
            </div>
            {current.items.map((item, i) => (
              <button
                key={i}
                type="button"
                data-ui="menu-item"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  setActive(null);
                  item.onSelect();
                }}
                className={cn(
                  "menu-row pro-control flex w-full items-center gap-2.5 px-[11px] py-2 text-left disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-[15px]",
                  current.danger && "menu-row-danger",
                )}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-0.5">
            {normal.map(row)}
            {danger.length > 0 && <div className="menu-divider" />}
            {danger.map(row)}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

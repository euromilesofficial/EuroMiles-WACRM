import * as React from "react";
import { Filter } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Toolbar "Filters" button (round, with an active-count badge) that opens a
 * popover holding the page's filter fields, with a Clear action. Use together
 * with <ExpandableSearch /> so list toolbars stay on a single row.
 */
export function FiltersPopover({
  count,
  onClear,
  label = "Filters",
  clearLabel = "Clear filters",
  className,
  children,
}: {
  count: number;
  onClear?: () => void;
  label?: string;
  clearLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="white" size="sm" className="h-9 shrink-0 gap-2 rounded-full">
          <Filter className="h-4 w-4" /> {label}
          {count > 0 && (
            <Badge variant="secondary" className="ml-1 h-4 px-1">
              {count}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={cn("w-80 space-y-3", className)}>
        {children}
        {onClear && (
          <Button variant="ghost" size="sm" className="w-full" onClick={onClear}>
            {clearLabel}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Labelled row inside <FiltersPopover />. */
export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

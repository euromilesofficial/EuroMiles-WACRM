import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shared selection bar for list pages: bulk actions on the left, the
 * "N selected" counter and a Clear button pinned to the right.
 * Action buttons should use <Button variant="white" size="sm" />.
 */
export function BulkActionBar({
  selectedLabel,
  onClear,
  clearLabel = "Clear",
  className,
  children,
}: {
  /** Already-formatted text, e.g. "3 selected". */
  selectedLabel: React.ReactNode;
  onClear: () => void;
  clearLabel?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--brand-soft)] px-3 py-2 text-base",
        className,
      )}
    >
      {children}
      <div className="ml-auto flex items-center gap-1">
        <span className="font-medium">{selectedLabel}</span>
        <span className="text-muted-foreground">·</span>
        <Button size="sm" variant="ghost" onClick={onClear}>
          {clearLabel}
        </Button>
      </div>
    </div>
  );
}

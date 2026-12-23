import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

/**
 * Keyboard shortcut chip. Renders semantic <kbd>. Compose multiple with
 * `<Kbd>⌘</Kbd><Kbd>K</Kbd>` to indicate combos. Fully theme-aware.
 */
export function Kbd({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[7px] bg-[var(--bg-recessed)] bg-card border px-1.5 font-mono text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}

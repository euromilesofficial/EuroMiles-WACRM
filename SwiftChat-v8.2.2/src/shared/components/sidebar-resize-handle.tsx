import type * as React from "react";
import { cn } from "@/lib/utils";

type SidebarResizeHandleProps = {
  ariaLabel: string;
  title?: string;
  minWidth: number;
  maxWidth: number;
  currentWidth: number;
  isResizing: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeBy: (deltaPx: number) => void;
  onResetWidth: () => void;
  tone?: "sidebar" | "surface";
  style?: React.CSSProperties;
  className?: string;
};

/**
 * Shared vertical drag-to-resize handle for collapsible/resizable sidebars.
 * Renders a subtle inner double-hairline and a centered 8-dot grip pill that
 * adapts to either `[data-area="sidebar"]` theme tokens or neutral card surfaces.
 */
export function SidebarResizeHandle({
  ariaLabel,
  title,
  minWidth,
  maxWidth,
  currentWidth,
  isResizing,
  onPointerDown,
  onResizeBy,
  onResetWidth,
  tone = "sidebar",
  style,
  className,
}: SidebarResizeHandleProps) {
  const isSidebar = tone === "sidebar";

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={currentWidth}
      tabIndex={0}
      title={title}
      onPointerDown={onPointerDown}
      onDoubleClick={onResetWidth}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          onResizeBy(8);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onResizeBy(-8);
        } else if (e.key === "Home") {
          e.preventDefault();
          onResetWidth();
        }
      }}
      style={style}
      className={cn(
        // Keep the edge hit-target sleek (6px) so it never overlaps an inset scrollbar.
        "group/resize absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize touch-none select-none focus-visible:outline-none",
        className,
      )}
    >
      {/* Subtle outer-edge hairline flush with the right boundary */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 right-0 w-px transition-colors",
          isSidebar
            ? isResizing
              ? "bg-sidebar-foreground/50"
              : "bg-sidebar-border/80 group-hover/resize:bg-sidebar-foreground/35 group-focus-visible/resize:bg-sidebar-foreground/45"
            : isResizing
              ? "bg-primary/75"
              : "bg-border/55 group-hover/resize:bg-primary/45 group-focus-visible/resize:bg-primary/60",
        )}
      />

      {/* Active/hover accent highlight along the outer edge */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 right-0 w-[2px] transition-colors",
          isSidebar
            ? isResizing
              ? "bg-sidebar-foreground/55"
              : "bg-transparent group-hover/resize:bg-sidebar-foreground/25 group-focus-visible/resize:bg-sidebar-foreground/45"
            : isResizing
              ? "bg-primary/70"
              : "bg-transparent group-hover/resize:bg-primary/40 group-focus-visible/resize:bg-primary/55",
        )}
      />

      {/* Centered micro grip pill (8-dot 2x4 handle) */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute right-0 top-1/2 flex h-6 w-[9px] -translate-y-1/2 items-center justify-center rounded-l-sm border border-r-0 backdrop-blur-[2px] transition-colors",
          isSidebar
            ? isResizing
              ? "border-sidebar-foreground/45 bg-sidebar-accent text-sidebar-foreground"
              : "border-sidebar-border/80 bg-sidebar-accent/75 text-sidebar-foreground/65 group-hover/resize:border-sidebar-foreground/35 group-hover/resize:bg-sidebar-accent group-hover/resize:text-sidebar-foreground group-focus-visible/resize:border-sidebar-foreground/45 group-focus-visible/resize:text-sidebar-foreground"
            : isResizing
              ? "border-primary/55 bg-primary/15 text-primary"
              : "border-border/80 bg-card/95 text-muted-foreground/75 group-hover/resize:border-primary/45 group-hover/resize:bg-primary/10 group-hover/resize:text-primary group-focus-visible/resize:border-primary/55 group-focus-visible/resize:text-primary",
        )}
      >
        <span className="grid grid-cols-2 gap-[2px]">
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
          <span className="h-[1px] w-[1px] rounded-full bg-current" />
        </span>
      </span>
    </div>
  );
}

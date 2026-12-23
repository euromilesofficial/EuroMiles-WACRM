import * as React from "react";

import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/components/ui/use-sliding-indicator";

/**
 * Pro UI pagination bar: range counter left · 36px circular page buttons
 * with automatic ellipsis (Prev/Next text pills) center · compact segmented
 * row-count track right. Without a row-count control the page buttons move to
 * the right edge (counter left · pages right) instead of floating mid-bar. Active page = monochrome solid.
 */
export interface ProPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
  pageSizes?: number[];
  className?: string;
  /** Noun for the range counter, e.g. "contacts". */
  itemLabel?: string;
}

export function pageWindow(page: number, totalPages: number): Array<number | "gap"> {
  const out: Array<number | "gap"> = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) out.push(p);
    else if (out[out.length - 1] !== "gap") out.push("gap");
  }
  return out;
}

export function ProPagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  pageSizes = [10, 25, 50],
  className,
  itemLabel = "items",
}: ProPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const { containerRef, indicatorRef } = useSlidingIndicator<HTMLDivElement>(
    '[aria-pressed="true"]',
    [pageSize],
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="text-[13px] text-muted-foreground">
        Showing{" "}
        <strong className="font-semibold text-foreground tabular-nums">
          {from}–{to}
        </strong>{" "}
        of{" "}
        <strong className="font-semibold text-foreground tabular-nums">
          {total.toLocaleString()}
        </strong>{" "}
        {itemLabel}
      </div>

      <nav
        aria-label="Pagination"
        className={cn("flex flex-wrap items-center gap-1.5", !onPageSize && "sm:ml-auto")}
      >
        <button
          type="button"
          className="atlas-page-btn"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Prev
        </button>
        {pageWindow(page, totalPages).map((p, i) =>
          p === "gap" ? (
            <span key={`gap-${i}`} className="px-1.5 text-[13px] text-muted-foreground" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-current={p === page ? "page" : undefined}
              className={cn("atlas-page-btn tabular-nums", p === page && "is-active")}
              onClick={() => onPage(p)}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          className="atlas-page-btn"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </nav>

      {onPageSize ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Rows</span>
          <div
            ref={containerRef}
            className="atlas-track has-indicator"
            role="group"
            aria-label="Rows per page"
          >
            <span ref={indicatorRef} aria-hidden className="atlas-track-indicator" />
            {pageSizes.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === pageSize}
                onClick={() => onPageSize(n)}
                className="atlas-track-btn h-7 px-2.5 text-xs tabular-nums"
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

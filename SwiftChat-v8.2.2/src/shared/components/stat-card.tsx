import { cn } from "@/lib/utils";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "./skeleton";

export type StatCardTone = "brand" | "success" | "warning" | "danger" | "neutral";

const ICON_TONE_CLASSES: Record<StatCardTone, string> = {
  brand: "bg-[var(--brand-soft)] text-[var(--brand-primary)]",
  success: "bg-(--brand-soft) text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  neutral: "bg-muted text-muted-foreground",
};

type StatCardProps = {
  label: string;
  value: ReactNode;
  delta?: { value: string; direction: "up" | "down" | "flat"; goodWhen?: "up" | "down" };
  icon?: ReactNode;
  /** Icon badge color — e.g. "danger" for a rejected/at-risk count. Defaults to the brand tint. */
  tone?: StatCardTone;
  timeframe?: string;
  loading?: boolean;
  className?: string;
};

/**
 * KPI card used on dashboards per UI_STANDARDS §18. Handles its own loading
 * state and inverts delta color for "good-when-down" metrics (churn,
 * response time).
 */
export function StatCard({
  label,
  value,
  delta,
  icon,
  tone = "brand",
  timeframe = "vs last 7d",
  loading,
  className,
}: StatCardProps) {
  const goodWhen = delta?.goodWhen ?? "up";
  const isPositive =
    delta &&
    ((delta.direction === "up" && goodWhen === "up") ||
      (delta.direction === "down" && goodWhen === "down"));
  const isNegative =
    delta &&
    ((delta.direction === "down" && goodWhen === "up") ||
      (delta.direction === "up" && goodWhen === "down"));

  return (
    <div className={cn("layer-2 group relative overflow-hidden p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        {icon && (
          <div
            className={cn(
              "grid h-10 w-10 place-items-center rounded-[12px]",
              ICON_TONE_CLASSES[tone],
            )}
          >
            {icon}
          </div>
        )}
        {delta && !loading && (
          <span
            className={cn(
              "status-badge !h-6 !px-2 !text-xs",
              isPositive && "badge-soft-emerald",
              isNegative && "badge-soft-rose",
              !isPositive && !isNegative && "badge-soft-neutral",
            )}
          >
            {delta.direction === "up" && <ArrowUpRight className="h-3 w-3" aria-hidden />}
            {delta.direction === "down" && <ArrowDownRight className="h-3 w-3" aria-hidden />}
            {delta.direction === "flat" && <Minus className="h-3 w-3" aria-hidden />}
            {delta.value}
          </span>
        )}
      </div>

      <div className="mt-4 space-y-1">
        {loading ? (
          <>
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3 w-32" />
          </>
        ) : (
          <>
            <div className="font-display text-[28px] font-semibold text-foreground tabular-nums">
              {value}
            </div>
            <div className="micro-label">
              {label}
              {timeframe && <span className="text-muted-foreground"> · {timeframe}</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

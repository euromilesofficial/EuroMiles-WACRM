import * as React from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

/**
 * Pro UI composite patterns (cards & lists) — reuse these instead of
 * hand-building the same markup per page.
 *
 *  - <Surface level={0|1|2|"float"}>    layer surfaces
 *  - <SectionHeader title subtitle />    18px heading + 13.5px muted subtitle
 *  - <TaskStack> + <TaskRow>             layer-2 stack with hairline dividers
 *  - <QuestionCard>                      brand-soft question → mint resolved
 *  - <GroupList> + <GroupListHeader> + <ListRow>
 *  - <KpiTile>                           3-col KPI tile with soft icon badge
 *  - <IconBadge tone>                    40px soft-tinted icon square
 */

type Tone = "brand" | "rose" | "purple" | "blue" | "emerald" | "amber" | "neutral";
const TONE: Record<Tone, string> = {
  brand: "badge-soft-brand",
  rose: "badge-soft-rose",
  purple: "badge-soft-purple",
  blue: "badge-soft-blue",
  emerald: "badge-soft-emerald",
  amber: "badge-soft-amber",
  neutral: "badge-soft-neutral",
};

export function Surface({
  level = 2,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { level?: 0 | 1 | 2 | "float" }) {
  const cls = level === "float" ? "elevated-float" : `layer-${level}`;
  return <div className={cn(cls, className)} {...props} />;
}

export function SectionHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        <h2 className="pro-section-title">{title}</h2>
        {subtitle != null && <p className="pro-section-subtitle mt-0.5">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function IconBadge({
  tone = "brand",
  size = 40,
  className,
  children,
}: {
  tone?: Tone;
  size?: 32 | 36 | 40;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[12px] [&_svg]:size-[18px]",
        size === 32 ? "h-8 w-8 rounded-[10px]" : size === 36 ? "h-9 w-9" : "h-10 w-10",
        TONE[tone],
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TaskStack({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("layer-2 divide-y divide-[var(--hairline)] overflow-hidden", className)}
      {...props}
    />
  );
}

export function TaskRow({
  icon,
  tone = "brand",
  title,
  subtitle,
  status,
  action,
  className,
}: {
  icon?: React.ReactNode;
  tone?: Tone;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        {icon != null && <IconBadge tone={tone}>{icon}</IconBadge>}
        <div className="min-w-0">
          <div className="text-[14.5px] font-semibold text-foreground">{title}</div>
          {subtitle != null && <div className="text-xs text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {(status != null || action != null) && (
        <div className="flex shrink-0 items-center gap-2.5">
          {status}
          {action}
        </div>
      )}
    </div>
  );
}

export function QuestionCard({
  title = "One question",
  question,
  resolved,
  resolvedText,
  actions,
  onUndo,
  className,
}: {
  title?: React.ReactNode;
  question: React.ReactNode;
  resolved?: boolean;
  resolvedText?: React.ReactNode;
  actions?: React.ReactNode;
  onUndo?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("question-card space-y-3.5 p-5", resolved && "resolved", className)}>
      <div className="flex items-center gap-2.5">
        <div className="brand-orb flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold">
          ✦
        </div>
        <span className="text-[14.5px] font-semibold text-foreground">{title}</span>
      </div>
      <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">{question}</p>
      {resolved ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 width={16} height={16} className="h-4 w-4" />
            {resolvedText}
          </span>
          {onUndo && (
            <Button type="button" variant="light" size="xs" onClick={onUndo}>
              Undo
            </Button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2.5">{actions}</div>
      )}
    </div>
  );
}

export function GroupList({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("layer-2 divide-y divide-[var(--hairline)] overflow-hidden", className)}
      {...props}
    />
  );
}

export function GroupListHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("group-list-header px-4 py-2.5", className)} {...props} />;
}

export function ListRow({
  title,
  subtitle,
  trailing,
  onClick,
  chevron,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <div className="min-w-0">
        <div className="text-[13.5px] font-semibold text-foreground">{title}</div>
        {subtitle != null && (
          <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {trailing}
        {chevron && (
          <ChevronRight width={16} height={16} className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
    </>
  );
  const cls = cn("flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left", className);
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "list-row-hover cursor-pointer")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function KpiTile({
  label,
  value,
  valueClassName,
  hint,
  hintTone,
  icon,
  tone = "brand",
  loading,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Extra classes merged onto the value `<div>`, e.g. a custom tone color. */
  valueClassName?: string;
  hint?: React.ReactNode;
  hintTone?: "up" | "down" | "muted";
  icon?: React.ReactNode;
  tone?: Tone;
  /** Renders skeleton bars instead of value/hint. */
  loading?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("layer-2 flex items-start justify-between gap-3 p-5", className)}>
      <div className="min-w-0">
        <div
          className="font-semibold uppercase text-[11px] text-muted-foreground truncate"
          title={typeof label === "string" ? label : undefined}
        >
          {label}
        </div>
        {loading ? (
          <>
            <Skeleton className="mt-1.5 h-[22px] w-16" />
            {hint != null && <Skeleton className="mt-2 h-3 w-20" />}
          </>
        ) : (
          <>
            <div
              className={cn(
                "mt-1 text-[22px] font-semibold text-foreground tabular-nums",
                valueClassName,
              )}
            >
              {value}
            </div>
            {hint != null && (
              <div
                className={cn(
                  "mt-1.5 text-xs",
                  hintTone === "up" && "font-medium text-emerald-600 dark:text-emerald-400",
                  hintTone === "down" && "font-medium text-rose-600 dark:text-rose-400",
                  (!hintTone || hintTone === "muted") && "text-muted-foreground",
                )}
              >
                {hint}
              </div>
            )}
          </>
        )}
      </div>
      {icon != null && <IconBadge tone={tone}>{icon}</IconBadge>}
    </div>
  );
}

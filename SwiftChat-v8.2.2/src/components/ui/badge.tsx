import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Pro UI status badge — 26px pill, 12px text, optional 6px dot.
 *   <Badge variant="success" dot>Done</Badge>            soft (pastel)
 *   <Badge variant="success" appearance="solid" dot>Done</Badge>  solid
 * Soft fills match the showcase `.badge-soft-*` palette (dark: translucent
 * fills + 300-level text). Brand tones derive from --brand-primary.
 */
const SOFT = {
  default: "badge-soft-brand",
  brand: "badge-soft-brand",
  soft: "badge-soft-brand",
  secondary: "badge-soft-neutral",
  neutral: "badge-soft-neutral",
  success: "badge-soft-emerald",
  warning: "badge-soft-amber",
  info: "badge-soft-blue",
  purple: "badge-soft-purple",
  danger: "badge-soft-rose",
  destructive: "badge-soft-rose",
  outline: "border-[var(--control-border)] bg-transparent text-foreground",
} as const;

const SOLID = {
  default: "bg-brand text-white",
  brand: "bg-brand text-white",
  soft: "bg-brand text-white",
  secondary: "bg-[var(--solid-dark)] text-[var(--solid-dark-foreground)]",
  neutral: "bg-[var(--solid-dark)] text-[var(--solid-dark-foreground)]",
  success: "bg-emerald-600 text-white",
  warning: "bg-amber-500 text-white",
  info: "bg-blue-600 text-white",
  purple: "bg-purple-600 text-white",
  danger: "bg-rose-600 text-white",
  destructive: "bg-rose-600 text-white",
  outline: "border-[var(--control-border)] bg-transparent text-foreground",
} as const;

type Tone = keyof typeof SOFT;

const badgeVariants = cva(
  "text-[12px]! status-badge control-focus border border-transparent leading-none transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: Object.fromEntries(Object.keys(SOFT).map((k) => [k, ""])) as Record<Tone, string>,
      appearance: { soft: "", solid: "" },
      size: { default: "", xs: "status-badge-xs" },
    },
    defaultVariants: { variant: "default", appearance: "soft", size: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {
  /** Leading 6px status dot (5px at `size="xs"`). */
  dot?: boolean;
}

function Badge({ className, variant, appearance, size, dot, children, ...props }: BadgeProps) {
  const tone = (variant ?? "default") as Tone;
  const solid = appearance === "solid";
  return (
    <div
      data-ui="badge"
      className={cn(
        badgeVariants({ variant, appearance, size }),
        solid ? SOLID[tone] : SOFT[tone],
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden className={cn("status-dot", solid && "bg-white/80")} />}
      {children}
    </div>
  );
}

export { Badge, badgeVariants };

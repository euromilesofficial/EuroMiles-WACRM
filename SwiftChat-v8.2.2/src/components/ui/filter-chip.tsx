import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Pro UI filter chip (30px pill). Idle → `chip-idle`; active → soft brand
 * (`variant="soft"`, default) or solid brand (`variant="solid"`).
 * `tone="danger"` switches the active fill to rose, for exclusion/blocked
 * selections, instead of the default brand tone.
 */
export interface FilterChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variant?: "soft" | "solid";
  tone?: "brand" | "danger";
}

const ACTIVE_CLASS = {
  brand: { soft: "chip-soft-active", solid: "chip-solid-active" },
  danger: { soft: "chip-danger-soft-active", solid: "chip-danger-solid-active" },
} as const;

export const FilterChip = React.forwardRef<HTMLButtonElement, FilterChipProps>(
  (
    { active = false, variant = "soft", tone = "brand", className, type = "button", ...props },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      aria-pressed={active}
      className={cn(
        "filter-chip control-focus cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0",
        active ? ACTIVE_CLASS[tone][variant] : "chip-idle",
        className,
      )}
      {...props}
    />
  ),
);
FilterChip.displayName = "FilterChip";

import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/components/ui/use-sliding-indicator";
import type { ReactNode } from "react";

export interface SegmentedControlOption<T extends string | number> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedControlOption<T>[];
  size?: "sm" | "md";
  fullWidth?: boolean;
  ariaLabel: string;
  className?: string;
}

/**
 * Segmented control (radiogroup). Use for 2–5 mutually exclusive views
 * (List/Board, Day/Week/Month). For binary settings prefer `Switch`.
 * Keyboard: arrows move focus/selection, Home/End jump to ends.
 */
export function SegmentedControl<T extends string | number>({
  value,
  onChange,
  options,
  size = "md",
  fullWidth,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const heights = size === "sm" ? "h-8 text-[12.5px]" : "h-9 text-[13.5px]";
  const { containerRef, indicatorRef } = useSlidingIndicator<HTMLDivElement>(
    '[aria-checked="true"]',
    [value],
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled);
    const currentEnabledIdx = enabled.findIndex(({ i }) => i === index);
    let nextIdx = currentEnabledIdx;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (currentEnabledIdx + 1) % enabled.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (currentEnabledIdx - 1 + enabled.length) % enabled.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = enabled.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    onChange(enabled[nextIdx].o.value);
  };

  return (
    <div
      ref={containerRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "atlas-track has-indicator max-w-full flex-nowrap overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        fullWidth && "w-full",
        className,
      )}
    >
      <span ref={indicatorRef} aria-hidden className="atlas-track-indicator" />
      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={opt.disabled}
            onClick={() => !opt.disabled && onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "atlas-track-btn inline-flex shrink-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-4 font-medium [&_svg]:shrink-0 rounded-full",
              "control-focus",
              heights,
              active ? "is-active" : "",
              opt.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "accent";
type Size = "sm" | "md";

/** Pro UI soft badge palette (same classes the `Badge` primitive uses). */
const TONE_CLASSES: Record<Tone, string> = {
  neutral: "badge-soft-neutral",
  info: "badge-soft-blue",
  success: "badge-soft-emerald",
  warning: "badge-soft-amber",
  danger: "badge-soft-rose",
  accent: "badge-soft-brand",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "!h-[22px] !gap-1 !px-2 !text-xs",
  md: "",
};

/**
 * Compact status pill. Use for row/list state, plan tier, environment,
 * conversation status, etc. Always pair the color with an icon or text —
 * never rely on color alone (UI_STANDARDS §2).
 * Renders a `<span>` (safe inside inline/phrasing content) styled as the
 * Pro UI 26px `status-badge`.
 */
export function StatusBadge({
  tone = "neutral",
  size = "md",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  size?: Size;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "status-badge border border-transparent leading-none",
        TONE_CLASSES[tone],
        SIZE_CLASSES[size],
        className,
      )}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}

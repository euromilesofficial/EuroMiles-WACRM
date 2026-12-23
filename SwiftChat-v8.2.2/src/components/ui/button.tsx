import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const baseButtonVariants = cva(
  // One radius for every Button size/variant — never set a radius per size or per call site.
  "control-focus control-motion inline-flex items-center justify-center gap-2 whitespace-nowrap text-base font-medium cursor-pointer disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Pro UI: solid brand fill + soft brand shadow, zero border.
        default: "btn-brand",
        // Marketing primary: brand-accent fill that swaps to primary on hover — used across landing CTAs.
        primary: "btn-brand",
        // Marketing accent: solid primary fill (used for highlighted pricing plans).
        accent: "btn-brand",
        destructive: "btn-danger",
        // Pro UI light button: 1px border, zero shadow.
        outline: "btn-light",
        lightAlt: "btn-light btn-light-alt",
        // White-filled light button (border, no shadow) — for toolbars/bars on tinted or grey surfaces.
        white: "btn-light btn-light-alt",
        light: "btn-light",
        // Solid monochrome (inverts in dark mode).
        dark: "btn-dark",
        brand: "btn-brand",
        // Restored: ~20 call sites use variant="secondary" (same chrome as the light button).
        secondary: "btn-light btn-secondary",
        ghost: "btn-ghost",
        // Close (X) button: ghost chrome with a white resting fill — pair with iconXS/iconSM.
        close: "btn-close [&_svg]:size-3.5",
        // Tactile squircle icon button with 1.25px rim — pair with an icon size.
        tactile: "btn-icon",
        // Ghost outline for use on the dark hero / gradient surface.
        heroGhost: "btn-hero-ghost",
        // WhatsApp channel action (click-to-chat CTAs).
        whatsapp: "bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 active:bg-whatsapp",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // Pro UI height scale: SM 36 · MD 44 · LG 52 (xs kept for dense tables).
        xs: "h-6 px-2 text-xs rounded-[4px]",
        sm: "h-8 px-4 text-[13px] rounded-[6px]",
        md: "h-9 px-5 text-base rounded-[6px]",
        default: "h-10 px-5 text-base rounded-[6px]",
        lg: "h-[44px] px-7 text-[15px] rounded-[8px]",
        xl: "h-[56px] px-8 text-[16px] rounded-[8px]",
        // Full-width CTA sized for card footers (pricing tiers, feature cards).
        cta: "h-auto w-full px-4 py-3 rounded-[8px]",
        // Icon buttons are always fully round.
        iconXS: "h-7 w-7 rounded-full",
        iconSM: "h-8 w-8 rounded-full",
        icon: "h-10 w-10 rounded-full",
        iconMD: "h-11 w-11 rounded-full",
        iconLG: "h-[44px] w-[44px] rounded-full",
        iconXL: "h-[56px] w-[56px] rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonVariantOptions = Parameters<typeof baseButtonVariants>[0];

/**
 * Modal/sheet footers: text buttons placed directly in the footer drop to the
 * standard SM size (36px) instead of the 44px default, app-wide. Icon-only
 * (rounded-full) buttons keep their own size.
 */
export const footerButtonSizing =
  "[&>:is(button,a):not(.rounded-full)]:h-9 [&>:is(button,a):not(.rounded-full)]:px-4 [&>:is(button,a):not(.rounded-full)]:text-[13px] [&>:is(button,a):not(.rounded-full)]:rounded-[6px]";

const ICON_SIZES = new Set(["icon", "iconMD", "iconLG", "iconSM", "iconXS"]);
// Neutral chrome variants collapse to ghost on icon buttons so every icon
// button in the app is ghost + rounded-full. Filled variants (brand/danger/…)
// keep their fill.
const NEUTRAL_VARIANTS = new Set(["tactile", "outline", "light", "lightAlt", "white", "secondary"]);

const buttonVariants = (options?: ButtonVariantOptions) => {
  if (ICON_SIZES.has(String(options?.size)) && NEUTRAL_VARIANTS.has(String(options?.variant))) {
    return baseButtonVariants({ ...options, variant: "ghost" });
  }
  return baseButtonVariants(options);
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof baseButtonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        data-ui="button"
        data-variant={variant ?? "default"}
        data-size={size ?? "default"}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

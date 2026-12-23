import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";

import { cn } from "@/lib/utils";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, checked, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    checked={checked}
    className={cn(
      "peer relative inline-grid h-[18px] w-[18px] shrink-0 place-content-center rounded-[3.5px] border border-[var(--control-border-hover)] bg-[var(--bg-input)] outline-none transition-[background-color,border-color,box-shadow] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer",
      "hover:border-[var(--brand-focus-border)] hover:bg-[var(--brand-soft)]",
      "focus-visible:shadow-[0_0_0_3.5px_var(--brand-halo)] focus-visible:border-[var(--brand-focus-border)]",
      "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[var(--bg-input)] disabled:hover:border-[var(--control-border-hover)]",
      "data-[state=checked]:bg-[var(--brand-primary)] data-[state=checked]:border-transparent data-[state=checked]:text-white",
      "data-[state=indeterminate]:bg-[var(--brand-primary)] data-[state=indeterminate]:border-transparent data-[state=indeterminate]:text-white",
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      className={cn(
        "grid place-content-center text-current",
        "animate-in fade-in-0 zoom-in-75 duration-150",
      )}
    >
      {checked === "indeterminate" ? (
        <Minus className="h-3 w-3 stroke-[3]" />
      ) : (
        <Check className="h-3 w-3 stroke-[3]" />
      )}
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };

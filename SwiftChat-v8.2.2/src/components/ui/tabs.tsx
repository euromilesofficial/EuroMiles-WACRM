import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";
import { mergeRefs, useSlidingIndicator } from "@/components/ui/use-sliding-indicator";

/**
 * Pro UI tabs.
 *  - `variant="segmented"` (default): recessed `atlas-track` with a sliding
 *    off-white pill behind the active trigger (dark: #F4F4F5 pill).
 *  - `variant="underline"`: 48px tabs with a 2.5px brand bar that slides.
 *  - `size="lg"`: 50px track / 42px triggers (large icon + label track).
 */
type TabsVariant = "segmented" | "underline";
type TabsSize = "sm" | "md" | "lg";
const TabsStyleContext = React.createContext<{ variant: TabsVariant; size: TabsSize }>({
  variant: "segmented",
  size: "md",
});

const Tabs = TabsPrimitive.Root;

const TRIGGER_SIZE: Record<TabsSize, string> = {
  sm: "h-7 px-3 text-xs gap-1.5 [&_svg]:size-3.5",
  md: "h-9 px-4 text-[13.5px] gap-2 [&_svg]:size-4",
  lg: "h-[42px] px-5 text-base gap-2.5 [&_svg]:size-4",
};

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
    variant?: TabsVariant;
    size?: TabsSize;
  }
>(({ className, variant = "segmented", size = "md", children, ...props }, ref) => {
  const underline = variant === "underline";
  const { containerRef, indicatorRef } = useSlidingIndicator<HTMLDivElement>(
    '[data-state="active"]',
    [],
    underline ? "underline" : "pill",
  );
  return (
    <TabsStyleContext.Provider value={{ variant, size }}>
      <TabsPrimitive.List
        data-ui="tabs-list"
        ref={mergeRefs(ref, containerRef)}
        className={cn(
          underline
            ? "relative inline-flex w-auto items-center gap-6 border-b border-[var(--hairline)]"
            : cn(
                "atlas-track has-indicator w-auto justify-start",
                size === "sm" ? "h-9" : size === "lg" ? "min-h-[50px]" : "min-h-11",
              ),
          // Tab lists never wrap: one horizontal row, scrollable, scrollbar hidden.
          // The active tab is auto-centred by useSlidingIndicator.
          "max-w-full flex-nowrap overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          className?.replace(/(^|\s)flex-wrap(?=\s|$)/g, " "),
        )}
        {...props}
      >
        <span
          ref={indicatorRef}
          aria-hidden
          className={underline ? "underline-indicator" : "atlas-track-indicator"}
        />
        {children}
      </TabsPrimitive.List>
    </TabsStyleContext.Provider>
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const { variant, size } = React.useContext(TabsStyleContext);
  return (
    <TabsPrimitive.Trigger
      data-ui="tab"
      ref={ref}
      className={cn(
        "control-focus inline-flex shrink-0 items-center justify-center whitespace-nowrap cursor-pointer disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:shrink-0",
        variant === "underline"
          ? "underline-tab gap-2 [&_svg]:size-4"
          : cn("atlas-track-btn rounded-full", TRIGGER_SIZE[size]),
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn("control-focus mt-2 tab-panel-animate", className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };

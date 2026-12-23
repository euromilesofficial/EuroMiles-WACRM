"use client";

/**
 * DropdownMenu — Radix wrapper.
 *
 * Item state styling (default / hover / active / focus / focus-visible /
 * highlighted / selected / open / disabled) is delegated to the shared
 * `menuItemClass()` helper backed by the `menu-item-state` Tailwind v4
 * utility. Do not hand-roll accent-based hover / focus / active tokens
 * (or `text-accent-foreground`) here — the CI guard
 * `scripts/check-menu-item-tokens.mjs` will fail the build.
 *
 * Contract: docs/menu-item-states.md
 */

import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Circle, Search } from "lucide-react";

import { cn } from "@/lib/utils";
import { menuItemClass } from "@/lib/menu-item-class";
import { ScrollArea } from "@/components/ui/scroll-area";

const DropdownMenu = DropdownMenuPrimitive.Root;

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

const DropdownMenuGroup = DropdownMenuPrimitive.Group;

const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

/* ── Drill-in submenus ─────────────────────────────────────────────────────
 * Second/third-level menus do NOT fly out to the side. Activating a
 * SubTrigger replaces the parent menu's contents in place (same floating
 * container) with the submenu, headed by a "back" row. Back (click, Enter,
 * ArrowLeft) returns to the previous level. Nesting works to any depth.
 *
 * Mechanics: DropdownMenuContent owns a level stack + a slot element. Each
 * SubContent stays in its natural React position (so contexts such as
 * RadioGroup keep working) and portals its items into the slot only while
 * its Sub is on the stack; the root items are hidden while drilled in.
 */
type DrillCtxValue = {
  stack: string[];
  push: (id: string) => void;
  pop: () => void;
  slot: HTMLDivElement | null;
  lastAction: React.MutableRefObject<"push" | "pop" | null>;
};
const DrillCtx = React.createContext<DrillCtxValue | null>(null);

type SubCtxValue = {
  id: string;
  labelRef: React.MutableRefObject<React.ReactNode>;
  triggerRef: React.MutableRefObject<HTMLDivElement | null>;
};
const SubCtx = React.createContext<SubCtxValue | null>(null);

function DrillRoot({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = React.useState<string[]>([]);
  const [slot, setSlot] = React.useState<HTMLDivElement | null>(null);
  const lastAction = React.useRef<"push" | "pop" | null>(null);
  const push = React.useCallback((id: string) => {
    lastAction.current = "push";
    setStack((s) => (s.includes(id) ? s : [...s, id]));
  }, []);
  const pop = React.useCallback(() => {
    lastAction.current = "pop";
    setStack((s) => s.slice(0, -1));
  }, []);
  const value = React.useMemo(
    () => ({ stack, push, pop, slot, lastAction }),
    [stack, push, pop, slot],
  );
  const drilled = stack.length > 0;

  // Animate the container height between levels (Facebook-style): measure
  // the active level and transition the wrapper's height to it.
  const innerRef = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    setHeight(el.offsetHeight);
    return () => ro.disconnect();
  }, []);
  // Only ease the height once the user has drilled (not on first open).
  const animateHeight = lastAction.current !== null;

  return (
    <DrillCtx.Provider value={value}>
      <div
        className={cn(animateHeight && "menu-drill-height", "overflow-hidden")}
        style={height != null ? { height } : undefined}
      >
        <div ref={innerRef}>
          <div
            hidden={drilled}
            className={
              !drilled && lastAction.current === "pop" ? "menu-drill-from-left" : undefined
            }
          >
            {children}
          </div>
          <div ref={setSlot} />
        </div>
      </div>
    </DrillCtx.Provider>
  );
}

function DropdownMenuSub({
  children,
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Sub>) {
  const id = React.useId();
  const labelRef = React.useRef<React.ReactNode>(null);
  const triggerRef = React.useRef<HTMLDivElement | null>(null);
  const value = React.useMemo(() => ({ id, labelRef, triggerRef }), [id]);
  return <SubCtx.Provider value={value}>{children}</SubCtx.Provider>;
}

const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
  }
>(({ className, inset, children, onSelect, onKeyDown, ...props }, ref) => {
  const sub = React.useContext(SubCtx);
  const drill = React.useContext(DrillCtx);
  if (sub) sub.labelRef.current = children;
  const open = () => {
    if (sub && drill) drill.push(sub.id);
  };
  return (
    <DropdownMenuPrimitive.Item
      data-ui="menu-item"
      ref={(node) => {
        if (sub) sub.triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      aria-haspopup="menu"
      className={menuItemClass("subtrigger", inset && "pl-8", className)}
      onSelect={(e) => {
        onSelect?.(e);
        e.preventDefault(); // keep the menu open — we drill in instead
        open();
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.key === "ArrowRight") {
          e.preventDefault();
          open();
        }
      }}
      {...props}
    >
      {children}
      <ChevronRight width={15} height={15} className="ml-auto text-muted-foreground" />
    </DropdownMenuPrimitive.Item>
  );
});
DropdownMenuSubTrigger.displayName = "DropdownMenuSubTrigger";

type SubContentProps = React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent> & {
  /** Text of the back row. Defaults to the SubTrigger's children. */
  backLabel?: React.ReactNode;
};

/**
 * Positioning props (sideOffset, alignOffset, collisionPadding, …) and
 * width classes are accepted for compatibility but ignored: the submenu
 * renders inside the parent container, at the parent's width.
 */
const DropdownMenuSubContent = React.forwardRef<HTMLDivElement, SubContentProps>(
  ({ children, backLabel, className }, ref) => {
    // Keep only the caller's padding (menus whose root Content is p-0 rely on
    // the submenu's own p-1); width/position classes don't apply in place.
    const padding = (className ?? "")
      .split(/\s+/)
      .filter((c) => /^p[xytblr]?-/.test(c))
      .join(" ");
    const drill = React.useContext(DrillCtx);
    const sub = React.useContext(SubCtx);
    const backRef = React.useRef<HTMLDivElement>(null);
    const idx = drill && sub ? drill.stack.indexOf(sub.id) : -1;
    const isTop = !!drill && idx >= 0 && idx === drill.stack.length - 1;

    React.useEffect(() => {
      if (!isTop || drill?.lastAction.current !== "push") return;
      const raf = requestAnimationFrame(() => backRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }, [isTop, drill]);

    if (!drill || !sub || idx < 0 || !drill.slot) return null;

    const back = () => {
      drill.pop();
      requestAnimationFrame(() => sub.triggerRef.current?.focus());
    };

    return createPortal(
      <div
        ref={ref}
        role="group"
        hidden={!isTop}
        className={cn(
          padding,
          isTop &&
            (drill.lastAction.current === "pop" ? "menu-drill-from-left" : "menu-drill-from-right"),
        )}
        onKeyDown={(e) => {
          if (isTop && e.key === "ArrowLeft") {
            e.preventDefault();
            e.stopPropagation();
            back();
          }
        }}
      >
        <DropdownMenuPrimitive.Item
          data-ui="menu-item"
          ref={backRef}
          className={menuItemClass("default", "font-medium")}
          onSelect={(e) => {
            e.preventDefault();
            back();
          }}
        >
          <ChevronLeft width={16} height={16} className="text-muted-foreground" aria-hidden />
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
            {backLabel ?? sub.labelRef.current ?? "Back"}
          </span>
        </DropdownMenuPrimitive.Item>
        <DropdownMenuPrimitive.Separator className="menu-divider" />
        {children}
      </div>,
      drill.slot,
    );
  },
);
DropdownMenuSubContent.displayName = "DropdownMenuSubContent";

const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content> & {
    /** Set false when the menu supplies its own ScrollArea (avoids a double scrollbar). */
    scrollable?: boolean;
  }
>(({ className, sideOffset = 8, scrollable = true, children, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      data-ui="dropdown"
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "elevated-float z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[8rem] overflow-hidden data-[state=open]:duration-200 data-[state=closed]:duration-150",
        scrollable ? "p-0" : "p-2",
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-(--radix-dropdown-menu-content-transform-origin)",
        className,
      )}
      {...props}
    >
      {scrollable ? (
        <ScrollArea className="max-h-[inherit]" viewportClassName="max-h-[inherit] p-2">
          <DrillRoot>{children}</DrillRoot>
        </ScrollArea>
      ) : (
        <DrillRoot>{children}</DrillRoot>
      )}
    </DropdownMenuPrimitive.Content>
  </DropdownMenuPrimitive.Portal>
));
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
    /** Pro UI destructive row (rose text, rose-tinted hover). */
    variant?: "default" | "danger";
  }
>(({ className, inset, variant = "default", ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    data-ui="menu-item"
    ref={ref}
    className={menuItemClass(
      inset ? "inset" : "default",
      variant === "danger" && "menu-row-danger [&_svg.lucide]:!text-current",
      className,
    )}
    {...props}
  />
));
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    data-ui="menu-item"
    ref={ref}
    className={menuItemClass("indicator", className)}
    checked={checked}
    {...props}
  >
    <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <Check width={15} height={15} strokeWidth={2.4} className="h-[15px] w-[15px] text-brand" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.CheckboxItem>
));
DropdownMenuCheckboxItem.displayName = DropdownMenuPrimitive.CheckboxItem.displayName;

const DropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.RadioItem
    data-ui="menu-item"
    ref={ref}
    className={menuItemClass("indicator", className)}
    {...props}
  >
    <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <Circle width={8} height={8} className="h-2 w-2 fill-current text-brand" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.RadioItem>
));
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName;

const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
    inset?: boolean;
    /** Right-aligned count in the group header. */
    count?: React.ReactNode;
  }
>(({ className, inset, count, children, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn("menu-group-label", inset && "pl-8", className)}
    {...props}
  >
    <span>{children}</span>
    {count != null && <span className="font-mono text-[10.5px]">{count}</span>}
  </DropdownMenuPrimitive.Label>
));
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator ref={ref} className={cn("menu-divider", className)} {...props} />
));
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

const DropdownMenuShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => {
  return (
    <span
      className={cn("ml-auto font-mono text-[11.5px] text-muted-foreground", className)}
      {...props}
    />
  );
};
DropdownMenuShortcut.displayName = "DropdownMenuShortcut";

/**
 * Pro UI menu search box (38px, #eaeaea). Put it first inside a
 * DropdownMenuContent; typing does not steal Radix typeahead because key
 * events are stopped here.
 */
const DropdownMenuSearch = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { containerClassName?: string }
>(({ className, containerClassName, onKeyDown, ...props }, ref) => (
  <div
    className={cn("menu-search-box mb-2 flex h-[38px] items-center gap-2 px-3", containerClassName)}
  >
    <Search
      width={15}
      height={15}
      className="h-[15px] w-[15px] text-muted-foreground"
      aria-hidden
    />
    <input
      ref={ref}
      type="text"
      className={cn(
        "w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground",
        className,
      )}
      onKeyDown={(e) => {
        if (e.key !== "Escape" && e.key !== "ArrowDown" && e.key !== "ArrowUp") e.stopPropagation();
        onKeyDown?.(e);
      }}
      {...props}
    />
  </div>
));
DropdownMenuSearch.displayName = "DropdownMenuSearch";

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSearch,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
};

import * as React from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { NavOpenStoreContext, NavPathContext, useNavOpenStore } from "./nav-open-state";
import { hasActiveNavDescendant, isNavTargetActive } from "./nav-active";

export type NestedNavNode = {
  to?: string;
  label: string;
  icon?: LucideIcon;
  badge?: number;
  children?: NestedNavNode[];
  /** When true, `to` is an external URL and opens in a new tab. */
  external?: boolean;
  /** When true, active state requires an exact pathname match (no prefix). */
  exact?: boolean;
  /** Optional URL hash appended to `to` (e.g. "ai" for /settings#ai). */
  hash?: string;
  /** When true, also matches when the URL has no hash (default tab on the route). */
  defaultHash?: boolean;
  /** RBAC gate — when set, the item is hidden unless the current user has it. */
  permission?: string;
};

export function NestedNavGroup({
  children,
  pathPrefix,
}: {
  children: React.ReactNode;
  pathPrefix?: string;
}) {
  const parentStore = React.useContext(NavOpenStoreContext);
  const parentPath = React.useContext(NavPathContext);
  // The outermost group owns the persisted store; nested groups reuse it.
  const ownStore = useNavOpenStore();
  const store = parentStore ?? ownStore;
  const path = pathPrefix ? (parentPath ? `${parentPath}.${pathPrefix}` : pathPrefix) : parentPath;

  return (
    <NavOpenStoreContext.Provider value={store}>
      <NavPathContext.Provider value={path}>{children}</NavPathContext.Provider>
    </NavOpenStoreContext.Provider>
  );
}

/**
 * NestedNavItem — sidebar row supporting arbitrary depth via
 * Collapsible. Auto-opens whenever a descendant matches the URL.
 * When nested inside a <NestedNavGroup>, only one sibling stays open.
 */
export function NestedNavItem({
  node,
  depth = 0,
  collapsed = false,
  itemKey,
  touch = false,
  siblings = [],
  isLast = true,
}: {
  node: NestedNavNode;
  depth?: number;
  collapsed?: boolean;
  itemKey?: string;
  /** Larger, finger-friendly row heights for drawer/bottom-sheet usage. */
  touch?: boolean;
  siblings?: readonly NestedNavNode[];
  isLast?: boolean;
}) {
  const location = useLocation();
  const hasChildren = !!node.children?.length;
  // Honour `exact` and `hash` on every descendant so a group only opens for its own active route/tab.
  const activeDescendant = hasActiveNavDescendant(node, location.pathname, location.hash, siblings);
  const activeSelf = isNavTargetActive(node, location.pathname, location.hash, siblings);

  const key = itemKey ?? node.to ?? node.label;
  const parentPath = React.useContext(NavPathContext);
  const fullKey = parentPath ? `${parentPath}.${key}` : key;
  const store = React.useContext(NavOpenStoreContext);
  const [localOpen, setLocalOpen] = React.useState(activeDescendant);

  const open = store ? store.isOpen(fullKey) : localOpen;
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (store) store.setOpen(fullKey, next);
      else setLocalOpen(next);
    },
    [store, fullKey],
  );

  // Each level remembers its own open/closed state. We only auto-open the
  // section that owns the active route (when nothing was persisted for it) —
  // navigation never force-closes a section the user left open.
  const didInit = React.useRef(false);
  React.useEffect(() => {
    if (store && !store.hydrated) return;
    if (!didInit.current) {
      didInit.current = true;
      if (store?.hasStored) return;
      if (activeDescendant) setOpen(true);
      return;
    }
    if (activeDescendant && !open) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDescendant, location.pathname, location.hash, store?.hydrated]);

  const Icon = node.icon;
  const showIcon = depth === 0 && !!Icon;
  const isChild = depth > 0;
  // A child row that itself has children is a section label (e.g. "WhatsApp").
  const isCategory = isChild && hasChildren;
  const isLeaf = !hasChildren;

  const row = (
    <div
      data-nav-row
      data-active={activeSelf || undefined}
      className={cn(
        "group relative flex items-center rounded-[8px] transition-colors duration-150 text-base font-normal",
        depth === 0 &&
          "gap-3 px-3.5 text-sidebar-item font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground min-h-[38px]",
        isCategory &&
          "gap-2 pl-2 pr-1.5 font-normal text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        isCategory && (touch ? "h-9 text-xs rounded-[6px]" : "h-8 text-[13.5px] rounded-[6px]"),
        // Third-level sub-group label: slightly quieter than the category above.
        isCategory && depth > 1 && (touch ? "h-9 text-xs" : "h-8 text-sm"),
        isCategory && depth > 1 && "text-sidebar-foreground/80",
        isChild &&
          isLeaf &&
          "gap-2 pl-2 pr-1.5 text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        isChild &&
          isLeaf &&
          (touch ? "h-10 text-base rounded-[6px]" : "h-8 text-[13.5px] rounded-[6px]"),
        (activeSelf || (hasChildren && activeDescendant && !open)) &&
          "bg-sidebar-accent text-sidebar-accent-foreground",
        isCategory && activeDescendant && !open && "bg-transparent text-sidebar-accent-foreground",
        activeSelf && isChild && "font-normal !text-sidebar-accent-foreground",
      )}
    >
      {isChild && (
        <span
          aria-hidden="true"
          className={cn(
            "h-1 w-1 shrink-0 rounded-full transition-colors",
            isCategory
              ? activeDescendant
                ? "border border-accent bg-transparent"
                : "border border-sidebar-foreground/40 bg-transparent group-hover:border-sidebar-foreground/75"
              : activeSelf
                ? "bg-accent"
                : "bg-sidebar-foreground/25 group-hover:bg-sidebar-foreground/60",
          )}
        />
      )}
      {showIcon && Icon ? (
        <Icon
          className={cn(
            "shrink-0 opacity-50 group-hover:opacity-90 transition-transform duration-300",
            touch ? "h-[20px] w-[20px]" : "h-4.5 w-4.5",
          )}
          aria-hidden="true"
        />
      ) : null}
      {!collapsed && (
        <>
          <span className="flex-1 min-w-0 truncate">{node.label}</span>
          {typeof node.badge === "number" && node.badge > 0 && (
            <span className="min-w-[24px] h-5 px-1 shrink-0 grid place-items-center rounded-full bg-(--brand-soft) text-accent text-xs font-semibold leading-none border border-[var(--sidebar)] shadow">
              {node.badge > 99 ? "99+" : node.badge}
            </span>
          )}
          {hasChildren && (
            <ChevronRight
              className={cn(
                "shrink-0 transition-transform duration-200 opacity-50 group-hover:opacity-90",
                isCategory ? "h-3 w-3" : "h-3.5 w-3.5",
                open && "rotate-90 opacity-100",
              )}
              aria-hidden="true"
            />
          )}
        </>
      )}
    </div>
  );

  const linkWrap = (child: React.ReactNode) => {
    if (!node.to) return child;
    if (node.external) {
      return (
        <a href={node.to} target="_blank" rel="noopener noreferrer">
          {child}
        </a>
      );
    }
    return (
      <Link to={node.to} hash={node.hash}>
        {child}
      </Link>
    );
  };

  const wrapTreeBranch = (content: React.ReactNode) => {
    if (!isChild) return content;
    const stemColor = depth === 1 ? "bg-sidebar-border/80" : "bg-sidebar-border/65";
    const curveColor = depth === 1 ? "border-sidebar-border/80" : "border-sidebar-border/65";
    return (
      <div className="relative pl-3.5" data-nav-branch={depth}>
        {!isLast && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute bottom-[-2px] left-0 w-px",
              touch ? "top-[12px]" : "top-[10px]",
              stemColor,
            )}
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-0 left-0 w-2.5 rounded-bl-[7px] border-b border-l",
            touch ? (isLeaf ? "h-[20px]" : "h-[18px]") : "h-[16px]",
            curveColor,
          )}
        />
        {content}
      </div>
    );
  };

  if (!hasChildren) {
    return wrapTreeBranch(node.to ? linkWrap(row) : row);
  }

  return wrapTreeBranch(
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        {node.to ? (
          linkWrap(row)
        ) : (
          <button type="button" className="w-full text-left">
            {row}
          </button>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="collapsible-panel">
        <NestedNavGroup pathPrefix={key}>
          <div className={cn("relative mb-1 space-y-0.5", depth === 0 ? "ml-[28px]" : "ml-3")}>
            {node.children!.map((child, i) => {
              const childKey = (child.to ?? child.label) + i;
              return (
                <NestedNavItem
                  key={childKey}
                  node={child}
                  depth={depth + 1}
                  collapsed={collapsed}
                  itemKey={childKey}
                  touch={touch}
                  siblings={node.children}
                  isLast={i === node.children!.length - 1}
                />
              );
            })}
          </div>
        </NestedNavGroup>
      </CollapsibleContent>
    </Collapsible>,
  );
}

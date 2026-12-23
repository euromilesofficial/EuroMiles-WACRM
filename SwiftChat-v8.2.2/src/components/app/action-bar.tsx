import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectTrigger } from "@/components/ui/select";
import { Sheet, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { PermissionGate } from "./permission-gate";
import { useTranslation } from "react-i18next";

/**
 * Pages pass their own `<Button variant="..." size="...">` for header
 * actions — every variant/size/shape in use, pill included. The design
 * calls for one consistent look here (`light` variant, `xs` size), so a
 * direct `Button` child is cloned with those props forced, regardless of
 * what the page originally set. Height, padding and radius all come from
 * Button's own size scale — nothing is overridden here.
 * Anything that isn't literally our `Button` (an icon-only trigger, a
 * `Link`-wrapped button, …) passes through untouched.
 *
 * Shared by AppTopbar (`actions` prop), ActionBar and TopbarActions (portal)
 * so every way of getting a button into a page header renders identically.
 */
const ICON_BUTTON_SIZES = new Set(["icon", "iconXS", "iconSM", "iconMD", "iconLG"]);
const TRIGGER_WRAPPERS = new Set<unknown>([
  DropdownMenuTrigger,
  DialogTrigger,
  AlertDialogTrigger,
  PopoverTrigger,
  TooltipTrigger,
  SheetTrigger,
]);
const OVERLAY_ROOTS = new Set<unknown>([
  DropdownMenu,
  Dialog,
  AlertDialog,
  Popover,
  Tooltip,
  Sheet,
  Select,
]);
const TRANSPARENT_WRAPPERS = new Set<unknown>([Fragment, "div", "span", Link, PermissionGate]);
const PURE_FLEX_ROW_TOKEN =
  /^(?:flex|inline-flex|flex-row|flex-wrap|flex-nowrap|items-\S+|justify-\S+|gap-\S+|shrink-0)$/;

function hasTextContent(node: ReactNode): boolean {
  if (typeof node === "string") return node.trim().length > 0;
  if (typeof node === "number") return true;
  if (Array.isArray(node)) return node.some(hasTextContent);
  if (isValidElement(node)) {
    return hasTextContent((node.props as { children?: ReactNode }).children);
  }
  return false;
}

function mapNormalizedChildren(kids: ReactNode, fn: (child: ReactNode) => ReactNode): ReactNode {
  if (kids === null || kids === undefined || typeof kids === "boolean") return kids;
  if (Array.isArray(kids)) return Children.map(kids, fn);
  return fn(kids);
}

export function normalizeActionNode(node: ReactNode): ReactNode {
  if (!isValidElement(node)) return node;

  if (node.type === Button) {
    const {
      className: existingClassName,
      size,
      children,
    } = node.props as {
      className?: string;
      size?: string;
      children?: ReactNode;
    };
    const isIconButton =
      (typeof size === "string" && ICON_BUTTON_SIZES.has(size)) ||
      (Children.count(children) > 0 && !hasTextContent(children));
    return cloneElement(node as ReactElement<Record<string, unknown>>, {
      variant: "light",
      size: isIconButton ? "iconSM" : "sm",
      className: cn(existingClassName, "rounded-full", isIconButton ? "h-8 w-8 p-0" : "h-8"),
    });
  }

  if (node.type === SelectTrigger) {
    const existingClassName = (node.props as { className?: string }).className;
    return cloneElement(node as ReactElement<Record<string, unknown>>, {
      className: cn(existingClassName, "h-8 rounded-full px-3.5 text-xs font-medium"),
    });
  }

  const kids = (node.props as { children?: ReactNode }).children;

  if (TRIGGER_WRAPPERS.has(node.type)) {
    return cloneElement(
      node as ReactElement<Record<string, unknown>>,
      {},
      mapNormalizedChildren(kids, normalizeActionNode),
    );
  }

  if (OVERLAY_ROOTS.has(node.type)) {
    return cloneElement(
      node as ReactElement<Record<string, unknown>>,
      {},
      mapNormalizedChildren(kids, (child) => {
        if (!isValidElement(child)) return child;
        if (TRIGGER_WRAPPERS.has(child.type) || child.type === SelectTrigger) {
          return normalizeActionNode(child);
        }
        return child;
      }),
    );
  }

  if (TRANSPARENT_WRAPPERS.has(node.type)) {
    return cloneElement(
      node as ReactElement<Record<string, unknown>>,
      {},
      mapNormalizedChildren(kids, normalizeActionNode),
    );
  }

  // Fallback for single-child wrappers (e.g. custom link wrappers around a single Button).
  if (isValidElement(kids) && kids.type === Button) {
    return cloneElement(
      node as ReactElement<Record<string, unknown>>,
      {},
      normalizeActionNode(kids),
    );
  }

  return node;
}

function isPureFlexRowClass(className: string | undefined): boolean {
  const tokens = (className ?? "").trim().split(/\s+/).filter(Boolean);
  return (
    tokens.length > 0 &&
    (tokens.includes("flex") || tokens.includes("inline-flex")) &&
    tokens.every((t) => PURE_FLEX_ROW_TOKEN.test(t))
  );
}

function isNormalizableHeaderControl(node: ReactNode): boolean {
  if (!isValidElement(node)) return false;
  return node.type === Button || node.type === Link || OVERLAY_ROOTS.has(node.type);
}

/**
 * Pages hand actions as JSX, usually `<>{btn1}{btn2}</>` — a single
 * Fragment element, not an array — so a plain child count would always
 * see "1 child". Unwrapping Fragments recursively gets back the real,
 * per-button list.
 */
function isLayoutOnlyButtonRow(node: ReactNode): boolean {
  if (!isValidElement(node) || node.type !== "div") return false;
  const { className, children, ...rest } = node.props as {
    className?: string;
    children?: ReactNode;
    [k: string]: unknown;
  };
  if (Object.keys(rest).length > 0 || !isPureFlexRowClass(className)) return false;
  const kids = flattenActionNodes(children);
  return (
    kids.length > 0 && kids.length <= MAX_INLINE_ROW && kids.every(isNormalizableHeaderControl)
  );
}

const MAX_INLINE_ROW = 3;

export function flattenActionNodes(node: ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  Children.forEach(node, (child) => {
    if (child === null || child === undefined || child === false) return;
    if (isValidElement(child) && child.type === Fragment) {
      out.push(...flattenActionNodes((child.props as { children?: ReactNode }).children));
    } else if (isLayoutOnlyButtonRow(child)) {
      // A bare <div className="flex gap-2"> wrapping a few Buttons is only layout:
      // unwrap it so those buttons get the same header-button styling as the rest.
      out.push(...flattenActionNodes((child.props as { children?: ReactNode }).children));
    } else {
      out.push(child);
    }
  });
  return out;
}

type Props = {
  /** Buttons kept inline, right-aligned. Only the first `maxVisible` are shown inline. */
  primary: ReactNode[];
  /** Extra actions always collapsed into the overflow menu — render as <DropdownMenuItem>. */
  overflow?: ReactNode[];
  /** How many `primary` actions stay inline before the rest spill into the overflow menu. */
  maxVisible?: number;
};

/**
 * Right-aligned action row for page headers: keeps at most `maxVisible` buttons
 * inline and collapses everything past that (plus any explicit `overflow` items)
 * into a single "More actions" dropdown, so headers never sprawl past two buttons.
 */
export function ActionBar({ primary, overflow, maxVisible = 3 }: Props) {
  const { t } = useTranslation("features");
  const visible = primary.slice(0, maxVisible);
  const extra = [...primary.slice(maxVisible), ...(overflow ?? [])];

  return (
    <div className="flex items-center justify-end gap-1.5">
      {visible.map((node, i) => (
        <Fragment key={i}>{normalizeActionNode(node)}</Fragment>
      ))}
      {extra.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="light" size="iconSM" aria-label={t("actionBar.moreActions")}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[200px]">
            {extra}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

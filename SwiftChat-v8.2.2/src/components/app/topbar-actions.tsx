import { Fragment, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLayout } from "@/shared/contexts/layout-context";
import { flattenActionNodes, normalizeActionNode } from "./action-bar";

/**
 * Portals `children` into the current page's AppTopbar actions slot.
 *
 * Use this from a component rendered deep in the page body (e.g. a panel
 * reused across several routes, each with its own AppTopbar) instead of
 * rendering a disconnected toolbar row — the buttons then appear right
 * where every other page's header actions do, not floating below it.
 *
 * Renders nothing until the host page's AppTopbar has mounted and published
 * its slot node.
 */
export function TopbarActions({ children }: { children: ReactNode }) {
  const { topbarActionsNode } = useLayout();
  if (!topbarActionsNode) return null;
  // Same normalization as AppTopbar's `actions` prop and ActionBar, so a
  // portaled button looks identical to one passed the normal way.
  return createPortal(
    flattenActionNodes(children).map((node, i) => (
      <Fragment key={i}>{normalizeActionNode(node)}</Fragment>
    )),
    topbarActionsNode,
  );
}

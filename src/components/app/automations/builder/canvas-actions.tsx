import * as React from "react";

/**
 * The two canvas affordances that need the builder's state: §15.6's trailing add
 * tile and §14's hover "+" on an edge.
 *
 * They are provided through context rather than through node `data`, because
 * `data` is the persisted graph shape — putting a function in it would leak a
 * callback into `toReactFlow`'s output and, eventually, into a save.
 *
 * Both are optional: rendered outside a builder (as the component tests do), the
 * tile and the "+" still appear and simply do nothing, which is honest — the
 * affordance is visible, the wiring is the builder's.
 */
export type CanvasAddTarget = { nodeId: string; handle: string | null };

export type CanvasActions = {
  requestAdd?: (target: CanvasAddTarget) => void;
  requestInsertOnEdge?: (edgeId: string) => void;
};

export const CanvasActionsContext = React.createContext<CanvasActions>({});

export function useCanvasActions(): CanvasActions {
  return React.useContext(CanvasActionsContext);
}

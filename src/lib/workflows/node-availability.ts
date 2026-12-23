/**
 * Which registered nodes the engine can actually execute.
 *
 * The palette is generated from `NODE_REGISTRY` (good: it cannot lag behind the
 * registry). But the registry is not the engine: eight types were registered,
 * offered for drag-and-drop, and one of them actively suggested by the quick-add
 * picker, while `executeNode` had no case for them and threw
 * `"…is not supported yet"` — so a user could build a graph, publish it, and
 * only discover at run time that the step never worked.
 *
 * A node now says so itself with `implemented: false`. This module is the one
 * place that answers "can I use this?", so the palette, the quick-add picker and
 * `validateGraph` all agree.
 *
 * `tests/unit/workflow-node-handlers.test.ts` scans the engine source and fails
 * if a type claims to be implemented without a handler, so the two lists cannot
 * drift again without a red test.
 */
import { NODE_REGISTRY, type NodeDefinition } from "./node-registry";

/** True when the engine has an implementation for this node definition. */
export function isNodeImplemented(def: Pick<NodeDefinition, "implemented">): boolean {
  return def.implemented !== false;
}

/** Nodes the palette may offer as usable. */
export function availableNodes(): NodeDefinition[] {
  return NODE_REGISTRY.filter(isNodeImplemented);
}

/** Nodes that are registered (so saved graphs render) but not runnable. */
export function unavailableNodes(): NodeDefinition[] {
  return NODE_REGISTRY.filter((d) => !isNodeImplemented(d));
}

/** Types the palette must not offer. */
export function unavailableNodeTypes(): string[] {
  return unavailableNodes().map((d) => d.type);
}

/** The reason shown on hover / in validation for an unavailable node. */
export const UNAVAILABLE_NODE_MESSAGE =
  "No engine implementation yet — a run would fail at this step.";

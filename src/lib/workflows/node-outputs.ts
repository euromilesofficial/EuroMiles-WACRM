/**
 * Where a node's output lives in the variable bag.
 *
 * The engine used to do `variables[node.id] = output`, which is fine until a
 * node is called `trigger`, `contact` or `deal`: the output then overwrites the
 * namespace of the same name and every `{{trigger.contact_id}}` later in the
 * graph reads the wrong thing. That is a silent data bug — the run succeeds,
 * the wrong values flow through, and the run snapshot recorded at park time
 * keeps the corruption for the whole lifetime of a suspended run.
 *
 * Rules:
 *   - A node whose id is NOT a reserved name keeps working exactly as before
 *     (`{{order_lookup.total}}`), so existing graphs are untouched.
 *   - A node whose id IS reserved is stored under `nodes.<id>` instead
 *     (`{{nodes.trigger.total}}`), leaving the reserved namespace intact.
 *   - `nodes.<id>` is populated for *every* node, so a graph that is later
 *     re-pointed at the namespaced path behaves consistently.
 *
 * Pure and dependency-free: unit-tested without a database, and shared with
 * `validateGraph` so the builder can warn before publishing.
 */

/**
 * Keys the engine owns in the variable bag. Writing a node output to one of
 * these would shadow engine state:
 *   trigger  — the trigger payload                      contact/deal — resolved context
 *   actor    — who started the run                      resume   — the resume payload
 *   __wait   — the internal wait scope (double underscore on purpose)
 *   nodes    — this module's namespace
 *   vars/env — workspace-scoped variable bags
 */
export const RESERVED_VARIABLE_KEYS = [
  "trigger",
  "contact",
  "deal",
  "actor",
  "resume",
  "__wait",
  "nodes",
  "vars",
  "env",
] as const;

export type ReservedVariableKey = (typeof RESERVED_VARIABLE_KEYS)[number];

const RESERVED = new Set<string>(RESERVED_VARIABLE_KEYS);

export function isReservedVariableKey(key: string): boolean {
  return RESERVED.has(String(key ?? ""));
}

export type NodeOutputWrite = {
  /** Reference path the output is addressable at, e.g. `order_lookup` or `nodes.trigger`. */
  path: string;
  /** True when the node id was reserved and the output went to `nodes.<id>`. */
  shadowed: boolean;
};

/**
 * Writes `output` into `variables` under the correct key and returns where it
 * landed. Mutates `variables` in place (the engine threads one bag through the
 * whole run) and is safe to call with any node id.
 */
export function assignNodeOutput(
  variables: Record<string, unknown>,
  nodeId: string,
  output: unknown,
): NodeOutputWrite {
  const id = String(nodeId ?? "").trim();
  const bag = (variables.nodes && typeof variables.nodes === "object" && !Array.isArray(variables.nodes)
    ? variables.nodes
    : (variables.nodes = {})) as Record<string, unknown>;

  if (!id) {
    // Nothing to address it by; keep the bag honest rather than writing `""`.
    return { path: "nodes", shadowed: false };
  }

  bag[id] = output ?? null;
  if (isReservedVariableKey(id)) {
    return { path: `nodes.${id}`, shadowed: true };
  }

  variables[id] = output ?? null;
  return { path: id, shadowed: false };
}

/** Reads a node output back out, preferring the flat key then the namespace. */
export function readNodeOutput(
  variables: Record<string, unknown>,
  nodeId: string,
): unknown {
  const id = String(nodeId ?? "").trim();
  if (!id) return undefined;
  if (!isReservedVariableKey(id) && id in variables) return variables[id];
  const bag = variables.nodes;
  if (bag && typeof bag === "object" && !Array.isArray(bag)) {
    return (bag as Record<string, unknown>)[id];
  }
  return undefined;
}

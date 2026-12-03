import { describe, expect, it } from "vitest";
import {
  RESERVED_VARIABLE_KEYS,
  assignNodeOutput,
  isReservedVariableKey,
  readNodeOutput,
} from "@/lib/workflows/node-outputs";

/**
 * The engine used to do `variables[node.id] = output`. A node whose id happened
 * to be `trigger`, `contact` or `deal` (possible on an imported graph — the
 * builder only ever generates `n_<rand>` ids) then overwrote the run's trigger
 * payload, and the corruption persisted in every snapshot for the life of a
 * parked run. These tests pin the replacement behaviour.
 */
describe("isReservedVariableKey", () => {
  it("covers the engine's own variable namespaces", () => {
    expect(RESERVED_VARIABLE_KEYS).toEqual(
      expect.arrayContaining(["trigger", "contact", "deal", "actor", "resume", "__wait", "nodes", "vars", "env"]),
    );
    for (const key of RESERVED_VARIABLE_KEYS) expect(isReservedVariableKey(key)).toBe(true);
    expect(isReservedVariableKey("contact")).toBe(true);
    expect(isReservedVariableKey("n_abc123")).toBe(false);
    expect(isReservedVariableKey("")).toBe(false);
  });
});

describe("assignNodeOutput", () => {
  it("keeps writing the flat key for an ordinary node id (backwards compatible)", () => {
    const variables: Record<string, unknown> = {};
    const write = assignNodeOutput(variables, "n_abc123", { ok: true });

    expect(write).toEqual({ path: "n_abc123", shadowed: false });
    expect(variables.n_abc123).toEqual({ ok: true });
    // Every node also lands under `nodes.<id>` so new graphs have a stable path.
    expect((variables.nodes as Record<string, unknown>).n_abc123).toEqual({ ok: true });
  });

  it("never shadows a reserved variable; the output only goes to nodes.<id>", () => {
    const trigger = { message: { text: "hello" } };
    const variables: Record<string, unknown> = { trigger };
    const write = assignNodeOutput(variables, "trigger", { summary: "x" });

    expect(write).toEqual({ path: "nodes.trigger", shadowed: true });
    expect(variables.trigger).toBe(trigger);
    expect((variables.nodes as Record<string, unknown>).trigger).toEqual({ summary: "x" });
  });

  it("protects every reserved key, not just trigger/contact/deal", () => {
    // `nodes` is the namespace itself, so it is covered by its own test below.
    for (const key of RESERVED_VARIABLE_KEYS.filter((k) => k !== "nodes")) {
      const variables: Record<string, unknown> = { [key]: { original: true } };
      const write = assignNodeOutput(variables, key, { output: 1 });
      expect(write.shadowed).toBe(true);
      expect(write.path).toBe(`nodes.${key}`);
      expect(variables[key]).toEqual({ original: true });
    }
  });

  it("writes nothing for an empty node id (no empty-string key, no shadowing)", () => {
    const variables: Record<string, unknown> = {};
    const write = assignNodeOutput(variables, "", { output: 1 });
    expect(write).toEqual({ path: "nodes", shadowed: false });
    expect(Object.keys(variables)).toEqual(["nodes"]);
    expect(variables["" as string]).toBeUndefined();
    // Whitespace-only ids are treated the same way.
    expect(assignNodeOutput({}, "   ", 1)).toEqual({ path: "nodes", shadowed: false });
  });

  it("normalises a null/undefined output to null rather than dropping the key", () => {
    const variables: Record<string, unknown> = {};
    assignNodeOutput(variables, "n_null", null);
    expect(variables.n_null).toBeNull();
    expect((variables.nodes as Record<string, unknown>).n_null).toBeNull();

    // `undefined` would make `{{nodes.id}}` indistinguishable from "not run yet",
    // so it is stored as null and the key still exists.
    const other: Record<string, unknown> = {};
    assignNodeOutput(other, "n_undef", undefined);
    expect(other.n_undef).toBeNull();
    expect("n_undef" in other).toBe(true);
    expect((other.nodes as Record<string, unknown>).n_undef).toBeNull();
  });

  it("a node called \"nodes\" nests under the namespace instead of replacing it", () => {
    const variables: Record<string, unknown> = { nodes: { other: { kept: true } } };
    const write = assignNodeOutput(variables, "nodes", { output: 1 });
    expect(write).toEqual({ path: "nodes.nodes", shadowed: true });
    expect((variables.nodes as Record<string, unknown>).other).toEqual({ kept: true });
    expect((variables.nodes as Record<string, unknown>).nodes).toEqual({ output: 1 });
  });

  it("keeps nodes.<id> in sync with the flat key when a node runs twice", () => {
    const variables: Record<string, unknown> = {};
    assignNodeOutput(variables, "n_loop", { attempt: 1 });
    assignNodeOutput(variables, "n_loop", { attempt: 2 });
    expect(variables.n_loop).toEqual({ attempt: 2 });
    expect((variables.nodes as Record<string, unknown>).n_loop).toEqual({ attempt: 2 });
  });

  it("does not clobber an existing nodes map", () => {
    const variables: Record<string, unknown> = { nodes: { other: { kept: true } } };
    assignNodeOutput(variables, "n_new", { value: 1 });
    expect(variables.nodes).toEqual({ other: { kept: true }, n_new: { value: 1 } });
  });
});

describe("readNodeOutput", () => {
  it("prefers the flat key for ordinary ids and always uses nodes.<id> for reserved ones", () => {
    // Flat first, so a graph that has always referenced `{{n_a.x}}` keeps
    // reading what it always did.
    expect(readNodeOutput({ nodes: { n_a: { via: "nodes" } }, n_a: { via: "flat" } }, "n_a")).toEqual({
      via: "flat",
    });
    expect(readNodeOutput({ n_a: { via: "flat" } }, "n_a")).toEqual({ via: "flat" });
    // A reserved id can only ever be addressed through the namespace.
    expect(readNodeOutput({ trigger: { via: "trigger" }, nodes: { trigger: { via: "nodes" } } }, "trigger")).toEqual({
      via: "nodes",
    });
    expect(readNodeOutput({}, "n_a")).toBeUndefined();
    expect(readNodeOutput({ nodes: "not-an-object" } as never, "n_a")).toBeUndefined();
    expect(readNodeOutput({}, "")).toBeUndefined();
  });
});

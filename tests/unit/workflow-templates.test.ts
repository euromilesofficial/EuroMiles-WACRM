import { describe, expect, it } from "vitest";
import { WORKFLOW_TEMPLATES } from "@/lib/workflows/templates";
import { validateGraph } from "@/lib/workflows/validation";
import { isNodeImplemented } from "@/lib/workflows/node-availability";
import { NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";

/**
 * Templates are the fastest way into the builder, so a broken one is worse than
 * no template: the user starts from it, hits Publish, and is told their brand
 * new flow is invalid. These assertions hold every shipped template to the same
 * bar the publish button does.
 */
describe("shipped workflow templates", () => {
  it("has unique ids and names", () => {
    const ids = WORKFLOW_TEMPLATES.map((tpl) => tpl.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = WORKFLOW_TEMPLATES.map((tpl) => tpl.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(WORKFLOW_TEMPLATES.map((tpl) => [tpl.id, tpl] as const))(
    "%s validates with no errors",
    (_id, tpl) => {
      const errors = validateGraph(tpl.graph).filter((issue) => issue.level === "error");
      expect(errors.map((e) => e.message)).toEqual([]);
    },
  );

  it.each(WORKFLOW_TEMPLATES.map((tpl) => [tpl.id, tpl] as const))(
    "%s only uses nodes the engine can run",
    (_id, tpl) => {
      for (const node of tpl.graph.nodes) {
        const def = NODE_REGISTRY_BY_TYPE[node.type];
        expect(def, `${node.type} must be registered`).toBeTruthy();
        expect(isNodeImplemented(def), `${node.type} must be implemented`).toBe(true);
      }
    },
  );

  it.each(WORKFLOW_TEMPLATES.map((tpl) => [tpl.id, tpl] as const))(
    "%s has edges that point at nodes it contains, and unique node ids",
    (_id, tpl) => {
      const ids = new Set(tpl.graph.nodes.map((n) => n.id));
      expect(ids.size).toBe(tpl.graph.nodes.length);
      for (const edge of tpl.graph.edges) {
        expect(ids.has(edge.source), `edge ${edge.id} source`).toBe(true);
        expect(ids.has(edge.target), `edge ${edge.id} target`).toBe(true);
      }
      // Every template starts a run except the deliberately empty starter.
      if (tpl.graph.nodes.length === 0) return;
      expect(tpl.graph.nodes.some((n) => n.type.startsWith("trigger."))).toBe(true);
    },
  );
});

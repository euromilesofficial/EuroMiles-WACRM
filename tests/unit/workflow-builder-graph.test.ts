import { describe, expect, it } from "vitest";
import {
  WF_NODE_TYPE,
  branchForHandle,
  normaliseRunStatus,
  runStatusMap,
  fromFlowGraph,
  handleIdForBranch,
  newEdgeId,
  toFlowGraph,
} from "@/lib/workflows/builder-graph";
import type { WorkflowGraph } from "@/lib/workflows/types";

const graph: WorkflowGraph = {
  nodes: [
    { id: "t", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
    { id: "if", type: "logic.if", position: { x: 200, y: 0 }, config: { left: "{{trigger.x}}" } },
    { id: "yes", type: "logic.set_variable", position: { x: 400, y: -80 }, config: { name: "a" }, label: "Yes path" },
    { id: "no", type: "logic.set_variable", position: { x: 400, y: 80 }, config: { name: "b" } },
  ],
  edges: [
    { id: "e1", source: "t", target: "if" },
    { id: "e2", source: "if", target: "yes", branch: "true" },
    { id: "e3", source: "if", target: "no", branch: "false" },
  ],
};

describe("handleIdForBranch / branchForHandle", () => {
  it("round-trips a branch", () => {
    expect(handleIdForBranch("true")).toBe("true");
    expect(branchForHandle("true")).toBe("true");
  });

  it("maps empty and undefined to null/undefined", () => {
    expect(handleIdForBranch(undefined)).toBeNull();
    expect(handleIdForBranch("  ")).toBeNull();
    expect(branchForHandle(null)).toBeUndefined();
    expect(branchForHandle("")).toBeUndefined();
  });
});

describe("toFlowGraph", () => {
  it("puts the branch on the source handle and the label", () => {
    const { edges } = toFlowGraph(graph);
    const trueEdge = edges.find((e) => e.id === "e2");
    expect(trueEdge?.sourceHandle).toBe("true");
    expect(trueEdge?.label).toBe("true");
    // An unlabelled edge keeps a null handle: it uses the plain output.
    expect(edges.find((e) => e.id === "e1")?.sourceHandle).toBeNull();
  });

  it("marks invalid nodes and keeps config/label", () => {
    const { nodes } = toFlowGraph(graph, new Set(["if"]));
    expect(nodes.every((n) => n.type === WF_NODE_TYPE)).toBe(true);
    expect(nodes.find((n) => n.id === "if")?.data.hasError).toBe(true);
    expect(nodes.find((n) => n.id === "yes")?.data.label).toBe("Yes path");
    expect(nodes.find((n) => n.id === "if")?.data.config).toEqual({ left: "{{trigger.x}}" });
  });

  it("tolerates an empty or malformed graph", () => {
    expect(toFlowGraph({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
    const malformed = toFlowGraph({
      nodes: [{ id: "x", type: "logic.if", position: { x: 0, y: 0 }, config: undefined as never }],
      edges: [],
    });
    expect(malformed.nodes[0].data.config).toEqual({});
  });
});

describe("fromFlowGraph", () => {
  it("round-trips a graph without changing it", () => {
    const { nodes, edges } = toFlowGraph(graph);
    expect(fromFlowGraph(nodes, edges)).toEqual(graph);
  });

  it("writes the branch from the source handle", () => {
    const { nodes, edges } = toFlowGraph(graph);
    const rewired = edges.map((e) =>
      e.id === "e2" ? { ...e, sourceHandle: "false", label: "false" } : e,
    );
    const back = fromFlowGraph(nodes, rewired);
    expect(back.edges.find((e) => e.id === "e2")?.branch).toBe("false");
  });

  it("falls back to data.branch for edges made before handles existed", () => {
    const back = fromFlowGraph(
      [{ id: "a", type: WF_NODE_TYPE, position: { x: 0, y: 0 }, data: { type: "logic.if", config: {} } }],
      [
        {
          id: "e_legacy",
          source: "a",
          target: "b",
          sourceHandle: null,
          data: { branch: "true" },
        } as never,
      ],
    );
    expect(back.edges[0].branch).toBe("true");
  });

  it("omits branch and label rather than writing empty strings", () => {
    const back = fromFlowGraph(
      [
        {
          id: "a",
          type: WF_NODE_TYPE,
          position: { x: 0, y: 0 },
          data: { type: "trigger.contact.created", config: {}, label: "" },
        },
      ],
      [],
    );
    expect(back.nodes[0]).toEqual({
      id: "a",
      type: "trigger.contact.created",
      position: { x: 0, y: 0 },
      config: {},
    });
    expect("label" in back.nodes[0]).toBe(false);
  });

  it("rounds positions and defaults them", () => {
    const back = fromFlowGraph(
      [
        {
          id: "a",
          type: WF_NODE_TYPE,
          position: { x: 10.6, y: -3.2 },
          data: { type: "logic.if", config: {} },
        },
      ],
      [],
    );
    expect(back.nodes[0].position).toEqual({ x: 11, y: -3 });
  });
});

describe("runStatusMap", () => {
  it("collapses steps into one status per node", () => {
    expect(
      runStatusMap([
        { node_id: "a", status: "success" },
        { node_id: "b", status: "skipped" },
        { node_id: "c", status: "failed" },
      ]),
    ).toEqual({ a: "success", b: "skipped", c: "failed" });
  });

  it("keeps the last status for a node that ran twice, and folds pending into running", () => {
    expect(
      runStatusMap([
        { node_id: "a", status: "failed" },
        { node_id: "a", status: "success" },
        { node_id: "b", status: "pending" },
      ]),
    ).toEqual({ a: "success", b: "running" });
  });

  it("ignores rows without a node id or with an unknown status", () => {
    expect(runStatusMap([{ node_id: "", status: "success" }, { node_id: "x", status: "weird" }])).toEqual({});
    expect(runStatusMap(null)).toEqual({});
    expect(runStatusMap(undefined)).toEqual({});
  });

  it("maps only the statuses the canvas knows", () => {
    expect(normaliseRunStatus("success")).toBe("success");
    expect(normaliseRunStatus("skipped")).toBe("skipped");
    expect(normaliseRunStatus("running")).toBe("running");
    expect(normaliseRunStatus("queued")).toBeUndefined();
  });
});

describe("toFlowGraph run statuses", () => {
  it("attaches a status only to the nodes that have one", () => {
    const { nodes } = toFlowGraph(graph, new Set(), { if: "success", yes: "skipped" });
    expect(nodes.find((n) => n.id === "if")?.data.runStatus).toBe("success");
    expect(nodes.find((n) => n.id === "yes")?.data.runStatus).toBe("skipped");
    expect("runStatus" in (nodes.find((n) => n.id === "no")?.data ?? {})).toBe(false);
  });
});

describe("newEdgeId", () => {
  it("is deterministic and distinguishes branches", () => {
    expect(newEdgeId("a", "b")).toBe("e_a_b");
    expect(newEdgeId("a", "b", "true")).toBe("e_a_true_b");
    expect(newEdgeId("a", "b", "true")).toBe(newEdgeId("a", "b", "true"));
    expect(newEdgeId("a", "b", "true")).not.toBe(newEdgeId("a", "b", "false"));
  });
});

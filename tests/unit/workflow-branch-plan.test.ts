import { describe, expect, it } from "vitest";
import { branchOf, createBranchTracker, edgeIsLive } from "@/lib/workflows/branch-plan";
import type { WorkflowEdge, WorkflowNode } from "@/lib/workflows/types";

const node = (id: string, type = "logic.set_variable"): WorkflowNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  config: {},
});

const edge = (source: string, target: string, branch?: string): WorkflowEdge => ({
  id: `e_${source}_${target}_${branch ?? "none"}`,
  source,
  target,
  ...(branch ? { branch } : {}),
});

/** Runs a graph the way the engine does: BFS order, one pass, decisions on the way. */
function run(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  outputs: Record<string, unknown>,
) {
  const tracker = createBranchTracker({
    edges,
    isTrigger: (n) => n.type.startsWith("trigger."),
    outputOf: (id) => outputs[id],
  });
  const decisions = nodes.map((n) => ({ id: n.id, ...tracker.visit(n) }));
  return { tracker, decisions, ran: (id: string) => tracker.ran(id) };
}

describe("branchOf", () => {
  it("reads a string branch and ignores everything else", () => {
    expect(branchOf({ branch: "true" })).toBe("true");
    expect(branchOf({ branch: " true " })).toBe("true");
    expect(branchOf({ branch: 42 })).toBe("42");
    expect(branchOf({})).toBeNull();
    expect(branchOf({ branch: "" })).toBeNull();
    expect(branchOf(null)).toBeNull();
    expect(branchOf("true")).toBeNull();
    expect(branchOf(["true"])).toBeNull();
  });
});

describe("edgeIsLive", () => {
  it("is live from a node that does not route by branch", () => {
    expect(
      edgeIsLive({ edge: edge("a", "b"), output: {}, sourceHasBranches: false }),
    ).toBe(true);
  });

  it("matches the produced branch when the source routes", () => {
    const output = { branch: "true" };
    expect(
      edgeIsLive({ edge: edge("a", "b", "true"), output, sourceHasBranches: true }),
    ).toBe(true);
    expect(
      edgeIsLive({ edge: edge("a", "b", "false"), output, sourceHasBranches: true }),
    ).toBe(false);
  });

  it("does not follow an unlabelled edge out of a branching node", () => {
    expect(
      edgeIsLive({ edge: edge("a", "b"), output: { branch: "true" }, sourceHasBranches: true }),
    ).toBe(false);
  });

  it("falls back to running every edge when no branch was produced", () => {
    // A dry run, an older node, or a node that failed to route: dropping the
    // edges would silently skip real work, so everything stays live.
    expect(
      edgeIsLive({ edge: edge("a", "b", "true"), output: {}, sourceHasBranches: true }),
    ).toBe(true);
    expect(
      edgeIsLive({ edge: edge("a", "b"), output: undefined, sourceHasBranches: true }),
    ).toBe(true);
  });
});

describe("createBranchTracker", () => {
  it("runs only the branch the condition took", () => {
    const nodes = [
      node("t", "trigger.contact.created"),
      node("if"),
      node("yes"),
      node("no"),
    ];
    const edges = [edge("t", "if"), edge("if", "yes", "true"), edge("if", "no", "false")];

    const trueRun = run(nodes, edges, { if: { branch: "true" } });
    expect(trueRun.ran("t")).toBe(true);
    expect(trueRun.ran("if")).toBe(true);
    expect(trueRun.ran("yes")).toBe(true);
    expect(trueRun.ran("no")).toBe(false);
    expect(trueRun.decisions.find((d) => d.id === "no")).toMatchObject({
      run: false,
      skippedBy: "if",
      takenBranch: "true",
    });

    const falseRun = run(nodes, edges, { if: { branch: "false" } });
    expect(falseRun.ran("yes")).toBe(false);
    expect(falseRun.ran("no")).toBe(true);
  });

  it("keeps the old behaviour for graphs whose edges carry no branches", () => {
    const nodes = [node("t", "trigger.contact.created"), node("if"), node("a"), node("b")];
    const edges = [edge("t", "if"), edge("if", "a"), edge("if", "b")];
    // No edge is labelled, so nothing routes by branch even though `if` emits one.
    const result = run(nodes, edges, { if: { branch: "true" } });
    expect(result.ran("a")).toBe(true);
    expect(result.ran("b")).toBe(true);
  });

  it("propagates a skip through the whole subtree", () => {
    const nodes = [
      node("t", "trigger.contact.created"),
      node("if"),
      node("yes"),
      node("yes2"),
      node("no"),
      node("no2"),
    ];
    const edges = [
      edge("t", "if"),
      edge("if", "yes", "true"),
      edge("if", "no", "false"),
      edge("yes", "yes2"),
      edge("no", "no2"),
    ];
    const result = run(nodes, edges, { if: { branch: "true" } });
    expect(result.ran("yes2")).toBe(true);
    expect(result.ran("no2")).toBe(false);
  });

  it("runs a node reached through either branch when it is on both", () => {
    const nodes = [node("t", "trigger.contact.created"), node("if"), node("join")];
    const edges = [edge("t", "if"), edge("if", "join", "true"), edge("if", "join", "false")];
    for (const branch of ["true", "false"]) {
      const result = run(nodes, edges, { if: { branch } });
      expect(result.ran("join")).toBe(true);
    }
  });

  it("chains two routers", () => {
    const nodes = [
      node("t", "trigger.contact.created"),
      node("if1"),
      node("if2"),
      node("a"),
      node("b"),
      node("c"),
    ];
    const edges = [
      edge("t", "if1"),
      edge("if1", "if2", "true"),
      edge("if1", "c", "false"),
      edge("if2", "a", "true"),
      edge("if2", "b", "false"),
    ];
    const result = run(nodes, edges, { if1: { branch: "true" }, if2: { branch: "false" } });
    expect(result.ran("if2")).toBe(true);
    expect(result.ran("a")).toBe(false);
    expect(result.ran("b")).toBe(true);
    expect(result.ran("c")).toBe(false);
  });

  it("treats a trigger as always running and is idempotent per node", () => {
    const tracker = createBranchTracker({
      edges: [],
      isTrigger: (n) => n.type.startsWith("trigger."),
      outputOf: () => undefined,
    });
    const trigger = node("t", "trigger.contact.created");
    expect(tracker.visit(trigger)).toEqual({ run: true });
    expect(tracker.visit(trigger)).toEqual({ run: true });
    // Unknown nodes never ran.
    expect(tracker.ran("nope")).toBe(false);
  });

  it("decides a cycle without recursing forever", () => {
    const nodes = [node("t", "trigger.contact.created"), node("loop"), node("after")];
    const edges = [edge("t", "loop"), edge("loop", "loop"), edge("loop", "after")];
    const result = run(nodes, edges, { loop: { branch: "again" } });
    expect(result.ran("loop")).toBe(true);
    expect(result.ran("after")).toBe(true);
  });

  it("skips a node whose only source was skipped", () => {
    const nodes = [node("t", "trigger.contact.created"), node("if"), node("no"), node("downstream")];
    const edges = [edge("t", "if"), edge("if", "no", "false"), edge("no", "downstream")];
    const result = run(nodes, edges, { if: { branch: "true" } });
    expect(result.ran("no")).toBe(false);
    expect(result.ran("downstream")).toBe(false);
  });
});

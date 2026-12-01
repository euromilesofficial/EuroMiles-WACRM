import { describe, expect, it } from "vitest";
import { validateGraph } from "@/lib/workflows/validation";
import type { WorkflowGraph } from "@/lib/workflows/types";

const n = (id: string, type: string, config: Record<string, unknown> = {}) => ({
  id,
  type,
  position: { x: 0, y: 0 },
  config,
});
/** Nodes that satisfy their required fields, so branch rules are what is tested. */
const IF = (id = "if") => n(id, "logic.if", { expression: "{{contact.tags}} contains 'vip'" });
const SETVAR = (id: string) => n(id, "logic.set_variable", { name: id, value: "1" });

const e = (source: string, target: string, branch?: string) => ({
  id: `e_${source}_${target}_${branch ?? "none"}`,
  source,
  target,
  ...(branch ? { branch } : {}),
});

const messages = (graph: WorkflowGraph) => validateGraph(graph).map((i) => i.message);
const errors = (graph: WorkflowGraph) =>
  validateGraph(graph).filter((i) => i.level === "error").map((i) => i.message);

describe("validateGraph — structure", () => {
  it("requires a trigger", () => {
    expect(errors({ nodes: [SETVAR("a")], edges: [] })).toContain(
      "Workflow needs at least one trigger.",
    );
  });

  it("rejects a trigger with nothing downstream", () => {
    const graph: WorkflowGraph = { nodes: [n("t", "trigger.contact.created")], edges: [] };
    expect(errors(graph)).toContain('Trigger "New contact" has no outgoing connection.');
  });

  it("rejects a node no trigger can reach", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        SETVAR("a"),
        SETVAR("orphan"),
      ],
      edges: [e("t", "a")],
    };
    expect(errors(graph)).toContain(
      '"Set variable" has no incoming connection, so it can never run.',
    );
  });

  it("rejects a node reachable only from an unreachable node", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        SETVAR("a"),
        SETVAR("island"),
        SETVAR("island2"),
      ],
      edges: [e("t", "a"), e("island", "island2")],
    };
    const found = errors(graph);
    expect(found).toContain('"Set variable" has no incoming connection, so it can never run.');
    expect(found).toContain('"Set variable" is not reachable from the trigger.');
  });

  it("names the missing end of a dangling edge", () => {
    const graph: WorkflowGraph = {
      nodes: [n("t", "trigger.contact.created"), SETVAR("a")],
      edges: [e("t", "a"), e("a", "ghost")],
    };
    expect(errors(graph).some((m) => m.includes("ghost"))).toBe(true);
  });

  it("flags a required field that is empty", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        n("a", "action.whatsapp.send_message", {}),
      ],
      edges: [e("t", "a")],
    };
    expect(errors(graph).some((m) => m.includes("is required"))).toBe(true);
  });
});

describe("validateGraph — branches", () => {
  const branching = (edges: ReturnType<typeof e>[]): WorkflowGraph => ({
    nodes: [n("t", "trigger.contact.created"), IF(), SETVAR("yes"), SETVAR("no")],
    edges,
  });

  it("accepts a well-formed true/false graph", () => {
    expect(validateGraph(branching([e("t", "if"), e("if", "yes", "true"), e("if", "no", "false")]))).toEqual(
      [],
    );
  });

  it("accepts both branches landing on the same node", () => {
    const graph: WorkflowGraph = {
      nodes: [n("t", "trigger.contact.created"), IF(), SETVAR("join")],
      edges: [e("t", "if"), e("if", "join", "true"), e("if", "join", "false")],
    };
    expect(errors(graph)).toEqual([]);
  });

  it("rejects a branch the node cannot emit", () => {
    const found = errors(branching([e("t", "if"), e("if", "yes", "true"), e("if", "no", "timeout")]));
    expect(found).toContain('"If / Else" has no "timeout" branch. Available: true, false.');
  });

  it("rejects a branch on a node that does not branch at all", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        n("msg", "action.whatsapp.send_message", { to: "x", message: "hi" }),
        SETVAR("a"),
      ],
      edges: [e("t", "msg"), e("msg", "a", "true")],
    };
    expect(errors(graph).some((m) => m.includes("does not branch"))).toBe(true);
  });

  it("rejects the same branch connected twice", () => {
    const graph: WorkflowGraph = {
      nodes: [n("t", "trigger.contact.created"), IF(), SETVAR("a"), SETVAR("b")],
      edges: [e("t", "if"), e("if", "a", "true"), { id: "dup", source: "if", target: "b", branch: "true" }],
    };
    expect(errors(graph).some((m) => m.includes("connected twice"))).toBe(true);
  });

  it("warns (not errors) about an unconnected declared branch", () => {
    // Only the nodes that exist: an unconnected *node* would be an error in its
    // own right (nothing can reach it), which is a different complaint.
    const graph: WorkflowGraph = {
      nodes: [n("t", "trigger.contact.created"), IF(), SETVAR("yes")],
      edges: [e("t", "if"), e("if", "yes", "true")],
    };
    const issues = validateGraph(graph);
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
    expect(
      issues.some((i) => i.level === "warning" && i.message.includes("False") && i.message.includes("ends the run")),
    ).toBe(true);
  });

  it("warns that an unlabelled edge out of a branching node never runs", () => {
    const graph = branching([e("t", "if"), e("if", "yes", "true"), e("if", "no")]);
    const issues = validateGraph(graph);
    expect(
      issues.some(
        (i) => i.level === "warning" && i.message.includes("no branch") && i.message.includes("never run"),
      ),
    ).toBe(true);
  });

  it("derives switch branches from the cases the user defined", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        n("sw", "logic.switch", { expression: "{{x}}", cases: [{ value: "gold" }] }),
        SETVAR("a"),
      ],
      edges: [e("t", "sw"), e("sw", "a", "gold")],
    };
    // "gold" is declared; the implicit "else" branch is unconnected → warning only.
    expect(errors(graph)).toEqual([]);
    expect(messages(graph).some((m) => m.includes("Else"))).toBe(true);

    const wrongCase: WorkflowGraph = {
      ...graph,
      edges: [e("t", "sw"), e("sw", "a", "platinum")],
    };
    expect(errors(wrongCase).some((m) => m.includes('no "platinum" branch'))).toBe(true);
  });

  it("offers replied/timeout for a reply wait", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        n("wait", "logic.wait_for_reply", { contact_id: "{{contact.id}}", timeout: 24 }),
        SETVAR("a"),
        SETVAR("b"),
      ],
      edges: [e("t", "wait"), e("wait", "a", "replied"), e("wait", "b", "timeout")],
    };
    expect(validateGraph(graph)).toEqual([]);
  });
});

describe("validateGraph — existing checks still hold", () => {
  it("flags duplicate ids and reserved ids", () => {
    const graph: WorkflowGraph = {
      nodes: [
        n("t", "trigger.contact.created"),
        SETVAR("dup"),
        SETVAR("dup"),
        SETVAR("trigger"),
      ],
      edges: [e("t", "dup")],
    };
    const issues = validateGraph(graph);
    expect(issues.some((i) => i.level === "error" && i.message.includes("Duplicate node id"))).toBe(true);
    expect(issues.some((i) => i.level === "warning" && i.message.includes("reserved variable"))).toBe(true);
  });

  it("flags unknown node types and cycles", () => {
    expect(errors({ nodes: [n("t", "trigger.contact.created"), n("x", "nope.nope")], edges: [e("t", "x")] })).toContain(
      "Unknown node type: nope.nope",
    );
    expect(
      errors({
        nodes: [n("t", "trigger.contact.created"), SETVAR("a"), SETVAR("b")],
        edges: [e("t", "a"), e("a", "b"), e("b", "a")],
      }),
    ).toContain("Workflow contains a cycle.");
  });
});

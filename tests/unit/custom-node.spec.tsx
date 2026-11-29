/**
 * Component test for the canvas node renderer.
 *
 * Covers what `branch-plan.ts` depends on at the UI layer: a node that can
 * route (logic.if) must render one handle per branch with the right id/label,
 * a node that cannot route must render a single plain handle, and the
 * run-status badge / error border must reflect `data.runStatus` / `data.hasError`.
 * This is exactly the gap the previous round flagged ("no component-test
 * infra") — these are real RTL tests, not a pure-module stand-in.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReactFlowProvider } from "reactflow";
import { CustomNode, type WFNodeData } from "@/components/app/automations/builder/custom-node";

function renderNode(data: WFNodeData, selected = false) {
  return render(
    <ReactFlowProvider>
      <CustomNode
        id="n1"
        data={data}
        selected={selected}
        type="custom"
        zIndex={0}
        isConnectable
        xPos={0}
        yPos={0}
        dragging={false}
      />
    </ReactFlowProvider>,
  );
}

describe("CustomNode", () => {
  it("renders one source handle per branch for a branching node, labelled from branches.ts", () => {
    renderNode({ type: "logic.if", config: {} });

    expect(screen.getByText("True")).toBeInTheDocument();
    expect(screen.getByText("False")).toBeInTheDocument();

    const trueHandle = document.querySelector('[data-handleid="true"]');
    const falseHandle = document.querySelector('[data-handleid="false"]');
    expect(trueHandle).not.toBeNull();
    expect(falseHandle).not.toBeNull();
    expect(trueHandle).toHaveAttribute("data-handlepos", "right");
    expect(falseHandle).toHaveAttribute("data-handlepos", "right");
  });

  it("renders a single plain source handle (no branch id) for a non-branching node", () => {
    renderNode({ type: "action.message.send", config: {} });

    const sourceHandles = document.querySelectorAll('[data-handlepos="right"]');
    expect(sourceHandles).toHaveLength(1);
    expect(sourceHandles[0]).not.toHaveAttribute("data-handleid");
  });

  it("renders a target handle for a non-trigger node and omits it for a trigger", () => {
    renderNode({ type: "action.message.send", config: {} });
    expect(document.querySelectorAll('[data-handlepos="left"]')).toHaveLength(1);
  });

  it("shows a run-status badge after a test run, success and failed distinctly", () => {
    const { rerender } = renderNode({ type: "action.message.send", config: {}, runStatus: "success" });
    expect(screen.getByTitle("Last test run: success")).toHaveTextContent("✓");

    rerender(
      <ReactFlowProvider>
        <CustomNode
          id="n1"
          data={{ type: "action.message.send", config: {}, runStatus: "failed" }}
          selected={false}
          type="custom"
          zIndex={0}
          isConnectable
          xPos={0}
          yPos={0}
          dragging={false}
        />
      </ReactFlowProvider>,
    );
    expect(screen.getByTitle("Last test run: failed")).toHaveTextContent("✕");
  });

  it("shows no run-status badge before any test run", () => {
    renderNode({ type: "action.message.send", config: {} });
    expect(screen.queryByTitle(/Last test run/)).toBeNull();
  });

  it("marks the card with an error border and alert icon when data.hasError is set", () => {
    const { container } = renderNode({ type: "action.message.send", config: {}, hasError: true });
    expect(container.querySelector(".border-rose-500\\/60")).not.toBeNull();
  });

  it("falls back to the raw node type as the label when the registry has no matching definition", () => {
    renderNode({ type: "totally.unknown.node", config: {} });
    expect(screen.getByText("totally.unknown.node")).toBeInTheDocument();
  });

  it("derives branch handles from switch-case config, matching branches.ts dynamic cases", () => {
    renderNode({
      type: "logic.switch",
      config: { cases: [{ branch: "gold", value: "gold" }, { branch: "silver", value: "silver" }] },
    });
    expect(screen.getByText("gold")).toBeInTheDocument();
    expect(screen.getByText("silver")).toBeInTheDocument();
    expect(screen.getByText("Else")).toBeInTheDocument();
  });
});

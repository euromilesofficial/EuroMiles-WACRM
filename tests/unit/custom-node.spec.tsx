/**
 * Canvas node renderer, to §14/§15.
 *
 * No browser here, so every claim below is a DOM assertion against the rendered
 * markup: the trigger's asymmetric radius, the execution border and its
 * bottom-right badge, the literal branch chips, the trailing add tile, the AI
 * Agent's ports, and the `<verb>: <object>` subtitle. Where a claim is about a
 * value the spec fixes, the assertion spells the value out rather than importing
 * it, so a test cannot pass by agreeing with a drifting constant.
 *
 * What is *not* claimed: that it looks right. That needs a person and a screen;
 * this file pins structure and values, and the report says so.
 */
import { describe, expect, it } from "vitest";
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ReactFlowProvider, useStoreApi } from "reactflow";
import { CustomNode, type WFNodeData } from "@/components/app/automations/builder/custom-node";
import { CanvasActionsContext, type CanvasAddTarget } from "@/components/app/automations/builder/canvas-actions";

function renderNode(
  data: WFNodeData,
  options: { selected?: boolean; onRequestAdd?: (target: CanvasAddTarget) => void } = {},
) {
  const node = (
    <ReactFlowProvider>
      <CustomNode
        id="n1"
        data={data}
        selected={options.selected ?? false}
        type="wf"
        zIndex={0}
        isConnectable
        xPos={0}
        yPos={0}
        dragging={false}
      />
    </ReactFlowProvider>
  );
  return options.onRequestAdd
    ? render(
        <CanvasActionsContext.Provider value={{ requestAdd: options.onRequestAdd }}>
          {node}
        </CanvasActionsContext.Provider>,
      )
    : render(node);
}

describe("node card (§14)", () => {
  it("is a flat white card with the spec's border, radius and shadow", () => {
    renderNode({ type: "action.task.create", config: {} });
    const card = screen.getByTestId("wf-node");
    expect(card).toHaveStyle({
      background: "#fff",
      border: "1.5px solid #dcdfe4",
      borderRadius: "10px",
      boxShadow: "0 1px 2px rgba(20,20,30,0.04)",
    });
  });

  it("gives a trigger the asymmetric radius from §15.1, and only a trigger", () => {
    const { unmount } = renderNode({ type: "trigger.deal.won", config: {} });
    expect(screen.getByTestId("wf-node")).toHaveStyle({ borderRadius: "45px 10px 10px 45px" });
    unmount();

    renderNode({ type: "action.task.create", config: {} });
    expect(screen.getByTestId("wf-node")).not.toHaveStyle({ borderRadius: "45px 10px 10px 45px" });
  });

  it("shows the `<verb>: <object>` subtitle, lowercase, from the config", () => {
    renderNode({ type: "action.contact.add_tag", config: { tag: "Nurture List" } });
    expect(screen.getByTestId("wf-node-subtitle")).toHaveTextContent("append: nurture list");
  });

  it("falls back to the raw node type as the title when the registry has no definition", () => {
    renderNode({ type: "totally.unknown.node", config: {} });
    expect(screen.getByText("totally.unknown.node")).toBeInTheDocument();
  });
});

describe("execution state (§15.3)", () => {
  it("is the whole border in green plus a checkmark at right:-7px / bottom:-7px", () => {
    renderNode({ type: "action.task.create", config: {}, runStatus: "success" });
    const card = screen.getByTestId("wf-node");
    expect(card).toHaveAttribute("data-execution", "success");
    expect(card).toHaveStyle({ border: "1.5px solid #16a34a" });

    const badge = screen.getByTestId("wf-node-status");
    expect(badge).toHaveTextContent("✓");
    // Bottom-right, overlapping the border — not the old top-right floating badge.
    expect(badge).toHaveStyle({ position: "absolute", right: "-7px", bottom: "-7px" });
  });

  it("is red for a failure, with the word Error by the output port and a red add tile", () => {
    renderNode({ type: "logic.if", config: {}, runStatus: "failed" });
    const card = screen.getByTestId("wf-node");
    expect(card).toHaveAttribute("data-execution", "error");
    expect(card).toHaveStyle({ border: "1.5px solid #e8573f" });
    expect(screen.getByTestId("branch-error-true")).toHaveTextContent("Error");

    const tile = screen.getByTestId("wf-node-add-true");
    expect(tile).toHaveStyle({ border: "1.3px solid #e8573f" });
  });

  it("shows no badge and no border colour before a test run", () => {
    renderNode({ type: "action.task.create", config: {} });
    expect(screen.queryByTestId("wf-node-status")).toBeNull();
    expect(screen.getByTestId("wf-node")).toHaveAttribute("data-execution", "idle");
  });
});

describe("handles and branches (§14, §15.5, §15.6)", () => {
  it("renders one source handle per branch, keyed by branch id, with literal chips", () => {
    renderNode({ type: "logic.if", config: {} });

    const trueHandle = document.querySelector('[data-handleid="true"]');
    const falseHandle = document.querySelector('[data-handleid="false"]');
    expect(trueHandle).toHaveAttribute("data-handlepos", "right");
    expect(falseHandle).toHaveAttribute("data-handlepos", "right");

    // §15.5: the chip is the literal branch value, not a title-cased label…
    expect(screen.getByTestId("branch-chip-true")).toHaveTextContent("true");
    expect(screen.getByTestId("branch-chip-false")).toHaveTextContent("false");
    // …in the spec's grey pill.
    expect(screen.getByTestId("branch-chip-true")).toHaveStyle({
      background: "#f1f2f5",
      color: "#596273",
      fontSize: "9.5px",
    });
  });

  it("draws the input side as a triangle notch and the output as a ringed circle", () => {
    renderNode({ type: "action.task.create", config: {} });

    const input = document.querySelector('[data-handlepos="left"]') as HTMLElement;
    expect(input).toHaveStyle({ borderRight: "7px solid #b9bcc5", width: "0px" });

    const output = document.querySelector('[data-handlepos="right"]') as HTMLElement;
    expect(output).toHaveStyle({ background: "#fff", border: "1.5px solid #b9bcc5" });
  });

  it("omits the input notch on a trigger", () => {
    renderNode({ type: "trigger.deal.won", config: {} });
    expect(document.querySelectorAll('[data-handlepos="left"]')).toHaveLength(0);
  });

  it("puts a 20x20 add tile on an unconnected output", () => {
    renderNode({ type: "action.task.create", config: {} });
    const tile = screen.getByTestId("wf-node-add");
    expect(tile).toHaveStyle({
      width: "20px",
      height: "20px",
      borderRadius: "5px",
      border: "1.3px solid #c2c6cf",
    });
  });

  it("offers one add tile per open branch, and reports which one was clicked", () => {
    const clicked: CanvasAddTarget[] = [];
    renderNode({ type: "logic.if", config: {} }, { onRequestAdd: (t) => clicked.push(t) });

    fireEvent.click(screen.getByTestId("wf-node-add-false"));
    expect(clicked).toEqual([{ nodeId: "n1", handle: "false" }]);
  });

  it("removes the add tile once the output is wired", async () => {
    // The tile is §15.6's "open branch end": connecting the handle has to take it
    // away, or the canvas keeps offering to add a step that is already there.
    function WireIt({ children }: { children: React.ReactNode }) {
      const store = useStoreApi();
      React.useEffect(() => {
        store.setState({ edges: [{ id: "e1", source: "n1", target: "n2", sourceHandle: null }] });
      }, [store]);
      return <>{children}</>;
    }

    render(
      <ReactFlowProvider>
        <WireIt>
          <CustomNode
            id="n1"
            data={{ type: "action.task.create", config: {} }}
            selected={false}
            type="wf"
            zIndex={0}
            isConnectable
            xPos={0}
            yPos={0}
            dragging={false}
          />
        </WireIt>
      </ReactFlowProvider>,
    );

    await waitFor(() => expect(screen.queryByTestId("wf-node-add")).toBeNull());
  });

  it("derives dynamic switch branches from config, as branches.ts does", () => {
    renderNode({
      type: "logic.switch",
      config: { cases: [{ branch: "gold", value: "gold" }, { branch: "silver", value: "silver" }] },
    });
    expect(screen.getByTestId("branch-chip-gold")).toHaveTextContent("gold");
    expect(screen.getByTestId("branch-chip-silver")).toHaveTextContent("silver");
    expect(screen.getByTestId("branch-chip-else")).toHaveTextContent("else");
  });
});

describe("AI Agent cluster ports (§15.2)", () => {
  it("renders the four ports under the node, only Chat Model starred", () => {
    renderNode({ type: "ai.agent", config: {} });
    expect(screen.getAllByTestId(/^cluster-diamond-/)).toHaveLength(4);
    expect(screen.getByTestId("cluster-required-chat_model")).toHaveTextContent("*");
    expect(screen.queryByTestId("cluster-required-memory")).toBeNull();
    expect(screen.getByTestId("cluster-label-memory")).toHaveTextContent("Memory");
    expect(screen.getByTestId("cluster-label-tool")).toHaveTextContent("Tool");
    expect(screen.getByTestId("cluster-label-output_parser")).toHaveTextContent("Output Parser");
  });

  it("draws a 1.6px dashed drop of 28px between the diamond and the sub-node", () => {
    renderNode({ type: "ai.agent", config: { model: "gpt-4o-mini" } });
    expect(screen.getByTestId("cluster-drop-chat_model")).toHaveStyle({
      height: "28px",
      borderLeft: "1.6px dashed #cfd3da",
    });
  });

  it("shows a square + for an unfilled port and a circular sub-node for a filled one", () => {
    renderNode({ type: "ai.agent", config: { model: "gpt-4o-mini" } });

    const filled = screen.getByTestId("cluster-subnode-chat_model");
    expect(filled).toHaveStyle({ width: "38px", height: "38px", borderRadius: "50%", border: "1.5px solid #cfd3da" });

    const unfilled = screen.getByTestId("cluster-add-memory");
    // A square with a dashed outline, not a circle: "not configured yet".
    expect(unfilled).toHaveStyle({ borderRadius: "5px", border: "1.3px dashed #c2c6cf" });
    expect(screen.queryByTestId("cluster-subnode-memory")).toBeNull();
  });

  it("fans repeatable Tool entries out side by side", () => {
    renderNode({
      type: "ai.agent",
      config: { allowed_tools: "action.task.create, action.notify.internal" },
    });
    expect(screen.getByTestId("cluster-subnode-tool")).toBeInTheDocument();
    expect(screen.getByTestId("cluster-subnode-tool:1")).toBeInTheDocument();
  });

  it("gives each sub-node its own badge, independent of the parent", () => {
    renderNode({ type: "ai.agent", config: { model: "gpt-4o-mini" } });
    expect(screen.getByTestId("cluster-badge-chat_model")).toHaveTextContent("✓");
    // The parent node has not run — the sub-node badge says nothing about it.
    expect(screen.queryByTestId("wf-node-status")).toBeNull();
  });

  it("shows no ports on a node that is not the AI Agent", () => {
    renderNode({ type: "action.task.create", config: { allowed_tools: "x" } });
    expect(screen.queryByTestId("cluster-ports")).toBeNull();
  });
});

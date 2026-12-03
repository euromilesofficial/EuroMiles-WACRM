/**
 * The connector, to §15.4/§15.8.
 *
 * §15.8 is explicit that this was the part still missing even in the mockup:
 * "edge routing is straight orthogonal line segments … not the real elbow/bezier
 * SVG path routing n8n uses… Flagged here so it isn't silently skipped." So this
 * renders the edge component and asserts on the `<path>` that comes out — the
 * routing exists, it has rounded corners, and it carries the spec's 6px dot and
 * 6px arrowhead.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Position, ReactFlowProvider, type EdgeProps } from "reactflow";
import { ElbowEdge } from "@/components/app/automations/builder/custom-edge";

function renderEdge(overrides: Partial<EdgeProps> = {}) {
  const props: EdgeProps = {
    id: "e1",
    source: "n1",
    target: "n2",
    sourceX: 100,
    sourceY: 50,
    targetX: 300,
    targetY: 200,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    sourceHandleId: null,
    targetHandleId: null,
    animated: false,
    selected: false,
    data: undefined,
    style: undefined,
    markerEnd: undefined,
    ...overrides,
  } as EdgeProps;

  return render(
    <ReactFlowProvider>
      <svg>
        <ElbowEdge {...props} />
      </svg>
    </ReactFlowProvider>,
  );
}

describe("edge routing (§15.8)", () => {
  it("is one SVG path with rounded elbows, not straight segments", () => {
    renderEdge();
    const path = screen.getByTestId("edge-path-e1");
    const d = path.getAttribute("d") ?? "";
    expect(d.startsWith("M 100,50")).toBe(true);
    expect(d.endsWith("L 300,200")).toBe(true);
    // Two quadratic corners: the elbows.
    expect(d.match(/Q/g)).toHaveLength(2);
    expect(path.getAttribute("stroke")).toBe("#b9bcc5");
    expect(path.getAttribute("stroke-width")).toBe("1.5");
  });

  it("darkens when selected, so a selected edge is visible on the canvas", () => {
    renderEdge({ selected: true });
    expect(screen.getByTestId("edge-path-e1").getAttribute("stroke")).toBe("#596273");
  });
});

describe("connector handles (§15.4)", () => {
  it("puts a 6px filled #9aa0ad circle at the start", () => {
    renderEdge();
    const dot = screen.getByTestId("edge-dot-e1");
    expect(dot.getAttribute("cx")).toBe("100");
    expect(dot.getAttribute("cy")).toBe("50");
    expect(dot.getAttribute("r")).toBe("3"); // 6px diameter
    expect(dot.getAttribute("fill")).toBe("#9aa0ad");
  });

  it("puts a triangle arrowhead at the input edge, pointing right", () => {
    renderEdge();
    const arrow = screen.getByTestId("edge-arrow-e1");
    expect(arrow.getAttribute("d")).toBe("M 300,200 L 294,197 L 294,203 Z");
    expect(arrow.getAttribute("fill")).toBe("#b9bcc5");
  });
});

describe("inline insert affordance (§14)", () => {
  it("is a hover affordance, not a permanent fixture", () => {
    renderEdge();
    expect(screen.queryByTestId("edge-insert-e1")).toBeNull();

    fireEvent.mouseEnter(screen.getByTestId("edge-e1"));
    expect(screen.getByTestId("edge-insert-e1")).toBeInTheDocument();
  });

  it("falls back to the smooth-step routing when a target sits left of its source", () => {
    // An elbow there would loop back through the node it came from.
    renderEdge({ targetX: 20, targetY: 200 });
    const d = screen.getByTestId("edge-path-e1").getAttribute("d") ?? "";
    expect(d).not.toBe("");
    expect(d).toContain("Q");
  });
});

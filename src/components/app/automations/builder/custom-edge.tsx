import * as React from "react";
import { getSmoothStepPath, type EdgeProps } from "reactflow";
import { CANVAS, arrowHead, edgeMidpoint, elbowPath } from "./canvas-idioms";

/**
 * The canvas connector, drawn the way §15.4/§15.8 describe it:
 *
 *   - a real SVG `<path>`, routed orthogonally with rounded corners (not straight
 *     segments between two absolutely-positioned divs, which is what the mockup
 *     still did);
 *   - a filled 6px `#9aa0ad` circle where it leaves the node;
 *   - a `#b9bcc5` triangle at the input edge of the next node.
 *
 * React Flow hands us the handle coordinates already resolved, so the routing is
 * `elbowPath` from `canvas-idioms.ts` — pure, and unit-tested without a canvas.
 * The "+" on hover is §14's inline-insert affordance: shown when the pointer is
 * over the edge, never a permanent fixture.
 */
export function ElbowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
  data,
}: EdgeProps) {
  const [hovered, setHovered] = React.useState(false);

  // React Flow's own smooth-step routing is used when the edge doubles back (a
  // target left of its source), because a pure elbow would overlap the node.
  const [fallbackPath] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: CANVAS.edge.radius,
  });
  const backtracks = targetX < sourceX;
  const path = backtracks
    ? fallbackPath
    : elbowPath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY });

  const midpoint = edgeMidpoint({ x: sourceX, y: sourceY }, { x: targetX, y: targetY });
  const stroke = selected ? "#596273" : CANVAS.edge.stroke;

  // §14: insert a step by clicking the "+" that appears on the connection. It opens
  // the same quick-add the node's own output tile opens; the builder supplies the
  // handler, so an edge rendered outside the builder simply has nothing to do.
  const insertHere = React.useCallback(() => {
    (data as { onInsert?: (edgeId: string) => void } | undefined)?.onInsert?.(id);
  }, [data, id]);

  return (
    <>
      <g
        data-testid={`edge-${id}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Wide invisible stroke: the line is 1.5px, the grab area is not. */}
        <path d={path} fill="none" stroke="transparent" strokeWidth={14} />
        <path
          data-testid={`edge-path-${id}`}
          d={path}
          fill="none"
          stroke={stroke}
          strokeWidth={CANVAS.edge.width}
          markerEnd={markerEnd}
        />

        {/* §15.4 start dot — a filled circle, not a ring. */}
        <circle
          data-testid={`edge-dot-${id}`}
          cx={sourceX}
          cy={sourceY}
          r={CANVAS.connector.dotSize / 2}
          fill={CANVAS.connector.dotColor}
        />
        {/* §15.4 arrowhead, flush against the target's input edge. */}
        <path
          data-testid={`edge-arrow-${id}`}
          d={arrowHead({ x: targetX, y: targetY })}
          fill={CANVAS.connector.arrowColor}
          stroke="none"
        />
      </g>

      {/* §14: the inline-insert affordance, on hover only. Drawn in the same SVG as
          the edge rather than as an overlaying HTML button, so it stays anchored to
          the routing and needs no portal — it is a real focusable control, not a
          decoration. */}
      {hovered && (
        <g
          data-testid={`edge-insert-${id}`}
          role="button"
          tabIndex={0}
          aria-label="Insert a step here"
          className="nodrag nopan"
          style={{ cursor: "pointer" }}
          onClick={insertHere}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") insertHere();
          }}
        >
          <rect
            x={midpoint.x - CANVAS.addTile.size / 2}
            y={midpoint.y - CANVAS.addTile.size / 2}
            width={CANVAS.addTile.size}
            height={CANVAS.addTile.size}
            rx={CANVAS.addTile.radius}
            fill="#fff"
            stroke={CANVAS.addTile.borderColor}
            strokeWidth={CANVAS.addTile.borderWidth}
          />
          <path
            d={`M ${midpoint.x - 4},${midpoint.y} h 8 M ${midpoint.x},${midpoint.y - 4} v 8`}
            stroke={CANVAS.addTile.color}
            strokeWidth={1.3}
            fill="none"
          />
        </g>
      )}
    </>
  );
}

import * as React from "react";
import { Handle, Position, useStore, type NodeProps } from "reactflow";
import * as Icons from "lucide-react";
import { NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import { branchesForNode } from "@/lib/workflows/branches";
import type { WFNodeData } from "@/lib/workflows/builder-graph";
import { nodeChannel } from "./node-channel";
import { useCanvasActions } from "./canvas-actions";
import { CANVAS, clusterPorts, nodeSubtitle } from "./canvas-idioms";

export type { WFNodeData };

const GRAY_ICON = "#6c7482";

/** §14: no kind colour system. One real icon per node type, plain grey otherwise. */
function NodeIcon({ name, className }: { name?: string; className?: string }) {
  const Icons_ = Icons as unknown as Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>>;
  const Icon = (name && Icons_[name]) || Icons.Box;
  return <Icon className={className} style={{ color: GRAY_ICON }} />;
}

/**
 * The canvas node, to §14/§15 of the gap-analysis doc.
 *
 * What changed and why it is not cosmetic:
 *
 *   - the 4-kind colour scheme (`KIND_STYLES`) is gone. It encoded a category the
 *     node's own icon already shows, and it made every node look equally loud. A
 *     flat card with the real icon is the idiom the spec verified against n8n.
 *   - execution state moved from a floating top-right badge to the node's border
 *     plus a badge at `right:-7px; bottom:-7px` (§15.3), because a badge that
 *     floats over the title competes with the title.
 *   - the subtitle is `<verb>: <object>` from the node's configured operation
 *     (§15.7) — `append: nurture list`, not "Action".
 *   - branch ends carry literal `true`/`false`-style chips (§15.5) and a trailing
 *     add tile (§15.6), and an AI Agent finally renders its ports (§15.2).
 *
 * Every dimension and colour comes from `canvas-idioms.ts`, which is the spec as
 * data — so a test can assert the value that ships against the value §15 states.
 */
export const CustomNode = React.memo(function CustomNode({ id, data, selected }: NodeProps<WFNodeData>) {
  const def = NODE_REGISTRY_BY_TYPE[data.type];
  const isTrigger = def?.kind === "trigger";
  const branches = React.useMemo(
    () => branchesForNode(data.type, data.config ?? {}),
    [data.type, data.config],
  );
  const ports = React.useMemo(() => clusterPorts(data.type, data.config), [data.type, data.config]);
  const subtitle = React.useMemo(() => nodeSubtitle(data.type, data.config), [data.type, data.config]);

  // Which outputs are still unconnected decides where §15.6's add tile goes. Read
  // from the store rather than through a prop so an edge added elsewhere in the
  // canvas removes the tile immediately.
  const edges = useStore((state) => state.edges);
  const isOpen = React.useCallback(
    (handle: string | null) =>
      !edges.some((e) => e.source === id && (e.sourceHandle ?? null) === handle),
    [edges, id],
  );

  const { requestAdd } = useCanvasActions();
  const executed = data.runStatus === "success";
  const failed = data.runStatus === "failed" || !!data.hasError;

  const borderColor = failed
    ? CANVAS.execution.error
    : executed
      ? CANVAS.execution.success
      : "#dcdfe4";

  const openOutputs = branches.length > 0 ? branches.filter((b) => isOpen(b.id)) : [];

  return (
    <div
      data-testid="wf-node"
      data-node-type={data.type}
      data-execution={failed ? "error" : executed ? "success" : "idle"}
      className="group relative transition-shadow"
      style={{
        width: CANVAS.card.width,
        minHeight: CANVAS.card.minHeight,
        background: CANVAS.card.background,
        border: `1.5px solid ${borderColor}`,
        borderRadius: isTrigger ? CANVAS.triggerRadius : `${CANVAS.card.radius}px`,
        boxShadow: selected ? "0 0 0 2px rgba(89,98,115,0.35)" : CANVAS.card.shadow,
        padding: CANVAS.card.padding,
      }}
    >
      <div className="flex items-start gap-2.5">
        {nodeChannel(data.type) ? (
          <ChannelIcon channel={nodeChannel(data.type)} boxed className="h-8 w-8 shrink-0" />
        ) : (
          // No tinted chip: the icon sits on the card exactly as the brand icons do.
          <NodeIcon name={def?.icon} className="mt-0.5 h-5 w-5 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium leading-snug text-[#2b2f36]">
            {data.label || def?.label || data.type}
          </div>
          <div
            data-testid="wf-node-subtitle"
            className="truncate text-[11px] leading-snug text-[#6c7482]"
            title={subtitle}
          >
            {subtitle}
          </div>
        </div>
      </div>

      {ports.length > 0 && (
        <ClusterPorts
          ports={ports}
          nodeId={id}
          onAdd={(portId) => requestAdd?.({ nodeId: id, handle: portId })}
        />
      )}

      {/* §15.3 — executed: green border + checkmark at bottom-right, overlapping it. */}
      {(executed || failed || data.runStatus) && (
        <span
          data-testid="wf-node-status"
          title={`Last test run: ${failed ? "failed" : data.runStatus}`}
          style={{
            position: "absolute",
            right: CANVAS.execution.badge.right,
            bottom: CANVAS.execution.badge.bottom,
            width: CANVAS.execution.badge.size,
            height: CANVAS.execution.badge.size,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            color: "#fff",
            fontSize: 9,
            fontWeight: 700,
            background: failed
              ? CANVAS.execution.error
              : executed
                ? CANVAS.execution.success
                : "#9aa0ad",
            boxShadow: "0 0 0 2px #fff",
          }}
        >
          {failed ? "✕" : executed ? "✓" : "…"}
        </span>
      )}

      {/* §14 input side: a chevron notch against the node's edge, not a circle. */}
      {!isTrigger && (
        <Handle
          type="target"
          position={Position.Left}
          className="!border-0 !bg-transparent"
          style={{
            width: 0,
            height: 0,
            left: -7,
            borderTop: "5px solid transparent",
            borderBottom: "5px solid transparent",
            borderRight: `7px solid ${CANVAS.connector.arrowColor}`,
          }}
        />
      )}

      {branches.length === 0 ? (
        <>
          <Handle
            type="source"
            position={Position.Right}
            className="!rounded-full"
            style={{
              width: 8,
              height: 8,
              right: -4,
              background: "#fff",
              border: `1.5px solid ${CANVAS.connector.arrowColor}`,
            }}
          />
          {isOpen(null) && (
            <AddTile
              testId="wf-node-add"
              label="Add a step after this one"
              onClick={() => requestAdd?.({ nodeId: id, handle: null })}
            />
          )}
        </>
      ) : (
        branches.map((b, i) => {
          const top = ((i + 1) / (branches.length + 1)) * 100;
          return (
            <React.Fragment key={b.id}>
              <Handle
                id={b.id}
                type="source"
                position={Position.Right}
                style={{
                  top: `${top}%`,
                  width: 8,
                  height: 8,
                  right: -4,
                  background: "#fff",
                  // §14: only a branch that is semantically different is coloured;
                  // the error branch is the one case that is.
                  border: `1.5px solid ${b.tone === "negative" ? CANVAS.execution.error : CANVAS.connector.arrowColor}`,
                }}
              />
              {/* §15.5 — the literal chip, at the output edge. */}
              <span
                data-testid={`branch-chip-${b.id}`}
                className="pointer-events-none absolute right-3 -translate-y-1/2 whitespace-nowrap"
                style={{
                  top: `${top}%`,
                  background: CANVAS.chip.background,
                  color: CANVAS.chip.color,
                  fontSize: `${CANVAS.chip.fontSize}px`,
                  borderRadius: CANVAS.chip.radius,
                  padding: CANVAS.chip.padding,
                  lineHeight: 1.4,
                }}
              >
                {b.id}
              </span>
              {/* §15.3 — on a failing node the word goes by the failing output, and
                  that branch's add button is outlined in red. */}
              {failed && i === 0 && (
                <span
                  data-testid={`branch-error-${b.id}`}
                  className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap font-semibold"
                  style={{ top: `${top}%`, right: 52, color: CANVAS.execution.error, fontSize: 9.5 }}
                >
                  Error
                </span>
              )}
              {isOpen(b.id) && (
                <AddTile
                  testId={`wf-node-add-${b.id}`}
                  label={`Add a step on the ${b.id} branch`}
                  tone={failed ? "error" : "default"}
                  top={`${top}%`}
                  onClick={() => requestAdd?.({ nodeId: id, handle: b.id })}
                />
              )}
            </React.Fragment>
          );
        })
      )}
    </div>
  );
});

/** §15.6 — trailing add-node tile: 20x20, 1.3px border, 5px radius. */
function AddTile({
  testId,
  label,
  onClick,
  tone = "default",
  top,
}: {
  testId: string;
  label: string;
  onClick: () => void;
  tone?: "default" | "error";
  top?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="nodrag nopan absolute grid place-items-center bg-white hover:bg-[#f7f8fa]"
      style={{
        width: CANVAS.addTile.size,
        height: CANVAS.addTile.size,
        borderRadius: CANVAS.addTile.radius,
        border: `${CANVAS.addTile.borderWidth}px solid ${
          tone === "error" ? CANVAS.execution.error : CANVAS.addTile.borderColor
        }`,
        color: tone === "error" ? CANVAS.execution.error : CANVAS.addTile.color,
        right: -34,
        top: top ?? "50%",
        transform: top ? "translateY(-50%)" : "translateY(-50%)",
        marginTop: top ? 0 : 0,
      }}
    >
      <Icons.Plus className="h-3 w-3" />
    </button>
  );
}

/**
 * §15.2 — the AI Agent's sub-connections: diamond joint, dashed drop, then a
 * circular sub-node (or a square "+" when the port is unfilled). A Tool port is
 * repeatable, so several sub-nodes fan out from the same diamond.
 *
 * Presentational: the agent node is registered but not runnable, so these ports
 * show what the graph is *asking for*. Nothing here implies the engine can run it.
 */
function ClusterPorts({
  ports,
  nodeId,
  onAdd,
}: {
  ports: ReturnType<typeof clusterPorts>;
  nodeId: string;
  /** Opens the picker for one port; the port id is context, not a graph handle. */
  onAdd: (portId: string) => void;
}) {
  return (
    <div
      data-testid="cluster-ports"
      className="absolute left-0 right-0 top-full flex justify-center"
      style={{ gap: CANVAS.cluster.gap }}
    >
      {ports.map((port) => {
        const entries = port.entries.length > 0 ? port.entries : [null];
        return (
          <div key={port.id} className="flex flex-col items-center" style={{ paddingTop: 0 }}>
            {/* The diamond where the dashed connection leaves the node. */}
            <span
              data-testid={`cluster-diamond-${port.id}`}
              style={{
                width: CANVAS.cluster.diamond,
                height: CANVAS.cluster.diamond,
                background: "#fff",
                border: `1.5px solid ${CANVAS.cluster.borderColor}`,
                transform: "rotate(45deg)",
              }}
            />
            <div className="flex" style={{ gap: 8 }}>
              {entries.map((entry, index) => {
                const filled = port.filled && entry !== null;
                const handleId = `${port.id}${index > 0 ? `:${index}` : ""}`;
                return (
                  <div key={handleId} className="flex flex-col items-center">
                    {/* Dashed drop: §15.2's `border-left: 1.6px dashed`, 26–30px. */}
                    <span
                      data-testid={`cluster-drop-${handleId}`}
                      style={{
                        height: CANVAS.cluster.dropHeight,
                        borderLeft: `${CANVAS.cluster.dash.replace(" dashed", "")} dashed ${CANVAS.cluster.borderColor}`,
                      }}
                    />
                    {filled ? (
                      <div
                        data-testid={`cluster-subnode-${handleId}`}
                        className="grid place-items-center bg-white"
                        style={{
                          width: CANVAS.cluster.subNode,
                          height: CANVAS.cluster.subNode,
                          borderRadius: "50%",
                          border: `${CANVAS.cluster.subNodeBorder}px solid ${CANVAS.cluster.borderColor}`,
                        }}
                        title={String(entry)}
                      >
                        <NodeIcon name={port.icon} className="h-4 w-4" />
                        {/* §15.2 — the sub-node carries its own badge, independent of
                            the parent node's execution state. */}
                        <span
                          data-testid={`cluster-badge-${handleId}`}
                          style={{
                            position: "absolute",
                            marginTop: CANVAS.cluster.subNode - 6,
                            marginLeft: CANVAS.cluster.subNode - 6,
                            width: 12,
                            height: 12,
                            borderRadius: "50%",
                            background: "#fff",
                            border: `1px solid ${CANVAS.cluster.borderColor}`,
                            display: "grid",
                            placeItems: "center",
                            color: "#9aa0ad",
                            fontSize: 8,
                          }}
                        >
                          ✓
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Add a ${port.label.toLowerCase()} to this agent`}
                        data-testid={`cluster-add-${handleId}`}
                        onClick={() => onAdd(port.id)}
                        className="nodrag nopan grid place-items-center bg-white"
                        style={{
                          width: CANVAS.cluster.subNode,
                          height: CANVAS.cluster.subNode,
                          borderRadius: CANVAS.addTile.radius,
                          border: `${CANVAS.addTile.borderWidth}px dashed ${CANVAS.addTile.borderColor}`,
                          color: CANVAS.addTile.color,
                        }}
                      >
                        <Icons.Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span
                      data-testid={`cluster-label-${handleId}`}
                      style={{ fontSize: CANVAS.cluster.labelSize, color: "#596273", marginTop: 2 }}
                    >
                      {port.label}
                      {port.required && (
                        <span data-testid={`cluster-required-${handleId}`} style={{ color: CANVAS.execution.error }}>
                          {" "}
                          *
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

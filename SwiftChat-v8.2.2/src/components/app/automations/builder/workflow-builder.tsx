import * as React from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  useReactFlow,
  useNodesState,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";
import "./builder.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  publishWorkflow,
  testRunWorkflow,
  unpublishWorkflow,
} from "@/lib/workflows/workflows.functions";
import { NODE_REGISTRY_BY_TYPE, type NodeDefinition } from "@/lib/workflows/node-registry";
import { validateGraph, type ValidationIssue } from "@/lib/workflows/validation";
import {
  computeTidyLayout,
  extractWorkflowTrigger,
  getNodeOutputBranches,
} from "@/lib/workflows/node-branches";
import {
  EMPTY_GRAPH,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowEdge,
} from "@/lib/workflows/types";
import { useWorkflowHistory } from "@/hooks/use-workflow-history";
import { CustomNode, type WFNodeData } from "./custom-node";
import { NodePalette } from "./node-palette";
import { NodeInspector, type UpstreamVariableGroup } from "./node-inspector";
import { TemplateGallery } from "./template-gallery";
import { QuickAddPicker } from "./quick-add-picker";
import { SimulateRunDialog } from "./simulate-run-dialog";
import { BuilderActionsContext } from "./builder-actions-context";
import { useLayout } from "@/shared/contexts/layout-context";
import type { WorkflowTemplate } from "@/lib/workflows/templates";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitBranch,
  History,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MoreHorizontal,
  PanelLeftOpen,
  Pause,
  Play,
  Redo2,
  Rocket,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
  X as XIcon,
  Zap,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Link } from "@tanstack/react-router";
import { readActiveWorkspaceId } from "@/lib/tenant/active-tenant";
import { buildWorkflowShareUrl } from "@/lib/tenant/share-link";
import {
  useWorkflowPermissions,
  WORKFLOW_READONLY_ROLE_REASON,
} from "@/hooks/use-workflow-permissions";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

// Explains, in one sentence, why every editing control is inert. Used for both
// the inline banner and the native tooltip on each disabled button so the
// reason is discoverable by hover and by reading.
const UNAVAILABLE_REASON =
  "This workflow belongs to a different workspace, so it’s read-only here. Switch organization from the sidebar to edit it.";

const nodeTypes = { wf: CustomNode };
const PRO_OPTIONS = { hideAttribution: true };
const FIT_VIEW_OPTIONS = { padding: 0.22, maxZoom: 1.15 };
const DEFAULT_EDGE_OPTIONS = {
  type: "default",
  animated: false,
  style: { strokeWidth: 2, strokeDasharray: "5 5" },
} as const;

function formatBranchLabel(
  branch: string | undefined,
  sourceNode?: WorkflowNode,
): string | undefined {
  if (!branch) return undefined;
  if (branch === "true") return sourceNode?.type === "logic.wait_for_reply" ? "Replied" : "True";
  if (branch === "false") return sourceNode?.type === "logic.wait_for_reply" ? "Timeout" : "False";
  return branch;
}

function edgeColor(branch: string | undefined, sourceNode?: WorkflowNode): string {
  if (branch === "true") return "#10b981";
  if (branch === "false")
    return sourceNode?.type === "logic.wait_for_reply" ? "#f59e0b" : "#ef4444";
  return "var(--text-muted)";
}

function toReactFlow(
  graph: WorkflowGraph,
  invalidIds: Set<string>,
): { nodes: Node<WFNodeData>[]; edges: Edge[] } {
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  return {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      type: "wf",
      position: n.position,
      data: { type: n.type, label: n.label, config: n.config, hasError: invalidIds.has(n.id) },
    })),
    edges: graph.edges.map((e) => {
      const sourceNode = nodeById.get(e.source);
      const color = edgeColor(e.branch, sourceNode);
      return {
        id: e.id,
        source: e.source,
        sourceHandle: e.branch ?? undefined,
        target: e.target,
        label: formatBranchLabel(e.branch, sourceNode),
        data: { branch: e.branch },
        type: "default",
        animated: false,
        markerEnd: { type: MarkerType.ArrowClosed, color },
        labelShowBg: true,
        labelBgPadding: [8, 4] as [number, number],
        labelBgBorderRadius: 999,
        style: { stroke: color, strokeWidth: 2, strokeDasharray: "5 5" },
      };
    }),
  };
}

function fromReactFlow(nodes: Node<WFNodeData>[], edges: Edge[]): WorkflowGraph {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.data.type,
      position: n.position,
      config: n.data.config ?? {},
      label: n.data.label,
    })),
    edges: edges.map((e) => {
      const storedBranch = (e.data as { branch?: string } | undefined)?.branch;
      const handleBranch =
        typeof e.sourceHandle === "string" && e.sourceHandle ? e.sourceHandle : undefined;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        branch: storedBranch ?? handleBranch,
      };
    }),
  };
}

const genId = () => `n_${Math.random().toString(36).slice(2, 10)}`;

/**
 * Stable fingerprint of everything we persist. Used to skip no-op writes so
 * opening a workflow (or merely selecting/hovering a node) never issues a
 * database update.
 */
function serialize(graph: WorkflowGraph, name: string): string {
  return JSON.stringify({
    name: name.trim(),
    nodes: [...graph.nodes]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        config: n.config ?? {},
        label: n.label ?? null,
      })),
    edges: [...graph.edges]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((e) => ({ id: e.id, source: e.source, target: e.target, branch: e.branch ?? null })),
  });
}

function isPersistentEdgeChange(c: EdgeChange): boolean {
  return c.type !== "select";
}

function collectUpstreamOutputs(graph: WorkflowGraph, selectedId: string): UpstreamVariableGroup[] {
  const parents = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = parents.get(e.target) ?? [];
    list.push(e.source);
    parents.set(e.target, list);
  }
  const seen = new Set<string>([selectedId]);
  const queue = [...(parents.get(selectedId) ?? [])];
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const result: UpstreamVariableGroup[] = [];

  while (queue.length > 0) {
    const pid = queue.shift()!;
    if (seen.has(pid)) continue;
    seen.add(pid);
    const node = nodeMap.get(pid);
    if (node) {
      const def = NODE_REGISTRY_BY_TYPE[node.type];
      const fields = Object.keys(def?.outputSchema ?? {});
      if (fields.length > 0) {
        result.push({
          nodeId: node.id,
          label: node.label || def?.label || node.type,
          fields,
        });
      }
    }
    for (const gp of parents.get(pid) ?? []) {
      if (!seen.has(gp)) queue.push(gp);
    }
  }
  return result;
}

export function WorkflowBuilder({ workflowId }: { workflowId: string }) {
  return (
    <ReactFlowProvider>
      <BuilderInner workflowId={workflowId} />
    </ReactFlowProvider>
  );
}

function BuilderInner({ workflowId }: { workflowId: string }) {
  const { t: tx } = useTranslation("automations");
  const qc = useQueryClient();
  const publishFn = useServerFn(publishWorkflow);
  const unpublishFn = useServerFn(unpublishWorkflow);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const rf = useReactFlow();

  // The builder needs the width, so the main sidebar collapses while it is open.
  const { sidebarCollapsed, setSidebarCollapsed } = useLayout();
  React.useEffect(() => {
    const wasCollapsed = sidebarCollapsed;
    setSidebarCollapsed(true, { persist: false });
    return () => setSidebarCollapsed(wasCollapsed, { persist: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    data: automation,
    isLoading,
    isError,
    error: loadError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["workflow", workflowId],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("automations")
        .select("id, name, description, status, graph, version, updated_at, workspace_id")
        .eq("id", workflowId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const history = useWorkflowHistory(EMPTY_GRAPH);
  const [name, setName] = React.useState("");
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [paletteOpen, setPaletteOpen] = React.useState(true);
  const [showTemplates, setShowTemplates] = React.useState(false);
  const [showQuickAdd, setShowQuickAdd] = React.useState(false);
  const [quickAddContext, setQuickAddContext] = React.useState<string | null>(null);
  const [issuesOpen, setIssuesOpen] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = React.useState<string | null>(null);
  const pendingConnectRef = React.useRef<{ sourceId: string; branch?: string } | null>(null);
  const clipboard = React.useRef<WorkflowNode | null>(null);
  const initialized = React.useRef(false);
  const lastPersisted = React.useRef<string | null>(null);
  const inFlight = React.useRef(false);
  const pendingSave = React.useRef(false);

  // Load automation into history state once
  React.useEffect(() => {
    if (!automation || initialized.current) return;
    initialized.current = true;
    const g = (automation.graph as WorkflowGraph | null) ?? EMPTY_GRAPH;
    history.reset(g);
    setName(automation.name ?? "Untitled");
    lastPersisted.current = serialize(g, automation.name ?? "Untitled");
    if ((g.nodes ?? []).length === 0) setShowTemplates(true);
  }, [automation, history]);

  const issues = React.useMemo<ValidationIssue[]>(
    () => validateGraph(history.graph),
    [history.graph],
  );
  const invalidIds = React.useMemo(() => {
    const s = new Set<string>();
    for (const i of issues) if (i.nodeId && i.level === "error") s.add(i.nodeId);
    return s;
  }, [issues]);
  const errorCount = issues.filter((i) => i.level === "error").length;
  const warnCount = issues.filter((i) => i.level === "warning").length;

  const { nodes, edges } = React.useMemo(
    () => toReactFlow(history.graph, invalidIds),
    [history.graph, invalidIds],
  );
  const selectedNode = selectedId
    ? (history.graph.nodes.find((n) => n.id === selectedId) ?? null)
    : null;
  const selectedEdge = selectedEdgeId
    ? (history.graph.edges.find((e) => e.id === selectedEdgeId) ?? null)
    : null;

  const upstreamNodes = React.useMemo(
    () => (selectedId ? collectUpstreamOutputs(history.graph, selectedId) : []),
    [history.graph, selectedId],
  );

  const isUnavailable = React.useMemo(() => {
    if (!automation?.workspace_id) return false;
    const active = readActiveWorkspaceId();
    return Boolean(active) && active !== automation.workspace_id;
  }, [automation?.workspace_id]);

  const { canEdit, isLoading: permsLoading } = useWorkflowPermissions(
    automation?.workspace_id ?? null,
  );
  const lacksWritePermission = Boolean(automation) && !permsLoading && !canEdit && !isUnavailable;

  const readOnly = isUnavailable || !canEdit;
  const readOnlyReason = isUnavailable
    ? UNAVAILABLE_REASON
    : lacksWritePermission
      ? WORKFLOW_READONLY_ROLE_REASON
      : undefined;
  const unavailableReason = readOnlyReason;

  const readOnlyRef = React.useRef(readOnly);
  React.useEffect(() => {
    readOnlyRef.current = readOnly;
  }, [readOnly]);
  const lastBlockToast = React.useRef(0);
  const allowEdit = React.useCallback((): boolean => {
    if (!readOnlyRef.current) return true;
    const now = Date.now();
    if (now - lastBlockToast.current > 4000) {
      lastBlockToast.current = now;
      toast.error(tx("builderInner.toastReadOnlyWorkflow"), {
        description: readOnlyReasonRef.current,
      });
    }
    return false;
  }, [tx]);
  const readOnlyReasonRef = React.useRef(readOnlyReason);
  React.useEffect(() => {
    readOnlyReasonRef.current = readOnlyReason;
  }, [readOnlyReason]);

  const [copyingLink, setCopyingLink] = React.useState(false);
  const copyShareLink = React.useCallback(async () => {
    setCopyingLink(true);
    try {
      const url = await buildWorkflowShareUrl(workflowId, automation?.workspace_id ?? null);
      await navigator.clipboard.writeText(url);
      toast.success(tx("builderInner.toastLinkCopied"), { description: url });
    } catch {
      toast.error(tx("builderInner.toastCouldNotCopyTheLink"));
    } finally {
      setCopyingLink(false);
    }
  }, [workflowId, automation?.workspace_id, tx]);

  /* ----------------------------- Persistence ----------------------------- */

  const persist = React.useCallback(
    async (opts?: { silent?: boolean }): Promise<boolean> => {
      if (!initialized.current) return false;
      if (readOnly) return false;
      const snapshot = serialize(history.graph, name);
      if (snapshot === lastPersisted.current) {
        setSaveState("saved");
        return true;
      }
      if (inFlight.current) {
        pendingSave.current = true;
        return false;
      }
      inFlight.current = true;
      setSaveState("saving");
      const { triggerType, triggerConfig } = extractWorkflowTrigger(history.graph);
      const { error } = await supabase
        .from("automations")
        .update({
          graph: history.graph as unknown as never,
          name: name.trim() || "Untitled",
          ...(triggerType
            ? { trigger_type: triggerType, trigger_config: triggerConfig as unknown as never }
            : {}),
        })
        .eq("id", workflowId);
      inFlight.current = false;

      if (error) {
        setSaveState("error");
        if (!opts?.silent) toast.error(`Save failed: ${error.message}`);
        return false;
      }
      lastPersisted.current = snapshot;
      setSaveState("saved");
      if (pendingSave.current) {
        pendingSave.current = false;
        void persist({ silent: true });
      }
      return true;
    },
    [history.graph, name, workflowId, readOnly],
  );

  const persistRef = React.useRef(persist);
  React.useEffect(() => {
    persistRef.current = persist;
  }, [persist]);

  const isDirty = initialized.current && serialize(history.graph, name) !== lastPersisted.current;

  // Debounced autosave
  React.useEffect(() => {
    if (!initialized.current) return;
    if (serialize(history.graph, name) === lastPersisted.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      void persistRef.current({ silent: true });
    }, 900);
    return () => clearTimeout(t);
  }, [history.graph, name]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const ok = await persistRef.current();
      if (!ok && saveStateRef.current === "error") throw new Error("Save failed");
      return ok;
    },
    onSuccess: () => {
      toast.success(tx("builderInner.toastWorkflowSaved"));
      qc.invalidateQueries({ queryKey: ["workflows"] });
    },
  });

  const saveStateRef = React.useRef(saveState);
  React.useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  React.useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  React.useEffect(
    () => () => {
      void persistRef.current({ silent: true });
    },
    [],
  );

  const deleteEdgeById = React.useCallback(
    (edgeId: string) => {
      if (!allowEdit()) return;
      history.commit((g) => ({ ...g, edges: g.edges.filter((e) => e.id !== edgeId) }));
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
    },
    [allowEdit, history, selectedEdgeId],
  );

  const updateEdgeBranch = React.useCallback(
    (edgeId: string, branch: string | undefined) => {
      if (!allowEdit()) return;
      history.commit((g) => ({
        ...g,
        edges: g.edges.map((e) => (e.id === edgeId ? { ...e, branch: branch || undefined } : e)),
      }));
    },
    [allowEdit, history],
  );

  // Keyboard shortcuts
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistRef.current();
        return;
      }
      if (inField) return;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        pendingConnectRef.current = null;
        setQuickAddContext(null);
        setShowQuickAdd((v) => !v);
        return;
      }

      const canMutate = !readOnlyRef.current;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (!canMutate) return;
        e.preventDefault();
        history.undo();
      } else if (
        mod &&
        (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))
      ) {
        if (!canMutate) return;
        e.preventDefault();
        history.redo();
      } else if (mod && e.key.toLowerCase() === "c" && selectedNode) {
        clipboard.current = selectedNode;
        toast.success(tx("builderInner.toastNodeCopied"));
      } else if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        if (!allowEdit()) return;
        const src = clipboard.current;
        const newNode: WorkflowNode = {
          ...src,
          id: genId(),
          position: { x: src.position.x + 48, y: src.position.y + 48 },
        };
        history.commit((g) => ({ ...g, nodes: [...g.nodes, newNode] }));
        setSelectedEdgeId(null);
        setSelectedId(newNode.id);
      } else if (mod && e.key.toLowerCase() === "d" && selectedNode) {
        e.preventDefault();
        duplicateNode(selectedNode.id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId) deleteNode(selectedId);
        else if (selectedEdgeId) deleteEdgeById(selectedEdgeId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedEdgeId, selectedNode, history]);

  const [rfNodes, setRfNodes, onRfNodesChange] = useNodesState<WFNodeData>(nodes);
  React.useEffect(() => {
    setRfNodes(nodes);
  }, [nodes, setRfNodes]);

  const onNodesChange = React.useCallback(
    (changes: NodeChange[]) => {
      if (!allowEdit()) return;
      onRfNodesChange(changes);
      if (changes.some((c) => c.type === "remove")) {
        const next = applyNodeChanges(changes, rfNodes);
        history.commit(fromReactFlow(next, edges));
      }
    },
    [rfNodes, edges, history, allowEdit, onRfNodesChange],
  );
  const onNodeDragStop = React.useCallback(
    (_: React.MouseEvent, dragged: Node<WFNodeData>) => {
      if (!allowEdit()) return;
      const next = rfNodes.map((n) =>
        n.id === dragged.id ? { ...n, position: dragged.position } : n,
      );
      history.commit(fromReactFlow(next, edges));
    },
    [rfNodes, edges, history, allowEdit],
  );
  const onEdgesChange = React.useCallback(
    (changes: EdgeChange[]) => {
      if (!allowEdit()) return;
      const persistent = changes.filter(isPersistentEdgeChange);
      if (persistent.length === 0) return;
      const next = applyEdgeChanges(persistent, edges);
      history.commit(fromReactFlow(nodes, next));
    },
    [nodes, edges, history, allowEdit],
  );
  const onConnect = React.useCallback(
    (conn: Connection) => {
      if (!allowEdit()) return;
      if (!conn.source || !conn.target || conn.source === conn.target) return;
      const branch = conn.sourceHandle ?? undefined;
      const exists = edges.some(
        (e) =>
          e.source === conn.source &&
          e.target === conn.target &&
          ((e.data as { branch?: string } | undefined)?.branch ?? e.sourceHandle) === branch,
      );
      if (exists) return;
      const next = addEdge(
        {
          ...conn,
          id: `e_${Math.random().toString(36).slice(2, 9)}`,
          data: { branch },
          type: "default",
          markerEnd: { type: MarkerType.ArrowClosed, color: "var(--text-muted)" },
          style: { stroke: "var(--text-muted)", strokeWidth: 2, strokeDasharray: "5 5" },
        },
        edges,
      );
      history.commit(fromReactFlow(nodes, next));
    },
    [edges, nodes, history, allowEdit],
  );

  const viewportCenterPosition = React.useCallback(() => {
    const el = wrapperRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      return rf.project({
        x: rect.width * 0.45 + (Math.random() - 0.5) * 80,
        y: rect.height * 0.4 + (Math.random() - 0.5) * 60,
      });
    }
    return { x: 180 + Math.random() * 140, y: 160 + Math.random() * 100 };
  }, [rf]);

  const addNode = React.useCallback(
    (def: NodeDefinition, position?: { x: number; y: number }) => {
      if (!allowEdit()) return;
      const pos = position ?? viewportCenterPosition();
      const newNode: WorkflowNode = { id: genId(), type: def.type, position: pos, config: {} };
      history.commit((g) => ({ ...g, nodes: [...g.nodes, newNode] }));
      setSelectedEdgeId(null);
      setSelectedId(newNode.id);
    },
    [history, allowEdit, viewportCenterPosition],
  );

  const addPresetNode = React.useCallback(
    (type: string, label: string, config: Record<string, unknown>) => {
      if (!allowEdit()) return;
      const connect = pendingConnectRef.current;
      pendingConnectRef.current = null;
      setQuickAddContext(null);
      const sourceNode = connect
        ? history.graph.nodes.find((n) => n.id === connect.sourceId)
        : null;
      const pos = sourceNode
        ? {
            x: sourceNode.position.x + 340,
            y:
              sourceNode.position.y +
              (connect?.branch === "false" ? 130 : connect?.branch === "true" ? -70 : 0),
          }
        : viewportCenterPosition();
      const newNode: WorkflowNode = { id: genId(), type, position: pos, config, label };
      history.commit((g) => ({
        nodes: [...g.nodes, newNode],
        edges: sourceNode
          ? [
              ...g.edges,
              {
                id: `e_${Math.random().toString(36).slice(2, 9)}`,
                source: sourceNode.id,
                target: newNode.id,
                branch: connect?.branch,
              },
            ]
          : g.edges,
      }));
      setSelectedEdgeId(null);
      setSelectedId(newNode.id);
      toast.success(`${label} added`);
    },
    [history, allowEdit, viewportCenterPosition],
  );

  const onDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("application/reactflow");
      const def = NODE_REGISTRY_BY_TYPE[type];
      if (!def || !wrapperRef.current) return;
      const bounds = wrapperRef.current.getBoundingClientRect();
      const position = rf.project({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
      addNode(def, position);
    },
    [rf, addNode],
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const patchNode = (id: string, patch: Partial<WorkflowNode>) => {
    if (!allowEdit()) return;
    history.commit((g) => ({
      ...g,
      nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  };
  const deleteNode = React.useCallback(
    (id: string) => {
      if (!allowEdit()) return;
      history.commit((g) => ({
        nodes: g.nodes.filter((n) => n.id !== id),
        edges: g.edges.filter((e) => e.source !== id && e.target !== id),
      }));
      if (selectedId === id) setSelectedId(null);
    },
    [allowEdit, history, selectedId],
  );
  const duplicateNode = React.useCallback(
    (id: string) => {
      if (!allowEdit()) return;
      const src = history.graph.nodes.find((n) => n.id === id);
      if (!src) return;
      const copy: WorkflowNode = {
        ...src,
        id: genId(),
        position: { x: src.position.x + 48, y: src.position.y + 48 },
      };
      history.commit((g) => ({ ...g, nodes: [...g.nodes, copy] }));
      setSelectedEdgeId(null);
      setSelectedId(copy.id);
    },
    [allowEdit, history],
  );

  const onQuickAddFromNode = React.useCallback(
    (sourceId: string, branch?: string) => {
      const src = history.graph.nodes.find((n) => n.id === sourceId);
      const def = src ? NODE_REGISTRY_BY_TYPE[src.type] : undefined;
      const base = src?.label || def?.label || src?.type || "";
      pendingConnectRef.current = { sourceId, branch };
      setQuickAddContext(branch ? `${base} (${branch})` : base || null);
      setShowQuickAdd(true);
    },
    [history.graph.nodes],
  );

  const tidyLayout = React.useCallback(() => {
    if (!allowEdit()) return;
    history.commit((g) => computeTidyLayout(g));
    window.setTimeout(() => rf.fitView({ padding: 0.2, duration: 280 }), 40);
    toast.success(tx("builderInner.toastLayoutTidied"));
  }, [allowEdit, history, rf, tx]);

  const applyTemplate = (tpl: WorkflowTemplate) => {
    if (!allowEdit()) return;
    const idMap = new Map<string, string>();
    const newNodes: WorkflowNode[] = tpl.graph.nodes.map((n) => {
      const nid = genId();
      idMap.set(n.id, nid);
      return { ...n, id: nid };
    });
    const newEdges: WorkflowEdge[] = tpl.graph.edges.map((e) => ({
      id: `e_${Math.random().toString(36).slice(2, 9)}`,
      source: idMap.get(e.source)!,
      target: idMap.get(e.target)!,
      branch: e.branch,
    }));
    history.commit({ nodes: newNodes, edges: newEdges });
    setShowTemplates(false);
    window.setTimeout(() => rf.fitView({ padding: 0.22, duration: 260 }), 40);
    toast.success(`Applied "${tpl.name}"`);
  };

  const publishMutation = useMutation({
    mutationFn: async () => {
      const saved = await persistRef.current();
      if (!saved) throw new Error("Could not save pending changes — publish aborted");
      return publishFn({ data: { automationId: workflowId, activate: true } });
    },
    onSuccess: (res) => {
      toast.success(`Published v${res.version} — status: ${res.status}`);
      qc.invalidateQueries({ queryKey: ["workflow", workflowId] });
      qc.invalidateQueries({ queryKey: ["workflows"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pauseMutation = useMutation({
    mutationFn: () => unpublishFn({ data: { automationId: workflowId, cancelQueued: true } }),
    onSuccess: (res) => {
      toast.success(tx("builderInner.toastWorkflowPaused", { cancelled: res.cancelled }));
      qc.invalidateQueries({ queryKey: ["workflow", workflowId] });
      qc.invalidateQueries({ queryKey: ["workflows"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const testRunFn = useServerFn(testRunWorkflow);
  const [testOpen, setTestOpen] = React.useState(false);
  const [simulateOpen, setSimulateOpen] = React.useState(false);
  const testMutation = useMutation({
    mutationFn: async (input: Record<string, unknown>) =>
      testRunFn({
        data: {
          automationId: workflowId,
          graph: history.graph as unknown as {
            nodes: Record<string, unknown>[];
            edges: Record<string, unknown>[];
          },
          input,
        },
      }),
    onSuccess: () => {
      setSimulateOpen(false);
      setTestOpen(true);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const focusNode = React.useCallback(
    (nodeId: string) => {
      const target = history.graph.nodes.find((n) => n.id === nodeId);
      setSelectedEdgeId(null);
      setSelectedId(nodeId);
      setIssuesOpen(false);
      if (target) {
        rf.setCenter(target.position.x + 142, target.position.y + 80, {
          zoom: 1,
          duration: 300,
        });
      }
    },
    [history.graph.nodes, rf],
  );

  const builderActions = React.useMemo(
    () => ({
      readOnly,
      onDuplicateNode: duplicateNode,
      onDeleteNode: deleteNode,
      onQuickAddFromNode,
    }),
    [readOnly, duplicateNode, deleteNode, onQuickAddFromNode],
  );

  if (isLoading) {
    return (
      <div className="h-content grid place-items-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !automation) {
    return (
      <div className="h-content grid place-items-center p-6">
        <div className="layer-2 max-w-md w-full p-6 text-center space-y-3">
          <div className="mx-auto w-10 h-10 rounded-full bg-amber-500/10 grid place-items-center">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <div className="text-base font-semibold">
            {tx("builderInner.thisWorkflowIsnTAvailable")}
          </div>
          <p className="text-xs text-muted-foreground">
            {isError
              ? ((loadError as Error)?.message ?? "We couldn’t load this workflow.")
              : "It may have been deleted, or it belongs to a different organization than the one you’re currently in. Switch organization from the sidebar and try again."}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              {isFetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {tx("builderInner.retry")}
            </Button>
            <Link to="/automations" className={buttonVariants({ size: "sm" })}>
              <ArrowLeft className="w-3.5 h-3.5" /> {tx("builderInner.backToWorkflows")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const wfStatus = (automation.status as "active" | "paused" | "draft") ?? "draft";
  const selectedEdgeSource = selectedEdge
    ? history.graph.nodes.find((n) => n.id === selectedEdge.source)
    : undefined;
  const selectedEdgeBranches = selectedEdgeSource
    ? getNodeOutputBranches(selectedEdgeSource.type, selectedEdgeSource.config)
    : [];

  return (
    <div className="h-dvh flex flex-col bg-[var(--bg-layer-1)]">
      {/* Pro UI Studio Toolbar — exact h-header (60px) aligned flush with AppSidebar */}
      <header className="h-header border-b border-[var(--hairline)] bg-background flex items-center justify-between px-4 gap-3 shrink-0 min-w-0">
        {/* Left: Back, Workflow Name, Version, Status, Save State */}
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/automations"
            className={buttonVariants({ variant: "tactile", size: "iconSM" })}
            aria-label={tx("builderInner.backToWorkflows")}
            title={tx("builderInner.backToWorkflows")}
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <Input
            value={name}
            disabled={readOnly}
            onChange={(e) => setName(e.target.value)}
            aria-label={tx("newFlowDialog.workflowName")}
            className="h-9 w-[190px] sm:w-[250px] font-heading font-semibold text-foreground text-md px-2.5 border-transparent bg-transparent hover:bg-[var(--bg-layer-2)] focus:bg-[var(--bg-float)]"
          />

          <Badge variant="neutral" size="xs" className="font-mono shrink-0">
            <History className="w-3 h-3 mr-1 opacity-75" />
            {tx("builderInner.versionBadge", { version: automation.version ?? 1 })}
          </Badge>

          <Badge
            variant={
              wfStatus === "active" ? "success" : wfStatus === "paused" ? "warning" : "neutral"
            }
            dot
            size="xs"
            className="capitalize shrink-0"
          >
            {wfStatus}
          </Badge>

          <SaveIndicator state={saveState} dirty={isDirty} />
        </div>

        {/* Right: Primary Buttons + Dropdown on one side, Validation / Errors on the far right */}
        <div className="flex items-center justify-end gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() => {
              if (saveMutation.isPending || readOnly) return;
              saveMutation.mutate();
            }}
            disabled={readOnly || saveMutation.isPending || saveState === "saving" || !isDirty}
            title={unavailableReason ?? (isDirty ? "Save workflow (⌘S)" : "All changes saved")}
          >
            {saveMutation.isPending || saveState === "saving" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {tx("builderInner.save")}
          </Button>

          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() => setSimulateOpen(true)}
            disabled={readOnly || errorCount > 0 || testMutation.isPending}
            title={
              unavailableReason ??
              (errorCount > 0
                ? `Fix ${errorCount} validation ${errorCount === 1 ? "error" : "errors"} before testing`
                : "Test this workflow with sample input")
            }
          >
            {testMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {tx("builderInner.testSimulate")}
          </Button>

          <Button
            size="sm"
            type="button"
            onClick={() => publishMutation.mutate()}
            disabled={readOnly || errorCount > 0 || publishMutation.isPending}
            title={
              unavailableReason ??
              (errorCount > 0
                ? `Fix ${errorCount} validation ${errorCount === 1 ? "error" : "errors"} before publishing`
                : "Publish this workflow")
            }
            className="font-semibold"
          >
            {publishMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            {wfStatus === "active" ? tx("builderInner.updateLive") : tx("builderInner.publish")}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="iconSM"
                aria-label={tx("builderInner.moreActions")}
                title={tx("builderInner.moreActions")}
              >
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {!readOnly && (
                <>
                  <DropdownMenuItem
                    onSelect={() => {
                      pendingConnectRef.current = null;
                      setQuickAddContext(null);
                      setShowQuickAdd(true);
                    }}
                  >
                    <Zap className="mr-2 h-3.5 w-3.5 text-brand" />
                    <span className="flex-1">{tx("builderInner.quickAdd")}</span>
                    <kbd className="text-[11px] font-mono text-muted-foreground">{"⌘K"}</kbd>
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!history.canUndo} onSelect={() => history.undo()}>
                    <Undo2 className="mr-2 h-3.5 w-3.5" />
                    <span className="flex-1">{tx("builderInner.undo")}</span>
                    <kbd className="text-[11px] font-mono text-muted-foreground">{"⌘Z"}</kbd>
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!history.canRedo} onSelect={() => history.redo()}>
                    <Redo2 className="mr-2 h-3.5 w-3.5" />
                    <span className="flex-1">{tx("builderInner.redo")}</span>
                    <kbd className="text-[11px] font-mono text-muted-foreground">{"⌘⇧Z"}</kbd>
                  </DropdownMenuItem>
                  {history.graph.nodes.length > 0 && (
                    <DropdownMenuItem onSelect={tidyLayout}>
                      <Sparkles className="mr-2 h-3.5 w-3.5" />
                      {tx("builderInner.tidyLayout")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem disabled={readOnly} onSelect={() => setShowTemplates(true)}>
                <LayoutTemplate className="mr-2 h-3.5 w-3.5" />
                {tx("builderInner.templates")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => rf.fitView({ padding: 0.22, duration: 260 })}>
                <Maximize2 className="mr-2 h-3.5 w-3.5" />
                {tx("builderInner.fitCanvas")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={copyingLink}
                onSelect={() => {
                  void copyShareLink();
                }}
              >
                <Share2 className="mr-2 h-3.5 w-3.5" />
                {tx("builderInner.copyShareLink")}
              </DropdownMenuItem>
              {wfStatus === "active" && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={readOnly || pauseMutation.isPending}
                    onSelect={() => pauseMutation.mutate()}
                  >
                    <Pause className="mr-2 h-3.5 w-3.5" />
                    {tx("builderInner.pauseWorkflow")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="h-5 w-px bg-[var(--control-border)] mx-0.5" aria-hidden="true" />

          {/* Clickable validation / error summary pill on the far right */}
          <Popover open={issuesOpen} onOpenChange={setIssuesOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-8 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-full"
                title={tx("builderInner.inspectValidation")}
              >
                <ValidationBadge errors={errorCount} warnings={warnCount} />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--hairline)] flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  {tx("builderInner.validationSummary")}
                </span>
                <ValidationBadge errors={errorCount} warnings={warnCount} />
              </div>
              {issues.length === 0 ? (
                <div className="p-4 text-xs text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{tx("builderInner.allChecksPassed")}</span>
                </div>
              ) : (
                <ScrollArea type="hover" viewportClassName="max-h-64 [&>div]:!block">
                  <ul className="divide-y divide-[var(--hairline)]">
                    {issues.map((issue, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => {
                            if (issue.nodeId) focusNode(issue.nodeId);
                          }}
                          className={cn(
                            "w-full text-left px-3.5 py-2.5 text-xs flex items-start gap-2 hover:bg-[var(--bg-row-hover)] transition-colors",
                            issue.level === "error"
                              ? "text-rose-700 dark:text-rose-300"
                              : "text-amber-700 dark:text-amber-300",
                          )}
                        >
                          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current shrink-0" />
                          <span className="leading-snug">{issue.message}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {/* Read-only banner */}
      {readOnly && readOnlyReason ? (
        <div
          id="workflow-readonly-reason"
          data-testid="workflow-readonly-banner"
          data-readonly-kind={isUnavailable ? "workspace-mismatch" : "no-write-permission"}
          role="status"
          className="shrink-0 flex items-start gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-400"
        >
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <div className="text-base font-semibold">
              {isUnavailable
                ? "Read-only: not available in this workspace"
                : "Read-only: view access"}
            </div>
            <p className="text-xs opacity-90">
              {tx("builderInner.savingPublishingTestingAndEditing", { readOnlyReason })}
            </p>
          </div>
          <Link
            to="/automations"
            className="ml-auto shrink-0 inline-flex items-center gap-1 rounded-control border border-amber-500/40 px-2.5 py-1 text-xs font-medium hover:bg-amber-500/15 transition"
          >
            <ArrowLeft className="w-3 h-3" /> {tx("builderInner.backToWorkflows")}
          </Link>
        </div>
      ) : null}

      <TestRunDrawer
        open={testOpen}
        onClose={() => setTestOpen(false)}
        result={testMutation.data}
        pending={testMutation.isPending}
        nodes={history.graph.nodes}
        onFocusNode={focusNode}
      />

      <div className="flex-1 flex min-h-0">
        {!readOnly && paletteOpen ? (
          <NodePalette onAdd={(def) => addNode(def)} onCollapse={() => setPaletteOpen(false)} />
        ) : null}

        <div
          ref={wrapperRef}
          className="flex-1 relative min-w-0"
          onDrop={onDrop}
          onDragOver={onDragOver}
        >
          {!readOnly && !paletteOpen ? (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={tx("nodePalette.expandPalette")}
              title={tx("nodePalette.expandPalette")}
              className={cn(
                "absolute left-0 top-3.5 z-20 inline-flex items-center gap-2 rounded-r-full",
                "h-9 pl-2.5 pr-3.5 bg-background text-xs font-semibold text-foreground",
                "border border-l-0 border-[var(--hairline)]",
                "shadow-[0_10px_24px_-6px_rgba(15,23,42,0.16)]",
                "hover:bg-[var(--bg-layer-2)] hover:text-brand transition-all duration-200",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]",
              )}
            >
              <PanelLeftOpen className="w-4 h-4 text-brand shrink-0" />
              <span>{tx("nodePalette.nodes")}</span>
            </button>
          ) : null}

          <BuilderActionsContext.Provider value={builderActions}>
            <ReactFlow
              nodes={rfNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onNodeDragStop={onNodeDragStop}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, n) => {
                setSelectedEdgeId(null);
                setSelectedId(n.id);
              }}
              onEdgeClick={(_, edge) => {
                setSelectedId(null);
                setSelectedEdgeId(edge.id);
              }}
              nodesDraggable={!readOnly}
              nodesConnectable={!readOnly}
              edgesUpdatable={!readOnly}
              deleteKeyCode={readOnly ? null : undefined}
              onPaneClick={() => {
                setSelectedId(null);
                setSelectedEdgeId(null);
              }}
              fitView
              fitViewOptions={FIT_VIEW_OPTIONS}
              proOptions={PRO_OPTIONS}
              minZoom={0.2}
              onlyRenderVisibleElements
              maxZoom={2}
              defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
              className="wf-builder-flow"
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={12}
                size={1.3}
                color="color-mix(in srgb, var(--text-muted) 36%, transparent)"
              />
              <Controls position="bottom-left" showInteractive={false} />
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                maskColor="color-mix(in srgb, var(--bg-layer-1) 78%, transparent)"
                nodeColor={(n) => {
                  const kind =
                    NODE_REGISTRY_BY_TYPE[(n.data as WFNodeData)?.type]?.kind ?? "action";
                  return kind === "trigger"
                    ? "#10b981"
                    : kind === "logic"
                      ? "#f59e0b"
                      : kind === "ai"
                        ? "#d946ef"
                        : "#0ea5e9";
                }}
              />

              {/* Selected Edge Inspector Pill */}
              {selectedEdge && !readOnly && (
                <Panel position="bottom-center" className="mb-4">
                  <div className="elevated-float rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground pl-1">
                      <GitBranch className="w-3.5 h-3.5 text-brand" />
                      {tx("builderInner.connection")}
                    </span>
                    <SelectMenu
                      value={selectedEdge.branch ?? ""}
                      onChange={(e) =>
                        updateEdgeBranch(selectedEdge.id, e.target.value || undefined)
                      }
                      style={{ borderRadius: 9999 }}
                      className="h-8 text-xs w-auto min-w-[152px]"
                    >
                      <option value="">{tx("builderInner.defaultBranch")}</option>
                      {selectedEdgeBranches.length > 0 ? (
                        selectedEdgeBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="true">{tx("builderInner.branchTrue")}</option>
                          <option value="false">{tx("builderInner.branchFalse")}</option>
                        </>
                      )}
                    </SelectMenu>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteEdgeById(selectedEdge.id)}
                      className="rounded-full bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 hover:text-rose-700 dark:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {tx("nodeInspector.delete")}
                    </Button>
                  </div>
                </Panel>
              )}

              {/* Empty canvas guidance card */}
              {history.graph.nodes.length === 0 && (
                <Panel position="top-center" className="mt-20">
                  <div className="layer-2 max-w-md px-6 py-6 text-center animate-fade-in">
                    <div className="mx-auto w-11 h-11 rounded-[10px] bg-[var(--brand-soft)] text-brand grid place-items-center mb-3">
                      <Workflow className="w-5 h-5" />
                    </div>
                    <div className=" font-semibold text-foreground">
                      {tx("builderInner.startBuildingYourWorkflow")}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      {tx("builderInner.dragANodeFromThe")}
                    </div>
                    <div className="flex items-center justify-center gap-2 mt-4">
                      <Button size="sm" onClick={() => setShowTemplates(true)}>
                        <LayoutTemplate className="w-3.5 h-3.5" />{" "}
                        {tx("builderInner.browseTemplates")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          pendingConnectRef.current = null;
                          setQuickAddContext(null);
                          setShowQuickAdd(true);
                        }}
                      >
                        <Zap className="w-3.5 h-3.5" /> {tx("builderInner.quickAdd")}
                      </Button>
                    </div>
                  </div>
                </Panel>
              )}
            </ReactFlow>
          </BuilderActionsContext.Provider>
        </div>

        {selectedNode && (
          <NodeInspector
            key={selectedNode.id}
            node={selectedNode}
            onChange={(patch) => patchNode(selectedNode.id, patch)}
            onClose={() => setSelectedId(null)}
            onDelete={() => deleteNode(selectedNode.id)}
            onDuplicate={() => duplicateNode(selectedNode.id)}
            issues={issues.filter((i) => i.nodeId === selectedNode.id)}
            upstreamNodes={upstreamNodes}
            readOnly={readOnly}
            readOnlyReason={readOnlyReason}
          />
        )}
      </div>

      <TemplateGallery
        open={showTemplates}
        onClose={() => setShowTemplates(false)}
        onApply={applyTemplate}
      />
      <QuickAddPicker
        open={showQuickAdd}
        onClose={() => {
          pendingConnectRef.current = null;
          setQuickAddContext(null);
          setShowQuickAdd(false);
        }}
        onPick={addPresetNode}
        contextLabel={quickAddContext}
      />
      <SimulateRunDialog
        open={simulateOpen}
        onClose={() => setSimulateOpen(false)}
        onRun={(input) => testMutation.mutate(input)}
        running={testMutation.isPending}
      />
    </div>
  );
}

function SaveIndicator({
  state,
  dirty,
}: {
  state: "idle" | "saving" | "saved" | "error";
  dirty: boolean;
}) {
  const { t: tx } = useTranslation("automations");
  if (state === "saving") {
    return (
      <Badge variant="neutral" size="xs" className="gap-1">
        <Loader2 className="w-3 h-3 animate-spin" /> {tx("saveIndicator.saving")}
      </Badge>
    );
  }
  if (state === "error") {
    return (
      <Badge variant="danger" size="xs" dot>
        {tx("saveIndicator.saveError")}
      </Badge>
    );
  }
  if (dirty) {
    return (
      <Badge variant="warning" size="xs" dot>
        {tx("saveIndicator.unsaved")}
      </Badge>
    );
  }
  if (state === "saved") {
    return (
      <Badge variant="success" size="xs" className="gap-1">
        <CheckCircle2 className="w-3 h-3" /> {tx("saveIndicator.saved")}
      </Badge>
    );
  }
  return null;
}

function ValidationBadge({ errors, warnings }: { errors: number; warnings: number }) {
  const { t: tx } = useTranslation("automations");
  if (errors === 0 && warnings === 0) {
    return (
      <Badge variant="success" className="h-8 px-3 gap-1.5 cursor-pointer text-xs">
        <CheckCircle2 className="w-3.5 h-3.5" /> {tx("validationBadge.valid")}
      </Badge>
    );
  }
  return (
    <Badge
      variant={errors > 0 ? "danger" : "warning"}
      className="h-8 px-3 gap-1.5 cursor-pointer text-xs"
    >
      <AlertTriangle className="w-3.5 h-3.5" />
      {errors > 0
        ? `${errors} error${errors > 1 ? "s" : ""}`
        : `${warnings} warning${warnings > 1 ? "s" : ""}`}
    </Badge>
  );
}

type TestRunStep = {
  node_id: string;
  node_type: string;
  status: string;
  output: unknown;
  error: unknown;
  duration_ms: number | null;
  sort_order: number;
};

type TestRunResult = {
  runId: string;
  status: string;
  error?: { message: string; nodeId?: string } | null;
  durationMs?: number;
  steps: TestRunStep[];
};

function TestRunDrawer({
  open,
  onClose,
  result,
  pending,
  nodes,
  onFocusNode,
}: {
  open: boolean;
  onClose: () => void;
  result?: TestRunResult;
  pending: boolean;
  nodes: WorkflowNode[];
  onFocusNode?: (nodeId: string) => void;
}) {
  const { t: tx } = useTranslation("automations");
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent
        side="right"
        aria-label={tx("testRunDrawer.testRunResults")}
        className="sm:max-w-[440px] p-0 flex flex-col bg-background"
      >
        <header className="h-12 px-4 flex items-center justify-between border-b border-[var(--hairline)] bg-background shrink-0">
          <div className="flex items-center gap-2">
            <Play className="w-4 h-4 text-brand" />
            <SheetTitle className="text-base">{tx("testRunDrawer.testRun")}</SheetTitle>
            {result && (
              <Badge variant={result.status === "success" ? "success" : "danger"} size="xs">
                {result.status}
              </Badge>
            )}
          </div>
          <Button
            size="iconXS"
            variant="close"
            onClick={onClose}
            aria-label={tx("testRunDrawer.close")}
          >
            <XIcon className="w-4 h-4" />
          </Button>
        </header>
        <div className="flex-1 overflow-auto p-4 space-y-3">
          {pending && (
            <div className="flex items-center gap-2 text-base text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> {tx("testRunDrawer.running")}
            </div>
          )}
          {result?.error && (
            <div className="rounded-[12px] bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600">
              <div className="font-medium mb-1">{tx("testRunDrawer.executionFailed")}</div>
              <div>{result.error.message}</div>
            </div>
          )}
          {result && (
            <div className="text-xs text-muted-foreground">
              {tx("testRunDrawer.summary", {
                durationMs: result.durationMs ?? 0,
                count: result.steps.length,
              })}
            </div>
          )}
          <ol className="space-y-2">
            {result?.steps.map((s) => {
              const node = nodes.find((n) => n.id === s.node_id);
              const def = NODE_REGISTRY_BY_TYPE[s.node_type];
              const stepTitle = node?.label || def?.label || s.node_type;
              return (
                <li
                  key={`${s.sort_order}-${s.node_id}`}
                  className="layer-2 p-3 transition-colors hover:bg-[var(--bg-float)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onFocusNode?.(s.node_id);
                      onClose();
                    }}
                    title={tx("testRunDrawer.clickToInspect")}
                    className="w-full text-left flex items-center justify-between gap-2 focus:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">
                        {s.sort_order + 1}. {stepTitle}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground/80 truncate mt-0.5">
                        {s.node_type} · {s.duration_ms ?? 0}
                        {tx("testRunDrawer.ms")}
                      </div>
                    </div>
                    <Badge
                      size="xs"
                      variant={
                        s.status === "success"
                          ? "success"
                          : s.status === "failed"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {s.status}
                    </Badge>
                  </button>
                  {!!s.output && (
                    <pre className="mt-2 text-xs bg-[var(--bg-recessed)] bg-card border border border-[var(--hairline)] rounded-[10px] p-2 overflow-auto max-h-32">
                      {JSON.stringify(s.output, null, 2)}
                    </pre>
                  )}
                  {!!s.error && (
                    <pre className="mt-2 text-xs bg-rose-500/5 border border-rose-500/20 text-rose-600 rounded-[10px] p-2 overflow-auto max-h-32">
                      {JSON.stringify(s.error, null, 2)}
                    </pre>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </SheetContent>
    </Sheet>
  );
}

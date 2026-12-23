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
  useNodesState,
  applyEdgeChanges,
  useReactFlow,
  MarkerType,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from "reactflow";
import "reactflow/dist/style.css";
import "./chatbot-builder.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy as CopyIcon,
  Download,
  History,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MoreHorizontal,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFlowHistory } from "@/hooks/use-flow-history";
import {
  EMPTY_FLOW,
  NODE_DEF_BY_TYPE,
  computeChatbotTidyLayout,
  validateFlow,
  genFlowId,
  type ChatbotFlow,
  type ChatbotNode,
  type ChatbotEdge,
  type ChatbotNodeDef,
  type ChatbotFlowTemplate,
} from "@/lib/chatbots/flow-types";
import { ChatbotActionsProvider } from "./chatbot-actions-context";
import { ChatbotFlowNode, type ChatbotNodeData } from "./chatbot-node";
import { ChatbotNodePalette } from "./chatbot-node-palette";
import { ChatbotNodeInspector } from "./chatbot-node-inspector";
import { ChatbotTemplatesDialog } from "./chatbot-templates-dialog";
import { ChatbotTestDrawer } from "./chatbot-test-drawer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { sbAny } from "@/lib/supabase/untyped";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";

const nodeTypes = { cb: ChatbotFlowNode };
const FIT_VIEW_OPTIONS = { padding: 0.22, maxZoom: 1.15 };
const PRO_OPTIONS = { hideAttribution: true };
const DEFAULT_EDGE_OPTIONS = { type: "smoothstep", animated: true } as const;

function cloneConfig(config: Record<string, unknown> | undefined): Record<string, unknown> {
  try {
    return structuredClone(config ?? {});
  } catch {
    return JSON.parse(JSON.stringify(config ?? {})) as Record<string, unknown>;
  }
}

function toRF(
  flow: ChatbotFlow,
  invalidIds: Set<string>,
  selectedId: string | null,
  selectedEdgeId: string | null,
): { nodes: Node<ChatbotNodeData>[]; edges: Edge[] } {
  return {
    nodes: (flow.nodes ?? []).map((n) => ({
      id: n.id,
      type: "cb",
      position: n.position ?? { x: 120, y: 120 },
      selected: n.id === selectedId,
      data: {
        type: n.type,
        label: n.label,
        config: n.config ?? {},
        hasError: invalidIds.has(n.id),
      },
    })),
    edges: (flow.edges ?? []).map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      label: e.label,
      selected: e.id === selectedEdgeId,
      type: "smoothstep",
      animated: true,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { strokeWidth: e.id === selectedEdgeId ? 2.5 : 2 },
    })),
  };
}

function fromRF(nodes: Node<ChatbotNodeData>[], edges: Edge[]): ChatbotFlow {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.data.type,
      position: n.position,
      config: n.data.config ?? {},
      label: n.data.label,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: (e.sourceHandle as string | null | undefined) ?? undefined,
      label: typeof e.label === "string" ? e.label : undefined,
    })),
  };
}

export function ChatbotBuilder({ botId }: { botId: string }) {
  return (
    <ReactFlowProvider>
      <BuilderInner botId={botId} />
    </ReactFlowProvider>
  );
}

type BotRow = {
  id: string;
  name: string;
  workspace_id: string;
  flow: unknown;
  status: string;
  updated_at: string;
};

function BuilderInner({ botId }: { botId: string }) {
  const { t: tx } = useTranslation("chatbots");
  const fmtZoned = useZonedDateFormatter();
  const qc = useQueryClient();
  const rf = useReactFlow();
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const lastSavedJson = React.useRef<string>("");

  const { data: bot, isLoading } = useQuery({
    queryKey: ["chatbot", botId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chatbots")
        .select("id, name, workspace_id, flow, status, updated_at")
        .eq("id", botId)
        .single();
      if (error) throw error;
      return data as BotRow;
    },
  });

  const versionsQ = useQuery({
    queryKey: ["chatbot-versions", botId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chatbot_flow_versions")
        .select("id, version, label, published, created_at")
        .eq("chatbot_id", botId)
        .order("version", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

  const history = useFlowHistory<ChatbotFlow>(EMPTY_FLOW);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = React.useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = React.useState(true);
  const [issuesOpen, setIssuesOpen] = React.useState(false);
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [showTemplates, setShowTemplates] = React.useState(false);
  const [showTest, setShowTest] = React.useState(false);
  const [showVersions, setShowVersions] = React.useState(false);
  const clipboard = React.useRef<ChatbotNode | null>(null);
  const initialized = React.useRef(false);
  const hydrationPending = React.useRef(false);

  React.useEffect(() => {
    if (!bot || initialized.current) return;
    initialized.current = true;
    const raw = (bot.flow as ChatbotFlow | null) ?? EMPTY_FLOW;
    const normalized: ChatbotFlow = {
      nodes: Array.isArray(raw?.nodes) ? raw.nodes : [],
      edges: Array.isArray(raw?.edges) ? raw.edges : [],
    };
    lastSavedJson.current = JSON.stringify(normalized);
    hydrationPending.current = true;
    history.reset(normalized);
    setSaveState("saved");
    if (normalized.nodes.length === 0) setShowTemplates(true);
  }, [bot, history]);

  const issues = React.useMemo(() => validateFlow(history.state), [history.state]);
  const invalidIds = React.useMemo(() => {
    const s = new Set<string>();
    for (const i of issues) if (i.nodeId && i.level === "error") s.add(i.nodeId);
    return s;
  }, [issues]);
  const errorCount = issues.filter((i) => i.level === "error").length;
  const warnCount = issues.filter((i) => i.level === "warning").length;

  const { nodes, edges } = React.useMemo(
    () => toRF(history.state, invalidIds, selectedId, selectedEdgeId),
    [history.state, invalidIds, selectedId, selectedEdgeId],
  );
  const selectedNode = selectedId
    ? (history.state.nodes.find((n) => n.id === selectedId) ?? null)
    : null;
  const selectedNodeIssues = React.useMemo(
    () => (selectedId ? issues.filter((i) => i.nodeId === selectedId) : []),
    [issues, selectedId],
  );
  const selectedEdge = selectedEdgeId
    ? (history.state.edges.find((e) => e.id === selectedEdgeId) ?? null)
    : null;

  const persistFlowNow = React.useCallback(
    async (flowSnapshot: ChatbotFlow) => {
      const json = JSON.stringify(flowSnapshot);
      setSaveState("saving");
      const { error } = await supabase
        .from("chatbots")
        .update({ flow: flowSnapshot as unknown as never })
        .eq("id", botId);
      if (error) {
        setSaveState("error");
        toast.error(tx("builderInner.toastAutosaveFailed"));
        return false;
      }
      lastSavedJson.current = json;
      setSaveState("saved");
      return true;
    },
    [botId, tx],
  );

  // Autosave (debounced) — skipped when state already matches persisted flow
  React.useEffect(() => {
    if (!initialized.current) return;
    const json = JSON.stringify(history.state);
    if (hydrationPending.current) {
      if (json === lastSavedJson.current) hydrationPending.current = false;
      return;
    }
    if (json === lastSavedJson.current) {
      setSaveState((cur) => (cur === "saving" ? "saved" : cur));
      return;
    }
    setSaveState("saving");
    const t = setTimeout(() => {
      void persistFlowNow(history.state);
    }, 850);
    return () => clearTimeout(t);
  }, [history.state, persistFlowNow]);

  const deleteNode = React.useCallback(
    (id: string) => {
      history.commit((g) => ({
        nodes: g.nodes.filter((n) => n.id !== id),
        edges: g.edges.filter((e) => e.source !== id && e.target !== id),
      }));
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [history],
  );

  const duplicateNode = React.useCallback(
    (id: string) => {
      const src = history.state.nodes.find((n) => n.id === id);
      if (!src) return;
      const copy: ChatbotNode = {
        ...src,
        id: genFlowId(),
        position: { x: src.position.x + 48, y: src.position.y + 48 },
        config: cloneConfig(src.config),
      };
      history.commit((g) => ({ ...g, nodes: [...g.nodes, copy] }));
      setSelectedId(copy.id);
      setSelectedEdgeId(null);
    },
    [history],
  );

  const deleteEdge = React.useCallback(
    (edgeId: string) => {
      history.commit((g) => ({
        ...g,
        edges: g.edges.filter((e) => e.id !== edgeId),
      }));
      setSelectedEdgeId((cur) => (cur === edgeId ? null : cur));
    },
    [history],
  );

  // Keyboard shortcuts
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      )
        return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistFlowNow(history.state);
      } else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        history.undo();
      } else if (
        mod &&
        (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))
      ) {
        e.preventDefault();
        history.redo();
      } else if (mod && e.key.toLowerCase() === "c" && selectedNode) {
        clipboard.current = { ...selectedNode, config: cloneConfig(selectedNode.config) };
        toast.success(tx("builderInner.toastNodeCopied"));
      } else if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        const src = clipboard.current;
        const copy: ChatbotNode = {
          ...src,
          id: genFlowId(),
          position: { x: src.position.x + 48, y: src.position.y + 48 },
          config: cloneConfig(src.config),
        };
        history.commit((g) => ({ ...g, nodes: [...g.nodes, copy] }));
        setSelectedId(copy.id);
        setSelectedEdgeId(null);
      } else if (mod && e.key.toLowerCase() === "d" && selectedNode) {
        e.preventDefault();
        duplicateNode(selectedNode.id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId) deleteNode(selectedId);
        else if (selectedEdgeId) deleteEdge(selectedEdgeId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    selectedId,
    selectedEdgeId,
    selectedNode,
    history,
    duplicateNode,
    deleteNode,
    deleteEdge,
    persistFlowNow,
    tx,
  ]);

  const [rfNodes, setRfNodes, onRfNodesChange] = useNodesState(nodes);
  React.useEffect(() => {
    setRfNodes(nodes);
  }, [nodes, setRfNodes]);

  const onNodesChange = React.useCallback(
    (changes: NodeChange[]) => {
      onRfNodesChange(changes);
      if (changes.some((c) => c.type === "remove")) {
        const next = applyNodeChanges(changes, rfNodes);
        history.commit(fromRF(next, edges));
      }
    },
    [rfNodes, edges, history, onRfNodesChange],
  );
  const onNodeDragStop = React.useCallback(
    (_: React.MouseEvent, dragged: { id: string; position: { x: number; y: number } }) => {
      const next = rfNodes.map((n) =>
        n.id === dragged.id ? { ...n, position: dragged.position } : n,
      );
      history.commit(fromRF(next, edges));
    },
    [rfNodes, edges, history],
  );
  const onEdgesChange = React.useCallback(
    (changes: EdgeChange[]) => {
      if (!changes.some((c) => c.type === "remove")) return;
      const next = applyEdgeChanges(changes, edges);
      history.commit(fromRF(nodes, next));
    },
    [nodes, edges, history],
  );
  const onConnect = React.useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || conn.source === conn.target) return;
      const sourceNode = history.state.nodes.find((n) => n.id === conn.source);
      let label: string | undefined;
      if (conn.sourceHandle === "true") label = "true";
      else if (conn.sourceHandle === "false") label = "false";
      else if (conn.sourceHandle?.startsWith("btn-") && sourceNode) {
        const idx = Number(conn.sourceHandle.slice(4));
        const choices = (
          sourceNode.type === "button" ? sourceNode.config.buttons : sourceNode.config.replies
        ) as string[] | undefined;
        if (!Number.isNaN(idx) && choices?.[idx]) label = choices[idx];
      }
      const next = addEdge(
        {
          ...conn,
          id: `e_${Math.random().toString(36).slice(2, 9)}`,
          type: "smoothstep",
          animated: true,
          label,
          markerEnd: { type: MarkerType.ArrowClosed },
        },
        edges,
      );
      history.commit(fromRF(nodes, next));
    },
    [edges, nodes, history],
  );

  const addNode = React.useCallback(
    (def: ChatbotNodeDef, pos?: { x: number; y: number }) => {
      let position = pos;
      if (!position && wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const center = rf.project({
          x: rect.width / 2 - 130 + (history.state.nodes.length % 5) * 28,
          y: rect.height / 2 - 60 + (history.state.nodes.length % 5) * 22,
        });
        position = { x: Math.round(center.x), y: Math.round(center.y) };
      }
      const node: ChatbotNode = {
        id: genFlowId(),
        type: def.type,
        position: position ?? { x: 240, y: 160 },
        config: cloneConfig(def.defaults),
      };
      history.commit((g) => ({ ...g, nodes: [...g.nodes, node] }));
      setSelectedId(node.id);
      setSelectedEdgeId(null);
    },
    [history, rf],
  );

  const onDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("application/reactflow");
      const def = NODE_DEF_BY_TYPE[type as keyof typeof NODE_DEF_BY_TYPE];
      if (!def || !wrapperRef.current) return;
      const bounds = wrapperRef.current.getBoundingClientRect();
      const position = rf.project({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
      addNode(def, position);
    },
    [rf, addNode],
  );

  const patchNode = (id: string, patch: Partial<ChatbotNode>) => {
    history.commit((g) => ({
      ...g,
      nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  };

  const focusNode = React.useCallback(
    (nodeId: string) => {
      const target = history.state.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      setSelectedId(nodeId);
      setSelectedEdgeId(null);
      setIssuesOpen(false);
      rf.setCenter(target.position.x + 136, target.position.y + 60, {
        zoom: 1,
        duration: 280,
      });
    },
    [history.state.nodes, rf],
  );

  const tidyLayout = React.useCallback(() => {
    if (history.state.nodes.length === 0) return;
    history.commit((g) => computeChatbotTidyLayout(g));
    requestAnimationFrame(() => rf.fitView({ padding: 0.22, duration: 280 }));
  }, [history, rf]);

  const applyTemplate = (t: ChatbotFlowTemplate) => {
    const idMap = new Map<string, string>();
    const newNodes: ChatbotNode[] = t.flow.nodes.map((n) => {
      const nid = genFlowId();
      idMap.set(n.id, nid);
      return { ...n, id: nid, config: cloneConfig(n.config) };
    });
    const newEdges: ChatbotEdge[] = t.flow.edges
      .map((e) => ({
        id: `e_${Math.random().toString(36).slice(2, 9)}`,
        source: idMap.get(e.source)!,
        target: idMap.get(e.target)!,
        sourceHandle: e.sourceHandle,
        label: e.label,
      }))
      .filter((e) => Boolean(e.source && e.target));
    history.commit({ nodes: newNodes, edges: newEdges });
    setSelectedId(null);
    setSelectedEdgeId(null);
    setShowTemplates(false);
    toast.success(`Applied "${t.name}"`);
    requestAnimationFrame(() => rf.fitView({ padding: 0.22, duration: 280 }));
  };

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!bot) throw new Error("bot missing");
      await persistFlowNow(history.state);
      const nextVersion = ((versionsQ.data?.[0]?.version ?? 0) as number) + 1;
      const { error } = await sbAny(supabase)
        .from("chatbot_flow_versions")
        .insert({
          chatbot_id: bot.id,
          workspace_id: bot.workspace_id,
          version: nextVersion,
          flow: history.state as unknown as never,
          published: true,
          label: `v${nextVersion}`,
        });
      if (error) throw error;
      await sbAny(supabase).from("chatbots").update({ status: "active" }).eq("id", bot.id);
      return nextVersion;
    },
    onSuccess: (v) => {
      toast.success(`Published v${v}`);
      qc.invalidateQueries({ queryKey: ["chatbot-versions", botId] });
      qc.invalidateQueries({ queryKey: ["chatbot", botId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveVersion = useMutation({
    mutationFn: async () => {
      if (!bot) throw new Error("bot missing");
      const nextVersion = ((versionsQ.data?.[0]?.version ?? 0) as number) + 1;
      const { error } = await sbAny(supabase)
        .from("chatbot_flow_versions")
        .insert({
          chatbot_id: bot.id,
          workspace_id: bot.workspace_id,
          version: nextVersion,
          flow: history.state as unknown as never,
          label: `Snapshot v${nextVersion}`,
        });
      if (error) throw error;
      return nextVersion;
    },
    onSuccess: () => {
      toast.success(tx("builderInner.toastSnapshotSaved"));
      qc.invalidateQueries({ queryKey: ["chatbot-versions", botId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const restoreVersion = async (versionId: string) => {
    const { data, error } = await sbAny(supabase)
      .from("chatbot_flow_versions")
      .select("flow, version")
      .eq("id", versionId)
      .single();
    if (error || !data) {
      toast.error(tx("builderInner.toastFailedToRestore"));
      return;
    }
    history.commit(data.flow as unknown as ChatbotFlow);
    toast.success(`Restored v${data.version}`);
    setShowVersions(false);
    requestAnimationFrame(() => rf.fitView({ padding: 0.22, duration: 280 }));
  };

  const cloneBot = useMutation({
    mutationFn: async () => {
      if (!bot) throw new Error("bot missing");
      const { data, error } = await sbAny(supabase)
        .from("chatbots")
        .insert({
          workspace_id: bot.workspace_id,
          name: `${bot.name} (copy)`,
          flow: history.state as unknown as never,
          status: "draft",
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (newId) => {
      toast.success(tx("builderInner.toastCloned"));
      window.location.href = `/chatbots/${newId}/builder`;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(history.state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bot?.name ?? "chatbot"}-flow.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as ChatbotFlow;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error("Invalid flow file: missing nodes or edges arrays");
        }
        history.commit(parsed);
        setSelectedId(null);
        setSelectedEdgeId(null);
        toast.success(tx("builderInner.toastImported"));
        requestAnimationFrame(() => rf.fitView({ padding: 0.22, duration: 280 }));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Import failed");
      }
    };
    reader.readAsText(file);
  };

  const builderActions = React.useMemo(
    () => ({ onDuplicateNode: duplicateNode, onDeleteNode: deleteNode }),
    [duplicateNode, deleteNode],
  );

  if (isLoading || !bot) {
    return (
      <div className="h-dvh grid place-items-center bg-[var(--bg-layer-1)]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const edgeSourceLabel = selectedEdge
    ? (history.state.nodes.find((n) => n.id === selectedEdge.source)?.label ??
      NODE_DEF_BY_TYPE[
        history.state.nodes.find((n) => n.id === selectedEdge.source)?.type ?? "start"
      ]?.label ??
      "Node")
    : "";
  const edgeTargetLabel = selectedEdge
    ? (history.state.nodes.find((n) => n.id === selectedEdge.target)?.label ??
      NODE_DEF_BY_TYPE[history.state.nodes.find((n) => n.id === selectedEdge.target)?.type ?? "end"]
        ?.label ??
      "Node")
    : "";

  return (
    <div className="h-dvh min-h-0 flex flex-col bg-[var(--bg-layer-1)]">
      {/* Pro UI Studio Toolbar */}
      <header className="h-header border-b border-[var(--hairline)] bg-background flex items-center justify-between px-4 gap-3 shrink-0 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/chatbots/$botId"
            params={{ botId }}
            className={buttonVariants({ variant: "tactile", size: "iconSM" })}
            aria-label={tx("builderInner.back")}
            title={tx("builderInner.back")}
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="font-heading font-semibold text-foreground text-md truncate max-w-[240px]">
            {bot.name}
          </div>
          <Badge
            variant={bot.status === "active" ? "success" : "neutral"}
            dot
            size="xs"
            className="capitalize shrink-0"
          >
            {bot.status}
          </Badge>
          <SaveIndicator state={saveState} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void persistFlowNow(history.state)}
            disabled={saveState === "saving"}
            title={tx("builderInner.saveFlowHotkey")}
          >
            <Save className="w-3.5 h-3.5" />
            {tx("builderInner.save")}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowTest(true)}
            disabled={errorCount > 0}
          >
            <Play className="w-3.5 h-3.5" />
            {tx("builderInner.test")}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => publishMutation.mutate()}
            disabled={errorCount > 0 || publishMutation.isPending}
            className="font-semibold"
          >
            {publishMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            {tx("builderInner.publish")}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJson(f);
              e.target.value = "";
            }}
          />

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
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem disabled={!history.canUndo} onSelect={() => history.undo()}>
                <Undo2 className="w-3.5 h-3.5 mr-2" />
                <span className="flex-1">{tx("builderInner.undo")}</span>
                <kbd className="text-[11px] font-mono text-muted-foreground">⌘Z</kbd>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!history.canRedo} onSelect={() => history.redo()}>
                <Redo2 className="w-3.5 h-3.5 mr-2" />
                <span className="flex-1">{tx("builderInner.redo")}</span>
                <kbd className="text-[11px] font-mono text-muted-foreground">⌘⇧Z</kbd>
              </DropdownMenuItem>
              {history.state.nodes.length > 0 && (
                <DropdownMenuItem onSelect={tidyLayout}>
                  <Sparkles className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.tidyLayout")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => rf.fitView({ padding: 0.22, duration: 260 })}>
                <Maximize2 className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.fitCanvas")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setShowTemplates(true)}>
                <LayoutTemplate className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.templates")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowVersions(true)}>
                <History className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.history")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => saveVersion.mutate()}>
                <Save className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.snapshot")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={exportJson}>
                <Download className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.export")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}>
                <Upload className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.import")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => cloneBot.mutate()}>
                <CopyIcon className="w-3.5 h-3.5 mr-2" /> {tx("builderInner.clone")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="h-5 w-px bg-[var(--control-border)] mx-0.5" aria-hidden="true" />

          <Popover open={issuesOpen} onOpenChange={setIssuesOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-8 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-full"
                title="Inspect flow validation issues"
              >
                <ValidationBadge errors={errorCount} warnings={warnCount} />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--hairline)] flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  {tx("builderInner.flowValidation")}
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
                          className={`w-full text-left px-3.5 py-2.5 text-xs flex items-start gap-2 hover:bg-[var(--bg-row-hover)] transition-colors ${
                            issue.level === "error"
                              ? "text-rose-700 dark:text-rose-300"
                              : "text-amber-700 dark:text-amber-300"
                          }`}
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

      <div className="flex-1 flex min-h-0">
        {paletteOpen && (
          <ChatbotNodePalette onAdd={(d) => addNode(d)} onCollapse={() => setPaletteOpen(false)} />
        )}

        <div
          ref={wrapperRef}
          className="flex-1 relative min-w-0 min-h-0"
          onDrop={onDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
        >
          <ChatbotActionsProvider value={builderActions}>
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
              onPaneClick={() => {
                setSelectedId(null);
                setSelectedEdgeId(null);
              }}
              fitView
              fitViewOptions={FIT_VIEW_OPTIONS}
              proOptions={PRO_OPTIONS}
              minZoom={0.2}
              maxZoom={2.2}
              defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
              className="cb-builder-flow"
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={14}
                size={1.2}
                color="color-mix(in srgb, var(--text-muted) 32%, transparent)"
              />
              <Controls position="bottom-left" showInteractive={false} />
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                maskColor="color-mix(in srgb, var(--bg-layer-1) 78%, transparent)"
                nodeColor={(n) =>
                  NODE_DEF_BY_TYPE[(n.data as ChatbotNodeData)?.type]?.accent ?? "#64748b"
                }
              />

              {!paletteOpen && (
                <Panel position="top-left" className="m-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="white"
                    onClick={() => setPaletteOpen(true)}
                    className="rounded-full shadow-md"
                  >
                    <PanelLeftOpen className="w-3.5 h-3.5" />
                    {tx("chatbotNodePalette.nodes")}
                  </Button>
                </Panel>
              )}

              {selectedEdge && (
                <Panel position="bottom-center" className="mb-4">
                  <div className="elevated-float rounded-full px-3.5 py-1.5 flex items-center gap-2.5 text-xs">
                    <span className="font-medium text-foreground">
                      {edgeSourceLabel} → {edgeTargetLabel}
                      {selectedEdge.label ? ` (${selectedEdge.label})` : ""}
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => deleteEdge(selectedEdge.id)}
                      className="rounded-full bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 hover:text-rose-700"
                    >
                      <Trash2 className="w-3 h-3" />
                      {tx("builderInner.removeLink")}
                    </Button>
                  </div>
                </Panel>
              )}

              {history.state.nodes.length === 0 && (
                <Panel position="top-center" className="mt-20">
                  <div className="elevated-float rounded-[16px] px-6 py-5 text-center max-w-sm space-y-3">
                    <div className="mx-auto w-10 h-10 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-base font-semibold text-foreground">
                        {tx("builderInner.startBuildingYourChatbot")}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {tx("builderInner.dragANodeFromThe")}
                      </div>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => addNode(NODE_DEF_BY_TYPE.start, { x: 160, y: 180 })}
                      >
                        <Plus className="w-3.5 h-3.5" /> {tx("builderInner.addStartNode")}
                      </Button>
                      <Button type="button" size="sm" onClick={() => setShowTemplates(true)}>
                        <LayoutTemplate className="w-3.5 h-3.5" />{" "}
                        {tx("builderInner.browseTemplates")}
                      </Button>
                    </div>
                  </div>
                </Panel>
              )}
            </ReactFlow>
          </ChatbotActionsProvider>
        </div>

        <ChatbotNodeInspector
          node={selectedNode}
          issues={selectedNodeIssues}
          onChange={(patch) => selectedId && patchNode(selectedId, patch)}
          onDelete={() => selectedId && deleteNode(selectedId)}
          onDuplicate={() => selectedId && duplicateNode(selectedId)}
          onClose={() => setSelectedId(null)}
        />
      </div>

      <ChatbotTemplatesDialog
        open={showTemplates}
        onOpenChange={setShowTemplates}
        onPick={applyTemplate}
      />
      <ChatbotTestDrawer open={showTest} onClose={() => setShowTest(false)} flow={history.state} />

      <Dialog open={showVersions} onOpenChange={setShowVersions}>
        <DialogContent className="max-w-lg p-0 gap-0">
          <div className="h-14 border-b border-[var(--hairline)] flex items-center px-5 pr-14">
            <DialogTitle className="text-base flex-1">
              {tx("builderInner.versionHistory")}
            </DialogTitle>
          </div>
          <ScrollArea type="hover" viewportClassName="max-h-[60vh] [&>div]:!block">
            <div className="divide-y divide-[var(--hairline)]">
              {(versionsQ.data ?? []).map((v) => (
                <div key={v.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-medium flex items-center gap-2">
                      v{v.version}
                      {v.published && (
                        <Badge variant="success" size="xs">
                          {tx("builderInner.published")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {v.label ?? "Snapshot"} ·{" "}
                      {fmtZoned(new Date(v.created_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => restoreVersion(v.id)}>
                    {tx("builderInner.restore")}
                  </Button>
                </div>
              ))}
              {(versionsQ.data ?? []).length === 0 && (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {tx("builderInner.noSnapshotsYet")}
                </div>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ValidationBadge({ errors, warnings }: { errors: number; warnings: number }) {
  const { t: tx } = useTranslation("chatbots");
  if (errors === 0 && warnings === 0) {
    return (
      <Badge variant="success" size="xs" dot className="cursor-pointer">
        {tx("validationBadge.valid")}
      </Badge>
    );
  }
  return (
    <Badge
      variant={errors > 0 ? "danger" : "warning"}
      size="xs"
      dot
      className="cursor-pointer tabular-nums"
    >
      {errors > 0 ? `${errors} errors` : `${warnings} warnings`}
    </Badge>
  );
}

function SaveIndicator({ state }: { state: "idle" | "saving" | "saved" | "error" }) {
  if (state === "idle") return null;
  const map = {
    saving: {
      icon: <Loader2 className="w-3 h-3 animate-spin" />,
      text: "Saving",
      cls: "text-muted-foreground",
    },
    saved: {
      icon: <CheckCircle2 className="w-3 h-3" />,
      text: "Saved",
      cls: "text-emerald-600 dark:text-emerald-400",
    },
    error: {
      icon: <AlertTriangle className="w-3 h-3" />,
      text: "Save failed",
      cls: "text-rose-600 dark:text-rose-400",
    },
  } as const;
  const s = map[state];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${s.cls}`}>
      {s.icon}
      {s.text}
    </span>
  );
}

import { setDirty } from "../dirty";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { Modal } from "../components/Modal";
import { addNode, bounds, diffGraphs, preflight, removeEdge, removeNode, setNode, type Check, type NodeSpec } from "../graphOps";
import { NODE_CATALOG, NODE_H, NODE_LABEL, NODE_W, builtGraph, defaultSettings, docGraph, emptyGraph, meetingGraph, nowLabel, uid, type GNode, type Graph, type NodeKind, type Run, type Step, type Workflow } from "../model";
import { WorkflowSettings } from "./Settings";
import { Dropdown } from "../components/Dropdown";
import { AgentModal, Toggle } from "./AgentModal";
import { NodeConfig } from "./NodeConfig";
import { SCHEMA, simulateNode } from "../nodeSchema";
import { CHAT_MODELS, agentSummary, enabledTools, simulateAgent } from "../agent";
export { Toggle };

const ICON: Record<NodeKind, string> = { trigger: "zap", ai: "bot", cond: "branch", crm: "user", email: "mail", slack: "hash", task: "check", end: "flag", wait: "clock", split: "split", sheets: "grid", calendar: "calendar", text: "sparkles", classify: "filter", summarize: "doc" };
const TRIGGERS: NodeSpec[] = [
  { kind: "trigger", title: "New Lead", sub: "WACRM CRM trigger", config: { source: "WACRM CRM" } },
  { kind: "trigger", title: "Form Submission", sub: "Website form", config: {} },
  { kind: "trigger", title: "Meeting Booked", sub: "Google Calendar", config: {} },
  { kind: "trigger", title: "Schedule", sub: "Run on a timetable", config: {} }
];
const MODELS = ["GPT-4o", "Claude Sonnet", "Gemini 2.0 Flash"];
const TOOL_CATALOG = [
  { id: "crm", label: "CRM lookup", sub: "Read contacts and deals", approval: false },
  { id: "enrich", label: "Enrich profile", sub: "Company and role data", approval: false },
  { id: "email", label: "Send email", sub: "Writes to a real inbox", approval: true },
  { id: "calendar", label: "Calendar booking", sub: "Creates events", approval: true }
];
const SAMPLE_OUT = (n: number) => `{\n  "status": "simulated",\n  "tool_calls": ${n}\n}`;

/* ---------- route wrapper ---------- */
export function Canvas({ id, tab, openAi }: { id: string; tab: "canvas" | "versions" | "settings"; openAi: boolean }) {
  const { state, dispatch, go } = useApp();
  const created = useRef(false);
  const isNew = id === "new";
  useEffect(() => {
    if (!isNew || created.current) return;
    created.current = true;
    const nid = uid("wf");
    dispatch({ type: "add", wf: { id: nid, name: "Untitled Workflow", desc: "", status: "Draft", lastRun: "—", runs30: 0, success: null, owner: "JD", graph: emptyGraph(), versions: [], settings: { ...defaultSettings }, updated: 0 } });
    go(`#/canvas/${nid}${openAi ? "/ai" : ""}`);
  }, [isNew, openAi, dispatch, go]);
  if (isNew) return <div className="wb-loading" role="status"><span className="wb-spin" />Creating workflow…</div>;
  const wf = state.workflows.find((w) => w.id === id);
  if (!wf) {
    return <div className="wb-empty"><Icon name="alert" size={28} /><b>Workflow not found</b><span>It may have been deleted.</span><button className="wb-btn" onClick={() => go("#/workflows")}>Back to workflows</button></div>;
  }
  return <Editor key={wf.id} wf={wf} tab={tab} openAi={openAi} />;
}

/* ---------- sub-nodes under AI Agent (n8n-style attachments) ---------- */
const SUBS = [
  { key: "model", label: "Chat Model", icon: "cpu" },
  { key: "memory", label: "Memory", icon: "layers" },
  { key: "tools", label: "Tools", icon: "sliders" },
  { key: "parser", label: "Output Parser", icon: "doc" }
] as const;
const SUB_W = 150, SUB_GAP = 14;
function subX(n: GNode, k: number): number {
  const total = SUBS.length * SUB_W + (SUBS.length - 1) * SUB_GAP;
  return Math.max(0, Math.round(n.x + NODE_W / 2 - total / 2 + k * (SUB_W + SUB_GAP)));
}
function subY(n: GNode): number { return n.y + NODE_H + 70; }

/* ---------- editor ---------- */
function Editor({ wf, tab, openAi }: { wf: Workflow; tab: "canvas" | "versions" | "settings"; openAi: boolean }) {
  const { state: appState, dispatch, go, toast } = useApp();
  const [g, setG] = useState<Graph>(wf.graph);
  const [past, setPast] = useState<Graph[]>([]);
  const [future, setFuture] = useState<Graph[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [cfg, setCfg] = useState<string | null>(null);
  const [addAfter, setAddAfter] = useState<{ node: GNode | null } | null>(null);
  const [ai, setAi] = useState(openAi);
  const [pub, setPub] = useState(false);
  const [view, setView] = useState({ x: 0, y: 0, z: 100 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const panOrigin = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pinchBase = useRef<{ d: number; z: number } | null>(null);
  const [name, setName] = useState(wf.name);
  const draftDirty = JSON.stringify(g) !== JSON.stringify(wf.graph) || name !== wf.name;
  useEffect(() => { setDirty(draftDirty); }, [draftDirty]);
  useEffect(() => () => setDirty(false), []);
  const [savedAt, setSavedAt] = useState(wf.updated === 0 ? "Not saved yet" : "Last saved 2 min ago");
  const gRef = useRef(g);
  gRef.current = g;

  const commit = (next: Graph) => { setPast((p) => [...p.slice(-49), gRef.current]); setFuture([]); setG(next); };
  const undo = () => { const prev = past[past.length - 1]; if (!prev) return; setFuture((f) => [gRef.current, ...f]); setPast(past.slice(0, -1)); setG(prev); };
  const redo = () => { const nx = future[0]; if (!nx) return; setPast((p) => [...p, gRef.current]); setFuture(future.slice(1)); setG(nx); };

  /* A rename is saved on blur or Enter, so switching tabs or leaving never discards it. It is a draft change only. */
  const commitName = () => {
    const clean = name.trim() || "Untitled Workflow";
    if (clean !== name) setName(clean);
    if (clean !== wf.name) dispatch({ type: "update", id: wf.id, fn: (w) => ({ ...w, name: clean }) });
  };

  const saveDraft = () => {
    dispatch({ type: "update", id: wf.id, fn: (w) => ({ ...w, name, graph: g, updated: 0 }) });
    setSavedAt("Last saved just now");
    toast("Draft saved. The live version is unchanged.");
  };

  const checks = useMemo(() => preflight(g, appState.aiConnections), [g, appState.aiConnections]);
  const blocks = checks.filter((c) => c.level === "block");

  const publish = () => {
    if (blocks.length) return;
    dispatch({ type: "update", id: wf.id, fn: (w) => {
      const nextV = Math.max(0, ...w.versions.map((v) => v.v)) + 1;
      const versions = w.versions.map((v) => (v.state === "Current" ? { ...v, state: "Published" as const } : v));
      return { ...w, name, graph: g, status: "Active", updated: 0, versions: [{ v: nextV, state: "Current", at: nowLabel(), by: "JD", summary: "Published from editor", graph: g }, ...versions] };
    } });
    setPub(false);
    toast(`${name} published. New runs use this version.`);
  };

  const runTest = () => {
    const trig = g.nodes.find((n) => n.kind === "trigger");
    if (!trig) { toast("Add a trigger before testing.", "warn"); return; }
    const order = bfs(g, trig.id);
    const steps: Step[] = order.map((n, i) => {
      if (n.kind === "ai" && n.agent) {
        const r = simulateAgent(n.agent, "Simulated test input");
        const st: Step["status"] = r.status === "Completed" ? "Success" : r.status === "Waiting for approval" ? "Waiting" : "Failed";
        return { node: `${NODE_LABEL[n.kind]} · ${n.title}`, status: st, dur: `${(0.2 + i * 0.6).toFixed(1)}s`, detail: `${r.status} · ${r.iterations} steps · ${r.toolCalls} tool calls · $${r.usd.toFixed(3)} (simulated)`, trace: r.lines.map((l) => `${l.iter}. ${l.text}`) };
      }
      const sim = simulateNode(n.kind, n.title, n.config);
      return { node: `${NODE_LABEL[n.kind]} · ${n.title}`, status: "Success", dur: `${(0.2 + i * 0.6).toFixed(1)}s`, detail: `Simulated${sim.branch ? ` · branch ${sim.branch}` : ""} · ${JSON.stringify(sim.output).slice(0, 140)}` };
    });
    const run: Run = { id: `#${Math.floor(12850 + Math.random() * 900)}`, workflowId: wf.id, workflow: name, status: "Completed", started: nowLabel(), duration: "simulated", trigger: "Manual test", steps, output: SAMPLE_OUT(steps.length), test: true };
    dispatch({ type: "run", run });
    toast("Simulated test finished. No emails, CRM writes or messages were sent.");
  };

  const pickNode = (spec: NodeSpec) => {
    const after = addAfter?.node ?? null;
    const res = addNode(g, after, spec);
    let graph = res.graph;
    if (after?.kind === "cond" || after?.kind === "split") {
      const labels = after.kind === "cond" ? ["Yes", "No"] : ["A", "B"];
      const taken = g.edges.filter((e) => e.from === after.id).map((e) => e.label);
      const label = labels.find((l) => !taken.includes(l)) ?? labels[0];
      graph = { ...graph, edges: graph.edges.map((e) => (e.to === res.id && e.from === after.id ? { ...e, label } : e)) };
    }
    commit(graph);
    setSel(res.id);
    setAddAfter(null);
    toast(`${spec.title} added.`);
  };

  const startDrag = (e: RPE<HTMLDivElement>, n: GNode) => {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY, ox = n.x, oy = n.y;
    const before = gRef.current;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / (viewRef.current.z / 100), dy = (ev.clientY - sy) / (viewRef.current.z / 100);
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true;
      const x = Math.max(0, Math.round((ox + dx) / 10) * 10), y = Math.max(0, Math.round((oy + dy) / 10) * 10);
      setG((p) => setNode(p, n.id, { x, y }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (moved) { setPast((p) => [...p.slice(-49), before]); setFuture([]); }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const cfgNode = g.nodes.find((n) => n.id === cfg) ?? null;
  const selNode = g.nodes.find((n) => n.id === sel) ?? null;
  const bodyStyle = { transform: `translate(${view.x}px, ${view.y}px) scale(${view.z / 100})` };
  const gridStyle = { backgroundSize: `${22 * view.z / 100}px ${22 * view.z / 100}px`, backgroundPosition: `${view.x}px ${view.y}px` };
  const clampZ = (z: number) => Math.min(200, Math.max(40, z));

  /* Zoom to a new level, keeping the point under (sx, sy) fixed on screen. Coordinates are relative to the canvas. */
  const zoomAt = (z: number, sx: number, sy: number) => {
    const v = viewRef.current;
    const k = z / v.z;
    setView({ z, x: sx - (sx - v.x) * k, y: sy - (sy - v.y) * k });
  };
  const zoomCenter = (factor: number) => {
    const el = wrapRef.current;
    zoomAt(clampZ(viewRef.current.z * factor), (el?.clientWidth ?? 800) / 2, (el?.clientHeight ?? 500) / 2);
  };
  const fitView = () => {
    const el = wrapRef.current;
    if (!el || g.nodes.length === 0) { setView({ x: 0, y: 0, z: 100 }); return; }
    const b = bounds(g);
    const bw = b.maxX - b.minX + 80, bh = b.maxY - b.minY + 80;
    const z = clampZ(Math.min(el.clientWidth / bw, el.clientHeight / bh) * 100);
    const s = z / 100;
    setView({ z, x: (el.clientWidth - bw * s) / 2 - (b.minX - 40) * s, y: (el.clientHeight - bh * s) / 2 - (b.minY - 40) * s });
  };
  const localPoint = (clientX: number, clientY: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };
  /* Pan when the pointer goes down on empty canvas. Nodes, edges, controls and sub-nodes keep their own behaviour. */
  const onCanvasDown = (e: RPE<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button,.wb-node,.wb-zoom,.wb-sel-bar,.wb-edge,input,textarea,select,a")) return;
    setSel(null);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 1) {
      panOrigin.current = { x: e.clientX, y: e.clientY, px: viewRef.current.x, py: viewRef.current.y };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchBase.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: viewRef.current.z };
      panOrigin.current = null;
    }
  };
  const onCanvasMove = (e: RPE<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinchBase.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = localPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt(clampZ(pinchBase.current.z * d / pinchBase.current.d), mid.x, mid.y);
    } else if (panOrigin.current) {
      const o = panOrigin.current;
      setView((v) => ({ ...v, x: o.px + (e.clientX - o.x), y: o.py + (e.clientY - o.y) }));
    }
  };
  const onCanvasUp = (e: RPE<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchBase.current = null;
    if (pointers.current.size === 0) panOrigin.current = null;
    else if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      panOrigin.current = { x: p.x, y: p.y, px: viewRef.current.x, py: viewRef.current.y };
    }
  };
  const onCanvasKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const step = 40;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) { e.preventDefault(); const [dx, dy] = moves[e.key]; setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy })); }
    if (e.key === "+" || e.key === "=") zoomCenter(1.1);
    if (e.key === "-") zoomCenter(1 / 1.1);
    if (e.key === "0") fitView();
  };
  /* Wheel: scroll pans, Ctrl/⌘+wheel (what trackpad pinch sends) zooms around the cursor. Non-passive so the page does not scroll. */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const p = localPoint(e.clientX, e.clientY);
        zoomAt(clampZ(viewRef.current.z * Math.exp(-e.deltaY * 0.01)), p.x, p.y);
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const extent = useMemo(() => {
    const maxX = Math.max(900, ...g.nodes.map((n) => n.x + NODE_W + 120));
    const maxY = Math.max(420, ...g.nodes.map((n) => (n.kind === "ai" ? subY(n) + 80 : n.y + NODE_H + 120)));
    return { w: maxX, h: maxY };
  }, [g]);

  return (
    <div className="wb-editor">
      <div className="wb-ed-top">
        <button className="wb-icon-btn" aria-label="Back to workflows" onClick={() => go("#/workflows")}><Icon name="arrowLeft" size={16} /></button>
        <div className="wb-crumb"><span>Automation</span><span>/</span><span>Workflow Builder</span></div>
        <input className="wb-title-in" aria-label="Workflow name" value={name} onChange={(e) => setName(e.target.value)}
            onBlur={commitName} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        <span className={`wb-pill ${wf.status === "Active" ? "is-ok" : wf.status === "Draft" ? "is-draft" : "is-warn"}`}>{wf.status}</span>
        <span className="wb-muted-s wb-saved">{savedAt}</span>
        <div className="wb-ed-actions">
          <button className="wb-btn" onClick={saveDraft}><Icon name="save" size={14} />Save Draft</button>
          <button className="wb-btn" onClick={runTest}><Icon name="play" size={14} />Test</button>
          <button className="wb-btn is-primary" onClick={() => setPub(true)}>Publish</button>
          <Dropdown label="More workflow actions" align="right"
            trigger={(open, toggle) => <button className="wb-icon-btn" aria-label="More actions" aria-expanded={open} onClick={toggle}><Icon name="more" size={16} /></button>}
            items={[
              { label: "Edit with AI", icon: "sparkles", onSelect: () => setAi(true) },
              { label: "Undo", icon: "undo", onSelect: undo, disabled: past.length === 0 },
              { label: "Redo", icon: "redo", onSelect: redo, disabled: future.length === 0 },
              { label: "Version history", icon: "refresh", onSelect: () => go(`#/canvas/${wf.id}/versions`), sep: true },
              { label: "Settings", icon: "settings", onSelect: () => go(`#/canvas/${wf.id}/settings`) }
            ]} />
        </div>
      </div>

      <div className="wb-ed-tabs" role="tablist" aria-label="Workflow views">
        {(["canvas", "versions", "settings"] as const).map((t) => (
          <a key={t} role="tab" aria-selected={tab === t} href={t === "canvas" ? `#/canvas/${wf.id}` : `#/canvas/${wf.id}/${t}`} className={tab === t ? "is-on" : ""}>
            {t === "canvas" ? "Editor" : t === "versions" ? "Versions" : "Settings"}
          </a>
        ))}
      </div>

      {tab === "canvas" && (
        <div className="wb-ed-body">
          <Palette onAdd={(spec) => { setAddAfter({ node: null }); pickNodeDirect(spec); }} onOpenAdd={() => setAddAfter({ node: null })} />
          <div className="wb-board-wrap" ref={wrapRef} tabIndex={0} aria-label="Canvas. Drag empty space to pan. Pinch or Ctrl+scroll to zoom. Arrow keys pan, plus and minus zoom, zero fits."
            style={gridStyle} onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasUp} onKeyDown={onCanvasKey}>
            {g.nodes.length === 0 && (
              <div className="wb-canvas-empty">
                <div className="wb-canvas-empty-ico"><Icon name="flow" size={34} /></div>
                <b>Your canvas is ready</b>
                <span>Start building your automation.</span>
                <div className="wb-empty-opts">
                  <button onClick={() => setAi(true)}><Icon name="sparkles" size={18} /><b>Build with AI</b><span>Describe your workflow with a prompt</span></button>
                  <button onClick={() => setAddAfter({ node: null })}><Icon name="plus" size={18} /><b>Start from Scratch</b><span>Add nodes and build manually</span></button>
                  <button onClick={() => go("#/templates")}><Icon name="template" size={18} /><b>Use a Template</b><span>Choose from ready-to-use workflows</span></button>
                </div>
              </div>
            )}
            <div className="wb-board" role="application" aria-label="Workflow canvas" onClick={() => setSel(null)}>
              <div className="wb-board-inner" style={bodyStyle}>
                <svg className="wb-edges" width={extent.w} height={extent.h} aria-hidden="true">
                  {g.edges.map((e) => {
                    const a = g.nodes.find((n) => n.id === e.from), b = g.nodes.find((n) => n.id === e.to);
                    if (!a || !b) return null;
                    const sx = a.x + NODE_W, sy = a.y + NODE_H / 2, tx = b.x, ty = b.y + NODE_H / 2;
                    const d = `M${sx} ${sy} C${sx + 60} ${sy} ${tx - 60} ${ty} ${tx} ${ty}`;
                    return (
                      <g key={e.id} className="wb-edge" onClick={(ev) => { ev.stopPropagation(); commit(removeEdge(g, e.id)); }}>
                        <path d={d} className="wb-edge-hit" />
                        <path d={d} className={`wb-edge-line${e.label === "No" ? " is-no" : e.label === "Yes" ? " is-yes" : ""}`} />
                        {e.label && <text x={(sx + tx) / 2} y={(sy + ty) / 2 - 6} className={`wb-edge-lbl${e.label === "No" ? " is-no" : " is-yes"}`} textAnchor="middle">{e.label}</text>}
                      </g>
                    );
                  })}
                  {g.nodes.filter((n) => n.kind === "ai").map((n) => SUBS.map((sn, k) => {
                    const cx = subX(n, k), cy = subY(n);
                    const sx = n.x + NODE_W / 2, sy = n.y + NODE_H;
                    return <path key={n.id + sn.key} d={`M${sx} ${sy} C${sx} ${sy + 24} ${cx + SUB_W / 2} ${cy - 24} ${cx + SUB_W / 2} ${cy}`} className="wb-sub-line" />;
                  }))}
                </svg>
                {g.nodes.filter((n) => n.kind === "ai" && n.agent).map((n) => SUBS.map((sn, k) => {
                  const a = n.agent!;
                  const value = sn.key === "model" ? (CHAT_MODELS.find((m) => m.id === a.model)?.label.split(" · ")[1] ?? "Not set")
                    : sn.key === "tools" ? `${enabledTools(a).length} allowed`
                    : sn.key === "memory" ? (a.memory === "None" ? "Not connected" : a.memory)
                    : (a.parser === "None" ? "Not connected" : a.parser);
                  return (
                    <button key={n.id + sn.key} className={`wb-sub-node${sn.key === "model" ? " is-req" : ""}`} style={{ left: subX(n, k), top: subY(n) }}
                      aria-label={`${sn.label} for ${n.title}: ${value}. Open agent settings.`}
                      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setCfg(n.id); }}>
                      <Icon name={sn.icon} size={13} /><div><b>{sn.label}{sn.key === "model" && <span className="wb-req"> *</span>}</b><span>{value}</span></div>
                    </button>
                  );
                }))}
                {g.nodes.map((n) => (
                  <div key={n.id} role="button" tabIndex={0} aria-label={`${n.title}: ${n.sub}`} aria-pressed={sel === n.id}
                    className={`wb-node is-${n.kind}${sel === n.id ? " is-sel" : ""}`} style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
                    onPointerDown={(e) => startDrag(e, n)}
                    onClick={(e) => { e.stopPropagation(); setSel(n.id); }}
                    onDoubleClick={(e) => { e.stopPropagation(); setCfg(n.id); }}
                    onKeyDown={(e) => { if (e.key === "Enter") setCfg(n.id); if (e.key === "Delete" || e.key === "Backspace") { if (n.kind !== "trigger") commit(removeNode(g, n.id)); } }}>
                    <span className="wb-node-ico"><Icon name={ICON[n.kind]} size={16} /></span>
                    <div className="wb-node-t"><b>{n.title}</b><span>{n.sub}</span></div>
                    {n.kind === "ai" && n.agent && <span className="wb-node-badge">{enabledTools(n.agent).length} tools · {n.agent.maxIterations} steps</span>}
                    {n.kind !== "end" && (
                      <button className="wb-node-add" aria-label={`Add step after ${n.title}`} onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => { e.stopPropagation(); setAddAfter({ node: n }); }}><Icon name="plus" size={12} /></button>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="wb-zoom" role="toolbar" aria-label="Canvas controls">
              <button aria-label="Undo" onClick={undo} disabled={past.length === 0}><Icon name="undo" size={14} /></button>
              <button aria-label="Redo" onClick={redo} disabled={future.length === 0}><Icon name="redo" size={14} /></button>
              <span className="wb-zoom-sep" />
              <button aria-label="Zoom out" onClick={() => zoomCenter(1 / 1.1)}><Icon name="minus" size={14} /></button>
              <span className="wb-zoom-v">{Math.round(view.z)}%</span>
              <button aria-label="Zoom in" onClick={() => zoomCenter(1.1)}><Icon name="plus" size={14} /></button>
              <span className="wb-zoom-sep" />
              <button aria-label="Fit to view" onClick={fitView}><Icon name="maximize" size={14} /></button>
            </div>
            {selNode && <div className="wb-sel-bar"><span>{selNode.title}</span><button className="wb-link" onClick={() => setCfg(selNode.id)}>Configure</button>{selNode.kind !== "trigger" && <button className="wb-link is-danger" onClick={() => { commit(removeNode(g, selNode.id)); setSel(null); }}>Remove</button>}</div>}
          </div>
          <Checklist checks={checks} />
        </div>
      )}

      {tab === "versions" && <VersionsView wf={wf} g={g} onRestore={(graph, v) => { setG(graph); dispatch({ type: "update", id: wf.id, fn: (w) => ({ ...w, graph, versions: [{ v: Math.max(0, ...w.versions.map((x) => x.v)) + 1, state: "Current", at: nowLabel(), by: "JD", summary: `Restored from v${v} (audit: restore recorded)`, graph }, ...w.versions.map((x) => (x.state === "Current" ? { ...x, state: "Published" as const } : x))] }) }); toast(`Restored v${v} as the current version. External actions already sent are not undone.`, "warn"); }} />}

      {tab === "settings" && <WorkflowSettings id={wf.id} />}

      {addAfter && <AddNodeModal onClose={() => setAddAfter(null)} onPick={pickNode} />}
      {ai && <AiBuilder onClose={() => setAi(false)} onApply={(graph) => { commit(graph); setAi(false); toast("Proposal applied to the canvas as a draft. Not published."); }} />}
      {cfgNode && cfgNode.kind === "ai" && <AgentModal node={cfgNode} conns={appState.aiConnections} onClose={() => setCfg(null)}
        onSave={(agent, title) => { commit(setNode(g, cfgNode.id, { agent, title })); setCfg(null); }} />}
      {cfgNode && cfgNode.kind !== "ai" && <NodeConfig node={cfgNode} outs={(SCHEMA[cfgNode.kind]?.branches ?? []).map((l) => ({ label: l, connected: g.edges.some((e) => e.from === cfgNode.id && e.label === l) }))} onClose={() => setCfg(null)}
        onSave={(patch) => { commit(setNode(g, cfgNode.id, patch)); setCfg(null); }}
        onDelete={() => { commit(removeNode(g, cfgNode.id)); setCfg(null); setSel(null); }} />}
      {pub && <PublishModal checks={checks} blocks={blocks} onClose={() => setPub(false)} onPublish={publish} />}
    </div>
  );

  function pickNodeDirect(spec: NodeSpec) {
    const res = addNode(g, null, spec);
    commit(res.graph);
    setSel(res.id);
    setAddAfter(null);
  }
}

function bfs(g: Graph, start: string): GNode[] {
  const out: GNode[] = [];
  const seen = new Set<string>([start]);
  const q = [start];
  while (q.length) {
    const id = q.shift()!;
    const n = g.nodes.find((x) => x.id === id);
    if (n) out.push(n);
    g.edges.filter((e) => e.from === id).forEach((e) => { if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); } });
  }
  return out;
}

/* ---------- left palette ---------- */
function Palette({ onAdd, onOpenAdd }: { onAdd: (s: NodeSpec) => void; onOpenAdd: () => void }) {
  const [q, setQ] = useState("");
  const groups = [
    { label: "Triggers", icon: "zap", items: TRIGGERS },
    { label: "Actions", icon: "check", items: NODE_CATALOG.filter((n) => n.tab === "Actions") },
    { label: "AI & Agents", icon: "bot", items: NODE_CATALOG.filter((n) => n.tab === "AI") },
    { label: "Logic & Flow", icon: "branch", items: NODE_CATALOG.filter((n) => n.tab === "Logic" || n.tab === "Utility") },
    { label: "Integrations", icon: "grid", items: NODE_CATALOG.filter((n) => n.tab === "Apps") }
  ];
  const match = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <aside className="wb-palette" aria-label="Nodes">
      <div className="wb-pal-h"><b>Nodes</b></div>
      <label className="wb-search-s"><Icon name="search" size={14} /><input aria-label="Search nodes" placeholder="Search nodes…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {groups.map((g) => {
        const items = g.items.filter((i) => match(i.title));
        if (!items.length) return null;
        return (
          <details key={g.label} className="wb-pal-grp" open={q.length > 0 || g.label === "Triggers"}>
            <summary><Icon name={g.icon} size={14} />{g.label}<Icon name="chevRight" size={12} /></summary>
            <ul>
              {items.map((i) => (
                <li key={i.title}><button onClick={() => onAdd({ kind: i.kind, title: i.title, sub: i.sub, config: {} })}><Icon name={ICON[i.kind]} size={13} />{i.title}</button></li>
              ))}
            </ul>
          </details>
        );
      })}
      <button className="wb-pal-more" onClick={onOpenAdd}>Browse all nodes</button>
      <p className="wb-pal-hint">Drag nodes from the left panel, or use the + on any step.</p>
    </aside>
  );
}

/* ---------- checklist ---------- */
function Checklist({ checks }: { checks: Check[] }) {
  return (
    <aside className="wb-checks" aria-label="Publish checks">
      <b>Publish checks</b>
      <ul>
        {checks.map((c, i) => (
          <li key={i} className={`is-${c.level}`}>
            <Icon name={c.level === "pass" ? "check" : c.level === "warn" ? "info" : "alert"} size={14} />
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/* ---------- add node ---------- */
const PICK_TABS = ["All", "Triggers", "Actions", "Logic", "AI", "Apps", "Utility"] as const;
function AddNodeModal({ onClose, onPick }: { onClose: () => void; onPick: (s: NodeSpec) => void }) {
  const [tab, setTab] = useState<(typeof PICK_TABS)[number]>("All");
  const [q, setQ] = useState("");
  const items: (NodeSpec & { tab: string; icon?: string })[] = [
    ...TRIGGERS.map((t) => ({ ...t, tab: "Triggers" })),
    ...NODE_CATALOG.map((n) => ({ kind: n.kind, title: n.title, sub: n.sub, tab: n.tab, config: {} }))
  ];
  const shown = items.filter((i) => (tab === "All" || i.tab === tab) && (q.trim() === "" || (i.title + i.sub).toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Modal title="Add Node" icon="plus" onClose={onClose} width={560}>
      <label className="wb-search-s wb-wide"><Icon name="search" size={14} /><input aria-label="Search nodes, apps or actions" placeholder="Search nodes, apps, or actions…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></label>
      <div className="wb-chip-tabs" role="tablist" aria-label="Node categories">
        {PICK_TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "is-on" : ""} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div className="wb-pick-grid">
        {shown.map((i) => (
          <button key={i.kind + i.title} className="wb-pick" onClick={() => onPick({ kind: i.kind, title: i.title, sub: i.sub, config: i.config })}>
            <span className={`wb-pick-ico is-${i.kind}`}><Icon name={ICON[i.kind]} size={15} /></span>
            <div><b>{i.title}</b><span>{i.sub}</span></div>
          </button>
        ))}
        {shown.length === 0 && <p className="wb-muted-s">No nodes match. Try another search.</p>}
      </div>
    </Modal>
  );
}

/* ---------- AI Flow Builder ---------- */
const EXAMPLES: { text: string; icon: string }[] = [
  { text: "Qualify leads with AI", icon: "sparkles" },
  { text: "Sync bookings to calendar", icon: "calendar" },
  { text: "Send follow-up after purchase", icon: "mail" },
  { text: "A/B test email campaigns", icon: "split" }
];
const STEPS = ["Describe", "Plan", "Generate", "Review"] as const;
function pickProposal(prompt: string): Graph {
  const p = prompt.toLowerCase();
  if (/meet|book|calendar/.test(p)) return meetingGraph();
  if (/sheet|doc|log|csv/.test(p)) return docGraph();
  return builtGraph();
}
function AiBuilder({ onClose, onApply }: { onClose: () => void; onApply: (g: Graph) => void }) {
  const { toast } = useApp();
  const [phase, setPhase] = useState<"input" | "loading" | "proposal">("input");
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<Graph | null>(null);
  const stepIndex = phase === "input" ? 0 : phase === "loading" ? 2 : 3;
  useEffect(() => {
    if (phase !== "loading") return;
    const t = window.setTimeout(() => { setProposal(pickProposal(text)); setPhase("proposal"); }, 1200);
    return () => window.clearTimeout(t);
  }, [phase, text]);
  const generate = () => { if (text.trim()) setPhase("loading"); };
  const voice = () => {
    const W = window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null; start: () => void } };
    const Rec = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Rec) { toast("Voice input is not available in this browser. Type your prompt instead.", "warn"); return; }
    const r = new Rec(); r.lang = "en-US";
    r.onresult = (e) => setText((t) => (t ? t + " " : "") + e.results[0][0].transcript);
    r.start();
  };

  const stepper = (
    <ol className="wb-stepper" aria-label="AI Flow Builder steps">
      {STEPS.map((st, i) => (
        <li key={st} className={i === stepIndex ? "is-on" : i < stepIndex ? "is-done" : ""} aria-current={i === stepIndex ? "step" : undefined}>
          <span>{i + 1}</span>{st}
        </li>
      ))}
    </ol>
  );

  if (phase === "proposal" && proposal) {
    const plan = proposal.nodes.map((n, i) => `${i + 1}. ${NODE_LABEL[n.kind]} · ${n.title}`);
    return (
      <Modal title="AI Generated Workflow (Preview)" icon="sparkles" onClose={onClose} width={600}
        footer={<><button className="wb-btn" onClick={() => setPhase("input")}><Icon name="refresh" size={14} />Regenerate</button><button className="wb-btn" onClick={() => setPhase("input")}><Icon name="note" size={14} />Edit Prompt</button><button className="wb-btn is-primary" onClick={() => onApply(proposal)}><Icon name="check" size={14} />Use This Flow</button></>}>
        <div className="wb-ok-banner"><Icon name="check" size={14} />Workflow generated successfully!</div>
        <p className="wb-note">Review the proposed workflow below. You can edit it, regenerate, or apply it to your canvas. Generated in 6.4s (simulated).</p>
        <div className="wb-proposal-strip">{proposal.nodes.map((n) => <span key={n.id} className={`wb-mini-node is-${n.kind}`}><Icon name={ICON[n.kind]} size={14} /></span>)}</div>
        <b className="wb-small-h">Plan ({proposal.nodes.length} nodes)</b>
        <ol className="wb-plan">{plan.map((p) => <li key={p}>{p}</li>)}</ol>
        <p className="wb-note">Proposal only. Not executable until you accept it and publish. No model was called.</p>
      </Modal>
    );
  }
  if (phase === "loading") {
    return (
      <Modal title="AI Flow Builder" icon="sparkles" onClose={onClose} width={640}>
        {stepper}
        <div className="wb-loading" role="status"><span className="wb-spin" />Generating proposal… (simulated)</div>
      </Modal>
    );
  }
  return (
    <Modal title="AI Flow Builder" icon="sparkles" onClose={onClose} width={640}
      footer={<><button className="wb-btn" onClick={voice}><Icon name="mic" size={14} />Use voice</button><span className="wb-grow" /><button className="wb-btn is-primary" disabled={!text.trim()} onClick={generate}><Icon name="sparkles" size={14} />Generate Workflow</button></>}>
      {stepper}
      <div className="wb-ai-cols">
        <div>
          <b className="wb-small-h">Describe the automation you want to build</b>
          <div className="wb-ai-box">
            <textarea aria-label="Describe the automation you want to build" placeholder="Describe the automation you want to build…" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} rows={7} />
            <span className="wb-count">{text.length} / 1,000</span>
          </div>
          <button className="wb-link" style={{ marginTop: 8 }} onClick={() => setText(EXAMPLES[0].text)}><Icon name="sparkles" size={13} /> Try an example</button>
        </div>
        <div>
          <b className="wb-small-h">Examples</b>
          <ul className="wb-ex-list">
            {EXAMPLES.map((ex) => <li key={ex.text}><button onClick={() => setText(ex.text)}><Icon name={ex.icon} size={14} />{ex.text}</button></li>)}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- publish ---------- */
function PublishModal({ checks, blocks, onClose, onPublish }: { checks: Check[]; blocks: Check[]; onClose: () => void; onPublish: () => void }) {
  return (
    <Modal title="Publish workflow" icon="flow" onClose={onClose} width={480}
      footer={<><button className="wb-btn" onClick={onClose}>Cancel</button><button className="wb-btn is-primary" disabled={blocks.length > 0} onClick={onPublish}>Publish version</button></>}>
      <p className="wb-note">Publishing creates an immutable version. Runs already in flight stay on the version they started with.</p>
      <ul className="wb-checks-modal">
        {checks.map((c, i) => <li key={i} className={`is-${c.level}`}><Icon name={c.level === "pass" ? "check" : c.level === "warn" ? "info" : "alert"} size={14} />{c.text}</li>)}
      </ul>
      {blocks.length > 0 && <p className="wb-err-text">Fix the blocking issues before publishing. Save Draft still works.</p>}
    </Modal>
  );
}

/* ---------- versions ---------- */
function VersionsView({ wf, g, onRestore }: { wf: Workflow; g: Graph; onRestore: (graph: Graph, v: number) => void }) {
  const [sel, setSel] = useState<number>(wf.versions[0]?.v ?? 0);
  const [confirm, setConfirm] = useState(false);
  const [cmp, setCmp] = useState(false);
  const version = wf.versions.find((v) => v.v === sel) ?? wf.versions[0];
  const d = version ? diffGraphs(g, version.graph) : null;
  return (
    <div className="wb-versions">
      <section className="wb-card">
        <div className="wb-card-h"><div><h2>Version History</h2><span className="wb-muted-s">View, compare and restore previous versions of this workflow.</span></div></div>
        {wf.versions.length === 0 && <p className="wb-muted-s">No versions yet. Publish to create the first one.</p>}
        <ul className="wb-vlist">
          {wf.versions.map((v) => (
            <li key={v.v}>
              <button className={sel === v.v ? "is-on" : ""} onClick={() => { setSel(v.v); setConfirm(false); }}>
                <b>v{v.v}</b>
                <span className={`wb-pill ${v.state === "Current" ? "is-ok" : v.state === "Published" ? "is-info" : v.state === "Draft" ? "is-draft" : "is-muted"}`}>{v.state}</span>
                <div><span>{v.at} · {v.by}</span><span>{v.summary}</span></div>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="wb-card">
        <div className="wb-card-h"><div><h2>Version Preview{version ? ` (v${version.v})` : ""}</h2><span className="wb-muted-s">Immutable snapshot</span></div></div>
        {version && (
          <>
            <MiniGraph graph={version.graph} />
            <p className="wb-note">Compared with the editor: {d?.added ?? 0} added, {d?.removed ?? 0} removed, {d?.changed ?? 0} changed.</p>
            <button className="wb-btn" onClick={() => setCmp((x) => !x)} aria-pressed={cmp}><Icon name="copy" size={14} />{cmp ? "Hide comparison" : "Compare"}</button>
            {cmp && (
              <div className="wb-cmp">
                <div><b>v{version.v}</b><MiniGraph graph={version.graph} /></div>
                <div><b>Editor (unsaved)</b><MiniGraph graph={g} /></div>
              </div>
            )}
            {!confirm ? (
              <button className="wb-btn is-primary" disabled={version.state === "Current"} onClick={() => setConfirm(true)}><Icon name="refresh" size={14} />Restore This Version</button>
            ) : (
              <div className="wb-confirm" role="alertdialog" aria-label="Confirm restore">
                <p><b>Restore v{version.v}?</b> This creates a new version. Emails, CRM writes or messages already sent by earlier runs are not undone.</p>
                <button className="wb-btn" onClick={() => setConfirm(false)}>Cancel</button>
                <button className="wb-btn is-primary" onClick={() => { onRestore(version.graph, version.v); setConfirm(false); }}>Confirm restore</button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function MiniGraph({ graph }: { graph: Graph }) {
  if (!graph.nodes.length) return <div className="wb-mini-empty">Empty graph</div>;
  const maxX = Math.max(...graph.nodes.map((n) => n.x + NODE_W)) + 20;
  const maxY = Math.max(...graph.nodes.map((n) => n.y + NODE_H)) + 20;
  return (
    <svg className="wb-mini" viewBox={`0 0 ${maxX} ${maxY}`} role="img" aria-label="Version graph preview">
      {graph.edges.map((e) => {
        const a = graph.nodes.find((n) => n.id === e.from), b = graph.nodes.find((n) => n.id === e.to);
        if (!a || !b) return null;
        return <line key={e.id} x1={a.x + NODE_W} y1={a.y + NODE_H / 2} x2={b.x} y2={b.y + NODE_H / 2} stroke="#A78BFA" strokeWidth={3} />;
      })}
      {graph.nodes.map((n) => <rect key={n.id} x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx={10} fill="#fff" stroke="#7C3AED" strokeWidth={2} />)}
    </svg>
  );
}

export { MiniGraph };

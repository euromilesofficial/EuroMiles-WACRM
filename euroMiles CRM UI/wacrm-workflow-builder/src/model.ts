import { SEED_AI_CONNECTIONS, type AiConnection } from "./aiProviders";
import { defaultAgent, type AgentConfig, type ToolRisk } from "./agent";

/* Workflow Builder data model, seed data and state reducer.
   Everything here is local demo data. There is no execution engine, no OAuth and no server:
   test runs and AI proposals are generated in the browser and labelled as such in the UI. */

export type NodeKind = "trigger" | "ai" | "cond" | "crm" | "email" | "slack" | "task" | "end" | "wait" | "split" | "sheets" | "calendar" | "text" | "classify" | "summarize";

export interface GNode { id: string; kind: NodeKind; title: string; sub: string; x: number; y: number; config: Record<string, string | number | boolean>; agent?: AgentConfig }
export interface GEdge { id: string; from: string; to: string; label?: string }
export interface Graph { nodes: GNode[]; edges: GEdge[] }

export type WfStatus = "Active" | "Draft" | "Paused";
export interface Version { v: number; state: "Current" | "Published" | "Draft" | "Archived"; at: string; by: string; summary: string; graph: Graph }
export interface Settings { allowReentry: boolean; freqCapOn: boolean; freqCap: number; freqUnit: "Hours" | "Days"; goalOn: boolean; goalField: string; goalOp: string; goalValue: string; errorPolicy: string; notifyOnFail: boolean }
export interface Workflow { id: string; name: string; desc: string; status: WfStatus; lastRun: string; runs30: number; success: number | null; owner: string; graph: Graph; versions: Version[]; settings: Settings; updated: number }
export interface Step { node: string; status: "Success" | "Failed" | "Skipped" | "Running" | "Waiting"; dur: string; detail: string; trace?: string[] }
export interface Run { id: string; workflowId: string; workflow: string; status: "Completed" | "Failed" | "Running"; started: string; duration: string; trigger: string; steps: Step[]; output: string; test: boolean }

export interface Template { id: string; name: string; desc: string; apps: string[]; uses: string; risk: "Low" | "Medium"; graph: Graph }

export const NODE_W = 180;
export const NODE_H = 64;

/* ---------- graphs ---------- */
export function builtGraph(): Graph {
  return {
    nodes: [
      { id: "n1", kind: "trigger", title: "New Lead", sub: "WACRM CRM trigger", x: 40, y: 150, config: { source: "WACRM CRM" } },
      { id: "n2", kind: "ai", title: "AI Agent", sub: "Qualify Lead", x: 270, y: 150, config: {}, agent: builtAgent() },
      { id: "n3", kind: "cond", title: "If/Else", sub: "Qualified?", x: 500, y: 150, config: { rule: "lead_score >= 70" } },
      { id: "n4", kind: "crm", title: "CRM", sub: "Create/Update Contact", x: 740, y: 70, config: { object: "Contact" } },
      { id: "n5", kind: "email", title: "Email", sub: "Send Follow-up", x: 980, y: 70, config: { template: "Welcome follow-up" } },
      { id: "n6", kind: "slack", title: "Slack", sub: "Notify Sales Team", x: 740, y: 260, config: { channel: "#sales" } },
      { id: "n7", kind: "end", title: "End", sub: "Mark as customer", x: 980, y: 260, config: {} }
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n2", to: "n3" },
      { id: "e3", from: "n3", to: "n4", label: "Yes" },
      { id: "e4", from: "n4", to: "n5" },
      { id: "e5", from: "n3", to: "n6", label: "No" },
      { id: "e6", from: "n5", to: "n7" },
      { id: "e7", from: "n6", to: "n7" }
    ]
  };
}
function builtAgent(): AgentConfig {
  const a = defaultAgent("Qualify Lead");
  a.systemPrompt = "You are a sales assistant. Analyze the lead details, qualify the lead (high, medium, low), enrich the profile using the allowed tools, and return a structured qualification result.";
  a.messageSource = "Connected chat trigger";
  a.parser = "Structured JSON";
  a.tools = a.tools.map((t) => (["crm", "enrich", "docs"].includes(t.id) ? { ...t, enabled: true } : t));
  a.maxIterations = 10;
  a.costLimitUsd = 5;
  return a;
}
export function emptyGraph(): Graph { return { nodes: [], edges: [] }; }
export function triggerOnly(source = "Manual test"): Graph {
  return { nodes: [{ id: "n1", kind: "trigger", title: "Manual", sub: source, x: 60, y: 150, config: {} }], edges: [] };
}
export function meetingGraph(): Graph {
  return {
    nodes: [
      { id: "n1", kind: "trigger", title: "Meeting Booked", sub: "Google Calendar", x: 40, y: 150, config: {} },
      { id: "n2", kind: "wait", title: "Delay", sub: "Wait 1 hour", x: 270, y: 150, config: { duration: "1 hour" } },
      { id: "n3", kind: "email", title: "Email", sub: "Send confirmation", x: 500, y: 150, config: {} },
      { id: "n4", kind: "end", title: "End", sub: "Done", x: 740, y: 150, config: {} }
    ],
    edges: [{ id: "e1", from: "n1", to: "n2" }, { id: "e2", from: "n2", to: "n3" }, { id: "e3", from: "n3", to: "n4" }]
  };
}
export function docGraph(): Graph {
  return {
    nodes: [
      { id: "n1", kind: "trigger", title: "New Lead", sub: "CRM trigger", x: 40, y: 150, config: {} },
      { id: "n2", kind: "crm", title: "CRM", sub: "Update Lead", x: 270, y: 150, config: {} },
      { id: "n3", kind: "sheets", title: "Google Sheets", sub: "Add Row", x: 500, y: 150, config: {} },
      { id: "n4", kind: "slack", title: "Slack", sub: "Notify Team", x: 740, y: 150, config: {} }
    ],
    edges: [{ id: "e1", from: "n1", to: "n2" }, { id: "e2", from: "n2", to: "n3" }, { id: "e3", from: "n3", to: "n4" }]
  };
}

export const defaultSettings: Settings = { allowReentry: true, freqCapOn: true, freqCap: 7, freqUnit: "Days", goalOn: true, goalField: "Lifecycle Stage", goalOp: "equals", goalValue: "Customer", errorPolicy: "Stop workflow", notifyOnFail: true };

/* ---------- ids ---------- */
let counter = 1000;
export function uid(p: string): string { counter += 1; return `${p}${Date.now().toString(36)}${counter.toString(36)}`; }

/* ---------- seed ---------- */
const SEED_WORKFLOWS: Workflow[] = [
  { id: "wf1", name: "New Lead to CRM & Follow-up", desc: "Capture leads, create CRM contact, and send a follow-up email.", status: "Active", lastRun: "2 min ago", runs30: 3482, success: 99.2, owner: "AC", graph: builtGraph(), versions: [], settings: { ...defaultSettings }, updated: 3 },
  { id: "wf2", name: "AI Lead Qualification", desc: "Use AI to qualify leads and notify sales.", status: "Active", lastRun: "12 min ago", runs30: 1946, success: 98.7, owner: "PN", graph: builtGraph(), versions: [], settings: { ...defaultSettings }, updated: 2 },
  { id: "wf3", name: "Meeting Booking Automation", desc: "Sync bookings to Google Calendar and send confirmations.", status: "Active", lastRun: "35 min ago", runs30: 876, success: 99.5, owner: "SM", graph: meetingGraph(), versions: [], settings: { ...defaultSettings }, updated: 1 },
  { id: "wf4", name: "Customer Onboarding Flow", desc: "Create accounts, send docs, and schedule a welcome call.", status: "Draft", lastRun: "—", runs30: 0, success: null, owner: "AC", graph: triggerOnly("Manual test"), versions: [], settings: { ...defaultSettings }, updated: 4 },
  { id: "wf5", name: "A/B Email Campaign", desc: "Test two email variants and pick the winner.", status: "Paused", lastRun: "3 hours ago", runs30: 452, success: 97.8, owner: "RK", graph: docGraph(), versions: [], settings: { ...defaultSettings, goalOn: false }, updated: 5 }
];

function seedVersions(g: Graph): Version[] {
  return [
    { v: 5, state: "Current", at: "Dec 1, 2026 · 10:24 AM", by: "Alex Carter", summary: "Added follow-up email branch", graph: g },
    { v: 4, state: "Draft", at: "Nov 28, 2026 · 3:11 PM", by: "Priya Nair", summary: "Adjusted qualification prompt", graph: g },
    { v: 3, state: "Published", at: "Nov 25, 2026 · 9:32 AM", by: "Sarah Lee", summary: "Added Slack notification", graph: g },
    { v: 2, state: "Draft", at: "Nov 24, 2026 · 4:27 PM", by: "John Doe", summary: "Initial branch layout", graph: g },
    { v: 1, state: "Archived", at: "Nov 20, 2026 · 11:02 AM", by: "John Doe", summary: "Created", graph: triggerOnly() }
  ];
}
SEED_WORKFLOWS.forEach((w) => { w.versions = seedVersions(w.graph); });

const JSON_OUT = "{\n  \"lead_score\": 92,\n  \"qualification\": \"qualified\",\n  \"reason\": \"High intent, fits ICP, requested a demo.\",\n  \"next_action\": \"create_crm_contact\",\n  \"confidence\": 0.94\n}";

export const SEED_RUNS: Run[] = [
  { id: "#12846", workflowId: "wf2", workflow: "AI Lead Qualification", status: "Completed", started: "Dec 1, 2026 · 10:24 AM", duration: "12.4s", trigger: "New Lead (WACRM)", test: false, output: JSON_OUT,
    steps: [
      { node: "Trigger · New Lead", status: "Success", dur: "1.2s", detail: "Lead LD-7842 received from website form" },
      { node: "AI Agent · Qualify Lead", status: "Success", dur: "4.8s", detail: "Tool calls: 3 · tokens 2,341" },
      { node: "If/Else · Qualified?", status: "Success", dur: "0.3s", detail: "lead_score 92 ≥ 70 → Yes" },
      { node: "CRM · Create Contact", status: "Success", dur: "2.1s", detail: "Contact created" },
      { node: "Email · Send Follow-up", status: "Success", dur: "3.8s", detail: "Delivered" }
    ] },
  { id: "#12845", workflowId: "wf1", workflow: "New Lead to CRM & Follow-up", status: "Completed", started: "Dec 1, 2026 · 10:12 AM", duration: "9.1s", trigger: "New Lead (WACRM)", test: false, output: JSON_OUT,
    steps: [{ node: "Trigger · New Lead", status: "Success", dur: "1.0s", detail: "Lead received" }, { node: "CRM · Create Contact", status: "Success", dur: "2.4s", detail: "Contact created" }, { node: "Email · Send Follow-up", status: "Success", dur: "5.7s", detail: "Delivered" }] },
  { id: "#12844", workflowId: "wf5", workflow: "A/B Email Campaign", status: "Failed", started: "Dec 1, 2026 · 10:05 AM", duration: "2.3s", trigger: "Schedule", test: false, output: "{\n  \"error\": \"SMTP connection timeout\",\n  \"retryable\": true\n}",
    steps: [{ node: "Trigger · Schedule", status: "Success", dur: "0.1s", detail: "Fired" }, { node: "Email · Send Variant A", status: "Failed", dur: "2.2s", detail: "SMTP connection timeout. Retry available (2/3)." }, { node: "Goal · Customer", status: "Skipped", dur: "—", detail: "Not reached" }] },
  { id: "#12843", workflowId: "wf3", workflow: "Meeting Booking Automation", status: "Running", started: "Dec 1, 2026 · 10:03 AM", duration: "2m 14s", trigger: "Meeting Booked", test: false, output: "{}",
    steps: [{ node: "Trigger · Meeting Booked", status: "Success", dur: "0.4s", detail: "Booking received" }, { node: "Delay · Wait 1 hour", status: "Running", dur: "2m 14s", detail: "Waiting until 11:03 AM" }] }
];

export const TEMPLATES: Template[] = [
  { id: "t1", name: "Lead Qualification with AI", desc: "Automatically classify and route new leads.", apps: ["WACRM", "AI"], uses: "2,340 uses", risk: "Medium", graph: builtGraph() },
  { id: "t2", name: "Meeting Follow-up", desc: "Send confirmation and reminders after bookings.", apps: ["Google Calendar", "Email"], uses: "1,789 uses", risk: "Low", graph: meetingGraph() },
  { id: "t3", name: "Document Automation", desc: "Log leads to Sheets and notify the team.", apps: ["Google Sheets", "Slack"], uses: "1,156 uses", risk: "Low", graph: docGraph() },
  { id: "t4", name: "Lead Nurturing", desc: "Timed email sequence for cold leads.", apps: ["Email", "Delay"], uses: "960 uses", risk: "Low", graph: meetingGraph() },
  { id: "t5", name: "Data Sync (CRM → Sheets)", desc: "Keep a sheet in step with CRM contacts.", apps: ["WACRM", "Google Sheets"], uses: "5,300 uses", risk: "Low", graph: docGraph() },
  { id: "t6", name: "Support Escalation", desc: "Route urgent tickets to the right owner.", apps: ["WACRM", "Slack"], uses: "4,900 uses", risk: "Medium", graph: builtGraph() }
];

export interface Connection { name: string; status: "Connected" | "Not connected"; detail: string; color: string; letter: string }
export const CONNECTIONS: Connection[] = [
  { name: "Google Workspace", status: "Connected", detail: "1 account · alex@wacrm.com", color: "#EA4335", letter: "G" },
  { name: "Microsoft 365", status: "Connected", detail: "1 account · alex@wacrm.com", color: "#2563EB", letter: "M" },
  { name: "Slack", status: "Connected", detail: "WACRM workspace", color: "#4A154B", letter: "S" },
  { name: "Zoom", status: "Connected", detail: "Pro account", color: "#2D8CFF", letter: "Z" },
  { name: "HubSpot", status: "Not connected", detail: "Available to connect", color: "#FF7A59", letter: "H" },
  { name: "Notion", status: "Not connected", detail: "Available to connect", color: "#111827", letter: "N" }
];

export const NODE_CATALOG: { kind: NodeKind; title: string; sub: string; tab: string; icon: string }[] = [
  { kind: "ai", title: "AI Agent", sub: "Reason, use tools, and take action", tab: "AI", icon: "bot" },
  { kind: "ai", title: "AI Chain", sub: "Run a sequence of AI steps", tab: "AI", icon: "layers" },
  { kind: "text", title: "Generate Text", sub: "Create content with AI", tab: "AI", icon: "sparkles" },
  { kind: "classify", title: "Classify", sub: "Categorize text, leads or intent", tab: "AI", icon: "filter" },
  { kind: "summarize", title: "Summarize", sub: "Create concise summaries", tab: "AI", icon: "doc" },
  { kind: "cond", title: "Condition (If/Else)", sub: "Route based on rules", tab: "Logic", icon: "branch" },
  { kind: "split", title: "A/B Split", sub: "Test variations and compare results", tab: "Logic", icon: "split" },
  { kind: "wait", title: "Delay", sub: "Wait for a specified time", tab: "Utility", icon: "clock" },
  { kind: "email", title: "Email", sub: "Send an email to contacts", tab: "Actions", icon: "mail" },
  { kind: "crm", title: "CRM", sub: "Create, update or find records", tab: "Actions", icon: "user" },
  { kind: "task", title: "Create Task", sub: "Assign a follow-up task", tab: "Actions", icon: "check" },
  { kind: "slack", title: "Slack", sub: "Post a message to a channel", tab: "Apps", icon: "hash" },
  { kind: "sheets", title: "Google Sheets", sub: "Add row to a spreadsheet", tab: "Apps", icon: "grid" },
  { kind: "calendar", title: "Google Calendar", sub: "Create an event", tab: "Apps", icon: "calendar" },
  { kind: "end", title: "End", sub: "Finish this path", tab: "Utility", icon: "flag" }
];

export const NODE_LABEL: Record<NodeKind, string> = {
  trigger: "Trigger", ai: "AI Agent", cond: "Condition", crm: "CRM", email: "Email", slack: "Slack", task: "Task", end: "End",
  wait: "Delay", split: "A/B Split", sheets: "Google Sheets", calendar: "Google Calendar", text: "Generate Text", classify: "Classify", summarize: "Summarize"
};

/* ---------- state ---------- */
export interface State { workflows: Workflow[]; runs: Run[]; onboarded: boolean; aiConnections: AiConnection[] }
export type Action =
  | { type: "update"; id: string; fn: (w: Workflow) => Workflow }
  | { type: "add"; wf: Workflow }
  | { type: "remove"; id: string }
  | { type: "run"; run: Run }
  | { type: "onboarded" }
  | { type: "aiUpsert"; conn: AiConnection }
  | { type: "aiRemove"; id: string };

export function reduce(s: State, a: Action): State {
  switch (a.type) {
    case "update": return { ...s, workflows: s.workflows.map((w) => (w.id === a.id ? a.fn(w) : w)) };
    case "add": return { ...s, workflows: [a.wf, ...s.workflows] };
    case "remove": return { ...s, workflows: s.workflows.filter((w) => w.id !== a.id) };
    case "run": return { ...s, runs: [a.run, ...s.runs] };
    case "onboarded": return { ...s, onboarded: true };
    case "aiUpsert": return { ...s, aiConnections: s.aiConnections.some((c) => c.id === a.conn.id) ? s.aiConnections.map((c) => (c.id === a.conn.id ? a.conn : c)) : [...s.aiConnections, a.conn] };
    case "aiRemove": return { ...s, aiConnections: s.aiConnections.filter((c) => c.id !== a.id) };
  }
}

const KEY = "wacrm-workflow-builder-v1";
const RISKS: ToolRisk[] = ["Read", "Write", "External send", "Destructive"];
/** Fail-closed migration for saved agents. Never binds a connection; never trusts missing risk. */
export function migrateAgent(a: AgentConfig): AgentConfig {
  const legacyNoConn = !("connectionId" in (a as object)) || typeof a.connectionId !== "string";
  const tools = (a.tools ?? []).map((t) => {
    const known = RISKS.includes(t.risk);
    const risk: ToolRisk = known ? t.risk : "Destructive";
    return { ...t, risk, approval: risk === "Read" ? !!t.approval : true };
  });
  return { ...a, connectionId: legacyNoConn ? "" : a.connectionId, credential: legacyNoConn ? "" : a.credential, tools };
}

export function loadState(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>;
      // Migrate saves made before AI connections existed.
      // A01: legacy agents are never bound to a connection. connectionId stays empty,
      // so validateAgent blocks publish and live runs until a person picks a verified connection.
      // A05: tool risk is normalised fail-closed. Unknown or missing risk counts as non-read and needs approval.
      const workflows = (parsed.workflows ?? SEED_WORKFLOWS).map((w) => ({
        ...w,
        graph: { ...w.graph, nodes: w.graph.nodes.map((n) => (n.agent ? { ...n, agent: migrateAgent(n.agent as AgentConfig) } : n)) }
      }));
      return { workflows, runs: parsed.runs ?? SEED_RUNS, onboarded: !!parsed.onboarded, aiConnections: parsed.aiConnections ?? SEED_AI_CONNECTIONS };
    }
  } catch { /* corrupt storage: fall back to seed */ }
  return { workflows: SEED_WORKFLOWS, runs: SEED_RUNS, onboarded: false, aiConnections: SEED_AI_CONNECTIONS };
}
export function saveState(s: State) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
export function resetState() { try { localStorage.removeItem(KEY); } catch { /* none */ } }

/* ---------- helpers ---------- */
export function fmtNum(n: number): string { return n.toLocaleString("en-US"); }
export function nowLabel(): string {
  const d = new Date();
  return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

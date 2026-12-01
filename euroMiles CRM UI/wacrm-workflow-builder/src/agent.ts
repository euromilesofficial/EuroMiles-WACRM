import { MODELS, MODEL_BY_ID, modelSupports, usableModels, type AiConnection } from "./aiProviders";

/* AI Agent node (spec §9). Modelled on the n8n AI Agent: a root agent with attached sub-nodes.
   Chat Model (required), Memory (locked: "Coming later" in v1), Tools (allow-listed, per-tool approval),
   Output Parser. Nothing here calls a model; the simulator is deterministic and labelled as simulated. */

export type AgentType = "Tools Agent" | "Conversational" | "ReAct" | "Plan and Execute";
export type MemoryType = "None";           // locked in v1 (spec §9.9)
export type ParserType = "None" | "Structured JSON" | "Auto-fixing JSON";
export type ErrorPolicy = "Stop workflow" | "Continue (error output)" | "Continue with fallback";
export type MessageSource = "Connected chat trigger" | "Define below";
export type ToolRisk = "Read" | "Write" | "External send" | "Destructive";
export type LogRetention = 7 | 30 | 90;

export const MAX_STEPS = 100;            // spec §9.3: configurable 1–100
export const DEFAULT_STEPS = 25;         // spec §9.3: recommended default
export const MAX_INPUT_CHARS = 4000;     // spec §9.3: input length ceiling
export const BUDGET_ALERTS = [0.5, 0.75, 0.9]; // spec §9.7: early alerts
export const SCHEMA_TYPES = ["string", "number", "boolean", "array", "object"] as const;

export interface AgentTool { id: string; name: string; description: string; enabled: boolean; approval: boolean; risk: ToolRisk; sensitive: boolean }

export interface AgentConfig {
  name: string;
  description: string;
  agentType: AgentType;
  connectionId: string;   // which AI model connection supplies the model
  model: string;          // model id, must be enabled on that connection
  credential: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  messageSource: MessageSource;
  userMessage: string;
  memory: MemoryType;          // always "None" in v1
  tools: AgentTool[];
  parser: ParserType;
  schema: string;
  maxIterations: number;       // steps
  timeoutSec: number;
  costLimitUsd: number;
  fallbackModel: string;       // used only on rate limit or timeout, retried once
  onError: ErrorPolicy;
  batchSize: number;           // concurrent items
  safeMode: boolean;           // block every non-read tool
  logRetentionDays: LogRetention;
  returnIntermediateSteps: boolean;
}

export interface ChatModel { id: string; label: string; perCallUsd: number }
export const CHAT_MODELS: ChatModel[] = MODELS.map((m) => ({ id: m.id, label: m.label, perCallUsd: m.perCallUsd }));
export const AGENT_TYPES: AgentType[] = ["Tools Agent", "Conversational", "ReAct", "Plan and Execute"];

/* Risk drives defaults: anything beyond Read is sensitive and must need approval (spec §9.5). */
export const TOOL_CATALOG: AgentTool[] = [
  { id: "crm", name: "CRM lookup", description: "Read contacts and deals from WACRM", enabled: false, approval: false, risk: "Read", sensitive: false },
  { id: "enrich", name: "Enrich profile", description: "Company size, role and industry", enabled: false, approval: false, risk: "Read", sensitive: false },
  { id: "web", name: "Web search", description: "Search public web results", enabled: false, approval: false, risk: "Read", sensitive: false },
  { id: "docs", name: "Google Docs", description: "Create a document from a template", enabled: false, approval: true, risk: "Write", sensitive: true },
  { id: "calendar", name: "Calendar booking", description: "Create a calendar event", enabled: false, approval: true, risk: "Write", sensitive: true },
  { id: "email", name: "Send email", description: "Send an email to a contact", enabled: false, approval: true, risk: "External send", sensitive: true },
  { id: "slack", name: "Slack post", description: "Post a message to a channel", enabled: false, approval: true, risk: "External send", sensitive: true },
  { id: "http", name: "HTTP request", description: "Call an external API endpoint", enabled: false, approval: true, risk: "Destructive", sensitive: true }
];

export const SAMPLE_SCHEMA = `{
  "lead_score": "number",
  "qualification": "string",
  "reason": "string",
  "next_action": "string"
}`;

export function defaultAgent(name = "AI Agent"): AgentConfig {
  return {
    name,
    description: "",
    agentType: "Tools Agent",
    connectionId: "ai1",
    model: "gpt-4o",
    credential: "OpenAI · Sales team (simulated)",
    temperature: 0.2,
    maxTokens: 1024,
    systemPrompt: "",
    messageSource: "Connected chat trigger",
    userMessage: "",
    memory: "None",
    tools: TOOL_CATALOG.map((t) => ({ ...t })),
    parser: "None",
    schema: SAMPLE_SCHEMA,
    maxIterations: DEFAULT_STEPS,
    timeoutSec: 120,
    costLimitUsd: 0.5,
    fallbackModel: "gpt-4o-mini",
    onError: "Stop workflow",
    batchSize: 1,
    safeMode: false,
    logRetentionDays: 30,
    returnIntermediateSteps: false
  };
}

export function enabledTools(a: AgentConfig): AgentTool[] { return a.tools.filter((t) => t.enabled); }

/* Parse the output schema. Each value must be one of the allowed types (spec §9.6). Returns field count or an error. */
export function checkSchema(schema: string): { ok: true; fields: number } | { ok: false; error: string } {
  let obj: unknown;
  try { obj = JSON.parse(schema); } catch { return { ok: false, error: "Schema is not valid JSON" }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "Schema must be a JSON object" };
  const entries = Object.entries(obj as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: "Schema has no fields" };
  for (const [k, v] of entries) {
    if (typeof v !== "string" || !(SCHEMA_TYPES as readonly string[]).includes(v)) {
      return { ok: false, error: `Field "${k}" must be one of ${SCHEMA_TYPES.join(", ")}` };
    }
  }
  return { ok: true, fields: entries.length };
}

export interface Issue { level: "block" | "warn"; text: string }
export function validateAgent(a: AgentConfig, conns: AiConnection[] = []): Issue[] {
  const out: Issue[] = [];
  const n = a.name || "AI Agent";
  const conn = conns.find((c) => c.id === a.connectionId);
  if (!conn || conn.status !== "Connected") {
    out.push({ level: "block", text: `${n}: connect an AI model provider (Connections → AI Models)` });
  } else if (!conn.models.includes(a.model)) {
    out.push({ level: "block", text: `${n}: ${MODEL_BY_ID[a.model]?.label ?? "this model"} is not enabled on ${conn.name}` });
  } else {
    const m = MODEL_BY_ID[a.model];
    const need = { tools: enabledTools(a).length > 0, structured: a.parser !== "None" };
    const s = modelSupports(m, need);
    if (!s.ok) out.push({ level: "block", text: `${n}: ${m.label} lacks ${s.missing.map((x) => (x === "tools" ? "tool calling" : "structured output")).join(" and ")}, which this agent uses` });
  }
  if (!a.model) out.push({ level: "block", text: `${n}: choose a chat model` });
  if (!a.systemPrompt.trim()) out.push({ level: "block", text: `${n}: add system instructions` });
  if (a.systemPrompt.length > MAX_INPUT_CHARS) out.push({ level: "block", text: `${n}: instructions exceed ${MAX_INPUT_CHARS} characters` });
  if (a.messageSource === "Define below" && !a.userMessage.trim()) out.push({ level: "block", text: `${n}: define the user message` });
  if (!(a.maxIterations >= 1 && a.maxIterations <= MAX_STEPS)) out.push({ level: "block", text: `${n}: steps must be 1 to ${MAX_STEPS}` });
  if (!(a.timeoutSec >= 5 && a.timeoutSec <= 900)) out.push({ level: "block", text: `${n}: timeout must be 5 to 900 seconds` });
  if (!(a.costLimitUsd > 0)) out.push({ level: "block", text: `${n}: cost limit must be above 0` });
  if (enabledTools(a).length === 0) out.push({ level: "block", text: `${n}: connect at least one tool` });
  for (const t of enabledTools(a).filter((x) => x.risk !== "Read" && !x.approval)) {
    out.push({ level: "block", text: `${n}: ${t.name} (${t.risk}) needs approval` });
  }
  if (a.parser !== "None") {
    const c = checkSchema(a.schema);
    if (!c.ok) out.push({ level: "block", text: `${n}: ${c.error}` });
  }
  return out;
}

export interface TraceLine { iter: number; kind: "model" | "tool" | "approval" | "stop" | "final" | "budget" | "blocked"; text: string; usd: number }
export interface AgentRunResult {
  status: "Completed" | "Stopped: max steps" | "Stopped: cost limit" | "Stopped: timeout" | "Waiting for approval";
  lines: TraceLine[];
  iterations: number;
  toolCalls: number;
  usd: number;
  output: string;
  fallbackNote: string | null;
}

/* Bounded, deterministic simulation of the agent loop. Enforces steps, timeout, cost ceiling,
   budget alerts (50/75/90%), safe mode and per-tool approval. Never calls a model or a tool. */
export function simulateAgent(a: AgentConfig, input: string): AgentRunResult {
  const model = CHAT_MODELS.find((m) => m.id === a.model) ?? CHAT_MODELS[0];
  const tools = enabledTools(a);
  const lines: TraceLine[] = [];
  let usd = 0, elapsed = 0, toolCalls = 0, it = 0, status: AgentRunResult["status"] = "Completed";
  let nextAlert = 0;
  const perStep = 1.8; // simulated seconds per model call
  const alerts = BUDGET_ALERTS.map((p) => ({ p, at: a.costLimitUsd * p }));
  for (let i = 0; ; i++) {
    it += 1;
    if (it > a.maxIterations) { status = "Stopped: max steps"; lines.push({ iter: it, kind: "stop", text: `Stopped: reached max steps (${a.maxIterations})`, usd: 0 }); break; }
    if (elapsed + perStep > a.timeoutSec) { status = "Stopped: timeout"; lines.push({ iter: it, kind: "stop", text: `Stopped: timeout after ${a.timeoutSec}s`, usd: 0 }); break; }
    if (usd + model.perCallUsd > a.costLimitUsd) { status = "Stopped: cost limit"; lines.push({ iter: it, kind: "stop", text: `Stopped: next call would exceed cost limit $${a.costLimitUsd.toFixed(2)}`, usd: 0 }); break; }
    usd += model.perCallUsd; elapsed += perStep;
    for (; nextAlert < alerts.length && usd >= alerts[nextAlert].at; nextAlert++) {
      lines.push({ iter: it, kind: "budget", text: `Budget alert: ${Math.round(alerts[nextAlert].p * 100)}% of cost limit used`, usd: 0 });
    }
    const t = tools[i];
    if (!t) { lines.push({ iter: it, kind: "final", text: "Answer ready from prompt and tool results", usd: model.perCallUsd }); break; }
    lines.push({ iter: it, kind: "model", text: `Decide next step: call ${t.name}`, usd: model.perCallUsd });
    if (a.safeMode && t.risk !== "Read") {
      lines.push({ iter: it, kind: "blocked", text: `${t.name} blocked by safe mode (${t.risk} tools are off)`, usd: 0 });
      continue;
    }
    if (t.risk !== "Read" || t.approval) {
      lines.push({ iter: it, kind: "approval", text: `${t.name} needs approval. Paused until a person approves this call.`, usd: 0 });
      status = "Waiting for approval";
      break;
    }
    toolCalls += 1;
    lines.push({ iter: it, kind: "tool", text: `${t.name} → ${t.description}`, usd: 0 });
  }
  const fallbackNote = a.fallbackModel && a.fallbackModel !== a.model ? `Fallback ${a.fallbackModel} is used once, only on rate limit or timeout.` : null;
  const output = status === "Completed"
    ? (a.parser === "None" ? JSON.stringify({ text: "Lead qualified. Next action: create the contact.", input: input.slice(0, 80) }, null, 2) : `{\n  "lead_score": 92,\n  "qualification": "high",\n  "reason": "Simulated output. No model was called.",\n  "next_action": "create_crm_contact"\n}`)
    : `{\n  "status": "${status}",\n  "tool_calls": ${toolCalls}\n}`;
  return { status, lines, iterations: Math.min(it, a.maxIterations), toolCalls, usd, output, fallbackNote };
}

export function agentSummary(a: AgentConfig): string {
  const n = enabledTools(a).length;
  return `${n} tool${n === 1 ? "" : "s"} · max ${a.maxIterations} steps · $${a.costLimitUsd.toFixed(2)} limit`;
}

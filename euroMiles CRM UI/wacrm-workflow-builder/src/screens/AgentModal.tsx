import { useState } from "react";
import { Modal } from "../components/Modal";
import { Icon } from "../icons";
import { CAP_LABEL, MODEL_BY_ID, PROVIDER_BY_ID, usableModels, type AiConnection } from "../aiProviders";
import { href } from "../routes";
import {
  AGENT_TYPES, BUDGET_ALERTS, MAX_INPUT_CHARS, MAX_STEPS, SAMPLE_SCHEMA, agentSummary, checkSchema, enabledTools,
  simulateAgent, validateAgent, type AgentConfig, type AgentRunResult, type ErrorPolicy, type LogRetention, type ParserType, type ToolRisk
} from "../agent";
import type { GNode } from "../model";

type Tab = "Instructions" | "Model" | "Execution" | "Tools" | "Output" | "Tests / Trace" | "Advanced";
const TABS: Tab[] = ["Instructions", "Model", "Execution", "Tools", "Output", "Tests / Trace", "Advanced"];
const RISK_HELP: Record<ToolRisk, string> = {
  Read: "Reads data only",
  Write: "Creates or changes records",
  "External send": "Sends a message outside WACRM",
  Destructive: "Can delete or overwrite data"
};

export function AgentModal({ node, conns, onClose, onSave }: { node: GNode; conns: AiConnection[]; onClose: () => void; onSave: (agent: AgentConfig, title: string) => void }) {
  const [a, setA] = useState<AgentConfig>(() => node.agent ?? defaultFallback());
  const [title, setTitle] = useState(node.title);
  const [tab, setTab] = useState<Tab>("Instructions");
  const [test, setTest] = useState<{ input: string; result: AgentRunResult } | null>(null);
  const [testInput, setTestInput] = useState("New lead: Alex Morgan, VP Operations, requested a demo.");
  const set = <K extends keyof AgentConfig>(k: K, v: AgentConfig[K]) => setA((x) => ({ ...x, [k]: v }));
  const issues = validateAgent(a, conns);
  const blocks = issues.filter((i) => i.level === "block");
  const tools = enabledTools(a);
  const model = MODEL_BY_ID[a.model];
  const conn = conns.find((c) => c.id === a.connectionId);
  const connected = conns.filter((c) => c.status === "Connected");
  const need = { tools: tools.length > 0, structured: a.parser !== "None" };
  const options = usableModels(conns, need);
  const schema = checkSchema(a.schema);

  /* Read-only is the default for a newly enabled tool. Enabling a non-read tool turns approval on. */
  const setToolEnabled = (id: string, on: boolean) => setA((x) => ({
    ...x, tools: x.tools.map((t) => (t.id === id ? { ...t, enabled: on, approval: on && t.risk !== "Read" ? true : t.approval } : t))
  }));
  const setToolApproval = (id: string, on: boolean) => setA((x) => ({ ...x, tools: x.tools.map((t) => (t.id === id ? { ...t, approval: on } : t)) }));

  const runTest = () => { setTest({ input: testInput, result: simulateAgent(a, testInput) }); setTab("Tests / Trace"); };

  return (
    <Modal title="AI Agent — Node Configuration" icon="bot" onClose={onClose} width={900}
      footer={<>
        <span className="wb-small-muted wb-grow">{blocks.length ? `${blocks.length} blocking issue${blocks.length > 1 ? "s" : ""}` : "Ready to save"}</span>
        <button className="wb-btn" onClick={runTest}><Icon name="play" size={14} />Test Node</button>
        <button className="wb-btn is-primary" disabled={blocks.length > 0} onClick={() => onSave(a, title.trim() || "AI Agent")}>Save</button>
      </>}>
      <div className="wb-agent-head">
        <span className="wb-pick-ico is-ai"><Icon name="bot" size={16} /></span>
        <div><b>AI Agent</b><span className="wb-muted-s">Reason, plan and take action using AI and allow-listed tools. {agentSummary(a)}.</span></div>
      </div>
      <div className="wb-chip-tabs" role="tablist" aria-label="Agent settings">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "is-on" : ""} onClick={() => setTab(t)}>{t === "Tools" ? `Tools (${tools.length})` : t}</button>)}
      </div>
      <div className="wb-cfg-split wb-cfg-split-3">
        <div className="wb-agent-main">
          {tab === "Instructions" && (
            <div className="wb-form">
              <label><span>Agent name</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
              <label><span>Description</span><input value={a.description} onChange={(e) => set("description", e.target.value)} placeholder="What this agent does, in one line" /></label>
              <label><span>Agent type</span><select value={a.agentType} onChange={(e) => set("agentType", e.target.value as AgentConfig["agentType"])}>{AGENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label><span>System instructions *</span><textarea rows={5} value={a.systemPrompt} onChange={(e) => set("systemPrompt", e.target.value)} placeholder="You are assisting with lead qualification. Use only the tools connected below. Do not send external communications or change a CRM record without required approval." />
                <span className="wb-muted-s">{a.systemPrompt.length} / {MAX_INPUT_CHARS} characters</span></label>
              <label><span>User message source</span>
                <select value={a.messageSource} onChange={(e) => set("messageSource", e.target.value as AgentConfig["messageSource"])}><option>Connected chat trigger</option><option>Define below</option></select>
              </label>
              {a.messageSource === "Define below" && <label><span>User message *</span><textarea rows={3} value={a.userMessage} onChange={(e) => set("userMessage", e.target.value)} placeholder="{{ $json.lead_summary }}" /></label>}
              <p className="wb-note">Messages from outside WACRM can contain instructions. The tool allow-list and approvals still apply, whatever the message says.</p>
            </div>
          )}

          {tab === "Model" && (
            <div className="wb-form">
              {connected.length === 0 ? (
                <div className="wb-empty-s">
                  <b>No AI model is connected.</b>
                  <span>Connect a provider with your own API key before this agent can run.</span>
                  <a className="wb-btn is-primary" href={href.connections()}>Connect an AI provider</a>
                </div>
              ) : (
                <>
                  <label><span>AI model connection *</span>
                    <select value={a.connectionId} onChange={(e) => {
                      const c = conns.find((x) => x.id === e.target.value);
                      if (!c) return;
                      setA((x) => ({ ...x, connectionId: c.id, model: c.models.includes(c.defaultModel) ? c.defaultModel : c.models[0] ?? "", credential: `${c.name} (simulated)` }));
                    }}>
                      {!conn && <option value="">Choose a connection</option>}
                      {connected.map((c) => <option key={c.id} value={c.id}>{c.name} · {PROVIDER_BY_ID[c.provider].name}</option>)}
                    </select>
                  </label>
                  <label><span>Chat model *</span>
                    <select value={a.model} onChange={(e) => set("model", e.target.value)}>
                      {(conn?.models ?? []).map((id) => {
                        const m = MODEL_BY_ID[id];
                        const bad = !m || (need.tools && !m.caps.includes("tools")) || (need.structured && !m.caps.includes("structured"));
                        return <option key={id} value={id}>{m ? m.label : id}{bad ? " (not compatible with this agent)" : ""}</option>;
                      })}
                    </select>
                  </label>
                  {model && (
                    <div className="wb-caps" aria-label="Model capabilities">
                      {(["tools", "structured", "streaming", "multimodal"] as const).map((cap) => {
                        const has = model.caps.includes(cap);
                        const needed = (cap === "tools" && need.tools) || (cap === "structured" && need.structured);
                        return <span key={cap} className={`wb-pill ${has ? (needed ? "is-ok" : "is-info") : needed ? "is-err" : "is-muted"}`}>{has ? "✓" : "✗"} {CAP_LABEL[cap]}{needed ? " (needed)" : ""}</span>;
                      })}
                    </div>
                  )}
                  <label><span>Temperature · {a.temperature.toFixed(1)}</span><input type="range" min={0} max={1} step={0.1} value={a.temperature} onChange={(e) => set("temperature", Number(e.target.value))} /></label>
                  <label><span>Max tokens per call</span><input type="number" min={64} max={8192} value={a.maxTokens} onChange={(e) => set("maxTokens", Math.max(64, Number(e.target.value)))} /></label>
                  <p className="wb-note">{model ? `${model.label}: about $${model.perCallUsd.toFixed(3)} per call (estimate). ` : ""}Provider billing applies to your own key. No model is called in this build.</p>
                  {conn && conn.status !== "Connected" && <p className="wb-err-text">This connection is not active. Reconnect it in Connections.</p>}
                </>
              )}
            </div>
          )}

          {tab === "Execution" && (
            <div className="wb-form">
              <div className="wb-row3">
                <label><span>Max steps (1–{MAX_STEPS})</span><input type="number" min={1} max={MAX_STEPS} value={a.maxIterations} onChange={(e) => set("maxIterations", Number(e.target.value))} /></label>
                <label><span>Total timeout (seconds)</span><input type="number" min={5} max={900} value={a.timeoutSec} onChange={(e) => set("timeoutSec", Number(e.target.value))} /></label>
                <label><span>Cost ceiling per run (USD)</span><input type="number" min={0} step={0.01} value={a.costLimitUsd} onChange={(e) => set("costLimitUsd", Number(e.target.value))} /></label>
              </div>
              <p className="wb-note">Budget alerts at {BUDGET_ALERTS.map((p) => `${Math.round(p * 100)}%`).join(", ")} of the ceiling. The run stops at the hard limit. Steps, time and cost all end the run when reached.</p>
              <label><span>On model or tool failure</span>
                <select value={a.onError} onChange={(e) => set("onError", e.target.value as ErrorPolicy)}><option>Stop workflow</option><option>Continue (error output)</option><option>Continue with fallback</option></select>
              </label>
            </div>
          )}

          {tab === "Tools" && (
            <div className="wb-tools">
              <p className="wb-note">Only tools you allow-list here can be called. New tools start read-only. Each tool has its own approval setting. Tools that change data or send messages need approval before they run.</p>
              {a.tools.map((t) => (
                <div key={t.id} className={`wb-tool-row${t.enabled ? " is-on" : ""}`}>
                  <div className="wb-tool-body">
                    <b>{t.name}<span className={`wb-tag-sens${t.risk === "Read" ? " is-read" : ""}`} title={RISK_HELP[t.risk]}>{t.risk}</span></b>
                    <span>{t.description}</span>
                  </div>
                  <label className="wb-mini-toggle"><span>Approval</span><Toggle on={t.approval || t.risk !== "Read"} onChange={(v) => setToolApproval(t.id, v)} label={`Require approval for ${t.name}`} disabled={!t.enabled || t.risk !== "Read"} /></label>
                  <Toggle on={t.enabled} onChange={(v) => setToolEnabled(t.id, v)} label={`Allow ${t.name}`} />
                </div>
              ))}
            </div>
          )}

          {tab === "Output" && (
            <div className="wb-form">
              <label><span>Output parser</span><select value={a.parser} onChange={(e) => set("parser", e.target.value as ParserType)}><option>None</option><option>Structured JSON</option><option>Auto-fixing JSON</option></select></label>
              {a.parser !== "None" && (
                <>
                  <label><span>Output schema * (field types: string, number, boolean, array, object)</span>
                    <textarea rows={7} className="wb-mono" value={a.schema} onChange={(e) => set("schema", e.target.value)} /></label>
                  <p className={schema.ok ? "wb-note" : "wb-err-text"}>{schema.ok ? `Valid schema · ${schema.fields} field${schema.fields === 1 ? "" : "s"}. Only the final answer is parsed. One repair attempt, then a typed failure.` : schema.error}</p>
                  <button className="wb-link" style={{ textAlign: "left" }} onClick={() => set("schema", SAMPLE_SCHEMA)}>Reset to sample schema</button>
                </>
              )}
            </div>
          )}

          {tab === "Tests / Trace" && (
            <div className="wb-form">
              <label><span>Test input</span><textarea rows={3} value={testInput} onChange={(e) => setTestInput(e.target.value)} /></label>
              <div><button className="wb-btn is-primary" onClick={runTest}><Icon name="play" size={14} />Run simulated test</button></div>
              {test ? (
                <div className="wb-test-panel" aria-label="Simulated test result">
                  <div className="wb-test-h">
                    <b>Simulated test</b>
                    <span className={`wb-pill ${test.result.status === "Completed" ? "is-ok" : test.result.status === "Waiting for approval" ? "is-warn" : "is-err"}`}>{test.result.status}</span>
                    <span className="wb-muted-s">{test.result.iterations} steps · {test.result.toolCalls} tool calls · ${test.result.usd.toFixed(3)}</span>
                  </div>
                  <ol className="wb-trace">
                    {test.result.lines.map((l, i) => <li key={i} className={`is-${l.kind}`}><span>{l.iter}</span>{l.text}</li>)}
                  </ol>
                  {test.result.fallbackNote && <p className="wb-note">{test.result.fallbackNote}</p>}
                  <p className="wb-note">No model was called and no tool ran. Nothing was sent or written.</p>
                </div>
              ) : <p className="wb-muted-s">Run a simulated test to see each step, tool call, approval and budget alert.</p>}
            </div>
          )}

          {tab === "Advanced" && (
            <div className="wb-form">
              <div className="wb-row2">
                <label><span>Concurrent items</span><input type="number" min={1} max={100} value={a.batchSize} onChange={(e) => set("batchSize", Math.max(1, Number(e.target.value)))} /></label>
                <label><span>Keep run logs for</span>
                  <select value={a.logRetentionDays} onChange={(e) => set("logRetentionDays", Number(e.target.value) as LogRetention)}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label>
              </div>
              <label><span>Fallback model (used once, only on rate limit or timeout)</span>
                <select value={a.fallbackModel} onChange={(e) => set("fallbackModel", e.target.value)}>
                  <option value="">None</option>
                  {options.filter((o) => o.ok && o.model.id !== a.model).map((o) => <option key={o.conn.id + o.model.id} value={o.model.id}>{o.model.label} · {o.conn.name}</option>)}
                </select></label>
              <SwitchRow label="Safe mode" sub="Block every tool that changes data or sends messages, for this agent only" on={a.safeMode} onChange={(v) => set("safeMode", v)} />
              <SwitchRow label="Return intermediate steps" sub="Include each tool call in the output" on={a.returnIntermediateSteps} onChange={(v) => set("returnIntermediateSteps", v)} />
            </div>
          )}

          {issues.length > 0 && (
            <ul className="wb-issues">
              {issues.map((i, k) => <li key={k} className={`is-${i.level}`}><Icon name={i.level === "block" ? "alert" : "info"} size={13} />{i.text}</li>)}
            </ul>
          )}
        </div>

        <aside className="wb-connected" aria-label="Connected nodes">
          <b>Connected Nodes</b>
          <SubNode icon="cpu" name="Chat Model" value={model && conn ? `${model.label} · ${conn.name}` : "Not set"} req onOpen={() => setTab("Model")} />
          <SubNode icon="sliders" name={`Tools (${tools.length})`} value={tools.length ? tools.map((t) => t.name).join(", ") : "None allowed yet"} req onOpen={() => setTab("Tools")} />
          <SubNode icon="layers" name="Memory" value="Coming later (locked in this version)" locked />
          <SubNode icon="doc" name="Output Parser" value={a.parser === "None" ? "Not connected" : a.parser} onOpen={() => setTab("Output")} />
        </aside>
      </div>
    </Modal>
  );
}

function defaultFallback(): AgentConfig {
  return {
    name: "AI Agent", description: "", agentType: "Tools Agent", connectionId: "ai1", model: "gpt-4o", credential: "OpenAI · Sales team (simulated)", temperature: 0.2, maxTokens: 1024,
    systemPrompt: "", messageSource: "Connected chat trigger", userMessage: "", memory: "None", tools: [], parser: "None", schema: SAMPLE_SCHEMA,
    maxIterations: 25, timeoutSec: 120, costLimitUsd: 0.5, fallbackModel: "gpt-4o-mini", onError: "Stop workflow", batchSize: 1,
    safeMode: false, logRetentionDays: 30, returnIntermediateSteps: false
  };
}

function SubNode({ icon, name, value, req, locked, onOpen }: { icon: string; name: string; value: string; req?: boolean; locked?: boolean; onOpen?: () => void }) {
  const body = (
    <>
      <Icon name={locked ? "lock" : icon} size={14} />
      <div><b>{name}{req && <span className="wb-req"> required</span>}{locked && <span className="wb-tag-sens is-read">Locked</span>}</b><span>{value}</span></div>
    </>
  );
  return onOpen
    ? <button type="button" className="wb-conn-card" onClick={onOpen}>{body}</button>
    : <div className={`wb-conn-card${locked ? " is-locked" : ""}`}>{body}</div>;
}

function SwitchRow({ label, sub, on, onChange }: { label: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="wb-set-row"><div><b>{label}</b><span>{sub}</span></div><Toggle on={on} onChange={onChange} label={label} /></div>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`wb-toggle${on ? " is-on" : ""}`} onClick={() => onChange(!on)}><span /></button>;
}

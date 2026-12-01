import { useState } from "react";
import { Modal } from "../components/Modal";
import { Icon } from "../icons";
import { NODE_LABEL, type GNode } from "../model";
import { effectiveConfig, missingRequired, needsApprovalOff, simulateNode, SCHEMA, type Field } from "../nodeSchema";
import { maskOutput } from "./Executions";
import { Toggle } from "./AgentModal";

type Cfg = Record<string, string | number | boolean>;
type Tab = "Configure" | "Settings" | "Test";
const ICON: Record<string, string> = { trigger: "zap", cond: "branch", split: "split", crm: "user", email: "mail", slack: "hash", task: "check", end: "flag", wait: "clock", sheets: "grid", calendar: "calendar", text: "sparkles", classify: "filter", summarize: "doc" };

export interface BranchOut { label: string; connected: boolean }

export function NodeConfig({ node, outs, onClose, onSave, onDelete }: { node: GNode; outs: BranchOut[]; onClose: () => void; onSave: (patch: Partial<Omit<GNode, "id">>) => void; onDelete: () => void }) {
  const schema = SCHEMA[node.kind];
  const [tab, setTab] = useState<Tab>("Configure");
  const [title, setTitle] = useState(node.title);
  const [sub, setSub] = useState(node.sub);
  const [cfg, setCfg] = useState<Cfg>(() => effectiveConfig(node.kind, node.config));
  const [pinOn, setPinOn] = useState<boolean>(!!node.config.pinned);
  const [pinnedJson] = useState<string>(String(node.config.pinnedJson ?? ""));
  const set = (k: string, v: string | number | boolean) => setCfg((c) => ({ ...c, [k]: v }));
  const missing = missingRequired(node.kind, cfg);
  const sim = simulateNode(node.kind, title, cfg);
  const [testOut, setTestOut] = useState<{ output: Record<string, unknown>; branch?: string } | null>(null);
  const approvalOff = needsApprovalOff(node.kind, cfg);

  const save = () => {
    if (missing.length) { setTab("Configure"); return; }
    onSave({ title: title.trim() || NODE_LABEL[node.kind], sub, config: { ...cfg, pinned: pinOn, pinnedJson } });
  };

  return (
    <Modal title={`${NODE_LABEL[node.kind]} — Node Configuration`} icon={ICON[node.kind] ?? "info"} onClose={onClose} width={620}
      footer={<>
        <button className="wb-btn is-danger-ghost" onClick={onDelete} disabled={node.kind === "trigger"}><Icon name="trash" size={14} />Remove</button>
        <span className="wb-grow" />
        <button className="wb-btn" onClick={onClose}>Cancel</button>
        <button className="wb-btn is-primary" onClick={save}>Save</button>
      </>}>
      <div className="wb-cfg-head"><span className={`wb-pick-ico is-${node.kind}`}><Icon name={ICON[node.kind] ?? "info"} size={15} /></span><div><b>{NODE_LABEL[node.kind]}</b><span className="wb-muted-s">{schema?.summary ?? node.sub}</span></div></div>
      <div className="wb-chip-tabs" role="tablist" aria-label="Node settings">
        {(["Configure", "Settings", "Test"] as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "is-on" : ""} onClick={() => setTab(t)}>{t}</button>)}
      </div>

      {tab === "Configure" && (
        <div className="wb-form">
          <label><span>Step name</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label><span>Description</span><input value={sub} onChange={(e) => setSub(e.target.value)} /></label>
          {schema?.fields.map((f) => <FieldInput key={f.key} f={f} value={cfg[f.key]} onChange={(v) => set(f.key, v)} />)}
          {!schema && <p className="wb-note">This node has no settings yet.</p>}
          {schema?.branches && (
            <div className="wb-branches" aria-label="Branches">
              <b>Branches</b>
              {outs.map((o) => <div key={o.label} className={`wb-branch${o.connected ? "" : " is-open"}`}><span>{o.label}</span>{o.connected ? "Connected" : "Not connected. Add a step from this branch."}</div>)}
            </div>
          )}
          {missing.length > 0 && <p className="wb-err-text" role="alert">Required: {missing.join(", ")}</p>}
        </div>
      )}

      {tab === "Settings" && (
        <div className="wb-form">
          <label><span>On error</span>
            <select value={String(cfg.errorPolicy ?? "Stop workflow")} onChange={(e) => set("errorPolicy", e.target.value)}>
              <option>Stop workflow</option><option>Continue with fallback</option><option>Retry up to 3 times</option>
            </select>
          </label>
          {schema?.sensitive && (
            <div className="wb-set-row">
              <div><b>Require approval before running</b><span>This step writes or sends. A person approves each run.</span></div>
              <Toggle on={cfg.approval !== false} onChange={(v) => set("approval", v)} label="Require approval before running" />
            </div>
          )}
          {approvalOff && <p className="wb-note wb-warn-text">Approval is off for a step that sends or writes. Publish will show a warning.</p>}
          {!schema?.sensitive && <p className="wb-note">This step only reads or computes values. No approval is needed.</p>}
        </div>
      )}

      {tab === "Test" && (
        <div className="wb-test-panel" aria-label="Simulated node test">
          <div className="wb-test-h"><b>Simulated test</b><span className="wb-pill is-draft">No live effects</span></div>
          <p className="wb-note">Runs this step on sample input. Nothing is sent, written or called.</p>
          <div className="wb-node-test-grid">
            <div><b className="wb-small-h">Input (sample)</b><pre className="wb-code wb-code-sm">{maskOutput(JSON.stringify({ lead: { id: "LD-7842", name: "Alex Morgan", email: "alex@acme.com", lead_score: 92 } }, null, 2))}</pre></div>
            <div><b className="wb-small-h">Output</b>{testOut ? <pre className="wb-code wb-code-sm">{maskOutput(JSON.stringify(testOut.output, null, 2))}</pre> : <p className="wb-muted-s">Run the test to see output.</p>}</div>
          </div>
          {testOut?.branch && <p className="wb-note">Took branch: <b>{testOut.branch}</b></p>}
          <div className="wb-row-gap wb-wrap">
            <button className="wb-btn" onClick={() => setTestOut(sim)}><Icon name="play" size={14} />Test step</button>
            <div className="wb-set-inline"><Toggle on={pinOn} onChange={setPinOn} label="Pin as Test Data" /><span>Pin as Test Data</span></div>
            {pinOn && testOut && <span className="wb-muted-s">Pinned output will be used for tests.</span>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: string | number | boolean | undefined; onChange: (v: string | number | boolean) => void }) {
  const id = `f-${f.key}`;
  const label = <span>{f.label}{f.required && " *"}{f.help && <em className="wb-help"> {f.help}</em>}</span>;
  if (f.type === "select") return <label htmlFor={id}>{label}<select id={id} value={String(value ?? f.def)} onChange={(e) => onChange(e.target.value)}>{(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select></label>;
  if (f.type === "textarea") return <label htmlFor={id}>{label}<textarea id={id} rows={3} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} /></label>;
  if (f.type === "number") return <label htmlFor={id}>{label}<input id={id} type="number" min={0} value={Number(value ?? 0)} onChange={(e) => onChange(Number(e.target.value))} /></label>;
  return <label htmlFor={id}>{label}<input id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} /></label>;
}

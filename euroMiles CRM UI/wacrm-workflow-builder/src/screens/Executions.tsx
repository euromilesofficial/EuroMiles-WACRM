import { useMemo, useState } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import type { Run, Step } from "../model";

type Filter = "All" | "Completed" | "Failed" | "Running";
type DetailTab = "Input" | "Output" | "Logs";
type OutFormat = "Pretty" | "JSON" | "Table";

/* Masks sensitive values in any output before it is shown. Unmasking needs the Admin role (not implemented in this build). */
export function maskOutput(text: string): string {
  return text.replace(/"(email|phone|ssn|card)"\s*:\s*"[^"]*"/gi, (_m, k: string) => `"${k}": "••••  masked"`);
}

export function Executions({ runId }: { runId: string | null }) {
  const { state, dispatch, go, toast } = useApp();
  const [filter, setFilter] = useState<Filter>("All");
  const [tab, setTab] = useState<DetailTab>("Output");
  const [fmt, setFmt] = useState<OutFormat>("Pretty");
  const [pinned, setPinned] = useState<Record<string, boolean>>({});
  const rows = useMemo(() => state.runs.filter((r) => filter === "All" || r.status === filter), [state.runs, filter]);
  const run: Run | undefined = state.runs.find((r) => r.id === runId) ?? rows[0];
  const count = (f: Filter) => (f === "All" ? state.runs.length : state.runs.filter((r) => r.status === f).length);

  const rerun = () => {
    if (!run) return;
    const copy: Run = { ...run, id: `#${Math.floor(12900 + Math.random() * 90)}`, started: "just now", status: "Completed", steps: run.steps.map((s) => ({ ...s, status: s.status === "Failed" ? "Success" : s.status })), duration: "simulated", test: true };
    dispatch({ type: "run", run: copy });
    go(`#/executions/${encodeURIComponent(copy.id)}`);
    toast("Simulated re-run finished. No live actions were taken.");
  };

  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div><h1>Executions</h1><p className="wb-sub">Inspect runs step by step. Values are masked for sensitive fields.</p></div>
      </div>
      <div className="wb-exec-layout">
        <section className="wb-card" aria-label="Run list">
          <div className="wb-tabs" role="tablist" aria-label="Filter runs">
            {(["All", "Completed", "Failed", "Running"] as Filter[]).map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "is-on" : ""} onClick={() => setFilter(f)}>{f}<span>{count(f)}</span></button>
            ))}
          </div>
          {rows.length === 0 && <div className="wb-empty"><Icon name="play" size={24} /><b>No runs yet</b><span>Publish a workflow or run a test to see executions here.</span></div>}
          <ul className="wb-run-list">
            {rows.map((r) => (
              <li key={r.id}>
                <button className={run?.id === r.id ? "is-on" : ""} onClick={() => go(`#/executions/${encodeURIComponent(r.id)}`)}>
                  <span className={`wb-dot-s is-${r.status === "Completed" ? "ok" : r.status === "Failed" ? "err" : "run"}`} />
                  <div><b>{r.workflow} <span className="wb-muted-s">{r.id}</span></b><span>{r.started} · {r.duration} · {r.test ? "Simulated test" : "Simulated run"}</span></div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {run ? (
          <section className="wb-card wb-exec-detail" aria-label="Execution details">
            <div className="wb-card-h">
              <div>
                <h2>{run.workflow}</h2>
                <div className="wb-run-meta">
                  <span className={`wb-pill ${run.status === "Completed" ? "is-ok" : run.status === "Failed" ? "is-err" : "is-info"}`}>{run.status}</span>
                  <span className="wb-muted-s">Run {run.id} · Started {run.started} · {run.duration}</span>
                  <span className="wb-pill is-draft">Simulated</span>
                </div>
              </div>
              <button className="wb-btn" onClick={rerun}><Icon name="refresh" size={14} />Re-run</button>
            </div>
            {run.status === "Failed" && <div className="wb-err-banner"><Icon name="alert" size={14} />A step failed. Retry is available for this step. Downstream steps were skipped.</div>}
            <div className="wb-exec-cols">
              <ol className="wb-timeline">
                {run.steps.map((s, i) => <StepRow key={i} step={s} active={i === 0} />)}
              </ol>
              <div className="wb-io">
                <div className="wb-chip-tabs" role="tablist">
                  {(["Input", "Output", "Logs"] as DetailTab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "is-on" : ""} onClick={() => setTab(t)}>{t}</button>)}
                </div>
                {tab === "Output" && (
                  <div className="wb-chip-tabs" role="tablist" aria-label="Output format">
                    {(["Pretty", "JSON", "Table"] as OutFormat[]).map((f) => <button key={f} role="tab" aria-selected={fmt === f} className={fmt === f ? "is-on" : ""} onClick={() => setFmt(f)}>{f}</button>)}
                  </div>
                )}
                {tab === "Output" && fmt === "Table" ? (
                  <table className="wb-table wb-kv"><tbody>{Object.entries(parseLoose(maskOutput(run.output))).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
                ) : (
                  <pre className="wb-code" aria-label={`${tab} data`}>{tab === "Output" ? maskOutput(run.output) : tab === "Input" ? maskOutput(`{\n  "email": "${run.trigger === "Schedule" ? "scheduled" : "alex@acme.com"}",\n  "trigger": "${run.trigger}"\n}`) : run.steps.map((s) => `[${s.status}] ${s.node}: ${s.detail}`).join("\n")}</pre>
                )}
                <p className="wb-note">Sensitive fields are masked. Unmasking requires the Admin role.</p>
                <div className="wb-set-row">
                  <div><b>Pin as Test Data</b><span>Use this output as sample input for tests.</span></div>
                  <button role="switch" aria-checked={!!pinned[run.id]} aria-label="Pin as Test Data" className={`wb-toggle${pinned[run.id] ? " is-on" : ""}`} onClick={() => setPinned((p) => ({ ...p, [run.id]: !p[run.id] }))}><span /></button>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function parseLoose(text: string): Record<string, string> {
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  } catch { return { output: text }; }
}

function StepRow({ step, active }: { step: Step; active: boolean }) {
  const cls = step.status === "Success" ? "is-ok" : step.status === "Failed" ? "is-err" : step.status === "Running" || step.status === "Waiting" ? "is-run" : "is-skip";
  return (
    <li className={`wb-step ${cls}${active ? " is-on" : ""}`}>
      <span className="wb-step-mark"><Icon name={step.status === "Success" ? "check" : step.status === "Failed" ? "x" : step.status === "Running" || step.status === "Waiting" ? "clock" : "minus"} size={12} /></span>
      <div><b>{step.node}</b><span>{step.status} · {step.dur}</span><small>{step.detail}</small>
        {step.trace && <ol className="wb-trace wb-trace-sm">{step.trace.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      </div>
    </li>
  );
}

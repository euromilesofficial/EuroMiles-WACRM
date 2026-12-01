import { useMemo } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { NODE_LABEL, fmtNum } from "../model";
import { href } from "../routes";

const TABS = ["Overview", "Node Funnel", "Drop-off", "Performance", "Trends", "Portfolio Health"] as const;

/* Tab and workflow live in the URL (?tab=, ?wf=), so every analytics view has a link. */
export function Analytics({ tab, wfId }: { tab: string; wfId: string | null }) {
  const { state, go } = useApp();
  const wf = state.workflows.find((w) => w.id === wfId) ?? state.workflows[0];
  const activeTab = (TABS as readonly string[]).includes(tab) ? tab : "Node Funnel";
  const setTab = (t: string) => go(href.analytics({ tab: t, wf: wf?.id }));

  const funnel = useMemo(() => {
    if (!wf) return [];
    const total = wf.runs30;
    const rate = (wf.success ?? 100) / 100;
    return wf.graph.nodes.map((n, i) => {
      const entries = i === 0 ? total : Math.round(total * Math.pow(0.99, i));
      const success = i === 0 ? entries : Math.round(entries * (rate + (1 - rate) * 0.4));
      return { node: n, entries, success, drop: entries ? 1 - success / entries : 0 };
    });
  }, [wf]);

  const totalRuns = wf?.runs30 ?? 0;
  const completed = funnel.length ? funnel[funnel.length - 1].success : 0;
  const failures = Math.max(0, totalRuns - completed);
  const successPct = totalRuns ? (completed / totalRuns) * 100 : null;

  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div><h1>Analytics</h1><p className="wb-sub">Performance across workflows and steps.</p></div>
        <div className="wb-row-gap">
          <label className="wb-select-wrap"><span className="wb-sr">Workflow</span>
            <select className="wb-select" value={wf?.id ?? ""} onChange={(e) => go(href.analytics({ tab: activeTab, wf: e.target.value }))}>
              {state.workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <span className="wb-select static">Last 30 Days</span>
        </div>
      </div>

      {!wf ? (
        <div className="wb-card wb-empty"><Icon name="chart" size={28} /><b>No workflows yet</b><span>Create a workflow to see analytics.</span><a className="wb-btn is-primary" href={href.workflows()}>Go to workflows</a></div>
      ) : (
        <section className="wb-card">
          <div className="wb-tabs" role="tablist" aria-label="Analytics views">
            {TABS.map((t) => <button key={t} role="tab" aria-selected={activeTab === t} className={activeTab === t ? "is-on" : ""} onClick={() => setTab(t)}>{t}</button>)}
          </div>

          {activeTab !== "Portfolio Health" && (
            <div className="wb-kpis wb-kpis-4">
              <Stat label="Total Runs" value={fmtNum(totalRuns)} icon="play" />
              <Stat label="Success Rate" value={successPct === null ? "—" : `${successPct.toFixed(1)}%`} icon="check" tone="ok" />
              <Stat label="Avg Duration" value={totalRuns ? "12.4s" : "—"} icon="clock" />
              <Stat label="Failures" value={fmtNum(failures)} icon="alert" tone="warn" />
            </div>
          )}

          {activeTab === "Overview" && (
            <>
              <p className="wb-note">Overview combines the KPIs with the execution trend. Open Node Funnel for step-level detail.</p>
              <Trend total={totalRuns} />
            </>
          )}

          {activeTab === "Node Funnel" && (
            <>
              <h3 className="wb-small-h">Workflow Funnel (by node)</h3>
              {funnel.length === 0 ? <p className="wb-muted-s">This workflow has no steps yet. <a href={href.canvas(wf.id)}>Open the editor</a>.</p> : (
                <div className="wb-funnel" role="list">
                  {funnel.map((f, i) => (
                    <div key={f.node.id} role="listitem" className="wb-funnel-col">
                      <div className="wb-funnel-bar" style={{ height: `${Math.max(14, (f.entries / Math.max(1, totalRuns)) * 150)}px` }} aria-label={`${f.node.title}: ${f.entries} entries`} />
                      <b>{f.node.title}</b>
                      <span>{NODE_LABEL[f.node.kind]}</span>
                      <span className="wb-muted-s">{fmtNum(f.entries)}</span>
                      {i > 0 && f.drop > 0 && <span className="wb-drop">Drop-off {(f.drop * 100).toFixed(1)}%</span>}
                    </div>
                  ))}
                </div>
              )}
              <table className="wb-table"><thead><tr><th scope="col">Node</th><th scope="col" className="num">Entries</th><th scope="col" className="num">Success</th><th scope="col" className="num">Drop-off</th></tr></thead>
                <tbody>{funnel.map((f) => <tr key={f.node.id}><td>{f.node.title}</td><td className="num">{fmtNum(f.entries)}</td><td className="num">{f.entries ? `${((f.success / f.entries) * 100).toFixed(1)}%` : "—"}</td><td className="num">{(f.drop * 100).toFixed(1)}%</td></tr>)}</tbody>
              </table>
            </>
          )}

          {activeTab === "Drop-off" && (
            <table className="wb-table"><thead><tr><th scope="col">Node</th><th scope="col" className="num">Dropped</th><th scope="col" className="num">Drop-off rate</th></tr></thead>
              <tbody>{funnel.slice(1).map((f) => <tr key={f.node.id}><td>{f.node.title}</td><td className="num">{fmtNum(f.entries - f.success)}</td><td className="num">{(f.drop * 100).toFixed(1)}%</td></tr>)}</tbody></table>
          )}

          {activeTab === "Performance" && (
            <p className="wb-note">Average duration {totalRuns ? "12.4s" : "—"}. Step durations are simulated in this build. <a href={href.executions()}>See executions</a> for per-step timings.</p>
          )}
          {activeTab === "Trends" && <Trend total={totalRuns} wide />}
          {activeTab === "Portfolio Health" && <PortfolioHealth />}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon: string; tone?: "ok" | "warn" }) {
  return (
    <div className="wb-kpi static"><span className={`wb-kpi-ico${tone ? ` is-${tone}` : ""}`}><Icon name={icon} size={16} /></span><div><span>{label}</span><b>{value}</b></div></div>
  );
}

/* Daily distribution over 14 days. The shape is a fixed profile scaled to the workflow's real total. */
function Trend({ total, wide }: { total: number; wide?: boolean }) {
  const profile = [0.6, 0.7, 0.65, 0.8, 0.9, 0.85, 1.0, 0.95, 1.1, 1.05, 1.2, 1.15, 1.3, 1.25];
  const sum = profile.reduce((a, b) => a + b, 0);
  const days = profile.map((p, i) => ({ d: `Day ${i + 1}`, v: Math.round((p / sum) * total) }));
  const max = Math.max(1, ...days.map((x) => x.v));
  const W = 640, H = 180;
  const pts = days.map((x, i) => `${(i / (days.length - 1)) * W},${H - (x.v / max) * (H - 20)}`).join(" ");
  return (
    <div className={`wb-trend${wide ? " is-wide" : ""}`}>
      <h3 className="wb-small-h">Executions per day (14 days)</h3>
      <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={`Executions per day, total ${total}`} className="wb-spark">
        <polyline points={pts} fill="none" stroke="#7C3AED" strokeWidth="2.5" strokeLinejoin="round" />
        {days.map((x, i) => <circle key={x.d} cx={(i / (days.length - 1)) * W} cy={H - (x.v / max) * (H - 20)} r="3" fill="#7C3AED"><title>{`${x.d}: ${x.v}`}</title></circle>)}
      </svg>
      <p className="wb-note">Daily split is estimated from the 30-day total. Exact daily counts need the live execution store.</p>
    </div>
  );
}

function PortfolioHealth() {
  const { state } = useApp();
  const healthy = state.workflows.filter((w) => w.status === "Active").length;
  const review = state.workflows.filter((w) => w.status === "Paused").length;
  const errors = state.runs.filter((r) => r.status === "Failed").length;
  const total = Math.max(1, state.workflows.length);
  const score = Math.round(((healthy + 0) / total) * 70 + 16 - errors * 2);
  const clamped = Math.max(0, Math.min(100, score));
  const r = 52, c = 2 * Math.PI * r, off = c * (1 - clamped / 100);
  const recs = [
    { t: `${review} workflow${review === 1 ? "" : "s"} need${review === 1 ? "s" : ""} your review`, s: "Paused workflows, check before resuming.", a: "Review", href: href.workflows({ status: "Paused" }) },
    { t: `${state.workflows.filter((w) => w.status === "Draft").length} drafts never published`, s: "Publish or archive drafts to keep the portfolio clean.", a: "View drafts", href: href.workflows({ status: "Draft" }) },
    { t: `${errors} failed run${errors === 1 ? "" : "s"} to investigate`, s: "Open executions to see the failing step and its output.", a: "Investigate", href: href.executions() },
    { t: "Check performance", s: "Compare step durations and drop-off.", a: "Optimize", href: href.analytics({ tab: "Performance" }) }
  ];
  return (
    <div className="wb-health">
      <div className="wb-health-gauge">
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`Health score ${clamped} out of 100`}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="#EEF0F5" strokeWidth="14" />
          <circle cx="70" cy="70" r={r} fill="none" stroke="#10B981" strokeWidth="14" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 70 70)" strokeLinecap="round" />
          <text x="70" y="78" textAnchor="middle" className="wb-donut-t" style={{ fontSize: 26 }}>{clamped}</text>
        </svg>
        <span className="wb-muted-s">Health Score</span>
        <ul className="wb-legend">
          <li><i style={{ background: "#10B981" }} />Active<b>{healthy}</b></li>
          <li><i style={{ background: "#F59E0B" }} />Needs review<b>{review}</b></li>
          <li><i style={{ background: "#EF4444" }} />Failed runs<b>{errors}</b></li>
        </ul>
      </div>
      <div>
        <h3 className="wb-small-h">Recommendations</h3>
        <ul className="wb-recs">
          {recs.map((x) => <li key={x.t}><Icon name="alert" size={14} /><div><b>{x.t}</b><span>{x.s}</span></div><a className="wb-link" href={x.href}>{x.a}</a></li>)}
        </ul>
      </div>
    </div>
  );
}

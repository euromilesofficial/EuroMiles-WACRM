import { useApp } from "../ctx";
import { Icon } from "../icons";
import { CreateMenu, WorkflowTable } from "../components/WorkflowTable";
import { fmtNum } from "../model";
import { href } from "../routes";

/* First-run welcome (mockup: "Welcome to Workflow Builder"). */
export function Welcome() {
  const { dispatch, go } = useApp();
  const steps: [string, string][] = [["Create your first workflow", href.canvas("new")], ["Connect your apps", href.connections()], ["Try an AI workflow", href.aiBuilder()], ["Explore templates", href.templates()]];
  const start = () => { dispatch({ type: "onboarded" }); go("#/"); };
  return (
    <section className="wb-welcome" aria-labelledby="welcome-h">
      <div className="wb-welcome-l">
        <h1 id="welcome-h">Welcome to Workflow Builder <span aria-hidden="true">👋</span></h1>
        <p className="wb-sub">Automate your business with visual workflows, AI agents, and 100+ app integrations.</p>
        <ol className="wb-steps">
          {steps.map((s, i) => (
            <li key={s[0]} className={i === 0 ? "is-on" : ""}><a href={s[1]} onClick={() => dispatch({ type: "onboarded" })}><span>{i + 1}</span>{s[0]}</a></li>
          ))}
        </ol>
      </div>
      <div className="wb-welcome-r">
        <div className="wb-hero-art" aria-hidden="true">
          <svg viewBox="0 0 120 120" width="120" height="120"><circle cx="60" cy="60" r="48" fill="#EDE9FE" /><circle cx="36" cy="40" r="8" fill="#7C3AED" /><circle cx="84" cy="40" r="8" fill="#7C3AED" /><circle cx="60" cy="82" r="8" fill="#7C3AED" /><path d="M36 40L60 82L84 40" stroke="#7C3AED" strokeWidth="3" fill="none" /></svg>
        </div>
        <b>Build, automate, and scale with AI</b>
        <button className="wb-btn is-primary" onClick={start}>Get Started</button>
        <button className="wb-link" onClick={() => { dispatch({ type: "onboarded" }); go("#/canvas/new"); }}>Skip and start a blank workflow</button>
        
      </div>
    </section>
  );
}

export function Hub() {
  const { state, go } = useApp();
  const wfs = state.workflows;
  const runCount = (st: string) => state.runs.filter((r) => r.status === st).length;
  const active = wfs.filter((w) => w.status === "Active").length;
  const drafts = wfs.filter((w) => w.status === "Draft").length;
  const paused = wfs.filter((w) => w.status === "Paused").length;
  const runs = wfs.reduce((n, w) => n + w.runs30, 0);
  const weighted = wfs.filter((w) => w.success !== null && w.runs30 > 0);
  const successRate = weighted.length
    ? weighted.reduce((n, w) => n + (w.success ?? 0) * w.runs30, 0) / weighted.reduce((n, w) => n + w.runs30, 0)
    : null;

  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div>
          <h1>Workflow Builder</h1>
          <p className="wb-sub">Create, run, and manage automations for your business.</p>
        </div>
        <CreateMenu />
      </div>

      <div className="wb-kpis">
        <Kpi label="Total Workflows" value={wfs.length} icon="flow" onClick={() => go(href.workflows())} />
        <Kpi label="Active" value={active} icon="play" tone="ok" onClick={() => go(href.workflows({ status: "Active" }))} />
        <Kpi label="Drafts" value={drafts} icon="template" tone="draft" onClick={() => go(href.workflows({ status: "Draft" }))} />
        <Kpi label="Needs Review" value={paused} icon="alert" tone="warn" onClick={() => go(href.workflows({ status: "Paused" }))} />
      </div>

      <div className="wb-grid-2">
        <section className="wb-card" aria-labelledby="exec-h">
          <div className="wb-card-h">
            <div><h2 id="exec-h">Executions</h2><span className="wb-muted-s">Last 30 days · {fmtNum(runs)} total runs</span></div>
            <a className="wb-select static" href={href.analytics({ tab: "Overview" })}>Last 30 days</a>
          </div>
          <div className="wb-kpi-inline">
            <div><span>Runs</span><b>{fmtNum(runs)}</b></div>
            <div><span>Success rate</span><b>{successRate === null ? "—" : `${successRate.toFixed(1)}%`}</b></div>
          </div>
          <Sparkline />
          <p className="wb-note">Trend shown is illustrative sample data. Totals above come from your workflows.</p>
        </section>
        <section className="wb-card" aria-labelledby="status-h">
          <div className="wb-card-h"><div><h2 id="status-h">Execution Status</h2><span className="wb-muted-s">Weighted by runs</span></div></div>
          <div className="wb-donut-row">
            <Donut value={successRate ?? 0} />
            <ul className="wb-legend">
              <li><i className="is-ok" />Success <b>{runCount("Completed")}</b></li>
              <li><i className="is-err" />Failed <b>{runCount("Failed")}</b></li>
              <li><i className="is-run" />Running <b>{runCount("Running")}</b></li>
              <li><i className="is-draft" />Queued <b>0</b></li>
            </ul>
          </div>
        </section>
      </div>

      <div className="wb-grid-main">
        <section className="wb-card" aria-labelledby="recent-h">
          <div className="wb-card-h">
            <h2 id="recent-h">Recent Workflows</h2>
            <a className="wb-link" href={href.workflows()}>View all</a>
          </div>
          <WorkflowTable rows={wfs.slice(0, 5)} compact />
        </section>
        <section className="wb-card" aria-labelledby="qa-h">
          <div className="wb-card-h"><h2 id="qa-h">Quick Actions</h2></div>
          <div className="wb-qa">
            <button onClick={() => go(href.aiBuilder())}><span className="wb-qa-ico is-ai"><Icon name="sparkles" size={15} /></span><div><b>Build with AI</b><span>Describe and generate a workflow</span></div></button>
            <button onClick={() => go(href.templates())}><span className="wb-qa-ico"><Icon name="template" size={15} /></span><div><b>Browse Templates</b><span>Start from proven automations</span></div></button>
            <button onClick={() => go(href.connections())}><span className="wb-qa-ico"><Icon name="link" size={15} /></span><div><b>Connect Apps</b><span>Google, Microsoft, Slack, Zoom and more</span></div></button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value, icon, tone, onClick }: { label: string; value: number; icon: string; tone?: "ok" | "warn" | "draft"; onClick: () => void }) {
  return (
    <button className="wb-kpi" onClick={onClick}>
      <span className={`wb-kpi-ico${tone ? ` is-${tone}` : ""}`}><Icon name={icon} size={16} /></span>
      <div><span>{label}</span><b>{fmtNum(value)}</b></div>
    </button>
  );
}

function Sparkline() {
  const pts = [22, 30, 26, 38, 34, 46, 42, 58, 52, 66, 61, 74];
  const w = 520, h = 140, max = 80;
  const xy = pts.map((v, i) => `${(i / (pts.length - 1)) * w},${h - (v / max) * h}`).join(" ");
  return (
    <svg className="wb-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Executions over the last 30 days, illustrative trend">
      <defs><linearGradient id="spk" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7C3AED" stopOpacity=".22" /><stop offset="1" stopColor="#7C3AED" stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,${h} ${xy} ${w},${h}`} fill="url(#spk)" />
      <polyline points={xy} fill="none" stroke="#7C3AED" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

function Donut({ value }: { value: number }) {
  const r = 46, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, Math.max(0, value)) / 100);
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`Success rate ${value.toFixed(1)} percent`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#EEF0F5" strokeWidth="12" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="#10B981" strokeWidth="12" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 60 60)" strokeLinecap="round" />
      <text x="60" y="66" textAnchor="middle" className="wb-donut-t">{value ? `${value.toFixed(1)}%` : "—"}</text>
    </svg>
  );
}

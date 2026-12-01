import { useMemo, useState } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { CreateMenu, WorkflowTable, statusClass } from "../components/WorkflowTable";
import { href, type Scope } from "../routes";
import type { Workflow } from "../model";

const STATUSES = ["All Status", "Active", "Draft", "Paused"] as const;
const ME = "JD";

/* Filters live in the URL (status, scope, q), so a filtered view can be linked and shared. */
export function Workflows({ status, scope, q }: { status: string; scope: Scope; q: string }) {
  const { state, go } = useApp();
  const mine = state.workflows.filter((w) => w.owner === ME);
  const team = state.workflows.filter((w) => w.owner !== ME);
  const base = scope === "Team" ? team : mine;
  const rows = useMemo<Workflow[]>(() => base.filter((w) => (status === "All Status" || w.status === status) && (q.trim() === "" || (w.name + " " + w.desc).toLowerCase().includes(q.trim().toLowerCase()))), [base, status, q]);
  const set = (o: { status?: string; scope?: Scope; q?: string }) => go(href.workflows({ status, scope, q, ...o }));
  const [view, setViewState] = useState<"list" | "grid">(() => (typeof window !== "undefined" && window.localStorage.getItem("wb-view") === "grid" ? "grid" : "list"));
  const setView = (v: "list" | "grid") => { try { window.localStorage.setItem("wb-view", v); } catch { /* none */ } setViewState(v); };

  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div><h1>Workflow Builder</h1><p className="wb-sub">Build, automate, and orchestrate your business workflows with AI, apps, and CRM.</p></div>
        <CreateMenu />
      </div>
      <section className="wb-card" aria-label="Workflow list">
        <div className="wb-toolbar">
          <div className="wb-tabs wb-tabs-flat" role="tablist" aria-label="Workflow scope">
            <button role="tab" aria-selected={scope === "My"} className={scope === "My" ? "is-on" : ""} onClick={() => set({ scope: "My" })}>My Workflows<span>{mine.length}</span></button>
            <button role="tab" aria-selected={scope === "Team"} className={scope === "Team" ? "is-on" : ""} onClick={() => set({ scope: "Team" })}>Team Workflows<span>{team.length}</span></button>
            <a role="tab" aria-selected={false} className="wb-tab-link" href={href.templates()}>Templates</a>
          </div>
          <div className="wb-row-gap wb-wrap">
            <label className="wb-search-s"><Icon name="search" size={14} /><input aria-label="Search workflows" placeholder="Search workflows…" value={q} onChange={(e) => set({ q: e.target.value })} /></label>
            <select className="wb-select" aria-label="Filter by status" value={status} onChange={(e) => set({ status: e.target.value })}>
              {STATUSES.map((x) => <option key={x}>{x}</option>)}
            </select>
            <div className="wb-seg" role="group" aria-label="View">
              <button aria-pressed={view === "grid"} aria-label="Grid view" className={view === "grid" ? "is-on" : ""} onClick={() => setView("grid")}><Icon name="grid" size={14} /></button>
              <button aria-pressed={view === "list"} aria-label="List view" className={view === "list" ? "is-on" : ""} onClick={() => setView("list")}><Icon name="note" size={14} /></button>
            </div>
          </div>
        </div>
        {view === "list" ? <WorkflowTable rows={rows} /> : <WorkflowGrid rows={rows} />}
      </section>
    </div>
  );
}

function WorkflowGrid({ rows }: { rows: Workflow[] }) {
  if (rows.length === 0) return <div className="wb-empty"><Icon name="flow" size={28} /><b>No workflows match these filters</b><span>Clear the filters or create a new workflow.</span></div>;
  return (
    <div className="wb-wf-grid">
      {rows.map((w) => (
        <a key={w.id} className="wb-wf-card" href={href.canvas(w.id)}>
          <div className="wb-wf-card-h"><span className="wb-wf-ico"><Icon name="flow" size={15} /></span><span className={`wb-pill ${statusClass(w.status)}`}>{w.status}</span></div>
          <b>{w.name}</b><span>{w.desc}</span>
          <div className="wb-wf-card-f"><span>{w.runs30.toLocaleString("en-US")} runs (30d)</span><span className="wb-owner">{w.owner}</span></div>
        </a>
      ))}
    </div>
  );
}

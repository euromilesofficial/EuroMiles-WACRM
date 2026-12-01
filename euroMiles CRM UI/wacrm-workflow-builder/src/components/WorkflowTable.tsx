import { useApp } from "../ctx";
import { Icon } from "../icons";
import { builtGraph, defaultSettings, emptyGraph, meetingGraph, nowLabel, uid, type Workflow, type WfStatus } from "../model";
import { Dropdown, Caret } from "./Dropdown";

export function statusClass(s: WfStatus): string {
  return s === "Active" ? "is-ok" : s === "Draft" ? "is-draft" : "is-warn";
}

/* The one place that creates a workflow. Blank, AI and template all end on the canvas. */
export function useCreate() {
  const { dispatch, go, toast, state } = useApp();
  return {
    blank: () => {
      const id = uid("wf");
      dispatch({ type: "add", wf: { id, name: "Untitled Workflow", desc: "", status: "Draft", lastRun: "—", runs30: 0, success: null, owner: "JD", graph: emptyGraph(), versions: [], settings: { ...defaultSettings }, updated: 0 } });
      go(`#/canvas/${id}`);
    },
    fromTemplate: (name: string, graph: "built" | "meeting" | "empty") => {
      const id = uid("wf");
      const g = graph === "built" ? builtGraph() : graph === "meeting" ? meetingGraph() : emptyGraph();
      dispatch({ type: "add", wf: { id, name: `${name} (copy)`, desc: "Created from a template", status: "Draft", lastRun: "—", runs30: 0, success: null, owner: "JD", graph: g, versions: [], settings: { ...defaultSettings }, updated: 0 } });
      toast("Template copied as a new draft. Nothing is live yet.");
      go(`#/canvas/${id}`);
    },
    ai: () => go("#/ai"),
    count: state.workflows.length,
  };
}

export function CreateMenu({ label = "Create Workflow" }: { label?: string }) {
  const c = useCreate();
  return (
    <Dropdown label="Create workflow options" align="right"
      trigger={(open, toggle) => (
        <button className="wb-btn is-primary" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
          <Icon name="plus" size={15} />{label}<Caret />
        </button>
      )}
      items={[
        { label: "Start from scratch", icon: "flow", onSelect: c.blank },
        { label: "Generate with AI", icon: "sparkles", onSelect: c.ai },
        { label: "Use a template", icon: "template", onSelect: () => (window.location.hash = "#/templates") }
      ]} />
  );
}

export function WorkflowTable({ rows, compact = false }: { rows: Workflow[]; compact?: boolean }) {
  const { dispatch, go, toast } = useApp();
  if (rows.length === 0) {
    return <div className="wb-empty"><Icon name="flow" size={28} /><b>No workflows match these filters</b><span>Clear the filters or create a new workflow.</span></div>;
  }
  return (
    <div className="wb-table-wrap">
      <table className="wb-table">
        <thead>
          <tr>
            <th scope="col">Workflow</th>
            <th scope="col">Status</th>
            <th scope="col">Last run</th>
            {!compact && <th scope="col" className="num">Runs (30d)</th>}
            <th scope="col" className="num">Success</th>
            <th scope="col">Owner</th>
            <th scope="col"><span className="wb-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.id} className="wb-row" onClick={() => go(`#/canvas/${w.id}`)}>
              <td>
                <div className="wb-wf-name">
                  <span className="wb-wf-ico"><Icon name={w.status === "Draft" ? "template" : "flow"} size={15} /></span>
                  <div><b>{w.name}</b><span>{w.desc}</span></div>
                </div>
              </td>
              <td><span className={`wb-pill ${statusClass(w.status)}`}>{w.status}</span></td>
              <td className="muted">{w.lastRun}</td>
              {!compact && <td className="num">{w.runs30 ? w.runs30.toLocaleString("en-US") : "—"}</td>}
              <td className="num">{w.success === null ? "—" : `${w.success}%`}</td>
              <td><span className="wb-owner">{w.owner}</span></td>
              <td onClick={(e) => e.stopPropagation()}>
                <Dropdown label={`Actions for ${w.name}`} align="right"
                  trigger={(open, toggle) => (
                    <button className="wb-icon-btn" aria-label={`Actions for ${w.name}`} aria-expanded={open} onClick={toggle}><Icon name="more" size={16} /></button>
                  )}
                  items={[
                    { label: "Open editor", icon: "flow", onSelect: () => go(`#/canvas/${w.id}`) },
                    { label: "View executions", icon: "play", onSelect: () => go("#/executions") },
                    { label: w.status === "Active" ? "Pause" : "Resume", icon: w.status === "Active" ? "pause" : "play", onSelect: () => {
                      dispatch({ type: "update", id: w.id, fn: (x) => ({ ...x, status: x.status === "Active" ? "Paused" : "Active", updated: 0 }) });
                      toast(w.status === "Active" ? `${w.name} paused. New triggers will not start runs.` : `${w.name} resumed.`, w.status === "Active" ? "warn" : "ok");
                    } },
                    { label: "Duplicate", icon: "copy", onSelect: () => {
                      const id = uid("wf");
                      dispatch({ type: "add", wf: { ...w, id, name: `${w.name} (copy)`, status: "Draft", lastRun: "—", runs30: 0, success: null, versions: [] } });
                      toast("Duplicated as a draft.");
                    } },
                    { label: "Delete", icon: "trash", danger: true, sep: true, onSelect: () => {
                      if (w.status === "Active") { toast("Pause the workflow before deleting it.", "warn"); return; }
                      dispatch({ type: "remove", id: w.id });
                      toast(`${w.name} deleted.`);
                    } }
                  ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="wb-table-foot"><span>Updated {nowLabel()}</span></div>
    </div>
  );
}

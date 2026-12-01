import { useState } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { Toggle } from "./Canvas";
import { defaultSettings, type Settings } from "../model";

const SECTIONS = ["General", "Trigger Settings", "Re-entry & Frequency", "Goal & Exit", "A/B Testing", "Error Handling", "Permissions", "Notifications"] as const;
type Section = (typeof SECTIONS)[number];
const ICONS: Record<Section, string> = { General: "settings", "Trigger Settings": "zap", "Re-entry & Frequency": "refresh", "Goal & Exit": "target", "A/B Testing": "split", "Error Handling": "alert", Permissions: "lock", Notifications: "bell" };
const ROLES = [["Owner", "Full control, including delete and billing"], ["Editor", "Edit, save drafts and publish"], ["Viewer", "Read-only. Cannot edit, publish or test live"]] as const;

/* Per-workflow settings. Used under the editor's Settings tab and as the standalone #/settings screen. */
export function WorkflowSettings({ id }: { id: string | null }) {
  const { state, dispatch, go, toast } = useApp();
  const wf = state.workflows.find((w) => w.id === id) ?? null;
  const [sec, setSec] = useState<Section>("Re-entry & Frequency");
  const [conds, setConds] = useState<string[]>([]);
  const [s, setS] = useState<Settings>(() => wf?.settings ?? { ...defaultSettings });

  if (!wf) {
    return (
      <div className="wb-page">
        <div className="wb-page-h"><div><h1>Workflow Settings</h1><p className="wb-sub">Choose a workflow to configure re-entry, goals, error handling and notifications.</p></div></div>
        <section className="wb-card">
          <ul className="wb-pick-list">
            {state.workflows.map((w) => <li key={w.id}><button onClick={() => go(`#/settings/${w.id}`)}><Icon name="flow" size={14} /><b>{w.name}</b><span>{w.status}</span></button></li>)}
          </ul>
        </section>
      </div>
    );
  }

  const save = () => { dispatch({ type: "update", id: wf.id, fn: (w) => ({ ...w, settings: s }) }); toast("Settings saved. Applies to new runs."); };
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));

  return (
    <div className="wb-page wb-settings">
      <div className="wb-page-h">
        <div><h1>Workflow Settings</h1><p className="wb-sub">{wf.name}</p></div>
      </div>
      <div className="wb-set-layout">
        <nav className="wb-set-nav" aria-label="Settings sections">
          {SECTIONS.map((x) => (
            <button key={x} aria-current={sec === x ? "true" : undefined} className={sec === x ? "is-on" : ""} onClick={() => setSec(x)}>
              <Icon name={ICONS[x]} size={15} />{x}
            </button>
          ))}
        </nav>
        <section className="wb-card wb-set-pane" aria-label={sec}>
          {sec === "Re-entry & Frequency" && (
            <>
              <h2>Re-entry &amp; Frequency</h2>
              <p className="wb-sub">Control if and how records can enter this workflow again.</p>
              <div className="wb-set-row"><div><b>Allow re-entry</b><span>Let the same contact enter this workflow multiple times.</span></div><Toggle on={s.allowReentry} onChange={(v) => set("allowReentry", v)} label="Allow re-entry" /></div>
              <div className="wb-set-row"><div><b>Frequency cap</b><span>Limit how often the same contact can re-enter.</span></div><Toggle on={s.freqCapOn} onChange={(v) => set("freqCapOn", v)} label="Frequency cap" /></div>
              <div className="wb-set-row"><div><b>Re-entry conditions</b><span>Optional rules to control when re-entry is allowed.</span></div></div>
              {conds.map((c, i) => <div key={i} className="wb-set-inline"><span>{c}</span><button className="wb-link is-danger" onClick={() => setConds((x) => x.filter((_, j) => j !== i))}>Remove</button></div>)}
              <button className="wb-btn is-tint" style={{ alignSelf: "flex-start" }} onClick={() => setConds((x) => [...x, `Contact is not in "${x.length ? "Churned" : "Customer"}" stage`])}><Icon name="plus" size={13} />Add Condition</button>
              {s.freqCapOn && (
                <div className="wb-set-inline">
                  <span>At most once every</span>
                  <input type="number" min={1} aria-label="Frequency cap amount" value={s.freqCap} onChange={(e) => set("freqCap", Math.max(1, Number(e.target.value)))} />
                  <select aria-label="Frequency unit" value={s.freqUnit} onChange={(e) => set("freqUnit", e.target.value as Settings["freqUnit"])}><option>Hours</option><option>Days</option></select>
                </div>
              )}
            </>
          )}
          {sec === "Goal & Exit" && (
            <>
              <h2>Goal / Exit Condition</h2>
              <p className="wb-sub">Remove a contact from the workflow when this condition becomes true.</p>
              <div className="wb-set-row"><div><b>Exit when goal is met</b></div><Toggle on={s.goalOn} onChange={(v) => set("goalOn", v)} label="Exit when goal is met" /></div>
              {s.goalOn && (
                <div className="wb-set-inline">
                  <select aria-label="Goal field" value={s.goalField} onChange={(e) => set("goalField", e.target.value)}><option>Lifecycle Stage</option><option>Deal Stage</option></select>
                  <select aria-label="Goal operator" value={s.goalOp} onChange={(e) => set("goalOp", e.target.value)}><option>equals</option><option>contains</option></select>
                  <input aria-label="Goal value" value={s.goalValue} onChange={(e) => set("goalValue", e.target.value)} />
                </div>
              )}
            </>
          )}
          {sec === "Error Handling" && (
            <>
              <h2>Error Handling</h2>
              <p className="wb-sub">What happens when a step fails.</p>
              <div className="wb-form">
                <label><span>On step failure</span><select value={s.errorPolicy} onChange={(e) => set("errorPolicy", e.target.value)}><option>Stop workflow</option><option>Continue with fallback</option><option>Retry up to 3 times</option></select></label>
              </div>
            </>
          )}
          {sec === "A/B Testing" && (
            <>
              <h2>A/B Testing</h2>
              <p className="wb-sub">Split traffic between two branches and compare results in Analytics.</p>
              <div className="wb-set-inline"><span>Variant A share</span><input type="number" min={1} max={99} aria-label="Variant A share percent" defaultValue={50} /><span>%</span></div>
            </>
          )}
          {sec === "Permissions" && (
            <>
              <h2>Permissions</h2>
              <p className="wb-sub">Workspace roles control who can edit, publish and delete this workflow.</p>
              <ul className="wb-roles">{ROLES.map(([r, d]) => <li key={r}><b>{r}</b><span>{d}</span></li>)}</ul>
            </>
          )}
          {sec === "Notifications" && (
            <>
              <h2>Notifications</h2>
              <div className="wb-set-row"><div><b>Notify on failed runs</b><span>Send an in-app alert when a run fails.</span></div><Toggle on={s.notifyOnFail} onChange={(v) => set("notifyOnFail", v)} label="Notify on failed runs" /></div>
            </>
          )}
          {sec === "General" && <><h2>General</h2><p className="wb-sub">Name and description are edited in the editor header.</p></>}
          {sec === "Trigger Settings" && <><h2>Trigger Settings</h2><p className="wb-sub">Triggers are configured on the trigger node in the editor.</p></>}

          <div className="wb-set-foot"><button className="wb-btn is-primary" onClick={save}>Save Settings</button></div>
        </section>
      </div>
    </div>
  );
}

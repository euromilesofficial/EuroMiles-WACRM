import { useState } from "react";
import { useApp, type Role } from "../ctx";
import { Icon } from "../icons";
import { href, ACCOUNT_SECTIONS } from "../routes";

const LABEL: Record<(typeof ACCOUNT_SECTIONS)[number], string> = { profile: "Profile", workspace: "Workspace", billing: "Billing & Usage", team: "Team & Permissions", api: "API Keys", help: "Help & Support" };
const ICON: Record<(typeof ACCOUNT_SECTIONS)[number], string> = { profile: "user", workspace: "home", billing: "chart", team: "users", api: "key", help: "help" };

export function Account({ section }: { section: string }) {
  const sec = (ACCOUNT_SECTIONS as readonly string[]).includes(section) ? (section as (typeof ACCOUNT_SECTIONS)[number]) : "profile";
  return (
    <div className="wb-page">
      <div className="wb-page-h"><div><h1>Account</h1><p className="wb-sub">Your profile, workspace, billing, team and API access.</p></div></div>
      <div className="wb-set-layout">
        <nav className="wb-set-nav" aria-label="Account sections">
          {ACCOUNT_SECTIONS.map((s) => (
            <a key={s} href={href.account(s)} aria-current={sec === s ? "page" : undefined} className={sec === s ? "is-on" : ""}><Icon name={ICON[s]} size={15} />{LABEL[s]}</a>
          ))}
        </nav>
        <section className="wb-card wb-set-pane" aria-label={LABEL[sec]}>
          {sec === "profile" && <Profile />}
          {sec === "workspace" && <Workspace />}
          {sec === "billing" && <Billing />}
          {sec === "team" && <Team />}
          {sec === "api" && <ApiKeys />}
          {sec === "help" && <Help />}
        </section>
      </div>
    </div>
  );
}

function Profile() {
  const { toast } = useApp();
  const [name, setName] = useState("John Doe");
  const [email, setEmail] = useState("john@wacrm.com");
  return (
    <>
      <h2>Profile</h2>
      <form className="wb-form" onSubmit={(e) => { e.preventDefault(); toast("Profile saved in this browser."); }}>
        <label><span>Full name</span><input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <div className="wb-set-foot"><button className="wb-btn is-primary" type="submit">Save profile</button></div>
      </form>
    </>
  );
}

function Workspace() {
  const { toast } = useApp();
  const [ws, setWs] = useState("EuroMiles Inc.");
  return (
    <>
      <h2>Workspace</h2>
      <form className="wb-form" onSubmit={(e) => { e.preventDefault(); toast("Workspace name saved."); }}>
        <label><span>Workspace name</span><input value={ws} onChange={(e) => setWs(e.target.value)} required /></label>
        <div className="wb-set-foot"><button className="wb-btn is-primary" type="submit">Save workspace</button></div>
      </form>
    </>
  );
}

function Billing() {
  const used = 6756, limit = 20000;
  return (
    <>
      <h2>Billing &amp; Usage</h2>
      <p className="wb-sub">Pro Plan · Runs this month</p>
      <div className="wb-usage" role="img" aria-label={`${used} of ${limit} runs used`}><span style={{ width: `${(used / limit) * 100}%` }} /></div>
      <p className="wb-note">{used.toLocaleString("en-US")} of {limit.toLocaleString("en-US")} runs used. Usage is sample data in this build.</p>
      <a className="wb-btn" href={href.analytics()}>View analytics</a>
    </>
  );
}

const ROLE_RULES: { action: string; Admin: boolean; Editor: boolean; Viewer: boolean }[] = [
  { action: "View workflows and executions", Admin: true, Editor: true, Viewer: true },
  { action: "Edit and save drafts", Admin: true, Editor: true, Viewer: false },
  { action: "Publish and roll back", Admin: true, Editor: true, Viewer: false },
  { action: "Delete workflows", Admin: true, Editor: false, Viewer: false },
  { action: "Unmask sensitive data in executions", Admin: true, Editor: false, Viewer: false }
];

function Team() {
  const { role, setRole } = useApp();
  return (
    <>
      <h2>Team &amp; Permissions</h2>
      <p className="wb-sub">Your role in this browser. Roles control what you can do.</p>
      <div className="wb-form">
        <label><span>Your role (prototype)</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}><option>Admin</option><option>Editor</option><option>Viewer</option></select>
        </label>
      </div>
      <div className="wb-table-wrap">
        <table className="wb-table">
          <thead><tr><th scope="col">Action</th><th scope="col">Admin</th><th scope="col">Editor</th><th scope="col">Viewer</th></tr></thead>
          <tbody>{ROLE_RULES.map((r) => (
            <tr key={r.action}><td>{r.action}</td>{(["Admin", "Editor", "Viewer"] as Role[]).map((k) => <td key={k}>{r[k] ? <span className="wb-pill is-ok">Allowed</span> : <span className="wb-pill is-muted">No</span>}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function ApiKeys() {
  const { toast } = useApp();
  const [keys, setKeys] = useState([{ id: "k1", name: "Production", last: "2 hours ago" }]);
  return (
    <>
      <h2>API Keys</h2>
      <p className="wb-sub">Keys are shown once when created. This build does not issue real keys.</p>
      <ul className="wb-roles">
        {keys.map((k) => (
          <li key={k.id} className="wb-key-row"><div><b>{k.name}</b><span>Last used {k.last}</span></div>
            <button className="wb-btn is-danger-ghost" onClick={() => { setKeys((x) => x.filter((y) => y.id !== k.id)); toast("API key revoked.", "warn"); }}>Revoke</button></li>
        ))}
        {keys.length === 0 && <li className="wb-muted-s">No API keys.</li>}
      </ul>
      <div className="wb-set-foot"><button className="wb-btn is-tint" onClick={() => { setKeys((x) => [...x, { id: `k${x.length + 2}`, name: `Key ${x.length + 1}`, last: "never" }]); toast("Simulated key created. No real key was issued."); }}><Icon name="plus" size={13} />Create key</button></div>
    </>
  );
}

function Help() {
  return (
    <>
      <h2>Help &amp; Support</h2>
      <ul className="wb-help-list">
        <li><a href={href.welcome()}><Icon name="flow" size={14} />Getting started</a></li>
        <li><a href={href.states()}><Icon name="info" size={14} />Key UI states</a></li>
        <li><a href="mailto:support@wacrm.com"><Icon name="mail" size={14} />Email support</a></li>
      </ul>
      <p className="wb-note">Keyboard: arrow keys pan the canvas, + and − zoom, 0 fits, Delete removes a selected step.</p>
    </>
  );
}

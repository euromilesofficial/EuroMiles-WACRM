import { isDirty, setDirty } from "./dirty";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Ctx, useApp, type AppCtx, type Role, type Tone } from "./ctx";
import { Icon } from "./icons";
import { Modal } from "./components/Modal";
import { loadState, reduce, saveState, uid, type State } from "./model";
import { NAV, crumbsFor, href, parseRoute, type Route } from "./routes";
import { TEMPLATES } from "./model";
import { Welcome, Hub } from "./screens/Hub";
import { Workflows } from "./screens/Workflows";
import { Canvas } from "./screens/Canvas";
import { Executions } from "./screens/Executions";
import { Analytics } from "./screens/Analytics";
import { Templates } from "./screens/Templates";
import { Connections } from "./screens/Connections";
import { WorkflowSettings } from "./screens/Settings";
import { States } from "./screens/States";
import { Account } from "./screens/Account";

const ROLE_KEY = "wacrm-workflow-builder-role";
function loadRole(): Role {
  try { const r = localStorage.getItem(ROLE_KEY); if (r === "Admin" || r === "Editor" || r === "Viewer") return r; } catch { /* none */ }
  return "Admin";
}

export function App() {
  const [state, dispatch] = useReducer(reduce, undefined, loadState);
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  const [toasts, setToasts] = useState<{ id: string; msg: string; tone: Tone }[]>([]);
  const [role, setRoleState] = useState<Role>(loadRole);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pendingLeave, setPendingLeave] = useState<string | null>(null);
  const lastHash = useRef(window.location.hash || "#/");

  useEffect(() => {
    /* Unsaved-changes guard: if the editor has unsaved changes, keep the current page and ask first. */
    const f = () => {
      const next = window.location.hash || "#/";
      if (isDirty() && next !== lastHash.current) {
        setPendingLeave(next);
        window.location.hash = lastHash.current; // revert; the revert event matches lastHash and is accepted below
        return;
      }
      lastHash.current = next;
      setHash(next);
    };
    window.addEventListener("hashchange", f);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    const unload = (e: BeforeUnloadEvent) => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", unload);
    return () => { window.removeEventListener("hashchange", f); window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("beforeunload", unload); };
  }, []);
  useEffect(() => {
    try { saveState(state); } catch { /* storage full: handled by saveState */ }
  }, [state]);

  const toast = useCallback((msg: string, tone: Tone = "ok") => {
    const id = uid("t");
    setToasts((t) => [...t, { id, msg, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);
  const go = useCallback((p: string) => { window.location.hash = p; window.scrollTo?.(0, 0); }, []);
  const setRole = useCallback((r: Role) => { setRoleState(r); try { localStorage.setItem(ROLE_KEY, r); } catch { /* none */ } toast(`Role set to ${r} for this browser.`); }, [toast]);

  const ctx: AppCtx = useMemo(() => ({
    state, dispatch, go, toast, role, setRole,
    canEdit: role !== "Viewer",
    canPublish: role === "Admin" || role === "Editor",
    canUnmask: role === "Admin"
  }), [state, go, toast, role, setRole]);

  let route = parseRoute(hash);
  if (!state.onboarded && route.name === "hub") route = { name: "welcome" };
  const wfName = route.name === "canvas" ? state.workflows.find((w) => w.id === route.id)?.name : undefined;

  const leave = () => {
    const target = pendingLeave;
    setPendingLeave(null);
    if (!target) return;
    setDirty(false); // allow the navigation to pass the guard
    window.location.hash = target;
  };

  return (
    <Ctx.Provider value={ctx}>
      {pendingLeave && (
        <Modal title="Leave without saving?" icon="alert" onClose={() => setPendingLeave(null)} width={460}
          footer={<>
            <button className="wb-btn" onClick={() => setPendingLeave(null)} autoFocus>Stay on this page</button>
            <button className="wb-btn is-danger" onClick={leave}>Leave without saving</button>
          </>}>
          <p>This workflow has changes that are not saved. Save Draft keeps them. Leaving discards them. Nothing is published either way.</p>
        </Modal>
      )}
      <div className="wb-app">
        <Sidebar route={route} />
        <div className="wb-main">
          <TopBar />
          {!online && <div className="wb-offline" role="alert"><Icon name="globe" size={14} />You're offline. Changes are kept in this browser and nothing runs live.</div>}
          {route.name !== "canvas" && <nav className="wb-crumbs" aria-label="Breadcrumb">{crumbsFor(route, wfName).map((c, i, arr) => (
            <span key={i}>{c.href && i < arr.length - 1 ? <a href={c.href}>{c.label}</a> : <span aria-current={i === arr.length - 1 ? "page" : undefined}>{c.label}</span>}{i < arr.length - 1 && <Icon name="chevRight" size={11} />}</span>
          ))}</nav>}
          <div className="wb-content">
            <Page route={route} />
          </div>
        </div>
        <div className="wb-toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`wb-toast is-${t.tone}`}><Icon name={t.tone === "err" ? "alert" : t.tone === "warn" ? "info" : "check"} size={14} />{t.msg}</div>
          ))}
        </div>
      </div>
    </Ctx.Provider>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case "welcome": return <Welcome />;
    case "hub": return <Hub />;
    case "workflows": return <Workflows status={route.status} scope={route.scope} q={route.q} />;
    case "canvas": return <Canvas key={route.id + route.tab} id={route.id} tab={route.tab} openAi={route.ai} />;
    case "executions": return <Executions runId={route.runId} />;
    case "analytics": return <Analytics tab={route.tab} wfId={route.wf} />;
    case "templates": return <Templates />;
    case "connections": return <Connections />;
    case "settings": return <WorkflowSettings id={route.id} />;
    case "account": return <Account section={route.section} />;
    case "states": return <States />;
    case "notFound": return (
      <div className="wb-page"><div className="wb-card wb-empty"><Icon name="alert" size={28} /><b>Page not found</b><span>The link &ldquo;{route.path || "/"}&rdquo; does not match a page.</span><a className="wb-btn is-primary" href={href.hub()}>Go to Workflow Builder</a></div></div>
    );
  }
}

function Sidebar({ route }: { route: Route }) {
  return (
    <aside className="wb-side" aria-label="Main navigation">
      <div className="wb-brand"><span className="wb-logo">W</span><b>WACRM</b></div>
      <nav className="wb-nav">
        <div className="wb-nav-sec">Workspace</div>
        <div className="wb-nav-item is-disabled" aria-disabled="true" title="Available after the CRM module is integrated"><Icon name="home" size={16} />Home</div>
        <div className="wb-nav-item is-disabled" aria-disabled="true" title="Available after the CRM module is integrated"><Icon name="users" size={16} />CRM<Icon name="chevDown" size={12} className="wb-nav-chev" /></div>
        <div className="wb-nav-item is-disabled" aria-disabled="true" title="Available after the Marketing module is integrated"><Icon name="message" size={16} />Marketing<Icon name="chevDown" size={12} className="wb-nav-chev" /></div>
        <div className="wb-nav-item is-disabled" aria-disabled="true" title="Available after the CMS module is integrated"><Icon name="globe" size={16} />Website CMS<Icon name="chevDown" size={12} className="wb-nav-chev" /></div>
        <div className="wb-nav-sec">Automation</div>
        {NAV.map((n) => {
          const on = n.match(route);
          return (
            <a key={n.key} href={n.href} className={`wb-nav-item${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined}>
              <Icon name={n.icon} size={16} />{n.label}
            </a>
          );
        })}
        <a href={href.connections()} className={`wb-nav-item${route.name === "connections" ? " is-on" : ""}`}><Icon name="grid" size={16} />Apps &amp; Integrations</a>
      </nav>
      <a className="wb-side-foot" href={href.account()} aria-label="Open account">
        <span className="wb-avatar">EM</span>
        <div><b>EuroMiles Inc.</b><span>Pro Plan</span></div>
      </a>
    </aside>
  );
}

function TopBar() {
  const { go, state, role } = useApp();
  const [panel, setPanel] = useState<"none" | "bell" | "account" | "search">("none");
  const [q, setQ] = useState("");
  const [read, setRead] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (panel === "none") return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel("none"); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [panel]);
  const nav = (p: string) => { setPanel("none"); setQ(""); go(p); };
  const results = useMemo(() => searchResults(q, state), [q, state]);
  const unread = NOTIFS.filter((n) => !read[n.id]).length;

  return (
    <header className="wb-top">
      <div className="wb-search-wrap">
        <form className="wb-search" role="search" onSubmit={(e) => { e.preventDefault(); nav(results[0]?.href ?? href.workflows({ q })); }}>
          <Icon name="search" size={15} />
          <input aria-label="Search WACRM" placeholder="Search workflows, templates, pages…" value={q}
            onChange={(e) => { setQ(e.target.value); setPanel("search"); }} onFocus={() => setPanel("search")} />
        </form>
        {panel === "search" && q.trim() && (
          <ul className="wb-search-res" role="listbox" aria-label="Search results">
            {results.length === 0 && <li className="wb-muted-s">No matches. Press Enter to search workflows.</li>}
            {results.map((r) => <li key={r.href + r.label}><a href={r.href} onClick={() => { setPanel("none"); setQ(""); }}><Icon name={r.icon} size={13} /><span><b>{r.label}</b><small>{r.kind}</small></span></a></li>)}
          </ul>
        )}
      </div>
      <div className="wb-top-r" style={{ position: "relative" }}>
        <a className="wb-icon-btn" href={href.welcome()} aria-label="Help"><Icon name="help" size={16} /></a>
        <button className="wb-icon-btn wb-bell" aria-label="Notifications" aria-expanded={panel === "bell"} onClick={() => setPanel(panel === "bell" ? "none" : "bell")}><Icon name="bell" size={16} />{unread > 0 && <span className="wb-dot" />}</button>
        <button className="wb-avatar-btn" aria-label="Account menu" aria-expanded={panel === "account"} onClick={() => setPanel(panel === "account" ? "none" : "account")}><span className="wb-avatar wb-avatar-sm">JD</span><Icon name="chevDown" size={12} /></button>
        {panel === "bell" && (
          <div className="wb-pop wb-pop-notif" role="dialog" aria-label="Notifications">
            <div className="wb-pop-h"><b>Notifications</b><button className="wb-link" onClick={() => setRead(Object.fromEntries(NOTIFS.map((n) => [n.id, true])))}>Mark all as read</button></div>
            <ul>
              {NOTIFS.map((n) => (
                <li key={n.id} className={read[n.id] ? "is-read" : ""}>
                  <a href={n.href} onClick={() => { setRead((r) => ({ ...r, [n.id]: true })); setPanel("none"); }} className="wb-notif-link">
                    <span className={`wb-n-ico is-${n.tone}`}><Icon name={n.tone === "ok" ? "check" : n.tone === "err" ? "alert" : n.tone === "warn" ? "info" : "link"} size={13} /></span>
                    <div><b>{n.title}</b><span>{n.sub}</span></div><time>{n.time}</time>
                  </a>
                </li>
              ))}
            </ul>
            <a className="wb-pop-foot" href={href.executions()} onClick={() => setPanel("none")}>View all notifications</a>
          </div>
        )}
        {panel === "account" && (
          <div className="wb-pop wb-pop-acc" role="menu" aria-label="Account">
            <div className="wb-acc-h"><span className="wb-avatar">JD</span><div><b>John Doe</b><span>john@wacrm.com · {role}</span></div></div>
            {ACCOUNT_LINKS.map(([l, ic, sec]) => (
              <a key={sec} role="menuitem" className="wb-pop-item" href={href.account(sec)} onClick={() => setPanel("none")}><Icon name={ic} size={14} />{l}</a>
            ))}
            <div className="wb-dd-sep" />
            <a role="menuitem" className="wb-pop-item is-danger" href={href.account("help")} onClick={() => setPanel("none")}><Icon name="logout" size={14} />Sign out (prototype)</a>
          </div>
        )}
      </div>
    </header>
  );
}

const ACCOUNT_LINKS: [string, string, string][] = [
  ["Profile", "user", "profile"], ["Workspace", "home", "workspace"], ["Billing & Usage", "chart", "billing"],
  ["Team & Permissions", "users", "team"], ["API Keys", "key", "api"], ["Help & Support", "help", "help"]
];

const NOTIFS = [
  { id: "n1", tone: "ok", title: "Workflow execution successful", sub: "New Lead to CRM & Follow-up", time: "2m ago", href: href.executions() },
  { id: "n2", tone: "err", title: "Workflow failed", sub: "Invoice Automation · SMTP timeout", time: "18m ago", href: href.executions("#12844") },
  { id: "n3", tone: "info", title: "New integration connected", sub: "Zoom · Pro account", time: "1h ago", href: href.connections() },
  { id: "n4", tone: "warn", title: "Workflow needs review", sub: "Monthly Report · 2 steps flagged", time: "3h ago", href: href.workflows({ status: "Paused" }) }
] as const;

interface Result { label: string; href: string; icon: string; kind: string }
function searchResults(q: string, s: State): Result[] {
  const t = q.trim().toLowerCase();
  if (!t) return [];
  const out: Result[] = [];
  s.workflows.filter((w) => (w.name + " " + w.desc).toLowerCase().includes(t)).slice(0, 5).forEach((w) => out.push({ label: w.name, href: href.canvas(w.id), icon: "flow", kind: `Workflow · ${w.status}` }));
  TEMPLATES.filter((x) => (x.name + " " + x.desc).toLowerCase().includes(t)).slice(0, 3).forEach((x) => out.push({ label: x.name, href: href.templates(), icon: "template", kind: "Template" }));
  NAV.filter((n) => n.label.toLowerCase().includes(t)).forEach((n) => out.push({ label: n.label, href: n.href, icon: n.icon, kind: "Page" }));
  return out;
}

export type { State };

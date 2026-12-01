import { Icon } from "../icons";
import { useApp } from "../ctx";

/* Key UI states from the mockup board (empty, loading, success, error, no results, offline). */
export function States() {
  const { go } = useApp();
  const cards = [
    { t: "Empty State", body: <><Icon name="flow" size={30} /><b>No workflows yet</b><span>Create your first workflow to start automating.</span><button className="wb-btn is-primary" onClick={() => go("#/workflows")}>Create Workflow</button></> },
    { t: "Loading State", body: <><span className="wb-spin" /><b>Building your workflow…</b><span>This may take a few seconds.</span></> },
    { t: "Success State", body: <><span className="wb-n-ico is-ok"><Icon name="check" size={14} /></span><b>Workflow published!</b><span>Your workflow is now live and running.</span><button className="wb-btn" onClick={() => go("#/executions")}>View Executions</button></> },
    { t: "Error State", body: <><span className="wb-n-ico is-err"><Icon name="x" size={14} /></span><b>Something went wrong</b><span>We could not save your changes. Check your connection and try again.</span><button className="wb-btn is-primary" onClick={() => go("#/workflows")}>Retry</button></> },
    { t: "No Results", body: <><Icon name="search" size={30} /><b>No results found</b><span>Try a different keyword or filter.</span></> },
    { t: "Offline State", body: <><Icon name="globe" size={30} /><b>You're offline</b><span>Check your internet connection to continue.</span></> }
  ];
  return (
    <div className="wb-page">
      <div className="wb-page-h"><div><h1>Key UI States</h1><p className="wb-sub">Reference states used across the module.</p></div></div>
      <div className="wb-states">
        {cards.map((c) => (
          <section key={c.t} className="wb-card wb-state" aria-label={c.t}>
            <h2>{c.t}</h2>
            <div className="wb-state-body">{c.body}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

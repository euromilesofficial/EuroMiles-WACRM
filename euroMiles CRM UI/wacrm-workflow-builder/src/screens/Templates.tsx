import { useMemo, useState } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { TEMPLATES, defaultSettings, uid } from "../model";

const CATS = ["All", "Sales", "Marketing", "Support", "Operations", "AI", "Google", "Microsoft"] as const;
const CAT_OF: Record<string, string[]> = {
  t1: ["Sales", "AI"], t2: ["Operations", "Google"], t3: ["Operations", "Google"], t4: ["Marketing"], t5: ["Operations", "Google"], t6: ["Support"]
};

export function Templates() {
  const { dispatch, go, toast } = useApp();
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const [q, setQ] = useState("");
  const rows = useMemo(() => TEMPLATES.filter((t) => (cat === "All" || (CAT_OF[t.id] ?? []).includes(cat)) && (t.name + t.desc).toLowerCase().includes(q.trim().toLowerCase())), [cat, q]);

  const use = (t: (typeof TEMPLATES)[number]) => {
    const id = uid("wf");
    dispatch({ type: "add", wf: { id, name: `${t.name} (copy)`, desc: t.desc, status: "Draft", lastRun: "—", runs30: 0, success: null, owner: "JD", graph: t.graph, versions: [], settings: { ...defaultSettings }, updated: 0 } });
    toast("Template copied as a new draft. Nothing is live yet.");
    go(`#/canvas/${id}`);
  };

  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div><h1>Templates</h1><p className="wb-sub">Start from ready-made workflows. Each one is copied as a draft.</p></div>
      </div>
      <section className="wb-card">
        <div className="wb-toolbar">
          <div className="wb-chip-tabs" role="tablist" aria-label="Template categories">
            {CATS.map((c) => <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? "is-on" : ""} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <label className="wb-search-s"><Icon name="search" size={14} /><input aria-label="Search templates" placeholder="Search templates…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
        {rows.length === 0 ? <div className="wb-empty"><Icon name="search" size={28} /><b>No templates found</b><span>Try another category or search term.</span></div> : (
          <div className="wb-tpl-grid">
            {rows.map((t) => (
              <article key={t.id} className="wb-tpl">
                <div className="wb-tpl-art"><Icon name="template" size={22} /></div>
                <b>{t.name}</b>
                <p>{t.desc}</p>
                <div className="wb-tpl-apps">{t.apps.map((a) => <span key={a}>{a}</span>)}</div>
                <div className="wb-tpl-meta"><span>★ {(4.6 + (t.id.charCodeAt(1) % 4) / 10).toFixed(1)} · {t.uses}</span><span className={`wb-pill ${t.risk === "Low" ? "is-ok" : "is-warn"}`}>{t.risk} risk</span></div>
                <button className="wb-btn is-tint" onClick={() => use(t)}>Use Template</button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

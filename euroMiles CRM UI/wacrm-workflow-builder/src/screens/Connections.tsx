import { useState } from "react";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { CONNECTIONS, type Connection } from "../model";
import { AiModelsSection } from "./AiModels";

/* Connection state in this build is simulated. A tile shows "Connected" only as a label. It does not prove that any operation works. */
export function Connections() {
  const { toast } = useApp();
  const [items, setItems] = useState<Connection[]>(CONNECTIONS);
  const connected = items.filter((c) => c.status === "Connected");
  const available = items.filter((c) => c.status !== "Connected");
  const connect = (name: string) => {
    setItems((xs) => xs.map((c) => (c.name === name ? { ...c, status: "Connected", detail: "Simulated connection" } : c)));
    toast(`${name} connected in simulation. No real OAuth or sends happen in this build.`, "warn");
  };
  return (
    <div className="wb-page">
      <div className="wb-page-h">
        <div><h1>Integrations</h1><p className="wb-sub">Connect the apps your workflows use.</p></div>
      </div>
      <AiModelsSection />
      <div className="wb-grid-main wb-conn-grid">
        <section className="wb-card" aria-label="Connected apps">
          <div className="wb-card-h"><h2>Connected Apps ({connected.length})</h2></div>
          <ul className="wb-conn-list">
            {connected.map((c) => (
              <li key={c.name}>
                <span className="wb-app-ico" style={{ background: c.color }}>{c.letter}</span>
                <div><b>{c.name}</b><span>{c.detail}</span></div>
                <span className="wb-pill is-ok">Connected</span>
                <span className="wb-tag-sim">Simulated</span>
              </li>
            ))}
          </ul>
          <p className="wb-note">Connected means the account is linked. Each action is only verified when it has run successfully. No verified operations are recorded in this build.</p>
        </section>
        <section className="wb-card" aria-label="Add integrations">
          <div className="wb-card-h"><h2>Add more integrations</h2><button className="wb-btn is-tint">Browse Apps</button></div>
          <ul className="wb-cats" aria-label="App categories">
            {["All Apps (100+)", "Google", "Microsoft", "Communication", "CRM", "Storage", "Productivity"].map((c) => <li key={c}><button>{c}<Icon name="chevRight" size={13} /></button></li>)}
          </ul>
          <ul className="wb-conn-list">
            {available.map((c) => (
              <li key={c.name}>
                <span className="wb-app-ico" style={{ background: c.color }}>{c.letter}</span>
                <div><b>{c.name}</b><span>{c.detail}</span></div>
                <button className="wb-btn is-tint" onClick={() => connect(c.name)}>Connect</button>
              </li>
            ))}
            {available.length === 0 && <li className="wb-muted-s">All available apps are connected.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

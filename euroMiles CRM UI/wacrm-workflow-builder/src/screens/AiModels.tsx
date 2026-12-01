import { useState } from "react";
import { Modal } from "../components/Modal";
import { useApp } from "../ctx";
import { Icon } from "../icons";
import { CAP_LABEL, MODELS, PROVIDERS, PROVIDER_BY_ID, maskKey, type AiConnection, type ProviderId } from "../aiProviders";
import { nowLabel, uid } from "../model";

/* AI Model Connections (BYOAI). Simulated: no request is sent to any provider in this build.
   The full key is never stored. Only the last 4 characters are kept for display. */

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|0\.0\.0\.0)/i;

export function validateCustomUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return "Enter a full URL, for example https://gateway.example.com/v1"; }
  if (u.protocol !== "https:") return "Use https. Plain http is not allowed.";
  if (PRIVATE_HOST.test(u.hostname)) return "Local and private addresses are blocked. Use an approved gateway host.";
  return null;
}

export function AiModelsSection() {
  const { state, dispatch, toast } = useApp();
  const [editing, setEditing] = useState<AiConnection | "new" | null>(null);
  const conns = state.aiConnections;
  const disconnect = (c: AiConnection) => { dispatch({ type: "aiUpsert", conn: { ...c, status: "Not connected", lastTested: "Disconnected" } }); toast(`${c.name} disconnected. Workflows that use it are blocked until you reconnect.`, "warn"); };
  return (
    <section className="wb-card" aria-label="AI model connections">
      <div className="wb-card-h">
        <div><h2>AI Models</h2><span className="wb-muted-s">Use your own provider account. Agents and AI steps use these connections.</span></div>
        <button className="wb-btn is-primary" onClick={() => setEditing("new")}><Icon name="plus" size={13} />Connect provider</button>
      </div>
      {conns.length === 0 ? (
        <div className="wb-empty"><Icon name="bot" size={26} /><b>No AI model connected</b><span>AI Agent nodes cannot run until you connect a provider.</span></div>
      ) : (
        <ul className="wb-ai-list">
          {conns.map((c) => (
            <li key={c.id} className="wb-ai-row">
              <div className="wb-ai-main">
                <b>{c.name}</b>
                <span>{PROVIDER_BY_ID[c.provider].name} · {c.scope} · key ••••{c.keyLast4}</span>
                <span className="wb-muted-s">{c.models.length} model{c.models.length === 1 ? "" : "s"} · default {c.defaultModel || "none"}{c.fallbackModel ? ` · fallback ${c.fallbackModel}` : ""} · timeout {c.timeoutSec}s</span>
              </div>
              <span className={`wb-pill ${c.status === "Connected" ? "is-ok" : c.status === "Error" ? "is-err" : "is-muted"}`}>{c.status}</span>
              <span className="wb-tag-sim">Simulated</span>
              <div className="wb-row-gap">
                <button className="wb-btn" onClick={() => setEditing(c)}>Configure</button>
                {c.status === "Connected" && <button className="wb-btn" onClick={() => disconnect(c)}>Disconnect</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="wb-note">Provider billing is separate and applies to your own key. Subscription sign-in is not offered: it needs an OpenAI partner approval, and WACRM does not have one. Claude Max and Team plans include monthly API credits only in a linked Console organization.</p>
      {editing && <ConnectDrawer existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function ConnectDrawer({ existing, onClose }: { existing: AiConnection | null; onClose: () => void }) {
  const { dispatch, toast } = useApp();
  const [provider, setProvider] = useState<ProviderId>(existing?.provider ?? "openai");
  const [name, setName] = useState(existing?.name ?? "");
  const [scope, setScope] = useState<"Personal" | "Workspace">(existing?.scope ?? "Workspace");
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [models, setModels] = useState<string[]>(existing?.models ?? []);
  const [defaultModel, setDefaultModel] = useState(existing?.defaultModel ?? "");
  const [fallbackModel, setFallbackModel] = useState(existing?.fallbackModel ?? "");
  const [timeoutSec, setTimeoutSec] = useState(existing?.timeoutSec ?? 120);
  const [rotating, setRotating] = useState(false);
  const [tested, setTested] = useState<{ ok: boolean; at: string; note: string } | null>(existing?.status === "Connected" ? { ok: true, at: existing.lastTested, note: existing.lastTested } : null);
  const info = PROVIDER_BY_ID[provider];
  const available = MODELS.filter((m) => m.provider === provider);
  const isCustom = info.auth.includes("custom_endpoint") && !info.auth.includes("api_key");
  const keyNeeded = !existing || rotating;

  const keyError = keyNeeded && key.trim().length > 0 && key.trim().length < 8 ? "A key is at least 8 characters" : null;
  const urlError = isCustom && url ? validateCustomUrl(url) : null;
  const nameErr = name.trim() ? null : "Give the connection a name";
  const modelErr = models.length === 0 ? "Enable at least one model" : null;
  const defErr = models.length && !models.includes(defaultModel) ? "Choose a default from the enabled models" : null;
  const fbErr = fallbackModel && (!models.includes(fallbackModel) || fallbackModel === defaultModel) ? "Fallback must be a different enabled model" : null;
  const tOut = !(timeoutSec >= 5 && timeoutSec <= 900) ? "Timeout must be 5 to 900 seconds" : null;
  const credentialMissing = keyNeeded && (isCustom ? !url : !key.trim());
  const formError = nameErr || modelErr || defErr || fbErr || tOut || keyError || urlError || (credentialMissing ? (isCustom ? "Enter the endpoint URL" : "Paste the API key") : null);

  const toggleModel = (id: string) => setModels((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const test = () => {
    if (credentialMissing) { setTested({ ok: false, at: nowLabel(), note: "Enter the credential first" }); return; }
    const ok = isCustom ? !urlError : key.trim().length >= 8 || (!keyNeeded);
    setTested({ ok, at: nowLabel(), note: ok ? "Simulated test passed. No request was sent to the provider." : "Simulated test failed: the credential looks too short." });
  };

  const save = () => {
    if (formError || !tested?.ok) return;
    const keyLast4 = keyNeeded ? maskKey(isCustom ? url : key) : existing!.keyLast4;
    const conn: AiConnection = {
      id: existing?.id ?? uid("ai"), provider, name: name.trim(), scope, status: "Connected", keyLast4,
      models, defaultModel, fallbackModel, timeoutSec, lastTested: `Simulated test passed · ${tested.at}`, simulated: true
    };
    dispatch({ type: "aiUpsert", conn });
    toast(`${conn.name} saved. Simulated connection: no provider was called.`, "warn");
    onClose();
  };

  const rotate = () => { setRotating(true); setKey(""); setTested(null); };

  return (
    <Modal title={existing ? `Configure ${existing.name}` : "Connect AI provider"} icon="bot" onClose={onClose} width={620}
      footer={<>
        {existing && <button className="wb-btn is-danger-ghost" onClick={() => { dispatch({ type: "aiRemove", id: existing.id }); toast(`${existing.name} removed.`, "warn"); onClose(); }}>Remove</button>}
        <span className="wb-grow" />
        <button className="wb-btn" onClick={test} disabled={!!formError && formError !== "Paste the API key" && formError !== "Enter the endpoint URL"}>Test connection</button>
        <button className="wb-btn is-primary" onClick={save} disabled={!!formError || !tested?.ok}>Save connection</button>
      </>}>
      <div className="wb-form">
        <label><span>Provider</span>
          <select value={provider} disabled={!!existing} onChange={(e) => { setProvider(e.target.value as ProviderId); setModels([]); setDefaultModel(""); setFallbackModel(""); setTested(null); }}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="wb-muted-s">{info.blurb}</span>
        </label>
        {info.planNote && <p className="wb-note">{info.planNote}</p>}
        <div className="wb-row2">
          <label><span>Connection name *</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${info.name} · Sales`} /></label>
          <label><span>Who can use it</span>
            <select value={scope} onChange={(e) => setScope(e.target.value as "Personal" | "Workspace")}><option>Workspace</option><option>Personal</option></select></label>
        </div>

        {!existing || rotating ? (
          isCustom ? (
            <label><span>Endpoint URL * (https, approved hosts only)</span><input value={url} onChange={(e) => { setUrl(e.target.value); setTested(null); }} placeholder="https://gateway.example.com/v1" />
              {urlError && <span className="wb-err-text">{urlError}</span>}</label>
          ) : (
            <label><span>API key *</span><input type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setTested(null); }} placeholder="Paste the key. It is not stored in this browser." />
              {keyError && <span className="wb-err-text">{keyError}</span>}</label>
          )
        ) : (
          <div className="wb-row-gap"><span className="wb-muted-s">Key ••••{existing.keyLast4}</span><button className="wb-link" onClick={rotate}>Rotate key</button></div>
        )}

        <fieldset className="wb-fieldset">
          <legend>Models enabled for workflows</legend>
          {available.map((m) => (
            <label key={m.id} className="wb-check">
              <input type="checkbox" checked={models.includes(m.id)} onChange={() => { toggleModel(m.id); setTested(null); }} />
              <span>{m.label}</span>
              <span className="wb-caps-inline">{m.caps.map((c) => <span key={c} className="wb-tag-cap">{CAP_LABEL[c]}</span>)}</span>
            </label>
          ))}
          {modelErr && <span className="wb-muted-s">{modelErr}</span>}
        </fieldset>

        <div className="wb-row3">
          <label><span>Default model</span>
            <select value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)}><option value="">Choose</option>{models.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
          <label><span>Fallback model</span>
            <select value={fallbackModel} onChange={(e) => setFallbackModel(e.target.value)}><option value="">None</option>{models.filter((id) => id !== defaultModel).map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
          <label><span>Timeout (seconds)</span><input type="number" min={5} max={900} value={timeoutSec} onChange={(e) => setTimeoutSec(Number(e.target.value))} />
            {tOut && <span className="wb-err-text">{tOut}</span>}</label>
        </div>
        {defErr && <span className="wb-err-text">{defErr}</span>}
        {fbErr && <span className="wb-err-text">{fbErr}</span>}
        <p className="wb-note">The fallback is used once, only after a rate limit or timeout, and only if it supports what the agent needs. It never repeats a completed action.</p>

        {tested && <p className={tested.ok ? "wb-note" : "wb-err-text"} role="status">{tested.note}</p>}
        {formError && <p className="wb-muted-s">{formError}</p>}
        <p className="wb-note">Keys are sent to the server vault in production and never stored in this browser. This build keeps only the last 4 characters for display. Provider and token costs are estimates and are billed by the provider.</p>
      </div>
    </Modal>
  );
}

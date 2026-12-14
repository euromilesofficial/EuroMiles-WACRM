/* INT-001 (A01) and INT-002 (A05): legacy migration is fail-closed.
   Run: npm run test:unit  (bundles with esbuild, runs in Node with a localStorage stub). */
import { loadState, migrateAgent } from "../../src/model";
import { validateAgent, defaultAgent, enabledTools, type AgentConfig } from "../../src/agent";
import { SEED_AI_CONNECTIONS } from "../../src/aiProviders";

const results: { id: string; ok: boolean; note: string }[] = [];
function check(id: string, ok: boolean, note: string) { results.push({ id, ok, note }); }

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
};

// Legacy agent: saved before connectionId existed, with a Write tool that has no risk field.
const legacy = JSON.parse(JSON.stringify(defaultAgent())) as any;
delete legacy.connectionId;
legacy.tools = [
  { id: "crm", name: "CRM lookup", description: "", enabled: true, approval: false, risk: "Read", sensitive: false },
  { id: "old", name: "Old write tool", description: "", enabled: true, approval: false, sensitive: true },        // no risk field
  { id: "odd", name: "Odd tool", description: "", enabled: true, approval: false, risk: "Shout", sensitive: false }, // unknown risk
];
const wf = { id: "wfX", name: "Legacy", status: "Draft", graph: { nodes: [{ id: "n1", kind: "ai", agent: legacy }], edges: [] } };
store.set("wacrm-workflow-builder-v1", JSON.stringify({ workflows: [wf], runs: [], onboarded: true }));

const state = loadState();
const agent = (state.workflows[0].graph.nodes[0] as any).agent as AgentConfig;

// INT-001: no silent binding to ai1, and publish-level validation blocks.
check("INT-001a", agent.connectionId === "", `connectionId=${JSON.stringify(agent.connectionId)}`);
check("INT-001b", !agent.credential, `credential=${JSON.stringify(agent.credential)}`);
const issues = validateAgent(agent, SEED_AI_CONNECTIONS);
check("INT-001c", issues.some((i) => i.level === "block" && /connect an AI model provider/.test(i.text)), `blocks=${issues.filter((i) => i.level === "block").length}`);

// INT-002: missing or unknown risk is non-read and forced to approval; declared Read is untouched.
const byId = Object.fromEntries(agent.tools.map((t) => [t.id, t]));
check("INT-002a", byId.old.risk === "Destructive" && byId.old.approval === true, `old=${byId.old.risk}/${byId.old.approval}`);
check("INT-002b", byId.odd.risk === "Destructive" && byId.odd.approval === true, `odd=${byId.odd.risk}/${byId.odd.approval}`);
check("INT-002c", byId.crm.risk === "Read" && byId.crm.approval === false, `crm=${byId.crm.risk}/${byId.crm.approval}`);
check("INT-002d", enabledTools(agent).every((t) => t.risk === "Read" || t.approval), "every non-read tool requires approval");

// Idempotent: migrating again changes nothing.
const again = migrateAgent(agent);
check("INT-001d", JSON.stringify(again) === JSON.stringify(agent), "migration is idempotent");

// A saved agent that already has a connection keeps it.
const bound = migrateAgent({ ...agent, connectionId: "ai1" });
check("INT-001e", bound.connectionId === "ai1", "explicit connection preserved");

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.id} ${r.note}`);
if (failed.length) { console.log(`FAILED ${failed.length}`); process.exit(1); }
console.log(`ALL ${results.length} PASS`);

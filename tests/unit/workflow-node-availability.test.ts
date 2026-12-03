import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NODE_REGISTRY, NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";
import {
  UNAVAILABLE_NODE_MESSAGE,
  availableNodes,
  isNodeImplemented,
  unavailableNodeTypes,
  unavailableNodes,
} from "@/lib/workflows/node-availability";
import { validateGraph } from "@/lib/workflows/validation";

/**
 * The palette is generated from `NODE_REGISTRY`, which is only half the story:
 * a node can be registered and still have no implementation in `executeNode`.
 * Eight were, and one of them ("Handoff to human") was actively suggested by the
 * quick-add picker, so a user could publish a graph that fails at run time.
 *
 * These tests make that drift impossible to reintroduce quietly.
 */
const UNIMPLEMENTED = [
  "action.call.initiate",
  // Triggers that cannot fire, hidden from the palette rather than offered and
  // left silent (docs/workflow-trigger-wiring-audit.md §C, §D, §E).
  "trigger.schedule.cron",
  "trigger.schedule.once",
  "trigger.schedule.delay",
  "trigger.webhook",
  "trigger.api",
  "trigger.call.completed",
  "trigger.campaign.completed",
  "trigger.manual",
  // Deliberately registered-but-unrunnable: the AI Agent node's design and
  // decision layer shipped (src/lib/workflows/ai-agent-plan.ts) but the provider
  // loop has not. It must stay out of the palette until a handler exists —
  // docs/ai-agent-node-design.md.
  "ai.agent",
].sort();

const repo = (rel: string) => readFileSync(path.resolve(rel), "utf8");

/**
 * Every node type the engine can execute.
 *
 * Two shapes exist in the code: `switch` labels (`case "x.y":`) and the AI
 * handler map, whose keys are quoted object properties (`"ai.summarize":`).
 */
function handledTypes(): Set<string> {
  const found = new Set<string>();
  for (const file of [
    "src/lib/workflows/engine.server.ts",
    "src/lib/workflows/marketing-actions.server.ts",
    "src/lib/livechat/automation-actions.server.ts",
  ]) {
    for (const m of repo(file).matchAll(/case "([a-z0-9_.]+)":/g)) found.add(m[1]);
  }
  for (const m of repo("src/lib/workflows/ai-eval.server.ts").matchAll(
    /^\s*"?(ai\.[a-z0-9_.]+)"?:/gm,
  )) {
    found.add(m[1]);
  }
  return found;
}

describe("triggers that cannot fire are not offered", () => {
  // Review item 15: a hidden node is annoying, a node that silently does nothing
  // is worse. These eight have no emit site (docs/workflow-trigger-wiring-audit.md
  // §C, §D, §E), so the palette must not show them and validateGraph must refuse to
  // publish a graph that starts with one.
  const UNFIREABLE = [
    "trigger.schedule.cron",
    "trigger.schedule.once",
    "trigger.schedule.delay",
    "trigger.webhook",
    "trigger.api",
    "trigger.call.completed",
    "trigger.campaign.completed",
    "trigger.manual",
  ];

  it.each(UNFIREABLE)("%s is registered but not offered", (type) => {
    expect(NODE_REGISTRY_BY_TYPE[type], `${type} still renders in saved graphs`).toBeTruthy();
    expect(availableNodes().map((d) => d.type)).not.toContain(type);
  });

  it("refuses to publish a graph whose trigger cannot fire", () => {
    const graph = {
      nodes: [
        { id: "t", type: "trigger.schedule.cron", position: { x: 0, y: 0 }, config: {} },
        { id: "a", type: "action.notify.internal", position: { x: 200, y: 0 }, config: {} },
      ],
      edges: [{ id: "e", source: "t", target: "a" }],
    } as unknown as Parameters<typeof validateGraph>[0];
    const errors = validateGraph(graph).filter((i) => i.level === "error");
    expect(errors.length).toBeGreaterThan(0);
    // The message names the node and says no engine implements it — the user
    // gets told why, not just that publishing failed.
    expect(errors.map((e) => e.message).join(" ")).toMatch(/no engine implemen/i);
  });
});

describe("node availability", () => {
  it("pins the exact set of registered-but-unimplemented nodes", () => {
    // Shrinking this list is the point of the next round; growing it is a
    // deliberate act that has to be written down here.
    expect(unavailableNodeTypes().sort()).toEqual(UNIMPLEMENTED);
  });

  it("splits the registry into usable and unusable without losing a node", () => {
    expect(availableNodes().length + unavailableNodes().length).toBe(NODE_REGISTRY.length);
    for (const def of availableNodes()) expect(isNodeImplemented(def)).toBe(true);
    for (const def of unavailableNodes()) expect(def.implemented).toBe(false);
  });

  it("gives every type claiming to be implemented a handler in the engine", () => {
    const handled = handledTypes();
    const missing = availableNodes()
      // Triggers are resolved by the engine's `startsWith("trigger.")` branch.
      .filter((d) => !d.type.startsWith("trigger."))
      .filter((d) => !handled.has(d.type))
      .map((d) => d.type);
    expect(missing).toEqual([]);
  });

  it("keeps every unimplemented type registered, so saved graphs still render", () => {
    for (const type of UNIMPLEMENTED) {
      expect(NODE_REGISTRY_BY_TYPE[type], `${type} must stay registered`).toBeTruthy();
    }
  });

  it("blocks publish on a graph containing an unimplemented node", () => {
    const graph = {
      nodes: [
        { id: "t", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
        { id: "h", type: "action.call.initiate", position: { x: 1, y: 0 }, config: {} },
      ],
      edges: [{ id: "e1", source: "t", target: "h" }],
    };
    const errors = validateGraph(graph).filter((i) => i.level === "error");
    // `action.call.initiate` is still unimplemented (no telephony provider in
    // the engine); `action.slack.notify`, which used to stand here, now runs
    // for real.
    expect(errors.map((i) => i.message)).toContain(`"Initiate call": ${UNAVAILABLE_NODE_MESSAGE}`);
  });

  it("does not complain about implemented nodes", () => {
    const graph = {
      nodes: [
        { id: "t", type: "trigger.contact.created", position: { x: 0, y: 0 }, config: {} },
        {
          id: "a",
          type: "action.whatsapp.send_message",
          position: { x: 1, y: 0 },
          config: { contact_id: "{{contact.id}}", body: "hi" },
        },
        {
          id: "s",
          type: "action.slack.notify",
          position: { x: 2, y: 0 },
          config: { webhook_url: "https://hooks.slack.com/services/x", text: "hi" },
        },
      ],
      edges: [
        { id: "e1", source: "t", target: "a" },
        { id: "e2", source: "a", target: "s" },
      ],
    };
    expect(validateGraph(graph).filter((i) => i.level === "error")).toEqual([]);
  });
});

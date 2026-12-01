/**
 * The canvas idiom, asserted as values.
 *
 * §15 of `docs/automation-canvas-gap-analysis-and-ai-agent-node.md` is a list of
 * exact numbers and colours copied from the n8n reference screenshots, and says so:
 * "build to these values, not to taste". There is no browser in this sandbox to
 * look at the result, so the only honest verification is that the values the code
 * *ships* are the values the spec *states* — which is what these tests do, one
 * `expect` per line of the spec.
 *
 * The tests that could be gamed by editing both sides (spec module and test) are
 * deliberately written with the spec's literal numbers spelled out, not read back
 * from `CANVAS`. Where a test does read `CANVAS`, it is checking a relationship
 * (radius shrinks on a short run) rather than a constant.
 */
import { describe, expect, it } from "vitest";
import {
  CANVAS,
  arrowHead,
  clusterPorts,
  edgeMidpoint,
  elbowPath,
  nodeSubtitle,
} from "@/components/app/automations/builder/canvas-idioms";

describe("§14/§15 values are the ones in the spec", () => {
  it("§15.1 trigger radius: 45px 10px 10px 45px", () => {
    expect(CANVAS.triggerRadius).toBe("45px 10px 10px 45px");
  });

  it("§15.2 cluster: 1.6px dashed drop of 26–30px, 36–40px sub-node", () => {
    expect(CANVAS.cluster.dash).toBe("1.6px dashed");
    expect(CANVAS.cluster.dropHeight).toBeGreaterThanOrEqual(26);
    expect(CANVAS.cluster.dropHeight).toBeLessThanOrEqual(30);
    expect(CANVAS.cluster.subNode).toBeGreaterThanOrEqual(36);
    expect(CANVAS.cluster.subNode).toBeLessThanOrEqual(40);
    expect(CANVAS.cluster.subNodeBorder).toBe(1.5);
  });

  it("§15.3 execution border and bottom-right badge offsets", () => {
    expect(CANVAS.execution.success).toBe("#16a34a");
    expect(CANVAS.execution.badge.right).toBe(-7);
    expect(CANVAS.execution.badge.bottom).toBe(-7);
  });

  it("§15.4 connector: 6px filled #9aa0ad dot, 6px #b9bcc5 arrowhead", () => {
    expect(CANVAS.connector.dotSize).toBe(6);
    expect(CANVAS.connector.dotColor).toBe("#9aa0ad");
    expect(CANVAS.connector.arrowSize).toBe(6);
    expect(CANVAS.connector.arrowColor).toBe("#b9bcc5");
    expect(CANVAS.edge.stroke).toBe("#b9bcc5");
  });

  it("§15.5 chip: #f1f2f5 on #596273 at ~9.5px", () => {
    expect(CANVAS.chip.background).toBe("#f1f2f5");
    expect(CANVAS.chip.color).toBe("#596273");
    expect(CANVAS.chip.fontSize).toBe(9.5);
  });

  it("§15.6 add tile: 20x20, 1.3px border, 5px radius", () => {
    expect(CANVAS.addTile.size).toBe(20);
    expect(CANVAS.addTile.borderWidth).toBe(1.3);
    expect(CANVAS.addTile.radius).toBe(5);
  });

  it("§14 card: white, 1.5px #dcdfe4 border, 10px radius, faint shadow", () => {
    expect(CANVAS.card.background).toBe("#fff");
    expect(CANVAS.card.border).toBe("1.5px solid #dcdfe4");
    expect(CANVAS.card.radius).toBe(10);
    expect(CANVAS.card.shadow).toBe("0 1px 2px rgba(20,20,30,0.04)");
  });
});

describe("§15.7 subtitle is `<verb>: <object>`, lowercase", () => {
  it("uses the configured operation, as the spec's own examples do", () => {
    // `append: nurture list` — verb from add_tag, object from the tag.
    expect(nodeSubtitle("action.contact.add_tag", { tag: "Nurture List" })).toBe("append: nurture list");
    // `create: event`
    expect(nodeSubtitle("action.task.create", { title: "Event" })).toBe("create: event");
    // `sendMessage: team`
    expect(nodeSubtitle("action.whatsapp.send_message", { to: "Team" })).toBe("sendMessage: team");
  });

  it("falls back to the entity when the object is not configured", () => {
    expect(nodeSubtitle("action.deal.update", {})).toBe("update: deal");
    expect(nodeSubtitle("action.deal.update", null)).toBe("update: deal");
  });

  it("never shows a raw id as the object", () => {
    expect(nodeSubtitle("action.deal.update", { deal_id: "3f2a1b4c-1111-4222-8333-444455556666" })).toBe(
      "update: deal",
    );
  });

  it("clips a long object instead of wrapping the node", () => {
    const long = "a".repeat(60);
    const out = nodeSubtitle("action.task.create", { title: long });
    expect(out.length).toBeLessThanOrEqual("create: ".length + 32);
    expect(out.endsWith("…")).toBe(true);
  });

  it("does not uppercase: n8n's subtitles are lowercase", () => {
    expect(nodeSubtitle("action.task.create", { title: "CALL BACK" })).toBe("create: call back");
  });
});

describe("§15.2 AI Agent cluster ports", () => {
  it("returns the four ports in spec order, with only Chat Model required", () => {
    const ports = clusterPorts("ai.agent", {});
    expect(ports.map((p) => p.id)).toEqual(["chat_model", "memory", "tool", "output_parser"]);
    expect(ports.map((p) => p.label)).toEqual(["Chat Model", "Memory", "Tool", "Output Parser"]);
    expect(ports.filter((p) => p.required).map((p) => p.id)).toEqual(["chat_model"]);
  });

  it("marks a port unfilled when nothing is configured", () => {
    const ports = clusterPorts("ai.agent", {});
    expect(ports.every((p) => !p.filled)).toBe(true);
    expect(ports.every((p) => p.entries.length === 0)).toBe(true);
  });

  it("fills the ports from config, and fans tools out one per entry", () => {
    const ports = clusterPorts("ai.agent", {
      model: "gpt-4o-mini",
      memory: "window",
      allowed_tools: "action.task.create, action.notify.internal",
      output_parser: "json",
    });
    const byId = Object.fromEntries(ports.map((p) => [p.id, p]));
    expect(byId.chat_model.filled).toBe(true);
    expect(byId.chat_model.entries).toEqual(["gpt-4o-mini"]);
    expect(byId.memory.filled).toBe(true);
    expect(byId.output_parser.filled).toBe(true);
    expect(byId.tool.entries).toEqual(["action.task.create", "action.notify.internal"]);
  });

  it("only applies to the AI Agent", () => {
    expect(clusterPorts("action.task.create", { allowed_tools: "x" })).toEqual([]);
  });
});

describe("§15.8 elbow routing is a real path with rounded corners", () => {
  const source = { x: 100, y: 50 };
  const target = { x: 400, y: 250 };

  it("emits a single SVG path: move, lines and quadratic corners", () => {
    const d = elbowPath(source, target);
    expect(d.startsWith("M 100,50")).toBe(true);
    // Two rounded corners, no cubic beziers, no straight diagonal to the target.
    expect(d.match(/Q/g)).toHaveLength(2);
    expect(d).not.toContain("C ");
    expect(d.endsWith("L 400,250")).toBe(true);
  });

  it("turns through a vertical run, not straight across", () => {
    const d = elbowPath(source, target);
    const ys = [...d.matchAll(/,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBe(50);
    expect(Math.max(...ys)).toBe(250);
  });

  it("degrades to a straight line when the two ports are level", () => {
    expect(elbowPath({ x: 0, y: 10 }, { x: 100, y: 10 })).toBe("M 0,10 L 100,10");
  });

  it("shrinks the corner radius rather than folding back on a very short run", () => {
    const d = elbowPath({ x: 0, y: 0 }, { x: 100, y: 6 });
    // r <= dy/2 = 3, so no corner reaches past the halfway point.
    const q = d.match(/Q (-?[\d.]+),(-?[\d.]+)/g) ?? [];
    expect(q.length).toBe(2);
    for (const part of q) {
      const [, , y] = part.match(/Q (-?[\d.]+),(-?[\d.]+)/)!;
      expect(Number(y)).toBeLessThanOrEqual(6);
    }
  });

  it("routes upward as well as downward", () => {
    const d = elbowPath({ x: 0, y: 100 }, { x: 200, y: 0 });
    expect(d).toContain("Q");
    expect(d.endsWith("L 200,0")).toBe(true);
  });

  it("draws a right-pointing arrowhead of the spec's size", () => {
    const d = arrowHead({ x: 100, y: 100 });
    // Tip first, then two base points 6px behind it.
    expect(d).toBe("M 100,100 L 94,97 L 94,103 Z");
  });

  it("puts the insert affordance on the vertical run", () => {
    expect(edgeMidpoint({ x: 0, y: 0 }, { x: 200, y: 100 })).toEqual({ x: 18, y: 50 });
  });
});

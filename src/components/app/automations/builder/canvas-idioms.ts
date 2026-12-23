/**
 * The canvas idiom, as numbers.
 *
 * §14 and §15 of `docs/automation-canvas-gap-analysis-and-ai-agent-node.md` are
 * copy-exact specifications taken from the n8n reference screenshots — "build to
 * these values, not to taste". So they live here as data, not as class strings
 * scattered through JSX: a test can then assert the value that ships is the value
 * the spec named, which is the only kind of visual verification available in a
 * sandbox with no browser.
 *
 * Nothing in this module touches React. The three things that are worth testing
 * without pixels — the palette, the `<verb>: <object>` subtitle, and the elbow
 * geometry — are plain functions.
 */

/** §14 + §15 values, verbatim. Changing one of these means editing the spec first. */
export const CANVAS = {
  /** §14: flat white card, neutral border, 10px radius, faint shadow. */
  card: {
    background: "#fff",
    border: "1.5px solid #dcdfe4",
    radius: 10,
    shadow: "0 1px 2px rgba(20,20,30,0.04)",
    width: 200,
    minHeight: 68,
    padding: "10px 12px",
  },
  /** §15.1: the trigger's fully rounded left edge. */
  triggerRadius: "45px 10px 10px 45px",
  /** §14/§15.4: flat grey edges, elbow-routed with small rounded corners. */
  edge: {
    stroke: "#b9bcc5",
    width: 1.5,
    /** Corner radius of the elbows. */
    radius: 12,
    /** How far the line leaves a node horizontally before turning. */
    stub: 18,
  },
  /** §15.4: filled circle at the start, triangle at the end. */
  connector: {
    dotSize: 6,
    dotColor: "#9aa0ad",
    arrowSize: 6,
    arrowColor: "#b9bcc5",
  },
  /** §15.5: literal true/false chips at the output edge. */
  chip: {
    background: "#f1f2f5",
    color: "#596273",
    fontSize: 9.5,
    radius: 4,
    padding: "1px 6px",
  },
  /** §15.3: execution state is the node's border plus a bottom-right badge. */
  execution: {
    success: "#16a34a",
    error: "#e8573f",
    badge: { size: 14, right: -7, bottom: -7 },
  },
  /** §15.6: trailing add-node tile at every open branch end. */
  addTile: {
    size: 20,
    borderWidth: 1.3,
    radius: 5,
    borderColor: "#c2c6cf",
    color: "#6c7482",
  },
  /** §15.2: AI Agent cluster ports. */
  cluster: {
    diamond: 7,
    dash: "1.6px dashed",
    /** Dashed drop between the diamond and the sub-node (spec: ~26–30px). */
    dropHeight: 28,
    /** Sub-node diameter (spec: 36–40px). */
    subNode: 38,
    subNodeBorder: 1.5,
    borderColor: "#cfd3da",
    labelSize: 10,
    gap: 14,
  },
  /** §14: neutral palette for the minimap and anything that used to be kind-tinted. */
  neutral: "#c7cbd3",
} as const;

// ── §15.7: `<verb>: <object>` ────────────────────────────────────────────────

/**
 * Operations whose verb is not simply the last segment of the type id, and the
 * config keys where their object lives. Kept as a table so the rule is readable
 * rather than derived by string surgery.
 */
const VERBS: Record<string, { verb: string; objectKeys?: string[] }> = {
  "action.contact.add_tag": { verb: "append", objectKeys: ["tag"] },
  "action.marketing.add_tag": { verb: "append", objectKeys: ["tag"] },
  "action.message.send": { verb: "sendMessage", objectKeys: ["channel", "recipient", "to"] },
  "action.whatsapp.send_message": { verb: "sendMessage", objectKeys: ["recipient", "to", "phone"] },
  "action.whatsapp.send_template": { verb: "sendTemplate", objectKeys: ["template_name"] },
  "action.whatsapp.assign_conversation": { verb: "assign", objectKeys: ["team", "assignee"] },
  "action.whatsapp.add_label": { verb: "label", objectKeys: ["label"] },
  "action.whatsapp.archive_conversation": { verb: "archive", objectKeys: ["reason"] },
  "action.email.send": { verb: "sendEmail", objectKeys: ["subject", "to"] },
  "action.notify.internal": { verb: "notify", objectKeys: ["title", "channel"] },
  "action.http.request": { verb: "request", objectKeys: ["method"] },
  "action.webhook.send": { verb: "post", objectKeys: ["url"] },
  "action.crm.handoff": { verb: "handoff", objectKeys: ["team", "queue"] },
  "action.booking.notify": { verb: "notifyBooking", objectKeys: ["title"] },
  "action.booking.schedule_reminders": { verb: "schedule", objectKeys: ["template"] },
  "logic.if": { verb: "branch", objectKeys: ["left", "field"] },
  "logic.switch": { verb: "switch", objectKeys: ["field"] },
  "logic.wait": { verb: "wait", objectKeys: ["duration", "unit"] },
  "logic.delay": { verb: "wait", objectKeys: ["duration", "unit"] },
};

/** Config keys that name *what* a step acts on, in the order the label tries them. */
const OBJECT_KEYS = ["name", "title", "subject", "tag", "label", "stage", "channel", "event", "entity", "field"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clean = (value: unknown): string => String(value ?? "").trim();

/** `action.task.create` → `{ verb: "create", entity: "task" }`. */
function splitType(type: string): { verb: string; entity: string } {
  const parts = type.split(".");
  if (parts.length < 2) return { verb: "run", entity: parts[0] || "step" };
  const entity = parts[parts.length - 2] ?? "step";
  const rawVerb = parts[parts.length - 1] ?? "run";
  // `add_tag` → `addTag`; a single word is left alone.
  const verb = rawVerb.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  return { verb, entity };
}

/**
 * The one-line subtitle under a node's name: `<verb>: <object>`, lowercase, taken
 * from the operation the node is actually configured to perform (§15.7). Never a
 * category description — "Action" tells a reader nothing they cannot see.
 *
 * Falls back to the entity when the object is not configured yet, and to the bare
 * verb when the type is unknown, so a half-configured node still reads as a
 * sentence rather than an empty string.
 */
export function nodeSubtitle(type: string, config: Record<string, unknown> | null | undefined): string {
  const cfg = config ?? {};
  const { verb, entity } = splitType(type);
  const override = VERBS[type];
  const effectiveVerb = override?.verb ?? verb;

  const keys = [...(override?.objectKeys ?? []), ...OBJECT_KEYS];
  for (const key of keys) {
    const value = clean(cfg[key]);
    if (!value) continue;
    // A raw id is not an object label: `update: 3f2a…` reads worse than the entity.
    if (UUID_RE.test(value)) continue;
    const object = value.length > 32 ? `${value.slice(0, 31)}…` : value;
    return `${effectiveVerb}: ${object.toLowerCase()}`;
  }

  return `${effectiveVerb}: ${entity.toLowerCase()}`;
}

// ── §15.2: AI Agent cluster ports ────────────────────────────────────────────

export type ClusterPort = {
  id: "chat_model" | "memory" | "tool" | "output_parser";
  label: string;
  /** §15.2: the Chat Model label carries a literal red asterisk. */
  required: boolean;
  filled: boolean;
  /** A tool port fans out: one sub-node per entry. */
  entries: string[];
  icon: string;
};

/**
 * The four sub-connections under an AI Agent, in spec order, with whether each is
 * configured. Presentational only: the node is not runnable yet (its engine work is
 * a separate, blocked piece), but a graph that has been designed should show what
 * it is asking for.
 */
export function clusterPorts(
  type: string,
  config: Record<string, unknown> | null | undefined,
): ClusterPort[] {
  if (type !== "ai.agent") return [];
  const cfg = config ?? {};

  const model = clean(cfg.model) || clean(cfg.provider_id) ? clean(cfg.model) || "provider" : "";
  const memory = clean(cfg.memory) || clean(cfg.memory_id);
  const parser = clean(cfg.output_parser);
  const tools = clean(cfg.allowed_tools)
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  return [
    { id: "chat_model", label: "Chat Model", required: true, filled: !!model, entries: model ? [model] : [], icon: "Sparkles" },
    { id: "memory", label: "Memory", required: false, filled: !!memory, entries: memory ? [memory] : [], icon: "Database" },
    { id: "tool", label: "Tool", required: false, filled: tools.length > 0, entries: tools, icon: "Wrench" },
    { id: "output_parser", label: "Output Parser", required: false, filled: !!parser, entries: parser ? [parser] : [], icon: "Braces" },
  ];
}

// ── §14/§15.4: elbow routing ─────────────────────────────────────────────────

export type Point = { x: number; y: number };

/**
 * An orthogonal path from one node's output to the next node's input, with small
 * rounded corners — §15.8's "real SVG `<path>` routing", not straight segments.
 *
 * Shape: leave the source horizontally, run vertically down/up the middle, arrive
 * horizontally. Each corner is a quadratic arc of at most `radius`, shrunk when the
 * vertical run is too short to fit two of them, so a nearly-level edge degrades to
 * a straight line instead of folding back on itself.
 */
export function elbowPath(source: Point, target: Point, radius: number = CANVAS.edge.radius): string {
  const dy = target.y - source.y;
  const ady = Math.abs(dy);

  if (ady < 1) return `M ${source.x},${source.y} L ${target.x},${target.y}`;

  const midX = source.x + Math.min(CANVAS.edge.stub, Math.max(8, (target.x - source.x) / 2));
  const dir = dy > 0 ? 1 : -1;
  const r = Math.min(radius, ady / 2, Math.abs(midX - source.x) || radius);

  return [
    `M ${source.x},${source.y}`,
    `L ${midX - r},${source.y}`,
    `Q ${midX},${source.y} ${midX},${source.y + dir * r}`,
    `L ${midX},${target.y - dir * r}`,
    `Q ${midX},${target.y} ${midX + r},${target.y}`,
    `L ${target.x},${target.y}`,
  ].join(" ");
}

/** §15.4: the triangle that ends an edge, pointing right, flush to the input edge. */
export function arrowHead(tip: Point, size: number = CANVAS.connector.arrowSize): string {
  return `M ${tip.x},${tip.y} L ${tip.x - size},${tip.y - size / 2} L ${tip.x - size},${tip.y + size / 2} Z`;
}

/** Midpoint of the routing, where §14 puts the hover "+" insert affordance. */
export function edgeMidpoint(source: Point, target: Point): Point {
  return { x: source.x + Math.min(CANVAS.edge.stub, Math.max(8, (target.x - source.x) / 2)), y: (source.y + target.y) / 2 };
}

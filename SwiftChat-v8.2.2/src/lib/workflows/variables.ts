/**
 * Workflow & Chatbot Variables — storage, scoping, templating, pipes, and inline expressions.
 *
 * Syntax supported by `interpolate`:
 *   {{contact.name}}                             dotted path lookup
 *   {{contact.tags[0]}}                          array index lookup
 *   {{date.today()}}                             top-level function call
 *   {{contact.name | upper | slice:0:3}}         chained pipes
 *   {{trigger.created_at | format:"YYYY-MM-DD HH:mm"}}
 *   ${deal.value * 1.1}                          arithmetic / inline expression
 *   ${deal.value > 1000 ? 'VIP' : 'Standard'}    boolean & string ternaries
 *   ${date.addDays(trigger.created_at, 7)}       built-in functions
 *   {{env.MY_API_KEY}}                           environment / secret variable
 */

export const WORKFLOW_VARIABLE_SCOPES = [
  "global",
  "environment",
  "workflow",
  "contact",
  "lead",
  "deal",
  "conversation",
  "organization",
  "marketing",
  "social",
  "booking",
  "helpdesk",
  "commerce",
  "chatbot",
  "project",
  "channel",
  "custom",
] as const;

export type VariableScope = (typeof WORKFLOW_VARIABLE_SCOPES)[number];

export interface VariableScopeMeta {
  key: VariableScope;
  label: string;
  namespace: string;
  hint: string;
  examplePath: string;
}

export const VARIABLE_SCOPE_META: VariableScopeMeta[] = [
  {
    key: "global",
    label: "Global",
    namespace: "global",
    hint: "Workspace-wide values ({{global.*}})",
    examplePath: "global.company_name",
  },
  {
    key: "environment",
    label: "Environment",
    namespace: "env",
    hint: "API keys, URLs ({{env.*}})",
    examplePath: "env.api_base_url",
  },
  {
    key: "workflow",
    label: "Workflow",
    namespace: "workflow",
    hint: "Scoped to one workflow ({{workflow.*}})",
    examplePath: "workflow.max_retries",
  },
  {
    key: "contact",
    label: "Contact",
    namespace: "contact",
    hint: "Defaults for {{contact.*}}",
    examplePath: "contact.tier",
  },
  {
    key: "lead",
    label: "Lead",
    namespace: "lead",
    hint: "Lead scoring & defaults ({{lead.*}})",
    examplePath: "lead.default_source",
  },
  {
    key: "deal",
    label: "Deal",
    namespace: "deal",
    hint: "Defaults for {{deal.*}}",
    examplePath: "deal.currency",
  },
  {
    key: "conversation",
    label: "Conversation",
    namespace: "conversation",
    hint: "Defaults for {{conversation.*}}",
    examplePath: "conversation.sla_minutes",
  },
  {
    key: "organization",
    label: "Organization",
    namespace: "organization",
    hint: "Company data ({{organization.*}})",
    examplePath: "organization.support_email",
  },
  {
    key: "marketing",
    label: "Marketing",
    namespace: "marketing",
    hint: "Campaign, drip & consent defaults ({{marketing.*}})",
    examplePath: "marketing.utm_source",
  },
  {
    key: "social",
    label: "Social Studio",
    namespace: "social",
    hint: "Social publishing & handle defaults ({{social.*}})",
    examplePath: "social.default_hashtags",
  },
  {
    key: "booking",
    label: "Booking",
    namespace: "booking",
    hint: "Appointment & reminder defaults ({{booking.*}})",
    examplePath: "booking.default_meeting_url",
  },
  {
    key: "helpdesk",
    label: "Helpdesk",
    namespace: "helpdesk",
    hint: "Tickets, SLA & CSAT defaults ({{helpdesk.*}})",
    examplePath: "helpdesk.sla_hours",
  },
  {
    key: "commerce",
    label: "Commerce & Billing",
    namespace: "commerce",
    hint: "Orders, invoices & tax defaults ({{commerce.*}})",
    examplePath: "commerce.default_currency",
  },
  {
    key: "chatbot",
    label: "Chatbot",
    namespace: "bot",
    hint: "Bot persona & fallback defaults ({{bot.*}})",
    examplePath: "bot.fallback_message",
  },
  {
    key: "project",
    label: "Projects",
    namespace: "project",
    hint: "Project & task defaults ({{project.*}})",
    examplePath: "project.default_priority",
  },
  {
    key: "channel",
    label: "Channels",
    namespace: "channel",
    hint: "WhatsApp, calling & live chat defaults ({{channel.*}})",
    examplePath: "channel.support_phone",
  },
  {
    key: "custom",
    label: "Custom",
    namespace: "custom",
    hint: "Free-form namespace ({{custom.*}})",
    examplePath: "custom.feature_flag",
  },
];

export type ScopedVariable = {
  scope: VariableScope;
  key: string;
  value: unknown;
  is_secret?: boolean;
};

export type VariableBag = Record<string, unknown>;

const FORBIDDEN_PATH_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function tokenizePath(path: string): Array<string | number> {
  const parts: Array<string | number> = [];
  for (const rawSeg of path.split(".")) {
    if (!rawSeg) continue;
    const bracketRe = /^([^[\]]*?)(\[\d+\])+$/;
    if (!bracketRe.test(rawSeg)) {
      parts.push(rawSeg);
      continue;
    }
    const firstBracket = rawSeg.indexOf("[");
    if (firstBracket > 0) parts.push(rawSeg.slice(0, firstBracket));
    const idxMatches = rawSeg.slice(firstBracket).matchAll(/\[(\d+)\]/g);
    for (const m of idxMatches) parts.push(Number(m[1]));
  }
  return parts;
}

/** Read nested `a.b[0].c` cleanly; guards against prototype traversal. */
export function getPath(root: unknown, path: string): unknown {
  if (!path || root == null) return undefined;
  if (
    typeof root === "object" &&
    !Array.isArray(root) &&
    Object.prototype.hasOwnProperty.call(root, path)
  ) {
    return (root as Record<string, unknown>)[path];
  }
  const parts = tokenizePath(path);
  let cur: unknown = root;
  for (const part of parts) {
    if (cur == null) return undefined;
    if (typeof part === "number") {
      if (!Array.isArray(cur)) return undefined;
      cur = cur[part];
      continue;
    }
    if (FORBIDDEN_PATH_KEYS.has(part)) return undefined;
    if (typeof cur !== "object") return undefined;
    const obj = cur as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(obj, part)) return undefined;
    cur = obj[part];
  }
  return cur;
}

/** Write nested `a.b.c` mutating an object chain created as needed. */
export function setPath(root: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".").filter(Boolean);
  let cur: Record<string, unknown> = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (FORBIDDEN_PATH_KEYS.has(p)) return;
    if (
      !Object.prototype.hasOwnProperty.call(cur, p) ||
      typeof cur[p] !== "object" ||
      cur[p] === null ||
      Array.isArray(cur[p])
    ) {
      cur[p] = {};
    }
    cur = cur[p] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (last && !FORBIDDEN_PATH_KEYS.has(last)) cur[last] = value;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parseDateSafe(input: unknown, fallbackNow = false): Date | null {
  if (input == null || input === "") return fallbackNow ? new Date() : null;
  if (input instanceof Date)
    return Number.isNaN(input.getTime()) ? null : new Date(input.getTime());
  if (typeof input === "number") {
    const dt = new Date(input);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(String(input));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  if (v == null || v === "" || typeof v === "boolean") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function flattenNumericArgs(args: unknown[]): number[] {
  const out: number[] = [];
  for (const a of args) {
    if (Array.isArray(a)) {
      for (const item of a) {
        if (item == null || item === "") continue;
        const n = Number(item);
        if (Number.isFinite(n)) out.push(n);
      }
    } else if (a != null && a !== "") {
      const n = Number(a);
      if (Number.isFinite(n)) out.push(n);
    }
  }
  return out;
}

const DATE_FUNCS = {
  now: () => new Date().toISOString(),
  today: () => new Date().toISOString().slice(0, 10),
  timestamp: () => Date.now(),
  format: (d: unknown, fmt = "YYYY-MM-DD") => {
    const dt = parseDateSafe(d, !d);
    if (!dt) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return String(fmt ?? "YYYY-MM-DD")
      .replace("YYYY", String(dt.getUTCFullYear()))
      .replace("YY", String(dt.getUTCFullYear()).slice(-2))
      .replace("MM", pad(dt.getUTCMonth() + 1))
      .replace("DD", pad(dt.getUTCDate()))
      .replace("HH", pad(dt.getUTCHours()))
      .replace("mm", pad(dt.getUTCMinutes()))
      .replace("ss", pad(dt.getUTCSeconds()));
  },
  addDays: (d: unknown, days = 0) => {
    const dt = parseDateSafe(d, !d);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + toNum(days, 0));
    return dt.toISOString();
  },
  subDays: (d: unknown, days = 0) => DATE_FUNCS.addDays(d, -toNum(days, 0)),
  addHours: (d: unknown, hours = 0) => {
    const dt = parseDateSafe(d, !d);
    if (!dt) return "";
    return new Date(dt.getTime() + toNum(hours, 0) * 3_600_000).toISOString();
  },
  addMinutes: (d: unknown, minutes = 0) => {
    const dt = parseDateSafe(d, !d);
    if (!dt) return "";
    return new Date(dt.getTime() + toNum(minutes, 0) * 60_000).toISOString();
  },
  diffDays: (a: unknown, b: unknown) => {
    const da = parseDateSafe(a);
    const db = parseDateSafe(b);
    if (!da || !db) return 0;
    return Math.round((da.getTime() - db.getTime()) / 86_400_000);
  },
  diffHours: (a: unknown, b: unknown) => {
    const da = parseDateSafe(a);
    const db = parseDateSafe(b);
    if (!da || !db) return 0;
    return Math.round(((da.getTime() - db.getTime()) / 3_600_000) * 100) / 100;
  },
  weekday: (d: unknown) => {
    const dt = parseDateSafe(d, !d);
    return dt ? WEEKDAYS[dt.getUTCDay()] : "";
  },
  monthName: (d: unknown) => {
    const dt = parseDateSafe(d, !d);
    return dt ? MONTHS[dt.getUTCMonth()] : "";
  },
  year: (d: unknown) => {
    const dt = parseDateSafe(d, !d);
    return dt ? dt.getUTCFullYear() : "";
  },
  isPast: (d: unknown) => {
    const dt = parseDateSafe(d);
    return dt ? dt.getTime() < Date.now() : false;
  },
  isFuture: (d: unknown) => {
    const dt = parseDateSafe(d);
    return dt ? dt.getTime() > Date.now() : false;
  },
};

const MATH_FUNCS = {
  add: (a: unknown, b: unknown) => toNum(a) + toNum(b),
  sub: (a: unknown, b: unknown) => toNum(a) - toNum(b),
  mul: (a: unknown, b: unknown) => toNum(a) * toNum(b),
  div: (a: unknown, b: unknown) => {
    const denom = toNum(b);
    return denom === 0 ? 0 : toNum(a) / denom;
  },
  mod: (a: unknown, b: unknown) => {
    const denom = toNum(b);
    return denom === 0 ? 0 : toNum(a) % denom;
  },
  round: (n: unknown, decimals = 0) => {
    const f = Math.pow(10, Math.max(0, Math.trunc(toNum(decimals, 0))));
    return Math.round(toNum(n) * f) / f;
  },
  floor: (n: unknown) => Math.floor(toNum(n)),
  ceil: (n: unknown) => Math.ceil(toNum(n)),
  abs: (n: unknown) => Math.abs(toNum(n)),
  min: (...args: unknown[]) => {
    const nums = flattenNumericArgs(args);
    return nums.length === 0 ? 0 : Math.min(...nums);
  },
  max: (...args: unknown[]) => {
    const nums = flattenNumericArgs(args);
    return nums.length === 0 ? 0 : Math.max(...nums);
  },
  sum: (...args: unknown[]) => flattenNumericArgs(args).reduce((acc, v) => acc + v, 0),
  avg: (...args: unknown[]) => {
    const nums = flattenNumericArgs(args);
    return nums.length === 0 ? 0 : nums.reduce((acc, v) => acc + v, 0) / nums.length;
  },
  pct: (part: unknown, total: unknown) => {
    const t = toNum(total);
    return t === 0 ? 0 : Math.round((toNum(part) / t) * 10_000) / 100;
  },
  clamp: (n: unknown, min: unknown, max: unknown) => {
    const lo = toNum(min);
    const hi = toNum(max);
    return Math.min(Math.max(toNum(n), Math.min(lo, hi)), Math.max(lo, hi));
  },
  pow: (base: unknown, exp: unknown) => {
    const res = Math.pow(toNum(base), toNum(exp, 1));
    return Number.isFinite(res) ? res : 0;
  },
};

const STR_FUNCS = {
  upper: (s: unknown) => String(s ?? "").toUpperCase(),
  lower: (s: unknown) => String(s ?? "").toLowerCase(),
  trim: (s: unknown) => String(s ?? "").trim(),
  capitalize: (s: unknown) => {
    const x = String(s ?? "");
    return x ? x.charAt(0).toUpperCase() + x.slice(1) : "";
  },
  title: (s: unknown) =>
    String(s ?? "").replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()),
  replace: (s: unknown, find: unknown, rep: unknown = "") =>
    String(s ?? "")
      .split(String(find ?? ""))
      .join(String(rep ?? "")),
  slice: (s: unknown, start: unknown = 0, end?: unknown) =>
    String(s ?? "").slice(toNum(start, 0), end === undefined ? undefined : toNum(end, 0)),
  length: (v: unknown) => (Array.isArray(v) ? v.length : String(v ?? "").length),
  split: (s: unknown, sep: unknown = ",") => {
    const text = String(s ?? "");
    return text === "" ? [] : text.split(String(sep ?? ","));
  },
  join: (a: unknown, sep: unknown = ", ") =>
    Array.isArray(a) ? a.join(String(sep ?? ", ")) : String(a ?? ""),
  default: (s: unknown, fallback: unknown = "") => (s == null || s === "" ? fallback : s),
  coalesce: (...vals: unknown[]) => {
    for (const v of vals) {
      if (v != null && v !== "") return v;
    }
    return "";
  },
  contains: (s: unknown, sub: unknown) => String(s ?? "").includes(String(sub ?? "")),
  startsWith: (s: unknown, prefix: unknown) => String(s ?? "").startsWith(String(prefix ?? "")),
  endsWith: (s: unknown, suffix: unknown) => String(s ?? "").endsWith(String(suffix ?? "")),
  slugify: (s: unknown) =>
    String(s ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, ""),
  truncate: (s: unknown, maxLen: unknown = 80, suffix: unknown = "...") => {
    const text = String(s ?? "");
    const limit = Math.max(0, Math.trunc(toNum(maxLen, 80)));
    if (text.length <= limit) return text;
    const end = String(suffix ?? "...");
    if (limit <= end.length) return text.slice(0, limit);
    return text.slice(0, limit - end.length) + end;
  },
  padStart: (s: unknown, targetLen: unknown, padChar: unknown = "0") =>
    String(s ?? "").padStart(Math.max(0, Math.trunc(toNum(targetLen, 0))), String(padChar ?? "0")),
  padEnd: (s: unknown, targetLen: unknown, padChar: unknown = " ") =>
    String(s ?? "").padEnd(Math.max(0, Math.trunc(toNum(targetLen, 0))), String(padChar ?? " ")),
  wordCount: (s: unknown) => {
    const trimmed = String(s ?? "").trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  },
  firstName: (s: unknown) => {
    const trimmed = String(s ?? "").trim();
    return trimmed ? trimmed.split(/\s+/)[0] : "";
  },
  lastName: (s: unknown) => {
    const parts = String(s ?? "")
      .trim()
      .split(/\s+/);
    return parts.length > 1 ? parts.slice(1).join(" ") : "";
  },
  initials: (s: unknown) =>
    String(s ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join(""),
  urlEncode: (s: unknown) => encodeURIComponent(String(s ?? "")),
  json: (v: unknown) => JSON.stringify(v ?? null),
  number: (v: unknown) => toNum(v, 0),
};

const ARR_FUNCS = {
  count: (a: unknown) => (Array.isArray(a) ? a.length : a == null || a === "" ? 0 : 1),
  first: (a: unknown) => (Array.isArray(a) ? (a[0] ?? "") : (a ?? "")),
  last: (a: unknown) => (Array.isArray(a) ? (a[a.length - 1] ?? "") : (a ?? "")),
  unique: (a: unknown) => (Array.isArray(a) ? Array.from(new Set(a)) : a == null ? [] : [a]),
  includes: (a: unknown, item: unknown) =>
    Array.isArray(a) ? a.some((x) => String(x) === String(item)) : false,
  join: (a: unknown, sep: unknown = ", ") => STR_FUNCS.join(a, sep),
  slice: (a: unknown, start: unknown = 0, end?: unknown) =>
    Array.isArray(a) ? a.slice(toNum(start, 0), end === undefined ? undefined : toNum(end, 0)) : [],
  pluck: (a: unknown, key: unknown) =>
    Array.isArray(a) ? a.map((item) => getPath(item, String(key ?? ""))) : [],
};

const UTIL_FUNCS = {
  coalesce: (...vals: unknown[]) => STR_FUNCS.coalesce(...vals),
  ifElse: (cond: unknown, whenTrue: unknown, whenFalse: unknown = "") =>
    cond ? whenTrue : whenFalse,
  isEmpty: (v: unknown) =>
    v == null ||
    v === "" ||
    (Array.isArray(v) && v.length === 0) ||
    (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0),
};

export const FUNCTION_LIBRARY = {
  date: DATE_FUNCS,
  math: MATH_FUNCS,
  str: STR_FUNCS,
  arr: ARR_FUNCS,
  util: UTIL_FUNCS,
} as const;

type FuncImpl = (...args: unknown[]) => unknown;

const PIPE_ALIASES: Record<string, FuncImpl> = {
  upper: STR_FUNCS.upper,
  lower: STR_FUNCS.lower,
  trim: STR_FUNCS.trim,
  capitalize: STR_FUNCS.capitalize,
  title: STR_FUNCS.title,
  replace: STR_FUNCS.replace,
  slice: (v, ...args) =>
    Array.isArray(v) ? ARR_FUNCS.slice(v, args[0], args[1]) : STR_FUNCS.slice(v, args[0], args[1]),
  length: STR_FUNCS.length,
  split: STR_FUNCS.split,
  join: STR_FUNCS.join,
  default: STR_FUNCS.default,
  coalesce: STR_FUNCS.coalesce,
  contains: STR_FUNCS.contains,
  startsWith: STR_FUNCS.startsWith,
  endsWith: STR_FUNCS.endsWith,
  slugify: STR_FUNCS.slugify,
  truncate: STR_FUNCS.truncate,
  padStart: STR_FUNCS.padStart,
  padEnd: STR_FUNCS.padEnd,
  wordCount: STR_FUNCS.wordCount,
  firstName: STR_FUNCS.firstName,
  lastName: STR_FUNCS.lastName,
  initials: STR_FUNCS.initials,
  urlEncode: STR_FUNCS.urlEncode,
  json: STR_FUNCS.json,
  number: STR_FUNCS.number,
  format: DATE_FUNCS.format,
  addDays: DATE_FUNCS.addDays,
  subDays: DATE_FUNCS.subDays,
  addHours: DATE_FUNCS.addHours,
  addMinutes: DATE_FUNCS.addMinutes,
  weekday: DATE_FUNCS.weekday,
  monthName: DATE_FUNCS.monthName,
  year: DATE_FUNCS.year,
  round: MATH_FUNCS.round,
  floor: MATH_FUNCS.floor,
  ceil: MATH_FUNCS.ceil,
  abs: MATH_FUNCS.abs,
  pct: MATH_FUNCS.pct,
  clamp: MATH_FUNCS.clamp,
  pow: MATH_FUNCS.pow,
  min: MATH_FUNCS.min,
  max: MATH_FUNCS.max,
  sum: MATH_FUNCS.sum,
  avg: MATH_FUNCS.avg,
  count: ARR_FUNCS.count,
  first: ARR_FUNCS.first,
  last: ARR_FUNCS.last,
  unique: ARR_FUNCS.unique,
  pluck: ARR_FUNCS.pluck,
  isEmpty: UTIL_FUNCS.isEmpty,
};

function lookupNamespaceFunc(qualified: string): FuncImpl | undefined {
  const dot = qualified.indexOf(".");
  if (dot === -1) return PIPE_ALIASES[qualified];
  const ns = qualified.slice(0, dot) as keyof typeof FUNCTION_LIBRARY;
  const fnName = qualified.slice(dot + 1);
  const lib = FUNCTION_LIBRARY[ns] as Record<string, FuncImpl> | undefined;
  return lib && Object.prototype.hasOwnProperty.call(lib, fnName) ? lib[fnName] : undefined;
}

/**
 * Split `input` by single character `delimiter` only when outside quotes and brackets.
 */
function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      cur += ch;
      if (ch === "\\" && i + 1 < input.length) {
        cur += input[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === delimiter && parenDepth === 0 && bracketDepth === 0) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

function unquoteString(raw: string): string | null {
  if (raw.length < 2) return null;
  const q = raw[0];
  if ((q !== '"' && q !== "'") || raw[raw.length - 1] !== q) return null;
  let out = "";
  for (let i = 1; i < raw.length - 1; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length - 1) {
      const next = raw[++i];
      if (next === "n") out += "\n";
      else if (next === "t") out += "\t";
      else out += next;
    } else {
      out += ch;
    }
  }
  return out;
}

function resolveArgToken(rawArg: string, vars: VariableBag): unknown {
  const s = rawArg.trim();
  if (s === "") return undefined;
  const unquoted = unquoteString(s);
  if (unquoted !== null) return unquoted;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*\([\s\S]*\)$/.test(s)) {
    return evalBaseExpression(s, vars);
  }
  return getPath(vars, s);
}

function applyPipe(value: unknown, pipe: string, vars: VariableBag): unknown {
  const colonIdx = (() => {
    const segments = splitTopLevel(pipe, ":");
    return segments;
  })();
  const fnName = colonIdx[0]?.trim() ?? "";
  const rawArgs = colonIdx.slice(1).map((a) => resolveArgToken(a, vars));
  const fn = lookupNamespaceFunc(fnName);
  if (!fn) return value;
  return fn(value, ...rawArgs);
}

/** Match balanced top-level `ns.fn(...)` calls outside quotes and substitute evaluated JSON results. */
function replaceFunctionCalls(expr: string, vars: VariableBag): string {
  let out = "";
  let quote: '"' | "'" | null = null;
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < expr.length) {
        out += expr[++i];
      } else if (ch === quote) {
        quote = null;
      }
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }

    const rest = expr.slice(i);
    const callMatch = rest.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)\(/);
    const isWordBoundary = i === 0 || !/[a-zA-Z0-9_.$]/.test(expr[i - 1]);
    if (callMatch && isWordBoundary) {
      const qualified = `${callMatch[1]}.${callMatch[2]}`;
      const fn = lookupNamespaceFunc(qualified);
      const argsStart = i + callMatch[0].length;
      let depth = 1;
      let j = argsStart;
      let innerQuote: '"' | "'" | null = null;
      while (j < expr.length && depth > 0) {
        const c = expr[j];
        if (innerQuote) {
          if (c === "\\" && j + 1 < expr.length) j++;
          else if (c === innerQuote) innerQuote = null;
        } else if (c === '"' || c === "'") {
          innerQuote = c;
        } else if (c === "(") {
          depth++;
        } else if (c === ")") {
          depth--;
          if (depth === 0) break;
        }
        j++;
      }

      if (depth === 0 && fn) {
        const rawArgStr = expr.slice(argsStart, j);
        const argTokens = rawArgStr.trim() === "" ? [] : splitTopLevel(rawArgStr, ",");
        const args = argTokens.map((tok) => {
          const t = tok.trim();
          const unq = unquoteString(t);
          if (unq !== null) return unq;
          if (t === "true") return true;
          if (t === "false") return false;
          if (t === "null") return null;
          if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
          return evalInlineExpression(t, vars) ?? getPath(vars, t);
        });
        const res = fn(...args);
        out += JSON.stringify(res ?? null);
        i = j + 1;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
}

const JS_LITERALS = new Set(["true", "false", "null", "undefined", "NaN", "Infinity"]);
const FORBIDDEN_INLINE_ROOTS = new Set([
  "window",
  "globalThis",
  "process",
  "Function",
  "eval",
  "document",
  "constructor",
  "prototype",
  "__proto__",
]);

function normalizeInlineSyntax(expr: string, vars: VariableBag): string | null {
  let out = "";
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < expr.length) {
        if (expr[j] === "\\" && j + 1 < expr.length) j += 2;
        else if (expr[j] === ch) break;
        else j++;
      }
      if (j >= expr.length) return null;
      const raw = expr.slice(i, j + 1);
      const unq = unquoteString(raw);
      out += JSON.stringify(unq ?? "");
      i = j + 1;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const m = expr.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_.$[\]]*/);
      if (m) {
        const token = m[0];
        if (JS_LITERALS.has(token)) {
          out += token;
        } else {
          const rootKey = token.split(".")[0]?.replace(/\[.*$/, "") ?? "";
          if (FORBIDDEN_INLINE_ROOTS.has(rootKey)) return null;
          const val = getPath(vars, token);
          out += JSON.stringify(val ?? null);
        }
        i += token.length;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
}

/** Evaluate `${...}` arithmetic/boolean/ternary/helper expressions cleanly and safely. */
export function evalInlineExpression(expr: string, vars: VariableBag): unknown {
  const replacedCalls = replaceFunctionCalls(expr, vars);
  const safe = normalizeInlineSyntax(replacedCalls, vars);
  if (safe === null) return undefined;

  // Reject anything that isn't a safe literal, arithmetic/comparison/boolean operator, or grouping.
  const sanitized = safe
    .replace(/"(?:\\.|[^"\\])*"/g, "")
    .replace(/\b(?:true|false|null|undefined|NaN|Infinity)\b/g, "");
  if (/[^0-9+\-*/%<>=!&|?:().\s]/.test(sanitized)) return undefined;

  try {
    const fn = new Function(`"use strict"; return (${safe});`);
    return fn();
  } catch {
    return undefined;
  }
}

function evalBaseExpression(expr: string, vars: VariableBag): unknown {
  const s = expr.trim();
  if (!s) return undefined;
  const unq = unquoteString(s);
  if (unq !== null) return unq;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const fnMatch = s.match(/^([a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*)\(([\s\S]*)\)$/);
  if (fnMatch) {
    const fn = lookupNamespaceFunc(fnMatch[1]);
    if (fn) {
      const argStr = fnMatch[2];
      const tokens = argStr.trim() === "" ? [] : splitTopLevel(argStr, ",");
      const args = tokens.map(
        (tok) => evalInlineExpression(tok, vars) ?? resolveArgToken(tok, vars),
      );
      return fn(...args);
    }
  }
  return getPath(vars, s);
}

function resolveMergeToken(token: string, vars: VariableBag): unknown {
  const parts = splitTopLevel(token, "|").map((p) => p.trim());
  const baseExpr = parts[0] ?? "";
  let val = evalBaseExpression(baseExpr, vars);
  for (const p of parts.slice(1)) {
    val = applyPipe(val, p, vars);
  }
  return val;
}

/** Render a template string, object, or array recursively against `vars`. */
export function interpolate(value: unknown, vars: VariableBag): unknown {
  if (typeof value === "string") {
    const exactMustache = value.match(/^\{\{\s*([\s\S]+?)\s*\}\}$/);
    if (exactMustache && !value.slice(2, -2).includes("{{")) {
      const res = resolveMergeToken(exactMustache[1], vars);
      return res === undefined ? "" : res;
    }
    let out = value.replace(/\{\{\s*([\s\S]+?)\s*\}\}/g, (_, tok: string) => {
      const res = resolveMergeToken(tok, vars);
      return res === undefined || res === null ? "" : String(res);
    });
    out = out.replace(/\$\{([^}]+)\}/g, (match, expr: string) => {
      const res = evalInlineExpression(expr, vars);
      return res === undefined ? match : String(res);
    });
    return out;
  }
  if (Array.isArray(value)) return value.map((item) => interpolate(item, vars));
  if (value && typeof value === "object") {
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      next[k] = interpolate(v, vars);
    }
    return next;
  }
  return value;
}

/**
 * Compose a single runtime bag merging (in precedence order):
 * global -> environment -> workflow -> contact/deal/conversation/organization/custom -> runtime
 */
export function composeBag(scoped: ScopedVariable[], runtime: VariableBag = {}): VariableBag {
  const root: VariableBag = {
    global: {},
    env: {},
    environment: {},
    workflow: {},
    contact: {},
    lead: {},
    deal: {},
    conversation: {},
    organization: {},
    marketing: {},
    social: {},
    booking: {},
    helpdesk: {},
    commerce: {},
    bot: {},
    chatbot: {},
    project: {},
    channel: {},
    custom: {},
  };
  for (const v of scoped) {
    if (v.scope === "environment") {
      (root.env as Record<string, unknown>)[v.key] = v.value;
      (root.environment as Record<string, unknown>)[v.key] = v.value;
    } else if (v.scope === "chatbot") {
      (root.bot as Record<string, unknown>)[v.key] = v.value;
      (root.chatbot as Record<string, unknown>)[v.key] = v.value;
    } else {
      const ns = (root[v.scope] ?? {}) as Record<string, unknown>;
      ns[v.key] = v.value;
      root[v.scope] = ns;
    }
  }
  return { ...root, ...runtime };
}

/** Mask every secret-flagged variable before logging or returning to a client preview. */
export function redactSecrets(bag: VariableBag, scoped: ScopedVariable[]): VariableBag {
  const clone: VariableBag = JSON.parse(JSON.stringify(bag));
  for (const v of scoped) {
    if (!v.is_secret) continue;
    if (v.scope === "environment") {
      for (const nsKey of ["env", "environment"] as const) {
        const ns = clone[nsKey] as Record<string, unknown> | undefined;
        if (ns && v.key in ns) ns[v.key] = "••••••••";
      }
      continue;
    }
    if (v.scope === "chatbot") {
      for (const nsKey of ["bot", "chatbot"] as const) {
        const ns = clone[nsKey] as Record<string, unknown> | undefined;
        if (ns && v.key in ns) ns[v.key] = "••••••••";
      }
      continue;
    }
    const ns = clone[v.scope] as Record<string, unknown> | undefined;
    if (ns && v.key in ns) ns[v.key] = "••••••••";
  }
  return clone;
}

/** Static suggestions surfaced in Variable Inserter & Variable Manager reference. */
export const MERGE_FIELD_SUGGESTIONS: Array<{ group: string; path: string; description: string }> =
  [
    // Trigger
    { group: "Trigger", path: "trigger.event", description: "Trigger event name" },
    {
      group: "Trigger",
      path: "trigger.channel",
      description: "Inbound channel (whatsapp, email, web)",
    },
    { group: "Trigger", path: "trigger.message.text", description: "Incoming message text" },
    { group: "Trigger", path: "trigger.message.from", description: "Sender phone or handle" },
    {
      group: "Trigger",
      path: "trigger.message.type",
      description: "Message type (text, image, audio)",
    },
    { group: "Trigger", path: "trigger.created_at", description: "Trigger timestamp (ISO)" },
    { group: "Trigger", path: "trigger.form.name", description: "Submitted form name" },
    { group: "Trigger", path: "trigger.webhook.payload", description: "Raw webhook body payload" },
    { group: "Trigger", path: "trigger.visitor.id", description: "Live chat visitor ID" },
    { group: "Trigger", path: "trigger.page.url", description: "Page URL where event fired" },

    // Contact
    { group: "Contact", path: "contact.id", description: "Contact ID" },
    { group: "Contact", path: "contact.name", description: "Contact full name" },
    { group: "Contact", path: "contact.first_name", description: "Contact first name" },
    { group: "Contact", path: "contact.last_name", description: "Contact last name" },
    { group: "Contact", path: "contact.email", description: "Contact email" },
    { group: "Contact", path: "contact.phone", description: "Contact phone" },
    { group: "Contact", path: "contact.company", description: "Contact company name" },
    { group: "Contact", path: "contact.city", description: "Contact city" },
    { group: "Contact", path: "contact.country", description: "Contact country" },
    { group: "Contact", path: "contact.tags", description: "Contact tags (array)" },
    { group: "Contact", path: "contact.lead_status", description: "Contact lead status" },
    { group: "Contact", path: "contact.lifecycle_stage", description: "Lifecycle stage" },
    { group: "Contact", path: "contact.custom_fields", description: "Custom contact attributes" },

    // Lead
    { group: "Lead", path: "lead.id", description: "Lead record ID" },
    { group: "Lead", path: "lead.name", description: "Lead full name" },
    { group: "Lead", path: "lead.email", description: "Lead email address" },
    { group: "Lead", path: "lead.phone", description: "Lead phone number" },
    { group: "Lead", path: "lead.score", description: "AI or rule lead score" },
    { group: "Lead", path: "lead.grade", description: "Lead qualification grade (A/B/C)" },
    { group: "Lead", path: "lead.status", description: "Lead status" },
    { group: "Lead", path: "lead.source", description: "Acquisition source" },

    // Deal
    { group: "Deal", path: "deal.id", description: "Deal ID" },
    { group: "Deal", path: "deal.title", description: "Deal title" },
    { group: "Deal", path: "deal.value", description: "Deal monetary amount" },
    { group: "Deal", path: "deal.currency", description: "Deal currency code" },
    { group: "Deal", path: "deal.stage", description: "Current pipeline stage" },
    { group: "Deal", path: "deal.from_stage", description: "Previous pipeline stage" },
    { group: "Deal", path: "deal.to_stage", description: "New pipeline stage" },
    { group: "Deal", path: "deal.probability", description: "Win probability (%)" },
    { group: "Deal", path: "deal.close_date", description: "Expected close date" },
    { group: "Deal", path: "deal.owner", description: "Assigned deal owner" },

    // Conversation
    { group: "Conversation", path: "conversation.id", description: "Conversation ID" },
    { group: "Conversation", path: "conversation.status", description: "Open / closed / snoozed" },
    { group: "Conversation", path: "conversation.channel", description: "Conversation channel" },
    { group: "Conversation", path: "conversation.subject", description: "Conversation subject" },
    {
      group: "Conversation",
      path: "conversation.assignee_id",
      description: "Assigned agent user ID",
    },
    { group: "Conversation", path: "conversation.priority", description: "Priority level" },

    // Chatbot
    { group: "Chatbot", path: "bot.id", description: "Chatbot ID" },
    { group: "Chatbot", path: "bot.name", description: "Chatbot display name" },
    { group: "Chatbot", path: "session.id", description: "Active bot session ID" },
    { group: "Chatbot", path: "intent.name", description: "Detected NLU intent" },
    { group: "Chatbot", path: "intent.confidence", description: "Intent confidence score" },
    { group: "Chatbot", path: "answer", description: "Captured question reply" },

    // Booking
    { group: "Booking", path: "appointment.id", description: "Appointment ID" },
    { group: "Booking", path: "appointment.title", description: "Booked event title" },
    { group: "Booking", path: "appointment.start_time", description: "Appointment start (ISO)" },
    { group: "Booking", path: "appointment.end_time", description: "Appointment end (ISO)" },
    { group: "Booking", path: "appointment.timezone", description: "Booking timezone" },
    {
      group: "Booking",
      path: "appointment.status",
      description: "Scheduled / cancelled / completed",
    },
    { group: "Booking", path: "appointment.meeting_url", description: "Video meeting join link" },

    // Helpdesk
    { group: "Helpdesk", path: "ticket_id", description: "Support ticket ID" },
    { group: "Helpdesk", path: "ticket.subject", description: "Ticket subject" },
    { group: "Helpdesk", path: "ticket.status", description: "Ticket status" },
    { group: "Helpdesk", path: "ticket.priority", description: "Ticket priority" },
    { group: "Helpdesk", path: "ticket.category", description: "Ticket category" },
    { group: "Helpdesk", path: "csat.rating", description: "Submitted CSAT rating score" },
    { group: "Helpdesk", path: "csat.sentiment", description: "CSAT feedback sentiment" },

    // Commerce & Billing
    { group: "Commerce", path: "order.id", description: "Commerce order ID" },
    { group: "Commerce", path: "order.number", description: "Order reference number" },
    { group: "Commerce", path: "order.total", description: "Order total amount" },
    { group: "Commerce", path: "order.currency", description: "Order currency code" },
    { group: "Commerce", path: "order.status", description: "Order status" },
    { group: "Billing", path: "invoice.id", description: "Invoice ID" },
    { group: "Billing", path: "invoice.number", description: "Invoice number" },
    { group: "Billing", path: "invoice.amount_due", description: "Remaining invoice balance" },
    { group: "Billing", path: "quote.id", description: "Accepted quote ID" },
    { group: "Billing", path: "quote.title", description: "Quote title" },

    // Projects & Tasks
    { group: "Projects", path: "project.id", description: "Project ID" },
    { group: "Projects", path: "task.id", description: "Task ID" },
    { group: "Projects", path: "task.title", description: "Task title" },
    { group: "Projects", path: "task.status", description: "Task status" },

    // Marketing
    { group: "Marketing", path: "campaign.id", description: "Campaign ID" },
    { group: "Marketing", path: "campaign.name", description: "Campaign name" },
    { group: "Marketing", path: "campaign.status", description: "Campaign status" },
    { group: "Marketing", path: "sequence_id", description: "Drip sequence ID" },
    { group: "Marketing", path: "list_id", description: "Contact list ID" },
    { group: "Marketing", path: "enrollment_id", description: "Drip enrollment ID" },
    { group: "Marketing", path: "consent.status", description: "Consent decision status" },

    // Social Studio
    { group: "Social Studio", path: "post_id", description: "Social post ID" },
    { group: "Social Studio", path: "post.caption", description: "Social post caption" },
    { group: "Social Studio", path: "post.platform", description: "Target social platform" },
    { group: "Social Studio", path: "post.scheduled_at", description: "Scheduled publish time" },
    { group: "Social Studio", path: "channel_id", description: "Social Studio channel ID" },

    // Scoped Variables
    { group: "Scoped Vars", path: "global.company_name", description: "Workspace global variable" },
    { group: "Scoped Vars", path: "env.api_base_url", description: "Environment secret or URL" },
    { group: "Scoped Vars", path: "workflow.max_retries", description: "Workflow-scoped variable" },
    { group: "Scoped Vars", path: "custom.flag", description: "Custom namespace variable" },

    // Organization & Actor & Loop
    { group: "Organization", path: "organization.name", description: "Workspace name" },
    { group: "Organization", path: "organization.domain", description: "Workspace domain" },
    {
      group: "Organization",
      path: "organization.timezone",
      description: "Workspace default timezone",
    },
    { group: "Actor", path: "actor.userId", description: "User who launched the run" },
    { group: "Actor", path: "assignee.name", description: "Assigned teammate name" },
    { group: "Actor", path: "assignee.email", description: "Assigned teammate email" },
    { group: "Loop", path: "loop.item", description: "Current item inside a loop step" },
    { group: "Loop", path: "loop.index", description: "Zero-based loop iteration index" },
    { group: "Loop", path: "loop.count", description: "Total items in the loop" },
  ];

export interface FunctionSuggestion {
  group: "Date & Time" | "Math" | "String" | "Array" | "Logic" | "Syntax";
  name: string;
  signature: string;
  example: string;
  description: string;
}

export const FUNCTION_SUGGESTIONS: FunctionSuggestion[] = [
  // Date & Time
  {
    group: "Date & Time",
    name: "date.now",
    signature: "date.now()",
    example: "{{date.now()}}",
    description: "Current UTC ISO timestamp",
  },
  {
    group: "Date & Time",
    name: "date.today",
    signature: "date.today()",
    example: "{{date.today()}}",
    description: "Current UTC date (YYYY-MM-DD)",
  },
  {
    group: "Date & Time",
    name: "date.timestamp",
    signature: "date.timestamp()",
    example: "{{date.timestamp()}}",
    description: "Current Unix epoch milliseconds",
  },
  {
    group: "Date & Time",
    name: "date.format",
    signature: "date.format(iso, fmt)",
    example: '{{date.format(trigger.created_at, "YYYY-MM-DD HH:mm")}}',
    description: "Format timestamp using YYYY/MM/DD/HH/mm/ss",
  },
  {
    group: "Date & Time",
    name: "date.addDays",
    signature: "date.addDays(iso, days)",
    example: "{{date.addDays(trigger.created_at, 7)}}",
    description: "Add N days to a date",
  },
  {
    group: "Date & Time",
    name: "date.subDays",
    signature: "date.subDays(iso, days)",
    example: "{{date.subDays(date.today(), 30)}}",
    description: "Subtract N days from a date",
  },
  {
    group: "Date & Time",
    name: "date.addHours",
    signature: "date.addHours(iso, hours)",
    example: "{{date.addHours(date.now(), 2)}}",
    description: "Add N hours to a timestamp",
  },
  {
    group: "Date & Time",
    name: "date.addMinutes",
    signature: "date.addMinutes(iso, mins)",
    example: "{{date.addMinutes(date.now(), 15)}}",
    description: "Add N minutes to a timestamp",
  },
  {
    group: "Date & Time",
    name: "date.diffDays",
    signature: "date.diffDays(a, b)",
    example: "${date.diffDays(deal.close_date, date.today())}",
    description: "Whole days between two dates",
  },
  {
    group: "Date & Time",
    name: "date.diffHours",
    signature: "date.diffHours(a, b)",
    example: "${date.diffHours(date.now(), trigger.created_at)}",
    description: "Hours between two timestamps",
  },
  {
    group: "Date & Time",
    name: "date.weekday",
    signature: "date.weekday(iso)",
    example: "{{date.weekday(appointment.start_time)}}",
    description: "Day of week (Monday..Sunday)",
  },
  {
    group: "Date & Time",
    name: "date.monthName",
    signature: "date.monthName(iso)",
    example: "{{date.monthName(date.today())}}",
    description: "Full month name (January..December)",
  },
  {
    group: "Date & Time",
    name: "date.year",
    signature: "date.year(iso)",
    example: "{{date.year(date.today())}}",
    description: "4-digit UTC year",
  },
  {
    group: "Date & Time",
    name: "date.isPast",
    signature: "date.isPast(iso)",
    example: "${date.isPast(appointment.start_time)}",
    description: "True if date is in the past",
  },
  {
    group: "Date & Time",
    name: "date.isFuture",
    signature: "date.isFuture(iso)",
    example: "${date.isFuture(appointment.start_time)}",
    description: "True if date is in the future",
  },

  // Math
  {
    group: "Math",
    name: "math.add",
    signature: "math.add(a, b)",
    example: "${math.add(deal.value, 50)}",
    description: "Add two numbers",
  },
  {
    group: "Math",
    name: "math.sub",
    signature: "math.sub(a, b)",
    example: "${math.sub(deal.value, 100)}",
    description: "Subtract b from a",
  },
  {
    group: "Math",
    name: "math.mul",
    signature: "math.mul(a, b)",
    example: "${math.mul(deal.value, 0.1)}",
    description: "Multiply two numbers",
  },
  {
    group: "Math",
    name: "math.div",
    signature: "math.div(a, b)",
    example: "${math.div(deal.value, 12)}",
    description: "Safe division (0 if divisor is 0)",
  },
  {
    group: "Math",
    name: "math.round",
    signature: "math.round(n, dec)",
    example: "${math.round(deal.value, 2)}",
    description: "Round to N decimal places",
  },
  {
    group: "Math",
    name: "math.floor",
    signature: "math.floor(n)",
    example: "${math.floor(deal.value)}",
    description: "Round down to integer",
  },
  {
    group: "Math",
    name: "math.ceil",
    signature: "math.ceil(n)",
    example: "${math.ceil(deal.value)}",
    description: "Round up to integer",
  },
  {
    group: "Math",
    name: "math.abs",
    signature: "math.abs(n)",
    example: "${math.abs(lead.score)}",
    description: "Absolute value",
  },
  {
    group: "Math",
    name: "math.min",
    signature: "math.min(a, b, ...)",
    example: "${math.min(lead.score, 100)}",
    description: "Minimum of values or array",
  },
  {
    group: "Math",
    name: "math.max",
    signature: "math.max(a, b, ...)",
    example: "${math.max(lead.score, 0)}",
    description: "Maximum of values or array",
  },
  {
    group: "Math",
    name: "math.sum",
    signature: "math.sum(arr)",
    example: "${math.sum(deal.line_totals)}",
    description: "Sum of array elements or arguments",
  },
  {
    group: "Math",
    name: "math.avg",
    signature: "math.avg(arr)",
    example: "${math.avg(deal.line_totals)}",
    description: "Average of array elements or arguments",
  },
  {
    group: "Math",
    name: "math.pct",
    signature: "math.pct(part, total)",
    example: "${math.pct(deal.probability, 100)}",
    description: "Percentage rounded to 2 decimals",
  },
  {
    group: "Math",
    name: "math.clamp",
    signature: "math.clamp(n, min, max)",
    example: "${math.clamp(lead.score, 0, 100)}",
    description: "Clamp number within [min, max]",
  },

  // String
  {
    group: "String",
    name: "str.upper",
    signature: "str.upper(s)",
    example: "{{contact.name | upper}}",
    description: "Uppercase text",
  },
  {
    group: "String",
    name: "str.lower",
    signature: "str.lower(s)",
    example: "{{contact.email | lower}}",
    description: "Lowercase text",
  },
  {
    group: "String",
    name: "str.trim",
    signature: "str.trim(s)",
    example: "{{trigger.message.text | trim}}",
    description: "Strip leading/trailing whitespace",
  },
  {
    group: "String",
    name: "str.capitalize",
    signature: "str.capitalize(s)",
    example: "{{contact.first_name | capitalize}}",
    description: "Capitalize first letter",
  },
  {
    group: "String",
    name: "str.title",
    signature: "str.title(s)",
    example: "{{contact.name | title}}",
    description: "Title Case every word",
  },
  {
    group: "String",
    name: "str.replace",
    signature: "str.replace(s, find, rep)",
    example: '{{str.replace(contact.phone, "+", "")}}',
    description: "Replace all occurrences",
  },
  {
    group: "String",
    name: "str.slice",
    signature: "str.slice(s, start, end)",
    example: "{{str.slice(contact.id, 0, 8)}}",
    description: "Extract substring by indices",
  },
  {
    group: "String",
    name: "str.truncate",
    signature: "str.truncate(s, len)",
    example: "{{post.caption | truncate:140}}",
    description: "Shorten text with ellipsis",
  },
  {
    group: "String",
    name: "str.slugify",
    signature: "str.slugify(s)",
    example: "{{deal.title | slugify}}",
    description: "URL-safe lowercase hyphen slug",
  },
  {
    group: "String",
    name: "str.firstName",
    signature: "str.firstName(s)",
    example: "{{contact.name | firstName}}",
    description: "Extract first word of name",
  },
  {
    group: "String",
    name: "str.lastName",
    signature: "str.lastName(s)",
    example: "{{contact.name | lastName}}",
    description: "Extract remaining surname words",
  },
  {
    group: "String",
    name: "str.initials",
    signature: "str.initials(s)",
    example: "{{contact.name | initials}}",
    description: "Up to 2 uppercase initials",
  },
  {
    group: "String",
    name: "str.default",
    signature: "str.default(s, fallback)",
    example: '{{contact.name | default:"Friend"}}',
    description: "Fallback when empty/null",
  },
  {
    group: "String",
    name: "str.contains",
    signature: "str.contains(s, sub)",
    example: '${str.contains(trigger.message.text, "price")}',
    description: "Check if string contains substring",
  },
  {
    group: "String",
    name: "str.split",
    signature: "str.split(s, sep)",
    example: '${str.split(contact.tags, ",")}',
    description: "Split string into array",
  },
  {
    group: "String",
    name: "str.join",
    signature: "str.join(arr, sep)",
    example: '{{contact.tags | join:", "}}',
    description: "Join array items into string",
  },
  {
    group: "String",
    name: "str.urlEncode",
    signature: "str.urlEncode(s)",
    example: "{{contact.email | urlEncode}}",
    description: "Percent-encode URI parameter",
  },
  {
    group: "String",
    name: "str.json",
    signature: "str.json(v)",
    example: "{{trigger.webhook.payload | json}}",
    description: "Serialize value to JSON",
  },

  // Array
  {
    group: "Array",
    name: "arr.count",
    signature: "arr.count(arr)",
    example: "{{contact.tags | count}}",
    description: "Number of items in array",
  },
  {
    group: "Array",
    name: "arr.first",
    signature: "arr.first(arr)",
    example: "{{contact.tags | first}}",
    description: "First element of array",
  },
  {
    group: "Array",
    name: "arr.last",
    signature: "arr.last(arr)",
    example: "{{contact.tags | last}}",
    description: "Last element of array",
  },
  {
    group: "Array",
    name: "arr.unique",
    signature: "arr.unique(arr)",
    example: "{{contact.tags | unique}}",
    description: "Remove duplicate entries",
  },
  {
    group: "Array",
    name: "arr.includes",
    signature: "arr.includes(arr, item)",
    example: '${arr.includes(contact.tags, "vip")}',
    description: "True if array contains item",
  },
  {
    group: "Array",
    name: "arr.pluck",
    signature: "arr.pluck(arr, key)",
    example: '${arr.pluck(deal.items, "sku")}',
    description: "Extract a field from every object",
  },

  // Logic
  {
    group: "Logic",
    name: "util.coalesce",
    signature: "util.coalesce(a, b, ...)",
    example: '${util.coalesce(contact.first_name, contact.name, "there")}',
    description: "First non-empty value",
  },
  {
    group: "Logic",
    name: "util.ifElse",
    signature: "util.ifElse(cond, a, b)",
    example: '${util.ifElse(deal.value > 1000, "VIP", "Standard")}',
    description: "Conditional value selection",
  },
  {
    group: "Logic",
    name: "util.isEmpty",
    signature: "util.isEmpty(v)",
    example: "${util.isEmpty(contact.email)}",
    description: "True if null, empty string, array, or object",
  },

  // Syntax
  {
    group: "Syntax",
    name: "Pipe chain",
    signature: '{{field | trim | default:"there" | capitalize}}',
    example: '{{contact.name | trim | default:"there" | capitalize}}',
    description: "Chain multiple pipes left-to-right",
  },
  {
    group: "Syntax",
    name: "Ternary",
    signature: "${deal.value >= 1000 ? 'VIP' : 'Standard'}",
    example: "${deal.value >= 1000 ? 'VIP' : 'Standard'}",
    description: "Inline conditional expression",
  },
];

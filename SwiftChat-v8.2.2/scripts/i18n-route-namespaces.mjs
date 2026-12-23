/**
 * Generate `src/lib/i18n/route-namespaces.generated.ts`: for every route, the
 * interface-translation namespaces its code uses (the route file, its parent
 * layouts and everything they import statically).
 *
 * The browser no longer bundles all English strings up front (that was ~700 KB
 * of JS on every page). The root route loads just the namespaces listed here
 * for the current URL; anything missed is fetched on demand (useTranslation
 * suspends until it arrives), so a stale map costs a short wait, never a raw key.
 *
 * Runs before every build (scripts/build-cloudflare.mjs). `--check` fails when
 * the committed file is out of date.
 */
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const OUT = join(SRC, "lib/i18n/route-namespaces.generated.ts");
const NAMESPACES = new Set(
  readdirSync(join(SRC, "locales/en"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5)),
);

const EXTS = [".tsx", ".ts", "/index.tsx", "/index.ts", ""];
function resolveImport(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith("./") || spec.startsWith("../")) base = resolve(dirname(from), spec);
  else return null;
  for (const e of EXTS) {
    const p = base + e;
    if (existsSync(p) && statSync(p).isFile() && /\.(tsx?|jsx?)$/.test(p)) return p;
  }
  return null;
}

const fileInfo = new Map();
function info(file) {
  let hit = fileInfo.get(file);
  if (hit) return hit;
  let src = "";
  try {
    src = readFileSync(file, "utf8");
  } catch {
    /* missing file: no deps */
  }
  const deps = [];
  // Static imports/re-exports only: lazily imported code loads its own strings
  // on demand when it mounts.
  const importRe = /^\s*(import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']/gm;
  let m;
  while ((m = importRe.exec(src))) {
    if (m[2]) continue;
    const r = resolveImport(file, m[3]);
    if (r) deps.push(r);
  }
  const ns = new Set();
  const add = (n) => NAMESPACES.has(n) && ns.add(n);
  for (const q of src.matchAll(/useTranslation\(\s*\[?([^)\]]*)/g))
    for (const s of q[1].matchAll(/["'`]([\w-]+)["'`]/g)) add(s[1]);
  for (const q of src.matchAll(/["'`]([A-Za-z-]+):[\w.-]+/g)) add(q[1]);
  for (const q of src.matchAll(/\bns:\s*\[?([^\]}),]*)/g))
    for (const s of q[1].matchAll(/["'`]([\w-]+)["'`]/g)) add(s[1]);
  for (const q of src.matchAll(/getFixedT\([^)]*?["'`]([\w-]+)["'`]\s*\)/g)) add(q[1]);
  hit = { deps, ns };
  fileInfo.set(file, hit);
  return hit;
}

const closureCache = new Map();
function closure(file) {
  let hit = closureCache.get(file);
  if (hit) return hit;
  const seen = new Set();
  const stack = [file];
  const ns = new Set();
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const i = info(f);
    i.ns.forEach((n) => ns.add(n));
    stack.push(...i.deps);
  }
  closureCache.set(file, ns);
  return ns;
}

// ---- routes from the generated route tree --------------------------------
const tree = readFileSync(join(SRC, "routeTree.gen.ts"), "utf8");
const importFile = new Map(); // import name -> file
for (const m of tree.matchAll(/import \{ Route as (\w+) \} from '(\.\/routes\/[^']+)'/g)) {
  const p = resolveImport(join(SRC, "x.ts"), m[2]);
  if (p) importFile.set(m[1], p);
}
importFile.set("rootRouteImport", join(SRC, "routes/__root.tsx"));
const constToImport = new Map(); // route const -> import name
for (const m of tree.matchAll(/const (\w+) =\s*(\w+)\.update\(/g)) constToImport.set(m[1], m[2]);
constToImport.set("rootRouteImport", "rootRouteImport");

const routes = []; // { fullPath, importName, parentConst }
const declBlock = tree.slice(tree.indexOf("declare module '@tanstack/react-router'"));
for (const m of declBlock.matchAll(
  /\bpath: '([^']*)'\s*fullPath: '([^']*)'\s*preLoaderRoute: typeof (\w+)\s*parentRoute: typeof (\w+)/g,
)) {
  routes.push({ path: m[1], fullPath: m[2], importName: m[3], parentConst: m[4] });
}
if (routes.length < 10)
  throw new Error(`parsed only ${routes.length} routes from routeTree.gen.ts`);
const importToParent = new Map(routes.map((r) => [r.importName, r.parentConst]));

function namespacesFor(importName) {
  const ns = new Set(closure(join(SRC, "routes/__root.tsx")));
  let cur = importName;
  const guard = new Set();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    const file = importFile.get(cur);
    if (file) closure(file).forEach((n) => ns.add(n));
    const parentConst = importToParent.get(cur);
    cur = parentConst ? constToImport.get(parentConst) : null;
  }
  ns.add("common");
  return [...ns].sort();
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function toPattern(fullPath) {
  const parts = fullPath
    .replace(/\/$/, "")
    .split("/")
    .filter(Boolean)
    .map((seg) => {
      if (seg === "$") return "(?:/.*)?";
      if (/^\{-\$\w+\}$/.test(seg)) return "(?:/[^/]+)?";
      const body = seg
        .split(/(\[.\]|\$\w+)/)
        .map((piece) =>
          piece.startsWith("$")
            ? "[^/]+"
            : /^\[.\]$/.test(piece)
              ? escapeRe(piece[1])
              : escapeRe(piece),
        )
        .join("");
      return `/${body}`;
    });
  return `^${parts.join("")}/?$`;
}

const byPattern = new Map();
for (const r of routes) {
  // Pathless layouts have no URL of their own; their children include them.
  if (r.path === "") continue;
  const pattern = toPattern(r.fullPath);
  const ns = namespacesFor(r.importName);
  const prev = byPattern.get(pattern);
  byPattern.set(pattern, prev ? [...new Set([...prev, ...ns])].sort() : ns);
}
const rootNs = namespacesFor("rootRouteImport");

// Dedupe namespace lists into a table so the file stays small.
const lists = [];
const listIndex = new Map();
const entries = [...byPattern.entries()].sort(([a], [b]) => a.localeCompare(b));
const rows = entries.map(([pattern, ns]) => {
  const key = ns.join(",");
  if (!listIndex.has(key)) {
    listIndex.set(key, lists.length);
    lists.push(key);
  }
  return `  [${JSON.stringify(pattern)}, ${listIndex.get(key)}],`;
});

const out = `// AUTO-GENERATED by scripts/i18n-route-namespaces.mjs — do not edit by hand.
// Interface-translation namespaces each route uses (see that script).

/** Namespaces every page needs (root route and its static imports). */
export const ROOT_NAMESPACES: string[] = ${JSON.stringify(rootNs)};

const LISTS: string[] = ${JSON.stringify(lists, null, 2)};

/** [path regex, index into LISTS] */
const ROUTES: Array<[string, number]> = [
${rows.join("\n")}
];

let compiled: Array<[RegExp, number]> | null = null;

/** Namespaces for a URL path: every route pattern it matches, plus the root set. */
export function routeNamespaces(pathname: string): string[] {
  compiled ??= ROUTES.map(([p, i]) => [new RegExp(p), i]);
  const path = pathname.split(/[?#]/)[0] || "/";
  const out = new Set(ROOT_NAMESPACES);
  for (const [re, i] of compiled) {
    if (re.test(path)) for (const ns of LISTS[i].split(",")) out.add(ns);
  }
  return [...out];
}
`;

const check = process.argv.includes("--check");
const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
if (check) {
  if (current !== out) {
    console.error(
      `${relative(ROOT, OUT)} is out of date — run: node scripts/i18n-route-namespaces.mjs`,
    );
    process.exit(1);
  }
  console.log("route namespaces up to date");
} else if (current !== out) {
  writeFileSync(OUT, out);
  console.log(
    `wrote ${relative(ROOT, OUT)}: ${entries.length} route patterns, ${lists.length} namespace sets`,
  );
} else {
  console.log("route namespaces unchanged");
}

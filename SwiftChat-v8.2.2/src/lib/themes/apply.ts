/**
 * Runtime theme application — merge theme tokens + overrides into :root.
 * Called from the White Label / Theme provider once the workspace loads.
 */
export type ThemeTokens = Record<string, string>;

/**
 * Last value written for each custom property. Writing to `style` invalidates
 * style/layout for the whole document, so re-applying an identical token is a
 * wasted repaint — providers re-run on every render and would otherwise touch
 * `:root` continuously.
 */
const applied = new Map<string, string>();
type Layer = "base" | "workspace" | "preview";
/** Later layers win: base accent < live workspace theme < editor preview. */
const LAYER_ORDER: Layer[] = ["base", "workspace", "preview"];
const layers = new Map<Layer, ThemeTokens>();

function syncThemeTokens() {
  if (typeof document === "undefined") return;
  const merged = Object.assign({}, ...LAYER_ORDER.map((l) => layers.get(l) ?? {})) as ThemeTokens;
  const root = document.documentElement;
  for (const name of applied.keys()) {
    if (name in merged) continue;
    root.style.removeProperty(name);
    applied.delete(name);
  }
  for (const [name, value] of Object.entries(merged)) {
    if (applied.get(name) === value) continue;
    root.style.setProperty(name, value);
    applied.set(name, value);
  }
}

/** Workspace branding sits above the base accent tokens, and the Themes
 * editor's live preview above both. Removing a layer restores any value
 * supplied by the layers beneath it. */
export function setThemeTokenLayer(layer: Layer, tokens: ThemeTokens | null) {
  // Clearing before live data arrives (e.g. a StrictMode effect re-run) keeps the snapshot.
  if (layer === "workspace" && !tokens && bootPending) return;
  const normalized: ThemeTokens = {};
  for (const [key, value] of Object.entries(tokens ?? {})) {
    if (!value) continue;
    normalized[key.startsWith("--") ? key : `--${key}`] = String(value);
  }
  if (layer === "base" || tokens) layers.set(layer, normalized);
  else layers.delete(layer);
  syncThemeTokens();
}

export function applyThemeTokens(
  tokens: ThemeTokens | null | undefined,
  overrides?: ThemeTokens | null,
) {
  setThemeTokenLayer("base", { ...(tokens ?? {}), ...(overrides ?? {}) });
}

export function clearThemeTokens(tokens: ThemeTokens | null | undefined) {
  if (typeof document === "undefined" || !tokens) return;
  const base = { ...(layers.get("base") ?? {}) };
  for (const key of Object.keys(tokens)) delete base[key.startsWith("--") ? key : `--${key}`];
  setThemeTokenLayer("base", base);
}

/* ── Design v2 CSS rules (scoped areas, components, utilities) ─────────── */

const CSS_ELEMENT_ID = "theme-design-css";
const cssLayers = new Map<"workspace" | "preview", string>();

function syncThemeCss() {
  if (typeof document === "undefined") return;
  // The editor preview replaces the live rules while it is on, so a rule the
  // edited theme leaves empty does not keep showing the live theme's value.
  const css = cssLayers.has("preview")
    ? (cssLayers.get("preview") ?? "")
    : (cssLayers.get("workspace") ?? "");
  let el = document.getElementById(CSS_ELEMENT_ID);
  if (!css) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("style");
    el.id = CSS_ELEMENT_ID;
    document.head.appendChild(el);
  }
  if (el.textContent !== css) el.textContent = css;
}

/** Rules compiled from a design (design.ts); null removes the layer. */
export function setThemeCssLayer(layer: "workspace" | "preview", css: string | null) {
  if (layer === "workspace" && css == null && bootPending) return;
  if (css == null) cssLayers.delete(layer);
  else cssLayers.set(layer, css);
  syncThemeCss();
}

/* ── First-paint snapshot (no fallback-colour flash on reload) ─────────── */

/**
 * The live theme arrives from two server queries after hydration, so a reload
 * would first paint the built-in fallback colours. The last applied workspace
 * look is kept per mode in localStorage; the bootstrap script in __root.tsx
 * paints it before first render, and this module adopts it as the workspace
 * layer until ThemeApplier replaces it with fresh data.
 */
export const THEME_SNAPSHOT_KEY = "swiftchat:theme-snapshot:v1";
type SnapshotEntry = { tokens: ThemeTokens; css: string };
type Snapshot = Partial<Record<"light" | "dark", SnapshotEntry>>;

function readSnapshot(): Snapshot | null {
  try {
    const raw = window.localStorage.getItem(THEME_SNAPSHOT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Snapshot) : null;
  } catch {
    return null;
  }
}

/** Remember the workspace layer as applied now, for the next first paint. */
export function saveThemeSnapshot(mode: "light" | "dark") {
  if (typeof window === "undefined") return;
  try {
    const next: Snapshot = { ...(readSnapshot() ?? {}) };
    next[mode] = { tokens: layers.get("workspace") ?? {}, css: cssLayers.get("workspace") ?? "" };
    window.localStorage.setItem(THEME_SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the next reload simply shows the fallback first.
  }
}

/** True while the snapshot stands in for the live theme (see releaseBootTheme). */
let bootPending = false;

/** ThemeApplier calls this once live data is in: the snapshot hands over to it. */
export function releaseBootTheme() {
  bootPending = false;
  if (typeof window === "undefined") return;
  const w = window as unknown as { __swiftchatBootSheet?: CSSStyleSheet };
  const boot = w.__swiftchatBootSheet;
  if (boot) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== boot);
    delete w.__swiftchatBootSheet;
  }
}

// Adopt what the bootstrap script already painted, so the base layer (set
// before the workspace theme loads) can't override it with fallback values.
if (typeof document !== "undefined") {
  const mode = document.documentElement.classList.contains("dark") ? "dark" : "light";
  const entry = readSnapshot()?.[mode];
  if (entry && entry.tokens && typeof entry.tokens === "object") {
    layers.set("workspace", entry.tokens);
    for (const [name, value] of Object.entries(entry.tokens)) applied.set(name, value);
    if (entry.css) cssLayers.set("workspace", entry.css);
    bootPending = true;
  }
}

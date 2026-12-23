/**
 * Interface translation (UI i18n).
 *
 * Strings live in `src/locales/<locale>/<namespace>.json`. English is the
 * source language: it is bundled eagerly and every other locale falls back to
 * it key by key, so a missing translation shows English, never a raw key.
 * Other locales are code-split and loaded only when needed.
 *
 * Adding a language = adding a folder under `src/locales/` with the same
 * files and keys as `en/` (plus an entry in LOCALE_NATIVE_NAMES). Nothing
 * else has to change.
 *
 * Which language a request renders in is decided once in the root loader
 * (`resolveUiLanguage`) so the server render and the first client render
 * agree — a mismatch here is a React #418 hydration error.
 */
import i18next, { type i18n as I18nInstance, type Resource, type ResourceLanguage } from "i18next";
import { initReactI18next } from "react-i18next";

export const UI_SOURCE_LOCALE = "en";
export const UI_DEFAULT_NAMESPACE = "common";
/** Cookie holding a member's explicit language choice for this browser. */
export const UI_LANG_COOKIE = "swiftchat_lang";

type Messages = Record<string, unknown>;

const PATH_RE = /locales\/([^/]+)\/([^/]+)\.json$/;

// Every locale, English included, is split per namespace and loaded on demand:
// bundling all English strings eagerly put ~700 KB of JS on every page. The
// root route loads the namespaces the current URL needs
// (route-namespaces.generated.ts); anything else is fetched when a component
// first asks for it.
const localeModules = import.meta.glob<Messages>("../../locales/*/*.json", { import: "default" });

const LOADERS = new Map<string, Map<string, () => Promise<Messages>>>();
for (const [path, load] of Object.entries(localeModules)) {
  const m = PATH_RE.exec(path);
  if (!m) continue;
  const byNs = LOADERS.get(m[1]) ?? new Map<string, () => Promise<Messages>>();
  byNs.set(m[2], load);
  LOADERS.set(m[1], byNs);
}

/** Namespaces defined by the English source files. */
export const UI_NAMESPACES = [...(LOADERS.get(UI_SOURCE_LOCALE)?.keys() ?? [])].sort();

/** Every locale that ships interface translations. */
export const UI_LOCALES: string[] = [
  UI_SOURCE_LOCALE,
  ...[...LOADERS.keys()].filter((l) => l !== UI_SOURCE_LOCALE).sort(),
];

/**
 * Languages translated with AI from Super Admin (Localization → Translate with
 * AI). They have no locale files: their strings live in the database and are
 * fetched per namespace through the loader set with setAiBundleLoader. The
 * value is a version stamp, so a re-translation is not served from cache.
 */
const aiLocaleVersions = new Map<string, string>();
type AiBundleLoader = (locale: string, ns: string) => Promise<Messages | null>;
let aiBundleLoader: AiBundleLoader | null = null;

/** Set once at startup (root route): how to fetch an AI-translated namespace. */
export function setAiBundleLoader(loader: AiBundleLoader) {
  aiBundleLoader = loader;
}

/**
 * Make AI-translated languages available (from the platform runtime config).
 * Adds them to UI_LOCALES so pickers, matching and resolution include them.
 */
export function registerAiLocales(versions: Record<string, string> | null | undefined) {
  for (const [locale, version] of Object.entries(versions ?? {})) {
    if (LOADERS.has(locale)) continue; // a shipped translation always wins
    aiLocaleVersions.set(locale, version);
    if (!UI_LOCALES.includes(locale)) UI_LOCALES.push(locale);
  }
}

/** Is this language served from AI translations rather than locale files? */
export function isAiUiLocale(locale: string): boolean {
  return aiLocaleVersions.has(locale);
}

// Locale files are static, so one cache per isolate/tab is safe to share
// between requests (unlike i18next instances, which hold a language).
const bundlePromises = new Map<string, Promise<Messages | null>>();
const loadedBundles = new Map<string, Messages>();

function loadBundle(locale: string, ns: string): Promise<Messages | null> {
  const aiVersion = aiLocaleVersions.get(locale);
  const key = aiVersion ? `${locale}|${ns}|${aiVersion}` : `${locale}|${ns}`;
  let hit = bundlePromises.get(key);
  if (!hit) {
    const load =
      LOADERS.get(locale)?.get(ns) ??
      (aiVersion && aiBundleLoader && UI_NAMESPACES.includes(ns)
        ? () => aiBundleLoader!(locale, ns).then((m) => m ?? {})
        : undefined);
    hit = load
      ? load().then(
          (messages) => {
            loadedBundles.set(key, messages);
            return messages;
          },
          (error: unknown) => {
            bundlePromises.delete(key); // allow a retry (e.g. a stale chunk after a deploy)
            throw error;
          },
        )
      : Promise.resolve(null);
    bundlePromises.set(key, hit);
  }
  return hit;
}

/**
 * Load the given namespaces for `locale` and for English (the key-by-key
 * fallback). Returns them as i18next resources: `{ en: {...}, [locale]: {...} }`.
 */
export async function loadUiNamespaces(locale: string, namespaces: string[]): Promise<Resource> {
  const locales = locale === UI_SOURCE_LOCALE ? [UI_SOURCE_LOCALE] : [UI_SOURCE_LOCALE, locale];
  const out: Resource = {};
  await Promise.all(
    locales.flatMap((l) =>
      namespaces.map(async (ns) => {
        const messages = await loadBundle(l, ns);
        if (messages) (out[l] ??= {})[ns] = messages;
      }),
    ),
  );
  return out;
}

/** Everything already in this isolate's cache for these locales, as i18next resources. */
function cachedResources(locales: string[]): Resource {
  const out: Resource = {};
  for (const [key, messages] of loadedBundles) {
    const [l, ns, version] = key.split("|") as [string, string, string | undefined];
    if (version && aiLocaleVersions.get(l) !== version) continue;
    if (locales.includes(l)) (out[l] ??= {})[ns] = messages;
  }
  return out;
}

/** i18next backend over the split locale files (for namespaces not preloaded). */
const splitLocaleBackend = {
  type: "backend" as const,
  init() {},
  read(language: string, namespace: string, callback: (err: unknown, data?: Messages) => void) {
    loadBundle(language, namespace).then(
      (messages) => callback(null, messages ?? {}),
      (error: unknown) => callback(error),
    );
  },
};

/** Native display names for language pickers. Add one per new locale folder. */
export const LOCALE_NATIVE_NAMES: Record<string, string> = {
  en: "English",
  "pt-BR": "Português (Brasil)",
  es: "Español",
};

/** A locale added by `npm run i18n:sync -- --add <code>` gets its name from Intl. */
export function localeNativeName(locale: string): string {
  if (LOCALE_NATIVE_NAMES[locale]) return LOCALE_NATIVE_NAMES[locale];
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale);
    return name ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : locale;
  } catch {
    return locale;
  }
}

/**
 * Map any language code (ISO 639-1 from Platform Settings, a profile value,
 * a cookie) onto a shipped UI locale: exact match first, then the same base
 * language (`pt` → `pt-BR`). Returns null when no translation exists.
 */
export function matchUiLocale(code: string | null | undefined): string | null {
  if (!code) return null;
  const wanted = code.trim().replace("_", "-").toLowerCase();
  if (!wanted) return null;
  const exact = UI_LOCALES.find((l) => l.toLowerCase() === wanted);
  if (exact) return exact;
  const base = wanted.split("-")[0];
  return UI_LOCALES.find((l) => l.toLowerCase().split("-")[0] === base) ?? null;
}

/** Platform level (Super Admin → Platform Settings → Localization). */
export type UiLocalization = {
  defaultLanguage?: string | null;
  fallbackLanguage?: string | null;
  allowUserLanguage?: boolean;
  /**
   * Platform "Enabled languages": the one list that decides which languages the
   * app offers. A language is offered once it has an app translation (shipped
   * file or AI translation); es/pt-BR are not offered unless they are enabled.
   */
  enabledLanguages?: string[] | null;
  /** Legacy list, used only when enabledLanguages is missing. Empty = every shipped locale. */
  interfaceLanguages?: string[] | null;
  /** false = workspace language settings are ignored platform-wide. */
  allowWorkspaceLanguage?: boolean;
  /** false = never use the visitor's browser language (Accept-Language). */
  detectBrowserLanguage?: boolean;
};

/** Workspace level (Workspace Settings → General → Language), set by owners/admins. */
export type WorkspaceUiLanguage = {
  /** Language the team sees unless a member picks their own. null = platform default. */
  defaultLanguage?: string | null;
  /** Languages members may pick. Empty or missing = every platform language. */
  languages?: string[] | null;
  /** Members may pick their own language (still limited by the platform switch). */
  allowMemberChoice?: boolean;
};

const uniq = (list: string[]) => [...new Set(list)];

/**
 * Interface languages that may be used: the platform's enabled languages that
 * have an app translation, narrowed by the workspace list. Never empty: when a
 * list would remove everything the default (else English) is used, so a bad
 * setting can't lock users out.
 */
export function availableUiLocales(
  platform?: UiLocalization | null,
  workspaceIn?: WorkspaceUiLanguage | null,
): string[] {
  const workspace = effectiveWorkspace(platform, workspaceIn);
  const matchAll = (codes: string[] | null | undefined, from: string[]) => {
    const wanted = uniq((codes ?? []).map(matchUiLocale).filter((c): c is string => !!c));
    return from.filter((l) => wanted.includes(l));
  };
  const pick = (codes: string[] | null | undefined, from: string[]) => {
    const out = matchAll(codes, from);
    return out.length ? out : from;
  };
  let platformList: string[];
  if (platform?.enabledLanguages?.length) {
    const out = matchAll(platform.enabledLanguages, UI_LOCALES);
    platformList = out.length ? out : [matchUiLocale(platform.defaultLanguage) ?? UI_SOURCE_LOCALE];
  } else {
    platformList = platform?.interfaceLanguages?.length
      ? pick(platform.interfaceLanguages, UI_LOCALES)
      : UI_LOCALES;
  }
  return workspace?.languages?.length ? pick(workspace.languages, platformList) : platformList;
}

/** Workspace settings count only while the platform lets workspaces set their own. */
function effectiveWorkspace(
  platform?: UiLocalization | null,
  workspace?: WorkspaceUiLanguage | null,
): WorkspaceUiLanguage | null {
  return platform?.allowWorkspaceLanguage === false ? null : (workspace ?? null);
}

/** Whether a member may choose a language for themselves (both levels must allow it). */
export function memberMayPickLanguage(
  platform?: UiLocalization | null,
  workspace?: WorkspaceUiLanguage | null,
): boolean {
  const w = effectiveWorkspace(platform, workspace);
  return platform?.allowUserLanguage !== false && w?.allowMemberChoice !== false;
}

/**
 * Browser languages from an Accept-Language header (or navigator.languages
 * joined with commas), most preferred first.
 */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.trim(), q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((x) => x.tag && x.tag !== "*" && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map((x) => x.tag)
    .slice(0, 10);
}

/**
 * The language to render, first match wins, each limited to the allowed set:
 * member's own choice (when allowed) → workspace default → browser language
 * (when detection is on) → platform default → platform fallback → English →
 * the first allowed language.
 */
export function resolveUiLanguage(input: {
  choice?: string | null;
  platform?: UiLocalization | null;
  workspace?: WorkspaceUiLanguage | null;
  /**
   * Set on customer-facing pages: the owning workspace's customer language.
   * Replaces `workspace` (the member policy doesn't apply to visitors).
   */
  customer?: CustomerUiLanguage | null;
  /** Accept-Language header, or navigator.languages joined with commas. */
  browser?: string | null;
}): string {
  const p = input.platform ?? {};
  if (input.customer) return resolveCustomerLanguage(input, p);
  const w = effectiveWorkspace(p, input.workspace) ?? {};
  const allowed = availableUiLocales(p, w);
  const browser = p.detectBrowserLanguage === false ? [] : parseAcceptLanguage(input.browser);
  const candidates = [
    memberMayPickLanguage(p, w) ? input.choice : null,
    w.defaultLanguage,
    ...browser,
    p.defaultLanguage,
    p.fallbackLanguage,
    UI_SOURCE_LOCALE,
  ];
  for (const c of candidates) {
    const match = matchUiLocale(c);
    if (match && allowed.includes(match)) return match;
  }
  return allowed[0] ?? UI_SOURCE_LOCALE;
}

/**
 * Share of English keys a locale has translated (0–1). Loads the locale's
 * files on demand, so only call it where the cost is fine (Super Admin).
 */
export async function uiLocaleCoverage(locale: string): Promise<number> {
  if (locale === UI_SOURCE_LOCALE) return 1;
  const count = (o: unknown): number =>
    o && typeof o === "object"
      ? Object.values(o as Record<string, unknown>).reduce<number>((n, v) => n + count(v), 0)
      : 1;
  const total = count(await loadUiLocale(UI_SOURCE_LOCALE));
  if (!total) return 1;
  const bundle = await loadUiLocale(locale);
  // Plural forms (_many/_few) can push a locale above the English count.
  return Math.min(1, count(bundle) / total);
}

/**
 * The active workspace's language policy, mirrored into a cookie so the
 * server render (root loader) uses it on the first paint.
 */
export const UI_WORKSPACE_LANG_COOKIE = "swiftchat_ws_lang";

export function encodeWorkspaceUiLanguage(w: WorkspaceUiLanguage | null): string | null {
  if (!w) return null;
  const compact = {
    d: w.defaultLanguage || undefined,
    l: w.languages?.length ? w.languages : undefined,
    m: w.allowMemberChoice === false ? 0 : undefined,
  };
  return Object.values(compact).some((v) => v !== undefined) ? JSON.stringify(compact) : null;
}

export function decodeWorkspaceUiLanguage(
  raw: string | null | undefined,
): WorkspaceUiLanguage | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { d?: unknown; l?: unknown; m?: unknown };
    return {
      defaultLanguage: typeof v.d === "string" ? v.d.slice(0, 10) : null,
      languages: Array.isArray(v.l)
        ? v.l.filter((x): x is string => typeof x === "string").slice(0, 20)
        : null,
      allowMemberChoice: v.m !== 0,
    };
  } catch {
    return null;
  }
}

/**
 * Language of a workspace's customer-facing pages (booking, quotes, surveys…).
 * `language` null = follow the visitor's browser; `fallback` is the
 * workspace default, used when the browser language isn't offered.
 */
export type CustomerUiLanguage = { language?: string | null; fallback?: string | null };

/** Paths of customer-facing pages that belong to one workspace. */
export const CUSTOMER_PAGE_PATH =
  /^\/(book|pay|q|s|store|v|unsubscribe|invite|call|client)(\/|$|\.|\?)/;

export function customerUiLanguageFromPreferences(
  preferences: Record<string, unknown> | null | undefined,
): CustomerUiLanguage {
  const raw = preferences?.["localization"];
  const l = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    language: typeof l.customerLanguage === "string" ? l.customerLanguage : null,
    fallback: typeof l.defaultLanguage === "string" ? l.defaultLanguage : null,
  };
}

function resolveCustomerLanguage(
  input: { choice?: string | null; customer?: CustomerUiLanguage | null; browser?: string | null },
  p: UiLocalization,
): string {
  // Visitors may pick from what the platform offers; workspace member lists don't apply.
  const allowed = availableUiLocales(p, null);
  const c = p.allowWorkspaceLanguage === false ? {} : (input.customer ?? {});
  const browser = p.detectBrowserLanguage === false ? [] : parseAcceptLanguage(input.browser);
  const candidates = [
    p.allowUserLanguage === false ? null : input.choice,
    c.language,
    ...browser,
    c.fallback,
    p.defaultLanguage,
    p.fallbackLanguage,
    UI_SOURCE_LOCALE,
  ];
  for (const code of candidates) {
    const match = matchUiLocale(code);
    if (match && allowed.includes(match)) return match;
  }
  return allowed[0] ?? UI_SOURCE_LOCALE;
}

/** Read the workspace language policy from a workspace's `preferences` JSON. */
export function workspaceUiLanguageFromPreferences(
  preferences: Record<string, unknown> | null | undefined,
): WorkspaceUiLanguage | null {
  const raw = preferences?.["localization"];
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  return {
    defaultLanguage: typeof l.defaultLanguage === "string" ? l.defaultLanguage : null,
    languages: Array.isArray(l.languages)
      ? l.languages.filter((x): x is string => typeof x === "string")
      : null,
    allowMemberChoice: l.allowMemberChoice !== false,
  };
}

/** Load every namespace of one locale (only that locale, no English fallback). */
export async function loadUiLocale(locale: string): Promise<ResourceLanguage> {
  const namespaces = isAiUiLocale(locale)
    ? UI_NAMESPACES
    : [...(LOADERS.get(locale)?.keys() ?? [])];
  const loaded = await Promise.all(
    namespaces.map(async (ns) => [ns, await loadBundle(locale, ns)] as const),
  );
  return Object.fromEntries(loaded.filter(([, m]) => m)) as ResourceLanguage;
}

const DEV_I18N_KEY = "__swiftchatDevI18nInstances";

function getDevI18nInstances(): Set<I18nInstance> | null {
  if (!import.meta.hot || typeof window === "undefined") return null;
  const g = globalThis as Record<string, unknown>;
  let set = g[DEV_I18N_KEY] as Set<I18nInstance> | undefined;
  if (!set) {
    set = new Set<I18nInstance>();
    g[DEV_I18N_KEY] = set;
  }
  return set;
}

function addResources(instance: I18nInstance, resources: Resource | undefined) {
  if (!resources) return;
  for (const [lng, byNs] of Object.entries(resources)) {
    for (const [ns, values] of Object.entries(byNs ?? {})) {
      if (!instance.hasResourceBundle(lng, ns))
        instance.addResourceBundle(lng, ns, values, true, true);
    }
  }
}

/** The browser's live instance, so route preloads can add namespaces to it. */
let clientInstance: I18nInstance | null = null;

/**
 * A fresh i18next instance per render tree. Never share one instance across
 * server requests: two visitors with different languages would race.
 *
 * `resources` are the namespaces the root loader preloaded for this URL. On
 * the server every namespace is already cached, so a server render never
 * misses a string; in the browser a namespace that wasn't preloaded makes
 * `useTranslation` suspend until it arrives (during hydration React keeps the
 * server HTML meanwhile), so a raw key is never shown.
 */
export function createUiI18n(locale: string, resources: Resource): I18nInstance {
  const isServer = typeof window === "undefined";
  const locales = locale === UI_SOURCE_LOCALE ? [UI_SOURCE_LOCALE] : [UI_SOURCE_LOCALE, locale];
  const merged: Resource = cachedResources(locales);
  for (const [lng, byNs] of Object.entries(resources ?? {})) {
    merged[lng] = { ...(merged[lng] ?? {}), ...(byNs ?? {}) };
  }
  const instance = i18next.createInstance();
  void instance
    .use(splitLocaleBackend)
    .use(initReactI18next)
    .init({
      lng: locale,
      fallbackLng: UI_SOURCE_LOCALE,
      supportedLngs: UI_LOCALES,
      ns: Object.keys(merged[UI_SOURCE_LOCALE] ?? {}),
      defaultNS: UI_DEFAULT_NAMESPACE,
      resources: merged,
      partialBundledLanguages: true,
      initAsync: false,
      interpolation: { escapeValue: false },
      returnNull: false,
      react: { useSuspense: !isServer },
    });
  if (!isServer) clientInstance = instance;
  const devInstances = getDevI18nInstances();
  if (devInstances) devInstances.add(instance);
  return instance;
}

/** Switch a live instance to another locale; namespaces in use are loaded for it. */
export async function switchUiLocale(instance: I18nInstance, locale: string, resources?: Resource) {
  addResources(instance, resources);
  if (instance.language !== locale) {
    const inUse = Object.keys(instance.store.data[UI_SOURCE_LOCALE] ?? {});
    addResources(instance, await loadUiNamespaces(locale, inUse));
    await instance.changeLanguage(locale);
  }
}

/**
 * Browser only: load the namespaces a URL needs before its route renders, so
 * client navigations don't suspend. Called from the root `beforeLoad`, which
 * also runs for hover/intent preloads.
 */
export async function preloadUiNamespaces(namespaces: string[]) {
  if (typeof window === "undefined") return;
  const instance = clientInstance;
  const locale = instance?.language || UI_SOURCE_LOCALE;
  const resources = await loadUiNamespaces(locale, namespaces).catch(() => undefined);
  if (instance && resources) addResources(instance, resources);
}

if (import.meta.hot) {
  import.meta.hot.accept();
  const devInstances = getDevI18nInstances();
  if (devInstances && devInstances.size > 0) {
    for (const inst of devInstances) {
      void (async () => {
        const lang = inst.language || UI_SOURCE_LOCALE;
        const inUse = Object.keys(inst.store.data[UI_SOURCE_LOCALE] ?? {});
        const fresh = await loadUiNamespaces(lang, inUse);
        for (const [lng, byNs] of Object.entries(fresh)) {
          for (const [ns, values] of Object.entries(byNs ?? {})) {
            inst.addResourceBundle(lng, ns, values, true, true);
          }
        }
        inst.emit("languageChanged", lang);
      })();
    }
  }
}

export function readUiLangCookieFromDocument(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${UI_LANG_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Remember a member's choice in this browser (read by the server on SSR). */
export function writeUiLangCookie(locale: string | null) {
  if (typeof document === "undefined") return;
  const secure =
    typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = locale
    ? `${UI_LANG_COOKIE}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
    : `${UI_LANG_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

export function readWorkspaceLangCookieFromDocument(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${UI_WORKSPACE_LANG_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Mirror the active workspace's language policy for the server render. */
export function writeWorkspaceLangCookie(value: string | null) {
  if (typeof document === "undefined") return;
  const secure =
    typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = value
    ? `${UI_WORKSPACE_LANG_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
    : `${UI_WORKSPACE_LANG_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

/** Text direction for a locale. */
export function uiLocaleDir(locale: string): "rtl" | "ltr" {
  const base = locale.split("-")[0];
  return ["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ku"].includes(base)
    ? "rtl"
    : "ltr";
}

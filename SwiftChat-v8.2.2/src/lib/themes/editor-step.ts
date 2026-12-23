/**
 * Pure helpers for persisting and resolving the Theme Editor's active Visual
 * design section and light/dark/system mode across reloads and route updates.
 */

export const DESIGN_SECTION_KEYS = [
  "general",
  "palette",
  "text",
  "borders",
  "background",
  "contrast",
  "body",
  "heading",
  "mono",
  "links",
  "sidebar",
  "header",
  "content",
  "footer",
  "announcement",
  "cards",
  "buttons",
  "tabs",
  "dropdowns",
  "selects",
  "inbox",
  "radius",
  "shadows",
  "overlays",
  "behaviour",
  "extras",
  "preview",
] as const;

export type DesignSectionKey = (typeof DESIGN_SECTION_KEYS)[number];

export const EDITOR_MODES = ["light", "dark", "system"] as const;

export type EditorMode = (typeof EDITOR_MODES)[number];

export type ThemeEditorStep = {
  section?: DesignSectionKey;
  mode?: EditorMode;
};

export function isDesignSectionKey(value: unknown): value is DesignSectionKey {
  return typeof value === "string" && (DESIGN_SECTION_KEYS as readonly string[]).includes(value);
}

export function isEditorMode(value: unknown): value is EditorMode {
  return typeof value === "string" && (EDITOR_MODES as readonly string[]).includes(value);
}

export function themeEditorStepKey(themeId: string, from?: string): string {
  return `swiftchat:theme-editor-step:${themeId === "new" ? `new:${from ?? ""}` : themeId}`;
}

function defaultSessionStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function readStoredThemeEditorStep(
  storageKey: string,
  storage: Pick<Storage, "getItem"> | null | undefined = defaultSessionStorage(),
): ThemeEditorStep {
  if (!storage) return {};
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as Record<string, unknown>;
    const step: ThemeEditorStep = {};
    if (isDesignSectionKey(record.section)) step.section = record.section;
    if (isEditorMode(record.mode)) step.mode = record.mode;
    return step;
  } catch {
    return {};
  }
}

export function writeStoredThemeEditorStep(
  storageKey: string,
  step: ThemeEditorStep,
  storage: Pick<Storage, "setItem"> | null | undefined = defaultSessionStorage(),
): void {
  if (!storage) return;
  const payload: ThemeEditorStep = {};
  if (isDesignSectionKey(step.section)) payload.section = step.section;
  if (isEditorMode(step.mode)) payload.mode = step.mode;
  try {
    storage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-browsing access errors.
  }
}

export function resolveInitialThemeEditorStep(opts: {
  urlSection?: unknown;
  urlMode?: unknown;
  stored?: ThemeEditorStep | null;
}): { section: DesignSectionKey; mode: EditorMode } {
  const section: DesignSectionKey = isDesignSectionKey(opts.urlSection)
    ? opts.urlSection
    : isDesignSectionKey(opts.stored?.section)
      ? opts.stored.section
      : "general";
  const mode: EditorMode = isEditorMode(opts.urlMode)
    ? opts.urlMode
    : isEditorMode(opts.stored?.mode)
      ? opts.stored.mode
      : "light";
  return { section, mode };
}

export function buildThemeEditorSearch<T extends Record<string, unknown>>(
  prev: T,
  next: { section: DesignSectionKey; mode: EditorMode },
): T & { section?: DesignSectionKey; mode?: EditorMode } {
  const copy = { ...prev } as T & { section?: DesignSectionKey; mode?: EditorMode };
  if (next.section !== "general") copy.section = next.section;
  else delete copy.section;
  if (next.mode !== "light") copy.mode = next.mode;
  else delete copy.mode;
  return copy;
}

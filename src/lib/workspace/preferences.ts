/**
 * The schema for `workspaces.preferences`.
 *
 * That column is a loose `jsonb` blob with several independent readers and
 * writers (the workspace preferences form, the workflow resume behaviour
 * toggle, …). Two writers merging their own copy of the blob is a lost-update
 * race waiting to happen, and an untyped reader is how a typo silently becomes
 * "setting ignored". This module is the single place that defines the shape,
 * validates it, and merges patches into it.
 *
 * Rules of the road:
 *   - Unknown keys are PRESERVED on merge. A feature that predates this schema
 *     keeps working, and a feature added later by another team is not deleted
 *     by an unrelated save.
 *   - Reads never throw: an invalid blob resolves to the documented defaults.
 *   - Writes go through `withPreference`/`mergePreferences`, never a spread of
 *     the whole form, so a stale form cannot resurrect a removed key.
 *
 * Pure and dependency-free (zod only), so both the client form and server code
 * import it.
 */
import { z } from "zod";

/** Known preference keys and their accepted values. */
export const workspacePreferencesSchema = z
  .object({
    /** Landing page after sign-in. */
    default_view: z.enum(["dashboard", "inbox", "contacts", "deals"]).optional(),
    /** Table/form density. */
    density: z.enum(["comfortable", "compact"]).optional(),
    /** First day of the week. */
    week_start: z.enum(["monday", "sunday"]).optional(),
    /**
     * Whether a WhatsApp reply that resumes a parked workflow also lets the
     * chatbot answer. Default `true`: the workflow owns the reply, so the
     * customer gets one answer instead of two.
     */
    automation_resume_suppresses_chatbot: z.boolean().optional(),
  })
  // Preserve keys this schema does not know about.
  .passthrough();

export type WorkspacePreferences = z.infer<typeof workspacePreferencesSchema>;

/** Typed defaults. Anything absent falls back to these. */
export const WORKSPACE_PREFERENCE_DEFAULTS = {
  automation_resume_suppresses_chatbot: true,
} as const;

/**
 * Parses a raw `workspaces.preferences` value.
 *
 * Invalid *individual* keys are dropped rather than failing the whole object:
 * one bad value should not blank out every other setting. Unknown keys survive.
 */
export function parseWorkspacePreferences(raw: unknown): WorkspacePreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result = workspacePreferencesSchema.safeParse(raw);
  if (result.success) return result.data;

  // Recover key by key.
  const recovered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const single = workspacePreferencesSchema.safeParse({ [key]: value });
    if (single.success) recovered[key] = value;
    // An unparsable known key is dropped; an unknown key would have parsed, so
    // reaching here means the value itself is invalid.
  }
  return recovered as WorkspacePreferences;
}

/**
 * Applies a patch to the stored blob, preserving keys the schema does not
 * model and validating the keys it does.
 */
export function mergePreferences(
  raw: unknown,
  patch: Partial<WorkspacePreferences>,
): WorkspacePreferences {
  const base = parseWorkspacePreferences(raw);
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const single = workspacePreferencesSchema.safeParse({ [key]: value });
    if (!single.success) {
      throw new Error(`Invalid workspace preference "${key}"`);
    }
    clean[key] = value;
  }
  return { ...base, ...clean } as WorkspacePreferences;
}

/** Boolean preference with its documented default applied. */
export function resolvePreference<K extends keyof typeof WORKSPACE_PREFERENCE_DEFAULTS>(
  prefs: WorkspacePreferences,
  key: K,
): (typeof WORKSPACE_PREFERENCE_DEFAULTS)[K] {
  const value = prefs[key];
  return (typeof value === typeof WORKSPACE_PREFERENCE_DEFAULTS[key]
    ? value
    : WORKSPACE_PREFERENCE_DEFAULTS[key]) as (typeof WORKSPACE_PREFERENCE_DEFAULTS)[K];
}

/** Whether a resumed workflow suppresses the chatbot for that inbound message. */
export function suppressesChatbotOnResume(prefs: unknown): boolean {
  return resolvePreference(parseWorkspacePreferences(prefs), "automation_resume_suppresses_chatbot");
}

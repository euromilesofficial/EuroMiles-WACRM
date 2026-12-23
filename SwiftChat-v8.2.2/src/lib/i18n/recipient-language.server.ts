/**
 * Server-side translation for messages the app sends on its own (reminders,
 * booking notifications). Server-only.
 *
 * The recipient's language follows the same rules as the interface:
 *   member  → their profile language (if they may pick) → workspace default → platform default
 *   customer → workspace default → platform default
 * Strings live in the `emails` namespace (`src/locales/<locale>/emails.json`)
 * and are translated by `npm run i18n:sync` like every other namespace.
 */
import type { TFunction } from "i18next";
import { sbAny } from "@/lib/supabase/untyped";
import {
  createUiI18n,
  loadUiNamespaces,
  resolveUiLanguage,
  workspaceUiLanguageFromPreferences,
  type UiLocalization,
  type WorkspaceUiLanguage,
} from "./ui";

const tByLang = new Map<string, Promise<TFunction<"emails">>>();

/** A `t` fixed to one language and the `emails` namespace. Cached per language for the life of the server. */
export function serverT(lang: string): Promise<TFunction<"emails">> {
  let cached = tByLang.get(lang);
  if (!cached) {
    cached = loadUiNamespaces(lang, ["emails"]).then((resources) =>
      createUiI18n(lang, resources).getFixedT(lang, "emails"),
    );
    cached.catch(() => tByLang.delete(lang));
    tByLang.set(lang, cached);
  }
  return cached;
}

const PLATFORM_TTL_MS = 60_000;
let platformCache: { at: number; value: UiLocalization } | null = null;

/** Platform Settings → Localization, as the language resolver needs it. */
export async function platformUiLocalization(admin: unknown): Promise<UiLocalization> {
  if (platformCache && Date.now() - platformCache.at < PLATFORM_TTL_MS) return platformCache.value;
  const { data } = await sbAny(admin)
    .from("settings")
    .select("value")
    .eq("scope", "platform")
    .eq("key", "localization");
  const l: Record<string, unknown> = Object.assign(
    {},
    ...((data ?? []) as Array<{ value: Record<string, unknown> | null }>).map((r) => r.value ?? {}),
  );
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const value: UiLocalization = {
    defaultLanguage: str(l.default_language),
    fallbackLanguage: str(l.fallback_language),
    allowUserLanguage: l.allow_user_language !== false,
    enabledLanguages: Array.isArray(l.enabled_languages)
      ? l.enabled_languages.filter((x): x is string => typeof x === "string")
      : [],
    interfaceLanguages: Array.isArray(l.interface_languages)
      ? l.interface_languages.filter((x): x is string => typeof x === "string")
      : [],
    allowWorkspaceLanguage: l.allow_workspace_language !== false,
    // There is no browser behind a server-sent message.
    detectBrowserLanguage: false,
  };
  platformCache = { at: Date.now(), value };
  return value;
}

/**
 * Resolves recipient languages for a batch: one query per table, then a sync
 * lookup per message. Pass `userId: null` for customers.
 */
export async function createRecipientLanguageResolver(
  admin: unknown,
  { workspaceIds, userIds }: { workspaceIds: string[]; userIds: string[] },
): Promise<(workspaceId: string | null, userId: string | null) => string> {
  const db = sbAny(admin);
  const [platform, workspaces, profiles] = await Promise.all([
    platformUiLocalization(admin),
    workspaceIds.length
      ? db.from("workspaces").select("id,preferences").in("id", workspaceIds)
      : Promise.resolve({ data: [] }),
    userIds.length
      ? db.from("profiles").select("id,language").in("id", userIds)
      : Promise.resolve({ data: [] }),
  ]);
  const wsLang = new Map<string, WorkspaceUiLanguage | null>(
    (
      (workspaces.data ?? []) as Array<{ id: string; preferences: Record<string, unknown> | null }>
    ).map((w) => [w.id, workspaceUiLanguageFromPreferences(w.preferences)]),
  );
  const userLang = new Map<string, string | null>(
    ((profiles.data ?? []) as Array<{ id: string; language: string | null }>).map((p) => [
      p.id,
      p.language,
    ]),
  );
  return (workspaceId, userId) =>
    resolveUiLanguage({
      choice: userId ? (userLang.get(userId) ?? null) : null,
      platform,
      workspace: workspaceId ? (wsLang.get(workspaceId) ?? null) : null,
    });
}

/** One-off: the language for a single recipient. */
export async function recipientLanguage(
  admin: unknown,
  { workspaceId, userId }: { workspaceId: string | null; userId: string | null },
): Promise<string> {
  const resolve = await createRecipientLanguageResolver(admin, {
    workspaceIds: workspaceId ? [workspaceId] : [],
    userIds: userId ? [userId] : [],
  });
  return resolve(workspaceId, userId);
}

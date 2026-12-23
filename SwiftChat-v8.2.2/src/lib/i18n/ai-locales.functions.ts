/**
 * AI translation of the app interface into any language, from Super Admin.
 *
 * Shipped languages live in src/locales/<code>/*.json. Any other language a
 * platform owner needs (Bangla, Chinese, …) is translated here with the
 * platform AI key and stored in public.settings (scope "platform"):
 *
 *   ui_locale.<code>.<namespace>  → the translated messages of one namespace
 *   ui_ai_locales                 → { ready: { <code>: <version> } }
 *
 * The translation runs in small batches (one server call each) so a request
 * stays short and progress survives a closed tab: every call translates the
 * next missing keys of one namespace and saves them. `publishAiLocale` marks
 * the language ready once every namespace is complete; from then on the
 * platform runtime config lists it and the app offers it like a shipped one
 * (src/lib/i18n/ui.ts registerAiLocales / setAiBundleLoader).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { UI_NAMESPACES, UI_SOURCE_LOCALE, loadUiNamespaces } from "@/lib/i18n/ui";

type Flat = Record<string, string>;
type Messages = Record<string, unknown>;

const LOCALE_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
const READY_KEY = "ui_ai_locales";
const bundleKey = (locale: string, ns: string) => `ui_locale.${locale}.${ns}`;
/** Strings per AI call: big enough to be quick, small enough to stay reliable. */
const BATCH = 80;
const DO_NOT_TRANSLATE = ["WhatsApp", "Instagram", "Messenger", "Telegram", "Stripe", "Gemini"];

const localeSchema = z.string().regex(LOCALE_RE);
const nsSchema = z.string().refine((ns) => UI_NAMESPACES.includes(ns), "Unknown namespace");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function admin(): Promise<any> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  return supabaseAdmin;
}

async function requireSuperAdmin(context: { supabase: unknown; userId: string }) {
  const { assertSuperAdmin } = await import("@/lib/admin/platform-guard.server");
  await assertSuperAdmin(context.supabase, context.userId);
}

async function readSetting(key: string): Promise<{ id: string; value: unknown } | null> {
  const db = await admin();
  const { data, error } = await db
    .from("settings")
    .select("id, value")
    .eq("scope", "platform")
    .eq("key", key)
    .is("organization_id", null)
    .is("workspace_id", null)
    .is("user_id", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

async function writeSetting(key: string, value: unknown): Promise<void> {
  const db = await admin();
  const existing = await readSetting(key);
  if (existing) {
    const { error } = await db
      .from("settings")
      .update({ value, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await db.from("settings").insert({ scope: "platform", key, value });
  if (error) throw new Error(error.message);
}

async function deleteSetting(key: string): Promise<void> {
  const db = await admin();
  const { error } = await db
    .from("settings")
    .delete()
    .eq("scope", "platform")
    .eq("key", key)
    .is("organization_id", null)
    .is("workspace_id", null)
    .is("user_id", null);
  if (error) throw new Error(error.message);
}

function flatten(obj: unknown, prefix = "", out: Flat = {}): Flat {
  for (const [k, v] of Object.entries((obj ?? {}) as Messages)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else if (typeof v === "string") out[key] = v;
  }
  return out;
}

function unflatten(flat: Flat): Messages {
  const out: Messages = {};
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split(".");
    let node = out;
    for (const p of parts.slice(0, -1)) {
      if (!node[p] || typeof node[p] !== "object") node[p] = {};
      node = node[p] as Messages;
    }
    node[parts[parts.length - 1]] = value;
  }
  return out;
}

const PLURAL_RE = /^(.*)_(zero|one|two|few|many|other)$/;

/**
 * Keys the language needs, with the English text each comes from. Plurals
 * follow the target language's own categories, sourced from English `_other`.
 */
function requiredKeys(
  source: Flat,
  locale: string,
): Map<string, { text: string; plural?: string }> {
  let categories: string[] = ["one", "other"];
  try {
    categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  } catch {
    /* unknown locale: keep English categories */
  }
  const required = new Map<string, { text: string; plural?: string }>();
  const bases = new Map<string, Record<string, string>>();
  for (const [key, text] of Object.entries(source)) {
    const m = PLURAL_RE.exec(key);
    if (m && source[`${m[1]}_other`] !== undefined) {
      const forms = bases.get(m[1]) ?? {};
      forms[m[2]] = text;
      bases.set(m[1], forms);
    } else required.set(key, { text });
  }
  for (const [base, forms] of bases)
    for (const cat of categories)
      required.set(`${base}_${cat}`, { text: forms[cat] ?? forms.other, plural: cat });
  return required;
}

const tokens = (text: string) =>
  [...text.matchAll(/\{\{\s*[\w.]+\s*\}\}|<\/?[\w-]+\s*\/?>/g)]
    .map((m) => m[0].replace(/\s/g, ""))
    .sort()
    .join("|");

function languageName(locale: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

async function englishFlat(ns: string): Promise<Flat> {
  const res = await loadUiNamespaces(UI_SOURCE_LOCALE, [ns]);
  return flatten(res[UI_SOURCE_LOCALE]?.[ns]);
}

async function storedFlat(locale: string, ns: string): Promise<Flat> {
  const row = await readSetting(bundleKey(locale, ns));
  return flatten(row?.value);
}

/** One AI call: translate the items, keep only answers whose placeholders/tags match. */
async function translateItems(
  locale: string,
  items: Array<{ key: string; text: string; plural?: string }>,
): Promise<Flat> {
  const { GEMINI_CHAT_URL, geminiChatModel, requireGeminiApiKey } =
    await import("@/lib/ai/gemini.server");
  const system = [
    `You translate user-interface strings of a business CRM web app from English into ${languageName(locale)} (${locale}).`,
    "Use natural, concise wording a native speaker expects in software.",
    "Rules:",
    "- Keep every {{placeholder}} exactly as written (do not translate what is inside the braces).",
    "- Keep every <tag> and </tag> exactly; translate only the text between them.",
    `- Never translate these names: ${DO_NOT_TRANSLATE.join(", ")}.`,
    "- Keep the same punctuation style. No added quotes.",
    "- Items with a pluralForm are the text for that plural category of {{count}}.",
    'Reply with only a JSON object mapping each id to its translation: {"<id>": "<translation>"}.',
  ].join("\n");
  const payload = Object.fromEntries(
    items.map((it, i) => [
      String(i),
      it.plural ? { text: it.text, pluralForm: it.plural } : { text: it.text },
    ]),
  );
  const res = await fetch(GEMINI_CHAT_URL, {
    signal: AbortSignal.timeout(90_000),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${requireGeminiApiKey()}`,
    },
    body: JSON.stringify({
      model: geminiChatModel(process.env.I18N_MODEL ?? null),
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify({ translate: payload }) },
      ],
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`AI translation failed (${res.status}): ${detail}`);
  }
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content ?? "{}";
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return {};
  }
  if (parsed && typeof parsed.translate === "object" && parsed.translate)
    parsed = parsed.translate as Record<string, unknown>;
  const out: Flat = {};
  items.forEach((it, i) => {
    const raw = parsed[String(i)];
    const v =
      typeof raw === "string"
        ? raw
        : raw && typeof raw === "object"
          ? ((raw as { translation?: string }).translation ?? null)
          : null;
    if (typeof v === "string" && v.trim() && tokens(v) === tokens(it.text)) out[it.key] = v;
  });
  return out;
}

/* -------------------------------------------------------------------------- */
/* Public read: one AI-translated namespace (used by the app's i18n loader).  */
/* -------------------------------------------------------------------------- */

export const getAiUiBundle = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ locale: localeSchema, ns: nsSchema }).parse(d))
  .handler(async ({ data }): Promise<Json | null> => {
    if (data.locale === UI_SOURCE_LOCALE) return null;
    const row = await readSetting(bundleKey(data.locale, data.ns)).catch(() => null);
    return (row?.value as Json | null) ?? null;
  });

/** Ready AI languages → version stamp (read by the platform runtime config). */
export async function readAiLocaleVersions(): Promise<Record<string, string>> {
  const row = await readSetting(READY_KEY).catch(() => null);
  const ready = (row?.value as { ready?: Record<string, string> } | null)?.ready;
  return ready && typeof ready === "object" ? { ...ready } : {};
}

/* -------------------------------------------------------------------------- */
/* Super Admin: status, translate a batch, publish, remove                    */
/* -------------------------------------------------------------------------- */

export type AiLocaleStatus = {
  locale: string;
  ready: boolean;
  total: number;
  translated: number;
  namespaces: Array<{ ns: string; total: number; translated: number }>;
};

export const getAiLocaleStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ locale: localeSchema }).parse(d))
  .handler(async ({ data, context }): Promise<AiLocaleStatus> => {
    await requireSuperAdmin(context);
    const ready = await readAiLocaleVersions();
    const namespaces = await Promise.all(
      UI_NAMESPACES.map(async (ns) => {
        const [source, stored] = await Promise.all([englishFlat(ns), storedFlat(data.locale, ns)]);
        const required = requiredKeys(source, data.locale);
        let translated = 0;
        for (const key of required.keys()) if (stored[key] !== undefined) translated += 1;
        return { ns, total: required.size, translated };
      }),
    );
    return {
      locale: data.locale,
      ready: Boolean(ready[data.locale]),
      total: namespaces.reduce((n, x) => n + x.total, 0),
      translated: namespaces.reduce((n, x) => n + x.translated, 0),
      namespaces,
    };
  });

export const translateUiBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ locale: localeSchema, ns: nsSchema, dryRun: z.boolean().optional() }).parse(d),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ns: string; translated: number; remaining: number; sample?: Flat }> => {
      await requireSuperAdmin(context);
      if (data.locale === UI_SOURCE_LOCALE) throw new Error("English is the source language.");
      const [source, stored] = await Promise.all([
        englishFlat(data.ns),
        data.dryRun ? Promise.resolve({} as Flat) : storedFlat(data.locale, data.ns),
      ]);
      const required = requiredKeys(source, data.locale);
      const missing = [...required.entries()]
        .filter(([key]) => stored[key] === undefined)
        .map(([key, v]) => ({ key, ...v }));
      const batch = missing.slice(0, data.dryRun ? 5 : BATCH);
      if (batch.length === 0) return { ns: data.ns, translated: 0, remaining: 0 };

      const result = await translateItems(data.locale, batch);
      // A string the AI could not translate safely (placeholders changed) is
      // retried once on its own; if it still fails it keeps the English text,
      // so the run always finishes and nothing shows a raw key.
      for (const it of batch.filter((b) => result[b.key] === undefined)) {
        const retry = await translateItems(data.locale, [it]).catch(() => ({}) as Flat);
        result[it.key] = retry[it.key] ?? it.text;
      }
      if (data.dryRun)
        return { ns: data.ns, translated: batch.length, remaining: missing.length, sample: result };

      await writeSetting(bundleKey(data.locale, data.ns), unflatten({ ...stored, ...result }));
      return {
        ns: data.ns,
        translated: batch.length,
        remaining: Math.max(0, missing.length - batch.length),
      };
    },
  );

export const publishAiLocale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ locale: localeSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; missing: number }> => {
    await requireSuperAdmin(context);
    let missing = 0;
    for (const ns of UI_NAMESPACES) {
      const [source, stored] = await Promise.all([englishFlat(ns), storedFlat(data.locale, ns)]);
      for (const key of requiredKeys(source, data.locale).keys())
        if (stored[key] === undefined) missing += 1;
    }
    if (missing > 0) return { ok: false, missing };
    const ready = await readAiLocaleVersions();
    ready[data.locale] = new Date().toISOString();
    await writeSetting(READY_KEY, { ready });
    return { ok: true, missing: 0 };
  });

export const removeAiLocale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ locale: localeSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    await requireSuperAdmin(context);
    const ready = await readAiLocaleVersions();
    delete ready[data.locale];
    await writeSetting(READY_KEY, { ready });
    for (const ns of UI_NAMESPACES) await deleteSetting(bundleKey(data.locale, ns));
    return { ok: true };
  });

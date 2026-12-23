#!/usr/bin/env node
/**
 * AI auto-translation for the interface strings.
 *
 * English (`src/locales/en/*.json`) is the only file people edit by hand. This
 * script keeps every other locale folder in step with it:
 *
 *   - missing key (new feature added English text)      -> AI translates it
 *   - stale key   (the English text changed since then) -> AI re-translates it
 *   - orphan key  (removed from English)                 -> deleted
 *   - unchanged key                                      -> left alone, so a
 *     human correction of an AI translation is never overwritten
 *
 * "Stale" is detected with `src/locales/i18n-lock.json`, which records a hash
 * of the English text each translation was made from. Translations that exist
 * before the lock knows about them are adopted as-is (treated as reviewed).
 *
 * Usage
 *   npm run i18n:sync                       translate what's missing/stale in every locale
 *   npm run i18n:sync -- --locale pt-BR     only one locale
 *   npm run i18n:sync -- --add es           create a new language and translate everything
 *   npm run i18n:sync -- --dry-run          show what would be translated, no API calls
 *   npm run i18n:sync -- --force            re-translate everything (overwrites reviewed text)
 *   npm run i18n:check                      report only; exit 1 when anything is out of date (CI)
 *
 * Needs GEMINI_API_KEY (read from the environment or `.env`), the same key the
 * app's AI features use. Model: I18N_MODEL, default the app's default Gemini model.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

// The app's own Gemini module (endpoint, default model, key lookup), so this
// script follows whatever the app is configured to use.
const { GEMINI_CHAT_URL, GEMINI_DEFAULT_CHAT_MODEL, geminiChatModel, requireGeminiApiKey } =
  await createJiti(import.meta.url).import("../src/lib/ai/gemini.server.ts");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES_DIR = join(ROOT, "src", "locales");
const LOCK_FILE = join(LOCALES_DIR, "i18n-lock.json");
const SOURCE = "en";

// Same key the app uses; never printed.
if (!process.env.GEMINI_API_KEY && existsSync(join(ROOT, ".env"))) {
  try {
    process.loadEnvFile(join(ROOT, ".env"));
  } catch {
    /* unreadable .env: requireGeminiApiKey() reports the missing key */
  }
}
// Strings per API request. Bigger batches mean fewer requests, which matters
// under a requests-per-minute quota (`--batch 100`). Bad items are retried in batches of 10.
const batchArg = process.argv.indexOf("--batch");
const BATCH_SIZE = batchArg > 0 ? Math.max(10, Number(process.argv[batchArg + 1]) || 60) : 60;

/** Never translated: product and channel names. */
const DO_NOT_TRANSLATE = [
  "WACRM",
  "WhatsApp",
  "Instagram",
  "Messenger",
  "Facebook",
  "Telegram",
  "LINE",
  "Google",
  "Apple",
  "Gemini",
  "Stripe",
  "API",
  "CSV",
];

/** Per-language tone notes. Anything not listed gets the generic instruction. */
const STYLE = {
  "pt-BR": "Brazilian Portuguese. Address the user as 'você'. Short, natural UI wording.",
  es: "Neutral Latin American Spanish. Address the user as 'tú'. Short, natural UI wording.",
};

// ---------- args ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const CHECK = flag("check");
const DRY = flag("dry-run") || CHECK;
const FORCE = flag("force");
const ONLY = option("locale");
const ADD = option("add");

// ---------- helpers ----------
const readJson = (file, fallback) =>
  existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
const hash = (text) => createHash("sha1").update(text).digest("hex").slice(0, 12);

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else if (typeof v === "string") out[key] = v;
  }
  return out;
}

function unflatten(flat, orderedKeys) {
  const out = {};
  for (const key of orderedKeys) {
    if (!(key in flat)) continue;
    const parts = key.split(".");
    let node = out;
    for (const p of parts.slice(0, -1)) node = node[p] ??= {};
    node[parts.at(-1)] = flat[key];
  }
  return out;
}

const PLURAL_SUFFIXES = ["zero", "one", "two", "few", "many", "other"];
const PLURAL_RE = new RegExp(`^(.*)_(${PLURAL_SUFFIXES.join("|")})$`);

/**
 * Keys a locale needs, with the English text each is translated from. Plural
 * keys follow the target language's own plural categories (Polish needs
 * `_few`/`_many`, English only `_one`/`_other`), sourced from English `_other`
 * (or `_one` for the singular form).
 */
function requiredKeys(sourceFlat, locale) {
  const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  const required = new Map(); // key -> { text, plural? }
  const pluralBases = new Map();
  for (const [key, text] of Object.entries(sourceFlat)) {
    const m = PLURAL_RE.exec(key);
    if (m && sourceFlat[`${m[1]}_other`] !== undefined) {
      const entry = pluralBases.get(m[1]) ?? {};
      entry[m[2]] = text;
      pluralBases.set(m[1], entry);
    } else {
      required.set(key, { text });
    }
  }
  for (const [base, forms] of pluralBases) {
    for (const cat of categories) {
      const text = forms[cat] ?? forms.other;
      required.set(`${base}_${cat}`, { text, plural: cat });
    }
  }
  return required;
}

const tokens = (text) =>
  [...text.matchAll(/\{\{\s*[\w.]+\s*\}\}|<\/?[\w-]+\s*\/?>/g)]
    .map((m) => m[0].replace(/\s/g, ""))
    .sort();
const sameTokens = (a, b) => JSON.stringify(tokens(a)) === JSON.stringify(tokens(b));

function languageName(locale) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

// ---------- AI ----------
async function translateBatch(locale, items, examples) {
  const apiKey = requireGeminiApiKey();
  // `--model gemini-…` uses a different model, which has its own daily quota.
  const modelArg = process.argv.indexOf("--model");
  const model = geminiChatModel(
    (modelArg > 0 && process.argv[modelArg + 1]) ||
      process.env.I18N_MODEL ||
      GEMINI_DEFAULT_CHAT_MODEL,
  );
  const system = [
    `You translate user-interface strings of a business CRM web app from English into ${languageName(locale)} (${locale}).`,
    STYLE[locale] ?? "Use natural, concise wording a native speaker expects in software.",
    "Rules:",
    "- Keep every {{placeholder}} exactly as written (do not translate or rename what is inside the braces).",
    "- Keep every <tag> and </tag> exactly; translate only the text between them.",
    `- Never translate these names: ${DO_NOT_TRANSLATE.join(", ")}.`,
    "- Keep the same punctuation style (a label stays a label, a sentence stays a sentence). No added quotes.",
    "- Items marked with a plural form are the text for that grammatical plural category of {{count}}.",
    "- Reuse the terminology of the existing translations given as examples, so the app stays consistent.",
    'Reply with only a JSON object mapping each id to its translation: {"<id>": "<translation>"}.',
  ].join("\n");
  const payload = Object.fromEntries(
    items.map((it, i) => [
      String(i),
      it.plural
        ? { text: it.text, pluralForm: it.plural, key: it.key }
        : { text: it.text, key: it.key },
    ]),
  );

  const res = await fetch(GEMINI_CHAT_URL, {
    // A stuck request would otherwise hang the whole run; treat it like a 503 and retry.
    signal: AbortSignal.timeout(120_000),
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: JSON.stringify({ existingTranslations: examples, translate: payload }),
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 1000)}`);
  const body = await res.json();
  const content = body.choices?.[0]?.message?.content ?? "{}";
  if (process.env.I18N_DEBUG) console.log("\n[raw]", content.slice(0, 800));
  let parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  // Models sometimes echo the request shape: {"translate": {...}} or {"0": {"text": "..."}}.
  if (parsed && typeof parsed.translate === "object") parsed = parsed.translate;
  const pick = (v) =>
    typeof v === "string"
      ? v
      : v && typeof v === "object"
        ? (v.translation ?? v.text ?? null)
        : null;
  return items.map((it, i) => {
    const raw = parsed[String(i)] ?? parsed[it.key]; // some models answer keyed by `key`
    const v = pick(raw);
    // An echoed {"text": <the English>} is not a translation.
    if (raw && typeof raw === "object" && !raw.translation && v === it.text) return null;
    return typeof v === "string" ? v : null;
  });
}

/** Translate, validate placeholders/tags, retry rejects once on their own. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Rate limit (429) and overload (503) are temporary: wait and try the same batch again. */
async function translateBatchWithRetry(locale, batch, examples) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await translateBatch(locale, batch, examples);
    } catch (err) {
      const temporary =
        /^Gemini (429|500|503):/.test(err.message) ||
        err.name === "TimeoutError" ||
        /fetch failed/i.test(err.message);
      if (!temporary || attempt >= 4) throw err;
      const wait = 15000 * (attempt + 1);
      console.warn(`  … ${err.message.slice(0, 10)} — waiting ${wait / 1000}s, then retrying`);
      await sleep(wait);
    }
  }
}

async function translateAll(locale, items, report, current, onCheckpoint) {
  // Existing translations from the same namespaces: keeps terminology consistent.
  const examplesFor = (batch) => {
    const nss = new Set(batch.map((it) => it.key.split(":")[0]));
    const out = {};
    for (const [k, v] of Object.entries(current)) {
      if (Object.keys(out).length >= 40) break;
      if (nss.has(k.split(":")[0]) && source[k] && source[k] !== v) out[source[k]] = v;
    }
    return out;
  };
  const done = new Map();
  let pending = items;
  for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
    const size = attempt === 0 ? BATCH_SIZE : 10;
    const failed = [];
    for (let i = 0; i < pending.length; i += size) {
      const batch = pending.slice(i, i + size);
      let results;
      try {
        results = await translateBatchWithRetry(locale, batch, examplesFor(batch));
      } catch (err) {
        // Bad/expired key, disabled project, billing: every batch would fail
        // the same way, so stop instead of reporting a silent "success".
        if (/^Gemini (400|401|403):/.test(err.message)) throw err;
        console.warn(`  ! batch failed: ${err.message}`);
        failed.push(...batch);
        continue;
      }
      batch.forEach((it, j) => {
        const out = results[j]?.trim();
        if (out && sameTokens(it.text, out)) done.set(it.key, out);
        else failed.push(it);
      });
      process.stdout.write(`  ${done.size}/${items.length}\r`);
      // Save progress every ~20 batches, so an interrupted run keeps its work.
      if (onCheckpoint && (i / size) % 20 === 19) onCheckpoint(done);
    }
    pending = failed;
  }
  for (const it of pending) report.rejected.push(`${locale} ${it.key}`);
  return done;
}

// ---------- main ----------
const namespaces = readdirSync(join(LOCALES_DIR, SOURCE))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5));

const source = {};
for (const ns of namespaces) {
  for (const [k, v] of Object.entries(
    flatten(readJson(join(LOCALES_DIR, SOURCE, `${ns}.json`), {})),
  )) {
    source[`${ns}:${k}`] = v;
  }
}

let locales = readdirSync(LOCALES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== SOURCE)
  .map((d) => d.name);
if (ADD) {
  try {
    Intl.getCanonicalLocales(ADD);
  } catch {
    console.error(`Invalid locale code: ${ADD}`);
    process.exit(1);
  }
  if (!locales.includes(ADD)) locales.push(ADD);
}
if (ONLY) locales = locales.filter((l) => l === ONLY);
if (ADD && !ONLY) locales = [ADD];

const lock = readJson(LOCK_FILE, {});
const report = { rejected: [] };
let outOfDate = 0;
// Set when a locale gets zero translations back (bad key, quota, outage).
// Exit non-zero instead of process.exit(): open fetch sockets make Node on
// Windows abort with a libuv assertion when it is killed mid-flight.
let aborted = false;

for (const locale of locales) {
  const dir = join(LOCALES_DIR, locale);
  const current = {};
  for (const ns of namespaces) {
    for (const [k, v] of Object.entries(flatten(readJson(join(dir, `${ns}.json`), {})))) {
      current[`${ns}:${k}`] = v;
    }
  }
  // Plural keys are expanded per namespace so `_few`/`_many` stay inside it.
  const required = new Map();
  for (const ns of namespaces) {
    const nsSource = Object.fromEntries(
      Object.entries(source)
        .filter(([k]) => k.startsWith(`${ns}:`))
        .map(([k, v]) => [k.slice(ns.length + 1), v]),
    );
    for (const [k, v] of requiredKeys(nsSource, locale)) required.set(`${ns}:${k}`, v);
  }

  const lockFor = (lock[locale] ??= {});
  const todo = [];
  let adopted = 0;
  for (const [key, { text, plural }] of required) {
    const h = hash(text);
    const have = current[key];
    if (have === undefined || FORCE) todo.push({ key, text, plural, reason: "missing" });
    else if (!lockFor[key]) {
      lockFor[key] = h; // existing translation, made before the lock: adopt it
      adopted++;
    } else if (lockFor[key] !== h) todo.push({ key, text, plural, reason: "stale" });
  }
  const orphans = Object.keys(current).filter((k) => !required.has(k));

  const missing = todo.filter((t) => t.reason === "missing").length;
  const stale = todo.length - missing;
  console.log(
    `${locale}: ${required.size} keys · ${missing} missing · ${stale} stale · ${orphans.length} removed from English` +
      (adopted ? ` · ${adopted} existing adopted` : ""),
  );
  outOfDate += todo.length + orphans.length;
  if (DRY) {
    for (const t of todo.slice(0, 20)) console.log(`  ${t.reason.padEnd(7)} ${t.key}`);
    if (todo.length > 20) console.log(`  … ${todo.length - 20} more`);
    continue;
  }

  const writeOut = (translated) => {
    const next = { ...current };
    for (const k of orphans) {
      delete next[k];
      delete lockFor[k];
    }
    for (const [k, v] of translated) {
      next[k] = v;
      lockFor[k] = hash(required.get(k).text);
    }
    mkdirSync(dir, { recursive: true });
    const order = [...required.keys()];
    for (const ns of namespaces) {
      const nsFlat = {};
      const nsOrder = [];
      for (const k of order) {
        if (!k.startsWith(`${ns}:`)) continue;
        const short = k.slice(ns.length + 1);
        nsOrder.push(short);
        if (next[k] !== undefined) nsFlat[short] = next[k];
      }
      writeJson(join(dir, `${ns}.json`), unflatten(nsFlat, nsOrder));
    }
  };

  let translated;
  try {
    translated = todo.length
      ? await translateAll(locale, todo, report, current, writeOut)
      : new Map();
  } catch (err) {
    console.error(
      `\n${locale}: translation API rejected the request, nothing written.\n${err.message}`,
    );
    console.error("Check GEMINI_API_KEY in .env (Google AI Studio: key, project, billing/quota).");
    aborted = true;
    break;
  }
  if (todo.length && translated.size === 0) {
    console.error(
      `\n${locale}: 0 of ${todo.length} translation(s) succeeded. Nothing written; see the errors above.`,
    );
    aborted = true;
    break;
  }
  writeOut(translated);
  console.log(`  wrote ${translated.size} translation(s)`);
}

if (aborted) process.exitCode = 1;
if (!DRY && !aborted) {
  const sorted = Object.fromEntries(
    Object.entries(lock)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([l, m]) => [
        l,
        Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b))),
      ]),
  );
  writeJson(LOCK_FILE, sorted);
}

if (report.rejected.length) {
  console.warn(
    `\n${report.rejected.length} string(s) were not translated (placeholders/tags did not survive, or the API failed). ` +
      "They show in English until the next run:",
  );
  for (const r of report.rejected) console.warn(`  ${r}`);
  process.exitCode = 1;
}
if (ADD && !DRY) {
  console.log(`\nAdded ${ADD}. It appears in language pickers automatically.`);
}
if (CHECK && outOfDate > 0) {
  console.error(`\n${outOfDate} translation(s) out of date. Run: npm run i18n:sync`);
  process.exit(1);
}

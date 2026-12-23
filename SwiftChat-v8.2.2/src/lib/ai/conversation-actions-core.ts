/**
 * Pure, testable helpers for AI conversation task/note extraction:
 * - Watermark partitioning (only analyze new messages since last check)
 * - Noise/triviality gating (skip greetings, acks, and unformed openings)
 * - Multilingual normalization & semantic token-overlap deduplication
 * - Scoped prompt transcript assembly
 */
import { z } from "zod";

export const AI_TASK_SIGNATURE = "— Added by AI from the conversation";
export const AI_NOTE_PREFIX = "🤖 ";
export const MIN_EXTRACTION_CONFIDENCE = 0.75;

export type ConversationActionsMode = "suggest" | "auto" | "off";
export const DEFAULT_CONVERSATION_ACTIONS_MODE: ConversationActionsMode = "suggest";

export interface PendingActionSuggestion {
  id: string;
  kind: "task" | "note";
  title?: string;
  description?: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  due_date?: string | null;
  body?: string;
  created_at: string;
}

export function resolveConversationActionsMode(
  aiConfig: Record<string, unknown> | null | undefined,
): ConversationActionsMode {
  const mode = aiConfig?.conversation_actions_mode;
  if (mode === "auto" || mode === "off" || mode === "suggest") return mode;
  return DEFAULT_CONVERSATION_ACTIONS_MODE;
}

export const ExtractedTaskSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).nullish(),
  priority: z.enum(["low", "normal", "high", "urgent"]).catch("normal"),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .catch(null),
  confidence: z.number().min(0).max(1).optional().catch(undefined),
});

export const ExtractedNoteSchema = z.object({
  body: z.string().trim().min(3).max(1000),
  confidence: z.number().min(0).max(1).optional().catch(undefined),
});

export const ExtractedResultSchema = z.object({
  tasks: z.array(ExtractedTaskSchema).max(3).catch([]),
  notes: z.array(ExtractedNoteSchema).max(2).catch([]),
});

export type ExtractedTask = z.infer<typeof ExtractedTaskSchema>;
export type ExtractedNote = z.infer<typeof ExtractedNoteSchema>;

export interface TranscriptInputRow {
  direction: string;
  body: string | null;
  created_at: string;
  metadata: Record<string, unknown> | null;
}

export interface FormattedTranscriptBlock {
  createdAt: string;
  createdAtMs: number;
  lineText: string;
  rawText: string;
  isCall: boolean;
  substantiveLength: number;
}

export interface PartitionedTranscript {
  contextBlocks: FormattedTranscriptBlock[];
  targetBlocks: FormattedTranscriptBlock[];
  latestBlockAt: string | null;
  latestBlockMs: number | null;
}

const TRIVIAL_EXACT = new Set([
  "ok",
  "okay",
  "k",
  "kk",
  "okey",
  "alright",
  "aight",
  "yes",
  "yeah",
  "yep",
  "yup",
  "no",
  "nope",
  "nah",
  "sure",
  "fine",
  "good",
  "great",
  "cool",
  "nice",
  "awesome",
  "perfect",
  "got it",
  "noted",
  "understood",
  "sounds good",
  "will do",
  "thanks",
  "thank you",
  "thank you so much",
  "thanks a lot",
  "thx",
  "ty",
  "tysm",
  "np",
  "no problem",
  "welcome",
  "youre welcome",
  "you are welcome",
  "anytime",
  "hi",
  "hello",
  "hey",
  "greetings",
  "good morning",
  "good afternoon",
  "good evening",
  "good night",
  "gm",
  "gn",
  "bye",
  "goodbye",
  "see you",
  "take care",
  "how are you",
  "im fine",
  "i am fine",
  "im good",
  "i am good",
  "as salamu alaikum",
  "assalamu alaikum",
  "alaikum assalam",
  "walaikum assalam",
  "wa alaikum assalam",
  "salam",
  "namaste",
  "ola",
  "oi",
  "tudo bem",
  "obrigado",
  "obrigada",
  "valeu",
  "bom dia",
  "boa tarde",
  "boa noite",
  "beleza",
  "tchau",
  "hola",
  "gracias",
  "muchas gracias",
  "de nada",
  "buenos dias",
  "buenas tardes",
  "buenas noches",
  "si",
  "হাই",
  "হ্যালো",
  "সালাম",
  "আসসালামু আলাইকুম",
  "ওয়ালাইকুম আসসালাম",
  "ওয়ালাইকুম আসসালাম",
  "কেমন আছেন",
  "ভালো আছি",
  "ধন্যবাদ",
  "থ্যাংক ইউ",
  "স্বাগতম",
  "ওকে",
  "ঠিক আছে",
  "আচ্ছা",
  "হ্যাঁ",
  "না",
  "জি",
  "জ্বি",
  "বাই",
  "টাটা",
]);

const TRIVIAL_GREETING_RE =
  /^(?:hi+|hii+|hello+|hey+|salam|assalamu\s+alaikum|ola|hola|হাই|হ্যালো|সালাম|আসসালামু\s+আলাইকুম)(?:\s+(?:there|sir|madam|maam|bro|bhai|vai|team|everyone|all|friend|ভাই|স্যার))?$/u;

const DEDUP_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "for",
  "of",
  "and",
  "or",
  "in",
  "on",
  "at",
  "with",
  "by",
  "from",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "as",
  "this",
  "that",
  "it",
  "its",
  "we",
  "our",
  "us",
  "you",
  "your",
  "they",
  "their",
  "them",
  "customer",
  "customers",
  "client",
  "clients",
  "user",
  "users",
  "lead",
  "contact",
  "agent",
  "team",
  "member",
  "please",
  "pls",
  "kindly",
  "would",
  "could",
  "should",
  "note",
  "task",
  "regarding",
  "about",
]);

export function parseTimestampMs(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== "string") return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function latestIsoTimestamp(...candidates: Array<string | null | undefined>): string | null {
  let bestIso: string | null = null;
  let bestMs = -Infinity;
  for (const iso of candidates) {
    const ms = parseTimestampMs(iso);
    if (ms !== null && ms > bestMs) {
      bestMs = ms;
      bestIso = iso!;
    }
  }
  return bestIso;
}

function stripNonWordNoise(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/(?:\u200d|\ufe0f)/g, " ")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isTrivialMessageText(raw: string): boolean {
  const cleaned = stripNonWordNoise(raw).toLowerCase();
  if (!cleaned) return true;
  if (/^\d+$/.test(cleaned)) return true;
  if (TRIVIAL_EXACT.has(cleaned)) return true;
  if (TRIVIAL_GREETING_RE.test(cleaned)) return true;
  return false;
}

export function formatMessageBlock(m: TranscriptInputRow): FormattedTranscriptBlock | null {
  const createdAtMs = parseTimestampMs(m.created_at) ?? 0;
  const stamp = m.created_at.slice(0, 16).replace("T", " ");
  const call = (m.metadata?.translated_call ?? null) as {
    summary?: string | null;
    lines?: Array<{ who?: string; original?: string; translated?: string | null }>;
  } | null;

  if (call && typeof call === "object") {
    const spoken = (call.lines ?? [])
      .filter((l) => l.original)
      .map((l) => {
        const tr = l.translated && l.translated !== l.original ? ` (= ${l.translated})` : "";
        return `  ${l.who === "agent" ? "Agent" : "Customer"}: ${l.original}${tr}`;
      });
    const rawParts = [
      call.summary ?? "",
      ...(call.lines ?? []).map((l) => l.translated || l.original || ""),
    ].filter(Boolean);
    const rawText = rawParts.join(" ").trim();
    if (!rawText) return null;
    const header = `[${stamp}] PHONE CALL${call.summary ? ` — summary: ${call.summary}` : ""}`;
    return {
      createdAt: m.created_at,
      createdAtMs,
      lineText: [header, ...spoken.slice(-80)].join("\n"),
      rawText,
      isCall: true,
      substantiveLength: stripNonWordNoise(rawText).length,
    };
  }

  const body = (m.body ?? "").trim();
  if (!body) return null;
  const who = m.direction === "inbound" ? "Customer" : "Agent";
  return {
    createdAt: m.created_at,
    createdAtMs,
    lineText: `[${stamp}] ${who}: ${body}`,
    rawText: body,
    isCall: false,
    substantiveLength: stripNonWordNoise(body).length,
  };
}

export function dedupeAndSortMessageRows(
  msgsRaw: TranscriptInputRow[],
  callsRaw: TranscriptInputRow[],
): FormattedTranscriptBlock[] {
  const seen = new Set<string>();
  const combined = [...msgsRaw, ...callsRaw]
    .filter((m) => {
      const k = `${m.created_at}|${m.body ?? ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => {
      const am = parseTimestampMs(a.created_at);
      const bm = parseTimestampMs(b.created_at);
      if (am !== null && bm !== null && am !== bm) return am - bm;
      return a.created_at.localeCompare(b.created_at);
    });

  return combined.map(formatMessageBlock).filter((b): b is FormattedTranscriptBlock => b !== null);
}

export function partitionTranscriptBlocks(
  blocks: FormattedTranscriptBlock[],
  prevWatermarkIso: string | null,
  force: boolean,
): PartitionedTranscript {
  const latestBlock = blocks.at(-1) ?? null;
  const latestBlockAt = latestBlock?.createdAt ?? null;
  const latestBlockMs = latestBlock?.createdAtMs ?? null;
  const prevMs = parseTimestampMs(prevWatermarkIso);

  if (prevMs !== null) {
    const earlier = blocks.filter((b) => b.createdAtMs <= prevMs);
    const fresh = blocks.filter((b) => b.createdAtMs > prevMs);

    if (fresh.length > 0) {
      return {
        contextBlocks: earlier.slice(-8),
        targetBlocks: fresh.slice(-35),
        latestBlockAt,
        latestBlockMs,
      };
    }

    if (!force) {
      return {
        contextBlocks: [],
        targetBlocks: [],
        latestBlockAt,
        latestBlockMs,
      };
    }

    return {
      contextBlocks: [],
      targetBlocks: blocks.slice(-20),
      latestBlockAt,
      latestBlockMs,
    };
  }

  return {
    contextBlocks: [],
    targetBlocks: blocks.slice(-25),
    latestBlockAt,
    latestBlockMs,
  };
}

export function hasSubstantiveExtractionSignal(
  targetBlocks: FormattedTranscriptBlock[],
  opts: { force: boolean; isFirstRun: boolean; totalBlockCount: number },
): boolean {
  if (targetBlocks.length === 0) return false;
  if (targetBlocks.some((b) => b.isCall && b.substantiveLength >= 15)) return true;
  if (opts.force) return targetBlocks.some((b) => b.substantiveLength >= 4);

  const substantive = targetBlocks.filter(
    (b) => b.substantiveLength >= 10 && !isTrivialMessageText(b.rawText),
  );
  if (substantive.length === 0) return false;

  const totalSubstantiveChars = substantive.reduce((sum, b) => sum + b.substantiveLength, 0);
  if (totalSubstantiveChars < 18) return false;

  // Avoid firing on brand-new single-line conversation openings ("How much is it?")
  // before any concrete deliverable or multi-turn engagement exists.
  if (opts.isFirstRun && opts.totalBlockCount === 1 && totalSubstantiveChars < 80) {
    return false;
  }

  return true;
}

export function buildScopedTranscriptPrompt(
  contextBlocks: FormattedTranscriptBlock[],
  targetBlocks: FormattedTranscriptBlock[],
  maxChars = 16000,
): string {
  const targetHeader =
    contextBlocks.length > 0
      ? "NEW MESSAGES TO ANALYZE (extract ONLY genuinely new unresolved tasks or durable CRM facts from these messages):"
      : "RECENT MESSAGES TO ANALYZE:";
  const targetSection = [targetHeader, ...targetBlocks.map((b) => b.lineText)].join("\n");

  if (contextBlocks.length === 0) {
    return targetSection.length > maxChars ? targetSection.slice(-maxChars) : targetSection;
  }

  const contextHeader =
    "PRIOR CONTEXT (ALREADY ANALYZED — DO NOT extract tasks or notes from this section; use ONLY to resolve references or see if an earlier ask was resolved):";

  // Preserve the entire new-message section first, fitting as many trailing
  // context lines as the character budget allows.
  const keptContext: string[] = [];
  let usedChars = targetSection.length + contextHeader.length + 4;
  for (let i = contextBlocks.length - 1; i >= 0; i--) {
    const line = contextBlocks[i].lineText;
    if (usedChars + line.length + 1 > maxChars) break;
    keptContext.unshift(line);
    usedChars += line.length + 1;
  }

  if (keptContext.length === 0) {
    return targetSection.length > maxChars ? targetSection.slice(-maxChars) : targetSection;
  }

  return `${contextHeader}\n${keptContext.join("\n")}\n\n${targetSection}`;
}

export function normalizeForDedup(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/^🤖\s*/u, "")
    .replace(AI_TASK_SIGNATURE, "")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractMeaningfulTokens(raw: string): Set<string> {
  const norm = normalizeForDedup(raw);
  const tokens = norm.match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(tokens.filter((tok) => tok.length >= 2 && !DEDUP_STOPWORDS.has(tok)));
}

export function isSimilarText(a: string, b: string): boolean {
  const normA = normalizeForDedup(a);
  const normB = normalizeForDedup(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const [shorter, longer] = normA.length <= normB.length ? [normA, normB] : [normB, normA];
  if (shorter.length >= 14 && longer.includes(shorter) && shorter.length / longer.length >= 0.55) {
    return true;
  }

  const tokA = extractMeaningfulTokens(a);
  const tokB = extractMeaningfulTokens(b);
  const minSize = Math.min(tokA.size, tokB.size);
  if (minSize < 2) return false;

  let overlap = 0;
  for (const t of tokA) {
    if (tokB.has(t)) overlap++;
  }
  if (overlap < 2) return false;

  const overlapCoeff = overlap / minSize;
  const jaccard = overlap / (tokA.size + tokB.size - overlap);
  return overlapCoeff >= 0.75 || jaccard >= 0.55;
}

export function filterAndDedupeExtracted(opts: {
  tasks: ExtractedTask[];
  notes: ExtractedNote[];
  existingTaskTitles: string[];
  existingNoteBodies: string[];
}): {
  newTasks: ExtractedTask[];
  newNotes: ExtractedNote[];
  skipped: number;
} {
  let skipped = 0;
  const seenTasks = [...opts.existingTaskTitles];
  const seenNotes = [...opts.existingNoteBodies];

  const newTasks: ExtractedTask[] = [];
  for (const t of opts.tasks) {
    if (typeof t.confidence === "number" && t.confidence < MIN_EXTRACTION_CONFIDENCE) {
      skipped++;
      continue;
    }
    if (seenTasks.some((existing) => isSimilarText(t.title, existing))) {
      skipped++;
      continue;
    }
    seenTasks.push(t.title);
    newTasks.push(t);
  }

  const newNotes: ExtractedNote[] = [];
  for (const n of opts.notes) {
    if (typeof n.confidence === "number" && n.confidence < MIN_EXTRACTION_CONFIDENCE) {
      skipped++;
      continue;
    }
    if (
      seenNotes.some((existing) => isSimilarText(n.body, existing)) ||
      seenTasks.some((taskTitle) => isSimilarText(n.body, taskTitle))
    ) {
      skipped++;
      continue;
    }
    seenNotes.push(n.body);
    newNotes.push(n);
  }

  return { newTasks, newNotes, skipped };
}

function makeSuggestionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `sug-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readPendingSuggestions(metadata: unknown): PendingActionSuggestion[] {
  if (!metadata || typeof metadata !== "object") return [];
  const raw = (metadata as Record<string, unknown>).ai_action_suggestions;
  if (!Array.isArray(raw)) return [];
  const out: PendingActionSuggestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== "string" || !rec.id) continue;
    if (rec.kind === "task" && typeof rec.title === "string" && rec.title.trim()) {
      const p = rec.priority;
      out.push({
        id: rec.id,
        kind: "task",
        title: rec.title.trim(),
        description: typeof rec.description === "string" ? rec.description : null,
        priority: p === "low" || p === "normal" || p === "high" || p === "urgent" ? p : "normal",
        due_date: typeof rec.due_date === "string" ? rec.due_date : null,
        created_at: typeof rec.created_at === "string" ? rec.created_at : new Date().toISOString(),
      });
    } else if (rec.kind === "note" && typeof rec.body === "string" && rec.body.trim()) {
      out.push({
        id: rec.id,
        kind: "note",
        body: rec.body.trim(),
        created_at: typeof rec.created_at === "string" ? rec.created_at : new Date().toISOString(),
      });
    }
  }
  return out;
}

export function readDismissedSuggestions(metadata: unknown): string[] {
  if (!metadata || typeof metadata !== "object") return [];
  const raw = (metadata as Record<string, unknown>).ai_action_dismissed;
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export function appendDismissedTexts(existing: string[], texts: string[], max = 60): string[] {
  const combined = [...existing];
  for (const t of texts) {
    const clean = t.trim();
    if (!clean) continue;
    if (!combined.some((cur) => isSimilarText(cur, clean))) {
      combined.push(clean);
    }
  }
  return combined.slice(-max);
}

export function mergePendingSuggestions(opts: {
  existingPending: PendingActionSuggestion[];
  newTasks: ExtractedTask[];
  newNotes: ExtractedNote[];
  existingTaskTitles: string[];
  existingNoteBodies: string[];
  dismissedTexts: string[];
  nowIso?: string;
  maxPending?: number;
}): {
  added: PendingActionSuggestion[];
  nextPending: PendingActionSuggestion[];
  skipped: number;
} {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const maxPending = opts.maxPending ?? 5;

  const pendingTaskTitles = opts.existingPending
    .filter((s) => s.kind === "task" && s.title)
    .map((s) => s.title!);
  const pendingNoteBodies = opts.existingPending
    .filter((s) => s.kind === "note" && s.body)
    .map((s) => s.body!);

  const filtered = filterAndDedupeExtracted({
    tasks: opts.newTasks,
    notes: opts.newNotes,
    existingTaskTitles: [...opts.existingTaskTitles, ...pendingTaskTitles, ...opts.dismissedTexts],
    existingNoteBodies: [...opts.existingNoteBodies, ...pendingNoteBodies, ...opts.dismissedTexts],
  });

  const added: PendingActionSuggestion[] = [
    ...filtered.newTasks.map((t) => ({
      id: makeSuggestionId(),
      kind: "task" as const,
      title: t.title.trim(),
      description: t.description?.trim() ?? null,
      priority: t.priority,
      due_date: t.due_date ?? null,
      created_at: nowIso,
    })),
    ...filtered.newNotes.map((n) => ({
      id: makeSuggestionId(),
      kind: "note" as const,
      body: n.body.trim(),
      created_at: nowIso,
    })),
  ];

  // Keep newest suggestions within cap so review strip never crowds the inbox.
  const nextPending = [...opts.existingPending, ...added].slice(-maxPending);
  return { added, nextPending, skipped: filtered.skipped };
}

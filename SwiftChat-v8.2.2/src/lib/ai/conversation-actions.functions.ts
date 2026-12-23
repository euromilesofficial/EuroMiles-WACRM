/**
 * AI action extraction — reads new messages in a conversation and surfaces
 * genuinely actionable unresolved follow-ups (tasks) plus durable high-signal
 * facts (notes).
 *
 * Workspace AI Settings (`ai_settings.config.conversation_actions_mode`):
 * - "suggest" (default): stages confident candidates into
 *   `conversations.metadata.ai_action_suggestions` for 1-click approval/dismissal.
 * - "auto": inserts directly into `tasks` and `conversation_notes`.
 * - "off": skips auto-runs; manual menu trigger stages suggestions for review.
 */

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { runChat, resolveDefaultModel } from "./complete.functions";
import type { ChatRequest } from "./types";
import {
  AI_NOTE_PREFIX,
  AI_TASK_SIGNATURE,
  appendDismissedTexts,
  buildScopedTranscriptPrompt,
  dedupeAndSortMessageRows,
  ExtractedResultSchema,
  filterAndDedupeExtracted,
  hasSubstantiveExtractionSignal,
  latestIsoTimestamp,
  mergePendingSuggestions,
  parseTimestampMs,
  partitionTranscriptBlocks,
  readDismissedSuggestions,
  readPendingSuggestions,
  resolveConversationActionsMode,
  type ConversationActionsMode,
  type ExtractedNote,
  type ExtractedTask,
  type PendingActionSuggestion,
  type TranscriptInputRow,
} from "./conversation-actions-core";

export interface ExtractedActionsResult {
  mode: ConversationActionsMode;
  tasksCreated: Array<{ title: string; priority: string; due_date: string | null }>;
  notesCreated: string[];
  suggestionsAdded: PendingActionSuggestion[];
  pendingSuggestions: PendingActionSuggestion[];
  skipped: number;
  analyzedUpTo: string | null;
}

export interface SuggestionMutationResult {
  tasksCreated: Array<{ title: string; priority: string; due_date: string | null }>;
  notesCreated: string[];
  pendingSuggestions: PendingActionSuggestion[];
}

function safeJson(raw: string): unknown {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

async function patchConversationMetadata(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: { from: (t: string) => any },
  conversationId: string,
  fallbackMeta: Record<string, unknown>,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { data: latestConv } = await db
    .from("conversations")
    .select("metadata")
    .eq("id", conversationId)
    .maybeSingle();
  const currentMeta =
    ((latestConv?.metadata as Record<string, unknown> | null) ?? fallbackMeta) || {};
  const nextMeta = { ...currentMeta, ...patch };
  await db.from("conversations").update({ metadata: nextMeta }).eq("id", conversationId);
  return nextMeta;
}

async function fetchExistingTasksAndNotes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: { from: (t: string) => any },
  conversationId: string,
) {
  const [tasksRes, pmTasksRes, notesRes] = await Promise.all([
    db
      .from("tasks")
      .select("title, description, status, deleted_at")
      .eq("entity_type", "conversation")
      .eq("entity_id", conversationId),
    db.from("pm_tasks").select("title, status").eq("conversation_id", conversationId),
    db.from("conversation_notes").select("body, deleted_at").eq("conversation_id", conversationId),
  ]);

  const taskRows = (tasksRes.data ?? []) as Array<{
    title: string;
    description?: string | null;
    status?: string | null;
    deleted_at?: string | null;
  }>;
  const pmTaskRows = pmTasksRes?.error
    ? []
    : ((pmTasksRes?.data ?? []) as Array<{ title: string; status?: string | null }>);
  const noteRows = (notesRes.data ?? []) as Array<{
    body: string;
    deleted_at?: string | null;
  }>;

  return { taskRows, pmTaskRows, noteRows };
}

async function insertTasksAndNotes(opts: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: { from: (t: string) => any };
  workspaceId: string;
  conversationId: string;
  userId: string;
  assignee: string;
  tasks: ExtractedTask[];
  notes: ExtractedNote[];
}) {
  const { db, workspaceId, conversationId, userId, assignee, tasks, notes } = opts;

  if (tasks.length) {
    const { error } = await db.from("tasks").insert(
      tasks.map((t) => ({
        workspace_id: workspaceId,
        created_by: userId,
        owner_id: assignee,
        assigned_to: assignee,
        entity_type: "conversation",
        entity_id: conversationId,
        title: t.title.trim(),
        description: [t.description?.trim(), AI_TASK_SIGNATURE].filter(Boolean).join("\n\n"),
        priority: t.priority,
        status: "open",
        due_at: t.due_date ? new Date(`${t.due_date}T09:00:00`).toISOString() : null,
      })),
    );
    if (error) throw new Error(`Could not create tasks: ${error.message}`);
  }

  if (notes.length) {
    const { error } = await db.from("conversation_notes").insert(
      notes.map((n) => ({
        workspace_id: workspaceId,
        conversation_id: conversationId,
        author_id: userId,
        body: `${AI_NOTE_PREFIX}${n.body.trim()}`,
        mentions: [],
        is_pinned: false,
      })),
    );
    if (error) throw new Error(`Could not add notes: ${error.message}`);
  }
}

export const extractConversationActions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        conversationId: z.string().uuid(),
        /** Auto-run passes false: skip when nothing new since the last run. */
        force: z.boolean().optional().default(false),
      })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<ExtractedActionsResult> => {
    const { supabase, userId } = context;
    // tasks / conversation_notes are not in the generated types.
    const db = supabase as unknown as {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      from: (t: string) => any;
    };

    const { data: conv, error: convErr } = await db
      .from("conversations")
      .select("id, workspace_id, channel, subject, assigned_to, last_message_at, metadata")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (convErr) throw new Error(convErr.message);
    if (!conv) throw new Error("Conversation not found");

    const { data: aiSettingsRow } = await db
      .from("ai_settings")
      .select("config")
      .eq("workspace_id", conv.workspace_id)
      .maybeSingle();
    const mode = resolveConversationActionsMode(
      (aiSettingsRow?.config as Record<string, unknown> | null) ?? null,
    );

    const meta = (conv.metadata ?? {}) as Record<string, unknown>;
    const existingPending = readPendingSuggestions(meta);
    const dismissedTexts = readDismissedSuggestions(meta);
    const prevWatermark =
      (typeof meta.ai_actions_msg_at === "string" ? meta.ai_actions_msg_at : null) ??
      (typeof meta.ai_actions_at === "string" ? meta.ai_actions_at : null);
    const prevMs = parseTimestampMs(prevWatermark);
    const lastAt = (conv.last_message_at as string | null) ?? null;
    const lastAtMs = parseTimestampMs(lastAt);

    if (mode === "off" && !data.force) {
      return {
        mode,
        tasksCreated: [],
        notesCreated: [],
        suggestionsAdded: [],
        pendingSuggestions: existingPending,
        skipped: 0,
        analyzedUpTo: prevWatermark,
      };
    }

    if (!data.force && prevMs !== null && lastAtMs !== null && lastAtMs <= prevMs) {
      return {
        mode,
        tasksCreated: [],
        notesCreated: [],
        suggestionsAdded: [],
        pendingSuggestions: existingPending,
        skipped: 0,
        analyzedUpTo: prevWatermark,
      };
    }

    const [{ data: msgsRaw }, { data: callsRaw }] = await Promise.all([
      db
        .from("messages")
        .select("direction, body, created_at, metadata")
        .eq("conversation_id", data.conversationId)
        .eq("is_internal", false)
        .order("created_at", { ascending: false })
        .limit(60),
      // Translated calls are saved as system messages whose spoken words live in
      // metadata.translated_call.lines — fold them in so call requests count too.
      db
        .from("messages")
        .select("direction, body, created_at, metadata")
        .eq("conversation_id", data.conversationId)
        .eq("message_type", "system")
        .not("metadata->translated_call", "is", null)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const blocks = dedupeAndSortMessageRows(
      (msgsRaw ?? []) as TranscriptInputRow[],
      (callsRaw ?? []) as TranscriptInputRow[],
    );
    if (blocks.length === 0) {
      if (!data.force) {
        return {
          mode,
          tasksCreated: [],
          notesCreated: [],
          suggestionsAdded: [],
          pendingSuggestions: existingPending,
          skipped: 0,
          analyzedUpTo: prevWatermark,
        };
      }
      throw new Error("No messages to analyze");
    }

    const { contextBlocks, targetBlocks, latestBlockAt } = partitionTranscriptBlocks(
      blocks,
      prevWatermark,
      data.force,
    );
    const nextWatermark = latestIsoTimestamp(lastAt, latestBlockAt, prevWatermark);
    const nextMsgWatermark = latestIsoTimestamp(latestBlockAt, prevWatermark);

    const watermarkPatch = {
      ...(nextWatermark ? { ai_actions_at: nextWatermark } : {}),
      ...(nextMsgWatermark ? { ai_actions_msg_at: nextMsgWatermark } : {}),
    };

    if (!data.force && targetBlocks.length === 0) {
      if (Object.keys(watermarkPatch).length) {
        await patchConversationMetadata(db, conv.id, meta, watermarkPatch);
      }
      return {
        mode,
        tasksCreated: [],
        notesCreated: [],
        suggestionsAdded: [],
        pendingSuggestions: existingPending,
        skipped: 0,
        analyzedUpTo: nextWatermark,
      };
    }

    if (
      !hasSubstantiveExtractionSignal(targetBlocks, {
        force: data.force,
        isFirstRun: prevMs === null,
        totalBlockCount: blocks.length,
      })
    ) {
      const isDeferredSingleOpening = prevMs === null && blocks.length === 1;
      if (!data.force && !isDeferredSingleOpening && Object.keys(watermarkPatch).length) {
        await patchConversationMetadata(db, conv.id, meta, watermarkPatch);
      }
      return {
        mode,
        tasksCreated: [],
        notesCreated: [],
        suggestionsAdded: [],
        pendingSuggestions: existingPending,
        skipped: 0,
        analyzedUpTo: isDeferredSingleOpening ? prevWatermark : nextWatermark,
      };
    }

    const transcript = buildScopedTranscriptPrompt(contextBlocks, targetBlocks, 16000);
    const { taskRows, pmTaskRows, noteRows } = await fetchExistingTasksAndNotes(
      db,
      data.conversationId,
    );

    const pendingTaskTitles = existingPending
      .filter((s) => s.kind === "task" && s.title)
      .map((s) => s.title!);
    const pendingNoteBodies = existingPending
      .filter((s) => s.kind === "note" && s.body)
      .map((s) => s.body!);

    const activeTaskPromptList = [
      ...taskRows
        .filter((t) => !t.deleted_at)
        .map((t) =>
          t.status === "completed" || t.status === "cancelled"
            ? `${t.title} [${t.status}]`
            : t.title,
        ),
      ...pmTaskRows.map((t) => (t.status === "done" ? `${t.title} [done]` : t.title)),
      ...pendingTaskTitles,
    ];
    const dedupTaskTitles = [
      ...taskRows
        .filter((t) => !t.deleted_at || (!data.force && t.description?.includes(AI_TASK_SIGNATURE)))
        .map((t) => t.title),
      ...pmTaskRows.map((t) => t.title),
      ...(!data.force ? dismissedTexts : []),
    ];

    const activeNotePromptList = [
      ...noteRows.filter((n) => !n.deleted_at).map((n) => n.body.replace(/^🤖\s*/u, "").trim()),
      ...pendingNoteBodies,
    ];
    const dedupNoteBodies = [
      ...noteRows
        .filter((n) => !n.deleted_at || (!data.force && n.body.startsWith("🤖")))
        .map((n) => n.body),
      ...(!data.force ? dismissedTexts : []),
    ];

    const today = new Date().toISOString().slice(0, 10);
    const system = `You extract ONLY genuinely actionable CRM tasks and durable internal notes from a customer conversation. Today is ${today}.
Return STRICT JSON only (no prose, no code fences):
{
  "tasks": [{ "title": "imperative, <= 80 chars", "description": "what exactly + concrete details/IDs/amounts", "priority": "low|normal|high|urgent", "due_date": "YYYY-MM-DD or null", "confidence": 0.0 }],
  "notes": [{ "body": "one durable CRM fact worth remembering weeks later", "confidence": 0.0 }]
}
Strict rules:
- Default to empty arrays: { "tasks": [], "notes": [] }. Most chat messages need ZERO new tasks and ZERO new notes. Never invent items just to return something.
- Extract ONLY from NEW MESSAGES TO ANALYZE (or RECENT MESSAGES TO ANALYZE when no prior boundary exists). Never re-extract items from PRIOR CONTEXT; use PRIOR CONTEXT only to understand references or confirm if an ask was already answered/done.
- Tasks (max 3): ONLY explicit, concrete, UNRESOLVED follow-up work the team still needs to execute offline/later (e.g. send custom quote/invoice/contract, investigate a bug, process refund/order, schedule/make callback, escalate to billing/engineering).
- NOT tasks: greetings, ordinary live Q&A ("What is your price?", "How does this work?"), questions already answered in chat, vague "Follow up with customer" without a real deliverable, or waiting on the customer.
- Notes (max 2): ONLY durable, non-obvious CRM facts future agents need weeks later (exact budget/plan constraint, environment/version like self-hosted v7.4.6, decision-maker role, explicit preference, billing/compliance terms, cancellation reason).
- NOT notes: chat summaries ("Customer asked about pricing"), greetings, transient states ("Customer is waiting"), obvious facts, or restating a task.
- Score "confidence" (0.0–1.0) conservatively; omit anything below 0.75.
- Already on file (do NOT repeat or rephrase):
  * Existing tasks: ${JSON.stringify(activeTaskPromptList.slice(0, 30))}
  * Existing notes: ${JSON.stringify(activeNotePromptList.slice(0, 30))}
- Write in the conversation's language. Never invent facts.`;

    const req: ChatRequest = {
      model: await resolveDefaultModel(conv.workspace_id),
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: [
            `Channel: ${conv.channel ?? "chat"}`,
            conv.subject ? `Subject: ${conv.subject}` : "",
            transcript,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
      temperature: 0.1,
      max_tokens: 900,
      response_format: "json_object",
    };
    const res = await runChat({
      workspaceId: conv.workspace_id,
      userId,
      feature: "conversation_action_extraction",
      request: req,
    });
    const parsed = ExtractedResultSchema.safeParse(safeJson(res.content ?? ""));
    if (!parsed.success) throw new Error("AI returned an unreadable result");

    // "auto" inserts directly; "suggest" (and manual trigger while "off") stages
    // candidates for 1-click approval instead of cluttering CRM lists.
    if (mode === "auto") {
      const assignee = (conv.assigned_to as string | null) ?? userId;
      const { newTasks, newNotes, skipped } = filterAndDedupeExtracted({
        tasks: parsed.data.tasks,
        notes: parsed.data.notes,
        existingTaskTitles: dedupTaskTitles,
        existingNoteBodies: dedupNoteBodies,
      });

      await insertTasksAndNotes({
        db,
        workspaceId: conv.workspace_id,
        conversationId: conv.id,
        userId,
        assignee,
        tasks: newTasks,
        notes: newNotes,
      });

      await patchConversationMetadata(db, conv.id, meta, watermarkPatch);

      return {
        mode,
        tasksCreated: newTasks.map((t) => ({
          title: t.title,
          priority: t.priority,
          due_date: t.due_date ?? null,
        })),
        notesCreated: newNotes.map((n) => n.body),
        suggestionsAdded: [],
        pendingSuggestions: existingPending,
        skipped,
        analyzedUpTo: nextWatermark,
      };
    }

    const { added, nextPending, skipped } = mergePendingSuggestions({
      existingPending,
      newTasks: parsed.data.tasks,
      newNotes: parsed.data.notes,
      existingTaskTitles: dedupTaskTitles,
      existingNoteBodies: dedupNoteBodies,
      dismissedTexts: !data.force ? dismissedTexts : [],
    });

    await patchConversationMetadata(db, conv.id, meta, {
      ...watermarkPatch,
      ai_action_suggestions: nextPending,
    });

    return {
      mode,
      tasksCreated: [],
      notesCreated: [],
      suggestionsAdded: added,
      pendingSuggestions: nextPending,
      skipped,
      analyzedUpTo: nextWatermark,
    };
  });

export const applyConversationActionSuggestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        conversationId: z.string().uuid(),
        suggestionId: z.string().min(1).optional(),
        all: z.boolean().optional(),
      })
      .refine((v) => v.all || !!v.suggestionId, { message: "Specify suggestionId or all" })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<SuggestionMutationResult> => {
    const { supabase, userId } = context;
    const db = supabase as unknown as {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      from: (t: string) => any;
    };

    const { data: conv, error: convErr } = await db
      .from("conversations")
      .select("id, workspace_id, assigned_to, metadata")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (convErr) throw new Error(convErr.message);
    if (!conv) throw new Error("Conversation not found");

    const meta = (conv.metadata ?? {}) as Record<string, unknown>;
    const pending = readPendingSuggestions(meta);
    const targets = data.all ? pending : pending.filter((s) => s.id === data.suggestionId);
    if (targets.length === 0) {
      return { tasksCreated: [], notesCreated: [], pendingSuggestions: pending };
    }

    const { taskRows, pmTaskRows, noteRows } = await fetchExistingTasksAndNotes(
      db,
      data.conversationId,
    );
    const existingTaskTitles = [
      ...taskRows.filter((t) => !t.deleted_at).map((t) => t.title),
      ...pmTaskRows.map((t) => t.title),
    ];
    const existingNoteBodies = noteRows.filter((n) => !n.deleted_at).map((n) => n.body);

    const candidateTasks: ExtractedTask[] = targets
      .filter((s) => s.kind === "task" && s.title)
      .map((s) => ({
        title: s.title!,
        description: s.description ?? null,
        priority: s.priority ?? "normal",
        due_date: s.due_date ?? null,
      }));
    const candidateNotes: ExtractedNote[] = targets
      .filter((s) => s.kind === "note" && s.body)
      .map((s) => ({ body: s.body! }));

    const { newTasks, newNotes } = filterAndDedupeExtracted({
      tasks: candidateTasks,
      notes: candidateNotes,
      existingTaskTitles,
      existingNoteBodies,
    });

    const assignee = (conv.assigned_to as string | null) ?? userId;
    await insertTasksAndNotes({
      db,
      workspaceId: conv.workspace_id,
      conversationId: conv.id,
      userId,
      assignee,
      tasks: newTasks,
      notes: newNotes,
    });

    const handledIds = new Set(targets.map((s) => s.id));
    const remaining = pending.filter((s) => !handledIds.has(s.id));
    await patchConversationMetadata(db, conv.id, meta, {
      ai_action_suggestions: remaining,
    });

    return {
      tasksCreated: newTasks.map((t) => ({
        title: t.title,
        priority: t.priority,
        due_date: t.due_date ?? null,
      })),
      notesCreated: newNotes.map((n) => n.body),
      pendingSuggestions: remaining,
    };
  });

export const dismissConversationActionSuggestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        conversationId: z.string().uuid(),
        suggestionId: z.string().min(1).optional(),
        all: z.boolean().optional(),
      })
      .refine((v) => v.all || !!v.suggestionId, { message: "Specify suggestionId or all" })
      .parse(v),
  )
  .handler(
    async ({ data, context }): Promise<{ pendingSuggestions: PendingActionSuggestion[] }> => {
      const { supabase } = context;
      const db = supabase as unknown as {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        from: (t: string) => any;
      };

      const { data: conv, error: convErr } = await db
        .from("conversations")
        .select("id, metadata")
        .eq("id", data.conversationId)
        .maybeSingle();
      if (convErr) throw new Error(convErr.message);
      if (!conv) throw new Error("Conversation not found");

      const meta = (conv.metadata ?? {}) as Record<string, unknown>;
      const pending = readPendingSuggestions(meta);
      const targets = data.all ? pending : pending.filter((s) => s.id === data.suggestionId);
      if (targets.length === 0) return { pendingSuggestions: pending };

      const dismissedIds = new Set(targets.map((s) => s.id));
      const remaining = pending.filter((s) => !dismissedIds.has(s.id));
      const newlyDismissed = targets
        .map((s) => (s.kind === "task" ? s.title : s.body))
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      const nextDismissed = appendDismissedTexts(readDismissedSuggestions(meta), newlyDismissed);

      await patchConversationMetadata(db, conv.id, meta, {
        ai_action_suggestions: remaining,
        ai_action_dismissed: nextDismissed,
      });

      return { pendingSuggestions: remaining };
    },
  );

/**
 * Client side of AI task/note extraction (lib/ai/conversation-actions).
 *
 * - `useExtractConversationActions` — runs extraction (manual menu trigger or
 *   auto-run), respects workspace `conversation_actions_mode` ("suggest" | "auto" | "off"),
 *   and keeps React Query's conversation/task/note caches synchronized.
 * - `useAutoExtractConversationActions` — runs quietly when a conversation is
 *   opened with unanalyzed messages (skipped completely when mode === "off").
 * - `useApplyConversationActionSuggestion` / `useDismissConversationActionSuggestion` —
 *   1-click approval or dismissal for pending AI suggestions.
 */
import { useEffect, useMemo, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  applyConversationActionSuggestion,
  dismissConversationActionSuggestion,
  extractConversationActions,
  type ExtractedActionsResult,
} from "@/lib/ai/conversation-actions.functions";
import {
  readPendingSuggestions,
  resolveConversationActionsMode,
  type PendingActionSuggestion,
} from "@/lib/ai/conversation-actions-core";
import { useAiSettings } from "@/hooks/use-ai-settings";

type Conv = {
  id: string;
  workspace_id?: string;
  last_message_at?: string | null;
  metadata?: unknown;
};

// Survives ConversationHeader unmount/remount across conversation switches
// before React Query's background list refetch delivers the updated metadata.
const analyzedWatermarkMs = new Map<string, number>();
const inFlightConversations = new Set<string>();

function parseIsoMs(iso: unknown): number | null {
  if (typeof iso !== "string" || !iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function patchConversationMetadataInCache(
  data: unknown,
  conversationId: string,
  metaPatch: Record<string, unknown>,
): unknown {
  if (!data || typeof data !== "object") return data;
  const apply = (row: unknown) => {
    if (!row || typeof row !== "object") return row;
    const conv = row as Record<string, unknown>;
    if (conv.id !== conversationId) return row;
    const meta = (
      conv.metadata && typeof conv.metadata === "object" ? conv.metadata : {}
    ) as Record<string, unknown>;
    return {
      ...conv,
      metadata: {
        ...meta,
        ...metaPatch,
      },
    };
  };
  if (Array.isArray(data)) return data.map(apply);
  const paged = data as { pages?: unknown[][] };
  if (Array.isArray(paged.pages)) {
    return {
      ...paged,
      pages: paged.pages.map((page) => (Array.isArray(page) ? page.map(apply) : page)),
    };
  }
  if ("id" in data) return apply(data);
  return data;
}

function syncConversationMetadataCaches(
  qc: ReturnType<typeof useQueryClient>,
  conversationId: string,
  metaPatch: Record<string, unknown>,
) {
  const updater = (data: unknown) =>
    patchConversationMetadataInCache(data, conversationId, metaPatch);
  qc.setQueriesData({ queryKey: ["conversations"] }, updater);
  qc.setQueriesData({ queryKey: ["conversation"] }, updater);
}

function invalidateTaskAndNoteQueries(
  qc: ReturnType<typeof useQueryClient>,
  conversationId: string,
  tasksCount: number,
  notesCount: number,
) {
  if (tasksCount > 0) {
    qc.invalidateQueries({ queryKey: ["conversation-tasks", conversationId] });
    qc.invalidateQueries({ queryKey: ["unified-conversation-tasks", conversationId] });
    qc.invalidateQueries({ queryKey: ["conversation-open-task-counts"] });
    qc.invalidateQueries({ queryKey: ["task-board"] });
    qc.invalidateQueries({ queryKey: ["contact-tasks"] });
    qc.invalidateQueries({ queryKey: ["dash", "task-summary"] });
  }
  if (notesCount > 0) {
    qc.invalidateQueries({ queryKey: ["conversation-notes", conversationId] });
    qc.invalidateQueries({ queryKey: ["conversation-activity", conversationId] });
    qc.invalidateQueries({ queryKey: ["contact-notes"] });
  }
}

export function usePendingActionSuggestions(
  conversation: { metadata?: unknown } | null | undefined,
): PendingActionSuggestion[] {
  return useMemo(() => readPendingSuggestions(conversation?.metadata), [conversation?.metadata]);
}

export function useExtractConversationActions(conversationId: string | null | undefined) {
  const { t } = useTranslation("inbox");
  const qc = useQueryClient();
  const fn = useServerFn(extractConversationActions);

  return useMutation({
    mutationFn: async (opts: { force: boolean; silent?: boolean }) => {
      if (!conversationId) throw new Error("No conversation selected");
      inFlightConversations.add(conversationId);
      try {
        const res = await fn({ data: { conversationId, force: opts.force } });
        return { res, silent: !!opts.silent };
      } finally {
        inFlightConversations.delete(conversationId);
      }
    },
    onSuccess: ({ res, silent }) => {
      if (conversationId) {
        const metaPatch: Record<string, unknown> = {
          ai_action_suggestions: res.pendingSuggestions,
        };
        if (res.analyzedUpTo) {
          const stampedMs = parseIsoMs(res.analyzedUpTo);
          if (stampedMs !== null) {
            const prev = analyzedWatermarkMs.get(conversationId) ?? -Infinity;
            if (stampedMs > prev) analyzedWatermarkMs.set(conversationId, stampedMs);
          }
          metaPatch.ai_actions_at = res.analyzedUpTo;
          metaPatch.ai_actions_msg_at = res.analyzedUpTo;
        }
        syncConversationMetadataCaches(qc, conversationId, metaPatch);
        invalidateTaskAndNoteQueries(
          qc,
          conversationId,
          res.tasksCreated.length,
          res.notesCreated.length,
        );
      }

      const taskCount = res.tasksCreated.length;
      const noteCount = res.notesCreated.length;
      if (taskCount || noteCount) {
        const parts: string[] = [];
        if (taskCount) parts.push(t("aiActions.toasts.taskLabel", { count: taskCount }));
        if (noteCount) parts.push(t("aiActions.toasts.noteLabel", { count: noteCount }));
        toast.success(t("aiActions.toasts.addedSummary", { items: parts.join(" & ") }), {
          description: res.tasksCreated
            .slice(0, 3)
            .map((item) => `• ${item.title}`)
            .join("\n"),
        });
      } else if (!silent) {
        if (res.suggestionsAdded.length > 0) {
          toast.success(
            t("aiActions.toasts.suggestionsReady", { count: res.suggestionsAdded.length }),
          );
        } else {
          toast.info(t("aiActions.toasts.noneFound"));
        }
      }
    },
    onError: (e, vars) => {
      if (vars.silent) return;
      toast.error(e instanceof Error ? e.message : t("aiActions.toasts.analyzeFailed"));
    },
  });
}

export function useApplyConversationActionSuggestion(conversationId: string | null | undefined) {
  const { t } = useTranslation("inbox");
  const qc = useQueryClient();
  const fn = useServerFn(applyConversationActionSuggestion);

  return useMutation({
    mutationFn: async (opts: { suggestionId?: string; all?: boolean }) => {
      if (!conversationId) throw new Error("No conversation selected");
      return fn({ data: { conversationId, ...opts } });
    },
    onSuccess: (res) => {
      if (!conversationId) return;
      syncConversationMetadataCaches(qc, conversationId, {
        ai_action_suggestions: res.pendingSuggestions,
      });
      const taskCount = res.tasksCreated.length;
      const noteCount = res.notesCreated.length;
      invalidateTaskAndNoteQueries(qc, conversationId, taskCount, noteCount);

      if (taskCount || noteCount) {
        const parts: string[] = [];
        if (taskCount) parts.push(t("aiActions.toasts.taskLabel", { count: taskCount }));
        if (noteCount) parts.push(t("aiActions.toasts.noteLabel", { count: noteCount }));
        toast.success(t("aiActions.toasts.approvedSummary", { items: parts.join(" & ") }));
      } else {
        toast.info(t("aiActions.toasts.nothingNewToAdd"));
      }
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : t("aiActions.toasts.applyFailed"));
    },
  });
}

export function useDismissConversationActionSuggestion(conversationId: string | null | undefined) {
  const { t } = useTranslation("inbox");
  const qc = useQueryClient();
  const fn = useServerFn(dismissConversationActionSuggestion);

  return useMutation({
    mutationFn: async (opts: { suggestionId?: string; all?: boolean }) => {
      if (!conversationId) throw new Error("No conversation selected");
      return fn({ data: { conversationId, ...opts } });
    },
    onSuccess: (res) => {
      if (!conversationId) return;
      syncConversationMetadataCaches(qc, conversationId, {
        ai_action_suggestions: res.pendingSuggestions,
      });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : t("aiActions.toasts.dismissFailed"));
    },
  });
}

export function useAutoExtractConversationActions(conversation: Conv | null | undefined) {
  const extract = useExtractConversationActions(conversation?.id);
  const aiSettingsQ = useAiSettings(conversation?.workspace_id);
  const mode = resolveConversationActionsMode(
    (aiSettingsQ.data?.config as Record<string, unknown> | undefined) ?? null,
  );
  const attempted = useRef(new Set<string>());
  const meta = (conversation?.metadata ?? {}) as Record<string, unknown>;
  const lastAt = conversation?.last_message_at ?? null;
  const lastAtMs = parseIsoMs(lastAt);
  const metaWatermarkMs =
    parseIsoMs(meta.ai_actions_msg_at) ?? parseIsoMs(meta.ai_actions_at) ?? null;
  const sessionWatermarkMs = conversation?.id
    ? (analyzedWatermarkMs.get(conversation.id) ?? null)
    : null;
  const effectiveWatermarkMs =
    metaWatermarkMs !== null && sessionWatermarkMs !== null
      ? Math.max(metaWatermarkMs, sessionWatermarkMs)
      : (metaWatermarkMs ?? sessionWatermarkMs);

  const stamp = conversation && lastAt ? `${conversation.id}:${lastAt}` : null;
  const upToDate =
    lastAtMs !== null && effectiveWatermarkMs !== null && lastAtMs <= effectiveWatermarkMs;

  useEffect(() => {
    // Wait until workspace AI settings load so "off" never triggers an initial run.
    if (conversation?.workspace_id && aiSettingsQ.isLoading) return;
    if (mode === "off") return;
    if (!conversation?.id || !stamp || upToDate || attempted.current.has(stamp)) return;
    if (inFlightConversations.has(conversation.id) || extract.isPending) return;
    // Let the thread settle so rapid switching or chat bursts don't fire prematurely.
    const timer = window.setTimeout(() => {
      if (inFlightConversations.has(conversation.id)) return;
      attempted.current.add(stamp);
      extract.mutate({ force: false, silent: true });
    }, 3500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id, conversation?.workspace_id, aiSettingsQ.isLoading, mode, stamp, upToDate]);
}

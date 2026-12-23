import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import * as React from "react";
import {
  listAutomationConfig,
  updateAutomationConfig,
  bulkUpdateAutomationConfig,
  listSuggestions,
  listAnalyzableEntities,
  analyzeAndSuggest,
  applySuggestion,
  rejectSuggestion,
  bulkSuggestionsAction,
  AUTOMATION_TYPES,
  AUTOMATION_META,
  type AutomationType,
  type AutomationCategory,
  type AnalyzableEntityType,
  type AutomationConfig,
  type AutomationSuggestion,
} from "@/lib/ai/automations.functions";

export { AUTOMATION_TYPES, AUTOMATION_META };
export type {
  AutomationType,
  AutomationCategory,
  AnalyzableEntityType,
  AutomationConfig,
  AutomationSuggestion,
};

export function useAutomationConfig(workspaceId: string | undefined) {
  const fn = useServerFn(listAutomationConfig);
  return useQuery({
    queryKey: ["ai-automation-config", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useUpdateAutomationConfig(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(updateAutomationConfig);
  return useMutation({
    mutationFn: (input: {
      automationType: AutomationType;
      enabled?: boolean;
      requireConfirmation?: boolean;
      autoApplyThreshold?: number | null;
      config?: Record<string, unknown>;
    }) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-config", workspaceId] }),
  });
}

export function useBulkUpdateAutomationConfig(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(bulkUpdateAutomationConfig);
  return useMutation({
    mutationFn: (input: { enabled: boolean; types?: AutomationType[] }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-config", workspaceId] }),
  });
}

export function useAnalyzableEntities(
  workspaceId: string | undefined,
  entityType: AnalyzableEntityType,
  enabled = true,
) {
  const fn = useServerFn(listAnalyzableEntities);
  return useQuery({
    queryKey: ["ai-analyzable-entities", workspaceId, entityType],
    enabled: !!workspaceId && enabled,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, entityType } }),
  });
}

export function useSuggestions(
  workspaceId: string | undefined,
  opts: {
    status?: "pending" | "approved" | "applied" | "rejected" | "failed" | "expired" | "all";
    entityType?: string;
    entityId?: string;
    limit?: number;
  } = {},
) {
  const fn = useServerFn(listSuggestions);
  const qc = useQueryClient();
  const key = ["ai-automation-suggestions", workspaceId, opts];

  React.useEffect(() => {
    if (!workspaceId) return;
    const ch = supabase
      .channel(`ai-sug:${workspaceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "ai_automation_suggestions",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => qc.invalidateQueries({ queryKey: ["ai-automation-suggestions", workspaceId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [workspaceId, qc]);

  return useQuery({
    queryKey: key,
    enabled: !!workspaceId,
    queryFn: () =>
      fn({
        data: {
          workspaceId: workspaceId!,
          status: opts.status ?? "pending",
          entityType: opts.entityType,
          entityId: opts.entityId,
          limit: opts.limit,
        },
      }),
  });
}

export function useAnalyzeAndSuggest(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(analyzeAndSuggest);
  return useMutation({
    mutationFn: (input: {
      entityType: AnalyzableEntityType;
      entityId: string;
      types?: AutomationType[];
    }) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-suggestions", workspaceId] }),
  });
}

export function useApplySuggestion(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(applySuggestion);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-suggestions", workspaceId] }),
  });
}

export function useRejectSuggestion(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(rejectSuggestion);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-suggestions", workspaceId] }),
  });
}

export function useBulkSuggestionsAction(workspaceId: string | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(bulkSuggestionsAction);
  return useMutation({
    mutationFn: (input: { action: "apply" | "reject"; ids: string[] }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-automation-suggestions", workspaceId] }),
  });
}

export function useAutomationConfigMap(workspaceId: string | undefined) {
  const q = useAutomationConfig(workspaceId);
  const map = useMemo(() => {
    const m = new Map<AutomationType, AutomationConfig>();
    for (const c of q.data ?? []) m.set(c.automationType, c);
    return m;
  }, [q.data]);
  return { ...q, map };
}

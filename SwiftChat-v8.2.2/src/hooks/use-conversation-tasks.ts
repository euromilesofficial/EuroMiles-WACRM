import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";

export type ConversationTask = {
  id: string;
  title: string;
  status: "open" | "in_progress" | "completed" | "cancelled";
  priority: "low" | "normal" | "high" | "urgent";
  due_at: string | null;
};

export type UnifiedConversationTask = {
  id: string;
  kind: "crm" | "project";
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  due?: string | null;
  created_at?: string;
  projectId?: string;
  projectName?: string;
  projectColor?: string;
};

export function useConversationTasks(conversationId: string | null | undefined) {
  return useQuery({
    queryKey: ["conversation-tasks", conversationId],
    enabled: !!conversationId,
    queryFn: async (): Promise<ConversationTask[]> => {
      const { data, error } = await (sbAny(supabase).from("tasks") as any)
        .select("id,title,status,priority,due_at")
        .eq("entity_type", "conversation")
        .eq("entity_id", conversationId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ConversationTask[];
    },
  });
}

/**
 * Unified tasks: queries BOTH CRM tasks (`tasks` table) and Project Management
 * tasks (`pm_tasks` table) linked to this conversation and contact, providing
 * complete visibility across sales follow-ups and technical project deliverables.
 */
export function useUnifiedConversationTasks(
  conversationId: string | null | undefined,
  contactId?: string | null,
  workspaceId?: string | null,
) {
  return useQuery({
    queryKey: ["unified-conversation-tasks", conversationId, contactId, workspaceId],
    enabled: !!conversationId,
    queryFn: async (): Promise<UnifiedConversationTask[]> => {
      // 1. CRM Tasks
      const crmPromise = (sbAny(supabase).from("tasks") as any)
        .select("id, title, description, status, priority, due_at, created_at")
        .eq("entity_type", "conversation")
        .eq("entity_id", conversationId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      // 2. Project Management (PM) Tasks
      const pmScope = [`conversation_id.eq.${conversationId}`];
      if (contactId) {
        pmScope.push(`contact_id.eq.${contactId}`);
      }
      let pmQuery = (sbAny(supabase).from("pm_tasks") as any).select(
        "id, title, description, status, priority, due_date, project_id, created_at",
      );
      if (workspaceId) {
        pmQuery = pmQuery.eq("workspace_id", workspaceId);
      }
      pmQuery = pmQuery.or(pmScope.join(",")).order("created_at", { ascending: false });

      const [crmRes, pmRes] = await Promise.all([crmPromise, pmQuery]);
      if (crmRes.error) throw crmRes.error;
      const pmRows = (pmRes.data ?? []) as any[];

      // Fetch project names if PM tasks exist
      const projectIds = [...new Set(pmRows.map((t) => t.project_id).filter(Boolean))];
      const projectMap = new Map<string, { name: string; color?: string }>();
      if (projectIds.length) {
        const { data: pRows } = await (sbAny(supabase).from("pm_projects") as any)
          .select("id, name, color")
          .in("id", projectIds);
        for (const p of pRows ?? []) {
          projectMap.set(p.id, { name: p.name, color: p.color });
        }
      }

      const crmTasks: UnifiedConversationTask[] = (crmRes.data ?? []).map((t: any) => ({
        id: t.id,
        kind: "crm",
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        due: t.due_at,
        created_at: t.created_at,
      }));

      const projectTasks: UnifiedConversationTask[] = pmRows.map((t: any) => ({
        id: t.id,
        kind: "project",
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        due: t.due_date,
        created_at: t.created_at,
        projectId: t.project_id,
        projectName: projectMap.get(t.project_id)?.name ?? "Project",
        projectColor: projectMap.get(t.project_id)?.color,
      }));

      return [...projectTasks, ...crmTasks].sort((a, b) => {
        const da = a.created_at ? new Date(a.created_at).getTime() : 0;
        const db = b.created_at ? new Date(b.created_at).getTime() : 0;
        return db - da;
      });
    },
  });
}

/**
 * Open-task counts for many conversations in one query, so the inbox list
 * does not issue one request per row. Returns conversationId -> open count.
 */
export function useOpenTaskCounts(conversationIds: string[]) {
  const key = [...conversationIds].sort().join(",");
  return useQuery({
    queryKey: ["conversation-open-task-counts", key],
    enabled: conversationIds.length > 0,
    staleTime: 30_000,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await (sbAny(supabase).from("tasks") as any)
        .select("entity_id")
        .eq("entity_type", "conversation")
        .in("entity_id", conversationIds)
        .in("status", ["open", "in_progress"])
        .is("deleted_at", null);
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of (data ?? []) as { entity_id: string }[]) {
        counts[row.entity_id] = (counts[row.entity_id] ?? 0) + 1;
      }
      return counts;
    },
  });
}

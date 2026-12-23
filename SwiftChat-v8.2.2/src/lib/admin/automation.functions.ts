/**
 * Super Admin — Cross-Tenant Automation, AI Chatbots & Knowledge Base Control Plane.
 *
 * Governs workflow automations (activate / pause / archive), workflow run logs
 * & failures, AI Chatbots (kill switch via `disabled_at` / `disabled_reason`),
 * chatbot webhooks, shared templates, and KB training articles (`is_training`).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  requireAdminRead,
  requireAdminWrite,
  resolveWorkspaceNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export interface AutomationAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  triggerType: string | null;
  status: "draft" | "active" | "paused";
  runsCount: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface WorkflowRunAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  automationId: string;
  automationName: string;
  status: string;
  triggerSource: string | null;
  durationMs: number | null;
  error: string | null;
  startedAt: string;
}

export interface ChatbotAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  status: "draft" | "active" | "paused" | "archived";
  model: string | null;
  ragEnabled: boolean;
  totalSessions: number;
  totalMessages: number;
  disabledAt: string | null;
  disabledReason: string | null;
  createdAt: string;
}

export interface KbArticleAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  title: string;
  status: "draft" | "published" | "archived";
  isTraining: boolean;
  isFaq: boolean;
  aiUseCount: number;
  viewCount: number;
  updatedAt: string;
}

export interface AutomationTemplateAdminItem {
  id: string;
  kind: "workflow" | "chatbot";
  workspaceId: string | null;
  workspaceName: string;
  name: string;
  category: string | null;
  isFeatured: boolean;
  usageCount: number;
  createdAt: string;
}

export interface AutomationAdminOverview {
  kpis: {
    activeAutomations: number;
    totalAutomations: number;
    failedRuns: number;
    totalRuns: number;
    activeChatbots: number;
    disabledChatbots: number;
    chatbotMessages: number;
    kbTrainingArticles: number;
    templatesCount: number;
  };
  automations: AutomationAdminItem[];
  runs: WorkflowRunAdminItem[];
  chatbots: ChatbotAdminItem[];
  kbArticles: KbArticleAdminItem[];
  templates: AutomationTemplateAdminItem[];
  tableNotices: string[];
}

export const getAutomationAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AutomationAdminOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [automationRows, runRows, chatbotRows, kbRows, wfTemplateRows, botTemplateRows] =
      await Promise.all([
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          trigger_type: string | null;
          status: AutomationAdminItem["status"];
          runs_count: number | null;
          last_run_at: string | null;
          last_run_status: string | null;
          archived_at: string | null;
          created_at: string;
        }>(
          "automations",
          () =>
            admin
              .from("automations")
              .select(
                "id, workspace_id, name, trigger_type, status, runs_count, last_run_at, last_run_status, archived_at, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          automation_id: string;
          status: string;
          trigger_source: string | null;
          duration_ms: number | null;
          error: string | null;
          started_at: string;
        }>(
          "workflow_runs",
          () =>
            admin
              .from("workflow_runs")
              .select(
                "id, workspace_id, automation_id, status, trigger_source, duration_ms, error, started_at",
              )
              .order("started_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          status: ChatbotAdminItem["status"];
          model: string | null;
          rag_enabled: boolean | null;
          total_sessions: number | null;
          total_messages: number | null;
          disabled_at: string | null;
          disabled_reason: string | null;
          created_at: string;
        }>(
          "chatbots",
          () =>
            admin
              .from("chatbots")
              .select(
                "id, workspace_id, name, status, model, rag_enabled, total_sessions, total_messages, disabled_at, disabled_reason, created_at",
              )
              .is("deleted_at", null)
              .order("created_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          title: string;
          status: KbArticleAdminItem["status"];
          is_training: boolean | null;
          is_faq: boolean | null;
          ai_use_count: number | null;
          view_count: number | null;
          updated_at: string;
        }>(
          "kb_articles",
          () =>
            admin
              .from("kb_articles")
              .select(
                "id, workspace_id, title, status, is_training, is_faq, ai_use_count, view_count, updated_at",
              )
              .is("archived_at", null)
              .order("updated_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string | null;
          name: string;
          category: string | null;
          is_featured: boolean | null;
          usage_count: number | null;
          created_at: string;
        }>(
          "workflow_templates",
          () =>
            admin
              .from("workflow_templates")
              .select("id, workspace_id, name, category, is_featured, usage_count, created_at")
              .order("usage_count", { ascending: false })
              .limit(100),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string | null;
          name: string;
          category: string | null;
          is_featured: boolean | null;
          usage_count: number | null;
          created_at: string;
        }>(
          "chatbot_templates",
          () =>
            admin
              .from("chatbot_templates")
              .select("id, workspace_id, name, category, is_featured, usage_count, created_at")
              .order("usage_count", { ascending: false })
              .limit(100),
          tableNotices,
        ),
      ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [
        ...automationRows.map((a) => a.workspace_id),
        ...runRows.map((r) => r.workspace_id),
        ...chatbotRows.map((c) => c.workspace_id),
        ...kbRows.map((k) => k.workspace_id),
        ...wfTemplateRows.map((t) => t.workspace_id),
        ...botTemplateRows.map((t) => t.workspace_id),
      ],
      tableNotices,
    );

    const autoNameMap = new Map(automationRows.map((a) => [a.id, a.name]));

    const automations: AutomationAdminItem[] = automationRows.map((a) => ({
      id: a.id,
      workspaceId: a.workspace_id,
      workspaceName: workspaceLabel(wsMap, a.workspace_id),
      name: a.name,
      triggerType: a.trigger_type,
      status: a.status,
      runsCount: Number(a.runs_count ?? 0),
      lastRunAt: a.last_run_at,
      lastRunStatus: a.last_run_status,
      archivedAt: a.archived_at,
      createdAt: a.created_at,
    }));

    const runs: WorkflowRunAdminItem[] = runRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      automationId: r.automation_id,
      automationName: autoNameMap.get(r.automation_id) ?? r.automation_id.slice(0, 8),
      status: r.status,
      triggerSource: r.trigger_source,
      durationMs: r.duration_ms,
      error: r.error,
      startedAt: r.started_at,
    }));

    const chatbots: ChatbotAdminItem[] = chatbotRows.map((b) => ({
      id: b.id,
      workspaceId: b.workspace_id,
      workspaceName: workspaceLabel(wsMap, b.workspace_id),
      name: b.name,
      status: b.status,
      model: b.model,
      ragEnabled: Boolean(b.rag_enabled),
      totalSessions: Number(b.total_sessions ?? 0),
      totalMessages: Number(b.total_messages ?? 0),
      disabledAt: b.disabled_at,
      disabledReason: b.disabled_reason,
      createdAt: b.created_at,
    }));

    const kbArticles: KbArticleAdminItem[] = kbRows.map((k) => ({
      id: k.id,
      workspaceId: k.workspace_id,
      workspaceName: workspaceLabel(wsMap, k.workspace_id),
      title: k.title,
      status: k.status,
      isTraining: Boolean(k.is_training),
      isFaq: Boolean(k.is_faq),
      aiUseCount: Number(k.ai_use_count ?? 0),
      viewCount: Number(k.view_count ?? 0),
      updatedAt: k.updated_at,
    }));

    const templates: AutomationTemplateAdminItem[] = [
      ...wfTemplateRows.map((t) => ({
        id: t.id,
        kind: "workflow" as const,
        workspaceId: t.workspace_id,
        workspaceName: workspaceLabel(wsMap, t.workspace_id),
        name: t.name,
        category: t.category,
        isFeatured: Boolean(t.is_featured),
        usageCount: Number(t.usage_count ?? 0),
        createdAt: t.created_at,
      })),
      ...botTemplateRows.map((t) => ({
        id: t.id,
        kind: "chatbot" as const,
        workspaceId: t.workspace_id,
        workspaceName: workspaceLabel(wsMap, t.workspace_id),
        name: t.name,
        category: t.category,
        isFeatured: Boolean(t.is_featured),
        usageCount: Number(t.usage_count ?? 0),
        createdAt: t.created_at,
      })),
    ];

    return {
      kpis: {
        activeAutomations: automations.filter((a) => a.status === "active" && !a.archivedAt).length,
        totalAutomations: automations.length,
        failedRuns: runs.filter((r) => r.status === "failed" || Boolean(r.error)).length,
        totalRuns: runs.length,
        activeChatbots: chatbots.filter((c) => c.status === "active" && !c.disabledAt).length,
        disabledChatbots: chatbots.filter((c) => Boolean(c.disabledAt)).length,
        chatbotMessages: chatbots.reduce((sum, c) => sum + c.totalMessages, 0),
        kbTrainingArticles: kbArticles.filter((a) => a.isTraining).length,
        templatesCount: templates.length,
      },
      automations,
      runs,
      chatbots,
      kbArticles,
      templates,
      tableNotices,
    };
  });

export const mutateAutomationEntityAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        entity: z.enum(["automation", "chatbot", "kb_article", "wf_template", "bot_template"]),
        id: z.string().uuid(),
        action: z.string().min(1).max(40),
        reason: z.string().max(300).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();

    if (data.entity === "automation") {
      const patch =
        data.action === "activate"
          ? { status: "active", archived_at: null }
          : data.action === "archive"
            ? { status: "paused", archived_at: now }
            : { status: "paused" };
      const { error } = await admin
        .from("automations")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "chatbot") {
      const patch =
        data.action === "disable"
          ? {
              status: "paused",
              disabled_at: now,
              disabled_reason: data.reason || "Disabled by Super Admin kill switch.",
            }
          : { status: "active", disabled_at: null, disabled_reason: null };
      const { error } = await admin
        .from("chatbots")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "kb_article") {
      const patch =
        data.action === "archive"
          ? { status: "archived", archived_at: now, is_training: false }
          : data.action === "enable_training"
            ? { is_training: true }
            : { is_training: false };
      const { error } = await admin
        .from("kb_articles")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    const table = data.entity === "wf_template" ? "workflow_templates" : "chatbot_templates";
    const { error } = await admin
      .from(table)
      .update({ is_featured: data.action === "feature", updated_at: now })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Super Admin — Cross-Tenant Communications Ops (Inbox Conversations, Escalations & CSAT).
 *
 * Supplements the Platform Broadcast & System Templates tools in `/admin/communications`
 * with tenant-wide conversation oversight, AI handoff overrides, and CSAT survey governance.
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

export interface ConversationAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  subject: string | null;
  lastMessagePreview: string | null;
  channel: string;
  status: string;
  priority: string | null;
  escalationLevel: number | null;
  handoffState: string | null;
  aiEnabled: boolean;
  ticketNumber: string | null;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface CsatSurveyAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  channel: string | null;
  surveyType: string;
  question: string | null;
  isActive: boolean;
  responseCount: number;
  avgRating: number | null;
  createdAt: string;
}

export interface CommsOpsOverview {
  kpis: {
    openConversations: number;
    escalatedCount: number;
    aiActiveConversations: number;
    activeSurveys: number;
    totalSurveys: number;
    avgCsatRating: number | null;
    totalCsatResponses: number;
  };
  conversations: ConversationAdminItem[];
  surveys: CsatSurveyAdminItem[];
  tableNotices: string[];
}

export const getCommsOpsOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CommsOpsOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [convs, surveys, responses] = await Promise.all([
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        subject: string | null;
        last_message_preview: string | null;
        channel: string;
        status: string;
        priority: string | null;
        escalation_level: number | null;
        handoff_state: string | null;
        ai_enabled: boolean | null;
        ticket_number: string | null;
        last_message_at: string | null;
        created_at: string;
      }>(
        "conversations",
        () =>
          admin
            .from("conversations")
            .select(
              "id, workspace_id, subject, last_message_preview, channel, status, priority, escalation_level, handoff_state, ai_enabled, ticket_number, last_message_at, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(250),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        name: string;
        channel: string | null;
        survey_type: string;
        question: string | null;
        is_active: boolean;
        created_at: string;
      }>(
        "csat_surveys",
        () =>
          admin
            .from("csat_surveys")
            .select("id, workspace_id, name, channel, survey_type, question, is_active, created_at")
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        survey_id: string | null;
        rating: number | null;
      }>(
        "csat_responses",
        () => admin.from("csat_responses").select("id, survey_id, rating").limit(1000),
        tableNotices,
      ),
    ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [...convs.map((c) => c.workspace_id), ...surveys.map((s) => s.workspace_id)],
      tableNotices,
    );

    const ratingBuckets = new Map<string, { sum: number; count: number }>();
    let globalSum = 0;
    let globalCount = 0;
    for (const r of responses) {
      if (typeof r.rating === "number") {
        globalSum += r.rating;
        globalCount += 1;
        if (r.survey_id) {
          const b = ratingBuckets.get(r.survey_id) ?? { sum: 0, count: 0 };
          b.sum += r.rating;
          b.count += 1;
          ratingBuckets.set(r.survey_id, b);
        }
      }
    }

    const mappedConvs: ConversationAdminItem[] = convs.map((c) => ({
      id: c.id,
      workspaceId: c.workspace_id,
      workspaceName: workspaceLabel(wsMap, c.workspace_id),
      subject: c.subject,
      lastMessagePreview: c.last_message_preview,
      channel: c.channel,
      status: c.status,
      priority: c.priority,
      escalationLevel: c.escalation_level,
      handoffState: c.handoff_state,
      aiEnabled: Boolean(c.ai_enabled),
      ticketNumber: c.ticket_number,
      lastMessageAt: c.last_message_at,
      createdAt: c.created_at,
    }));

    const mappedSurveys: CsatSurveyAdminItem[] = surveys.map((s) => {
      const b = ratingBuckets.get(s.id);
      return {
        id: s.id,
        workspaceId: s.workspace_id,
        workspaceName: workspaceLabel(wsMap, s.workspace_id),
        name: s.name,
        channel: s.channel,
        surveyType: s.survey_type,
        question: s.question,
        isActive: Boolean(s.is_active),
        responseCount: b?.count ?? 0,
        avgRating: b && b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : null,
        createdAt: s.created_at,
      };
    });

    return {
      kpis: {
        openConversations: mappedConvs.filter((c) => c.status === "open" || c.status === "pending")
          .length,
        escalatedCount: mappedConvs.filter(
          (c) => (c.escalationLevel ?? 0) > 0 || c.priority === "urgent" || c.priority === "high",
        ).length,
        aiActiveConversations: mappedConvs.filter((c) => c.aiEnabled).length,
        activeSurveys: mappedSurveys.filter((s) => s.isActive).length,
        totalSurveys: mappedSurveys.length,
        avgCsatRating: globalCount > 0 ? Number((globalSum / globalCount).toFixed(2)) : null,
        totalCsatResponses: responses.length,
      },
      conversations: mappedConvs,
      surveys: mappedSurveys,
      tableNotices,
    };
  });

export const mutateConversationAdminState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["resolve", "reopen", "close", "enable_ai", "disable_ai"]),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();
    const patchMap: Record<typeof data.action, Record<string, unknown>> = {
      resolve: {
        status: "resolved",
        resolved_at: now,
        resolved_by: context.userId,
        updated_at: now,
      },
      reopen: { status: "open", resolved_at: null, updated_at: now },
      close: { status: "closed", updated_at: now },
      enable_ai: { ai_enabled: true, updated_at: now },
      disable_ai: { ai_enabled: false, updated_at: now },
    };
    const { error } = await admin
      .from("conversations")
      .update(patchMap[data.action])
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleCsatSurveyAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => z.object({ id: z.string().uuid(), isActive: z.boolean() }).parse(v))
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const { error } = await admin
      .from("csat_surveys")
      .update({ is_active: data.isActive, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

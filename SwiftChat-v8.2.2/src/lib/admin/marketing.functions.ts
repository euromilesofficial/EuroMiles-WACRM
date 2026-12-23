/**
 * Super Admin — Cross-Tenant Marketing Governance Control Plane.
 *
 * Manages Campaigns (approval, pause, resume, archive), Drip Sequences,
 * Social Studio Queue (approval & cancellation), Contact Lists / Segments,
 * and Shared Campaign Templates across every tenant workspace.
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

export interface CampaignAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  channel: string;
  status: string;
  approvalStatus: string;
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  clickedCount: number;
  scheduledAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface DripAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  triggerType: string | null;
  status: string;
  enrolledCount: number;
  completedCount: number;
  createdAt: string;
}

export interface SocialPostAdminItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  caption: string | null;
  contentType: string;
  status: string;
  approvalStatus: string;
  lastError: string | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface AudienceListAdminItem {
  id: string;
  kind: "list" | "segment" | "template";
  workspaceId: string;
  workspaceName: string;
  name: string;
  meta: string;
  countValue: number;
  isShared?: boolean;
  createdAt: string;
}

export interface MarketingAdminOverview {
  kpis: {
    campaignsTotal: number;
    runningOrScheduled: number;
    pendingApproval: number;
    totalSent: number;
    dripActive: number;
    dripEnrolled: number;
    socialScheduledOrPending: number;
    audienceListsAndSegments: number;
  };
  campaigns: CampaignAdminItem[];
  drips: DripAdminItem[];
  socialPosts: SocialPostAdminItem[];
  audiencesAndTemplates: AudienceListAdminItem[];
  tableNotices: string[];
}

export const getMarketingAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MarketingAdminOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [campaignRows, dripRows, socialRows, listRows, segmentRows, templateRows] =
      await Promise.all([
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          channel: string;
          status: string;
          approval_status: string | null;
          total_recipients: number | null;
          sent_count: number | null;
          delivered_count: number | null;
          failed_count: number | null;
          clicked_count: number | null;
          scheduled_at: string | null;
          archived_at: string | null;
          created_at: string;
        }>(
          "campaigns",
          () =>
            admin
              .from("campaigns")
              .select(
                "id, workspace_id, name, channel, status, approval_status, total_recipients, sent_count, delivered_count, failed_count, clicked_count, scheduled_at, archived_at, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          trigger_type: string | null;
          status: string;
          enrolled_count: number | null;
          completed_count: number | null;
          created_at: string;
        }>(
          "drip_sequences",
          () =>
            admin
              .from("drip_sequences")
              .select(
                "id, workspace_id, name, trigger_type, status, enrolled_count, completed_count, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          caption: string | null;
          content_type: string;
          status: string;
          approval_status: string | null;
          last_error: string | null;
          scheduled_at: string | null;
          published_at: string | null;
          created_at: string;
        }>(
          "social_posts",
          () =>
            admin
              .from("social_posts")
              .select(
                "id, workspace_id, caption, content_type, status, approval_status, last_error, scheduled_at, published_at, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(200),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          type: string | null;
          member_count: number | null;
          created_at: string;
        }>(
          "contact_lists",
          () =>
            admin
              .from("contact_lists")
              .select("id, workspace_id, name, type, member_count, created_at")
              .order("created_at", { ascending: false })
              .limit(150),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          entity_type: string | null;
          is_dynamic: boolean | null;
          created_at: string;
        }>(
          "crm_segments",
          () =>
            admin
              .from("crm_segments")
              .select("id, workspace_id, name, entity_type, is_dynamic, created_at")
              .is("deleted_at", null)
              .order("created_at", { ascending: false })
              .limit(150),
          tableNotices,
        ),
        safeAdminQuery<{
          id: string;
          workspace_id: string;
          name: string;
          channel: string;
          category: string | null;
          is_shared: boolean | null;
          usage_count: number | null;
          created_at: string;
        }>(
          "campaign_templates",
          () =>
            admin
              .from("campaign_templates")
              .select(
                "id, workspace_id, name, channel, category, is_shared, usage_count, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(150),
          tableNotices,
        ),
      ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [
        ...campaignRows.map((c) => c.workspace_id),
        ...dripRows.map((d) => d.workspace_id),
        ...socialRows.map((s) => s.workspace_id),
        ...listRows.map((l) => l.workspace_id),
        ...segmentRows.map((s) => s.workspace_id),
        ...templateRows.map((t) => t.workspace_id),
      ],
      tableNotices,
    );

    const campaigns: CampaignAdminItem[] = campaignRows.map((c) => ({
      id: c.id,
      workspaceId: c.workspace_id,
      workspaceName: workspaceLabel(wsMap, c.workspace_id),
      name: c.name,
      channel: c.channel,
      status: c.status,
      approvalStatus: c.approval_status ?? "not_required",
      totalRecipients: Number(c.total_recipients ?? 0),
      sentCount: Number(c.sent_count ?? 0),
      deliveredCount: Number(c.delivered_count ?? 0),
      failedCount: Number(c.failed_count ?? 0),
      clickedCount: Number(c.clicked_count ?? 0),
      scheduledAt: c.scheduled_at,
      archivedAt: c.archived_at,
      createdAt: c.created_at,
    }));

    const drips: DripAdminItem[] = dripRows.map((d) => ({
      id: d.id,
      workspaceId: d.workspace_id,
      workspaceName: workspaceLabel(wsMap, d.workspace_id),
      name: d.name,
      triggerType: d.trigger_type,
      status: d.status,
      enrolledCount: Number(d.enrolled_count ?? 0),
      completedCount: Number(d.completed_count ?? 0),
      createdAt: d.created_at,
    }));

    const socialPosts: SocialPostAdminItem[] = socialRows.map((s) => ({
      id: s.id,
      workspaceId: s.workspace_id,
      workspaceName: workspaceLabel(wsMap, s.workspace_id),
      caption: s.caption,
      contentType: s.content_type,
      status: s.status,
      approvalStatus: s.approval_status ?? "not_required",
      lastError: s.last_error,
      scheduledAt: s.scheduled_at,
      publishedAt: s.published_at,
      createdAt: s.created_at,
    }));

    const audiencesAndTemplates: AudienceListAdminItem[] = [
      ...listRows.map((l) => ({
        id: l.id,
        kind: "list" as const,
        workspaceId: l.workspace_id,
        workspaceName: workspaceLabel(wsMap, l.workspace_id),
        name: l.name,
        meta: l.type || "static",
        countValue: Number(l.member_count ?? 0),
        createdAt: l.created_at,
      })),
      ...segmentRows.map((s) => ({
        id: s.id,
        kind: "segment" as const,
        workspaceId: s.workspace_id,
        workspaceName: workspaceLabel(wsMap, s.workspace_id),
        name: s.name,
        meta: `${s.entity_type || "contact"} · ${s.is_dynamic ? "dynamic" : "static"}`,
        countValue: 0,
        createdAt: s.created_at,
      })),
      ...templateRows.map((t) => ({
        id: t.id,
        kind: "template" as const,
        workspaceId: t.workspace_id,
        workspaceName: workspaceLabel(wsMap, t.workspace_id),
        name: t.name,
        meta: `${t.channel}${t.category ? ` · ${t.category}` : ""}`,
        countValue: Number(t.usage_count ?? 0),
        isShared: Boolean(t.is_shared),
        createdAt: t.created_at,
      })),
    ];

    return {
      kpis: {
        campaignsTotal: campaigns.length,
        runningOrScheduled: campaigns.filter(
          (c) => c.status === "running" || c.status === "scheduled",
        ).length,
        pendingApproval:
          campaigns.filter((c) => c.approvalStatus === "pending").length +
          socialPosts.filter((p) => p.approvalStatus === "pending").length,
        totalSent: campaigns.reduce((sum, c) => sum + c.sentCount, 0),
        dripActive: drips.filter((d) => d.status === "active").length,
        dripEnrolled: drips.reduce((sum, d) => sum + d.enrolledCount, 0),
        socialScheduledOrPending: socialPosts.filter(
          (s) => s.status === "scheduled" || s.approvalStatus === "pending",
        ).length,
        audienceListsAndSegments: listRows.length + segmentRows.length,
      },
      campaigns,
      drips,
      socialPosts,
      audiencesAndTemplates,
      tableNotices,
    };
  });

export const mutateMarketingEntityAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        entity: z.enum(["campaign", "drip", "social_post", "template"]),
        id: z.string().uuid(),
        action: z.string().min(1).max(40),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();

    if (data.entity === "campaign") {
      const patch =
        data.action === "approve"
          ? { approval_status: "approved", approved_at: now, approved_by: context.userId }
          : data.action === "reject"
            ? { approval_status: "rejected", status: "paused" }
            : data.action === "pause"
              ? { status: "paused" }
              : data.action === "resume"
                ? { status: "running" }
                : { status: "paused", archived_at: now };
      const { error } = await admin
        .from("campaigns")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "drip") {
      const status =
        data.action === "activate" ? "active" : data.action === "archive" ? "archived" : "paused";
      const { error } = await admin
        .from("drip_sequences")
        .update({ status, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "social_post") {
      if (data.action === "delete") {
        const { error } = await admin.from("social_posts").delete().eq("id", data.id);
        if (error) throw new Error(error.message);
        return { ok: true };
      }
      const patch =
        data.action === "approve"
          ? { approval_status: "approved" }
          : data.action === "reject"
            ? {
                approval_status: "rejected",
                status: "cancelled",
                cancelled_at: now,
                cancelled_by: context.userId,
              }
            : { status: "cancelled", cancelled_at: now, cancelled_by: context.userId };
      const { error } = await admin
        .from("social_posts")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // campaign_templates
    if (data.action === "delete") {
      const { error } = await admin.from("campaign_templates").delete().eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await admin
      .from("campaign_templates")
      .update({ is_shared: data.action === "share", updated_at: now })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

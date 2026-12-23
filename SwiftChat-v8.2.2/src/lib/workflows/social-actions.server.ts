import { sbAny } from "@/lib/supabase/untyped";
import { enqueueWorkflowTriggerEvent } from "./event-bridge.server";

/**
 * Social Studio workflow action helpers (`action.social.*`).
 * Every query and mutation is strictly scoped by `ctx.workspaceId`.
 */

type Ctx = { supabase: unknown; workspaceId: string };

const VALID_CONTENT_TYPES = new Set(["post", "story", "reel", "short", "poll"]);
const VALID_MEDIA_KINDS = new Set(["none", "image", "video", "carousel"]);

function parseCsv(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x ?? "").trim()).filter(Boolean);
  }
  return String(raw ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function createSocialPostForWorkflow(
  ctx: Ctx,
  input: Record<string, unknown>,
): Promise<{
  post_id: string;
  status: string;
  approval_status: string;
  channels: number;
}> {
  const db = sbAny(ctx.supabase);
  const primaryChannelId = String(input.channel_id ?? "").trim();
  const extraIds = parseCsv(input.additional_channel_ids ?? input.channel_ids);
  const channelIds = Array.from(new Set([primaryChannelId, ...extraIds].filter(Boolean)));
  if (channelIds.length === 0) {
    throw new Error("Choose a Social Studio channel for this step.");
  }

  const caption = String(input.caption ?? "").trim();
  const mediaUrls = parseCsv(input.media_urls);
  if (!caption && mediaUrls.length === 0) {
    throw new Error("Add a caption or media URL for the social post.");
  }

  const rawType = String(input.content_type ?? "post")
    .trim()
    .toLowerCase();
  const contentType = VALID_CONTENT_TYPES.has(rawType) ? rawType : "post";

  const rawMediaKind = String(input.media_kind ?? "")
    .trim()
    .toLowerCase();
  const mediaKind = VALID_MEDIA_KINDS.has(rawMediaKind)
    ? rawMediaKind
    : mediaUrls.length > 1
      ? "carousel"
      : mediaUrls.length === 1
        ? /\.(mp4|mov|m4v|webm|avi|mkv|3gp)(?:$|[?#])/i.test(mediaUrls[0]!)
          ? "video"
          : "image"
        : "none";

  const rawScheduled = String(input.scheduled_at ?? "").trim();
  let scheduledAt: string | null = null;
  if (rawScheduled) {
    const parsedDate = new Date(rawScheduled);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new Error(`"${rawScheduled}" is not a valid scheduled ISO datetime.`);
    }
    scheduledAt = parsedDate.toISOString();
  }

  const requestedStatus = String(input.status ?? (scheduledAt ? "scheduled" : "draft"))
    .trim()
    .toLowerCase();
  const status = requestedStatus === "scheduled" ? "scheduled" : "draft";
  if (status === "scheduled" && !scheduledAt) {
    throw new Error("Provide scheduled_at when creating a scheduled social post.");
  }

  const requiresApproval = input.requires_approval === true || input.requires_approval === "true";
  const approvalStatus = requiresApproval ? "pending" : "not_required";

  const { data: validChannels, error: chErr } = await db
    .from("social_channels")
    .select("id, platform")
    .eq("workspace_id", ctx.workspaceId)
    .in("id", channelIds);
  if (chErr) throw new Error(chErr.message);
  const resolved = (validChannels ?? []) as Array<{ id: string; platform: string }>;
  if (resolved.length !== channelIds.length) {
    throw new Error("One or more selected social channels were not found in this workspace.");
  }

  const { data: inserted, error: postErr } = await db
    .from("social_posts")
    .insert({
      workspace_id: ctx.workspaceId,
      caption,
      media_urls: mediaUrls,
      link_url: String(input.link_url ?? "").trim() || null,
      first_comment: String(input.first_comment ?? "").trim() || null,
      content_type: contentType,
      media_kind: mediaKind,
      status,
      scheduled_at: status === "scheduled" ? scheduledAt : null,
      approval_status: approvalStatus,
    })
    .select("id")
    .single();
  if (postErr || !inserted) throw new Error(postErr?.message ?? "Failed to create social post.");
  const postId = (inserted as { id: string }).id;

  const targetRows = channelIds.map((channel_id) => ({
    post_id: postId,
    channel_id,
    workspace_id: ctx.workspaceId,
    status: "pending",
  }));
  const { error: targetErr } = await db.from("social_post_targets").insert(targetRows);
  if (targetErr) {
    await db.from("social_posts").delete().eq("id", postId).eq("workspace_id", ctx.workspaceId);
    throw new Error(targetErr.message);
  }

  if (requiresApproval) {
    try {
      await enqueueWorkflowTriggerEvent(ctx.supabase, {
        workspaceId: ctx.workspaceId,
        eventType: "trigger.social.post_approval_requested",
        triggerSource: "social",
        idempotencyKey: `social_approval_req:${postId}`,
        payload: {
          post_id: postId,
          post: { id: postId, caption, content_type: contentType, scheduled_at: scheduledAt },
          caption,
          content_type: contentType,
          scheduled_at: scheduledAt,
          channel_id: channelIds[0] ?? null,
          channel_ids: channelIds,
          platforms: resolved.map((c) => c.platform),
        },
      });
    } catch {
      /* best-effort event fan-out */
    }
  }

  return {
    post_id: postId,
    status,
    approval_status: approvalStatus,
    channels: channelIds.length,
  };
}

export async function publishSocialPostForWorkflow(
  ctx: Ctx,
  postId: string,
): Promise<{
  ok: boolean;
  post_id: string;
  results: Array<{ channel: string; ok: boolean; error?: string }>;
}> {
  const id = postId.trim();
  if (!id) throw new Error("Choose a Social Studio post to publish.");

  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { publishSocialPostInternal } = await import("@/lib/social/publish.server");
  const res = await publishSocialPostInternal(ctx.supabase, supabaseAdmin, id, ctx.workspaceId);
  return { ok: res.ok, post_id: id, results: res.results };
}

export async function rescheduleSocialPostForWorkflow(
  ctx: Ctx,
  postId: string,
  scheduledAtRaw: string,
): Promise<{ post_id: string; status: string; scheduled_at: string | null }> {
  const id = postId.trim();
  if (!id) throw new Error("Choose a Social Studio post to reschedule.");

  let scheduledAt: string | null = null;
  if (scheduledAtRaw.trim()) {
    const dt = new Date(scheduledAtRaw.trim());
    if (Number.isNaN(dt.getTime())) {
      throw new Error(`"${scheduledAtRaw}" is not a valid ISO datetime.`);
    }
    scheduledAt = dt.toISOString();
  }

  const db = sbAny(ctx.supabase);
  const { data: post, error: readErr } = await db
    .from("social_posts")
    .select("id, status")
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!post) throw new Error("Social post not found in this workspace.");
  if (["published", "publishing"].includes((post as { status: string }).status)) {
    throw new Error("Cannot reschedule a post that is already publishing or published.");
  }

  const nextStatus = scheduledAt ? "scheduled" : "draft";
  const { error: upErr } = await db
    .from("social_posts")
    .update({ scheduled_at: scheduledAt, status: nextStatus, last_error: null })
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId);
  if (upErr) throw new Error(upErr.message);

  return { post_id: id, status: nextStatus, scheduled_at: scheduledAt };
}

export async function setSocialPostApprovalForWorkflow(
  ctx: Ctx,
  postId: string,
  decision: string,
): Promise<{ post_id: string; approval_status: string }> {
  const id = postId.trim();
  if (!id) throw new Error("Choose a Social Studio post.");
  const normalized = decision.trim().toLowerCase();
  if (normalized !== "approved" && normalized !== "rejected") {
    throw new Error('Approval decision must be "approved" or "rejected".');
  }

  const db = sbAny(ctx.supabase);
  const { data, error } = await db
    .from("social_posts")
    .update({ approval_status: normalized, last_error: null })
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Social post not found in this workspace.");

  return { post_id: id, approval_status: normalized };
}

export async function saveToSocialLibraryForWorkflow(
  ctx: Ctx,
  input: Record<string, unknown>,
): Promise<{ library_item_id: string; name: string }> {
  const name = String(input.name ?? "").trim();
  const caption = String(input.caption ?? "").trim();
  if (!name) throw new Error("Template name is required to save to Content Library.");
  if (!caption) throw new Error("Caption is required to save to Content Library.");

  const rawType = String(input.content_type ?? "post")
    .trim()
    .toLowerCase();
  const contentType = VALID_CONTENT_TYPES.has(rawType) ? rawType : "post";
  const mediaUrls = parseCsv(input.media_urls);
  const rawMediaKind = String(input.media_kind ?? "")
    .trim()
    .toLowerCase();
  const mediaKind = VALID_MEDIA_KINDS.has(rawMediaKind)
    ? rawMediaKind
    : mediaUrls.length > 1
      ? "carousel"
      : mediaUrls.length === 1
        ? /\.(mp4|mov|m4v|webm|avi|mkv|3gp)(?:$|[?#])/i.test(mediaUrls[0]!)
          ? "video"
          : "image"
        : "none";
  const tags = parseCsv(input.tags);

  const db = sbAny(ctx.supabase);
  const { data, error } = await db
    .from("social_post_library")
    .insert({
      workspace_id: ctx.workspaceId,
      name,
      caption,
      content_type: contentType,
      media_kind: mediaKind,
      media_urls: mediaUrls,
      tags,
    })
    .select("id, name")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to save library item.");

  return { library_item_id: (data as { id: string }).id, name };
}

export async function scheduleFromLibraryForWorkflow(
  ctx: Ctx,
  input: Record<string, unknown>,
): Promise<{ post_id: string; status: string; library_item_id: string }> {
  const libraryItemId = String(input.library_item_id ?? "").trim();
  const channelId = String(input.channel_id ?? "").trim();
  if (!libraryItemId) throw new Error("Choose a Content Library item.");
  if (!channelId) throw new Error("Choose a Social Studio target channel.");

  const db = sbAny(ctx.supabase);
  const { data: item, error: libErr } = await db
    .from("social_post_library")
    .select("*")
    .eq("id", libraryItemId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (libErr) throw new Error(libErr.message);
  if (!item) throw new Error("Content Library item not found in this workspace.");

  const lib = item as {
    id: string;
    caption: string;
    content_type: string;
    media_kind: string;
    media_urls: string[];
    link_url: string | null;
    first_comment: string | null;
    use_count?: number | null;
  };

  const created = await createSocialPostForWorkflow(ctx, {
    channel_id: channelId,
    caption: lib.caption,
    content_type: lib.content_type,
    media_kind: lib.media_kind,
    media_urls: lib.media_urls,
    link_url: lib.link_url,
    first_comment: lib.first_comment,
    status: String(input.scheduled_at ?? "").trim() ? "scheduled" : "draft",
    scheduled_at: input.scheduled_at,
    requires_approval: input.requires_approval,
  });

  await db
    .from("social_post_library")
    .update({ use_count: (lib.use_count ?? 0) + 1 })
    .eq("id", libraryItemId)
    .eq("workspace_id", ctx.workspaceId);

  return {
    post_id: created.post_id,
    status: created.status,
    library_item_id: libraryItemId,
  };
}

/**
 * LinkedIn publishing provider — Community Management-free member posting
 * (UGC Posts API, `POST /v2/ugcPosts`).
 *
 * Posts as the authenticated member (`urn:li:person:{memberId}`), matching
 * the member-login OAuth flow in oauth.server.ts (w_member_social scope).
 * Organization/company-page posting (w_organization_social, an organization
 * URN, and admin/organization access) is intentionally out of scope — this
 * flow never obtains that grant.
 */
import { resolveToken, type ProviderPublishResult } from "./token.server";

export interface LinkedInPublishInput {
  /** LinkedIn OIDC `sub` — the authenticated member's id, not an organization URN. */
  memberId: string;
  accessTokenCipher: string;
  caption: string;
  contentType?: "post" | "story" | "reel" | "short" | "poll";
  mediaKind?: "none" | "image" | "video" | "carousel";
  mediaUrls?: string[];
}

async function uploadLinkedInVideo(
  memberId: string,
  token: string,
  videoUrl: string,
): Promise<string> {
  const source = await fetch(videoUrl);
  if (!source.ok) throw new Error(`Could not fetch LinkedIn video (${source.status}).`);
  const bytes = await source.arrayBuffer();
  if (!bytes.byteLength) throw new Error("LinkedIn video file is empty.");

  const regRes = await fetch("https://api.linkedin.com/v2/assets?action=registerUpload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-video"],
        owner: `urn:li:person:${memberId}`,
        serviceRelationships: [
          { relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" },
        ],
      },
    }),
  });
  const regText = await regRes.text();
  const regJson = regText ? (JSON.parse(regText) as Record<string, unknown>) : {};
  if (!regRes.ok) {
    throw new Error(`LinkedIn video register failed (${regRes.status}): ${regText.slice(0, 200)}`);
  }

  const val = regJson["value"] as
    | {
        asset?: string;
        uploadMechanism?: Record<string, { uploadUrl?: string }>;
      }
    | undefined;
  const asset = val?.asset;
  const uploadUrl =
    val?.uploadMechanism?.["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]?.uploadUrl;
  if (!asset || !uploadUrl) {
    throw new Error("LinkedIn did not return a video upload URL.");
  }

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": source.headers.get("content-type") || "video/mp4",
    },
    body: bytes,
  });
  if (!putRes.ok) {
    throw new Error(`LinkedIn video upload failed (${putRes.status}).`);
  }
  return asset;
}

export async function publishToLinkedIn(
  input: LinkedInPublishInput,
): Promise<ProviderPublishResult> {
  if (!input.memberId)
    throw new Error("LinkedIn channel is missing the member id. Reconnect the channel.");
  const token = resolveToken(input.accessTokenCipher);
  const videoUrl = input.mediaUrls?.find((u) => u.trim());
  const hasVideo =
    !!videoUrl &&
    (input.mediaKind === "video" || input.contentType === "short" || input.contentType === "reel");
  const assetUrn = hasVideo ? await uploadLinkedInVideo(input.memberId, token, videoUrl) : null;

  const shareContent: Record<string, unknown> = {
    shareCommentary: { text: input.caption },
    shareMediaCategory: assetUrn ? "VIDEO" : "NONE",
    ...(assetUrn ? { media: [{ status: "READY", media: assetUrn }] } : {}),
  };

  const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author: `urn:li:person:${input.memberId}`,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": shareContent,
      },
      visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 403)
      throw new Error(
        "LinkedIn did not grant post publishing permission for this member. Reconnect and approve w_member_social.",
      );
    throw new Error(`LinkedIn error ${res.status}: ${text.slice(0, 200)}`);
  }
  const id = res.headers.get("x-restli-id") ?? undefined;
  return { externalId: id };
}

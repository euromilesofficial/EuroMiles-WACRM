import type { SocialChannel, SocialPost } from "@/hooks/use-social-publishing";

export interface ChannelHealthRow {
  channel: SocialChannel;
  lastPublish: string | null;
  nextScheduled: string | null;
  queued: number;
  error: string | null;
}

function toMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Derive per-channel health from channel status/metadata and recent posts.
 * Historical target errors that happened before a newer publish or passing
 * verification (`metadata.last_verified_at`) do not leave a recovered channel
 * stuck in "Needs attention".
 */
export function buildChannelHealth(
  channels: SocialChannel[],
  posts: SocialPost[],
): ChannelHealthRow[] {
  return channels.map((channel) => {
    let lastPublish: string | null = null;
    let lastPublishMs = 0;
    let nextScheduled: string | null = null;
    let nextScheduledMs = 0;
    let queued = 0;
    let latestError: string | null = null;
    let latestErrorMs = -1;

    for (const post of posts) {
      for (const t of post.social_post_targets ?? []) {
        if (t.channel_id !== channel.id) continue;
        if (t.published_at) {
          const pubMs = toMs(t.published_at);
          if (!lastPublish || pubMs > lastPublishMs) {
            lastPublish = t.published_at;
            lastPublishMs = pubMs;
          }
        }
        if (t.error) {
          const failMs = toMs(
            t.updated_at ?? post.updated_at ?? post.scheduled_at ?? post.created_at,
          );
          if (latestError === null || failMs > latestErrorMs) {
            latestError = t.error;
            latestErrorMs = failMs;
          }
        }
        if ((post.status === "scheduled" || post.status === "publishing") && post.scheduled_at) {
          queued++;
          const schedMs = toMs(post.scheduled_at);
          if (
            !nextScheduled ||
            (schedMs > 0 && (nextScheduledMs === 0 || schedMs < nextScheduledMs))
          ) {
            nextScheduled = post.scheduled_at;
            nextScheduledMs = schedMs;
          }
        }
      }
    }

    const meta = channel.metadata as { last_error?: string; last_verified_at?: string } | null;
    const metaError =
      typeof meta?.last_error === "string" && meta.last_error ? meta.last_error : null;
    const recoveredMs = Math.max(lastPublishMs, toMs(meta?.last_verified_at));

    let error: string | null = null;
    if (channel.status === "error" || channel.status === "expired") {
      error = metaError ?? latestError;
    } else if (metaError) {
      error = metaError;
    } else if (latestError && (recoveredMs === 0 || latestErrorMs > recoveredMs)) {
      error = latestError;
    }

    return { channel, lastPublish, nextScheduled, queued, error };
  });
}

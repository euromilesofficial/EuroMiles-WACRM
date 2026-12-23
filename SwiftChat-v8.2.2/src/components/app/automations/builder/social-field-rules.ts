import type { FieldSchema } from "@/lib/workflows/node-registry";
import type {
  SocialContentType,
  SocialMediaKind,
  SocialPlatform,
} from "@/hooks/use-social-publishing";
import {
  CONTENT_TYPE_LABELS,
  PLATFORM_CAPABILITY_SUMMARY,
  PLATFORM_CONTENT_TYPES,
  SOCIAL_CONTENT_TYPE_ORDER,
  allowedMediaKindsForSelection,
  pickCompatibleContentType,
} from "@/lib/social/content-rules";
import type { RefOption } from "./reference-options";

function isSocialPlatform(val: unknown): val is SocialPlatform {
  return typeof val === "string" && val.toLowerCase() in PLATFORM_CONTENT_TYPES;
}

function isSocialContentType(val: unknown): val is SocialContentType {
  return typeof val === "string" && val.toLowerCase() in CONTENT_TYPE_LABELS;
}

/**
 * Resolves the effective social platform for a workflow node from either an
 * explicit `platform` dropdown value or the selected `social_channel` option.
 */
export function resolveSocialPlatform(
  config: Record<string, unknown> | undefined,
  socialChannelOptions?: readonly RefOption[] | null,
): SocialPlatform | undefined {
  if (typeof config?.platform === "string") {
    const normalized = config.platform.trim().toLowerCase();
    if (isSocialPlatform(normalized)) return normalized;
  }

  if (typeof config?.channel_id === "string" && socialChannelOptions?.length) {
    const channelId = config.channel_id.trim();
    if (channelId && !channelId.includes("{{")) {
      const matched = socialChannelOptions.find((o) => o.value === channelId);
      const chPlatform = matched?.platform?.trim().toLowerCase();
      if (isSocialPlatform(chPlatform)) return chPlatform;
    }
  }

  return undefined;
}

/**
 * Narrows `content_type` and `media_kind` select options based on the active
 * Social Studio platform (and selected content type) using `content-rules.ts`.
 */
export function adaptSocialFieldSchema(
  field: FieldSchema,
  config: Record<string, unknown> | undefined,
  resolvedPlatform: SocialPlatform | undefined,
): FieldSchema {
  if (field.type !== "select" || !field.options?.length) return field;

  if (field.key === "content_type") {
    const allowed = resolvedPlatform
      ? PLATFORM_CONTENT_TYPES[resolvedPlatform]
      : [...SOCIAL_CONTENT_TYPE_ORDER];
    const allowedSet = new Set<string>(allowed);
    return {
      ...field,
      options: field.options.filter((o) => allowedSet.has(o.value)),
      helpText: resolvedPlatform ? PLATFORM_CAPABILITY_SUMMARY[resolvedPlatform] : field.helpText,
    };
  }

  if (field.key === "media_kind") {
    const rawType =
      typeof config?.content_type === "string" ? config.content_type.trim().toLowerCase() : "";
    const contentType = isSocialContentType(rawType) ? rawType : undefined;
    if (!contentType && !resolvedPlatform) return field;

    const channels = resolvedPlatform ? [{ platform: resolvedPlatform }] : [];
    const allowedKinds = contentType
      ? allowedMediaKindsForSelection(contentType, channels)
      : (Array.from(
          new Set(
            (resolvedPlatform
              ? PLATFORM_CONTENT_TYPES[resolvedPlatform]
              : SOCIAL_CONTENT_TYPE_ORDER
            ).flatMap((t) => allowedMediaKindsForSelection(t, channels)),
          ),
        ) as SocialMediaKind[]);

    const allowedSet = new Set<string>(allowedKinds);
    return {
      ...field,
      options: field.options.filter((o) => allowedSet.has(o.value)),
    };
  }

  return field;
}

/**
 * Reconciles dependent `content_type` / `media_kind` fields when the user
 * changes `platform`, `channel_id`, or `content_type` inside NodeInspector.
 */
export function applySocialFieldUpdate(
  currentConfig: Record<string, unknown> | undefined,
  changedKey: string,
  nextValue: unknown,
  inputs: readonly FieldSchema[] | undefined,
  socialChannelOptions?: readonly RefOption[] | null,
): Record<string, unknown> {
  const nextConfig: Record<string, unknown> = { ...(currentConfig ?? {}), [changedKey]: nextValue };
  if (!inputs?.length) return nextConfig;

  const hasContentType = inputs.some((i) => i.key === "content_type");
  const hasMediaKind = inputs.some((i) => i.key === "media_kind");
  if (!hasContentType && !hasMediaKind) return nextConfig;

  if (changedKey !== "platform" && changedKey !== "channel_id" && changedKey !== "content_type") {
    return nextConfig;
  }

  const nextPlatform = resolveSocialPlatform(nextConfig, socialChannelOptions);
  const rawType = typeof nextConfig.content_type === "string" ? nextConfig.content_type.trim() : "";
  const rawMedia = typeof nextConfig.media_kind === "string" ? nextConfig.media_kind.trim() : "";

  // Leave dynamic template tokens untouched.
  if (rawType.includes("{{")) return nextConfig;

  const currentType: SocialContentType = isSocialContentType(rawType.toLowerCase())
    ? (rawType.toLowerCase() as SocialContentType)
    : "post";
  const currentMedia = (rawMedia.toLowerCase() || "none") as SocialMediaKind;
  const channels = nextPlatform ? [{ platform: nextPlatform }] : [];

  const adjusted = pickCompatibleContentType(currentType, channels, currentMedia, []);

  if (hasContentType && rawType) {
    nextConfig.content_type = adjusted.contentType;
  }
  if (hasMediaKind && rawMedia && !rawMedia.includes("{{")) {
    nextConfig.media_kind = adjusted.mediaKind;
  }

  return nextConfig;
}

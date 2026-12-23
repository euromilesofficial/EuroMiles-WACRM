import type {
  SocialChannel,
  SocialContentType,
  SocialMediaKind,
  SocialPlatform,
} from "@/hooks/use-social-publishing";

export const SOCIAL_CONTENT_TYPE_ORDER: readonly SocialContentType[] = [
  "post",
  "story",
  "reel",
  "short",
  "poll",
];

export const CONTENT_TYPE_LABELS: Record<SocialContentType, string> = {
  post: "Post",
  story: "Story",
  reel: "Reel",
  short: "Short",
  poll: "Poll",
};

/** Formats each platform can natively publish through its provider integration. */
export const PLATFORM_CONTENT_TYPES: Record<SocialPlatform, SocialContentType[]> = {
  facebook: ["post", "story", "reel", "poll"],
  instagram: ["post", "story", "reel"],
  linkedin: ["post", "short", "poll"],
  x: ["post", "poll"],
  tiktok: ["short"],
  youtube: ["short", "post"],
  threads: ["post", "reel"],
};

/** Default allowed media kinds per content type when no platform narrows them. */
export const CONTENT_TYPE_MEDIA_KINDS: Record<SocialContentType, SocialMediaKind[]> = {
  post: ["none", "image", "carousel", "video"],
  story: ["image", "video"],
  reel: ["video"],
  short: ["video"],
  poll: ["none"],
};

/** Platform-specific media restrictions within a given content type. */
export const PLATFORM_MEDIA_KINDS: Record<
  SocialPlatform,
  Partial<Record<SocialContentType, SocialMediaKind[]>>
> = {
  facebook: {
    post: ["none", "image", "carousel", "video"],
    story: ["image", "video"],
    reel: ["video"],
    poll: ["none"],
  },
  instagram: {
    post: ["image", "carousel", "video"],
    story: ["image", "video"],
    reel: ["video"],
  },
  linkedin: {
    post: ["none", "video"],
    short: ["video"],
    poll: ["none"],
  },
  x: {
    post: ["none"],
    poll: ["none"],
  },
  tiktok: {
    short: ["video"],
  },
  youtube: {
    short: ["video"],
    post: ["video"],
  },
  threads: {
    post: ["none", "image", "carousel", "video"],
    reel: ["video"],
  },
};

export const PLATFORM_CAPABILITY_SUMMARY: Record<SocialPlatform, string> = {
  facebook: "Post · Story · Reel · Poll",
  instagram: "Post · Story · Reel",
  linkedin: "Post · Short · Poll",
  x: "Post · Poll",
  tiktok: "Short",
  youtube: "Short · Video",
  threads: "Post · Reel",
};

export function defaultMediaKind(type: SocialContentType): SocialMediaKind {
  return CONTENT_TYPE_MEDIA_KINDS[type][0];
}

export function isVideoAssetUrl(url: string): boolean {
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? "";
  return /\.(mp4|mov|m4v|webm|avi|mkv|3gp)$/.test(clean);
}

export function isImageAssetUrl(url: string): boolean {
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? "";
  return /\.(png|jpe?g|webp|gif|bmp|svg|avif|heic|heif)$/.test(clean);
}

/** Content types supported across all currently-selected channels. */
export function allowedContentTypesForChannels(
  selectedChannels: readonly Pick<SocialChannel, "platform">[],
): SocialContentType[] {
  if (!selectedChannels.length) return [...SOCIAL_CONTENT_TYPE_ORDER];
  return SOCIAL_CONTENT_TYPE_ORDER.filter((type) =>
    selectedChannels.every((c) => PLATFORM_CONTENT_TYPES[c.platform].includes(type)),
  );
}

/** Media kinds supported for a content type across all selected channels. */
export function allowedMediaKindsForSelection(
  type: SocialContentType,
  selectedChannels: readonly Pick<SocialChannel, "platform">[],
): SocialMediaKind[] {
  const base = CONTENT_TYPE_MEDIA_KINDS[type];
  if (!selectedChannels.length) return [...base];
  return base.filter((kind) =>
    selectedChannels.every((c) => {
      const supported = PLATFORM_MEDIA_KINDS[c.platform]?.[type] ?? base;
      return supported.includes(kind);
    }),
  );
}

/**
 * Picks a valid content type & media kind when the selected channel set changes,
 * translating between short-form equivalents (`reel` <-> `short`) so uploaded
 * vertical videos carry across platforms instead of getting cleared.
 */
export function pickCompatibleContentType(
  currentType: SocialContentType,
  nextChannels: readonly Pick<SocialChannel, "platform">[],
  currentMediaKind: SocialMediaKind,
  mediaUrls: readonly string[],
  linkUrl?: string | null,
): {
  contentType: SocialContentType;
  mediaKind: SocialMediaKind;
  mediaUrls: string[];
  linkUrl: string;
} {
  const allowed = allowedContentTypesForChannels(nextChannels);
  let nextType = currentType;

  if (!allowed.length) {
    return {
      contentType: currentType,
      mediaKind: currentMediaKind,
      mediaUrls: [...mediaUrls],
      linkUrl: linkUrl ?? "",
    };
  }

  if (!allowed.includes(currentType)) {
    if (currentType === "reel" && allowed.includes("short")) {
      nextType = "short";
    } else if (currentType === "short" && allowed.includes("reel")) {
      nextType = "reel";
    } else if (
      currentMediaKind === "video" &&
      (allowed.includes("reel") || allowed.includes("short"))
    ) {
      nextType = allowed.includes("reel") ? "reel" : "short";
    } else {
      nextType = allowed[0]!;
    }
  } else if (
    currentType === "post" &&
    currentMediaKind === "none" &&
    mediaUrls.length === 0 &&
    nextChannels.length === 1 &&
    nextChannels[0]!.platform === "youtube" &&
    allowed.includes("short")
  ) {
    nextType = "short";
  }

  const allowedKinds = allowedMediaKindsForSelection(nextType, nextChannels);
  const nextKind = allowedKinds.includes(currentMediaKind)
    ? currentMediaKind
    : mediaUrls.some((u) => isVideoAssetUrl(u)) && allowedKinds.includes("video")
      ? "video"
      : (allowedKinds[0] ?? defaultMediaKind(nextType));

  const clearedMedia =
    nextType === "poll" || nextKind === "none"
      ? []
      : nextKind !== "carousel" && mediaUrls.length > 1
        ? [mediaUrls[0]!]
        : [...mediaUrls];

  return {
    contentType: nextType,
    mediaKind: nextKind,
    mediaUrls: clearedMedia,
    linkUrl: nextType === "story" ? "" : (linkUrl ?? ""),
  };
}

/** Human-readable format and media specification hint for the active content type. */
export function contentTypeSpecHint(
  type: SocialContentType,
  selectedChannels: readonly Pick<SocialChannel, "platform">[],
): string {
  if (type === "reel") {
    return "Vertical video (9:16 recommended, MP4/MOV up to 200 MB). Publishes natively to Facebook Page Reels, Instagram Reels, or Threads.";
  }
  if (type === "short") {
    return "Vertical video (9:16 recommended, MP4/MOV up to 200 MB). Publishes as YouTube Shorts (#Shorts), TikTok, or LinkedIn video.";
  }
  if (type === "story") {
    return "Single image or video (9:16 recommended) for Facebook/Instagram Stories; links are not included.";
  }
  if (type === "poll") {
    return "Question with 2–4 unique options for Facebook, LinkedIn, or X.";
  }
  const hasYtOnly =
    selectedChannels.length > 0 && selectedChannels.every((c) => c.platform === "youtube");
  if (hasYtOnly) {
    return "Standard YouTube video upload (requires a single video URL/file).";
  }
  return "Standard feed post with optional text, image, carousel, or video supported by the selected channels.";
}

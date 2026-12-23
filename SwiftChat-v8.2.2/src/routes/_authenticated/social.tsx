import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AppTopbar } from "@/components/app/app-topbar";
import { EmptyState } from "@/shared/components/empty-state";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateTimePicker } from "@/shared/components/date-time-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useNavLabel } from "@/lib/i18n/nav-label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import {
  Plus,
  Trash2,
  Send,
  CalendarClock,
  Clock,
  Loader2,
  Share2,
  ExternalLink,
  Pencil,
  Copy,
  X,
  Upload,
  Instagram,
  Check,
  XCircle,
  ShieldCheck,
  Save,
  ChevronDown,
  History,
  BarChart3,
  BookOpen,
  Plug,
  Globe,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { uploadSocialMedia } from "@/lib/social/media-upload";
import { describeSaveFailure } from "@/lib/social/save-errors";

import {
  useSocialChannels,
  useDeleteSocialChannel,
  useSocialPosts,
  useSaveSocialPost,
  useDeleteSocialPost,
  useRescheduleSocialPost,
  useSetPostApproval,
  validatePost,
  PLATFORM_LABELS,
  PLATFORM_LIMITS,
  CONTENT_TYPE_LABELS,
  defaultMediaKind,
  type SocialPlatform,
  type SocialChannel,
  type SocialPost,
  type PostInput,
  type SocialContentType,
  type SocialMediaKind,
} from "@/hooks/use-social-publishing";
import {
  PLATFORM_CAPABILITY_SUMMARY,
  allowedContentTypesForChannels,
  allowedMediaKindsForSelection,
  contentTypeSpecHint,
  pickCompatibleContentType,
} from "@/lib/social/content-rules";
import { Switch } from "@/components/ui/switch";
import { SchedulePicker } from "@/components/app/social/schedule-picker";
import { publishSocialPost } from "@/lib/social/publish.functions";
import {
  ChannelSetupDialog,
  ChannelHealthPanel,
  InstagramFeed,
  emptyChannelDraft,
  type ChannelDraft,
} from "@/components/social/social-channel-panels";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useCanAct } from "@/hooks/use-permissions";
import { MetaDashboard } from "@/components/social/meta-dashboard";
import { PostHistory, PostLibrary } from "@/components/social/post-history-library";
import { PostPerformance } from "@/components/social/post-performance";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/social")({
  component: SocialStudio,
  staticData: { breadcrumb: "Social Studio" },
  head: () => ({
    meta: [
      { title: "Social Studio · Auto Posting" },
      {
        name: "description",
        content:
          "Schedule and auto-publish posts to Facebook, Instagram and LinkedIn from one CRM composer.",
      },
      { property: "og:title", content: "Social Studio · Auto Posting" },
      {
        property: "og:description",
        content:
          "Schedule and auto-publish posts to Facebook, Instagram and LinkedIn from one CRM composer.",
      },
    ],
  }),
});

const emptyPost: PostInput = {
  caption: "",
  media_urls: [],
  link_url: "",
  first_comment: "",
  channelIds: [],
  scheduled_at: null,
  status: "draft",
  content_type: "post",
  media_kind: "none",
  poll_options: ["", ""],
  poll_duration: 24,
  allow_multi_vote: false,
};

const MEDIA_KIND_LABELS: Record<SocialMediaKind, string> = {
  none: "No media",
  image: "Single image",
  video: "Video",
  carousel: "Carousel",
};

const MEDIA_PLACEHOLDER: Record<SocialMediaKind, string> = {
  none: "",
  image: "https:///image.jpg",
  video: "https:///video.mp4",
  carousel: "https:///image.jpg",
};

function StatusPill({ status }: { status: SocialPost["status"] }) {
  const cls: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    scheduled: "bg-primary/10 text-primary",
    publishing: "bg-amber-500/15 text-amber-600",
    published: "bg-(--brand-soft) text-emerald-600",
    failed: "bg-destructive/15 text-destructive",
    cancelled: "bg-muted text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={`capitalize ${cls[status]}`}>
      {status}
    </Badge>
  );
}

/** Day-grouped timeline of scheduled/published posts across all channels. */
function SocialTimeline({
  posts,
  isLoading,
  onNewPost,
  onPublish,
  publishingId,
}: {
  posts: SocialPost[];
  isLoading: boolean;
  onNewPost: () => void;
  onPublish: (p: SocialPost) => void;
  publishingId: string | null;
}) {
  const { t: tx } = useTranslation("channels");
  const formatZoned = useZonedDateFormatter();
  const groups = useMemo(() => {
    const timed = posts
      .filter((p) => p.scheduled_at || p.published_at)
      .sort(
        (a, b) =>
          new Date(a.scheduled_at ?? a.published_at!).getTime() -
          new Date(b.scheduled_at ?? b.published_at!).getTime(),
      );
    const byDay = new Map<string, SocialPost[]>();
    for (const p of timed) {
      const d = new Date(p.scheduled_at ?? p.published_at!);
      const key = formatZoned(d, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key)!.push(p);
    }
    return [...byDay.entries()];
  }, [posts, formatZoned]);

  if (isLoading)
    return (
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-10 text-center text-base text-muted-foreground">
        {tx("socialTimeline.loadingTimeline")}
      </div>
    );
  if (!groups.length) {
    return (
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
        <EmptyState
          icon={CalendarClock}
          title={tx("socialTimeline.nothingScheduledYet")}
          description={tx("socialTimeline.scheduledAndPublishedPostsWill")}
          action={
            <Button size="sm" className="h-9 rounded-full px-5" onClick={onNewPost}>
              <Plus className="h-4 w-4" />
              {tx("socialTimeline.newPost")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {groups.map(([day, dayPosts]) => (
        <div key={day} className="space-y-2">
          <h3 className="text-md font-semibold text-muted-foreground sticky top-0 bg-background py-1">
            {day}
          </h3>
          <div className="relative ml-3 border-l pl-5 space-y-3">
            {dayPosts.map((post) => {
              const when = new Date(post.scheduled_at ?? post.published_at!);
              return (
                <div key={post.id} className="relative">
                  <span
                    className="absolute -left-[26.5px] top-4 h-3 w-3 rounded-full bg-primary/70 ring-4 ring-background"
                    aria-hidden
                  />
                  <div className="rounded-control border border-[var(--control-border)] bg-card p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {formatZoned(when, { hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <Badge variant="secondary" className="rounded-full text-xs">
                        {CONTENT_TYPE_LABELS[post.content_type]}
                      </Badge>
                      <StatusPill status={post.status} />
                    </div>
                    <p className="text-base line-clamp-2 break-words">
                      {post.caption || (
                        <span className="text-muted-foreground">
                          {tx("socialTimeline.noCaption")}
                        </span>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(post.social_post_targets ?? []).map((t) => (
                        <Badge
                          key={t.id}
                          variant="outline"
                          className="rounded-full text-xs gap-1"
                        >
                          {t.social_channels?.name ?? "Channel"}
                          <span className="text-muted-foreground">
                            · {t.social_channels?.platform}
                          </span>
                          <span
                            className={
                              t.status === "published"
                                ? "text-emerald-600"
                                : t.status === "failed"
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                            }
                          >
                            · {t.status}
                          </span>
                          {t.permalink && (
                            <a href={t.permalink} target="_blank" rel="noreferrer">
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </Badge>
                      ))}
                    </div>
                    {post.last_error && (
                      <p className="text-xs text-destructive">{post.last_error}</p>
                    )}
                    {post.status !== "publishing" &&
                      (post.social_post_targets ?? []).some(
                        (target) => target.status === "pending" || target.status === "failed",
                      ) && (
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3 text-xs"
                            disabled={!!publishingId}
                            onClick={() => onPublish(post)}
                          >
                            {publishingId === post.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {tx("socialTimeline.publishNow")}
                          </Button>
                        </div>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Admin dashboard: every scheduled/failed post by channel, with reschedule + manual publish. */
const DASHBOARD_FILTERS = ["queued", "failed", "published", "all"] as const;
type DashboardFilter = (typeof DASHBOARD_FILTERS)[number];
const FILTER_LABELS: Record<DashboardFilter, string> = {
  queued: "Waiting to publish",
  failed: "Failed",
  published: "Published",
  all: "All posts",
};

export type BulkProgressItem = {
  id: string;
  caption: string;
  state: "pending" | "publishing" | "ok" | "failed";
  error?: string;
};

function ScheduledDashboard({
  posts,
  channels,
  onEdit,
  onReschedule,
  onPublish,
  onBulkPublish,
  publishingId,
  bulkPublishing,
  bulkProgress,
}: {
  posts: SocialPost[];
  channels: SocialChannel[];
  onEdit: (p: SocialPost) => void;
  onReschedule: (p: SocialPost) => void;
  onPublish: (p: SocialPost) => void;
  onBulkPublish: (posts: SocialPost[]) => void;
  publishingId: string | null;
  bulkPublishing: boolean;
  bulkProgress: BulkProgressItem[];
}) {
  const { t: tx } = useTranslation("channels");
  const formatZoned = useZonedDateFormatter();
  const [filter, setFilter] = useState<DashboardFilter>("queued");

  const counts = useMemo(
    () => ({
      queued: posts.filter((p) => p.status === "scheduled" || p.status === "publishing").length,
      failed: posts.filter((p) => p.status === "failed").length,
      published: posts.filter((p) => p.status === "published").length,
      all: posts.length,
    }),
    [posts],
  );

  const visible = useMemo(
    () =>
      posts.filter((p) => {
        if (filter === "all") return true;
        if (filter === "queued") return p.status === "scheduled" || p.status === "publishing";
        return p.status === filter;
      }),
    [posts, filter],
  );

  const bulkEligible = useMemo(
    () => visible.filter((p) => p.status === "scheduled" || p.status === "failed"),
    [visible],
  );

  const byChannel = useMemo(() => {
    const map = new Map<string, { channel: SocialChannel | undefined; items: SocialPost[] }>();
    for (const p of visible) {
      const targets = p.social_post_targets ?? [];
      const keys = targets.length ? targets.map((t) => t.channel_id) : ["unassigned"];
      for (const key of keys) {
        if (!map.has(key)) map.set(key, { channel: channels.find((c) => c.id === key), items: [] });
        map.get(key)!.items.push(p);
      }
    }
    for (const g of map.values())
      g.items.sort(
        (a, b) =>
          new Date(b.scheduled_at ?? b.created_at).getTime() -
          new Date(a.scheduled_at ?? a.created_at).getTime(),
      );
    return [...map.values()];
  }, [visible, channels]);

  const nextUp = useMemo(() => {
    const upcoming = posts
      .filter((p) => p.status === "scheduled" && p.scheduled_at)
      .sort((a, b) => new Date(a.scheduled_at!).getTime() - new Date(b.scheduled_at!).getTime());
    return upcoming[0]?.scheduled_at ?? null;
  }, [posts]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-control border border-[var(--control-border)] bg-card p-4">
          <div className="text-2xl font-semibold tabular-nums">{counts.queued}</div>
          <div className="text-xs text-muted-foreground">
            {tx("scheduledDashboard.waitingToPublish")}
          </div>
        </div>
        <div className="rounded-control border border-[var(--control-border)] bg-card p-4">
          <div className="text-2xl font-semibold tabular-nums text-destructive">
            {counts.failed}
          </div>
          <div className="text-xs text-muted-foreground">{tx("scheduledDashboard.failed")}</div>
        </div>
        <div className="rounded-control border border-[var(--control-border)] bg-card p-4">
          <div className="text-2xl font-semibold tabular-nums">{counts.published}</div>
          <div className="text-xs text-muted-foreground">{tx("scheduledDashboard.published")}</div>
        </div>
        <div className="rounded-control border border-[var(--control-border)] bg-card p-4">
          <div className="text-base font-semibold">
            {nextUp
              ? formatZoned(new Date(nextUp), { dateStyle: "medium", timeStyle: "short" })
              : "—"}
          </div>
          <div className="text-xs text-muted-foreground">
            {tx("scheduledDashboard.nextAutomaticPublish")}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Scheduled queue filter"
          value={filter}
          onChange={setFilter}
          options={DASHBOARD_FILTERS.map((f) => ({
            value: f,
            label: `${FILTER_LABELS[f]} (${counts[f]})`,
          }))}
        />
        <Button
          className="sm:ml-auto h-9 rounded-full px-4 text-xs"
          size="sm"
          disabled={!bulkEligible.length || bulkPublishing || !!publishingId}
          onClick={() => onBulkPublish(bulkEligible)}
        >
          {bulkPublishing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          {tx("scheduledDashboard.publishNow", { length: bulkEligible.length })}
        </Button>
      </div>

      {bulkProgress.length > 0 && (
        <div
          className="rounded-control border border-[var(--control-border)] bg-card p-3 space-y-1.5"
          aria-live="polite"
        >
          <div className="text-xs font-medium text-muted-foreground">
            {tx("scheduledDashboard.bulkPublish")}{" "}
            {bulkProgress.filter((i) => i.state === "ok").length}
            {tx("scheduledDashboard.published2", { length: bulkProgress.length })}
            {bulkProgress.some((i) => i.state === "failed") &&
              `, ${bulkProgress.filter((i) => i.state === "failed").length} failed`}
          </div>
          <ul className="max-h-56 overflow-auto divide-y">
            {bulkProgress.map((item) => (
              <li key={item.id} className="flex items-start gap-2 py-1.5 text-base">
                {item.state === "publishing" && (
                  <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                )}
                {item.state === "pending" && (
                  <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
                {item.state === "ok" && (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                {item.state === "failed" && (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 break-words">
                    {item.caption || "Untitled post"}
                  </span>
                  {item.error && (
                    <span className="block text-xs text-destructive break-words">{item.error}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!byChannel.length ? (
        <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
          <EmptyState icon={CalendarClock} title={tx("scheduledDashboard.nothingHereYet")} />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {byChannel.map(({ channel, items }) => (
            <div
              key={channel?.id ?? "unassigned"}
              className="rounded-control border border-[var(--control-border)] bg-card p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {channel?.name ?? "No channel selected"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {channel
                      ? PLATFORM_LABELS[channel.platform]
                      : "Assign a channel before publishing"}
                  </div>
                </div>
                <Badge variant="secondary" className="rounded-full tabular-nums">
                  {items.length}
                </Badge>
              </div>
              <div className="space-y-2">
                {items.map((p) => (
                  <div
                    key={`${channel?.id ?? "x"}-${p.id}`}
                    className="rounded-control border border-[var(--hairline)] p-2.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <CalendarClock className="h-3 w-3" />
                      {p.scheduled_at
                        ? formatZoned(new Date(p.scheduled_at), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })
                        : "No time set"}
                      <Badge variant="outline" className="rounded-full text-xs">
                        {CONTENT_TYPE_LABELS[p.content_type]}
                      </Badge>
                      <StatusPill status={p.status} />
                    </div>
                    <p className="text-base line-clamp-2 break-words">
                      {p.caption || (
                        <span className="text-muted-foreground">
                          {tx("scheduledDashboard.noCaption")}
                        </span>
                      )}
                    </p>
                    {p.status === "failed" && p.last_error && (
                      <p className="text-xs text-destructive break-words">{p.last_error}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {p.status !== "publishing" &&
                        (p.social_post_targets ?? []).some(
                          (target) => target.status === "pending" || target.status === "failed",
                        ) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3 text-xs"
                            disabled={bulkPublishing || publishingId === p.id}
                            onClick={() => onPublish(p)}
                          >
                            {publishingId === p.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {p.status === "failed" ? "Retry now" : "Publish now"}
                          </Button>
                        )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full px-3 text-xs"
                        onClick={() => onReschedule(p)}
                        disabled={
                          p.status === "publishing" ||
                          p.status === "published" ||
                          (p.social_post_targets ?? []).some(
                            (target) => target.status === "published",
                          )
                        }
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        {tx("scheduledDashboard.reschedule")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 rounded-full px-3 text-xs"
                        onClick={() => onEdit(p)}
                        disabled={p.status === "publishing"}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {tx("scheduledDashboard.edit")}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ApprovalQueue({
  posts,
  channels,
  onApprove,
  onReject,
  busyId,
}: {
  posts: SocialPost[];
  channels: SocialChannel[];
  onApprove: (p: SocialPost, publishNow: boolean) => void;
  onReject: (p: SocialPost) => void;
  busyId: string | null;
}) {
  const { t: tx } = useTranslation("channels");
  const formatZoned = useZonedDateFormatter();
  if (!posts.length) {
    return (
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
        <EmptyState
          icon={ShieldCheck}
          title={tx("approvalQueue.nothingWaitingForApproval")}
          description={tx("approvalQueue.postsSavedWithRequireApproval")}
        />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {posts.map((p) => {
        const targets = (p.social_post_targets ?? [])
          .map((t) => channels.find((c) => c.id === t.channel_id))
          .filter(Boolean) as SocialChannel[];
        const busy = busyId === p.id;
        return (
          <div
            key={p.id}
            className="rounded-control border border-[var(--control-border)] bg-card p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-base whitespace-pre-wrap break-words line-clamp-4">
                  {p.caption || (
                    <span className="text-muted-foreground">{tx("approvalQueue.noCaption")}</span>
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusPill status={p.status} />
                  {p.scheduled_at && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3 w-3" />
                      {formatZoned(new Date(p.scheduled_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {targets.map((c) => (
                    <Badge key={c.id} variant="secondary" className="rounded-full text-xs">
                      {PLATFORM_LABELS[c.platform]} · {c.name}
                    </Badge>
                  ))}
                </div>
              </div>
              {p.media_urls?.[0] && (
                <img
                  src={p.media_urls[0]}
                  alt={tx("approvalQueue.postMediaPreview")}
                  className="h-16 w-16 rounded-control object-cover shrink-0"
                  loading="lazy"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="h-8 rounded-full px-3.5 text-xs"
                disabled={busy}
                onClick={() => onApprove(p, false)}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {tx("approvalQueue.approve")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-8 rounded-full px-3.5 text-xs"
                disabled={busy}
                onClick={() => onApprove(p, true)}
              >
                <Send className="h-3.5 w-3.5" />
                {tx("approvalQueue.approvePublishNow")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-3.5 text-xs text-destructive"
                disabled={busy}
                onClick={() => onReject(p)}
              >
                <XCircle className="h-3.5 w-3.5" />
                {tx("approvalQueue.reject")}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function isVideoPreviewUrl(url: string): boolean {
  return /\.(mp4|mov|webm|m4v|avi|mkv)(\?|#|$)/i.test(url);
}

function SocialComposerPreview({ form, channel }: { form: PostInput; channel: SocialChannel }) {
  const { t: tx } = useTranslation("channels");
  const media = form.media_urls[0];
  // Detect video from the actual file too, not just the selected kind: the
  // uploader accepts video/* even in image mode, and rendering a video URL in
  // an <img> leaves the preview blank.
  const isVideo = form.media_kind === "video" || isVideoPreviewUrl(media ?? "");
  const platform =
    channel.platform === "instagram"
      ? "Instagram"
      : channel.platform === "facebook"
        ? "Facebook"
        : "TikTok";

  return (
    <section className="space-y-2" aria-label={`${platform} post preview`}>
      <div className="flex items-center gap-2">
        {channel.platform === "instagram" && <Instagram className="h-4 w-4" />}
        <Label>{tx("socialComposerPreview.preview", { platform })}</Label>
        <span className="text-xs text-muted-foreground">
          {tx("socialComposerPreview.updatesAsYouCompose")}
        </span>
      </div>
      <div className="mx-auto max-w-sm overflow-hidden rounded border bg-background shadow-sm">
        <div className="flex items-center gap-2 border-b px-3 py-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <span className="text-xs font-semibold">
              {channel.platform === "instagram"
                ? "IG"
                : channel.platform === "facebook"
                  ? "f"
                  : "TT"}
            </span>
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{channel.name}</p>
            {channel.username && (
              <p className="truncate text-base text-muted-foreground">@{channel.username}</p>
            )}
          </div>
        </div>
        <div
          className={`${
            channel.platform === "tiktok" ||
            form.content_type === "reel" ||
            form.content_type === "short" ||
            form.content_type === "story"
              ? "aspect-[9/16] max-h-[340px]"
              : "aspect-square"
          } bg-muted`}
        >
          {media ? (
            form.media_kind === "carousel" ? (
              <div
                className="flex h-full gap-1 overflow-x-auto"
                aria-label={`${form.media_urls.length} carousel items`}
              >
                {form.media_urls.map((url, index) =>
                  isVideoPreviewUrl(url) ? (
                    <video
                      key={`${url}-${index}`}
                      src={url}
                      controls
                      preload="metadata"
                      aria-label={`Carousel video ${index + 1}`}
                      className="h-full min-w-0 flex-1 object-cover"
                    />
                  ) : (
                    <img
                      key={`${url}-${index}`}
                      src={url}
                      alt={`Carousel item ${index + 1}`}
                      className="h-full min-w-0 flex-1 object-cover"
                    />
                  ),
                )}
              </div>
            ) : isVideo ? (
              <video
                src={media}
                controls
                preload="metadata"
                className="h-full w-full object-cover"
                aria-label={`${platform} video preview`}
              />
            ) : (
              <img
                src={media}
                alt={`${platform} post preview`}
                className="h-full w-full object-cover"
              />
            )
          ) : (
            <div className="grid h-full place-items-center px-6 text-center text-base text-muted-foreground">
              {tx("socialComposerPreview.addAnImageOrVideo")}
            </div>
          )}
        </div>
        <div className="space-y-2 px-3 py-3">
          <p className="whitespace-pre-wrap break-words text-base">
            <span className="text-base font-semibold">
              {channel.username ? `@${channel.username}` : channel.name}
            </span>{" "}
            {form.caption || (
              <span className="text-muted-foreground">
                {tx("socialComposerPreview.yourCaptionWillAppearHere")}
              </span>
            )}
          </p>
          {form.link_url?.trim() && (
            <a
              href={form.link_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-1 text-base text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{form.link_url}</span>
            </a>
          )}
          {form.media_urls.length > 1 && (
            <p className="text-xs text-muted-foreground">
              {tx("socialComposerPreview.carouselItems", { length: form.media_urls.length })}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

const SOCIAL_TABS = [
  "posts",
  "timeline",
  "scheduled",
  "approvals",
  "history",
  "performance",
  "library",
  "feed",
  "channels",
  "meta",
] as const;
type SocialTab = (typeof SOCIAL_TABS)[number];

/** Feature permission each tab needs (migration 20261129180000; same keys as nav-config). */
const SOCIAL_TAB_FEATURE = {
  posts: "social.publish",
  timeline: "social.publish",
  scheduled: "social.publish",
  approvals: "social.approve",
  history: "social.insights",
  performance: "social.insights",
  library: "social.insights",
  feed: "social.channels",
  channels: "social.channels",
  meta: "social.channels",
} as const satisfies Record<SocialTab, string>;

function SocialStudio() {
  const { t: tx } = useTranslation("channels");
  const navLabel = useNavLabel();
  const location = useLocation();
  const navigate = useNavigate({ from: "/social" });
  const featureAllowed = {
    "social.publish": useCanAct("social.publish"),
    "social.approve": useCanAct("social.approve"),
    "social.insights": useCanAct("social.insights"),
    "social.channels": useCanAct("social.channels"),
  };
  const canPublish = featureAllowed["social.publish"];
  const tabAllowed = (tab: SocialTab) => featureAllowed[SOCIAL_TAB_FEATURE[tab]];
  const rawHash = typeof location.hash === "string" ? location.hash.replace(/^#/, "") : "";
  const activeTab: SocialTab =
    SOCIAL_TABS.includes(rawHash as SocialTab) && tabAllowed(rawHash as SocialTab)
      ? (rawHash as SocialTab)
      : (SOCIAL_TABS.find(tabAllowed) ?? "posts");
  const { active: workspace } = useCurrentWorkspace();
  const { data: channels = [], refetch: refetchChannels } = useSocialChannels();
  const formatZoned = useZonedDateFormatter();

  // Surface the outcome of an OAuth login redirect (Meta, X, Threads), then clean the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("meta_error") ?? params.get("social_error");
    const connected = params.get("meta_connected");
    const socialConnected = params.get("social_connected");
    if (!err && !connected && !socialConnected) return;
    if (err) toast.error(err);
    else if (socialConnected) {
      toast.success(`Connected ${params.get("social_platform") ?? "channel"}`);
      void refetchChannels();
    } else {
      const n = Number(connected) || 0;
      const ig = Number(params.get("meta_ig")) || 0;
      const target = params.get("meta_target") === "instagram" ? "Instagram" : "Facebook";
      if (n > 0) {
        toast.success(
          ig > 0
            ? `Connected ${n} channel${n === 1 ? "" : "s"} (${ig} Instagram account${ig === 1 ? "" : "s"})`
            : `Connected ${n} channel${n === 1 ? "" : "s"} from ${target}`,
        );
        void refetchChannels();
      } else toast.warning(`No channels were connected from ${target}`);
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, [refetchChannels]);

  const { data: posts = [], isLoading, refetch: refetchPosts } = useSocialPosts("all");
  const savePost = useSaveSocialPost();
  const deletePost = useDeleteSocialPost();
  const reschedule = useRescheduleSocialPost();
  const deleteChannel = useDeleteSocialChannel();
  const publish = useServerFn(publishSocialPost);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<SocialPost | null>(null);
  const [duplicatingPost, setDuplicatingPost] = useState(false);
  const [form, setForm] = useState<PostInput>(emptyPost);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mediaInput, setMediaInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [publishMode, setPublishMode] = useState<"schedule" | "now">("schedule");

  const [confirmDeletePost, setConfirmDeletePost] = useState<SocialPost | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<SocialPost | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState<Date | undefined>(undefined);
  const [channelOpen, setChannelOpen] = useState(false);
  const [channelDraft, setChannelDraft] = useState<ChannelDraft>(emptyChannelDraft);
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState<SocialChannel | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  /** Single-flight guard for the composer's submit buttons. */
  const submitInFlight = useRef(false);
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkProgressItem[]>([]);
  const setApproval = useSetPostApproval();

  const selectedChannels = useMemo(
    () => channels.filter((c) => form.channelIds.includes(c.id)),
    [channels, form.channelIds],
  );

  const limit = useMemo(() => {
    if (!selectedChannels.length) return null;
    return Math.min(...selectedChannels.map((c) => PLATFORM_LIMITS[c.platform]));
  }, [selectedChannels]);

  /** Content types supported by every currently-selected channel. */
  const allowedTypes = useMemo<SocialContentType[]>(
    () => allowedContentTypesForChannels(selectedChannels),
    [selectedChannels],
  );

  const allowedMediaKinds = useMemo<SocialMediaKind[]>(
    () => allowedMediaKindsForSelection(form.content_type, selectedChannels),
    [form.content_type, selectedChannels],
  );

  const hasFormatConflict =
    selectedChannels.length > 0 && (allowedTypes.length === 0 || allowedMediaKinds.length === 0);

  const previewChannels = useMemo(
    () =>
      channels.filter(
        (channel) =>
          ["instagram", "facebook", "tiktok"].includes(channel.platform) &&
          form.channelIds.includes(channel.id),
      ),
    [channels, form.channelIds],
  );
  const tiktokSelected = previewChannels.some((channel) => channel.platform === "tiktok");

  const setContentType = (type: SocialContentType) => {
    setForm((f) => {
      const supportedKinds = allowedMediaKindsForSelection(type, selectedChannels);
      const nextKind = supportedKinds.includes(f.media_kind)
        ? f.media_kind
        : (supportedKinds[0] ?? defaultMediaKind(type));
      return {
        ...f,
        content_type: type,
        media_kind: nextKind,
        media_urls: type === "poll" || nextKind === "none" ? [] : f.media_urls,
        link_url: type === "story" ? "" : f.link_url,
        poll_options:
          type === "poll" ? (f.poll_options?.length ? f.poll_options : ["", ""]) : f.poll_options,
      };
    });
    setErrors({});
  };

  const toggleChannel = (channelId: string, checked: boolean) => {
    setForm((f) => {
      const nextIds = checked
        ? f.channelIds.includes(channelId)
          ? f.channelIds
          : [...f.channelIds, channelId]
        : f.channelIds.filter((id) => id !== channelId);
      const nextSelected = channels.filter((c) => nextIds.includes(c.id));
      const adjusted = pickCompatibleContentType(
        f.content_type,
        nextSelected,
        f.media_kind,
        f.media_urls,
        f.link_url,
      );
      return {
        ...f,
        channelIds: nextIds,
        content_type: adjusted.contentType,
        media_kind: adjusted.mediaKind,
        media_urls: adjusted.mediaUrls,
        link_url: adjusted.linkUrl,
      };
    });
    setErrors({});
  };

  const openComposer = (post?: SocialPost) => {
    if (post) {
      const duplicate =
        post.status === "published" ||
        post.status === "publishing" ||
        (post.social_post_targets ?? []).some((target) => target.status === "published");
      setDuplicatingPost(duplicate);
      setEditingPost(duplicate ? null : post);
      setForm({
        id: duplicate ? undefined : post.id,
        caption: post.caption,
        media_urls: post.media_urls ?? [],
        link_url: post.link_url ?? "",
        first_comment: post.first_comment ?? "",
        channelIds: (post.social_post_targets ?? []).map((t) => t.channel_id),
        scheduled_at: post.scheduled_at ? post.scheduled_at.slice(0, 16) : null,
        status: duplicate ? "draft" : post.status,
        content_type: post.content_type ?? "post",
        media_kind: post.media_kind ?? (post.media_urls?.length ? "image" : "none"),
        poll_options: post.poll_options?.length ? post.poll_options : ["", ""],
        poll_duration: post.poll_duration ?? 24,
        allow_multi_vote: post.allow_multi_vote ?? false,
        requires_approval: post.approval_status === "pending",
      });
      setPublishMode("schedule");
    } else {
      setEditingPost(null);
      setDuplicatingPost(false);
      setForm(emptyPost);
      setPublishMode("schedule");
    }
    setErrors({});
    setMediaInput("");
    setComposerOpen(true);
  };

  const submitPost = async (mode: "draft" | "scheduled" | "now") => {
    const payload: PostInput = {
      ...form,
      status: mode === "now" ? "draft" : mode,
      scheduled_at:
        mode === "scheduled" && form.scheduled_at
          ? new Date(form.scheduled_at).toISOString()
          : null,
    };
    const errs = validatePost(payload, channels);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    // A ref, not `savePost.isPending`: the second click of a double-click lands
    // in the same tick as the first, before React could re-render the disabled
    // button. Cleared in `finally`, so a failed save can be retried.
    if (submitInFlight.current) return;
    submitInFlight.current = true;

    // Save and publish are separate phases with separate failure meanings. The
    // post is persisted first; only then is the provider called, and a provider
    // failure must never be reported as "failed to save".
    let id: string;
    try {
      id = await savePost.mutateAsync({ ...payload, channels });
    } catch (e) {
      submitInFlight.current = false;
      toast.error(describeSaveFailure(e));
      return;
    }

    try {
      if (mode === "now") {
        setPublishingId(id);
        const res = await publish({ data: { postId: id, workspaceId: workspace!.id } });
        const failed = res.results.filter((r) => !r.ok);
        if (res.alreadyPublished)
          toast.info(tx("socialStudio.toastAlreadyPublishedNoDuplicateWas"));
        else if (res.ok && !failed.length)
          toast.success(tx("socialStudio.toastPublishedToAllChannels"));
        else if (res.ok)
          toast.warning(
            `Published with errors: ${failed.map((f) => `${f.channel} — ${f.error}`).join("; ")}`,
          );
        else
          toast.error(
            failed.map((f) => `${f.channel}: ${f.error}`).join("; ") || "Publishing failed",
          );
      } else {
        toast.success(mode === "scheduled" ? "Post scheduled" : "Draft saved");
      }
      setComposerOpen(false);
    } catch (e) {
      // The post is saved; only publishing failed. Say so, and leave the post.
      toast.error(tx("socialStudio.toastPostSavedButPublishingFailed"), {
        description: describeSaveFailure(e),
      });
      setComposerOpen(false);
    } finally {
      submitInFlight.current = false;
      setPublishingId(null);
    }
  };

  const publishExisting = async (post: SocialPost) => {
    if (!workspace?.id) {
      toast.error(tx("socialStudio.toastNoActiveWorkspace"));
      return;
    }
    setPublishingId(post.id);
    try {
      const res = await publish({ data: { postId: post.id, workspaceId: workspace.id } });
      const failed = res.results.filter((r) => !r.ok);
      if (res.alreadyPublished) toast.info(tx("socialStudio.toastAlreadyPublishedNoDuplicateWas"));
      else if (res.ok && !failed.length) toast.success(tx("socialStudio.toastPublished"));
      else if (res.ok)
        toast.warning(`Published with errors: ${failed.map((f) => f.channel).join(", ")}`);
      else
        toast.error(
          failed.map((f) => `${f.channel}: ${f.error}`).join("; ") || "Publishing failed",
        );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Publishing failed");
    } finally {
      setPublishingId(null);
      void refetchPosts();
    }
  };

  const publishBulk = async (batch: SocialPost[]) => {
    if (!workspace?.id || !batch.length) return;
    setBulkPublishing(true);
    const progress: BulkProgressItem[] = batch.map((p) => ({
      id: p.id,
      caption: p.caption ?? "",
      state: "pending",
    }));
    setBulkProgress(progress);
    const patch = (id: string, update: Partial<BulkProgressItem>) =>
      setBulkProgress((prev) => prev.map((i) => (i.id === id ? { ...i, ...update } : i)));
    let succeeded = 0;
    let failed = 0;
    try {
      for (const post of batch) {
        setPublishingId(post.id);
        patch(post.id, { state: "publishing" });
        try {
          const result = await publish({ data: { postId: post.id, workspaceId: workspace.id } });
          const failedTargets = result.results.filter((item) => !item.ok);
          if (result.ok && !failedTargets.length) {
            succeeded += 1;
            patch(post.id, { state: "ok" });
          } else {
            failed += 1;
            patch(post.id, {
              state: "failed",
              error:
                failedTargets.map((f) => `${f.channel}: ${f.error}`).join("; ") ||
                "Publishing failed",
            });
          }
        } catch (e) {
          failed += 1;
          patch(post.id, {
            state: "failed",
            error: e instanceof Error ? e.message : "Publishing failed",
          });
        }
      }
      if (failed === 0) toast.success(`Published ${succeeded} post${succeeded === 1 ? "" : "s"}`);
      else
        toast.warning(
          `Published ${succeeded}; ${failed} failed — see the list above for channel errors.`,
        );
    } finally {
      setPublishingId(null);
      setBulkPublishing(false);
      void refetchPosts();
    }
  };

  const approvePost = async (post: SocialPost, publishNow: boolean) => {
    if (!workspace?.id) return;
    setPublishingId(post.id);
    try {
      await setApproval.mutateAsync({ id: post.id, decision: "approved" });
      // A post with no future schedule (draft, or its time already passed) has
      // no cron run coming — approval itself must trigger the publish, so an
      // approved Instagram post actually goes live.
      const dueNow =
        publishNow ||
        post.status !== "scheduled" ||
        !post.scheduled_at ||
        new Date(post.scheduled_at).getTime() <= Date.now();
      if (dueNow) {
        await publishExisting(post);
        return;
      }
      toast.success(tx("socialStudio.toastApprovedItWillPublishAt"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Approval failed");
    } finally {
      setPublishingId(null);
    }
  };

  const rejectPost = async (post: SocialPost) => {
    setPublishingId(post.id);
    try {
      await setApproval.mutateAsync({ id: post.id, decision: "rejected" });
      toast.success(tx("socialStudio.toastPostRejected"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reject failed");
    } finally {
      setPublishingId(null);
    }
  };

  const busy = savePost.isPending || !!publishingId;
  const pendingApprovalsCount = posts.filter((p) => p.approval_status === "pending").length;

  return (
    <>
      <AppTopbar
        title={tx("socialStudio.socialStudio")}
        subtitle={tx("socialStudio.composeOnceScheduleAndPublish")}
        actions={
          canPublish ? (
            <Button size="sm" className="rounded-full" onClick={() => openComposer()}>
              <Plus className="h-4 w-4" />
              {tx("socialStudio.newPost")}
            </Button>
          ) : undefined
        }
      />
      <main className="p-6 max-w-7xl w-full mx-auto">
        <Tabs
          orientation="vertical"
          value={activeTab}
          onValueChange={(v) => navigate({ to: ".", hash: v, replace: true })}
          className="flex flex-col md:flex-row items-start gap-6"
        >
          <TabsPrimitive.List
            aria-label={tx("socialStudio.socialStudio")}
            className="w-full md:w-56 shrink-0 rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-2 space-y-3 md:sticky md:top-[calc(3.75rem+1.5rem)] md:self-start"
          >
            {(
              [
                {
                  heading: navLabel("Publishing"),
                  items: [
                    { value: "posts", label: tx("socialStudio.posts"), icon: Share2 },
                    { value: "timeline", label: tx("socialStudio.timeline"), icon: CalendarClock },
                    { value: "scheduled", label: tx("socialStudio.scheduled"), icon: Clock },
                    {
                      value: "approvals",
                      label: `${tx("socialStudio.approvals")}${pendingApprovalsCount})`,
                      icon: ShieldCheck,
                    },
                  ],
                },
                {
                  heading: navLabel("Insights & Library"),
                  items: [
                    { value: "history", label: tx("socialStudio.history"), icon: History },
                    {
                      value: "performance",
                      label: tx("socialStudio.performance"),
                      icon: BarChart3,
                    },
                    { value: "library", label: tx("socialStudio.library"), icon: BookOpen },
                  ],
                },
                {
                  heading: navLabel("Channels & Feeds"),
                  items: [
                    { value: "feed", label: tx("socialStudio.instagramFeed"), icon: Instagram },
                    {
                      value: "channels",
                      label: tx("socialStudio.channels", { length: channels.length }),
                      icon: Plug,
                    },
                    { value: "meta", label: tx("socialStudio.metaAccounts"), icon: Globe },
                  ],
                },
              ] as const
            )
              .map((group) => ({
                ...group,
                items: group.items.filter((item) => tabAllowed(item.value)),
              }))
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-2.5 pt-1 text-[11px] font-semibold uppercase  text-muted-foreground">
                    {group.heading}
                  </p>
                  <div className="grid grid-cols-2 gap-1 md:flex md:flex-col md:gap-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <TabsPrimitive.Trigger
                          key={item.value}
                          value={item.value}
                          className={cn(
                            "control-focus w-full flex items-center gap-2.5 px-2.5 py-2 rounded-control text-[13px] font-medium text-left transition-colors cursor-pointer",
                            "text-foreground/80 hover:bg-[var(--bg-row-hover)] hover:text-foreground",
                            "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:bg-primary data-[state=active]:hover:text-primary-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </TabsPrimitive.Trigger>
                      );
                    })}
                  </div>
                </div>
              ))}
          </TabsPrimitive.List>

          <div className="flex-1 min-w-0 w-full">
            <TabsContent value="posts" className="mt-0 space-y-3">
              {isLoading ? (
                <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-10 text-center text-base text-muted-foreground">
                  {tx("socialStudio.loadingPosts")}
                </div>
              ) : posts.length === 0 ? (
                <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
                  <EmptyState
                    icon={Share2}
                    title={tx("socialStudio.noPostsYet")}
                    description={tx("socialStudio.createYourFirstPostAnd")}
                    action={
                      <Button
                        size="sm"
                        className="h-9 rounded-full px-5"
                        onClick={() => openComposer()}
                      >
                        <Plus className="h-4 w-4" />
                        {tx("socialStudio.newPost")}
                      </Button>
                    }
                  />
                </div>
              ) : (
                posts.map((post) => (
                  <div
                    key={post.id}
                    className="rounded-control border border-[var(--control-border)] bg-card p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-base whitespace-pre-wrap break-words line-clamp-4">
                          {post.caption || (
                            <span className="text-muted-foreground">
                              {tx("socialStudio.noCaption")}
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <StatusPill status={post.status} />
                          {post.scheduled_at && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3 w-3" />
                              {formatZoned(new Date(post.scheduled_at), {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          )}
                          {post.published_at && (
                            <span>
                              {tx("socialStudio.toastPublished")}{" "}
                              {formatZoned(new Date(post.published_at), {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {(post.social_post_targets ?? []).map((t) => (
                            <Badge
                              key={t.id}
                              variant="secondary"
                              className="rounded-full text-xs gap-1"
                            >
                              {t.social_channels?.name ?? "Channel"}
                              <span
                                className={
                                  t.status === "published"
                                    ? "text-emerald-600"
                                    : t.status === "failed"
                                      ? "text-destructive"
                                      : "text-muted-foreground"
                                }
                              >
                                · {t.status}
                              </span>
                              {t.permalink && (
                                <a href={t.permalink} target="_blank" rel="noreferrer">
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </Badge>
                          ))}
                        </div>
                        {(post.social_post_targets ?? []).some((t) => t.error) && (
                          <p className="text-xs text-destructive">
                            {(post.social_post_targets ?? []).find((t) => t.error)?.error}
                          </p>
                        )}
                      </div>
                      {post.media_urls?.[0] &&
                        (post.media_kind === "video" ||
                        post.content_type === "reel" ||
                        post.content_type === "short" ||
                        isVideoPreviewUrl(post.media_urls[0]) ? (
                          <video
                            src={post.media_urls[0]}
                            muted
                            playsInline
                            preload="metadata"
                            aria-label={tx("socialStudio.postMediaPreview")}
                            className="h-16 w-16 rounded-control object-cover shrink-0 bg-muted"
                          />
                        ) : (
                          <img
                            src={post.media_urls[0]}
                            alt={tx("socialStudio.postMediaPreview")}
                            className="h-16 w-16 rounded-control object-cover shrink-0"
                            loading="lazy"
                          />
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.status !== "publishing" &&
                        (post.social_post_targets ?? []).some(
                          (target) => target.status === "pending" || target.status === "failed",
                        ) && (
                          <Button
                            size="sm"
                            className="h-8 rounded-full px-3.5 text-xs"
                            disabled={!!publishingId}
                            onClick={() => publishExisting(post)}
                          >
                            {publishingId === post.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {post.status === "published" ? "Retry failed channels" : "Publish now"}
                          </Button>
                        )}
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full"
                        aria-label={
                          post.status === "published" ||
                          (post.social_post_targets ?? []).some((t) => t.status === "published")
                            ? "Duplicate post"
                            : "Edit post"
                        }
                        onClick={() => openComposer(post)}
                        disabled={post.status === "publishing"}
                      >
                        {post.status === "published" ||
                        (post.social_post_targets ?? []).some((t) => t.status === "published") ? (
                          <Copy className="h-3.5 w-3.5" />
                        ) : (
                          <Pencil className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="rounded-full text-destructive"
                        onClick={() => setConfirmDeletePost(post)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </TabsContent>

            <TabsContent value="timeline" className="mt-0">
              <SocialTimeline
                posts={posts}
                isLoading={isLoading}
                onNewPost={() => openComposer()}
                onPublish={(p) => void publishExisting(p)}
                publishingId={publishingId}
              />
            </TabsContent>

            <TabsContent value="scheduled" className="mt-0">
              <ScheduledDashboard
                posts={posts}
                channels={channels}
                onEdit={(p) => openComposer(p)}
                onReschedule={(p) => {
                  setRescheduleTarget(p);
                  setRescheduleAt(p.scheduled_at ? new Date(p.scheduled_at) : undefined);
                }}
                onPublish={(p) => void publishExisting(p)}
                onBulkPublish={(batch) => void publishBulk(batch)}
                publishingId={publishingId}
                bulkPublishing={bulkPublishing}
                bulkProgress={bulkProgress}
              />
            </TabsContent>

            <TabsContent value="approvals" className="mt-0">
              <ApprovalQueue
                posts={posts.filter((p) => p.approval_status === "pending")}
                channels={channels}
                onApprove={(p, publishNow) => void approvePost(p, publishNow)}
                onReject={(p) => void rejectPost(p)}
                busyId={publishingId}
              />
            </TabsContent>

            <TabsContent value="history" className="mt-0">
              <PostHistory
                posts={posts}
                channels={channels}
                isLoading={isLoading}
                onOpenPost={(p) => openComposer(p)}
              />
            </TabsContent>

            <TabsContent value="performance" className="mt-0">
              <PostPerformance posts={posts} channels={channels} />
            </TabsContent>

            <TabsContent value="library" className="mt-0">
              <PostLibrary
                onUse={(item) => {
                  setEditingPost(null);
                  setForm({
                    ...emptyPost,
                    caption: item.caption,
                    media_urls: item.media_urls ?? [],
                    link_url: item.link_url ?? "",
                    first_comment: item.first_comment ?? "",
                    content_type: item.content_type,
                    media_kind: item.media_kind,
                    poll_options: item.poll_options?.length ? item.poll_options : ["", ""],
                    poll_duration: item.poll_duration ?? 24,
                    allow_multi_vote: !!item.allow_multi_vote,
                  });
                  setErrors({});
                  setMediaInput("");
                  setPublishMode("schedule");
                  setComposerOpen(true);
                }}
              />
            </TabsContent>

            <TabsContent value="feed" className="mt-0">
              <InstagramFeed
                channels={channels}
                posts={posts}
                onOpenPost={(p) => openComposer(p)}
              />
            </TabsContent>

            <TabsContent value="meta" className="mt-0">
              <MetaDashboard
                workspaceId={workspace?.id}
                onChanged={() => void refetchChannels?.()}
              />
            </TabsContent>

            <TabsContent value="channels" className="mt-0 space-y-3">
              {channels.length === 0 ? (
                <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
                  <EmptyState
                    icon={Share2}
                    title={tx("socialStudio.noChannelsConnectedYet")}
                    action={
                      <Button
                        size="sm"
                        className="h-9 rounded-full px-5"
                        onClick={() => {
                          setChannelDraft(emptyChannelDraft);
                          setChannelOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        {tx("socialStudio.connectChannel")}
                      </Button>
                    }
                  />
                </div>
              ) : (
                <ChannelHealthPanel
                  channels={channels}
                  posts={posts}
                  onFix={(c) => {
                    setChannelDraft({
                      id: c.id,
                      platform: c.platform,
                      name: c.name,
                      external_id: c.external_id ?? "",
                      username: c.username ?? "",
                      access_token: "",
                    });
                    setChannelOpen(true);
                  }}
                  onDelete={(c) => setConfirmDeleteChannel(c)}
                  headerActions={
                    <Button
                      variant="light"
                      size="sm"
                      className="h-9 rounded-full px-4"
                      onClick={() => {
                        setChannelDraft(emptyChannelDraft);
                        setChannelOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      {tx("socialStudio.connectChannel")}
                    </Button>
                  }
                />
              )}
            </TabsContent>
          </div>
        </Tabs>
      </main>

      {/* Composer */}
      <Dialog
        open={composerOpen}
        onOpenChange={(v) => {
          if (!busy) setComposerOpen(v);
        }}
      >
        <DialogContent
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onInteractOutside={(e) => {
            if (busy) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {duplicatingPost ? "Duplicate post" : editingPost ? "Edit post" : "New post"}
            </DialogTitle>
            <DialogDescription>
              {tx("socialStudio.selectChannelsWriteYourCaption")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{tx("socialStudio.channels2")}</Label>
              {channels.length === 0 ? (
                <div className="flex flex-col gap-3 rounded-control border border-amber-500/40 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-0.5">
                      <p className="text-base font-semibold">
                        {tx("socialStudio.noChannelConnectedYet")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {tx("socialStudio.connectAtLeastOnePage")}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full px-3.5 text-xs shrink-0"
                    onClick={() => {
                      setComposerOpen(false);
                      navigate({ to: ".", hash: "channels", replace: true });
                    }}
                  >
                    {tx("socialStudio.goToChannels")}
                  </Button>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {channels.map((c) => {
                    const checked = form.channelIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={cn(
                          "flex items-center gap-2 rounded-control border px-3 py-2.5 cursor-pointer transition-colors",
                          checked
                            ? "border-primary/45 bg-primary/[0.04]"
                            : "border-[var(--control-border)] bg-card hover:bg-muted/40",
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={busy}
                          onCheckedChange={(v) => toggleChannel(c.id, !!v)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-base font-medium truncate">{c.name}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {PLATFORM_CAPABILITY_SUMMARY[c.platform]}
                          </div>
                        </div>
                        <Badge
                          variant="secondary"
                          className="ml-auto rounded-full text-[11px] shrink-0"
                        >
                          {c.platform}
                        </Badge>
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setComposerOpen(false);
                      navigate({ to: ".", hash: "channels", replace: true });
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-control border border-dashed border-[var(--control-border)] p-2.5 text-base text-muted-foreground hover:bg-muted/50 hover:text-foreground disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tx("socialStudio.addAnotherChannel")}
                  </button>
                </div>
              )}
              {errors.channels && <p className="text-xs text-destructive">{errors.channels}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>{tx("socialStudio.contentType")}</Label>
              {hasFormatConflict ? (
                <p
                  role="alert"
                  className="rounded-control border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {tx("socialStudio.noSharedFormatWarning")}
                </p>
              ) : (
                <Tabs
                  value={form.content_type}
                  onValueChange={(v) => setContentType(v as SocialContentType)}
                >
                  <TabsList>
                    {allowedTypes.map((t) => (
                      <TabsTrigger key={t} value={t} disabled={busy}>
                        {CONTENT_TYPE_LABELS[t]}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              )}
              <p className="text-xs text-muted-foreground">
                {contentTypeSpecHint(form.content_type, selectedChannels)}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>{form.content_type === "poll" ? "Poll question" : "Caption"}</Label>
                {limit && (
                  <span
                    className={`text-xs ${form.caption.length > limit ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {form.caption.length}/{limit}
                  </span>
                )}
              </div>
              <Textarea
                rows={form.content_type === "poll" ? 3 : 6}
                value={form.caption}
                disabled={busy}
                onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
                placeholder={
                  form.content_type === "poll" ? "Ask something" : "What do you want to share?"
                }
              />
              {errors.caption && <p className="text-xs text-destructive">{errors.caption}</p>}
            </div>

            {form.content_type === "poll" && (
              <div className="space-y-3 rounded-control border p-3">
                <div className="space-y-1.5">
                  <Label>{tx("socialStudio.options")}</Label>
                  {(form.poll_options ?? []).map((opt, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        value={opt}
                        disabled={busy}
                        placeholder={`Option ${i + 1}`}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            poll_options: (f.poll_options ?? []).map((o, idx) =>
                              idx === i ? e.target.value : o,
                            ),
                          }))
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="iconSM"
                        className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                        aria-label={`Remove option ${i + 1}`}
                        disabled={busy || (form.poll_options ?? []).length <= 2}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            poll_options: (f.poll_options ?? []).filter((_, idx) => idx !== i),
                          }))
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-full px-3.5 text-xs"
                    disabled={busy || (form.poll_options ?? []).length >= 4}
                    onClick={() =>
                      setForm((f) => ({ ...f, poll_options: [...(f.poll_options ?? []), ""] }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tx("socialStudio.addOption")}
                  </Button>
                  {errors.poll_options && (
                    <p className="text-xs text-destructive">{errors.poll_options}</p>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
                  <div className="space-y-1.5">
                    <Label>{tx("socialStudio.durationHours")}</Label>
                    <Input
                      type="number"
                      min={1}
                      max={168}
                      value={form.poll_duration ?? 24}
                      disabled={busy}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, poll_duration: Number(e.target.value) }))
                      }
                    />
                    {errors.poll_duration && (
                      <p className="text-xs text-destructive">{errors.poll_duration}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="hidden sm:block invisible" aria-hidden>
                      {tx("socialStudio.allowMultipleVotes")}
                    </Label>
                    <label
                      htmlFor="allow-multi-vote"
                      className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-[var(--input-border)] bg-[var(--bg-input)] px-3.5"
                    >
                      <span className="text-base font-medium select-none">
                        {tx("socialStudio.allowMultipleVotes")}
                      </span>
                      <Switch
                        id="allow-multi-vote"
                        checked={!!form.allow_multi_vote}
                        disabled={busy}
                        onCheckedChange={(v) => setForm((f) => ({ ...f, allow_multi_vote: v }))}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {form.content_type !== "poll" && allowedMediaKinds.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>{tx("socialStudio.media")}</Label>
                  <Select
                    value={form.media_kind}
                    disabled={busy || allowedMediaKinds.length <= 1}
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        media_kind: v as SocialMediaKind,
                        media_urls: v === "none" ? [] : f.media_urls,
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 w-[160px] rounded-full px-3.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {allowedMediaKinds.map((k) => (
                        <SelectItem key={k} value={k}>
                          {MEDIA_KIND_LABELS[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {form.media_kind !== "none" && (
                  <>
                    <div className="flex gap-2">
                      <Input
                        value={mediaInput}
                        disabled={
                          busy || (form.media_kind !== "carousel" && form.media_urls.length >= 1)
                        }
                        onChange={(e) => setMediaInput(e.target.value)}
                        placeholder={MEDIA_PLACEHOLDER[form.media_kind]}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && mediaInput.trim()) {
                            e.preventDefault();
                            setForm((f) => ({
                              ...f,
                              media_urls: [...f.media_urls, mediaInput.trim()],
                            }));
                            setMediaInput("");
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 rounded-full px-4 shrink-0"
                        disabled={
                          busy ||
                          !mediaInput.trim() ||
                          (form.media_kind !== "carousel" && form.media_urls.length >= 1)
                        }
                        onClick={() => {
                          setForm((f) => ({
                            ...f,
                            media_urls: [...f.media_urls, mediaInput.trim()],
                          }));
                          setMediaInput("");
                        }}
                      >
                        {tx("socialStudio.add")}
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        ref={fileRef}
                        type="file"
                        className="hidden"
                        accept={
                          form.media_kind === "video"
                            ? "video/mp4,video/quicktime,video/webm,video/*"
                            : form.media_kind === "image" || form.media_kind === "carousel"
                              ? "image/*"
                              : "image/*,video/*"
                        }
                        multiple={form.media_kind === "carousel"}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files ?? []);
                          e.target.value = "";
                          if (!files.length) return;
                          if (!workspace?.id) {
                            toast.error(tx("socialStudio.toastNoActiveWorkspace"));
                            return;
                          }
                          if (
                            form.media_kind === "video" &&
                            files.some((f) => !f.type.startsWith("video/"))
                          ) {
                            toast.error(
                              "Select a video file (MP4, MOV, or WebM) for Reels, Shorts, or video posts.",
                            );
                            return;
                          }
                          setUploading(true);
                          try {
                            const limit =
                              form.media_kind === "carousel" ? files : files.slice(0, 1);
                            for (const file of limit) {
                              const up = await uploadSocialMedia(workspace.id, file);
                              setForm((f) => ({
                                ...f,
                                media_kind:
                                  up.kind === "video" && allowedMediaKinds.includes("video")
                                    ? "video"
                                    : f.media_kind,
                                media_urls: [...f.media_urls, up.url],
                              }));
                            }
                            toast.success(
                              limit.length > 1 ? `${limit.length} files uploaded` : "File uploaded",
                            );
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Upload failed");
                          } finally {
                            setUploading(false);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-full px-4"
                        disabled={
                          busy ||
                          uploading ||
                          (form.media_kind !== "carousel" && form.media_urls.length >= 1)
                        }
                        onClick={() => fileRef.current?.click()}
                      >
                        {uploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {uploading ? "Uploading" : "Upload file"}
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        {tx("socialStudio.storedWithThePostAnd")}
                      </span>
                    </div>

                    {form.media_urls.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {form.media_urls.map((url, i) => (
                          <span
                            key={`${url}-${i}`}
                            className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs max-w-[220px]"
                          >
                            <span className="truncate">{url}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  media_urls: f.media_urls.filter((_, idx) => idx !== i),
                                }))
                              }
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {errors.media && <p className="text-xs text-destructive">{errors.media}</p>}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>{tx("socialStudio.firstCommentOptional")}</Label>
              <Textarea
                rows={2}
                value={form.first_comment ?? ""}
                disabled={busy}
                onChange={(e) => setForm((f) => ({ ...f, first_comment: e.target.value }))}
                placeholder={tx("socialStudio.postedAsACommentRight")}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{tx("socialStudio.linkOptional")}</Label>
                <Input
                  value={form.link_url ?? ""}
                  disabled={busy || form.content_type === "story"}
                  onChange={(e) => setForm((f) => ({ ...f, link_url: e.target.value }))}
                  placeholder={
                    form.content_type === "story" ? "Not supported for stories" : "https://"
                  }
                />
                {errors.link_url && <p className="text-xs text-destructive">{errors.link_url}</p>}
              </div>
              {publishMode === "schedule" && (
                <div className="space-y-1.5">
                  <Label>{tx("socialStudio.scheduleFor")}</Label>
                  <SchedulePicker
                    value={form.scheduled_at ?? ""}
                    disabled={busy}
                    onChange={(next) => setForm((f) => ({ ...f, scheduled_at: next }))}
                  />
                  {errors.scheduled_at && (
                    <p className="text-xs text-destructive">{errors.scheduled_at}</p>
                  )}
                </div>
              )}
            </div>

            {previewChannels.map((channel) => (
              <SocialComposerPreview key={channel.id} form={form} channel={channel} />
            ))}
            {tiktokSelected && (
              <p
                role="status"
                className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-base"
              >
                {tx("socialStudio.tiktokDirectPostingIsPaused")}
              </p>
            )}
          </div>
          {/* Left: approval switch. Right: actions, with the primary action last. */}
          <DialogFooter className="flex-col gap-3 border-t border-[var(--hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2.5 text-base whitespace-nowrap shrink-0">
              <Switch
                checked={!!form.requires_approval}
                onCheckedChange={(v) => setForm((f) => ({ ...f, requires_approval: v }))}
              />
              <span className="font-medium">{tx("socialStudio.requireApproval")}</span>
            </label>
            <div className="flex flex-wrap w-full items-center justify-end gap-2 sm:w-auto">
              <Button
                variant="ghost"
                size="sm"
                className="h-9 rounded-full px-3.5 whitespace-nowrap"
                onClick={() => setComposerOpen(false)}
                disabled={busy}
              >
                {tx("socialStudio.cancel")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-full px-4 whitespace-nowrap"
                onClick={() => submitPost("draft")}
                disabled={busy}
              >
                <Save className="h-3.5 w-3.5" />
                {tx("socialStudio.saveDraft")}
              </Button>
              {/* Split button: unified pill container with crisp height and inner separator. */}
              <div className="inline-flex items-center rounded-full overflow-hidden shrink-0">
                <Button
                  size="sm"
                  onClick={() => submitPost(publishMode === "now" ? "now" : "scheduled")}
                  disabled={busy || tiktokSelected || hasFormatConflict}
                  className="h-9 rounded-none px-4 whitespace-nowrap"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : publishMode === "now" ? (
                    <Send className="h-4 w-4" />
                  ) : (
                    <CalendarClock className="h-4 w-4" />
                  )}
                  {publishMode === "now" ? "Publish now" : "Schedule post"}
                </Button>
                <span aria-hidden className="w-px self-stretch bg-primary-foreground/25" />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      disabled={busy}
                      size="iconSM"
                      aria-label={tx("socialStudio.choosePublishMode")}
                      className="h-9 w-9 rounded-none"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onSelect={() => setPublishMode("schedule")}>
                      <CalendarClock className="mr-2 h-3.5 w-3.5" />
                      {tx("socialStudio.schedulePost")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setPublishMode("now")}>
                      <Send className="mr-2 h-3.5 w-3.5" />
                      {tx("socialStudio.publishNow")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Channel dialog */}
      <Dialog
        open={!!rescheduleTarget}
        onOpenChange={(v) => {
          if (!v) setRescheduleTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tx("socialStudio.reschedulePost")}</DialogTitle>
            <DialogDescription>{tx("socialStudio.pickANewPublishTime")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>{tx("socialStudio.publishAt")}</Label>
            <DateTimePicker value={rescheduleAt} onChange={setRescheduleAt} clearable={false} />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-full px-4"
              disabled={reschedule.isPending}
              onClick={async () => {
                if (!rescheduleTarget) return;
                await reschedule.mutateAsync({ id: rescheduleTarget.id, scheduled_at: null });
                toast.success(tx("socialStudio.toastMovedBackToDrafts"));
                setRescheduleTarget(null);
              }}
            >
              {tx("socialStudio.moveToDraft")}
            </Button>
            <Button
              size="sm"
              className="h-9 rounded-full px-4"
              disabled={reschedule.isPending || !rescheduleAt}
              onClick={async () => {
                if (!rescheduleTarget || !rescheduleAt) return;
                if (rescheduleAt.getTime() < Date.now() - 60_000) {
                  toast.error(tx("socialStudio.toastPickATimeInThe"));
                  return;
                }
                await reschedule.mutateAsync({
                  id: rescheduleTarget.id,
                  scheduled_at: rescheduleAt.toISOString(),
                });
                toast.success(tx("socialStudio.toastPostRescheduled"));
                setRescheduleTarget(null);
              }}
            >
              {reschedule.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {tx("socialStudio.saveTime")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ChannelSetupDialog open={channelOpen} onOpenChange={setChannelOpen} initial={channelDraft} />

      <ConfirmDialog
        open={!!confirmDeletePost}
        onOpenChange={(v) => !v && setConfirmDeletePost(null)}
        title={tx("socialStudio.deleteThisPost")}
        description={tx("socialStudio.thePostAndItsChannel")}
        confirmLabel={tx("socialStudio.delete")}
        destructive
        onConfirm={async () => {
          if (!confirmDeletePost) return;
          try {
            await deletePost.mutateAsync(confirmDeletePost.id);
            toast.success(tx("socialStudio.toastPostDeleted"));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed to delete");
          } finally {
            setConfirmDeletePost(null);
          }
        }}
      />
      <ConfirmDialog
        open={!!confirmDeleteChannel}
        onOpenChange={(v) => !v && setConfirmDeleteChannel(null)}
        title={tx("socialStudio.disconnectChannel")}
        description={tx("socialStudio.scheduledPostsTargetingThisChannel")}
        confirmLabel={tx("socialStudio.disconnect")}
        destructive
        onConfirm={async () => {
          if (!confirmDeleteChannel) return;
          try {
            await deleteChannel.mutateAsync(confirmDeleteChannel.id);
            toast.success(tx("socialStudio.toastChannelDisconnected"));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed to disconnect");
          } finally {
            setConfirmDeleteChannel(null);
          }
        }}
      />
    </>
  );
}

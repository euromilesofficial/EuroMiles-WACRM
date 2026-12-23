import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CheckCircle2,
  Eye,
  FileText,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  UsersRound,
  XCircle,
  Zap,
} from "lucide-react";

import {
  getMarketingAdminOverview,
  mutateMarketingEntityAdmin,
  type CampaignAdminItem,
} from "@/lib/admin/marketing.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpInspectDialog,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "./shared-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ConfirmMkt = {
  entity: "campaign" | "drip" | "social_post" | "template";
  id: string;
  action: string;
  title: string;
  description: string;
  destructive?: boolean;
} | null;

export function MarketingConsole() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getMarketingAdminOverview);
  const mutateFn = useServerFn(mutateMarketingEntityAdmin);

  const [tab, setTab] = React.useState<"campaigns" | "drips" | "social" | "audiences">("campaigns");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [confirm, setConfirm] = React.useState<ConfirmMkt>(null);
  const [inspectCampaign, setInspectCampaign] = React.useState<CampaignAdminItem | null>(null);

  const query = useQuery({
    queryKey: ["admin", "marketing-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (input: {
      entity: "campaign" | "drip" | "social_post" | "template";
      id: string;
      action: string;
    }) => mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("Marketing entity updated.");
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["admin", "marketing-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const q = search.trim().toLowerCase();

  const campaigns = React.useMemo(
    () =>
      (query.data?.campaigns ?? []).filter((c) => {
        if (statusFilter === "pending_approval") {
          if (c.approvalStatus !== "pending") return false;
        } else if (statusFilter !== "all" && c.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [c.name, c.channel, c.workspaceName, c.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.campaigns, q, statusFilter],
  );

  const drips = React.useMemo(
    () =>
      (query.data?.drips ?? []).filter((d) => {
        if (statusFilter !== "all" && d.status !== statusFilter) return false;
        if (!q) return true;
        return [d.name, d.workspaceName, d.triggerType ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.drips, q, statusFilter],
  );

  const socialPosts = React.useMemo(
    () =>
      (query.data?.socialPosts ?? []).filter((s) => {
        if (statusFilter === "pending_approval") {
          if (s.approvalStatus !== "pending") return false;
        } else if (statusFilter !== "all" && s.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [s.caption ?? "", s.workspaceName, s.contentType, s.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.socialPosts, q, statusFilter],
  );

  const audiences = React.useMemo(
    () =>
      (query.data?.audiencesAndTemplates ?? []).filter((a) => {
        if (statusFilter !== "all" && a.kind !== statusFilter) return false;
        if (!q) return true;
        return [a.name, a.workspaceName, a.meta].some((v) => v.toLowerCase().includes(q));
      }),
    [query.data?.audiencesAndTemplates, q, statusFilter],
  );

  const totalCount =
    tab === "campaigns"
      ? campaigns.length
      : tab === "drips"
        ? drips.length
        : tab === "social"
          ? socialPosts.length
          : audiences.length;
  const safePage = clampPage(page, totalCount, pageSize);
  const pagedCampaigns = React.useMemo(
    () => pageSlice(campaigns, safePage, pageSize),
    [campaigns, safePage, pageSize],
  );
  const pagedDrips = React.useMemo(
    () => pageSlice(drips, safePage, pageSize),
    [drips, safePage, pageSize],
  );
  const pagedSocial = React.useMemo(
    () => pageSlice(socialPosts, safePage, pageSize),
    [socialPosts, safePage, pageSize],
  );
  const pagedAudiences = React.useMemo(
    () => pageSlice(audiences, safePage, pageSize),
    [audiences, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  function switchTab(next: typeof tab) {
    setTab(next);
    setStatusFilter("all");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Campaigns"
          value={query.isLoading ? null : String(k?.campaignsTotal ?? 0)}
          icon={Send}
          tone="text-sky-600 dark:text-sky-400"
          hint={`${k?.runningOrScheduled ?? 0} running/scheduled · ${(k?.totalSent ?? 0).toLocaleString()} sent`}
        />
        <OpKpiCard
          label="Pending Approvals"
          value={query.isLoading ? null : String(k?.pendingApproval ?? 0)}
          icon={Megaphone}
          tone={
            (k?.pendingApproval ?? 0) > 0
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground"
          }
          hint="Campaigns & social posts awaiting review"
        />
        <OpKpiCard
          label="Drip Sequences"
          value={query.isLoading ? null : String(k?.dripActive ?? 0)}
          icon={Zap}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${k?.dripEnrolled ?? 0} total enrolled contacts`}
        />
        <OpKpiCard
          label="Audiences & Social"
          value={query.isLoading ? null : String(k?.audienceListsAndSegments ?? 0)}
          icon={UsersRound}
          hint={`${k?.socialScheduledOrPending ?? 0} scheduled/pending social posts`}
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <Tabs value={tab} onValueChange={(v) => switchTab(v as typeof tab)}>
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-10 flex-wrap">
            <TabsTrigger value="campaigns">Campaigns ({campaigns.length})</TabsTrigger>
            <TabsTrigger value="drips">Drip Sequences ({drips.length})</TabsTrigger>
            <TabsTrigger value="social">Social Queue ({socialPosts.length})</TabsTrigger>
            <TabsTrigger value="audiences">
              Audiences &amp; Presets ({audiences.length})
            </TabsTrigger>
          </TabsList>
          <SearchBox
            value={search}
            onValueChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
            placeholder="Search workspace, campaign, channel, list..."
            className="flex-1 min-w-[220px] [&_input]:!h-10"
          />
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-10 w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All items</SelectItem>
              {tab === "campaigns" && (
                <>
                  <SelectItem value="pending_approval">Pending approval</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </>
              )}
              {tab === "drips" && (
                <>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </>
              )}
              {tab === "social" && (
                <>
                  <SelectItem value="pending_approval">Pending approval</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </>
              )}
              {tab === "audiences" && (
                <>
                  <SelectItem value="list">Contact Lists</SelectItem>
                  <SelectItem value="segment">Segments</SelectItem>
                  <SelectItem value="template">Campaign Presets</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh marketing data"
          >
            <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <TabsContent value="campaigns" className="mt-4 space-y-2.5">
          {query.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
          ) : pagedCampaigns.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No campaigns match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedCampaigns.map((c) => {
                const isRunning = c.status === "running" || c.status === "scheduled";
                return (
                  <Card key={c.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="uppercase text-xs">
                            {c.channel}
                          </Badge>
                          <span className="font-medium truncate">{c.name}</span>
                          <Badge variant="outline" className={OP_STATUS_TONE[c.status] ?? ""}>
                            {c.status}
                          </Badge>
                          {c.approvalStatus !== "not_required" && (
                            <Badge
                              variant="outline"
                              className={OP_STATUS_TONE[c.approvalStatus] ?? ""}
                            >
                              Approval: {c.approvalStatus}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{c.workspaceName}</span>
                          <span>· Audience: {c.totalRecipients}</span>
                          <span>· Sent: {c.sentCount}</span>
                          <span>· Delivered: {c.deliveredCount}</span>
                          {c.failedCount > 0 && (
                            <span className="text-rose-600 dark:text-rose-400">
                              · {c.failedCount} failed
                            </span>
                          )}
                          <span>· Created {fmtWhen(c.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button variant="outline" size="sm" onClick={() => setInspectCampaign(c)}>
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Details
                        </Button>
                        {c.approvalStatus === "pending" && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConfirm({
                                  entity: "campaign",
                                  id: c.id,
                                  action: "approve",
                                  title: `Approve campaign "${c.name}"?`,
                                  description: "Approves campaign for tenant dispatch.",
                                })
                              }
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() =>
                                setConfirm({
                                  entity: "campaign",
                                  id: c.id,
                                  action: "reject",
                                  title: `Reject campaign "${c.name}"?`,
                                  description: "Rejects and pauses campaign execution.",
                                  destructive: true,
                                })
                              }
                            >
                              <XCircle className="w-3.5 h-3.5 mr-1.5" />
                              Reject
                            </Button>
                          </>
                        )}
                        {isRunning ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirm({
                                entity: "campaign",
                                id: c.id,
                                action: "pause",
                                title: `Pause campaign "${c.name}"?`,
                                description: "Stops further dispatches for this campaign.",
                              })
                            }
                          >
                            <PauseCircle className="w-3.5 h-3.5 mr-1.5" />
                            Pause
                          </Button>
                        ) : (
                          c.status === "paused" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConfirm({
                                  entity: "campaign",
                                  id: c.id,
                                  action: "resume",
                                  title: `Resume campaign "${c.name}"?`,
                                  description: "Sets campaign status back to running.",
                                })
                              }
                            >
                              <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                              Resume
                            </Button>
                          )
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={campaigns.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="campaigns"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="drips" className="mt-4 space-y-2.5">
          {pagedDrips.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No drip sequences match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedDrips.map((d) => (
                <Card key={d.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{d.name}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[d.status] ?? ""}>
                          {d.status}
                        </Badge>
                        {d.triggerType && <Badge variant="secondary">{d.triggerType}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{d.workspaceName}</span>
                        <span>· {d.enrolledCount} enrolled</span>
                        <span>· {d.completedCount} completed</span>
                        <span>· Created {fmtWhen(d.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfirm({
                            entity: "drip",
                            id: d.id,
                            action: d.status === "active" ? "pause" : "activate",
                            title:
                              d.status === "active"
                                ? `Pause drip "${d.name}"?`
                                : `Activate drip "${d.name}"?`,
                            description: "Updates tenant drip sequence execution status.",
                          })
                        }
                      >
                        {d.status === "active" ? "Pause" : "Activate"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={drips.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="sequences"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="social" className="mt-4 space-y-2.5">
          {pagedSocial.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No social posts match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedSocial.map((s) => (
                <Card key={s.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="uppercase text-xs">
                          {s.contentType}
                        </Badge>
                        <span className="font-medium truncate">
                          {s.caption || `Post ${s.id.slice(0, 8)}`}
                        </span>
                        <Badge variant="outline" className={OP_STATUS_TONE[s.status] ?? ""}>
                          {s.status}
                        </Badge>
                        {s.approvalStatus !== "not_required" && (
                          <Badge
                            variant="outline"
                            className={OP_STATUS_TONE[s.approvalStatus] ?? ""}
                          >
                            {s.approvalStatus}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{s.workspaceName}</span>
                        {s.scheduledAt && <span>· Scheduled {fmtWhen(s.scheduledAt)}</span>}
                        {s.publishedAt && <span>· Published {fmtWhen(s.publishedAt)}</span>}
                      </div>
                      {s.lastError && (
                        <div className="text-xs text-rose-600 dark:text-rose-400">
                          {s.lastError}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {s.approvalStatus === "pending" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "social_post",
                              id: s.id,
                              action: "approve",
                              title: "Approve social post?",
                              description: "Allows scheduled post publishing.",
                            })
                          }
                        >
                          Approve
                        </Button>
                      )}
                      {s.status !== "cancelled" && s.status !== "published" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "social_post",
                              id: s.id,
                              action: "cancel",
                              title: "Cancel scheduled social post?",
                              description: "Cancels publishing for this post.",
                              destructive: true,
                            })
                          }
                        >
                          Cancel post
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() =>
                          setConfirm({
                            entity: "social_post",
                            id: s.id,
                            action: "delete",
                            title: "Delete social post?",
                            description: "Permanently deletes this post from Social Studio.",
                            destructive: true,
                          })
                        }
                        aria-label="Delete social post"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={socialPosts.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="posts"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="audiences" className="mt-4 space-y-2.5">
          {pagedAudiences.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No audience lists, segments, or campaign presets match.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedAudiences.map((a) => (
                <Card key={`${a.kind}:${a.id}`}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                        <Badge variant="secondary" className="uppercase text-xs">
                          {a.kind}
                        </Badge>
                        <span className="font-medium truncate">{a.name}</span>
                        {a.isShared && (
                          <Badge variant="outline" className={OP_STATUS_TONE.active}>
                            Shared preset
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{a.workspaceName}</span>
                        <span>· {a.meta}</span>
                        <span>
                          ·{" "}
                          {a.kind === "template"
                            ? `${a.countValue} uses`
                            : `${a.countValue} members`}
                        </span>
                      </div>
                    </div>

                    {a.kind === "template" && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "template",
                              id: a.id,
                              action: a.isShared ? "unshare" : "share",
                              title: a.isShared
                                ? `Make preset "${a.name}" private?`
                                : `Share preset "${a.name}"?`,
                              description: "Toggles shared visibility for this campaign template.",
                            })
                          }
                        >
                          <Share2 className="w-3.5 h-3.5 mr-1.5" />
                          {a.isShared ? "Unshare" : "Share"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setConfirm({
                              entity: "template",
                              id: a.id,
                              action: "delete",
                              title: `Delete preset "${a.name}"?`,
                              description: "Permanently deletes this campaign template.",
                              destructive: true,
                            })
                          }
                          aria-label={`Delete preset ${a.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={audiences.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="items"
                />
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>

      <OpInspectDialog
        open={Boolean(inspectCampaign)}
        onClose={() => setInspectCampaign(null)}
        title={inspectCampaign?.name ?? ""}
        subtitle={
          inspectCampaign
            ? `${inspectCampaign.workspaceName} · ${inspectCampaign.channel}`
            : undefined
        }
        status={inspectCampaign?.status}
        fields={
          inspectCampaign
            ? [
                { label: "Campaign ID", value: inspectCampaign.id },
                { label: "Approval Status", value: inspectCampaign.approvalStatus },
                { label: "Recipients", value: inspectCampaign.totalRecipients },
                { label: "Sent", value: inspectCampaign.sentCount },
                { label: "Delivered", value: inspectCampaign.deliveredCount },
                { label: "Failed", value: inspectCampaign.failedCount },
                { label: "Clicked", value: inspectCampaign.clickedCount },
                { label: "Scheduled At", value: inspectCampaign.scheduledAt },
              ]
            : []
        }
      />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirm?.destructive
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              disabled={mutation.isPending}
              onClick={() => {
                if (!confirm) return;
                mutation.mutate({
                  entity: confirm.entity,
                  id: confirm.id,
                  action: confirm.action,
                });
              }}
            >
              {mutation.isPending ? "Applying..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

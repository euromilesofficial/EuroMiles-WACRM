import { createFileRoute, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import {
  Send,
  Plus,
  MoreHorizontal,
  Copy,
  Archive,
  ArchiveRestore,
  ShieldCheck,
  Sparkles,
  Rocket,
  Loader2,
  Play,
  Pause,
  Trash2,
  Radio,
  Repeat,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  useCampaigns,
  useUpsertCampaign,
  useMarketingRealtime,
  type CampaignRow,
} from "@/hooks/use-marketing";
import {
  duplicateCampaign,
  enqueueCampaign,
  pauseCampaign,
  resumeCampaign,
  cancelCampaign,
} from "@/lib/marketing/marketing.functions";
import { useQueryClient } from "@tanstack/react-query";
import {
  CampaignWizard,
  type CampaignWizardMode,
} from "@/components/app/campaigns/campaign-wizard";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/shared/components/empty-state";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { SegmentedControl } from "@/shared/components";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";
import { useTranslation } from "react-i18next";

/**
 * `?new=broadcast` opens the wizard straight into one-time broadcast mode.
 * "Broadcast" is an alias for a non-recurring Campaign, not a second model, so
 * the Broadcasts page hands off here instead of owning its own editor.
 */
export const Route = createFileRoute("/_authenticated/campaigns/")({
  // Optional, so every other link to /campaigns stays a bare link.
  validateSearch: (search: Record<string, unknown>): { new?: CampaignWizardMode } =>
    search.new === "broadcast" || search.new === "campaign"
      ? { new: search.new as CampaignWizardMode }
      : {},
  component: CampaignsPage,
});

const STATUS_TONES: Record<string, BadgeProps["variant"]> = {
  running: "success",
  scheduled: "info",
  completed: "neutral",
  draft: "neutral",
  paused: "warning",
  failed: "danger",
};

type TabId = "active" | "drafts" | "approval" | "archived";
type TypeFilter = "all" | "campaign" | "broadcast";

function CampaignsPage() {
  const { t: tx } = useTranslation("campaigns");
  useMarketingRealtime();
  const formatZoned = useZonedDateFormatter();
  const { data: campaigns, isLoading, isError, error, refetch } = useCampaigns();
  const upsert = useUpsertCampaign();
  const duplicate = useServerFn(duplicateCampaign);
  const enqueue = useServerFn(enqueueCampaign);
  const pause = useServerFn(pauseCampaign);
  const resume = useServerFn(resumeCampaign);
  const cancel = useServerFn(cancelCampaign);
  const qc = useQueryClient();
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const navigate = Route.useNavigate();
  const { new: newParam } = Route.useSearch();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardInitial, setWizardInitial] = useState<Partial<CampaignRow> | undefined>();
  const [wizardMode, setWizardMode] = useState<CampaignWizardMode>("campaign");

  // Deep link from /broadcasts. The param is cleared as the wizard opens so a
  // refresh or a back navigation does not reopen it.
  useEffect(() => {
    if (!newParam) return;
    setWizardInitial(undefined);
    setWizardMode(newParam);
    setWizardOpen(true);
    navigate({ search: {}, replace: true });
  }, [newParam, navigate]);
  const [tab, setTab] = useState<TabId>("active");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const canSend = useCanAct("campaigns.send");
  const canDelete = useCanAct("campaigns.delete");
  // Enforced in the database too (migration 20261129200100).
  const canCreate = useCanAct("campaigns.create");

  const counts = useMemo(() => {
    const all = campaigns ?? [];
    return {
      active: all.filter(
        (c) =>
          !(c as any).archived_at &&
          !["draft"].includes(c.status) &&
          (c as any).approval_status !== "pending",
      ).length,
      drafts: all.filter(
        (c) =>
          !(c as any).archived_at &&
          c.status === "draft" &&
          (c as any).approval_status !== "pending",
      ).length,
      approval: all.filter(
        (c) => (c as any).approval_status === "pending" && !(c as any).archived_at,
      ).length,
      archived: all.filter((c) => !!(c as any).archived_at).length,
    };
  }, [campaigns]);

  const filtered = useMemo(() => {
    const all = campaigns ?? [];
    const bySearch = (c: CampaignRow) =>
      !search || c.name.toLowerCase().includes(search.toLowerCase());
    return all.filter((c) => {
      const a = c as any;
      const isBroadcastRow = c.type === "broadcast" && !a.is_recurring;
      if (typeFilter === "broadcast" && !isBroadcastRow) return false;
      if (typeFilter === "campaign" && isBroadcastRow) return false;
      if (!bySearch(c)) return false;
      if (tab === "archived") return !!a.archived_at;
      if (a.archived_at) return false;
      if (tab === "approval") return a.approval_status === "pending";
      if (tab === "drafts") return c.status === "draft" && a.approval_status !== "pending";
      return !["draft"].includes(c.status) && a.approval_status !== "pending";
    });
  }, [campaigns, search, tab, typeFilter]);

  const openNew = (mode: CampaignWizardMode = "campaign") => {
    setWizardInitial(undefined);
    setWizardMode(mode);
    setWizardOpen(true);
  };

  const handleDuplicate = async (id: string) => {
    try {
      await duplicate({ data: { campaignId: id } });
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success(tx("campaignsPage.toastCampaignDuplicated"));
    } catch (e: any) {
      toast.error(e.message ?? "Failed to duplicate");
    }
  };

  const handleArchive = async (c: CampaignRow, archive: boolean) => {
    try {
      await upsert.mutateAsync({
        id: c.id,
        archived_at: archive ? new Date().toISOString() : (null as any),
      } as any);
      toast.success(archive ? "Campaign archived" : "Campaign restored");
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    }
  };

  const handleApprove = async (c: CampaignRow) => {
    if (!canSend) return;
    try {
      await upsert.mutateAsync({
        id: c.id,
        approval_status: "approved",
        approved_at: new Date().toISOString(),
        status: c.scheduled_at ? "scheduled" : "running",
      } as any);
      toast.success(tx("campaignsPage.toastCampaignApproved"));
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    }
  };

  const handlePublish = async (c: CampaignRow) => {
    if (!canSend || publishingId) return;
    setPublishingId(c.id);
    try {
      const res = (await enqueue({ data: { campaignId: c.id } })) as
        { ok?: boolean; status?: string; enqueued?: number } | undefined;
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["campaigns"] }),
        qc.invalidateQueries({ queryKey: ["campaign", c.id] }),
      ]);
      if (res?.status !== "running" && res?.status !== "scheduled") {
        toast.error(
          tx("campaignsPage.toastCampaignPublishFailed", {
            defaultValue: "No eligible recipients could be queued for this campaign.",
          }),
        );
        return;
      }
      toast.success(
        res.status === "scheduled"
          ? tx("campaignsPage.toastCampaignScheduled", { defaultValue: "Campaign scheduled" })
          : tx("campaignsPage.toastCampaignPublished", { defaultValue: "Campaign published" }),
      );
      if (tab === "drafts" && counts.drafts <= 1) {
        setTab("active");
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to publish campaign", {
        action: {
          label: tx("campaignsPage.editInWizard"),
          onClick: () => {
            setWizardInitial(c);
            setWizardOpen(true);
          },
        },
      });
    } finally {
      setPublishingId(null);
    }
  };

  const handleStatusAction = async (c: CampaignRow, action: "pause" | "resume" | "cancel") => {
    if (publishingId) return;
    if ((action === "pause" || action === "resume") && !canSend) return;
    if (action === "cancel" && !canDelete) return;
    setPublishingId(c.id);
    try {
      if (action === "pause") await pause({ data: { campaignId: c.id } });
      else if (action === "resume") await resume({ data: { campaignId: c.id } });
      else await cancel({ data: { campaignId: c.id } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["campaigns"] }),
        qc.invalidateQueries({ queryKey: ["campaign", c.id] }),
      ]);
      toast.success(
        action === "pause"
          ? tx("campaignsPage.toastCampaignPaused", { defaultValue: "Campaign paused" })
          : action === "resume"
            ? tx("campaignsPage.toastCampaignResumed", { defaultValue: "Campaign resumed" })
            : tx("campaignsPage.toastCampaignCancelled", { defaultValue: "Campaign cancelled" }),
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to update campaign status");
    } finally {
      setPublishingId(null);
    }
  };

  return (
    <>
      <AppTopbar
        title={tx("campaignsPage.campaigns")}
        subtitle={tx("campaignsPage.broadcastMessagingTemplateCampaigns")}
        actions={
          <Button size="sm" disabled={!canCreate} onClick={() => openNew()}>
            <Sparkles className="w-4 h-4" /> {tx("campaignsPage.newCampaign")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Tabs & search */}
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)}>
            <TabsList>
              {(
                [
                  { id: "active", label: "Active", n: counts.active },
                  { id: "drafts", label: "Drafts", n: counts.drafts },
                  { id: "approval", label: "Approval", n: counts.approval },
                  { id: "archived", label: "Archived", n: counts.archived },
                ] as { id: TabId; label: string; n: number }[]
              ).map((t) => (
                <TabsTrigger key={t.id} value={t.id}>
                  {t.label}
                  <span className="text-xs tabular-nums text-muted-foreground">{t.n}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <SegmentedControl
              size="sm"
              ariaLabel={tx("campaignsPage.filterType", { defaultValue: "Filter campaign type" })}
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: "all", label: tx("campaignsPage.allTypes", { defaultValue: "All" }) },
                {
                  value: "campaign",
                  label: tx("campaignsPage.campaignsOnly", { defaultValue: "Campaigns" }),
                },
                {
                  value: "broadcast",
                  label: tx("campaignsPage.broadcastsOnly", { defaultValue: "Broadcasts" }),
                },
              ]}
            />
            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder={tx("campaignsPage.searchCampaigns")}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="text-base text-muted-foreground">
            {tx("campaignsPage.loadingCampaigns")}
          </div>
        ) : isError ? (
          <Card
            className="p-6 text-center !shadow-none border border-[var(--hairline)]"
            role="alert"
          >
            <div className="font-medium text-destructive">
              {tx("campaignsPage.couldnTLoadCampaigns")}
            </div>
            <div className="text-base text-muted-foreground mt-1">
              {(error as Error)?.message ?? "Unexpected error."}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-4 h-9 rounded-full px-4"
              onClick={() => void refetch()}
            >
              {tx("campaignsPage.retry")}
            </Button>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="!shadow-none border border-[var(--hairline)]">
            <EmptyState
              icon={Send}
              variant={search.trim() ? "filter" : "default"}
              title={
                search.trim()
                  ? "No matching campaigns"
                  : tab === "archived"
                    ? "Nothing archived"
                    : "No campaigns here"
              }
              description={
                search.trim()
                  ? "Try adjusting your search query or clearing the filter."
                  : tab === "archived"
                    ? "Archived campaigns will appear here."
                    : "Create your first campaign to reach a segment or list with a WhatsApp message."
              }
              action={
                search.trim() ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-full px-4"
                    onClick={() => setSearch("")}
                  >
                    {tx("campaignsPage.clearSearch", { defaultValue: "Clear search" })}
                  </Button>
                ) : tab !== "archived" ? (
                  <Button
                    size="sm"
                    className="h-9 rounded-full px-5"
                    disabled={!canCreate}
                    onClick={() => openNew()}
                  >
                    <Plus className="w-4 h-4" /> {tx("campaignsPage.newCampaign")}
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-hidden">
            <div className="divide-y divide-border">
              {filtered.map((c) => {
                const a = c as any;
                const isPending = a.approval_status === "pending";
                const isBroadcastRow = c.type === "broadcast" && !a.is_recurring;
                return (
                  <div
                    key={c.id}
                    className="group p-5 flex flex-wrap items-center gap-4 hover:bg-muted/40 transition"
                  >
                    <Link
                      to="/campaigns/$campaignId"
                      params={{ campaignId: c.id }}
                      className="flex items-center gap-4 flex-1 min-w-[220px]"
                    >
                      <div
                        className={`w-10 h-10 rounded-full grid place-items-center shrink-0 ${
                          isBroadcastRow
                            ? "bg-sky-500/12 text-sky-600 dark:text-sky-400"
                            : "bg-[var(--brand-soft)] text-primary"
                        }`}
                      >
                        {isBroadcastRow ? (
                          <Radio className="w-4 h-4" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium truncate">{c.name}</span>
                          {isBroadcastRow ? (
                            <Badge variant="info" className="text-[11px] h-5 px-2 shrink-0">
                              <Radio className="w-3 h-3" />{" "}
                              {tx("campaignsPage.typeBroadcast", { defaultValue: "Broadcast" })}
                            </Badge>
                          ) : a.is_recurring ? (
                            <Badge variant="purple" className="text-[11px] h-5 px-2 shrink-0">
                              <Repeat className="w-3 h-3" />{" "}
                              {tx("campaignsPage.typeRecurring", { defaultValue: "Recurring" })}
                            </Badge>
                          ) : (
                            <Badge variant="neutral" className="text-[11px] h-5 px-2 shrink-0">
                              {tx("campaignsPage.typeCampaign", { defaultValue: "Campaign" })}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {c.total_recipients.toLocaleString()}{" "}
                          {tx("campaignsPage.recipientsThrottleMin", {
                            throttle_per_minute: c.throttle_per_minute,
                          })}
                          {c.scheduled_at
                            ? ` · ${formatZoned(new Date(c.scheduled_at), {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}`
                            : ""}
                          {a.is_recurring ? " · Recurring" : ""}
                        </div>
                      </div>
                    </Link>
                    <div className="flex gap-6 text-base ">
                      <Kpi label={tx("campaignsPage.sent")} v={c.sent_count} />
                      <Kpi label={tx("campaignsPage.delivered")} v={c.delivered_count} />
                      <Kpi label={tx("campaignsPage.read")} v={c.read_count} />
                      <Kpi label={tx("campaignsPage.failed")} v={c.failed_count} />
                    </div>
                    <div className="flex items-center gap-2">
                      {isPending && (
                        <Badge variant="warning">
                          <ShieldCheck className="w-3 h-3" /> {tx("campaignsPage.awaitingApproval")}
                        </Badge>
                      )}
                      <Badge
                        variant={STATUS_TONES[c.status] ?? "neutral"}
                        dot
                        className="capitalize"
                      >
                        {c.status}
                      </Badge>
                      {canSend && c.status === "draft" && !isPending && !a.archived_at && (
                        <Button
                          variant="light"
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs"
                          disabled={publishingId === c.id}
                          onClick={() => handlePublish(c)}
                        >
                          {publishingId === c.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Rocket className="w-3.5 h-3.5" />
                          )}
                          {c.scheduled_at
                            ? tx("campaignsPage.schedule", { defaultValue: "Schedule" })
                            : tx("campaignsPage.publish", { defaultValue: "Publish" })}
                        </Button>
                      )}
                      {canSend && c.status === "paused" && !isPending && !a.archived_at && (
                        <Button
                          variant="light"
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs"
                          disabled={publishingId === c.id}
                          onClick={() => handleStatusAction(c, "resume")}
                        >
                          {publishingId === c.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {tx("campaignsPage.resume", { defaultValue: "Resume" })}
                        </Button>
                      )}
                      {canSend &&
                        (c.status === "running" || c.status === "scheduled") &&
                        !isPending &&
                        !a.archived_at && (
                          <Button
                            variant="light"
                            size="sm"
                            className="h-8 rounded-full px-3 text-xs"
                            disabled={publishingId === c.id}
                            onClick={() => handleStatusAction(c, "pause")}
                          >
                            {publishingId === c.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Pause className="w-3.5 h-3.5" />
                            )}
                            {tx("campaignsPage.pause", { defaultValue: "Pause" })}
                          </Button>
                        )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="iconSM"
                            className="rounded-full text-muted-foreground opacity-100 sm:opacity-70 sm:group-hover:opacity-100 focus:opacity-100"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canSend && c.status === "draft" && !isPending && !a.archived_at && (
                            <DropdownMenuItem
                              disabled={publishingId === c.id}
                              onClick={() => handlePublish(c)}
                            >
                              {publishingId === c.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Rocket className="w-4 h-4" />
                              )}{" "}
                              {c.scheduled_at
                                ? tx("campaignsPage.publishSchedule", {
                                    defaultValue: "Publish schedule",
                                  })
                                : tx("campaignsPage.publishCampaign", {
                                    defaultValue: "Publish campaign",
                                  })}
                            </DropdownMenuItem>
                          )}
                          {canSend && c.status === "paused" && !isPending && !a.archived_at && (
                            <DropdownMenuItem
                              disabled={publishingId === c.id}
                              onClick={() => handleStatusAction(c, "resume")}
                            >
                              {publishingId === c.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Play className="w-4 h-4" />
                              )}{" "}
                              {tx("campaignsPage.resumeCampaign", {
                                defaultValue: "Resume campaign",
                              })}
                            </DropdownMenuItem>
                          )}
                          {canSend &&
                            (c.status === "running" || c.status === "scheduled") &&
                            !isPending &&
                            !a.archived_at && (
                              <DropdownMenuItem
                                disabled={publishingId === c.id}
                                onClick={() => handleStatusAction(c, "pause")}
                              >
                                {publishingId === c.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Pause className="w-4 h-4" />
                                )}{" "}
                                {tx("campaignsPage.pauseCampaign", {
                                  defaultValue: "Pause campaign",
                                })}
                              </DropdownMenuItem>
                            )}
                          {isPending && (
                            <PermissionGate permission="campaigns.send">
                              <DropdownMenuItem onClick={() => handleApprove(c)}>
                                <ShieldCheck className="w-4 h-4" />{" "}
                                {tx("campaignsPage.approveSchedule")}
                              </DropdownMenuItem>
                            </PermissionGate>
                          )}
                          <DropdownMenuItem
                            onClick={() => {
                              setWizardMode(isBroadcastRow ? "broadcast" : "campaign");
                              setWizardInitial(c);
                              setWizardOpen(true);
                            }}
                          >
                            <Sparkles className="w-4 h-4" /> {tx("campaignsPage.editInWizard")}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDuplicate(c.id)}>
                            <Copy className="w-4 h-4" /> {tx("campaignsPage.duplicate")}
                          </DropdownMenuItem>
                          {a.archived_at ? (
                            <DropdownMenuItem onClick={() => handleArchive(c, false)}>
                              <ArchiveRestore className="w-4 h-4" /> {tx("campaignsPage.restore")}
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => handleArchive(c, true)}>
                              <Archive className="w-4 h-4" /> {tx("campaignsPage.archive")}
                            </DropdownMenuItem>
                          )}
                          {canDelete && c.status !== "completed" && !a.archived_at && (
                            <DropdownMenuItem
                              disabled={publishingId === c.id}
                              onClick={() => handleStatusAction(c, "cancel")}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="w-4 h-4" />{" "}
                              {tx("campaignsPage.cancelCampaign", {
                                defaultValue: "Cancel campaign",
                              })}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <CampaignWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        initial={wizardInitial}
        mode={wizardMode}
      />
    </>
  );
}

function Kpi({ label, v }: { label: string; v: number }) {
  return (
    <div className="text-right min-w-[54px]">
      <div className="text-base font-semibold">{v.toLocaleString()}</div>
      <div className="text-xs  text-muted-foreground">{label}</div>
    </div>
  );
}

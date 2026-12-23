import { createFileRoute, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { Radio, Plus, Sparkles, Copy, Archive, Rocket, Play, Pause, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  useCampaigns,
  useUpsertCampaign,
  useMarketingRealtime,
  type CampaignRow,
} from "@/hooks/use-marketing";
import {
  enqueueCampaign,
  pauseCampaign,
  resumeCampaign,
  duplicateCampaign,
} from "@/lib/marketing/marketing.functions";
import { CampaignWizard } from "@/components/app/campaigns/campaign-wizard";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { EmptyState } from "@/shared/components/empty-state";
import { SegmentedControl } from "@/shared/components";
import { useCanAct } from "@/hooks/use-permissions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { MoreHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/broadcasts")({
  component: BroadcastsPage,
});

type BroadcastFilter = "all" | "live" | "drafts" | "completed";

const STATUS_TONES: Record<string, BadgeProps["variant"]> = {
  running: "success",
  scheduled: "info",
  completed: "neutral",
  draft: "neutral",
  paused: "warning",
  failed: "danger",
};

function BroadcastsPage() {
  const { t } = useTranslation("campaigns");
  useMarketingRealtime();
  const formatZoned = useZonedDateFormatter();
  const { data: all, isLoading } = useCampaigns();
  const upsert = useUpsertCampaign();
  const enqueue = useServerFn(enqueueCampaign);
  const pause = useServerFn(pauseCampaign);
  const resume = useServerFn(resumeCampaign);
  const duplicate = useServerFn(duplicateCampaign);
  const qc = useQueryClient();
  const canSend = useCanAct("campaigns.send");

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardInitial, setWizardInitial] = useState<Partial<CampaignRow> | undefined>();
  const [filter, setFilter] = useState<BroadcastFilter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const broadcasts = useMemo(() => {
    return (all ?? []).filter((c) => {
      const extra = c as CampaignRow & { is_recurring?: boolean; archived_at?: string | null };
      return c.type === "broadcast" && !extra.is_recurring && !extra.archived_at;
    });
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return broadcasts.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q)) return false;
      if (filter === "drafts") return c.status === "draft";
      if (filter === "live")
        return c.status === "running" || c.status === "scheduled" || c.status === "paused";
      if (filter === "completed") return c.status === "completed" || c.status === "failed";
      return true;
    });
  }, [broadcasts, filter, search]);

  const openNew = (initial?: Partial<CampaignRow>) => {
    setWizardInitial(initial);
    setWizardOpen(true);
  };

  const runAction = async (c: CampaignRow, kind: "publish" | "pause" | "resume") => {
    if (!canSend || busyId) return;
    setBusyId(c.id);
    try {
      if (kind === "publish") {
        const res = (await enqueue({ data: { campaignId: c.id } })) as
          { status?: string } | undefined;
        toast.success(
          res?.status === "scheduled"
            ? t("broadcastsPage.toastScheduled", { defaultValue: "Broadcast scheduled" })
            : t("broadcastsPage.toastPublished", { defaultValue: "Broadcast published" }),
        );
      } else if (kind === "pause") {
        await pause({ data: { campaignId: c.id } });
        toast.success(t("broadcastsPage.toastPaused", { defaultValue: "Broadcast paused" }));
      } else {
        await resume({ data: { campaignId: c.id } });
        toast.success(t("broadcastsPage.toastResumed", { defaultValue: "Broadcast resumed" }));
      }
      await qc.invalidateQueries({ queryKey: ["campaigns"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to update broadcast");
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await duplicate({ data: { campaignId: id } });
      await qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success(t("campaignsPage.toastCampaignDuplicated"));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to duplicate");
    }
  };

  const handleArchive = async (c: CampaignRow) => {
    try {
      await upsert.mutateAsync({
        id: c.id,
        archived_at: new Date().toISOString(),
      } as Partial<CampaignRow> & { id: string });
      toast.success(t("broadcastsPage.toastArchived", { defaultValue: "Broadcast archived" }));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to archive");
    }
  };

  return (
    <>
      <AppTopbar
        title={t("broadcastsPage.broadcasts")}
        subtitle={t("broadcastsPage.oneToManyMessagingCampaigns")}
        actions={
          <Button size="sm" onClick={() => openNew()}>
            <Plus className="w-4 h-4" /> {t("broadcastsPage.newBroadcast")}
          </Button>
        }
      />
      <main className="p-6 space-y-5 max-w-7xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            size="sm"
            ariaLabel={t("broadcastsPage.filterAria", { defaultValue: "Filter broadcasts" })}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: t("broadcastsPage.all", { defaultValue: "All" }) },
              { value: "live", label: t("broadcastsPage.live", { defaultValue: "Live" }) },
              { value: "drafts", label: t("broadcastsPage.drafts", { defaultValue: "Drafts" }) },
              {
                value: "completed",
                label: t("broadcastsPage.completed", { defaultValue: "Completed" }),
              },
            ]}
          />
          <ExpandableSearch
            value={search}
            onChange={setSearch}
            placeholder={t("broadcastsPage.searchPlaceholder", {
              defaultValue: "Search broadcasts",
            })}
          />
        </div>

        {isLoading ? (
          <div className="text-base text-muted-foreground">{t("broadcastsPage.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
            <EmptyState
              icon={Radio}
              variant={search.trim() ? "filter" : "default"}
              title={
                search.trim()
                  ? t("broadcastsPage.noMatch", { defaultValue: "No matching broadcasts" })
                  : t("broadcastsPage.noBroadcastsYet")
              }
              description={
                search.trim()
                  ? t("broadcastsPage.tryClearingSearch", {
                      defaultValue: "Try a different search query or filter.",
                    })
                  : t("broadcastsPage.createABroadcastToReach")
              }
              action={
                search.trim() ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 rounded-full px-4"
                    onClick={() => setSearch("")}
                  >
                    {t("campaignsPage.clearSearch", { defaultValue: "Clear search" })}
                  </Button>
                ) : (
                  <Button size="sm" className="h-9 rounded-full px-5" onClick={() => openNew()}>
                    <Plus className="w-4 h-4" /> {t("broadcastsPage.newBroadcast")}
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-hidden divide-y divide-[var(--hairline)]">
            {filtered.map((c) => {
              const extra = c as CampaignRow & { approval_status?: string | null };
              const isPending = extra.approval_status === "pending";
              return (
                <div
                  key={c.id}
                  className="p-4 flex flex-wrap items-center gap-3 hover:bg-[var(--bg-row-hover)] transition-colors"
                >
                  <Link
                    to="/campaigns/$campaignId"
                    params={{ campaignId: c.id }}
                    className="flex items-center gap-3 flex-1 min-w-[220px]"
                  >
                    <div className="w-9 h-9 rounded-full bg-sky-500/12 text-sky-600 dark:text-sky-400 grid place-items-center shrink-0">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{c.name}</span>
                        <Badge variant="neutral" className="text-[11px] h-5 px-2">
                          {t("broadcastsPage.oneTimeTag", { defaultValue: "One-time" })}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 truncate">
                        {c.total_recipients.toLocaleString()} {t("broadcastsPage.recipientsSent")}{" "}
                        {c.sent_count.toLocaleString()} {t("broadcastsPage.delivered")}{" "}
                        {c.delivered_count.toLocaleString()}
                        {c.scheduled_at
                          ? ` · ${formatZoned(new Date(c.scheduled_at), {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}`
                          : ""}
                      </div>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS_TONES[c.status] ?? "neutral"} dot className="capitalize">
                      {c.status}
                    </Badge>
                    {canSend && c.status === "draft" && !isPending && (
                      <Button
                        variant="light"
                        size="sm"
                        className="h-8 rounded-full px-3 text-xs"
                        disabled={busyId === c.id}
                        onClick={() => runAction(c, "publish")}
                      >
                        {busyId === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Rocket className="w-3.5 h-3.5" />
                        )}
                        {t("campaignsPage.publish", { defaultValue: "Publish" })}
                      </Button>
                    )}
                    {canSend && c.status === "paused" && !isPending && (
                      <Button
                        variant="light"
                        size="sm"
                        className="h-8 rounded-full px-3 text-xs"
                        disabled={busyId === c.id}
                        onClick={() => runAction(c, "resume")}
                      >
                        {busyId === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        {t("campaignsPage.resume", { defaultValue: "Resume" })}
                      </Button>
                    )}
                    {canSend &&
                      (c.status === "running" || c.status === "scheduled") &&
                      !isPending && (
                        <Button
                          variant="light"
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs"
                          disabled={busyId === c.id}
                          onClick={() => runAction(c, "pause")}
                        >
                          {busyId === c.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                          {t("campaignsPage.pause", { defaultValue: "Pause" })}
                        </Button>
                      )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="iconSM" className="rounded-full">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openNew(c)}>
                          <Sparkles className="w-4 h-4" /> {t("campaignsPage.editInWizard")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDuplicate(c.id)}>
                          <Copy className="w-4 h-4" /> {t("campaignsPage.duplicate")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleArchive(c)}>
                          <Archive className="w-4 h-4" /> {t("campaignsPage.archive")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <CampaignWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        initial={wizardInitial}
        mode="broadcast"
      />
    </>
  );
}

import {
  createFileRoute,
  Link,
  Outlet,
  useChildMatches,
  useNavigate,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProPagination } from "@/components/ui/pro-pagination";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useServerFn } from "@tanstack/react-start";
import {
  Send,
  Play,
  Pause,
  Copy,
  Trash2,
  BarChart3,
  Users,
  Calendar,
  FlaskConical,
  Sparkles,
  ChevronLeft,
  ListChecks,
} from "lucide-react";
import { useState } from "react";
import {
  useCampaign,
  useCampaignRecipients,
  useCampaignEvents,
  useMarketingRealtime,
} from "@/hooks/use-marketing";
import {
  useAbVariants,
  useUpsertAbVariant,
  useDeleteAbVariant,
  useDispatchStats,
  useMarketingExtrasRealtime,
} from "@/hooks/use-marketing-extras";
import { AbTestingPanel } from "@/components/app/campaigns/ab-testing-panel";
import { AiMarketingAssistant } from "@/components/app/campaigns/ai-marketing-assistant";
import { CampaignDeliveriesPanel } from "@/components/app/campaigns/campaign-deliveries-panel";
import { CampaignQueueNotice } from "@/components/app/campaigns/campaign-queue-notice";
import {
  enqueueCampaign,
  cancelCampaign,
  pauseCampaign,
  resumeCampaign,
  duplicateCampaign,
} from "@/lib/marketing/marketing.functions";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useCanAct } from "@/hooks/use-permissions";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/campaigns/$campaignId")({
  component: CampaignDetailPage,
});

type Tab = "overview" | "recipients" | "deliveries" | "analytics" | "ab" | "ai" | "schedule";

function CampaignDetailPage() {
  const { t: tx } = useTranslation("campaigns");
  const { campaignId } = Route.useParams();
  const childMatches = useChildMatches();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useMarketingRealtime();
  useMarketingExtrasRealtime();

  const { data: campaign, isLoading } = useCampaign(campaignId);
  const { data: queueStats } = useDispatchStats(campaignId);
  const [tab, setTab] = useState<Tab>("overview");
  const enqueue = useServerFn(enqueueCampaign);
  const pause = useServerFn(pauseCampaign);
  const resume = useServerFn(resumeCampaign);
  const cancel = useServerFn(cancelCampaign);
  const duplicate = useServerFn(duplicateCampaign);
  const [busy, setBusy] = useState(false);
  const canSend = useCanAct("campaigns.send");
  const canDelete = useCanAct("campaigns.delete");

  if (childMatches.length > 0) return <Outlet />;

  if (isLoading)
    return (
      <div className="p-6 text-base text-muted-foreground">{tx("campaignDetailPage.loading")}</div>
    );
  if (!campaign)
    return (
      <div className="p-6 text-base text-muted-foreground">{tx("campaignDetailPage.notFound")}</div>
    );

  // The campaign row stores the audience estimate captured at launch; once the
  // dispatch queue is materialised the queued rows are the truth. Showing the
  // estimate after launch made the header disagree with the Recipients tab.
  const queuedTotal = queueStats
    ? queueStats.pending +
      queueStats.processing +
      queueStats.sent +
      queueStats.failed +
      queueStats.skipped +
      queueStats.cancelled
    : 0;
  const recipientsTotal = queuedTotal > 0 ? queuedTotal : (campaign.total_recipients ?? 0);
  const recipientsLabel = queuedTotal > 0 ? "recipients" : "recipients (estimated)";

  const tabs: Array<{ id: Tab; label: string; icon: typeof Send }> = [
    { id: "overview", label: "Overview", icon: Send },
    { id: "recipients", label: "Recipients", icon: Users },
    { id: "deliveries", label: "Deliveries", icon: ListChecks },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "ab", label: "A/B Testing", icon: FlaskConical },
    { id: "ai", label: "AI Assistant", icon: Sparkles },
    { id: "schedule", label: "Schedule", icon: Calendar },
  ];

  async function run(fn: () => Promise<unknown>, successMessage?: string) {
    setBusy(true);
    try {
      const res = await fn();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["campaign", campaignId] }),
        qc.invalidateQueries({ queryKey: ["campaigns"] }),
        qc.invalidateQueries({ queryKey: ["dispatch-stats", campaignId] }),
        qc.invalidateQueries({ queryKey: ["campaign-recipients", campaignId] }),
      ]);
      if (successMessage) toast.success(successMessage);
      return res;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppTopbar
        title={campaign.name}
        subtitle={`${recipientsTotal.toLocaleString()} ${recipientsLabel} · ${campaign.status}`}
        actions={
          <ActionBar
            maxVisible={3}
            primary={[
              <Button key="back" asChild variant="outline" size="sm">
                <Link to="/campaigns">
                  <ChevronLeft className="w-4 h-4" /> {tx("campaignDetailPage.back")}
                </Link>
              </Button>,
              ...(canSend && campaign.status === "draft"
                ? [
                    <Button
                      key="launch"
                      size="sm"
                      disabled={busy}
                      onClick={async () => {
                        const res = (await run(() => enqueue({ data: { campaignId } }))) as
                          { status?: string } | undefined;
                        if (res?.status === "scheduled") {
                          toast.success(
                            tx("campaignDetailPage.toastScheduled", {
                              defaultValue: "Campaign scheduled",
                            }),
                          );
                        } else if (res?.status === "running") {
                          toast.success(
                            tx("campaignDetailPage.toastLaunched", {
                              defaultValue: "Campaign launched",
                            }),
                          );
                        }
                      }}
                    >
                      <Play className="w-4 h-4" /> {tx("campaignDetailPage.launch")}
                    </Button>,
                  ]
                : []),
              ...(campaign.status === "running"
                ? [
                    <Button
                      key="pause"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => pause({ data: { campaignId } }),
                          tx("campaignDetailPage.toastPaused", {
                            defaultValue: "Campaign paused",
                          }),
                        )
                      }
                    >
                      <Pause className="w-4 h-4" /> {tx("campaignDetailPage.pause")}
                    </Button>,
                  ]
                : []),
              ...(canSend && campaign.status === "paused"
                ? [
                    <Button
                      key="resume"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => resume({ data: { campaignId } }),
                          tx("campaignDetailPage.toastResumed", {
                            defaultValue: "Campaign resumed",
                          }),
                        )
                      }
                    >
                      <Play className="w-4 h-4" /> {tx("campaignDetailPage.resume")}
                    </Button>,
                  ]
                : []),
              <Button key="live-status" asChild variant="outline" size="sm">
                <Link to="/campaigns/$campaignId/status" params={{ campaignId }}>
                  <BarChart3 className="w-4 h-4" /> {tx("campaignDetailPage.liveStatus")}
                </Link>
              </Button>,
            ]}
            overflow={[
              <DropdownMenuItem
                key="duplicate"
                disabled={busy}
                onClick={async () => {
                  const dup = (await run(
                    () => duplicate({ data: { campaignId } }),
                    tx("campaignDetailPage.toastDuplicated", {
                      defaultValue: "Campaign duplicated",
                    }),
                  )) as { id?: string } | undefined;
                  if (dup?.id)
                    navigate({ to: "/campaigns/$campaignId", params: { campaignId: dup.id } });
                }}
              >
                <Copy className="w-4 h-4 mr-2" /> {tx("campaignDetailPage.duplicate")}
              </DropdownMenuItem>,
              ...(canDelete && campaign.status !== "completed"
                ? [
                    <DropdownMenuItem
                      key="cancel"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => cancel({ data: { campaignId } }),
                          tx("campaignDetailPage.toastCancelled", {
                            defaultValue: "Campaign cancelled",
                          }),
                        )
                      }
                      className="text-destructive"
                    >
                      <Trash2 className="w-4 h-4 mr-2" /> {tx("campaignDetailPage.cancel")}
                    </DropdownMenuItem>,
                  ]
                : []),
            ]}
          />
        }
      />

      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-6">
          <TabsList>
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                <t.icon className="w-4 h-4" /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <CampaignQueueNotice campaign={campaign} stats={queueStats} />
          {tab === "overview" && <OverviewTab campaignId={campaignId} />}
          {tab === "recipients" && (
            <RecipientsTab
              campaignId={campaignId}
              expected={campaign.total_recipients ?? 0}
              queued={queuedTotal}
            />
          )}
          {tab === "deliveries" && <CampaignDeliveriesPanel campaignId={campaignId} />}
          {tab === "analytics" && <AnalyticsTab campaignId={campaignId} />}
          {tab === "ab" && <AbTab campaignId={campaignId} />}
          {tab === "ai" && <AiMarketingAssistant campaignId={campaignId} />}
          {tab === "schedule" && <ScheduleTab campaignId={campaignId} />}
        </Tabs>
      </main>
    </>
  );
}

/* -------- Tabs -------- */

function OverviewTab({ campaignId }: { campaignId: string }) {
  const { t: tx } = useTranslation("campaigns");
  const { data: campaign } = useCampaign(campaignId);
  const { data: stats } = useDispatchStats(campaignId);
  if (!campaign) return null;
  const items = [
    { label: "Pending", value: stats?.pending ?? 0 },
    { label: "Processing", value: stats?.processing ?? 0 },
    { label: "Sent", value: stats?.sent ?? 0 },
    { label: "Failed", value: stats?.failed ?? 0 },
    { label: "Cancelled", value: stats?.cancelled ?? 0 },
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="layer-2 lg:col-span-2 p-5">
        <div className="text-xs  text-muted-foreground">{tx("overviewTab.message")}</div>
        <div className="mt-2 whitespace-pre-wrap font-mono text-base">
          {campaign.message_body || (
            <span className="text-muted-foreground">{tx("overviewTab.noBodySet")}</span>
          )}
        </div>
      </div>
      <div className="layer-2 p-5">
        <div className="text-xs  text-muted-foreground">{tx("overviewTab.queue")}</div>
        <div className="mt-3 space-y-2">
          {items.map((i) => (
            <div key={i.label} className="flex justify-between text-base">
              <span className="text-muted-foreground">{i.label}</span>
              <span className=" font-medium">{i.value.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RecipientsTab({
  campaignId,
  expected = 0,
  queued = 0,
}: {
  campaignId: string;
  expected?: number;
  queued?: number;
}) {
  const { t: tx } = useTranslation("campaigns");
  const {
    data: recipients,
    isLoading,
    isError,
    error,
    refetch,
  } = useCampaignRecipients(campaignId);
  const formatZoned = useZonedDateFormatter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  if (isLoading)
    return <div className="text-base text-muted-foreground">{tx("recipientsTab.loading")}</div>;
  if (isError)
    return (
      <div className="space-y-2 text-base" role="alert">
        <p className="font-medium text-destructive">{tx("recipientsTab.couldNotLoadRecipients")}</p>
        <p className="text-xs text-muted-foreground break-words">
          {(error as Error | null)?.message ?? "Unknown error"}
        </p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {tx("recipientsTab.retry")}
        </Button>
      </div>
    );
  if (!recipients || recipients.length === 0)
    return (
      <div className="space-y-1 text-base text-muted-foreground">
        <p>{tx("recipientsTab.noRecipientsYetLaunchTo")}</p>
        {expected > 0 && (
          <p className="text-xs">
            {tx("recipientsTab.thisCampaignReports")} {expected.toLocaleString()}{" "}
            {tx("recipientsTab.recipientsButNoneHaveBeen")}
          </p>
        )}
      </div>
    );

  const total = recipients.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = recipients.slice((safePage - 1) * pageSize, safePage * pageSize) as Array<{
    id: string;
    contact_id: string;
    status: string;
    sent_at?: string | null;
    delivered_at?: string | null;
    read_at?: string | null;
    contact?: {
      first_name?: string | null;
      last_name?: string | null;
      phone_number?: string | null;
    } | null;
  }>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {(queued || total).toLocaleString()} {tx("recipientsTab.queuedRecipients")}
        </span>
        {expected > 0 && expected !== (queued || total) && (
          <span>
            {tx("recipientsTab.audienceEstimateAtLaunch")} {expected.toLocaleString()}
          </span>
        )}
      </div>
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-x-auto">
        <table className="w-full text-base">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="text-left px-4 py-2.5">{tx("recipientsTab.contact")}</th>
              <th className="text-left px-4 py-2.5">{tx("recipientsTab.status")}</th>
              <th className="text-left px-4 py-2.5">{tx("recipientsTab.sent")}</th>
              <th className="text-left px-4 py-2.5">{tx("recipientsTab.delivered")}</th>
              <th className="text-left px-4 py-2.5">{tx("recipientsTab.read")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2">
                  {r.contact
                    ? `${r.contact.first_name ?? ""} ${r.contact.last_name ?? ""}`.trim() ||
                      r.contact.phone_number
                    : r.contact_id}
                </td>
                <td className="px-4 py-2 capitalize">{r.status}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {r.sent_at
                    ? formatZoned(new Date(r.sent_at), { dateStyle: "medium", timeStyle: "short" })
                    : "—"}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {r.delivered_at
                    ? formatZoned(new Date(r.delivered_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "—"}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {r.read_at
                    ? formatZoned(new Date(r.read_at), { dateStyle: "medium", timeStyle: "short" })
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ProPagination
        page={safePage}
        pageSize={pageSize}
        total={total}
        pageSizes={[10, 25, 50, 100]}
        itemLabel={tx("recipientsTab.recipientsLabel", { defaultValue: "recipients" })}
        onPage={setPage}
        onPageSize={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
      />
    </div>
  );
}

function AnalyticsTab({ campaignId }: { campaignId: string }) {
  const { t: tx } = useTranslation("campaigns");
  const { data: campaign } = useCampaign(campaignId);
  const { data: events } = useCampaignEvents(campaignId);
  const formatZoned = useZonedDateFormatter();
  if (!campaign) return null;
  const kpis = [
    { label: "Recipients", v: campaign.total_recipients },
    { label: "Sent", v: campaign.sent_count },
    { label: "Delivered", v: campaign.delivered_count },
    { label: "Read", v: campaign.read_count },
    { label: "Replied", v: campaign.replied_count },
    { label: "Clicked", v: campaign.clicked_count },
    { label: "Failed", v: campaign.failed_count },
    { label: "Opted out", v: campaign.opted_out_count },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="layer-2 p-4">
            <div className="text-xs text-muted-foreground">{k.label}</div>
            <div className="text-2xl font-display font-semibold mt-1 ">{k.v.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <div className="layer-2">
        <div className="px-4 py-3 border-b border-border font-medium">
          {tx("analyticsTab.eventTimeline")}
        </div>
        <div className="divide-y divide-border max-h-[400px] overflow-auto">
          {(events ?? []).slice(0, 100).map((e: any) => (
            <div key={e.id} className="p-3 flex items-center gap-3 text-base">
              <Badge variant="neutral" className="capitalize">
                {e.event_type}
              </Badge>
              <span className="text-muted-foreground text-xs">
                {formatZoned(new Date(e.created_at), { dateStyle: "medium", timeStyle: "short" })}
              </span>
              <span className="text-muted-foreground text-xs truncate">
                {JSON.stringify(e.payload ?? {})}
              </span>
            </div>
          ))}
          {(!events || events.length === 0) && (
            <div className="p-4 text-base text-muted-foreground">
              {tx("analyticsTab.noEventsYet")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AbTab({ campaignId }: { campaignId: string }) {
  return <AbTestingPanel campaignId={campaignId} />;
}

function ScheduleTab({ campaignId }: { campaignId: string }) {
  const { t: tx } = useTranslation("campaigns");
  const qc = useQueryClient();
  const { data: campaign } = useCampaign(campaignId);
  const enqueue = useServerFn(enqueueCampaign);
  const [when, setWhen] = useState(
    campaign?.scheduled_at ? toLocalDateTimeString(new Date(campaign.scheduled_at)) : "",
  );
  const [busy, setBusy] = useState(false);

  return (
    <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-5 max-w-lg space-y-3">
      <div className="font-medium">{tx("scheduleTab.scheduleCampaign")}</div>
      <div className="text-xs text-muted-foreground">
        {tx("scheduleTab.theDispatcherPicksUpPending")}
      </div>
      <DateTimePicker
        value={fromLocalDateTimeString(when)}
        onChange={(d) => setWhen(toLocalDateTimeString(d))}
      />
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          className="h-9 rounded-full px-5"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await enqueue({
                data: {
                  campaignId,
                  runAt: when ? new Date(when).toISOString() : new Date().toISOString(),
                },
              });
              await Promise.all([
                qc.invalidateQueries({ queryKey: ["campaign", campaignId] }),
                qc.invalidateQueries({ queryKey: ["campaigns"] }),
                qc.invalidateQueries({ queryKey: ["dispatch-stats", campaignId] }),
              ]);
              toast.success(
                when
                  ? tx("scheduleTab.toastScheduled", { defaultValue: "Campaign scheduled" })
                  : tx("scheduleTab.toastLaunched", { defaultValue: "Campaign launched" }),
              );
            } catch (err: unknown) {
              toast.error(err instanceof Error ? err.message : "Failed to schedule campaign");
            } finally {
              setBusy(false);
            }
          }}
        >
          {when ? "Schedule" : "Send now"}
        </Button>
      </div>
    </div>
  );
}

function Metric({ label, v }: { label: string; v: number }) {
  return (
    <div>
      <div className="text-base font-semibold ">{v.toLocaleString()}</div>
      <div className="text-xs  text-muted-foreground">{label}</div>
    </div>
  );
}

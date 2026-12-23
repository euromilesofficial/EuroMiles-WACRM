import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ChevronLeft,
  Clock,
  Send,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { ProPagination } from "@/components/ui/pro-pagination";
import { SegmentedControl } from "@/shared/components";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useCampaign, useCampaignRecipients, useMarketingRealtime } from "@/hooks/use-marketing";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/campaigns/$campaignId/status")({
  component: CampaignStatusPage,
});

type Recipient = {
  id: string;
  status: string;
  error_code: string | null;
  error_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  created_at: string;
  contact?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    phone_number: string | null;
    avatar_url: string | null;
  } | null;
};

type Bucket = "queued" | "sending" | "completed" | "failed";

const BUCKETS: Record<
  Bucket,
  {
    label: string;
    statuses: string[];
    icon: typeof Clock;
    tone: string;
    badge: "neutral" | "info" | "success" | "danger";
  }
> = {
  queued: {
    label: "Queued",
    statuses: ["queued", "pending", "scheduled"],
    icon: Clock,
    tone: "text-muted-foreground",
    badge: "neutral",
  },
  sending: {
    label: "Sending",
    statuses: ["sending", "processing", "in_flight"],
    icon: Send,
    tone: "text-blue-500",
    badge: "info",
  },
  completed: {
    label: "Completed",
    statuses: ["sent", "delivered", "read", "replied", "clicked"],
    icon: CheckCircle2,
    tone: "text-emerald-500",
    badge: "success",
  },
  failed: {
    label: "Failed",
    statuses: ["failed", "error", "rejected", "undelivered"],
    icon: XCircle,
    tone: "text-red-500",
    badge: "danger",
  },
};

function bucketOf(status: string): Bucket {
  const s = status?.toLowerCase() ?? "";
  for (const b of Object.keys(BUCKETS) as Bucket[]) {
    if (BUCKETS[b].statuses.includes(s)) return b;
  }
  return "queued";
}

function displayName(r: Recipient) {
  const n = `${r.contact?.first_name ?? ""} ${r.contact?.last_name ?? ""}`.trim();
  return n || r.contact?.phone_number || "Unknown";
}

function CampaignStatusPage() {
  const { t } = useTranslation("campaigns");
  const { campaignId } = Route.useParams();
  useMarketingRealtime();
  const qc = useQueryClient();
  const { data: campaign } = useCampaign(campaignId);
  const { data, isLoading, refetch, isFetching } = useCampaignRecipients(campaignId);
  const recipients = (data ?? []) as unknown as Recipient[];
  const formatZoned = useZonedDateFormatter();
  const fmt = (d: string | null | undefined) => {
    if (!d) return "—";
    try {
      return formatZoned(new Date(d), { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return d;
    }
  };

  const [filter, setFilter] = useState<Bucket | "all">("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const counts = useMemo(() => {
    const c: Record<Bucket, number> = { queued: 0, sending: 0, completed: 0, failed: 0 };
    for (const r of recipients) c[bucketOf(r.status)]++;
    return c;
  }, [recipients]);

  const total = recipients.length;

  const failedList = useMemo(
    () => recipients.filter((r) => bucketOf(r.status) === "failed"),
    [recipients],
  );

  const filtered = useMemo(() => {
    const search = q.trim().toLowerCase();
    return recipients.filter((r) => {
      if (filter !== "all" && bucketOf(r.status) !== filter) return false;
      if (!search) return true;
      const hay = [displayName(r), r.contact?.phone_number, r.error_code, r.error_message, r.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(search);
    });
  }, [recipients, filter, q]);

  const filteredTotal = filtered.length;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="flex h-full flex-col">
      <AppTopbar
        title={campaign?.name ? `${campaign.name} — Status` : "Campaign Status"}
        subtitle={
          campaign
            ? `${total.toLocaleString()} of ${campaign.total_recipients?.toLocaleString?.() ?? total} recipients · ${campaign.status}`
            : "Live delivery status"
        }
        actions={
          <ActionBar
            maxVisible={2}
            primary={[
              <Button key="back" asChild variant="outline" size="sm">
                <Link to="/campaigns/$campaignId" params={{ campaignId }}>
                  <ChevronLeft className="h-4 w-4" /> {t("campaignStatusPage.back")}
                </Link>
              </Button>,
              <Button
                key="refresh"
                size="sm"
                variant="outline"
                onClick={() => {
                  qc.invalidateQueries({ queryKey: ["campaign-recipients", campaignId] });
                  refetch();
                }}
                disabled={isFetching}
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                {t("campaignStatusPage.refresh")}
              </Button>,
            ]}
          />
        }
      />

      <div className="flex-1 overflow-auto p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(Object.keys(BUCKETS) as Bucket[]).map((b) => {
            const meta = BUCKETS[b];
            const Icon = meta.icon;
            const active = filter === b;
            const pct = total ? Math.round((counts[b] / total) * 100) : 0;
            return (
              <button
                key={b}
                type="button"
                onClick={() => {
                  setFilter(active ? "all" : b);
                  setPage(1);
                }}
                className={cn(
                  "rounded-control border-2 text-left p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
                  active
                    ? "border-primary bg-[var(--bg-layer-1)]"
                    : "border-[var(--hairline)] bg-[var(--bg-layer-2)] hover:border-[var(--control-border-hover)]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-medium text-muted-foreground">{meta.label}</span>
                  <Icon className={`h-4 w-4 ${meta.tone}`} />
                </div>
                <div className="mt-2 text-2xl font-semibold tabular-nums">
                  {counts[b].toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t("campaignStatusPage.ofLoaded", { pct })}
                </div>
              </button>
            );
          })}
        </div>

        {/* Failed spotlight */}
        {failedList.length > 0 && (
          <div className="rounded-control border border-red-500/40 bg-red-500/5 p-4">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              <div className="text-base font-semibold">
                {t("campaignStatusPage.failed", { length: failedList.length })}{" "}
                {failedList.length === 1 ? "delivery" : "deliveries"}
              </div>
            </div>
            <div className="max-h-64 overflow-auto rounded-control border border-[var(--hairline)] bg-background">
              <table className="w-full text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--bg-layer-1)] dark:bg-[var(--bg-group-header)] border-b border-[var(--hairline)] text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("campaignStatusPage.recipient")}</th>
                    <th className="px-3 py-2 font-medium">{t("campaignStatusPage.code")}</th>
                    <th className="px-3 py-2 font-medium">{t("campaignStatusPage.error")}</th>
                    <th className="px-3 py-2 font-medium">{t("campaignStatusPage.failedAt")}</th>
                  </tr>
                </thead>
                <tbody>
                  {failedList.slice(0, 100).map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="px-3 py-2">
                        <div className="font-medium">{displayName(r)}</div>
                        <div className="text-muted-foreground">
                          {r.contact?.phone_number ?? "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{r.error_code ?? "—"}</td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.error_message ?? "Unknown error"}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                        {fmt(r.failed_at ?? r.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            size="sm"
            ariaLabel={t("campaignStatusPage.filterStatus", {
              defaultValue: "Filter recipient status",
            })}
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setPage(1);
            }}
            options={[
              { value: "all", label: t("campaignStatusPage.all", { defaultValue: "All" }) },
              { value: "queued", label: BUCKETS.queued.label },
              { value: "sending", label: BUCKETS.sending.label },
              { value: "completed", label: BUCKETS.completed.label },
              { value: "failed", label: BUCKETS.failed.label },
            ]}
          />
          <ExpandableSearch
            value={q}
            onChange={(next) => {
              setQ(next);
              setPage(1);
            }}
            placeholder={t("campaignStatusPage.searchRecipientsPhoneErrorCode")}
          />
        </div>

        {/* All recipients */}
        <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-x-auto">
          <table className="w-full text-base">
            <thead className="bg-[var(--bg-layer-1)] dark:bg-[var(--bg-group-header)] border-b border-[var(--hairline)] text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.recipient")}
                </th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.status")}
                </th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.sent")}
                </th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.delivered")}
                </th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.read")}
                </th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  {t("campaignStatusPage.error")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    {t("campaignStatusPage.loadingRecipients")}
                  </td>
                </tr>
              )}
              {!isLoading && pageRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {t("campaignStatusPage.noRecipientsMatchThisFilter")}
                  </td>
                </tr>
              )}
              {pageRows.map((r) => {
                const b = bucketOf(r.status);
                const meta = BUCKETS[b];
                return (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{displayName(r)}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.contact?.phone_number ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Badge variant={meta.badge} dot className="capitalize">
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                      {fmt(r.sent_at)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                      {fmt(r.delivered_at)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                      {fmt(r.read_at)}
                    </td>
                    <td className="px-4 py-2.5 text-xs min-w-[200px]">
                      {r.error_message ? (
                        <div>
                          <div className="font-mono text-xs text-red-500">
                            {r.error_code ?? "ERROR"}
                          </div>
                          <div className="text-muted-foreground line-clamp-2">
                            {r.error_message}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {recipients.length >= 500 && (
            <div className="border-t border-[var(--hairline)] px-4 py-2 text-xs text-muted-foreground">
              {t("campaignStatusPage.showingLatest500RecipientsRefine")}
            </div>
          )}
        </div>

        {filteredTotal > 0 && (
          <ProPagination
            page={safePage}
            pageSize={pageSize}
            total={filteredTotal}
            pageSizes={[10, 25, 50, 100]}
            itemLabel={t("campaignStatusPage.recipientsLabel", { defaultValue: "recipients" })}
            onPage={setPage}
            onPageSize={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}

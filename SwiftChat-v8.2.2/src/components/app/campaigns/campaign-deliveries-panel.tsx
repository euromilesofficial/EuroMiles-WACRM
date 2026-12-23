import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Clock,
  Send,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Download,
  ExternalLink,
  RotateCcw,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { ProPagination } from "@/components/ui/pro-pagination";
import { SegmentedControl } from "@/shared/components";
import { cn } from "@/lib/utils";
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
import { useCampaignRecipients } from "@/hooks/use-marketing";
import { retryFailedRecipients } from "@/lib/marketing/marketing.functions";
import { useTranslation } from "react-i18next";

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
    tone: "text-accent",
    badge: "info",
  },
  completed: {
    label: "Completed",
    statuses: ["sent", "delivered", "read", "replied", "clicked"],
    icon: CheckCircle2,
    tone: "text-success",
    badge: "success",
  },
  failed: {
    label: "Failed",
    statuses: ["failed", "error", "rejected", "undelivered"],
    icon: XCircle,
    tone: "text-destructive",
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

function fmt(d: string | null | undefined) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString();
  } catch {
    return d;
  }
}

function csvEscape(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(rows: Recipient[], campaignId: string) {
  const header = [
    "recipient",
    "phone",
    "status",
    "sent_at",
    "delivered_at",
    "read_at",
    "failed_at",
    "error_code",
    "error_message",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        displayName(r),
        r.contact?.phone_number ?? "",
        r.status,
        r.sent_at ?? "",
        r.delivered_at ?? "",
        r.read_at ?? "",
        r.failed_at ?? "",
        r.error_code ?? "",
        r.error_message ?? "",
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `campaign-${campaignId}-deliveries.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function CampaignDeliveriesPanel({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation("campaigns");
  const qc = useQueryClient();
  const { data, isLoading, refetch, isFetching } = useCampaignRecipients(campaignId);
  const recipients = (data ?? []) as unknown as Recipient[];

  const [filter, setFilter] = useState<Bucket | "all">("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [retryOpen, setRetryOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const retryFn = useServerFn(retryFailedRecipients);

  async function handleRetry(scope: "all" | "filtered") {
    setRetrying(true);
    try {
      const recipientIds =
        scope === "filtered"
          ? filtered.filter((r) => bucketOf(r.status) === "failed").map((r) => r.id)
          : undefined;
      if (scope === "filtered" && (!recipientIds || recipientIds.length === 0)) {
        toast.error(t("campaignDeliveriesPanel.toastNoFailedRecipientsInThe"));
        return;
      }
      const res = (await retryFn({ data: { campaignId, recipientIds } })) as {
        retried: number;
      };
      if (res.retried === 0) {
        toast.info(t("campaignDeliveriesPanel.toastNoFailedRecipientsToRetry"));
      } else {
        toast.success(
          `Requeued ${res.retried} failed ${res.retried === 1 ? "recipient" : "recipients"}`,
        );
      }
      qc.invalidateQueries({ queryKey: ["campaign-recipients", campaignId] });
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      qc.invalidateQueries({ queryKey: ["campaign-events", campaignId] });
      setRetryOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to retry recipients");
    } finally {
      setRetrying(false);
    }
  }

  const counts = useMemo(() => {
    const c: Record<Bucket, number> = { queued: 0, sending: 0, completed: 0, failed: 0 };
    for (const r of recipients) c[bucketOf(r.status)]++;
    return c;
  }, [recipients]);

  const total = recipients.length;
  const failedCount = counts.failed;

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
    <div className="space-y-4">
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
                {t("campaignDeliveriesPanel.ofLoaded", { pct })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          size="sm"
          ariaLabel={t("campaignDeliveriesPanel.filterStatus", {
            defaultValue: "Filter delivery status",
          })}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setPage(1);
          }}
          options={[
            { value: "all", label: t("campaignDeliveriesPanel.all", { defaultValue: "All" }) },
            { value: "queued", label: BUCKETS.queued.label },
            { value: "sending", label: BUCKETS.sending.label },
            { value: "completed", label: BUCKETS.completed.label },
            { value: "failed", label: BUCKETS.failed.label },
          ]}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ExpandableSearch
            value={q}
            onChange={(next) => {
              setQ(next);
              setPage(1);
            }}
            placeholder={t("campaignDeliveriesPanel.searchRecipientPhoneErrorCode")}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="white" size="sm" className="h-9 rounded-full px-3.5 gap-1.5">
                {t("campaignDeliveriesPanel.actions", { defaultValue: "Actions" })}
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[190px]">
              <DropdownMenuItem
                disabled={isFetching}
                onClick={() => {
                  qc.invalidateQueries({ queryKey: ["campaign-recipients", campaignId] });
                  refetch();
                }}
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                {t("campaignDeliveriesPanel.refresh")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={filtered.length === 0}
                onClick={() => exportCsv(filtered, campaignId)}
              >
                <Download className="h-4 w-4" />
                {t("campaignDeliveriesPanel.exportCsv")}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/campaigns/$campaignId/status" params={{ campaignId }}>
                  <ExternalLink className="h-4 w-4" />
                  {t("campaignDeliveriesPanel.fullStatusView")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="danger"
                disabled={failedCount === 0 || retrying}
                onClick={() => setRetryOpen(true)}
              >
                <RotateCcw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
                {t("campaignDeliveriesPanel.retryFailed")}
                {failedCount > 0 ? ` (${failedCount})` : ""}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {failedCount > 0 && (
        <div className="flex items-center gap-2 rounded-control border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <span className="flex-1">
            {t("campaignDeliveriesPanel.failed", { failedCount })}{" "}
            {failedCount === 1 ? "delivery" : "deliveries"} {t("campaignDeliveriesPanel.filterBy")}{" "}
            <button
              type="button"
              className="underline underline-offset-2 hover:text-destructive"
              onClick={() => {
                setFilter("failed");
                setPage(1);
              }}
            >
              {t("campaignDeliveriesPanel.failed2")}
            </button>{" "}
            {t("campaignDeliveriesPanel.toReviewErrorReasons")}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-destructive hover:text-destructive"
            onClick={() => setRetryOpen(true)}
            disabled={retrying}
          >
            <RotateCcw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
            {t("campaignDeliveriesPanel.retryAllFailed")}
          </Button>
        </div>
      )}

      {/* Deliveries table */}
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-x-auto">
        <table className="w-full text-base">
          <thead className="bg-[var(--bg-layer-1)] dark:bg-[var(--bg-group-header)] border-b border-[var(--hairline)] text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.recipient")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.status")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.sent")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.delivered")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.read")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.failed2")}
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                {t("campaignDeliveriesPanel.error")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t("campaignDeliveriesPanel.loadingDeliveries")}
                </td>
              </tr>
            )}
            {!isLoading && pageRows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  {t("campaignDeliveriesPanel.noDeliveriesMatchThisFilter")}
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
                  <td className="px-4 py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                    {fmt(r.failed_at)}
                  </td>
                  <td className="px-4 py-2.5 text-xs min-w-[200px]">
                    {r.error_message || r.error_code ? (
                      <div>
                        <div className="font-mono text-xs text-destructive">
                          {r.error_code ?? "ERROR"}
                        </div>
                        <div className="text-muted-foreground line-clamp-2">
                          {r.error_message ?? "Unknown error"}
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
            {t("campaignDeliveriesPanel.showingLatest500DeliveriesRefine")}
          </div>
        )}
      </div>

      {filteredTotal > 0 && (
        <ProPagination
          page={safePage}
          pageSize={pageSize}
          total={filteredTotal}
          pageSizes={[10, 25, 50, 100]}
          itemLabel={t("campaignDeliveriesPanel.deliveriesLabel", { defaultValue: "deliveries" })}
          onPage={setPage}
          onPageSize={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      )}

      <AlertDialog open={retryOpen} onOpenChange={setRetryOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("campaignDeliveriesPanel.retryFailedRecipients")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("campaignDeliveriesPanel.thisRequeues")}{" "}
              <strong>
                {t("campaignDeliveriesPanel.failed", { failedCount })}{" "}
                {failedCount === 1 ? "recipient" : "recipients"}
              </strong>{" "}
              {t("campaignDeliveriesPanel.forImmediateResendSuccessfulQueued")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={retrying} className="rounded-control">
              {t("campaignDeliveriesPanel.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={retrying || failedCount === 0}
              onClick={(e) => {
                e.preventDefault();
                void handleRetry("all");
              }}
              className="rounded-control"
            >
              {retrying ? "Requeuing" : `Retry ${failedCount} failed`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

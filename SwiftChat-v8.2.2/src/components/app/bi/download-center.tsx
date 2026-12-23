import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, RefreshCw, CheckCircle2, XCircle, Loader2, Clock } from "lucide-react";
import { listReportRuns } from "@/lib/bi/bi.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { Button, buttonVariants } from "@/components/ui/button";

interface Props {
  workspaceId: string;
}

type Status = "pending" | "running" | "success" | "failed";

interface ReportRunRow {
  id: string;
  status: Status;
  format?: string | null;
  file_size?: number | null;
  started_at?: string | null;
  finished_at?: string | null;
  file_url?: string | null;
  error?: string | null;
  bi_reports?: { name?: string | null } | null;
}

const STATUS_KEY: Record<
  Status,
  | "downloadCenter.status.pending"
  | "downloadCenter.status.running"
  | "downloadCenter.status.success"
  | "downloadCenter.status.failed"
> = {
  pending: "downloadCenter.status.pending",
  running: "downloadCenter.status.running",
  success: "downloadCenter.status.success",
  failed: "downloadCenter.status.failed",
};

const FILTER_KEY: Record<
  Status | "all",
  | "downloadCenter.filters.all"
  | "downloadCenter.filters.success"
  | "downloadCenter.filters.running"
  | "downloadCenter.filters.pending"
  | "downloadCenter.filters.failed"
> = {
  all: "downloadCenter.filters.all",
  success: "downloadCenter.filters.success",
  running: "downloadCenter.filters.running",
  pending: "downloadCenter.filters.pending",
  failed: "downloadCenter.filters.failed",
};

function StatusBadge({ status }: { status: Status }) {
  const { t } = useTranslation("dashboard");
  const map: Record<
    Status,
    { icon: typeof Clock; variant: "neutral" | "info" | "success" | "danger" }
  > = {
    pending: { icon: Clock, variant: "neutral" },
    running: { icon: Loader2, variant: "info" },
    success: { icon: CheckCircle2, variant: "success" },
    failed: { icon: XCircle, variant: "danger" },
  };
  const { icon: Icon, variant } = map[status];
  return (
    <Badge variant={variant} className="gap-1 uppercase text-[11px]">
      <Icon className={`h-3 w-3 ${status === "running" ? "animate-spin" : ""}`} />{" "}
      {t(STATUS_KEY[status])}
    </Badge>
  );
}

function formatBytes(n: number | null | undefined, locale: string) {
  if (!n) return "—";
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (n < 1024) return `${fmt.format(n)} B`;
  if (n < 1024 * 1024) return `${fmt.format(n / 1024)} KB`;
  return `${fmt.format(n / 1024 / 1024)} MB`;
}

export function DownloadCenter({ workspaceId }: Props) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const [filter, setFilter] = useState<Status | "all">("all");
  const list = useServerFn(listReportRuns);
  const fmtZoned = useZonedDateFormatter();
  const formatDate = (iso?: string | null) =>
    iso ? fmtZoned(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";
  const {
    data: runs,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["bi.report-runs", workspaceId, filter],
    enabled: !!workspaceId,
    queryFn: () =>
      list({ data: { workspaceId, status: filter === "all" ? undefined : filter, limit: 200 } }),
    refetchInterval: 15_000,
  });

  return (
    <div className="layer-2">
      <div className="p-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Download className="h-4 w-4 text-primary" />
          <h3 className="font-display font-semibold">{t("downloadCenter.title")}</h3>
          <span className="text-xs text-muted-foreground">{t("downloadCenter.subtitle")}</span>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(v) => setFilter(v as Status | "all")}>
            <SelectTrigger
              aria-label={t("downloadCenter.statusFilterAria")}
              className="h-9 min-w-[165px] w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {(["all", "success", "running", "pending", "failed"] as const).map((s) => (
                <SelectItem key={s} value={s}>
                  {t(FILTER_KEY[s])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="iconSM"
            variant="ghost"
            className="h-9 w-9 rounded-full"
            onClick={() => refetch()}
            title={t("downloadCenter.refresh")}
            aria-label={t("downloadCenter.refresh")}
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead className="text-xs text-muted-foreground bg-surface-elevated/40">
            <tr>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.report")}
              </th>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.status")}
              </th>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.format")}
              </th>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.size")}
              </th>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.started")}
              </th>
              <th className="text-left px-4 py-2 font-medium">
                {t("downloadCenter.columns.duration")}
              </th>
              <th className="text-right px-4 py-2 font-medium">
                {t("downloadCenter.columns.action")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t("downloadCenter.loading")}
                </td>
              </tr>
            )}
            {!isLoading && runs && runs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  {t("downloadCenter.empty")}
                </td>
              </tr>
            )}
            {((runs ?? []) as ReportRunRow[]).map((r) => {
              const started = r.started_at ? new Date(r.started_at).getTime() : null;
              const finished = r.finished_at ? new Date(r.finished_at).getTime() : null;
              const duration =
                started && finished
                  ? t("downloadCenter.durationSeconds", {
                      value: ((finished - started) / 1000).toFixed(1),
                    })
                  : started
                    ? ""
                    : "—";
              return (
                <tr key={r.id} className="hover:bg-surface-elevated/40 transition-colors">
                  <td className="px-4 py-2.5 font-medium truncate max-w-[280px]">
                    {r.bi_reports?.name ?? t("downloadCenter.untitled")}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-2.5 uppercase text-[11px] text-muted-foreground">
                    {r.format ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {formatBytes(r.file_size, locale)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {formatDate(r.started_at)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{duration}</td>
                  <td className="px-4 py-2.5 text-right">
                    {r.status === "success" && r.file_url ? (
                      <a
                        href={r.file_url}
                        download
                        className={buttonVariants({ variant: "outline", size: "xs" })}
                      >
                        <Download className="h-3 w-3" /> {t("downloadCenter.download")}
                      </a>
                    ) : r.status === "failed" ? (
                      <span className="text-xs text-rose-500" title={r.error ?? ""}>
                        {t("downloadCenter.failed")}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

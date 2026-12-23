import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Info,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { SelectMenu } from "@/components/ui/select-menu";
import { SearchBox } from "@/shared/components/search-box";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";

export type ApiLog = {
  id: string;
  keyId?: string | null;
  messageId?: string | null;
  status: "sent" | "delivered" | "read" | "failed" | "pending";
  endpoint: string;
  to?: string;
  request: unknown;
  response: unknown;
  error?: string | null;
  createdAt: string;
};

const STATUS_STYLES: Record<
  ApiLog["status"],
  "info" | "success" | "purple" | "danger" | "warning"
> = {
  sent: "info",
  delivered: "success",
  read: "purple",
  failed: "danger",
  pending: "warning",
};

const STATUS_ICON: Record<ApiLog["status"], typeof CheckCircle2> = {
  sent: Send,
  delivered: CheckCircle2,
  read: CheckCircle2,
  failed: XCircle,
  pending: Clock,
};

export function apiLogsStorageKey(wsId: string) {
  return `swiftchat:whatsapp-api-logs:${wsId}`;
}

export function appendApiLog(
  wsId: string,
  log: Omit<ApiLog, "id" | "createdAt"> & { id?: string; createdAt?: string },
) {
  try {
    const key = apiLogsStorageKey(wsId);
    const raw = localStorage.getItem(key);
    const list: ApiLog[] = raw ? JSON.parse(raw) : [];
    const entry: ApiLog = {
      id: log.id ?? crypto.randomUUID(),
      createdAt: log.createdAt ?? new Date().toISOString(),
      ...log,
    };
    list.unshift(entry);
    localStorage.setItem(key, JSON.stringify(list.slice(0, 500)));
  } catch {
    /* ignore */
  }
}

export function WhatsAppApiDashboardPanel() {
  const { t } = useTranslation("whatsapp");
  const { data: ws } = useCurrentWorkspace();
  const wsId = ws?.id ?? "workspace";
  const formatZoned = useZonedDateFormatter();

  const [logs, setLogs] = useState<ApiLog[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ApiLog["status"]>("all");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ApiLog | null>(null);

  useEffect(() => {
    if (!ws?.id) return;
    const raw = localStorage.getItem(apiLogsStorageKey(ws.id));
    setLogs(raw ? JSON.parse(raw) : []);
  }, [ws?.id]);

  const refresh = () => {
    if (!ws?.id) return;
    const raw = localStorage.getItem(apiLogsStorageKey(ws.id));
    setLogs(raw ? JSON.parse(raw) : []);
  };

  const clearAll = async () => {
    if (!ws?.id) return;
    if (!(await confirmDialog("Clear all API logs? This cannot be undone."))) return;
    localStorage.removeItem(apiLogsStorageKey(ws.id));
    setLogs([]);
    toast.success(t("whatsAppApiDashboardPanel.toastApiLogsCleared"));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.messageId ?? "").toLowerCase().includes(q) ||
        (l.keyId ?? "").toLowerCase().includes(q) ||
        (l.to ?? "").toLowerCase().includes(q) ||
        (l.endpoint ?? "").toLowerCase().includes(q) ||
        (l.error ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, query, statusFilter]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const pageSafe = Math.min(page, totalPages);
  const start = (pageSafe - 1) * rowsPerPage;
  const paged = filtered.slice(start, start + rowsPerPage);

  const kpis = useMemo(() => {
    const by = (s: ApiLog["status"]) => logs.filter((l) => l.status === s).length;
    return {
      total: logs.length,
      sent: by("sent") + by("delivered") + by("read"),
      failed: by("failed"),
      pending: by("pending"),
    };
  }, [logs]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />{" "}
            {t("whatsAppApiDashboardPanel.apiDashboard")}
          </h2>
          <p className="text-base text-muted-foreground mt-1">
            {t("whatsAppApiDashboardPanel.viewMessagesReportsSentUsing")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="rounded-full" onClick={refresh}>
            {t("whatsAppApiDashboardPanel.refresh")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={clearAll}
            className="rounded-full text-red-600"
          >
            <Trash2 className="w-4 h-4" /> {t("whatsAppApiDashboardPanel.clearLogs")}
          </Button>
        </div>
      </div>

      {/* How logging works */}
      <div className=" rounded-[12px] bg-blue-500/10 p-4 flex gap-3">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-base text-blue-900 dark:text-blue-200">
          <p className="font-semibold mb-1">{t("whatsAppApiDashboardPanel.howLoggingWorks")}</p>
          <p>
            {t("whatsAppApiDashboardPanel.apiLogsAreOnlyRecorded")}{" "}
            <code className="px-1.5 py-0.5 rounded bg-[var(--bg-layer-2)] font-mono text-xs">
              {t("whatsAppApiDashboardPanel.enablelogTrue")}
            </code>{" "}
            {t("whatsAppApiDashboardPanel.inYourApiRequestBody")}
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label={t("whatsAppApiDashboardPanel.totalLogs")} value={kpis.total} tone="neutral" />
        <Kpi label={t("whatsAppApiDashboardPanel.successful")} value={kpis.sent} tone="success" />
        <Kpi label={t("whatsAppApiDashboardPanel.failed")} value={kpis.failed} tone="danger" />
        <Kpi label={t("whatsAppApiDashboardPanel.pending")} value={kpis.pending} tone="warning" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <SearchBox
          size="sm"
          value={query}
          onValueChange={(v) => {
            setQuery(v);
            setPage(1);
          }}
          placeholder={t("whatsAppApiDashboardPanel.searchByMessageIdKey")}
          className="flex-1 min-w-[220px]"
        />
        <SelectMenu
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as typeof statusFilter);
            setPage(1);
          }}
          className="h-9 rounded-full text-base"
        >
          <option value="all">{t("whatsAppApiDashboardPanel.allStatuses")}</option>
          <option value="sent">{t("whatsAppApiDashboardPanel.sent")}</option>
          <option value="delivered">{t("whatsAppApiDashboardPanel.delivered")}</option>
          <option value="read">{t("whatsAppApiDashboardPanel.read")}</option>
          <option value="failed">{t("whatsAppApiDashboardPanel.failed")}</option>
          <option value="pending">{t("whatsAppApiDashboardPanel.pending")}</option>
        </SelectMenu>
      </div>

      {/* Table */}
      <div className="layer-2 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-base">
            <thead className="bg-muted/60 text-muted-foreground uppercase text-[11px]">
              <tr>
                <Th>#</Th>
                <Th>{t("whatsAppApiDashboardPanel.keyId")}</Th>
                <Th>{t("whatsAppApiDashboardPanel.messageId")}</Th>
                <Th>{t("whatsAppApiDashboardPanel.status")}</Th>
                <Th>{t("whatsAppApiDashboardPanel.request")}</Th>
                <Th>{t("whatsAppApiDashboardPanel.response")}</Th>
                <Th>{t("whatsAppApiDashboardPanel.createdAt")}</Th>
                <Th className="text-right pr-4">{t("whatsAppApiDashboardPanel.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-muted-foreground">
                    <Activity className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-base font-semibold">
                      {t("whatsAppApiDashboardPanel.noApiLogsYet")}
                    </p>
                    <p className="text-xs mt-1">
                      {t("whatsAppApiDashboardPanel.sendAnApiRequestWith")}{" "}
                      <code className="font-mono">
                        {t("whatsAppApiDashboardPanel.enablelogTrue")}
                      </code>{" "}
                      {t("whatsAppApiDashboardPanel.toSeeItHere")}
                    </p>
                  </td>
                </tr>
              )}
              {paged.map((l, i) => {
                const Icon = STATUS_ICON[l.status];
                return (
                  <tr key={l.id} className="border-t border-border hover:bg-muted/40">
                    <Td className="text-muted-foreground">#{start + i + 1}</Td>
                    <Td className="font-mono text-xs">
                      {l.keyId ?? (
                        <span className="text-muted-foreground">
                          {t("whatsAppApiDashboardPanel.noId")}
                        </span>
                      )}
                    </Td>
                    <Td className="font-mono text-xs">
                      {l.messageId ? (
                        <span
                          className="truncate inline-block max-w-[180px] align-middle"
                          title={l.messageId}
                        >
                          {l.messageId}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("whatsAppApiDashboardPanel.noId")}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <Badge variant={STATUS_STYLES[l.status]} className="gap-1">
                        <Icon className="w-3 h-3" /> {l.status}
                      </Badge>
                    </Td>
                    <Td className="text-xs">
                      {l.to ? (
                        <span>→ {l.to}</span>
                      ) : (
                        <button
                          onClick={() => setSelected(l)}
                          className="text-primary hover:underline"
                        >
                          {t("whatsAppApiDashboardPanel.viewDetails")}
                        </button>
                      )}
                    </Td>
                    <Td className="text-xs">
                      {l.error ? (
                        <span
                          className="text-red-600 truncate inline-block max-w-[220px] align-middle"
                          title={l.error}
                        >
                          {l.error}
                        </span>
                      ) : (
                        <button
                          onClick={() => setSelected(l)}
                          className="text-primary hover:underline"
                        >
                          {t("whatsAppApiDashboardPanel.viewDetails")}
                        </button>
                      )}
                    </Td>
                    <Td className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatZoned(new Date(l.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </Td>
                    <Td className="text-right pr-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        onClick={() => setSelected(l)}
                      >
                        <Eye className="w-3.5 h-3.5" /> {t("whatsAppApiDashboardPanel.view")}
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border text-base">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>{t("whatsAppApiDashboardPanel.rowsPerPage")}</span>
            <SelectMenu
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-full text-xs"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </SelectMenu>
          </div>
          <div className="text-muted-foreground">
            {total === 0
              ? "0 of 0"
              : `${start + 1}–${Math.min(start + rowsPerPage, total)} of ${total}`}
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="iconSM"
              variant="outline"
              className="rounded-full"
              disabled={pageSafe <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="px-2 text-xs text-muted-foreground">
              {pageSafe} / {totalPages}
            </span>
            <Button
              size="iconSM"
              variant="outline"
              className="rounded-full"
              disabled={pageSafe >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Details modal */}
      <Dialog
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) setSelected(null);
        }}
      >
        {selected && (
          <DialogContent className="max-w-3xl p-0 gap-0 max-h-[85vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-border flex items-start justify-between">
              <div>
                <DialogTitle>{t("whatsAppApiDashboardPanel.logDetails")}</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5 font-mono">{selected.id}</p>
              </div>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-base">
              <div className="grid grid-cols-2 gap-4">
                <Info2
                  label={t("whatsAppApiDashboardPanel.status")}
                  value={
                    <Badge variant={STATUS_STYLES[selected.status]} className="gap-1">
                      {selected.status}
                    </Badge>
                  }
                />
                <Info2
                  label={t("whatsAppApiDashboardPanel.endpoint")}
                  value={<code className="font-mono text-xs break-all">{selected.endpoint}</code>}
                />
                <Info2
                  label={t("whatsAppApiDashboardPanel.recipient")}
                  value={selected.to ?? "—"}
                />
                <Info2
                  label={t("whatsAppApiDashboardPanel.messageId")}
                  value={
                    <span className="font-mono text-xs break-all">{selected.messageId ?? "—"}</span>
                  }
                />
                <Info2
                  label={t("whatsAppApiDashboardPanel.keyId")}
                  value={<span className="font-mono text-xs">{selected.keyId ?? "—"}</span>}
                />
                <Info2
                  label={t("whatsAppApiDashboardPanel.created")}
                  value={formatZoned(new Date(selected.createdAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                />
              </div>
              {selected.error && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">
                    {t("whatsAppApiDashboardPanel.error")}
                  </p>
                  <pre className="p-3 rounded-[12px] bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs overflow-x-auto whitespace-pre-wrap">
                    {selected.error}
                  </pre>
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1">
                  {t("whatsAppApiDashboardPanel.request")}
                </p>
                <pre className="p-3 rounded-[12px] bg-card border text-xs overflow-x-auto max-h-64">
                  {JSON.stringify(selected.request, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1">
                  {t("whatsAppApiDashboardPanel.response")}
                </p>
                <pre className="p-3 rounded-[12px] bg-card border text-xs overflow-x-auto max-h-64">
                  {JSON.stringify(selected.response, null, 2)}
                </pre>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "neutral" | "success" | "danger" | "warning";
}) {
  const { t } = useTranslation("whatsapp");
  return (
    <KpiTile label={label} value={value} hint={<Badge variant={tone}>{t("kpi.logs")}</Badge>} />
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <th className={`text-left font-medium px-4 py-2.5 ${className}`}>{children}</th>;
}
function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-2.5 align-middle ${className}`}>{children}</td>;
}
function Info2({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
      <div className="mt-0.5">{value}</div>
    </div>
  );
}

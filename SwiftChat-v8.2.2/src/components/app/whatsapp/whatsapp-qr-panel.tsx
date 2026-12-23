import { Brand } from "@/components/brand";
import { useState, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import {
  QrCode,
  RefreshCw,
  ShieldOff,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Pencil,
  Trash2,
  Plug,
  PlugZap,
  Clock,
  WifiOff,
} from "lucide-react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { SearchBox } from "@/shared/components/search-box";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  listQrSessions,
  startQrSession,
  pollQrSession,
  revokeQrSession,
  reconnectQrSession,
  deleteQrSession,
  renameQrSession,
  revokeAllQrSessions,
  qrWorkerHealth,
} from "@/lib/messaging/qr-sessions.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IconBadge, KpiTile } from "@/components/ui/pro-patterns";
import { useTranslation } from "react-i18next";

type Session = {
  id: string;
  status: string;
  phone_number: string | null;
  display_name: string | null;
  device_platform: string | null;
  error_message: string | null;
  last_seen_at: string | null;
  connected_at: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

const ACTIVE_STATUSES = ["pending", "awaiting_scan", "scanned", "connecting"];
const FILTERS = [
  { id: "all", labelKey: "whatsAppQrPanel.filterAll" },
  { id: "connected", labelKey: "whatsAppQrPanel.filterConnected" },
  { id: "active", labelKey: "whatsAppQrPanel.filterPending" },
  { id: "issues", labelKey: "whatsAppQrPanel.filterIssues" },
  { id: "revoked", labelKey: "whatsAppQrPanel.filterRevoked" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

function sessionLabel(s: Session) {
  const label = (s.metadata as { label?: string } | null)?.label;
  return typeof label === "string" && label.trim() ? label.trim() : null;
}

type QrBadge = "neutral" | "warning" | "brand" | "success" | "danger";
const STATUS_STYLES: Record<string, { label: string; variant: QrBadge }> = {
  pending: { label: "Starting", variant: "neutral" },
  awaiting_scan: { label: "Awaiting scan", variant: "warning" },
  scanned: { label: "Scanned", variant: "brand" },
  connecting: { label: "Connecting", variant: "brand" },
  connected: { label: "Connected", variant: "success" },
  disconnected: { label: "Disconnected", variant: "neutral" },
  expired: { label: "Expired", variant: "neutral" },
  revoked: { label: "Revoked", variant: "danger" },
  error: { label: "Error", variant: "danger" },
};

export function WhatsAppQrPanel() {
  const { t } = useTranslation("whatsapp");
  const { data: ws } = useCurrentWorkspace();
  const formatZoned = useZonedDateFormatter();
  const qc = useQueryClient();
  const list = useServerFn(listQrSessions);
  const startFn = useServerFn(startQrSession);
  const revokeFn = useServerFn(revokeQrSession);
  const reconnectFn = useServerFn(reconnectQrSession);
  const deleteFn = useServerFn(deleteQrSession);
  const renameFn = useServerFn(renameQrSession);
  const revokeAllFn = useServerFn(revokeAllQrSessions);
  const healthFn = useServerFn(qrWorkerHealth);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [confirm, setConfirm] = useState<
    { kind: "revoke" | "delete"; session: Session } | { kind: "revoke-all" } | null
  >(null);
  const [renaming, setRenaming] = useState<{ session: Session; value: string } | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["wa-qr-sessions", ws?.id] });

  const sessionsQ = useQuery({
    queryKey: ["wa-qr-sessions", ws?.id],
    queryFn: () => list({ data: { workspaceId: ws!.id } }) as Promise<Session[]>,
    enabled: !!ws?.id,
    refetchInterval: 5000,
  });

  const healthQ = useQuery({
    queryKey: ["wa-qr-worker-health"],
    queryFn: () =>
      healthFn({}) as Promise<{ configured: boolean; reachable: boolean; uptime: number | null }>,
    refetchInterval: 30000,
  });

  const startM = useMutation({
    mutationFn: () =>
      startFn({ data: { workspaceId: ws!.id } }) as Promise<{
        id: string;
        worker_available: boolean;
        worker_reachable?: boolean;
      }>,
    onSuccess: (res) => {
      setActiveSessionId(res.id);
      invalidate();
      if (!res.worker_available) {
        toast.warning(t("whatsAppQrPanel.toastSessionCreatedButTheQr"));
      } else if (res.worker_reachable === false) {
        toast.warning(t("whatsAppQrPanel.toastWorkerUnreachable"));
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revokeM = useMutation({
    mutationFn: (id: string) => revokeFn({ data: { sessionId: id } }),
    onSuccess: () => {
      invalidate();
      toast.success(t("whatsAppQrPanel.toastSessionRevoked"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reconnectM = useMutation({
    mutationFn: (id: string) =>
      reconnectFn({ data: { sessionId: id } }) as Promise<{
        id: string;
        worker_available: boolean;
        worker_reachable?: boolean;
      }>,
    onSuccess: (res) => {
      invalidate();
      setActiveSessionId(res.id);
      if (!res.worker_available) toast.warning(t("whatsAppQrPanel.toastSessionResetButTheQr"));
      else if (res.worker_reachable === false)
        toast.warning(t("whatsAppQrPanel.toastResetWorkerUnreachable"));
      else toast.success(t("whatsAppQrPanel.toastReconnectingScanTheNewQr"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { sessionId: id } }),
    onSuccess: () => {
      invalidate();
      toast.success(t("whatsAppQrPanel.toastSessionDeleted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const renameM = useMutation({
    mutationFn: (v: { sessionId: string; label: string }) => renameFn({ data: v }),
    onSuccess: () => {
      invalidate();
      setRenaming(null);
      toast.success(t("whatsAppQrPanel.toastLabelSaved"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revokeAllM = useMutation({
    mutationFn: () =>
      revokeAllFn({ data: { workspaceId: ws!.id } }) as Promise<{ revoked: number }>,
    onSuccess: (res) => {
      invalidate();
      toast.success(`Revoked ${res.revoked} session${res.revoked === 1 ? "" : "s"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sessions = useMemo(() => sessionsQ.data ?? [], [sessionsQ.data]);
  const active = sessions.find((s) => s.id === activeSessionId) ?? null;

  const stats = useMemo(
    () => ({
      total: sessions.length,
      connected: sessions.filter((s) => s.status === "connected").length,
      pending: sessions.filter((s) => ACTIVE_STATUSES.includes(s.status)).length,
      issues: sessions.filter((s) => s.status === "error" || s.status === "disconnected").length,
    }),
    [sessions],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      const matchesFilter =
        filter === "all"
          ? true
          : filter === "connected"
            ? s.status === "connected"
            : filter === "active"
              ? ACTIVE_STATUSES.includes(s.status)
              : filter === "issues"
                ? s.status === "error" || s.status === "disconnected"
                : s.status === "revoked";
      if (!matchesFilter) return false;
      if (!q) return true;
      return [s.phone_number, s.display_name, sessionLabel(s), s.device_platform, s.status]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [sessions, search, filter]);

  const workerOffline = !healthQ.isPending && healthQ.data !== undefined && !healthQ.data.reachable;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-xl flex items-center gap-2">
            <QrCode className="w-5 h-5" /> {t("whatsAppQrPanel.qrWhatsappLogin")}
          </h2>
          <p className="text-base text-muted-foreground mt-1">
            {t("whatsAppQrPanel.connectPersonalWhatsappAccountsBy")}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="rounded-full"
            onClick={() => setConfirm({ kind: "revoke-all" })}
            disabled={revokeAllM.isPending || stats.total === 0}
          >
            <ShieldOff className="w-4 h-4" /> {t("whatsAppQrPanel.revokeAll")}
          </Button>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => startM.mutate()}
            disabled={startM.isPending || !ws?.id}
          >
            {startM.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <QrCode className="w-4 h-4" />
            )}
            {t("whatsAppQrPanel.newQrSession")}
          </Button>
        </div>
      </div>

      {/* Worker health */}
      <div className="layer-2 px-4 py-3 flex flex-wrap items-center gap-2.5 text-base">
        {healthQ.isPending ? (
          <Badge variant="neutral" dot>
            {t("whatsAppQrPanel.checkingWorker")}
          </Badge>
        ) : healthQ.data?.reachable ? (
          <>
            <Badge variant="success" dot>
              {t("whatsAppQrPanel.workerOnline")}
            </Badge>
            {healthQ.data.uptime != null && (
              <span className="text-muted-foreground text-xs">
                {t("whatsAppQrPanel.uptime")} {Math.round(healthQ.data.uptime / 60)}{" "}
                {t("whatsAppQrPanel.min")}
              </span>
            )}
          </>
        ) : healthQ.data?.configured === false ? (
          <>
            <Badge variant="warning" dot>
              {t("whatsAppQrPanel.workerNotConfigured")}
            </Badge>
            <span className="text-muted-foreground text-xs">
              {t("whatsAppQrPanel.setWaQrWorkerUrl")}
            </span>
          </>
        ) : (
          <>
            <Badge variant="danger" dot>
              {t("whatsAppQrPanel.workerUnreachable")}
            </Badge>
            <span className="text-muted-foreground text-xs">
              {t("whatsAppQrPanel.sessionsCanBeManagedBut")}
            </span>
          </>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiTile
          label={t("whatsAppQrPanel.kpiSessions")}
          value={stats.total}
          icon={<Smartphone />}
          tone="neutral"
        />
        <KpiTile
          label={t("whatsAppQrPanel.filterConnected")}
          value={workerOffline ? 0 : stats.connected}
          valueClassName={
            workerOffline && stats.connected > 0 ? "text-amber-600 dark:text-amber-400" : undefined
          }
          hint={
            workerOffline && stats.connected > 0
              ? t("whatsAppQrPanel.pausedWorkerOffline", { count: stats.connected })
              : undefined
          }
          hintTone={workerOffline && stats.connected > 0 ? "down" : undefined}
          icon={<CheckCircle2 />}
          tone={workerOffline && stats.connected > 0 ? "amber" : "emerald"}
        />
        <KpiTile
          label={t("whatsAppQrPanel.filterPending")}
          value={stats.pending}
          icon={<Clock />}
          tone="amber"
        />
        <KpiTile
          label={t("whatsAppQrPanel.filterIssues")}
          value={stats.issues}
          icon={<AlertTriangle />}
          tone="rose"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <SearchBox
          size="md"
          value={search}
          onValueChange={setSearch}
          placeholder={t("whatsAppQrPanel.searchByNumberLabelOr")}
          className="flex-1 min-w-[220px]"
        />
        <Tabs
          value={filter}
          onValueChange={(v) => setFilter(v as FilterId)}
          className="shrink-0 max-w-full"
        >
          <TabsList aria-label={t("whatsAppQrPanel.filterSessions")}>
            {FILTERS.map((f) => (
              <TabsTrigger key={f.id} value={f.id}>
                {t(f.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {active && (
        <QrDialog
          sessionId={active.id}
          onClose={() => setActiveSessionId(null)}
          onConnected={invalidate}
        />
      )}

      <div className="layer-2 overflow-x-auto">
        <table className="w-full text-base min-w-[720px]">
          <thead className="bg-muted/50 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="text-left p-3 text-nowrap">{t("whatsAppQrPanel.session")}</th>
              <th className="text-left p-3 text-nowrap">{t("whatsAppQrPanel.status")}</th>
              <th className="text-left p-3 text-nowrap">{t("whatsAppQrPanel.device")}</th>
              <th className="text-left p-3 text-nowrap">{t("whatsAppQrPanel.lastActivity")}</th>
              <th className="text-right p-3 text-nowrap">{t("whatsAppQrPanel.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-muted-foreground text-nowrap">
                  {sessions.length === 0 ? (
                    <>
                      {t("whatsAppQrPanel.noQrSessionsYetClick")}{" "}
                      <strong>{t("whatsAppQrPanel.newQrSession")}</strong>{" "}
                      {t("whatsAppQrPanel.toConnectADevice")}
                    </>
                  ) : (
                    "No sessions match your filters."
                  )}
                </td>
              </tr>
            )}
            {visible.map((s) => {
              const badge = STATUS_STYLES[s.status] ?? {
                label: s.status,
                variant: "neutral" as QrBadge,
              };
              const label = sessionLabel(s);
              return (
                <tr key={s.id} className="border-t border-border">
                  <td className="p-3 text-nowrap">
                    <div className="font-medium flex items-center gap-2">
                      {label || s.phone_number || s.display_name || "Unnamed session"}
                      <Button
                        size="iconSM"
                        variant="ghost"
                        onClick={() => setRenaming({ session: s, value: label ?? "" })}
                        className="text-muted-foreground"
                        aria-label={t("whatsAppQrPanel.renameSession")}
                      >
                        <Pencil className="w-3 h-3" />
                      </Button>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {label && s.phone_number ? `${s.phone_number} · ` : ""}
                      {t("whatsAppQrPanel.created")}{" "}
                      {formatZoned(new Date(s.created_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </div>
                  </td>
                  <td className="p-3 text-nowrap">
                    {s.status === "connected" && workerOffline ? (
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant="warning" dot>
                          {t("whatsAppQrPanel.workerOffline")}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {t("whatsAppQrPanel.lastStateConnected")}
                        </span>
                      </div>
                    ) : (
                      <Badge variant={badge.variant} dot>
                        {badge.label}
                      </Badge>
                    )}
                    {s.error_message && (
                      <div className="text-xs text-destructive mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {s.error_message}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-nowrap">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Smartphone className="w-3.5 h-3.5" />
                      {s.device_platform || "—"}
                    </div>
                  </td>
                  <td className="p-3 text-muted-foreground text-nowrap">
                    {s.last_seen_at
                      ? formatZoned(new Date(s.last_seen_at), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "—"}
                  </td>
                  <td className="p-3 text-right text-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {ACTIVE_STATUSES.includes(s.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveSessionId(s.id)}
                          className="rounded-full text-nowrap"
                        >
                          <QrCode className="w-3.5 h-3.5" /> {t("whatsAppQrPanel.showQr")}
                        </Button>
                      )}
                      {s.status !== "connected" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => reconnectM.mutate(s.id)}
                          disabled={reconnectM.isPending}
                          className="rounded-full text-nowrap"
                        >
                          {reconnectM.isPending && reconnectM.variables === s.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <PlugZap className="w-3.5 h-3.5" />
                          )}
                          {t("whatsAppQrPanel.reconnect")}
                        </Button>
                      )}
                      {s.status !== "revoked" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full"
                          onClick={() => setConfirm({ kind: "revoke", session: s })}
                          disabled={revokeM.isPending}
                        >
                          <ShieldOff className="w-3.5 h-3.5" /> {t("whatsAppQrPanel.revoke")}
                        </Button>
                      )}
                      <Button
                        size="iconSM"
                        variant="outline"
                        className="rounded-full text-destructive hover:text-destructive"
                        onClick={() => setConfirm({ kind: "delete", session: s })}
                        disabled={deleteM.isPending}
                        aria-label={t("whatsAppQrPanel.deleteSession")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="text-xs text-muted-foreground rounded-[10px] border border-dashed border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 p-3.5 flex items-start gap-2.5">
        <Plug className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span>
          <strong>Note:</strong> {t("whatsAppQrPanel.qrLoginRequiresThe")} <Brand />{" "}
          {t("whatsAppQrPanel.whatsappQrWorkerServiceTo")} <code>WA_QR_WORKER_URL</code>{" "}
          {t("whatsAppQrPanel.and")} <code>WA_QR_WORKER_TOKEN</code>
          {t("whatsAppQrPanel.withoutItSessionsCanStill")}
        </span>
      </div>

      {/* Rename dialog */}
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("whatsAppQrPanel.renameSession")}</DialogTitle>
          </DialogHeader>
          <Input
            value={renaming?.value ?? ""}
            maxLength={80}
            placeholder={t("whatsAppQrPanel.eGSalesPhone")}
            onChange={(e) => setRenaming((r) => (r ? { ...r, value: e.target.value } : r))}
          />
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setRenaming(null)}>
              {t("whatsAppQrPanel.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={() =>
                renaming &&
                renameM.mutate({ sessionId: renaming.session.id, label: renaming.value })
              }
              disabled={renameM.isPending}
            >
              {t("whatsAppQrPanel.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Destructive confirmations */}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "delete"
                ? "Delete this session?"
                : confirm?.kind === "revoke-all"
                  ? "Revoke all sessions?"
                  : "Revoke this WhatsApp session?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "delete"
                ? "The session row and its worker state are permanently removed. This cannot be undone."
                : confirm?.kind === "revoke-all"
                  ? "Every linked device in this workspace is disconnected immediately."
                  : "The linked device is disconnected immediately. You can reconnect later with a new QR scan."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("whatsAppQrPanel.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!confirm) return;
                if (confirm.kind === "revoke-all") revokeAllM.mutate();
                else if (confirm.kind === "delete") deleteM.mutate(confirm.session.id);
                else revokeM.mutate(confirm.session.id);
                setConfirm(null);
              }}
            >
              {t("whatsAppQrPanel.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function QrDialog({
  sessionId,
  onClose,
  onConnected,
}: {
  sessionId: string;
  onClose: () => void;
  onConnected: () => void;
}) {
  const { t } = useTranslation("whatsapp");
  const poll = useServerFn(pollQrSession);
  const [refreshSeq, setRefreshSeq] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState<{
    qr: string | null;
    status: string;
    worker_available: boolean;
    worker_reachable: boolean;
    worker_error?: string | null;
    error?: string | null;
  }>({
    qr: null,
    status: "pending",
    worker_available: true,
    worker_reachable: true,
    worker_error: null,
  });

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function tick() {
      try {
        const res = (await poll({ data: { sessionId } })) as {
          qr: string | null;
          session: Session;
          worker_available: boolean;
          worker_reachable?: boolean;
          worker_error?: string | null;
        };
        if (!alive) return;
        setState({
          qr: res.qr,
          status: res.session.status,
          worker_available: res.worker_available,
          worker_reachable: res.worker_reachable ?? res.worker_available,
          worker_error: res.worker_error ?? null,
          error: res.session.error_message,
        });
        if (res.session.status === "connected") {
          onConnected();
          setTimeout(() => alive && onClose(), 1500);
          return;
        }
      } catch {
        /* ignore, retry */
      } finally {
        if (alive) setRefreshing(false);
      }
      if (alive) timer = setTimeout(tick, 2500);
    }
    tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, poll, onClose, onConnected, refreshSeq]);

  const badge = !state.worker_available
    ? { label: t("whatsAppQrPanel.workerNotConfigured"), variant: "warning" as QrBadge }
    : !state.worker_reachable
      ? { label: t("qrDialog.workerUnreachable"), variant: "danger" as QrBadge }
      : (STATUS_STYLES[state.status] ?? {
          label: state.status,
          variant: "neutral" as QrBadge,
        });

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        className="max-w-md p-0 sm:p-0 gap-0 overflow-hidden"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="px-6 py-4 border-b border-[var(--hairline)]">
          <DialogTitle>{t("qrDialog.scanToConnectWhatsapp")}</DialogTitle>
        </DialogHeader>
        <div className="p-6 flex flex-col items-center gap-4">
          <div
            className={
              state.qr
                ? "w-64 h-64 flex items-center justify-center rounded-[14px] border border-[var(--hairline)] bg-white p-3"
                : "w-64 h-64 flex items-center justify-center rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border/60 p-4"
            }
          >
            {state.status === "connected" ? (
              <div className="text-center text-success">
                <CheckCircle2 className="w-14 h-14 mx-auto mb-2" />
                <div className="font-medium">{t("qrDialog.connected")}</div>
              </div>
            ) : state.qr ? (
              <QRCodeSVG value={state.qr} size={220} />
            ) : !state.worker_available ? (
              <div className="text-center text-xs text-muted-foreground space-y-2 px-2">
                <IconBadge tone="amber" className="mx-auto">
                  <AlertTriangle />
                </IconBadge>
                <div className="font-medium text-foreground">
                  {t("qrDialog.qrWorkerIsNotConfigured")}
                </div>
                <p>{t("qrDialog.askAnAdminToSet")}</p>
              </div>
            ) : !state.worker_reachable ? (
              <div className="text-center text-xs text-muted-foreground space-y-2 px-2">
                <IconBadge tone="rose" className="mx-auto">
                  <WifiOff />
                </IconBadge>
                <div className="font-medium text-foreground">
                  {t("qrDialog.qrWorkerUnreachable")}
                </div>
                <p>{t("qrDialog.checkWorkerAndRetry")}</p>
              </div>
            ) : (
              <div className="text-center text-xs text-muted-foreground space-y-3 px-2">
                <div className="w-12 h-12 rounded-[14px] bg-[var(--brand-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div className="font-medium text-foreground">
                  {t("qrDialog.waitingForQrFromWorker")}
                </div>
              </div>
            )}
          </div>
          <Badge variant={badge.variant} dot>
            {badge.label}
          </Badge>
          {(state.error || state.worker_error) && (
            <div className="text-xs text-destructive flex items-center gap-1 text-center">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{state.error || state.worker_error}</span>
            </div>
          )}
          <ol className="text-xs text-muted-foreground space-y-1 self-start w-full">
            <li>{t("qrDialog.text1OpenWhatsappOnYour")}</li>
            <li>{t("qrDialog.text2GoToSettingsLinked")}</li>
            <li>{t("qrDialog.text3PointYourPhoneAt")}</li>
          </ol>
        </div>
        <DialogFooter className="px-6 py-3.5 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40">
          <Button size="sm" variant="outline" onClick={onClose}>
            {t("qrDialog.close")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              setRefreshSeq((n) => n + 1);
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {t("qrDialog.refresh")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

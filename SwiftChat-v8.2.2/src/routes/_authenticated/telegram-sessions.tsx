import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  Send,
  Plus,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  LinkIcon,
  Unlink,
  QrCode,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { KpiTile } from "@/components/ui/pro-patterns";
import { EmptyState } from "@/shared/components/empty-state";
import { useBrandName } from "@/hooks/use-brand-name";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/telegram-sessions")({
  component: TelegramSessionsPage,
});

type TgSession = {
  id: string; // short public id like ASHPRw2H
  name: string; // e.g. SwiftChat
  displayName: string; // e.g. Stay Anonymous
  username: string; // e.g. stay_anonymous (no @)
  phone?: string;
  status: "connected" | "disconnected" | "connecting" | "expired";
  createdAt: string;
  lastActiveAt?: string;
};

const STORAGE_PREFIX = "swiftchat:telegram-sessions:";

function shortId(len = 8) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function formatDate(
  iso: string | undefined,
  formatZoned: (date: Date | string | number, options: Intl.DateTimeFormatOptions) => string,
) {
  if (!iso) return "—";
  return formatZoned(new Date(iso), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATUS_STYLES: Record<TgSession["status"], "success" | "neutral" | "info" | "warning"> = {
  connected: "success",
  disconnected: "neutral",
  connecting: "info",
  expired: "warning",
};

function TelegramSessionsPage() {
  const { t } = useTranslation("channels");
  const brandName = useBrandName();
  const { data: ws } = useCurrentWorkspace();
  const wsId = ws?.id ?? "workspace";
  const key = STORAGE_PREFIX + wsId;
  const formatZoned = useZonedDateFormatter();

  const [items, setItems] = useState<TgSession[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | TgSession["status"]>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [qrSession, setQrSession] = useState<TgSession | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    if (!ws?.id) return;
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        setItems(JSON.parse(raw));
        return;
      } catch {
        /* ignore */
      }
    }
    const seed: TgSession[] = [
      {
        id: "ASHPRw2H",
        name: brandName,
        displayName: "Stay Anonymous",
        username: "stay_anonymous",
        status: "disconnected",
        createdAt: new Date().toISOString(),
      },
    ];
    setItems(seed);
    localStorage.setItem(key, JSON.stringify(seed));
  }, [ws?.id, key, brandName]);

  const persist = (next: TgSession[]) => {
    setItems(next);
    localStorage.setItem(key, JSON.stringify(next));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      if (status !== "all" && s.status !== status) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.displayName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [items, query, status]);

  const create = () => {
    if (!name.trim() || !displayName.trim() || !username.trim()) {
      toast.error(t("telegramSessionsPage.toastNameDisplayNameAndUsername"));
      return;
    }
    const s: TgSession = {
      id: shortId(8),
      name: name.trim(),
      displayName: displayName.trim(),
      username: username.trim().replace(/^@/, ""),
      phone: phone.trim() || undefined,
      status: "disconnected",
      createdAt: new Date().toISOString(),
    };
    persist([s, ...items]);
    setCreateOpen(false);
    setName("");
    setDisplayName("");
    setUsername("");
    setPhone("");
    toast.success(t("telegramSessionsPage.toastSessionCreated"));
    setQrSession(s);
  };

  const connect = (s: TgSession) => {
    persist(items.map((x) => (x.id === s.id ? { ...x, status: "connecting" } : x)));
    setQrSession({ ...s, status: "connecting" });
    // Simulate connection after 3s
    setTimeout(() => {
      setItems((cur) => {
        const next = cur.map((x) =>
          x.id === s.id
            ? { ...x, status: "connected" as const, lastActiveAt: new Date().toISOString() }
            : x,
        );
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      });
      toast.success(`${s.name} connected`);
    }, 3000);
  };

  const disconnect = async (s: TgSession) => {
    if (!(await confirmDialog(`Disconnect "${s.name}"?`))) return;
    persist(items.map((x) => (x.id === s.id ? { ...x, status: "disconnected" } : x)));
    toast.success(t("telegramSessionsPage.toastDisconnected"));
  };

  const remove = async (s: TgSession) => {
    if (!(await confirmDialog(`Delete session "${s.name}"? This cannot be undone.`))) return;
    persist(items.filter((x) => x.id !== s.id));
    toast.success(t("telegramSessionsPage.toastSessionDeleted"));
  };

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1200);
    toast.success(`${label} copied`);
  };

  const kpi = {
    total: items.length,
    connected: items.filter((s) => s.status === "connected").length,
    disconnected: items.filter((s) => s.status === "disconnected").length,
    connecting: items.filter((s) => s.status === "connecting").length,
  };

  return (
    <>
      <AppTopbar
        title={t("telegramSessionsPage.telegramSessions")}
        subtitle={t("telegramSessionsPage.manageYourTelegramSessionsAnd")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" /> {t("telegramSessionsPage.newSession")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiTile label={t("telegramSessionsPage.total")} value={kpi.total} />
          <KpiTile label={t("telegramSessionsPage.connected")} value={kpi.connected} />
          <KpiTile label={t("telegramSessionsPage.toastDisconnected")} value={kpi.disconnected} />
          <KpiTile label={t("telegramSessionsPage.connecting")} value={kpi.connecting} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <ExpandableSearch
            value={query}
            onChange={setQuery}
            placeholder={t("telegramSessionsPage.searchByNameUsernameOr")}
          />
          <FiltersPopover
            count={status !== "all" ? 1 : 0}
            onClear={() => setStatus("all")}
            label={t("telegramSessionsPage.filters", { defaultValue: "Filters" })}
            clearLabel={t("telegramSessionsPage.clearFilters", { defaultValue: "Clear filters" })}
          >
            <FilterField label={t("telegramSessionsPage.status", { defaultValue: "Status" })}>
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="all">{t("telegramSessionsPage.allStatuses")}</SelectItem>
                  <SelectItem value="connected">{t("telegramSessionsPage.connected")}</SelectItem>
                  <SelectItem value="disconnected">
                    {t("telegramSessionsPage.toastDisconnected")}
                  </SelectItem>
                  <SelectItem value="connecting">{t("telegramSessionsPage.connecting")}</SelectItem>
                  <SelectItem value="expired">{t("telegramSessionsPage.expired")}</SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
          </FiltersPopover>
        </div>

        {filtered.length === 0 ? (
          <Card>
            <EmptyState
              icon={Send}
              title={t("telegramSessionsPage.noTelegramSessions")}
              description={t("telegramSessionsPage.createASessionAndScan")}
              action={
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4" /> {t("telegramSessionsPage.newSession")}
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((s) => (
              <Card key={s.id} className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-[12px] bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{s.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {s.displayName} <span className="text-sky-600">(@{s.username})</span>
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={STATUS_STYLES[s.status]}
                    dot
                    className="whitespace-nowrap capitalize"
                  >
                    {s.status}
                  </Badge>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground">ID:</span>
                  <code className="font-mono text-xs bg-[var(--bg-recessed)] bg-card border px-1.5 py-0.5 rounded-md">
                    {s.id}
                  </code>
                  <Button
                    variant="ghost"
                    size="iconXS"
                    onClick={() => copy(s.id, "Session ID")}
                    title={t("telegramSessionsPage.copySessionId")}
                  >
                    {copied === "Session ID" ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3 text-muted-foreground" />
                    )}
                  </Button>
                </div>

                <div className="text-xs text-muted-foreground space-y-0.5">
                  <div>Created: {formatDate(s.createdAt, formatZoned)}</div>
                  {s.lastActiveAt && (
                    <div>
                      {t("telegramSessionsPage.lastActive")}{" "}
                      {formatDate(s.lastActiveAt, formatZoned)}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pt-3 border-t border-[var(--hairline)]">
                  {s.status === "connected" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => disconnect(s)}
                      className="flex-1"
                    >
                      <Unlink className="w-3.5 h-3.5" /> {t("telegramSessionsPage.disconnect")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => connect(s)}
                      disabled={s.status === "connecting"}
                      className="flex-1"
                    >
                      {s.status === "connecting" ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />{" "}
                          {t("telegramSessionsPage.connecting")}
                        </>
                      ) : (
                        <>
                          <LinkIcon className="w-3.5 h-3.5" /> {t("telegramSessionsPage.connect")}
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    variant="tactile"
                    size="icon"
                    onClick={() => setQrSession(s)}
                    title={t("telegramSessionsPage.showQr")}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="tactile"
                    size="icon"
                    onClick={() => remove(s)}
                    className="text-destructive"
                    title={t("telegramSessionsPage.delete")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Create dialog */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("telegramSessionsPage.newTelegramSession")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("telegramSessionsPage.sessionName")}
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={`e.g. ${brandName}`}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("telegramSessionsPage.displayName")}
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t("telegramSessionsPage.eGStayAnonymous")}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("telegramSessionsPage.telegramUsername")}
                </label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="stay_anonymous"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("telegramSessionsPage.phoneOptional")}
                </label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 0100"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                {t("telegramSessionsPage.cancel")}
              </Button>
              <Button onClick={create}>{t("telegramSessionsPage.createShowQr")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* QR modal */}
        <Dialog open={!!qrSession} onOpenChange={(o) => !o && setQrSession(null)}>
          {qrSession && (
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Send className="w-4 h-4 text-sky-600" />
                  {t("telegramSessionsPage.scanToConnect")}
                </DialogTitle>
                <DialogDescription>
                  {qrSession.name} · <code className="font-mono">{qrSession.id}</code>
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col items-center gap-4">
                <div className="w-56 h-56  rounded-[12px] border border-[var(--hairline)] bg-white flex items-center justify-center relative overflow-hidden">
                  {/* Faux QR pattern */}
                  <div
                    className="absolute inset-2 grid gap-[2px]"
                    style={{
                      gridTemplateColumns: "repeat(25, 1fr)",
                      gridTemplateRows: "repeat(25, 1fr)",
                    }}
                    aria-hidden
                  >
                    {Array.from({ length: 625 }).map((_, i) => {
                      const on =
                        (Math.sin(i * 12.9898 + qrSession.id.charCodeAt(0)) * 43758.5453) % 1;
                      return (
                        <div
                          key={i}
                          className={Math.abs(on) > 0.55 ? "bg-black" : "bg-transparent"}
                        />
                      );
                    })}
                  </div>
                  <QrCode className="w-14 h-14 text-black/10 relative" />
                </div>
                <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
                  <li>{t("telegramSessionsPage.openTelegramOnYourPhone")}</li>
                  <li>
                    {t("telegramSessionsPage.goTo")}{" "}
                    <b>{t("telegramSessionsPage.settingsDevicesLinkDesktopDevice")}</b>
                  </li>
                  <li>{t("telegramSessionsPage.scanTheQrCodeAbove")}</li>
                </ol>
                <div className="flex items-center gap-2 w-full">
                  <Button
                    onClick={() => connect(qrSession)}
                    disabled={qrSession.status === "connecting" || qrSession.status === "connected"}
                    className="flex-1"
                  >
                    <Smartphone className="w-4 h-4" />
                    {qrSession.status === "connected"
                      ? "Connected"
                      : qrSession.status === "connecting"
                        ? "Waiting for scan..."
                        : "Simulate scan"}
                  </Button>
                  <Button variant="outline" onClick={() => setQrSession(null)}>
                    {t("telegramSessionsPage.close")}
                  </Button>
                </div>
              </div>
            </DialogContent>
          )}
        </Dialog>
      </main>
    </>
  );
}

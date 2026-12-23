import * as React from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Globe,
  Instagram,
  KeyRound,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  Phone,
  Power,
  PowerOff,
  RefreshCw,
  Share2,
  ShoppingBag,
  Trash2,
} from "lucide-react";

import type {
  ChannelKind,
  ChannelMatrixItem,
  EcommerceConnectionItem,
  MarketplaceConnectorItem,
  OmnichannelAccountItem,
  PlatformEnvReadinessItem,
} from "@/lib/admin/omnichannel.functions";
import { cn } from "@/lib/utils";
import { GoogleConnectorSettings } from "@/components/integrations/google-connector-settings";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconBadge, Surface } from "@/components/ui/pro-patterns";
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
import { Switch } from "@/components/ui/switch";

export const STATUS_TONE: Record<string, string> = {
  connected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  available: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  syncing: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  beta: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  pending_webhook: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  coming_soon: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  reauth_required: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  disconnected: "bg-muted text-muted-foreground border-[var(--hairline)]",
  disabled: "bg-muted text-muted-foreground border-[var(--hairline)]",
  suspended: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  error: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  expired: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
};

type IconBadgeTone = NonNullable<React.ComponentProps<typeof IconBadge>["tone"]>;
type StatusBadgeVariant = NonNullable<BadgeProps["variant"]>;

function statusBadgeVariant(status: string): StatusBadgeVariant {
  switch (status) {
    case "connected":
    case "active":
    case "available":
      return "success";
    case "syncing":
    case "beta":
      return "info";
    case "pending":
    case "pending_webhook":
    case "coming_soon":
    case "reauth_required":
      return "warning";
    case "suspended":
    case "error":
    case "expired":
      return "danger";
    default:
      return "neutral";
  }
}

function kpiIconTone(tone?: string): IconBadgeTone {
  if (!tone) return "brand";
  if (tone.includes("emerald")) return "emerald";
  if (tone.includes("sky") || tone.includes("blue")) return "blue";
  if (tone.includes("amber")) return "amber";
  if (tone.includes("rose")) return "rose";
  if (tone.includes("muted")) return "neutral";
  return "brand";
}

function channelBadgeTone(item: ChannelMatrixItem): IconBadgeTone {
  if (!item.envReady) return "amber";
  switch (item.key) {
    case "whatsapp_cloud":
    case "whatsapp_qr":
    case "line":
    case "wechat":
      return "emerald";
    case "messenger":
    case "telegram":
    case "sms":
      return "blue";
    case "instagram":
    case "tiktok_dm":
      return "rose";
    case "viber":
    case "social":
      return "purple";
    case "email":
    case "widget":
      return "brand";
    default:
      return "neutral";
  }
}

function authScopeLabel(envMode: ChannelMatrixItem["envMode"]): string {
  if (envMode === "platform") return "Platform env";
  if (envMode === "tenant") return "Tenant auth";
  return "Platform + tenant";
}

function channelHealthSummary(item: ChannelMatrixItem): {
  label: string;
  labelClassName: string;
  readout: string;
  readoutClassName: string;
} {
  const activePct = item.total > 0 ? Math.round((item.connected / item.total) * 100) : null;

  if (item.attention > 0) {
    return {
      label: `${item.attention} ${item.attention === 1 ? "account needs" : "accounts need"} attention`,
      labelClassName: "font-medium text-amber-700 dark:text-amber-300",
      readout: activePct !== null ? `${activePct}% active` : "Setup needed",
      readoutClassName: "text-amber-700 dark:text-amber-300",
    };
  }

  if (item.total === 0) {
    return {
      label: item.envReady ? "Ready for tenant connections" : "No connected accounts yet",
      labelClassName: "text-muted-foreground",
      readout: item.envReady ? "0 accounts" : "Setup needed",
      readoutClassName: "text-muted-foreground",
    };
  }

  return {
    label: "All connections healthy",
    labelClassName: "font-medium text-emerald-700 dark:text-emerald-300",
    readout: `${activePct}% active`,
    readoutClassName: "text-emerald-700 dark:text-emerald-400",
  };
}

function useCopiedKey(timeoutMs = 1800) {
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerCopy = React.useCallback(
    (key: string, path: string | null) => {
      if (!path) return;
      copyEndpoint(path);
      setCopiedKey(key);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, timeoutMs);
    },
    [timeoutMs],
  );

  return { copiedKey, triggerCopy };
}

function CopyPathButton({
  copied,
  onCopy,
  label,
  showCopiedText = false,
}: {
  copied: boolean;
  onCopy: () => void;
  label: string;
  showCopiedText?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size={copied && showCopiedText ? "xs" : "iconXS"}
      className="shrink-0"
      onClick={onCopy}
      title={copied ? "Copied endpoint URL" : "Copy endpoint URL"}
      aria-label={label}
    >
      {copied ? (
        <>
          <Check
            width={14}
            height={14}
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          {showCopiedText && <span className="text-emerald-700 dark:text-emerald-300">Copied</span>}
        </>
      ) : (
        <Copy width={14} height={14} className="h-3.5 w-3.5" aria-hidden />
      )}
    </Button>
  );
}

export function whenLabel(iso: string | null): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return iso;
  if (diff < 0) return `in ${Math.max(1, Math.round(-diff / 86_400_000))}d`;
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function copyEndpoint(path: string | null) {
  if (!path) return;
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  void navigator.clipboard?.writeText(url).then(
    () => toast.success("Copied URL to clipboard"),
    () => toast.error("Could not copy URL"),
  );
}

export function channelIcon(key: string) {
  switch (key) {
    case "whatsapp_cloud":
    case "whatsapp_qr":
      return MessageSquare;
    case "messenger":
      return MessageCircle;
    case "instagram":
      return Instagram;
    case "telegram":
    case "viber":
    case "line":
    case "wechat":
    case "tiktok_dm":
      return Bot;
    case "email":
      return Mail;
    case "sms":
      return Phone;
    case "widget":
      return Globe;
    case "social":
      return Share2;
    case "ecommerce":
      return ShoppingBag;
    default:
      return MessageCircle;
  }
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: string | null;
  icon: React.ComponentType<{ className?: string; width?: number; height?: number }>;
  tone?: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-5">
        <div className="min-w-0 flex-1">
          <div
            className="truncate text-[11px] font-semibold uppercase text-muted-foreground"
            title={label}
          >
            {label}
          </div>
          {value === null ? (
            <Skeleton className="mt-1.5 h-7 w-16" />
          ) : (
            <div className="mt-1 text-[24px] font-semibold leading-tight text-foreground tabular-nums">
              {value}
            </div>
          )}
          {hint && (
            <div className="mt-1.5 truncate text-xs text-muted-foreground" title={hint}>
              {hint}
            </div>
          )}
        </div>
        <IconBadge tone={kpiIconTone(tone)} size={40}>
          <Icon width={18} height={18} aria-hidden />
        </IconBadge>
      </CardContent>
    </Card>
  );
}

export function ChannelMatrixTab({
  matrix,
  isLoading,
  isFetching,
  onRefresh,
  onSelectChannel,
}: {
  matrix: ChannelMatrixItem[];
  isLoading: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  onSelectChannel: (channelKey: string) => void;
}) {
  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<"all" | "active" | "missing_env">("all");
  const { copiedKey, triggerCopy } = useCopiedKey();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return matrix.filter((item) => {
      if (filterMode === "active" && item.total === 0) return false;
      if (filterMode === "missing_env" && item.envReady) return false;
      if (!q) return true;
      return [item.label, item.adapter, item.webhookPath ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [matrix, search, filterMode]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={setSearch}
          placeholder="Filter channels by name, adapter, or webhook route..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={filterMode}
          onValueChange={(v) => setFilterMode(v as "all" | "active" | "missing_env")}
        >
          <SelectTrigger className="h-10 w-[180px]">
            <SelectValue placeholder="All channels" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All channels ({matrix.length})</SelectItem>
            <SelectItem value="active">
              With tenant accounts ({matrix.filter((m) => m.total > 0).length})
            </SelectItem>
            <SelectItem value="missing_env">
              Env setup needed ({matrix.filter((m) => !m.envReady).length})
            </SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="light"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={onRefresh}
          disabled={isFetching}
          aria-label="Refresh channel overview"
        >
          <RefreshCw
            width={16}
            height={16}
            className={cn("h-4 w-4", isFetching && "animate-spin")}
            aria-hidden
          />
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[272px] w-full rounded-[12px]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-base text-muted-foreground">
            No channel adapters match your filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {filtered.map((item) => {
            const Icon = channelIcon(item.key);
            const health = channelHealthSummary(item);
            return (
              <Card key={item.key} className="flex h-full flex-col">
                <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <IconBadge tone={channelBadgeTone(item)} size={40}>
                      <Icon width={18} height={18} aria-hidden />
                    </IconBadge>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate">{item.label}</CardTitle>
                      <CardDescription className="mt-0.5 truncate">{item.adapter}</CardDescription>
                    </div>
                  </div>
                  <Badge
                    variant={
                      item.envReady ? (item.envMode === "tenant" ? "info" : "success") : "warning"
                    }
                    dot
                    className="shrink-0"
                  >
                    {item.envReady
                      ? item.envMode === "tenant"
                        ? "Per-tenant auth"
                        : "Ready"
                      : "Env needed"}
                  </Badge>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-3 pt-0 pb-4">
                  <Surface level={1} className="overflow-hidden rounded-[12px]">
                    <div className="grid grid-cols-3 divide-x divide-[var(--hairline)]">
                      <div className="px-3 py-2.5">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          Connected
                        </div>
                        <div
                          className={cn(
                            "mt-0.5 text-[18px] font-semibold leading-tight tabular-nums",
                            item.connected > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-foreground",
                          )}
                        >
                          {item.connected}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          Attention
                        </div>
                        <div
                          className={cn(
                            "mt-0.5 text-[18px] font-semibold leading-tight tabular-nums",
                            item.attention > 0
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-muted-foreground",
                          )}
                        >
                          {item.attention}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[11px] font-medium text-muted-foreground">Total</div>
                        <div className="mt-0.5 text-[18px] font-semibold leading-tight text-foreground tabular-nums">
                          {item.total}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] px-3 py-2 text-xs">
                      <span className={cn("min-w-0 truncate", health.labelClassName)}>
                        {health.label}
                      </span>
                      <span
                        className={cn("shrink-0 font-medium tabular-nums", health.readoutClassName)}
                      >
                        {health.readout}
                      </span>
                    </div>
                  </Surface>

                  <Surface level={1} className="mt-auto rounded-[12px] px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                        Webhook route
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                        {authScopeLabel(item.envMode)}
                      </span>
                    </div>

                    {item.webhookPath ? (
                      <div className="flex min-h-[28px] items-center justify-between gap-2">
                        <code
                          className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground"
                          title={item.webhookPath}
                        >
                          {item.webhookPath}
                        </code>
                        <CopyPathButton
                          copied={copiedKey === item.key}
                          onCopy={() => triggerCopy(item.key, item.webhookPath)}
                          label={`Copy ${item.label} endpoint URL`}
                          showCopiedText
                        />
                      </div>
                    ) : (
                      <div className="flex min-h-[28px] items-center">
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                          Direct embed SDK · no webhook required
                        </span>
                      </div>
                    )}
                  </Surface>
                </CardContent>

                <CardFooter className="pt-0">
                  {item.adminRoute ? (
                    <Button asChild variant="light" size="sm" className="w-full justify-between">
                      <Link to={item.adminRoute}>
                        <span>Open WhatsApp console</span>
                        <ArrowRight
                          width={14}
                          height={14}
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden
                        />
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="light"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => onSelectChannel(item.key)}
                    >
                      <span>Manage accounts ({item.total})</span>
                      <ArrowRight
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OAuthEnvTab({
  envReadiness,
  isLoading,
}: {
  envReadiness: PlatformEnvReadinessItem[];
  isLoading: boolean;
}) {
  const { copiedKey, triggerCopy } = useCopiedKey();

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {isLoading
          ? Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-[196px] w-full rounded-[12px]" />
            ))
          : envReadiness.map((mod) => (
              <Card key={mod.id} className="flex h-full flex-col">
                <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <IconBadge tone={mod.configured ? "emerald" : "amber"} size={40}>
                      <KeyRound width={18} height={18} aria-hidden />
                    </IconBadge>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate">{mod.label}</CardTitle>
                      <CardDescription className="mt-0.5 truncate">{mod.scope}</CardDescription>
                    </div>
                  </div>
                  <Badge variant={mod.configured ? "success" : "warning"} dot className="shrink-0">
                    {mod.configured ? "Configured" : "Not configured"}
                  </Badge>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-3 pt-0 pb-4">
                  <div className="flex flex-wrap gap-1.5">
                    {mod.vars.map((v) => (
                      <Badge
                        key={v.name}
                        variant={v.set ? "success" : "warning"}
                        size="xs"
                        className="max-w-full font-mono"
                      >
                        {v.set ? (
                          <CheckCircle2
                            width={12}
                            height={12}
                            className="h-3 w-3 shrink-0"
                            aria-hidden
                          />
                        ) : (
                          <AlertTriangle
                            width={12}
                            height={12}
                            className="h-3 w-3 shrink-0"
                            aria-hidden
                          />
                        )}
                        <span className="truncate">{v.name}</span>
                      </Badge>
                    ))}
                  </div>

                  {(mod.callbackPath || mod.webhookPath) && (
                    <Surface level={1} className="mt-auto rounded-[12px] px-3 py-2 space-y-1.5">
                      {mod.callbackPath && (
                        <div className="flex min-h-[28px] items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0">OAuth Callback</span>
                          <code
                            className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground"
                            title={mod.callbackPath}
                          >
                            {mod.callbackPath}
                          </code>
                          <CopyPathButton
                            copied={copiedKey === `${mod.id}:callback`}
                            onCopy={() => triggerCopy(`${mod.id}:callback`, mod.callbackPath)}
                            label={`Copy ${mod.label} callback URL`}
                          />
                        </div>
                      )}
                      {mod.webhookPath && (
                        <div className="flex min-h-[28px] items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0">Webhook URL</span>
                          <code
                            className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground"
                            title={mod.webhookPath}
                          >
                            {mod.webhookPath}
                          </code>
                          <CopyPathButton
                            copied={copiedKey === `${mod.id}:webhook`}
                            onCopy={() => triggerCopy(`${mod.id}:webhook`, mod.webhookPath)}
                            label={`Copy ${mod.label} webhook URL`}
                          />
                        </div>
                      )}
                    </Surface>
                  )}
                </CardContent>
              </Card>
            ))}
      </div>

      <div>
        <GoogleConnectorSettings />
      </div>
    </div>
  );
}

export function ConnectorsCommerceTab({
  connectors,
  ecommerce,
  isPending,
  onUpdateConnector,
  onMutateEcommerce,
}: {
  connectors: MarketplaceConnectorItem[];
  ecommerce: EcommerceConnectionItem[];
  isPending: boolean;
  onUpdateConnector: (input: {
    id: string;
    status?: "available" | "beta" | "coming_soon" | "disabled";
    featured?: boolean;
  }) => void;
  onMutateEcommerce: (input: {
    ids: string[];
    action: "suspend" | "enable" | "delete";
    label: string;
  }) => void;
}) {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [connPage, setConnPage] = React.useState(1);
  const [connPageSize, setConnPageSize] = React.useState(10);
  const [ecomPage, setEcomPage] = React.useState(1);
  const [ecomPageSize, setEcomPageSize] = React.useState(10);

  const categories = React.useMemo(
    () => Array.from(new Set(connectors.map((c) => c.category))).sort(),
    [connectors],
  );

  const filteredConnectors = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return connectors.filter((c) => {
      if (category !== "all" && c.category !== category) return false;
      if (!q) return true;
      return [c.name, c.slug, c.category, c.vendor ?? "", c.tagline].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [connectors, search, category]);

  const filteredEcom = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ecommerce;
    return ecommerce.filter((e) =>
      [e.name, e.platform, e.storeUrl, e.workspaceName].some((v) => v.toLowerCase().includes(q)),
    );
  }, [ecommerce, search]);

  const safeConnPage = clampPage(connPage, filteredConnectors.length, connPageSize);
  const visibleConnectors = React.useMemo(
    () => pageSlice(filteredConnectors, safeConnPage, connPageSize),
    [filteredConnectors, safeConnPage, connPageSize],
  );

  const safeEcomPage = clampPage(ecomPage, filteredEcom.length, ecomPageSize);
  const visibleEcom = React.useMemo(
    () => pageSlice(filteredEcom, safeEcomPage, ecomPageSize),
    [filteredEcom, safeEcomPage, ecomPageSize],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setConnPage(1);
            setEcomPage(1);
          }}
          placeholder="Search marketplace apps or connected stores..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setConnPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[190px]">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories ({connectors.length})</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="pro-section-title flex items-center gap-2 text-[16px]">
            <Package
              width={18}
              height={18}
              className="text-muted-foreground shrink-0"
              aria-hidden
            />
            <span>Platform Marketplace Connectors ({filteredConnectors.length})</span>
          </h3>
        </div>

        {filteredConnectors.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-base text-muted-foreground">
              No marketplace connectors registered yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {visibleConnectors.map((c) => {
              const iconTone: IconBadgeTone =
                c.status === "available"
                  ? "emerald"
                  : c.status === "beta"
                    ? "blue"
                    : c.status === "coming_soon"
                      ? "amber"
                      : "neutral";
              return (
                <Card key={c.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <IconBadge tone={iconTone} size={40}>
                        <Package width={18} height={18} aria-hidden />
                      </IconBadge>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{c.name}</span>
                          <Badge variant={statusBadgeVariant(c.status)} dot>
                            {c.status}
                          </Badge>
                          <Badge variant="neutral">{c.category}</Badge>
                          {c.featured && (
                            <Badge variant="brand" dot>
                              Featured
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{c.tagline}</p>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                          <span>Slug: {c.slug}</span>
                          {c.vendor && <span>Vendor: {c.vendor}</span>}
                          <span className="tabular-nums">v{c.version}</span>
                          <span className="tabular-nums">{c.installCount} installs</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>Featured</span>
                        <Switch
                          checked={c.featured}
                          disabled={isPending}
                          onCheckedChange={(checked) =>
                            onUpdateConnector({ id: c.id, featured: checked })
                          }
                          aria-label={`Toggle featured for ${c.name}`}
                        />
                      </div>
                      <Select
                        value={c.status}
                        disabled={isPending}
                        onValueChange={(val) =>
                          onUpdateConnector({
                            id: c.id,
                            status: val as "available" | "beta" | "coming_soon" | "disabled",
                          })
                        }
                      >
                        <SelectTrigger className="h-9 w-[140px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="available">Available</SelectItem>
                          <SelectItem value="beta">Beta</SelectItem>
                          <SelectItem value="coming_soon">Coming soon</SelectItem>
                          <SelectItem value="disabled">Disabled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            <div className="pt-2 border-t border-[var(--hairline)]">
              <ProPagination
                page={safeConnPage}
                pageSize={connPageSize}
                total={filteredConnectors.length}
                onPage={setConnPage}
                onPageSize={(n) => {
                  setConnPageSize(n);
                  setConnPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="connectors"
              />
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="pro-section-title flex items-center gap-2 text-[16px]">
          <ShoppingBag
            width={18}
            height={18}
            className="text-muted-foreground shrink-0"
            aria-hidden
          />
          <span>Tenant E-Commerce Store Connections ({filteredEcom.length})</span>
        </h3>

        {filteredEcom.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-base text-muted-foreground">
              No e-commerce stores connected across workspaces yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {visibleEcom.map((e) => {
              const active = e.status === "connected" || e.status === "syncing";
              const storeTone: IconBadgeTone = active
                ? "emerald"
                : e.lastError
                  ? "rose"
                  : "neutral";
              return (
                <Card key={e.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <IconBadge tone={storeTone} size={40}>
                        <ShoppingBag width={18} height={18} aria-hidden />
                      </IconBadge>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{e.name}</span>
                          <Badge variant={statusBadgeVariant(e.status)} dot>
                            {e.status}
                          </Badge>
                          <Badge variant="neutral" className="uppercase">
                            {e.platform}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span>{e.workspaceName}</span>
                          <span className="truncate">· {e.storeUrl}</span>
                          <span>· Last sync {whenLabel(e.lastSyncAt)}</span>
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-3 tabular-nums">
                          <span>{e.productsSynced} products</span>
                          <span>{e.ordersSynced} orders</span>
                          <span>{e.customersSynced} customers</span>
                        </div>
                        {e.lastError && (
                          <Surface
                            level={1}
                            className="rounded-[10px] px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300"
                          >
                            {e.lastError}
                          </Surface>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="light"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          onMutateEcommerce({
                            ids: [e.id],
                            action: active ? "suspend" : "enable",
                            label: e.name,
                          })
                        }
                      >
                        {active ? (
                          <>
                            <PowerOff width={14} height={14} className="h-3.5 w-3.5" aria-hidden />
                            <span>Disconnect</span>
                          </>
                        ) : (
                          <>
                            <Power width={14} height={14} className="h-3.5 w-3.5" aria-hidden />
                            <span>Enable</span>
                          </>
                        )}
                      </Button>
                      <Button
                        variant="light"
                        size="iconSM"
                        className="text-destructive hover:text-destructive"
                        disabled={isPending}
                        aria-label={`Delete ${e.name}`}
                        onClick={() =>
                          onMutateEcommerce({ ids: [e.id], action: "delete", label: e.name })
                        }
                      >
                        <Trash2 width={14} height={14} className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            <div className="pt-2 border-t border-[var(--hairline)]">
              <ProPagination
                page={safeEcomPage}
                pageSize={ecomPageSize}
                total={filteredEcom.length}
                onPage={setEcomPage}
                onPageSize={(n) => {
                  setEcomPageSize(n);
                  setEcomPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="stores"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function AccountInspectDialog({
  account,
  onClose,
}: {
  account: OmnichannelAccountItem | null;
  onClose: () => void;
}) {
  const { copiedKey, triggerCopy } = useCopiedKey();
  if (!account) return null;
  const entries = Object.entries(account.details).filter(([, v]) => v !== null && v !== "");
  return (
    <Dialog open={Boolean(account)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye
              width={16}
              height={16}
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden
            />
            <span className="truncate">{account.displayName}</span>
          </DialogTitle>
          <DialogDescription>
            {account.channelLabel} · Tenant {account.workspaceName} ({account.workspaceId})
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <Surface level={1} className="grid grid-cols-2 gap-2.5 rounded-[12px] p-3 text-xs">
            <div>
              <div className="text-muted-foreground">Status</div>
              <Badge variant={statusBadgeVariant(account.status)} className="mt-1" dot>
                {account.status}
              </Badge>
            </div>
            <div>
              <div className="text-muted-foreground">Connected</div>
              <div className="font-medium mt-1 text-foreground">
                {whenLabel(account.connectedAt)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Last verified</div>
              <div className="font-medium mt-1 text-foreground">
                {whenLabel(account.lastVerifiedAt)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Token expires</div>
              <div className="font-medium mt-1 text-foreground">
                {whenLabel(account.tokenExpiresAt)}
              </div>
            </div>
          </Surface>

          {account.statusReason && (
            <Surface
              level={1}
              className="rounded-[12px] border-rose-500/30 bg-rose-500/5 p-3 text-xs text-rose-700 dark:text-rose-300"
            >
              {account.statusReason}
            </Surface>
          )}

          {account.webhookPath && (
            <Surface
              level={1}
              className="flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-xs"
            >
              <span className="text-muted-foreground shrink-0">Webhook</span>
              <code
                className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground"
                title={account.webhookPath}
              >
                {account.webhookPath}
              </code>
              <CopyPathButton
                copied={copiedKey === `inspect:${account.id}`}
                onCopy={() => triggerCopy(`inspect:${account.id}`, account.webhookPath)}
                label={`Copy ${account.displayName} webhook URL`}
              />
            </Surface>
          )}

          {entries.length > 0 && (
            <Surface level={1} className="space-y-1.5 rounded-[12px] p-3 text-xs">
              {entries.map(([key, val]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground capitalize">
                    {key.replace(/([A-Z])/g, " $1").trim()}
                  </span>
                  <span className="font-mono text-right break-all text-foreground">
                    {String(val)}
                  </span>
                </div>
              ))}
            </Surface>
          )}
        </div>

        <DialogFooter>
          <Button variant="light" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type ConfirmChannelAction = {
  channel: ChannelKind;
  ids: string[];
  action: "suspend" | "enable" | "delete";
  label: string;
} | null;

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import { ProviderAvatar } from "@/components/integrations/provider-avatar";
import {
  useInstalledIntegrations,
  type InstalledIntegration,
  type InstalledStatus,
} from "@/lib/integrations/installed-store";
import { ConnectIntegrationDialog } from "@/components/integrations/connect-integration-dialog";
import { DisconnectIntegrationDialog } from "@/components/integrations/disconnect-integration-dialog";
import { WebhookConfigDialog } from "@/components/integrations/webhook-config-dialog";
import {
  PlugZap,
  Eye,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  Webhook,
} from "lucide-react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/integrations/installed")({
  component: InstalledPage,
  staticData: { breadcrumb: "Installed" },
  head: () => ({
    meta: [
      { title: "Installed Integrations" },
      {
        name: "description",
        content:
          "Manage active connections, sync status, and lifecycle for every installed integration.",
      },
    ],
  }),
});

const STATUS_FILTERS = ["All", "Active", "Disabled", "Needs attention"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function InstalledPage() {
  const { t } = useTranslation("features");
  const { items, hydrated, setStatus, markSynced } = useInstalledIntegrations();
  const formatZoned = useZonedDateFormatter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("All");
  const [reconnectId, setReconnectId] = useState<string | null>(null);
  const [disconnectId, setDisconnectId] = useState<string | null>(null);
  const [webhookId, setWebhookId] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById("integrations-toolbar-slot"));
  }, []);

  const rows = useMemo(() => {
    return items
      .map((i) => ({ i, p: ALL_PROVIDERS.find((p) => p.id === i.providerId) }))
      .filter((r): r is { i: InstalledIntegration; p: (typeof ALL_PROVIDERS)[number] } =>
        Boolean(r.p),
      )
      .filter((r) => {
        if (filter === "Active" && r.i.status !== "active") return false;
        if (filter === "Disabled" && r.i.status !== "disabled") return false;
        if (
          filter === "Needs attention" &&
          r.i.status !== "needs_reconnect" &&
          r.i.status !== "error"
        )
          return false;
        if (q.trim()) {
          const ql = q.trim().toLowerCase();
          return [r.p.name, r.p.vendor, r.p.category].some((s) => s.toLowerCase().includes(ql));
        }
        return true;
      });
  }, [items, filter, q]);

  const counts = useMemo(
    () => ({
      All: items.length,
      Active: items.filter((i) => i.status === "active").length,
      Disabled: items.filter((i) => i.status === "disabled").length,
      "Needs attention": items.filter((i) => i.status === "needs_reconnect" || i.status === "error")
        .length,
    }),
    [items],
  );

  if (!hydrated) {
    return (
      <div className="p-6 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16  rounded-[12px] bg-card border animate-pulse" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="py-12 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary grid place-items-center">
              <PlugZap className="h-5 w-5" />
            </div>
            <h2 className="text-md font-semibold">
              {t("installedPage.noIntegrationsInstalledYet")}
            </h2>
            <p className="text-base text-muted-foreground max-w-md">
              {t("installedPage.connectProvidersFromTheMarketplace")}
            </p>
            <Button asChild size="sm" className="rounded-full">
              <Link to="/integrations/marketplace">{t("installedPage.browseMarketplace")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const reconnectProvider = reconnectId
    ? (ALL_PROVIDERS.find((p) => p.id === reconnectId) ?? null)
    : null;
  const disconnectProvider = disconnectId
    ? (ALL_PROVIDERS.find((p) => p.id === disconnectId) ?? null)
    : null;
  const webhookProvider = webhookId
    ? (ALL_PROVIDERS.find((p) => p.id === webhookId) ?? null)
    : null;

  return (
    <div className="p-6 space-y-4 max-w-7xl w-full mx-auto">
      {/* Search + item count are portalled into the layout's tab row so
          the top bar stays one clean height across Marketplace & Installed. */}
      {slot &&
        createPortal(
          <>
            <span className="hidden whitespace-nowrap text-xs text-muted-foreground tabular-nums sm:inline">
              {rows.length} / {items.length}
            </span>
            <Select value={filter} onValueChange={(v) => setFilter(v as StatusFilter)}>
              <SelectTrigger className="h-9 w-auto rounded-full" aria-label="Status filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTERS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s} ({counts[s]})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ExpandableSearch
              value={q}
              onChange={setQ}
              placeholder={t("installedPage.searchInstalled")}
            />
          </>,
          slot,
        )}

      <Card>
        <CardContent className="p-0 divide-y divide-border">
          {rows.map(({ i, p }) => (
            <div key={i.providerId} className="flex items-center gap-3 px-4 py-3">
              <ProviderAvatar id={p.id} name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Link
                    to="/integrations/marketplace/$providerId"
                    params={{ providerId: p.id }}
                    className="text-base font-medium hover:text-primary truncate"
                  >
                    {p.name}
                  </Link>
                  <StatusPill status={i.status} />
                  {i.webhook?.enabled && (
                    <Badge variant="brand" className="gap-1">
                      <Webhook className="h-3 w-3" /> {t("installedPage.webhook")}
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {t("installedPage.installed", { category: p.category })}{" "}
                  {formatZoned(new Date(i.installedAt), { dateStyle: "medium" })}
                  {i.lastSyncAt && ` · Last sync ${timeAgo(i.lastSyncAt)}`}
                </div>
              </div>
              <div className="flex items-center gap-1">
                {i.status === "needs_reconnect" && (
                  <Button size="sm" variant="outline" onClick={() => setReconnectId(i.providerId)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> {t("installedPage.reconnect")}
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="iconSM"
                      variant="light"
                      className="rounded-full"
                      aria-label={`${p.name} actions`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem asChild>
                      <Link
                        to="/integrations/marketplace/$providerId"
                        params={{ providerId: p.id }}
                      >
                        <Eye className="h-4 w-4 mr-2" /> {t("installedPage.viewDetails")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setReconnectId(i.providerId)}>
                      <RefreshCw className="h-4 w-4 mr-2" /> {t("installedPage.reconnect")}
                    </DropdownMenuItem>
                    {i.status === "active" ? (
                      <DropdownMenuItem
                        onClick={async () => {
                          try {
                            await setStatus(i.providerId, "disabled");
                            toast.success(`${p.name} disabled`);
                          } catch (error) {
                            toast.error(
                              error instanceof Error
                                ? error.message
                                : "Could not disable integration",
                            );
                          }
                        }}
                      >
                        <PauseCircle className="h-4 w-4 mr-2" /> {t("installedPage.disable")}
                      </DropdownMenuItem>
                    ) : i.status === "disabled" ? (
                      <DropdownMenuItem
                        onClick={async () => {
                          try {
                            await setStatus(i.providerId, "active");
                            toast.success(`${p.name} enabled`);
                          } catch (error) {
                            toast.error(
                              error instanceof Error
                                ? error.message
                                : "Could not enable integration",
                            );
                          }
                        }}
                      >
                        <PlayCircle className="h-4 w-4 mr-2" /> {t("installedPage.enable")}
                      </DropdownMenuItem>
                    ) : null}
                    {i.providerId !== "google-workspace" && (
                      <DropdownMenuItem
                        onClick={() => {
                          markSynced(i.providerId);
                          toast.success(`${p.name} local metadata refreshed`);
                        }}
                      >
                        <RefreshCw className="h-4 w-4 mr-2" /> {t("installedPage.syncNow")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => setWebhookId(i.providerId)}>
                      <Webhook className="h-4 w-4 mr-2" />
                      {i.webhook ? "Manage webhook" : "Configure webhook"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDisconnectId(i.providerId)}
                    >
                      <Trash2 className="h-4 w-4 mr-2" /> {t("installedPage.disconnect")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="py-10 text-center text-base text-muted-foreground">
              {t("installedPage.noInstalledIntegrationsMatchYour")}
            </div>
          )}
        </CardContent>
      </Card>

      <ConnectIntegrationDialog
        provider={reconnectProvider}
        open={!!reconnectId}
        onOpenChange={(o) => !o && setReconnectId(null)}
        mode="reconnect"
      />
      <DisconnectIntegrationDialog
        provider={disconnectProvider}
        open={!!disconnectId}
        onOpenChange={(o) => !o && setDisconnectId(null)}
      />
      <WebhookConfigDialog
        provider={webhookProvider}
        open={!!webhookId}
        onOpenChange={(o) => !o && setWebhookId(null)}
      />
    </div>
  );
}

function StatusPill({ status }: { status: InstalledStatus }) {
  const map: Record<
    InstalledStatus,
    {
      label: string;
      variant: "success" | "neutral" | "warning" | "danger";
      Icon: typeof CheckCircle2;
    }
  > = {
    active: {
      label: "Active",
      variant: "success",
      Icon: CheckCircle2,
    },
    disabled: {
      label: "Disabled",
      variant: "neutral",
      Icon: PauseCircle,
    },
    needs_reconnect: {
      label: "Needs reconnect",
      variant: "warning",
      Icon: ShieldAlert,
    },
    error: {
      label: "Error",
      variant: "danger",
      Icon: ShieldAlert,
    },
  };
  const { label, variant, Icon } = map[status];
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" /> {label}
    </Badge>
  );
}

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

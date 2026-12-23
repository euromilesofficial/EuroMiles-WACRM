import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  Eye,
  Globe,
  KeyRound,
  Layers,
  MessageCircle,
  Power,
  PowerOff,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import {
  getOmnichannelAdminOverview,
  setMarketplaceConnectorState,
  setOmnichannelAccountState,
  type ChannelKind,
  type OmnichannelAccountItem,
} from "@/lib/admin/omnichannel.functions";
import { UnsupportedProvidersPanel } from "@/components/admin/unsupported-providers-panel";
import {
  AccountInspectDialog,
  ChannelMatrixTab,
  ConnectorsCommerceTab,
  KpiCard,
  OAuthEnvTab,
  STATUS_TONE,
  whenLabel,
  type ConfirmChannelAction,
} from "./omnichannel-subtabs";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type TabValue = "matrix" | "accounts" | "oauth" | "connectors" | "unsupported";
type StatusFilter = "all" | "active" | "attention" | "off";

const CHANNEL_FILTER_OPTIONS: Array<{ value: ChannelKind; label: string }> = [
  { value: "messenger", label: "Messenger" },
  { value: "instagram", label: "Instagram" },
  { value: "telegram", label: "Telegram" },
  { value: "viber", label: "Viber" },
  { value: "line", label: "LINE" },
  { value: "wechat", label: "WeChat" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "tiktok_dm", label: "TikTok DM" },
  { value: "widget", label: "WebChat Widgets" },
  { value: "social", label: "Social Channels" },
];

function matchesStatusFilter(item: OmnichannelAccountItem, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "active") return item.status === "connected" || item.status === "active";
  if (filter === "off") return item.status === "disconnected" || item.status === "suspended";
  return (
    Boolean(item.statusReason) ||
    item.status === "error" ||
    item.status === "expired" ||
    item.status === "reauth_required" ||
    item.status === "pending_webhook" ||
    item.status === "pending"
  );
}

export function OmnichannelHub() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getOmnichannelAdminOverview);
  const mutateAccountFn = useServerFn(setOmnichannelAccountState);
  const mutateConnectorFn = useServerFn(setMarketplaceConnectorState);

  const [tab, setTab] = React.useState<TabValue>("matrix");
  const [search, setSearch] = React.useState("");
  const [channelFilter, setChannelFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set());
  const [inspecting, setInspecting] = React.useState<OmnichannelAccountItem | null>(null);
  const [confirmSingle, setConfirmSingle] = React.useState<ConfirmChannelAction>(null);
  const [confirmBulk, setConfirmBulk] = React.useState<{
    action: "suspend" | "enable" | "delete";
    count: number;
  } | null>(null);

  const query = useQuery({
    queryKey: ["admin", "omnichannel-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "omnichannel-overview"] });

  const singleMutation = useMutation({
    mutationFn: (payload: {
      channel: ChannelKind;
      ids: string[];
      action: "suspend" | "enable" | "delete";
    }) => mutateAccountFn({ data: payload }),
    onSuccess: (_res, vars) => {
      const verb =
        vars.action === "delete" ? "Removed" : vars.action === "suspend" ? "Suspended" : "Enabled";
      toast.success(`${verb} ${vars.ids.length} item(s).`);
      setConfirmSingle(null);
      void invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Update failed"),
  });

  const bulkMutation = useMutation({
    mutationFn: async ({
      items,
      action,
    }: {
      items: OmnichannelAccountItem[];
      action: "suspend" | "enable" | "delete";
    }) => {
      const grouped = new Map<ChannelKind, string[]>();
      for (const item of items) {
        const arr = grouped.get(item.channel) ?? [];
        arr.push(item.id);
        grouped.set(item.channel, arr);
      }
      const results = await Promise.all(
        Array.from(grouped.entries()).map(([channel, ids]) =>
          mutateAccountFn({ data: { channel, ids, action } }),
        ),
      );
      return results.reduce((sum, r) => sum + (r?.affected ?? 0), 0);
    },
    onSuccess: (total, vars) => {
      const verb =
        vars.action === "delete" ? "Removed" : vars.action === "suspend" ? "Suspended" : "Enabled";
      toast.success(`${verb} ${total} selected account(s).`);
      setSelectedKeys(new Set());
      setConfirmBulk(null);
      void invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Bulk update failed"),
  });

  const connectorMutation = useMutation({
    mutationFn: (input: {
      id: string;
      status?: "available" | "beta" | "coming_soon" | "disabled";
      featured?: boolean;
    }) => mutateConnectorFn({ data: input }),
    onSuccess: () => {
      toast.success("Connector settings updated.");
      void invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Could not update connector"),
  });

  const accounts = query.data?.accounts ?? [];
  const rowKey = (item: OmnichannelAccountItem) => `${item.channel}:${item.id}`;

  const filteredAccounts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((item) => {
      if (channelFilter !== "all" && item.channel !== channelFilter) return false;
      if (!matchesStatusFilter(item, statusFilter)) return false;
      if (!q) return true;
      return [
        item.displayName,
        item.channelLabel,
        item.workspaceName,
        item.identifier ?? "",
        item.subProvider ?? "",
        item.statusReason ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [accounts, search, channelFilter, statusFilter]);

  const validKeySet = React.useMemo(() => new Set(accounts.map(rowKey)), [accounts]);
  React.useEffect(() => {
    setSelectedKeys((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const k of prev) {
        if (validKeySet.has(k)) next.add(k);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [validKeySet]);

  const safePage = clampPage(page, filteredAccounts.length, pageSize);
  const visibleAccounts = React.useMemo(
    () => pageSlice(filteredAccounts, safePage, pageSize),
    [filteredAccounts, safePage, pageSize],
  );

  const selectedItems = React.useMemo(
    () => accounts.filter((a) => selectedKeys.has(rowKey(a))),
    [accounts, selectedKeys],
  );

  const allOnPageSelected =
    visibleAccounts.length > 0 && visibleAccounts.every((a) => selectedKeys.has(rowKey(a)));

  function toggleSelectPage(checked: boolean) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const a of visibleAccounts) {
        if (checked) next.add(rowKey(a));
        else next.delete(rowKey(a));
      }
      return next;
    });
  }

  function toggleOne(item: OmnichannelAccountItem, checked: boolean) {
    const k = rowKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(k);
      else next.delete(k);
      return next;
    });
  }

  function handleJumpToChannel(channelKey: string) {
    setChannelFilter(channelKey);
    setStatusFilter("all");
    setSearch("");
    setPage(1);
    setTab("accounts");
  }

  const k = query.data?.kpis;
  const notices = query.data?.tableNotices ?? [];

  if (query.error) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="p-6 text-base">
          <div className="flex items-center gap-2 text-destructive font-medium">
            <AlertTriangle className="w-4 h-4" />
            Could not load platform channels & integrations overview
          </div>
          <p className="text-muted-foreground mt-1">{(query.error as Error).message}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => query.refetch()}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Connected channels"
          value={query.isLoading ? null : String(k?.connectedChannels ?? 0)}
          icon={MessageCircle}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${k?.totalAccounts ?? 0} total channel records`}
        />
        <KpiCard
          label="Widgets & social"
          value={query.isLoading ? null : String(k?.widgetsAndSocial ?? 0)}
          icon={Globe}
          tone="text-sky-600 dark:text-sky-400"
          hint="Live webchat widgets & social apps"
        />
        <KpiCard
          label="Needs attention"
          value={query.isLoading ? null : String(k?.attentionCount ?? 0)}
          icon={AlertTriangle}
          tone={
            (k?.attentionCount ?? 0) > 0
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground"
          }
          hint="Errors, expired tokens, or triage"
        />
        <KpiCard
          label="OAuth & connectors"
          value={
            query.isLoading
              ? null
              : `${k?.configuredOAuthModules ?? 0}/${k?.totalOAuthModules ?? 0}`
          }
          icon={KeyRound}
          hint={`${k?.activeConnectors ?? 0}/${k?.totalConnectors ?? 0} marketplace connectors active`}
        />
      </div>

      {!query.isLoading && notices.length > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-3.5 text-xs text-muted-foreground flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-medium text-foreground">Schema notice: </span>
              {notices.slice(0, 3).join(" · ")}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
        <TabsList className="h-10 flex-wrap">
          <TabsTrigger value="matrix">Channels Overview</TabsTrigger>
          <TabsTrigger value="accounts">Connected Accounts ({accounts.length})</TabsTrigger>
          <TabsTrigger value="oauth">OAuth &amp; Server Env</TabsTrigger>
          <TabsTrigger value="connectors">
            Connectors &amp; Commerce (
            {(query.data?.connectors.length ?? 0) + (query.data?.ecommerce.length ?? 0)})
          </TabsTrigger>
          <TabsTrigger value="unsupported">Unsupported Triage</TabsTrigger>
        </TabsList>

        <TabsContent value="matrix" className="mt-4">
          <ChannelMatrixTab
            matrix={query.data?.matrix ?? []}
            isLoading={query.isLoading}
            isFetching={query.isFetching}
            onRefresh={() => query.refetch()}
            onSelectChannel={handleJumpToChannel}
          />
        </TabsContent>

        <TabsContent value="accounts" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox
              value={search}
              onValueChange={(next) => {
                setSearch(next);
                setPage(1);
              }}
              placeholder="Search workspace, page, bot username, phone, email..."
              className="flex-1 min-w-[220px] [&_input]:!h-10"
            />
            <Select
              value={channelFilter}
              onValueChange={(v) => {
                setChannelFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[195px]">
                <SelectValue placeholder="All channels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels ({accounts.length})</SelectItem>
                {CHANNEL_FILTER_OPTIONS.map((opt) => {
                  const cnt = accounts.filter((a) => a.channel === opt.value).length;
                  return (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label} ({cnt})
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[165px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Connected / Active</SelectItem>
                <SelectItem value="attention">Needs attention</SelectItem>
                <SelectItem value="off">Suspended / Off</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
              aria-label="Refresh connected accounts"
            >
              <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>

          {!query.isLoading && filteredAccounts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hairline)] bg-muted/20 px-3 py-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none font-medium">
                <Checkbox
                  checked={allOnPageSelected}
                  onCheckedChange={(v) => toggleSelectPage(Boolean(v))}
                  aria-label="Select all accounts on this page"
                />
                <span>
                  {selectedItems.length > 0
                    ? `${selectedItems.length} selected across channels`
                    : `Select all on page (${visibleAccounts.length})`}
                </span>
              </label>

              {selectedItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmBulk({ action: "enable", count: selectedItems.length })
                    }
                  >
                    <Power className="w-3.5 h-3.5 mr-1.5" />
                    Enable ({selectedItems.length})
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmBulk({ action: "suspend", count: selectedItems.length })
                    }
                  >
                    <PowerOff className="w-3.5 h-3.5 mr-1.5" />
                    Suspend ({selectedItems.length})
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() =>
                      setConfirmBulk({ action: "delete", count: selectedItems.length })
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Remove ({selectedItems.length})
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedKeys(new Set())}
                    aria-label="Clear selection"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {query.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-24 w-full" />
              ))}
            </div>
          ) : visibleAccounts.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-base text-muted-foreground space-y-2">
                <Layers className="w-6 h-6 mx-auto text-muted-foreground/70" />
                <div>
                  {accounts.length === 0
                    ? "No Messenger, Instagram, Telegram, Viber, LINE, WeChat, Email, SMS, TikTok DM, Widget, or Social channels have been connected yet."
                    : "No accounts match the active search or filter."}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {visibleAccounts.map((item) => {
                const isActive = item.status === "connected" || item.status === "active";
                const checked = selectedKeys.has(rowKey(item));
                return (
                  <Card key={rowKey(item)}>
                    <CardContent className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <Checkbox
                            className="mt-1"
                            checked={checked}
                            onCheckedChange={(v) => toggleOne(item, Boolean(v))}
                            aria-label={`Select ${item.displayName}`}
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary" className="text-xs font-medium">
                                {item.channelLabel}
                              </Badge>
                              <span className="font-medium truncate">{item.displayName}</span>
                              <Badge
                                variant="outline"
                                className={STATUS_TONE[item.status] ?? STATUS_TONE.disconnected}
                              >
                                {item.status}
                              </Badge>
                              {item.subProvider && (
                                <span className="text-xs text-muted-foreground">
                                  {item.subProvider}
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2.5 gap-y-1">
                              <span className="font-medium text-foreground/80">
                                {item.workspaceName}
                              </span>
                              {item.identifier && <span>· {item.identifier}</span>}
                              <span>· Connected {whenLabel(item.connectedAt)}</span>
                              {item.lastVerifiedAt && (
                                <span>· Verified {whenLabel(item.lastVerifiedAt)}</span>
                              )}
                              {item.tokenExpiresAt && (
                                <span>· Token expires {whenLabel(item.tokenExpiresAt)}</span>
                              )}
                            </div>

                            {item.statusReason && (
                              <div className="text-xs text-rose-600 dark:text-rose-400">
                                {item.statusReason}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button variant="outline" size="sm" onClick={() => setInspecting(item)}>
                            <Eye className="w-3.5 h-3.5 mr-1.5" />
                            Details
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirmSingle({
                                channel: item.channel,
                                ids: [item.id],
                                action: isActive ? "suspend" : "enable",
                                label: item.displayName,
                              })
                            }
                          >
                            {isActive ? (
                              <>
                                <PowerOff className="w-3.5 h-3.5 mr-1.5" />
                                Suspend
                              </>
                            ) : (
                              <>
                                <Power className="w-3.5 h-3.5 mr-1.5" />
                                Enable
                              </>
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            aria-label={`Remove ${item.displayName}`}
                            onClick={() =>
                              setConfirmSingle({
                                channel: item.channel,
                                ids: [item.id],
                                action: "delete",
                                label: item.displayName,
                              })
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={filteredAccounts.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="accounts"
                />
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="oauth" className="mt-4">
          <OAuthEnvTab envReadiness={query.data?.envReadiness ?? []} isLoading={query.isLoading} />
        </TabsContent>

        <TabsContent value="connectors" className="mt-4">
          <ConnectorsCommerceTab
            connectors={query.data?.connectors ?? []}
            ecommerce={query.data?.ecommerce ?? []}
            isPending={connectorMutation.isPending || singleMutation.isPending}
            onUpdateConnector={(input) => connectorMutation.mutate(input)}
            onMutateEcommerce={({ ids, action, label }) =>
              setConfirmSingle({ channel: "ecommerce", ids, action, label })
            }
          />
        </TabsContent>

        <TabsContent value="unsupported" className="mt-4">
          <UnsupportedProvidersPanel />
        </TabsContent>
      </Tabs>

      <AccountInspectDialog account={inspecting} onClose={() => setInspecting(null)} />

      <AlertDialog
        open={Boolean(confirmSingle)}
        onOpenChange={(open) => !open && setConfirmSingle(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmSingle?.action === "delete"
                ? `Remove ${confirmSingle.label}?`
                : confirmSingle?.action === "suspend"
                  ? `Suspend ${confirmSingle.label}?`
                  : `Enable ${confirmSingle?.label ?? ""}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmSingle?.action === "delete"
                ? "This deletes the connected channel configuration from the workspace. Reconnecting will require the tenant admin to re-authorize it."
                : confirmSingle?.action === "suspend"
                  ? "This disconnects/pauses routing and delivery on this channel for the tenant until re-enabled."
                  : "This restores connected status on this channel for the tenant."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={singleMutation.isPending}
              className={
                confirmSingle?.action === "delete"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={() => {
                if (!confirmSingle) return;
                singleMutation.mutate({
                  channel: confirmSingle.channel,
                  ids: confirmSingle.ids,
                  action: confirmSingle.action,
                });
              }}
            >
              {singleMutation.isPending
                ? "Applying..."
                : confirmSingle?.action === "delete"
                  ? "Remove"
                  : confirmSingle?.action === "suspend"
                    ? "Suspend"
                    : "Enable"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(confirmBulk)}
        onOpenChange={(open) => !open && setConfirmBulk(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmBulk?.action === "delete"
                ? `Remove ${confirmBulk.count} selected account(s)?`
                : confirmBulk?.action === "suspend"
                  ? `Suspend ${confirmBulk.count} selected account(s)?`
                  : `Enable ${confirmBulk?.count ?? 0} selected account(s)?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This applies across all selected tenants and channel types immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkMutation.isPending}
              className={
                confirmBulk?.action === "delete"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={() => {
                if (!confirmBulk || selectedItems.length === 0) return;
                bulkMutation.mutate({ items: selectedItems, action: confirmBulk.action });
              }}
            >
              {bulkMutation.isPending ? "Applying..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

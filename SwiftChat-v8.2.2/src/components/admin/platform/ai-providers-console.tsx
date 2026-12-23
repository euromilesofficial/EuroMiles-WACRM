/**
 * Super Admin — AI provider registry.
 *
 * Cross-tenant inventory of configured AI providers, their models, health
 * probe state, and 30-day usage/cost. Credentials are never returned by the
 * server — only whether an API key is configured.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Cpu,
  DollarSign,
  KeyRound,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Plus,
  Pencil,
  PlayCircle,
  Power,
  PowerOff,
  Trash2,
  DownloadCloud,
  Loader2,
  X,
} from "lucide-react";

import {
  getAiProviderRegistry,
  setAiProviderState,
  type AiProviderStateInput,
} from "@/lib/admin/platform-modules.functions";
import {
  bulkDeletePlatformAiProviders,
  bulkSetPlatformAiProvidersEnabled,
  deletePlatformAiProvider,
  syncPlatformProviderModels,
  testPlatformAiProvider,
  type ProviderTestResult,
} from "@/lib/admin/ai-providers.functions";
import { ProviderEditorDialog, emptyDraft, type ProviderDraft } from "./provider-editor-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { SearchBox } from "@/shared/components/search-box";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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
import { useTranslation } from "react-i18next";

const registryQueryKey = ["admin", "ai-providers"] as const;

function usd(n: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);
}

function compact(n: number) {
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(
    n,
  );
}

function healthTone(status: string | undefined) {
  if (!status) return "bg-muted text-muted-foreground border-[var(--hairline)]";
  if (status === "healthy" || status === "ok")
    return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
  if (status === "degraded")
    return "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20";
  return "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20";
}

function chunkIds<T>(items: T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function AiProvidersConsole() {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const fetchRegistry = useServerFn(getAiProviderRegistry);
  const setState = useServerFn(setAiProviderState);

  const [search, setSearch] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = React.useState(false);
  const [bulkAction, setBulkAction] = React.useState<"enable" | "disable" | "delete" | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [providerToDelete, setProviderToDelete] = React.useState<{
    id: string;
    name: string;
  } | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: registryQueryKey,
    queryFn: () => fetchRegistry(),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const toggle = useMutation({
    mutationFn: (input: AiProviderStateInput) => setState({ data: input }),
    onMutate: (input) => setBusyId(input.id),
    onSuccess: () => {
      toast.success(t("aiProvidersConsole.toastProviderUpdated"));
      qc.invalidateQueries({ queryKey: ["admin", "ai-providers"] });
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setBusyId(null),
  });

  // ---- Editor dialog ----------------------------------------------------
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<ProviderDraft | null>(null);

  // ---- Test / sync / delete --------------------------------------------
  const runTest = useServerFn(testPlatformAiProvider);
  const runSync = useServerFn(syncPlatformProviderModels);
  const runDelete = useServerFn(deletePlatformAiProvider);
  const runBulkEnable = useServerFn(bulkSetPlatformAiProvidersEnabled);
  const runBulkDelete = useServerFn(bulkDeletePlatformAiProviders);
  const [actionId, setActionId] = React.useState<string | null>(null);
  const [testResults, setTestResults] = React.useState<Record<string, ProviderTestResult>>({});

  async function handleTest(id: string) {
    setActionId(id);
    try {
      const res = await runTest({ data: { providerId: id } });
      setTestResults((prev) => ({ ...prev, [id]: res }));
      if (res.ok) toast.success(`Provider replied in ${res.latencyMs}ms`);
      else toast.error(res.error ?? "Provider test failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Provider test failed");
    } finally {
      setActionId(null);
    }
  }

  async function handleSync(id: string) {
    setActionId(id);
    try {
      const res = await runSync({ data: { providerId: id } });
      const parts: string[] = [];
      if (res.added > 0) parts.push(`+${res.added} added`);
      if (res.updated > 0) parts.push(`${res.updated} updated`);
      if (res.removed > 0) parts.push(`-${res.removed} removed`);
      toast.success(
        parts.length > 0
          ? `Synced ${res.total} model${res.total === 1 ? "" : "s"} (${res.source} · ${parts.join(", ")})`
          : `Model catalog already up to date (${res.total} from ${res.source})`,
      );
      qc.invalidateQueries({ queryKey: ["admin", "ai-providers"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Model sync failed");
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete() {
    if (!providerToDelete || actionId) return;
    const { id } = providerToDelete;
    setActionId(id);
    try {
      const result = await runDelete({ data: { id } });
      if (result?.ok !== true) {
        throw new Error("The server did not confirm deletion. Please sign in again and retry.");
      }
      // Discard any request that began before deletion. Only show success after
      // a new server registry confirms the provider is actually absent.
      await qc.cancelQueries({ queryKey: registryQueryKey });
      const registry = await fetchRegistry();
      qc.setQueryData(registryQueryKey, registry);
      if (registry.providers.some((provider) => provider.id === id)) {
        throw new Error("Provider is still in the database. Deletion was not confirmed.");
      }
      setProviderToDelete(null);
      toast.success(t("aiProvidersConsole.toastProviderDeleted"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setActionId(null);
    }
  }

  const providers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.providers ?? []).filter((p) => {
      if (kind !== "all" && p.kind !== kind) return false;
      if (!q) return true;
      return [p.name, p.kind, p.workspace_name, p.base_url ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [data?.providers, search, kind]);

  const validIdSet = React.useMemo(
    () => new Set((data?.providers ?? []).map((p) => p.id)),
    [data?.providers],
  );
  React.useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIdSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [validIdSet]);

  const safePage = clampPage(page, providers.length, pageSize);
  const visibleProviders = React.useMemo(
    () => pageSlice(providers, safePage, pageSize),
    [providers, safePage, pageSize],
  );
  const selectedList = React.useMemo(
    () => [...selectedIds].filter((id) => validIdSet.has(id)),
    [selectedIds, validIdSet],
  );
  const pageSelectedCount = visibleProviders.filter((p) => selectedIds.has(p.id)).length;
  const allPageSelected =
    visibleProviders.length > 0 && pageSelectedCount === visibleProviders.length;
  const somePageSelected = pageSelectedCount > 0 && !allPageSelected;
  const allFilteredSelected = providers.length > 0 && providers.every((p) => selectedIds.has(p.id));

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage(checked: boolean | "indeterminate") {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked === true) {
        for (const p of visibleProviders) next.add(p.id);
      } else {
        for (const p of visibleProviders) next.delete(p.id);
      }
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const p of providers) next.add(p.id);
      return next;
    });
  }

  async function handleBulkToggle(enabled: boolean) {
    if (selectedList.length === 0 || bulkAction) return;
    setBulkAction(enabled ? "enable" : "disable");
    try {
      let updated = 0;
      for (const chunk of chunkIds(selectedList)) {
        const res = await runBulkEnable({ data: { ids: chunk, enabled } });
        updated += res.count;
      }
      await qc.invalidateQueries({ queryKey: registryQueryKey });
      setSelectedIds(new Set());
      toast.success(
        `${enabled ? "Enabled" : "Disabled"} ${updated} provider${updated === 1 ? "" : "s"}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Bulk update failed");
    } finally {
      setBulkAction(null);
    }
  }

  async function handleBulkDelete() {
    if (selectedList.length === 0 || bulkAction) return;
    setBulkAction("delete");
    try {
      let deleted = 0;
      for (const chunk of chunkIds(selectedList)) {
        const res = await runBulkDelete({ data: { ids: chunk } });
        deleted += res.count;
      }
      await qc.cancelQueries({ queryKey: registryQueryKey });
      const registry = await fetchRegistry();
      qc.setQueryData(registryQueryKey, registry);
      setConfirmBulkDelete(false);
      setSelectedIds(new Set());
      toast.success(`Deleted ${deleted} provider${deleted === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Bulk delete failed");
    } finally {
      setBulkAction(null);
    }
  }

  if (error) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="p-6 text-base">
          <div className="flex items-center gap-2 text-destructive font-medium">
            <AlertTriangle className="w-4 h-4" /> {t("aiProvidersConsole.couldNotLoadTheAi")}
          </div>
          <p className="text-muted-foreground mt-1">{(error as Error).message}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> {t("aiProvidersConsole.retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const k = data?.kpis;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t("aiProvidersConsole.configuredProviders")}
          value={isLoading ? null : String(k?.total ?? 0)}
          icon={Sparkles}
          hint={`${k?.enabled ?? 0} enabled · ${k?.models ?? 0} models`}
        />
        <Kpi
          label={t("aiProvidersConsole.requests30Days")}
          value={isLoading ? null : compact(k?.usage30d.requests ?? 0)}
          icon={Activity}
          hint={`${compact(k?.usage30d.tokens ?? 0)} tokens`}
        />
        <Kpi
          label={t("aiProvidersConsole.spend30Days")}
          value={isLoading ? null : usd(k?.usage30d.costUsd ?? 0)}
          icon={DollarSign}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${compact(k?.usage30d.errors ?? 0)} errors`}
        />
        <Kpi
          label={t("aiProvidersConsole.needsAttention")}
          value={isLoading ? null : String((k?.unhealthy ?? 0) + (k?.missingKey ?? 0))}
          icon={AlertTriangle}
          tone="text-amber-600 dark:text-amber-400"
          hint={`${k?.unhealthy ?? 0} unhealthy · ${k?.missingKey ?? 0} missing key`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder={t("aiProvidersConsole.searchProviderKindOrWorkspace")}
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={kind}
          onValueChange={(next) => {
            setKind(next);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[195px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("aiProvidersConsole.allProviderKinds")}</SelectItem>
            {(k?.kinds ?? []).map((x) => (
              <SelectItem key={x.kind} value={x.kind}>
                {x.kind} ({x.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("aiProvidersConsole.refresh")}
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
        <Button
          className="h-10"
          onClick={() => {
            setDraft({ ...emptyDraft });
            setEditorOpen(true);
          }}
        >
          <Plus className="w-4 h-4 mr-1.5" /> {t("aiProvidersConsole.addProvider")}
        </Button>
      </div>

      {!isLoading && providers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-control h-14 border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
              <Checkbox
                checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
                onCheckedChange={togglePage}
                aria-label="Select providers on current page"
              />
              <span>
                {selectedList.length > 0
                  ? `${selectedList.length} selected`
                  : `Select page (${visibleProviders.length})`}
              </span>
            </label>
            {providers.length > visibleProviders.length && !allFilteredSelected && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
                onClick={selectAllFiltered}
              >
                Select all {providers.length} matching
              </Button>
            )}
            {selectedList.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                disabled={bulkAction !== null}
                onClick={() => setSelectedIds(new Set())}
              >
                <X className="w-3.5 h-3.5 mr-1" />
                Clear
              </Button>
            )}
          </div>

          {selectedList.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkAction !== null}
                onClick={() => void handleBulkToggle(true)}
              >
                {bulkAction === "enable" ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Power className="w-3.5 h-3.5 mr-1.5" />
                )}
                Enable selected
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkAction !== null}
                onClick={() => void handleBulkToggle(false)}
              >
                {bulkAction === "disable" ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <PowerOff className="w-3.5 h-3.5 mr-1.5" />
                )}
                Disable selected
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={bulkAction !== null}
                onClick={() => setConfirmBulkDelete(true)}
              >
                {bulkAction === "delete" ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                Delete selected ({selectedList.length})
              </Button>
            </div>
          )}
        </div>
      )}

      <ProviderEditorDialog open={editorOpen} onOpenChange={setEditorOpen} draft={draft} />
      <AlertDialog
        open={providerToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !actionId) setProviderToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("aiProvidersConsole.delete", { name: providerToDelete?.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("aiProvidersConsole.thisWillPermanentlyDeleteThe")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionId !== null}>
              {t("aiProvidersConsole.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={actionId !== null}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {actionId === providerToDelete?.id && <Loader2 className="animate-spin" />}
              {t("aiProvidersConsole.deleteProvider")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmBulkDelete}
        onOpenChange={(open) => {
          if (!open && !bulkAction) setConfirmBulkDelete(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedList.length} AI provider{selectedList.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the selected providers, their synced models, and health
              history from the database. Workspaces without another configured provider may require
              an AI provider to run chat completions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkAction !== null}>
              {t("aiProvidersConsole.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={bulkAction !== null}
              onClick={(event) => {
                event.preventDefault();
                void handleBulkDelete();
              }}
            >
              {bulkAction === "delete" && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Delete {selectedList.length} provider{selectedList.length === 1 ? "" : "s"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="space-y-3">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}

        {!isLoading && providers.length === 0 && (
          <Card>
            <CardContent className="p-10 text-center text-base text-muted-foreground">
              {data?.providers?.length
                ? "No providers match the current filters."
                : "No AI providers have been configured by any tenant yet."}
            </CardContent>
          </Card>
        )}

        {visibleProviders.map((p) => {
          const needsKey =
            !p.has_api_key && p.kind !== "ollama" && p.kind !== "lmstudio" && p.kind !== "lovable";
          const isSelected = selectedIds.has(p.id);
          return (
            <Card
              key={p.id}
              className={`transition-colors ${
                isSelected
                  ? "border-[var(--brand-primary)]/45 bg-[var(--brand-soft)]/25"
                  : p.enabled
                    ? ""
                    : "border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border/55"
              }`}
            >
              <CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleOne(p.id)}
                      aria-label={`Select ${p.name} (${p.workspace_name})`}
                      className="mt-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Cpu className="w-5 h-5 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{p.name}</span>
                        <Badge variant="secondary" className="text-xs">
                          {p.kind}
                        </Badge>
                        {p.is_default && (
                          <Badge variant="outline" className="text-xs">
                            {t("aiProvidersConsole.default")}
                          </Badge>
                        )}
                        {!p.enabled && (
                          <Badge variant="outline" className="text-xs text-muted-foreground">
                            Disabled
                          </Badge>
                        )}
                        <Badge variant="outline" className={healthTone(p.health?.status)}>
                          {p.health?.status ?? "unprobed"}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 space-x-2">
                        <span>{p.workspace_name}</span>
                        <span>{t("aiProvidersConsole.priority", { priority: p.priority })}</span>
                        {p.base_url && <span className="break-all">· {p.base_url}</span>}
                        {p.health?.latency_ms != null && (
                          <span>
                            {t("aiProvidersConsole.ms", { latency_ms: p.health.latency_ms })}
                          </span>
                        )}
                      </div>
                      {p.health?.last_error && (
                        <div className="text-xs text-rose-600 dark:text-rose-400 mt-1 truncate max-w-xl">
                          {p.health.last_error}
                          {p.health.consecutive_failures > 0 &&
                            ` (${p.health.consecutive_failures} consecutive failures)`}
                        </div>
                      )}
                      {needsKey && (
                        <div className="text-xs text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                          <KeyRound className="w-3.5 h-3.5" />{" "}
                          {t("aiProvidersConsole.noApiKeyConfiguredRequests")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs inline-flex items-center gap-1 ${p.has_api_key ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
                    >
                      {p.has_api_key ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <KeyRound className="w-3.5 h-3.5" />
                      )}
                      {t("aiProvidersConsole.key")}
                    </span>
                    <Switch
                      checked={p.enabled}
                      disabled={busyId === p.id || bulkAction !== null}
                      onCheckedChange={(v) => toggle.mutate({ id: p.id, enabled: v })}
                      aria-label={`${p.enabled ? "Disable" : "Enable"} ${p.name}`}
                    />
                  </div>
                </div>

                <div className="mt-3 pl-7">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {t("aiProvidersConsole.model", { length: p.models.length })}
                      {p.models.length === 1 ? "" : "s"}
                    </span>
                    <span>
                      {compact(p.usage30d.requests)} {t("aiProvidersConsole.requests30d")}
                    </span>
                    <span>
                      {compact(p.usage30d.tokens)} {t("aiProvidersConsole.tokens")}
                    </span>
                    <span>{usd(p.usage30d.costUsd)}</span>
                    {p.usage30d.errors > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        {t("aiProvidersConsole.errors", { errors: p.usage30d.errors })}
                      </span>
                    )}
                  </div>

                  {p.models.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.models.slice(0, 8).map((m) => (
                        <Badge
                          key={m.id}
                          variant="outline"
                          className={`text-xs font-mono ${m.enabled ? "" : "opacity-50 line-through"}`}
                        >
                          {m.display_name || m.model_id}
                          {m.is_default ? " ★" : ""}
                        </Badge>
                      ))}
                      {p.models.length > 8 && (
                        <Badge variant="outline" className="text-xs">
                          +{p.models.length - 8} {t("aiProvidersConsole.more")}
                        </Badge>
                      )}
                    </div>
                  )}

                  {p.models.length === 0 && (
                    <div className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                      {t("aiProvidersConsole.noModelsSyncedTheApp")}
                    </div>
                  )}

                  {testResults[p.id] && (
                    <div
                      className={`mt-2 text-xs rounded-control border px-2 py-1.5 ${
                        testResults[p.id].ok
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                      }`}
                    >
                      {testResults[p.id].ok
                        ? `Live test passed · ${testResults[p.id].model} · ${testResults[p.id].latencyMs}ms · “${testResults[p.id].reply}”`
                        : `Live test failed · ${testResults[p.id].error}`}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionId === p.id || bulkAction !== null}
                      onClick={() => handleTest(p.id)}
                    >
                      {actionId === p.id ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      {t("aiProvidersConsole.test")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionId === p.id || bulkAction !== null}
                      onClick={() => handleSync(p.id)}
                    >
                      <DownloadCloud className="w-3.5 h-3.5 mr-1.5" />{" "}
                      {t("aiProvidersConsole.syncModels")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={bulkAction !== null}
                      onClick={() => {
                        setDraft({
                          id: p.id,
                          workspaceId: p.workspace_id,
                          kind: p.kind,
                          name: p.name,
                          baseUrl: p.base_url ?? "",
                          apiKeySecretName: p.api_key_secret_name ?? "",
                          organizationId: p.organization_id ?? "",
                          enabled: p.enabled,
                          isDefault: p.is_default,
                          priority: p.priority,
                        });
                        setEditorOpen(true);
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1.5" /> {t("aiProvidersConsole.configure")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      disabled={actionId === p.id || bulkAction !== null}
                      onClick={() => setProviderToDelete({ id: p.id, name: p.name })}
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1.5" /> {t("aiProvidersConsole.delete2")}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {!isLoading && providers.length > 0 && (
        <div className="pt-2 border-t border-[var(--hairline)]">
          <ProPagination
            page={safePage}
            pageSize={pageSize}
            total={providers.length}
            onPage={setPage}
            onPageSize={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizes={[10, 25, 50]}
            itemLabel="providers"
          />
        </div>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: string | null;
  icon: React.ComponentType<{ className?: string }>;
  tone?: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Icon className={`w-4 h-4 ${tone ?? "text-muted-foreground"}`} />
        </div>
        {value === null ? (
          <Skeleton className="h-7 w-20 mt-2" />
        ) : (
          <div className="text-2xl font-semibold mt-1 ">{value}</div>
        )}
        {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
      </CardContent>
    </Card>
  );
}

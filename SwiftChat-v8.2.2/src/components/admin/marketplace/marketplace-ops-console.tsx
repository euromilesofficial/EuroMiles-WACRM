import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  decidePluginPayment,
  listMarketplacePluginPayments,
} from "@/lib/marketplace/plugin-checkout.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  bulkModerateEntities,
  getMarketplaceAnalytics,
  getModerationQueue,
  moderateEntity,
  moderateReview,
  runSecurityScan,
  listSecurityScans,
  runCompatibilityCheck,
  listCompatChecks,
  getModerationLog,
} from "@/lib/plugins/marketplace-ops.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RichTextarea } from "@/shared/components/rich-textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Archive,
  BadgeCheck,
  CheckCircle2,
  Download,
  DollarSign,
  ExternalLink,
  Eye,
  Loader2,
  MoreHorizontal,
  Package,
  Palette,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";

type ModerationAction =
  "approve" | "reject" | "takedown" | "feature" | "unfeature" | "verify" | "unverify";

type PluginCatalogRow = {
  id: string;
  name: string;
  slug: string;
  publisher_name?: string | null;
  status: string;
  category: string;
  pricing_model: string;
  price_cents?: number | null;
  currency?: string | null;
  install_count?: number | null;
  rating_avg?: number | null;
  rating_count?: number | null;
  is_public?: boolean;
  is_featured?: boolean;
  is_verified?: boolean;
  tagline?: string | null;
  description?: string | null;
  rejection_reason?: string | null;
  repo_url?: string | null;
  homepage_url?: string | null;
  moderated_at?: string | null;
  created_at?: string;
};

type ThemeCatalogRow = {
  id: string;
  name: string;
  slug: string;
  publisher_name?: string | null;
  status: string;
  is_public?: boolean;
  is_featured?: boolean;
  is_verified?: boolean;
  install_count?: number | null;
  description?: string | null;
  preview_url?: string | null;
  rejection_reason?: string | null;
  moderated_at?: string | null;
  created_at?: string;
};

type PluginSummaryRow = {
  id: string;
  name: string;
  install_count?: number | null;
  rating_avg?: number | null;
  rating_count?: number | null;
  status?: string;
};

type ThemeSummaryRow = {
  id: string;
  name: string;
  install_count?: number | null;
  status: string;
};

type ReviewRow = {
  id: string;
  plugin_id: string;
  rating: number;
  title?: string | null;
  body?: string | null;
  reviewer_id?: string | null;
  created_at?: string | null;
  plugins?: { name: string; slug?: string } | null;
};

type ScanIssue = {
  code?: string;
  severity?: string;
  message?: string;
};

type SecurityScanRow = {
  id: string;
  plugin_id: string;
  version_id?: string | null;
  status: string;
  severity?: string | null;
  score?: number | null;
  scanner?: string | null;
  scanned_at: string;
  issues?: ScanIssue[] | null;
  plugins?: { name: string; slug?: string } | null;
};

type CompatCheckRow = {
  id: string;
  plugin_id: string;
  target_platform: string;
  target_version?: string | null;
  status: string;
  results?: Record<string, unknown> | null;
  checked_at: string;
  plugins?: { name: string; slug?: string } | null;
};

type ModerationLogRow = {
  id: string;
  created_at: string;
  entity_type: string;
  entity_id: string;
  action: string;
  reason?: string | null;
  moderator_id: string;
};

type MarketplacePaymentRow = {
  id: string;
  plugin_id?: string;
  license_id?: string | null;
  amount_cents: number;
  fee_cents?: number;
  net_cents?: number;
  currency: string;
  gateway: string | null;
  gateway_reference: string | null;
  status: string;
  purchased_at: string;
  refunded_at?: string | null;
  metadata?: { seats?: number; pricing_model?: string; plugin_name?: string } | null;
  plugins: { name: string; slug?: string } | null;
  workspaces: { name: string } | null;
};

function KPI({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="uppercase text-[11px] text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <Icon className="h-8 w-8 text-muted-foreground/40" />
        </div>
      </CardContent>
    </Card>
  );
}

function OpsToolbar({
  search,
  onSearch,
  placeholder,
  isFetching,
  onRefresh,
  filters,
  actions,
}: {
  search: string;
  onSearch: (next: string) => void;
  placeholder: string;
  isFetching?: boolean;
  onRefresh: () => void;
  filters?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <SearchBox
        value={search}
        onValueChange={onSearch}
        placeholder={placeholder}
        className="flex-1 min-w-[220px] [&_input]:!h-10"
      />
      {filters}
      <Button
        variant="outline"
        size="icon"
        className="h-10 w-10 shrink-0"
        onClick={onRefresh}
        disabled={isFetching}
        aria-label="Refresh"
      >
        <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
      </Button>
      {actions}
    </div>
  );
}

function BulkModerationBar({
  total,
  pageCount,
  selectedIds,
  allPageSelected,
  somePageSelected,
  onTogglePage,
  onClear,
  disabled,
  onAction,
}: {
  total: number;
  pageCount: number;
  selectedIds: string[];
  allPageSelected: boolean;
  somePageSelected: boolean;
  onTogglePage: (checked: boolean | "indeterminate") => void;
  onClear: () => void;
  disabled?: boolean;
  onAction: (action: ModerationAction) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-control h-14 border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
          <Checkbox
            checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
            onCheckedChange={onTogglePage}
            aria-label="Select items on current page"
          />
          <span>
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : `Select page (${pageCount})`}
          </span>
        </label>
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            disabled={disabled}
            onClick={onClear}
          >
            <X className="h-3.5 w-3.5 mr-1" />
            Clear
          </Button>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => onAction("approve")}
            className="gap-1.5"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Approve ({selectedIds.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onAction("feature")}
            className="gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Feature
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onAction("takedown")}
            className="gap-1.5"
          >
            <Archive className="h-3.5 w-3.5" />
            Suspend
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onAction("reject")}
            className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
          >
            <XCircle className="h-3.5 w-3.5" />
            Reject
          </Button>
        </div>
      )}
    </div>
  );
}

function usePagedList<T>(items: readonly T[], defaultSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultSize);
  const safePage = clampPage(page, items.length, pageSize);
  const rows = useMemo(
    () => pageSlice([...items], safePage, pageSize),
    [items, safePage, pageSize],
  );
  return {
    rows,
    page: safePage,
    pageSize,
    total: items.length,
    setPage,
    setPageSize: (next: number) => {
      setPageSize(next);
      setPage(1);
    },
    reset: () => setPage(1),
  };
}

function statusPillTone(status: string | null | undefined) {
  if (
    status === "passed" ||
    status === "approved" ||
    status === "published" ||
    status === "approve" ||
    status === "paid" ||
    status === "succeeded" ||
    status === "completed" ||
    status === "clean"
  ) {
    return "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  }
  if (
    status === "pending_review" ||
    status === "pending" ||
    status === "submitted" ||
    status === "warnings" ||
    status === "awaiting_payment"
  ) {
    return "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  }
  if (
    status === "failed" ||
    status === "rejected" ||
    status === "reject" ||
    status === "takedown" ||
    status === "suspended" ||
    status === "archived" ||
    status === "delete" ||
    status === "critical" ||
    status === "high"
  ) {
    return "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400";
  }
  return "";
}

function formatStatusLabel(status: string | null | undefined) {
  if (!status) return "—";
  return status.replace(/_/g, " ");
}

export function MarketplaceOpsConsole() {
  const { t: tx } = useTranslation("admin");
  const fmtMoney = useCurrencyFormatter({ locale: "en-US", fromCents: true });
  const qc = useQueryClient();

  const fetchAnalytics = useServerFn(getMarketplaceAnalytics);
  const fetchQueue = useServerFn(getModerationQueue);
  const fetchScans = useServerFn(listSecurityScans);
  const fetchCompat = useServerFn(listCompatChecks);
  const fetchLog = useServerFn(getModerationLog);
  const fetchPayments = useServerFn(listMarketplacePluginPayments);

  const doModerate = useServerFn(moderateEntity);
  const doBulkModerate = useServerFn(bulkModerateEntities);
  const doModReview = useServerFn(moderateReview);
  const doScan = useServerFn(runSecurityScan);
  const doCompat = useServerFn(runCompatibilityCheck);

  const analytics = useQuery({ queryKey: ["mops", "analytics"], queryFn: () => fetchAnalytics() });
  const queue = useQuery({ queryKey: ["mops", "queue"], queryFn: () => fetchQueue() });
  const scans = useQuery({
    queryKey: ["mops", "scans"],
    queryFn: () => fetchScans({ data: { limit: 100 } }),
  });
  const compat = useQuery({
    queryKey: ["mops", "compat"],
    queryFn: () => fetchCompat({ data: { limit: 100 } }),
  });
  const log = useQuery({
    queryKey: ["mops", "log"],
    queryFn: () => fetchLog({ data: { limit: 200 } }),
  });
  const paymentsQuery = useQuery({
    queryKey: ["mops", "payments"],
    queryFn: () => fetchPayments() as Promise<MarketplacePaymentRow[]>,
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["mops"] });
    qc.invalidateQueries({ queryKey: ["pending-plugin-payments"] });
  };

  const modMut = useMutation({
    mutationFn: (i: Parameters<typeof doModerate>[0]) => doModerate(i),
    onSuccess: () => {
      toast.success(tx("marketplaceOpsConsole.toastActionRecorded"));
      invalidateAll();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Action failed"),
  });

  const bulkMut = useMutation({
    mutationFn: (i: Parameters<typeof doBulkModerate>[0]) => doBulkModerate(i),
    onSuccess: (res, vars) => {
      toast.success(
        `${formatStatusLabel(vars.data.action)} applied to ${res.count} ${vars.data.entityType}(s)`,
      );
      if (vars.data.entityType === "plugin") setSelectedPlugins([]);
      else setSelectedThemes([]);
      invalidateAll();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Bulk action failed"),
  });

  const scanMut = useMutation({
    mutationFn: (pluginId: string) => doScan({ data: { pluginId, scanner: "internal" } }),
    onSuccess: (r: { worst?: string; score?: number } | undefined) => {
      toast.success(`Scan complete — ${r?.worst ?? "ok"} (score ${r?.score ?? 100})`);
      invalidateAll();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Scan failed"),
  });

  const compatMut = useMutation({
    mutationFn: (vars: { pluginId: string; targetPlatform?: string; targetVersion?: string }) =>
      doCompat({
        data: {
          pluginId: vars.pluginId,
          targetPlatform: vars.targetPlatform ?? "swiftchat",
          targetVersion: vars.targetVersion?.trim() || undefined,
        },
      }),
    onSuccess: (r: { status?: string } | undefined) => {
      toast.success(`Compatibility ${r?.status}`);
      invalidateAll();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Compatibility check failed"),
  });

  const reviewMut = useMutation({
    mutationFn: (vars: { reviewId: string; reason?: string }) =>
      doModReview({ data: { reviewId: vars.reviewId, action: "delete", reason: vars.reason } }),
    onSuccess: () => {
      toast.success(tx("marketplaceOpsConsole.toastReviewRemoved"));
      setReviewToRemove(null);
      setReviewRemoveReason("");
      invalidateAll();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to remove"),
  });

  // ---- Modals & filters state -------------------------------------------
  const [decisionTarget, setDecisionTarget] = useState<{
    ids: string[];
    type: "plugin" | "theme";
    action: "reject" | "takedown";
    label: string;
    isBulk?: boolean;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [inspectPlugin, setInspectPlugin] = useState<PluginCatalogRow | null>(null);
  const [inspectTheme, setInspectTheme] = useState<ThemeCatalogRow | null>(null);
  const [inspectReview, setInspectReview] = useState<ReviewRow | null>(null);
  const [reviewToRemove, setReviewToRemove] = useState<ReviewRow | null>(null);
  const [reviewRemoveReason, setReviewRemoveReason] = useState("");
  const [inspectScan, setInspectScan] = useState<SecurityScanRow | null>(null);
  const [inspectCompat, setInspectCompat] = useState<CompatCheckRow | null>(null);
  const [inspectLog, setInspectLog] = useState<ModerationLogRow | null>(null);

  const [pluginsSearch, setPluginsSearch] = useState("");
  const [pluginsStatus, setPluginsStatus] = useState("all");
  const [selectedPlugins, setSelectedPlugins] = useState<string[]>([]);

  const [themesSearch, setThemesSearch] = useState("");
  const [themesStatus, setThemesStatus] = useState("all");
  const [selectedThemes, setSelectedThemes] = useState<string[]>([]);

  const [reviewsSearch, setReviewsSearch] = useState("");
  const [reviewsRating, setReviewsRating] = useState("all");

  const [scansSearch, setScansSearch] = useState("");
  const [scansStatus, setScansStatus] = useState("all");
  const [scanTargetPluginId, setScanTargetPluginId] = useState("");

  const [compatSearch, setCompatSearch] = useState("");
  const [compatStatus, setCompatStatus] = useState("all");
  const [compatTargetPluginId, setCompatTargetPluginId] = useState("");
  const [compatPlatform, setCompatPlatform] = useState("swiftchat");
  const [compatVersion, setCompatVersion] = useState("");

  const [logSearch, setLogSearch] = useState("");
  const [logEntityFilter, setLogEntityFilter] = useState("all");

  const a = analytics.data;
  const q = queue.data;

  const allPlugins = useMemo(() => {
    const raw = ((q as { allPlugins?: PluginCatalogRow[] } | undefined)?.allPlugins ??
      []) as PluginCatalogRow[];
    if (raw.length > 0) return raw;
    return ((q?.plugins ?? []) as PluginCatalogRow[]).slice();
  }, [q]);

  const allThemes = useMemo(() => {
    const raw = ((q as { allThemes?: ThemeCatalogRow[] } | undefined)?.allThemes ??
      []) as ThemeCatalogRow[];
    if (raw.length > 0) return raw;
    return ((q?.themes ?? []) as ThemeCatalogRow[]).slice();
  }, [q]);

  const entityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allPlugins) map.set(p.id, p.name);
    for (const th of allThemes) map.set(th.id, th.name);
    return map;
  }, [allPlugins, allThemes]);

  const topPluginsPager = usePagedList<PluginSummaryRow>(
    (a?.topPluginsByInstalls ?? []) as PluginSummaryRow[],
    5,
  );
  const topThemesPager = usePagedList<ThemeSummaryRow>(
    (a?.topThemes ?? []) as ThemeSummaryRow[],
    5,
  );
  const topRatedPager = usePagedList<PluginSummaryRow>(
    (a?.topPluginsByRating ?? []) as PluginSummaryRow[],
    5,
  );

  // ---- Plugins filtering & selection ------------------------------------
  const filteredPlugins = useMemo(() => {
    const queryText = pluginsSearch.trim().toLowerCase();
    return allPlugins.filter((p) => {
      if (pluginsStatus !== "all" && p.status !== pluginsStatus) return false;
      if (!queryText) return true;
      return [p.name, p.slug, p.publisher_name, p.category, p.pricing_model, p.status].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(queryText),
      );
    });
  }, [allPlugins, pluginsSearch, pluginsStatus]);
  const pluginsPager = usePagedList<PluginCatalogRow>(filteredPlugins, 10);

  const validPluginIds = useMemo(() => new Set(allPlugins.map((p) => p.id)), [allPlugins]);
  const activeSelectedPlugins = useMemo(
    () => selectedPlugins.filter((id) => validPluginIds.has(id)),
    [selectedPlugins, validPluginIds],
  );
  const pluginPageIds = useMemo(() => pluginsPager.rows.map((p) => p.id), [pluginsPager.rows]);
  const allPluginPageSelected =
    pluginPageIds.length > 0 && pluginPageIds.every((id) => activeSelectedPlugins.includes(id));
  const somePluginPageSelected =
    pluginPageIds.some((id) => activeSelectedPlugins.includes(id)) && !allPluginPageSelected;

  // ---- Themes filtering & selection -------------------------------------
  const filteredThemes = useMemo(() => {
    const queryText = themesSearch.trim().toLowerCase();
    return allThemes.filter((t) => {
      if (themesStatus !== "all" && t.status !== themesStatus) return false;
      if (!queryText) return true;
      return [t.name, t.slug, t.publisher_name, t.status].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(queryText),
      );
    });
  }, [allThemes, themesSearch, themesStatus]);
  const themesPager = usePagedList<ThemeCatalogRow>(filteredThemes, 10);

  const validThemeIds = useMemo(() => new Set(allThemes.map((t) => t.id)), [allThemes]);
  const activeSelectedThemes = useMemo(
    () => selectedThemes.filter((id) => validThemeIds.has(id)),
    [selectedThemes, validThemeIds],
  );
  const themePageIds = useMemo(() => themesPager.rows.map((t) => t.id), [themesPager.rows]);
  const allThemePageSelected =
    themePageIds.length > 0 && themePageIds.every((id) => activeSelectedThemes.includes(id));
  const someThemePageSelected =
    themePageIds.some((id) => activeSelectedThemes.includes(id)) && !allThemePageSelected;

  // ---- Other tabs filtering ---------------------------------------------
  const filteredReviews = useMemo(() => {
    const queryText = reviewsSearch.trim().toLowerCase();
    return ((q?.reviews ?? []) as ReviewRow[]).filter((r) => {
      if (reviewsRating !== "all" && String(r.rating) !== reviewsRating) return false;
      if (!queryText) return true;
      return [r.plugins?.name ?? r.plugin_id, r.title, r.body].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(queryText),
      );
    });
  }, [q?.reviews, reviewsSearch, reviewsRating]);
  const reviewsPager = usePagedList<ReviewRow>(filteredReviews, 10);

  const filteredScans = useMemo(() => {
    const queryText = scansSearch.trim().toLowerCase();
    return ((scans.data?.scans ?? []) as SecurityScanRow[]).filter((s) => {
      if (scansStatus !== "all" && s.status !== scansStatus) return false;
      if (!queryText) return true;
      return [s.plugins?.name ?? s.plugin_id, s.status, s.severity, s.scanner].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(queryText),
      );
    });
  }, [scans.data?.scans, scansSearch, scansStatus]);
  const scansPager = usePagedList<SecurityScanRow>(filteredScans, 10);

  const filteredCompat = useMemo(() => {
    const queryText = compatSearch.trim().toLowerCase();
    return ((compat.data?.checks ?? []) as CompatCheckRow[]).filter((c) => {
      if (compatStatus !== "all" && c.status !== compatStatus) return false;
      if (!queryText) return true;
      return [c.plugins?.name ?? c.plugin_id, c.target_platform, c.target_version, c.status].some(
        (v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(queryText),
      );
    });
  }, [compat.data?.checks, compatSearch, compatStatus]);
  const compatPager = usePagedList<CompatCheckRow>(filteredCompat, 10);

  const filteredLog = useMemo(() => {
    const queryText = logSearch.trim().toLowerCase();
    return ((log.data?.log ?? []) as ModerationLogRow[]).filter((row) => {
      if (logEntityFilter !== "all" && row.entity_type !== logEntityFilter) return false;
      if (!queryText) return true;
      const entityName = entityNameById.get(row.entity_id) ?? "";
      return [
        row.entity_type,
        row.entity_id,
        entityName,
        row.action,
        row.reason,
        row.moderator_id,
      ].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(queryText),
      );
    });
  }, [log.data?.log, logSearch, logEntityFilter, entityNameById]);
  const logPager = usePagedList<ModerationLogRow>(filteredLog, 10);

  const pendingPluginCount = allPlugins.filter((p) => p.status === "pending_review").length;
  const pendingThemeCount = allThemes.filter((t) => t.status === "pending").length;
  const pendingPaymentsCount = (paymentsQuery.data ?? []).filter(
    (p) => p.status === "awaiting_payment",
  ).length;

  function handleEntityAction(
    entityType: "plugin" | "theme",
    entityId: string,
    name: string,
    action: ModerationAction,
  ) {
    if (action === "reject" || action === "takedown") {
      setDecisionTarget({ ids: [entityId], type: entityType, action, label: name });
      return;
    }
    modMut.mutate({ data: { entityType, entityId, action } });
  }

  function handleBulkEntityAction(entityType: "plugin" | "theme", action: ModerationAction) {
    const ids = entityType === "plugin" ? activeSelectedPlugins : activeSelectedThemes;
    if (ids.length === 0) return;
    if (action === "reject" || action === "takedown") {
      setDecisionTarget({
        ids,
        type: entityType,
        action,
        label: `${ids.length} selected ${entityType}${ids.length === 1 ? "" : "s"}`,
        isBulk: true,
      });
      return;
    }
    bulkMut.mutate({ data: { entityType, entityIds: ids, action } });
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPI
          icon={Download}
          label={tx("marketplaceOpsConsole.downloads30d")}
          value={a?.metrics30d.downloads.toLocaleString() ?? "—"}
          sub={`${a?.metrics30d.installs ?? 0} installs · ${a?.counts.pluginsTotal ?? 0} plugins`}
        />
        <KPI
          icon={DollarSign}
          label={tx("marketplaceOpsConsole.revenue30d")}
          value={a ? fmtMoney(a.metrics30d.revenueCents) : "—"}
          sub={`Net ${a ? fmtMoney(a.metrics30d.netCents) : "—"} · ${pendingPaymentsCount} pending`}
        />
        <KPI
          icon={Star}
          label={tx("marketplaceOpsConsole.avgRating")}
          value={a?.ratings.average?.toFixed(2) ?? "—"}
          sub={`${a?.ratings.total ?? 0} reviews`}
        />
        <KPI
          icon={AlertTriangle}
          label={tx("marketplaceOpsConsole.pendingQueue")}
          value={(pendingPluginCount + pendingThemeCount).toString()}
          sub={`${pendingPluginCount} plugins · ${pendingThemeCount} themes`}
        />
      </div>

      <Tabs defaultValue="dashboard" className="w-full space-y-4">
        <TabsList className="h-auto flex-wrap gap-1 p-1">
          <TabsTrigger value="dashboard">{tx("marketplaceOpsConsole.dashboard")}</TabsTrigger>
          <TabsTrigger value="plugins" className="gap-1.5">
            Plugins
            <Badge
              variant={pendingPluginCount > 0 ? "destructive" : "secondary"}
              className="h-5 px-1.5 text-[11px]"
            >
              {pendingPluginCount > 0 ? `${pendingPluginCount} pending` : allPlugins.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="themes" className="gap-1.5">
            Themes
            <Badge
              variant={pendingThemeCount > 0 ? "destructive" : "secondary"}
              className="h-5 px-1.5 text-[11px]"
            >
              {pendingThemeCount > 0 ? `${pendingThemeCount} pending` : allThemes.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="reviews">{tx("marketplaceOpsConsole.reviews")}</TabsTrigger>
          <TabsTrigger value="security">{tx("marketplaceOpsConsole.securityScans")}</TabsTrigger>
          <TabsTrigger value="compat">{tx("marketplaceOpsConsole.compatibility")}</TabsTrigger>
          <TabsTrigger value="log">{tx("marketplaceOpsConsole.auditLog")}</TabsTrigger>
          <TabsTrigger value="payments" className="gap-1.5">
            Payments
            {pendingPaymentsCount > 0 && (
              <Badge variant="destructive" className="h-5 px-1.5 text-[11px]">
                {pendingPaymentsCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Dashboard */}
        <TabsContent value="dashboard" className="mt-0 space-y-4">
          <div className="grid md:grid-cols-2 gap-4 items-start">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  {tx("marketplaceOpsConsole.topPluginsByInstalls")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">
                        {tx("marketplaceOpsConsole.plugin")}
                      </TableHead>
                      <TableHead className="whitespace-nowrap">Status</TableHead>
                      <TableHead className="text-right whitespace-nowrap">
                        {tx("marketplaceOpsConsole.installs")}
                      </TableHead>
                      <TableHead className="text-right whitespace-nowrap">
                        {tx("marketplaceOpsConsole.rating")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(a?.topPluginsByInstalls?.length ?? 0) === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                          No plugin install data yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {topPluginsPager.rows.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          <button
                            type="button"
                            className="hover:underline text-left"
                            onClick={() => {
                              const full = allPlugins.find((x) => x.id === p.id);
                              if (full) setInspectPlugin(full);
                            }}
                          >
                            {p.name}
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {p.status && (
                            <Badge variant="outline" className={statusPillTone(p.status)}>
                              {formatStatusLabel(p.status)}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {p.install_count?.toLocaleString() ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {p.rating_avg?.toFixed(1) ?? "—"} ({p.rating_count ?? 0})
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
              {topPluginsPager.total > 0 && (
                <ProPagination
                  className="border-t border-[var(--hairline)] px-4 py-3"
                  page={topPluginsPager.page}
                  pageSize={topPluginsPager.pageSize}
                  total={topPluginsPager.total}
                  onPage={topPluginsPager.setPage}
                  onPageSize={topPluginsPager.setPageSize}
                  pageSizes={[5, 10, 25]}
                  itemLabel="plugins"
                />
              )}
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Palette className="h-4 w-4" />
                  {tx("marketplaceOpsConsole.topThemes")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">
                        {tx("marketplaceOpsConsole.theme")}
                      </TableHead>
                      <TableHead className="text-right whitespace-nowrap">
                        {tx("marketplaceOpsConsole.installs")}
                      </TableHead>
                      <TableHead className="whitespace-nowrap">
                        {tx("marketplaceOpsConsole.status")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(a?.topThemes?.length ?? 0) === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                          No theme install data yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {topThemesPager.rows.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          <button
                            type="button"
                            className="hover:underline text-left"
                            onClick={() => {
                              const full = allThemes.find((x) => x.id === t.id);
                              if (full) setInspectTheme(full);
                            }}
                          >
                            {t.name}
                          </button>
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {t.install_count?.toLocaleString() ?? 0}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline" className={statusPillTone(t.status)}>
                            {formatStatusLabel(t.status)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
              {topThemesPager.total > 0 && (
                <ProPagination
                  className="border-t border-[var(--hairline)] px-4 py-3"
                  page={topThemesPager.page}
                  pageSize={topThemesPager.pageSize}
                  total={topThemesPager.total}
                  onPage={topThemesPager.setPage}
                  onPageSize={topThemesPager.setPageSize}
                  pageSizes={[5, 10, 25]}
                  itemLabel="themes"
                />
              )}
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {tx("marketplaceOpsConsole.topRatedPlugins")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.plugin")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.rating")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.reviews")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.installs")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(a?.topPluginsByRating?.length ?? 0) === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                        No rated plugins yet.
                      </TableCell>
                    </TableRow>
                  )}
                  {topRatedPager.rows.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium whitespace-nowrap">{p.name}</TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {p.rating_avg?.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {p.rating_count}
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {p.install_count?.toLocaleString() ?? 0}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {topRatedPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={topRatedPager.page}
                pageSize={topRatedPager.pageSize}
                total={topRatedPager.total}
                onPage={topRatedPager.setPage}
                onPageSize={topRatedPager.setPageSize}
                pageSizes={[5, 10, 25]}
                itemLabel="plugins"
              />
            )}
          </Card>
        </TabsContent>

        {/* Plugins full lifecycle management */}
        <TabsContent value="plugins" className="mt-0 space-y-3">
          <OpsToolbar
            search={pluginsSearch}
            onSearch={(next) => {
              setPluginsSearch(next);
              pluginsPager.reset();
            }}
            placeholder="Search plugin name, slug, publisher, or category..."
            isFetching={queue.isFetching}
            onRefresh={() => void queue.refetch()}
            filters={
              <Select
                value={pluginsStatus}
                onValueChange={(next) => {
                  setPluginsStatus(next);
                  pluginsPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses ({allPlugins.length})</SelectItem>
                  <SelectItem value="pending_review">
                    Pending review ({pendingPluginCount})
                  </SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="archived">Suspended / Archived</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <BulkModerationBar
            total={filteredPlugins.length}
            pageCount={pluginsPager.rows.length}
            selectedIds={activeSelectedPlugins}
            allPageSelected={allPluginPageSelected}
            somePageSelected={somePluginPageSelected}
            onTogglePage={(checked) =>
              setSelectedPlugins((prev) =>
                checked === true
                  ? Array.from(new Set([...prev, ...pluginPageIds]))
                  : prev.filter((id) => !pluginPageIds.includes(id)),
              )
            }
            onClear={() => setSelectedPlugins([])}
            disabled={bulkMut.isPending}
            onAction={(action) => handleBulkEntityAction("plugin", action)}
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Plugin catalog &amp; moderation ({filteredPlugins.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-9">
                      <Checkbox
                        checked={
                          allPluginPageSelected
                            ? true
                            : somePluginPageSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) =>
                          setSelectedPlugins((prev) =>
                            checked === true
                              ? Array.from(new Set([...prev, ...pluginPageIds]))
                              : prev.filter((id) => !pluginPageIds.includes(id)),
                          )
                        }
                        aria-label="Select plugins on page"
                      />
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.plugin")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.publisher")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.category")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Status</TableHead>
                    <TableHead className="whitespace-nowrap">Flags</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Installs</TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pluginsPager.rows.map((p) => {
                    const isPublished = p.status === "published" || p.status === "approved";
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <Checkbox
                            checked={activeSelectedPlugins.includes(p.id)}
                            onCheckedChange={() =>
                              setSelectedPlugins((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((x) => x !== p.id)
                                  : [...prev, p.id],
                              )
                            }
                            aria-label={`Select ${p.name}`}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <button
                            type="button"
                            className="font-medium hover:underline text-left"
                            onClick={() => setInspectPlugin(p)}
                          >
                            {p.name}
                          </button>
                          <div className="text-xs text-muted-foreground font-mono">{p.slug}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {p.publisher_name ?? "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline">{p.category}</Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline" className={statusPillTone(p.status)}>
                            {formatStatusLabel(p.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {p.is_verified && (
                              <Badge variant="secondary" className="text-[11px]">
                                Verified
                              </Badge>
                            )}
                            {p.is_featured && (
                              <Badge variant="secondary" className="text-[11px]">
                                Featured
                              </Badge>
                            )}
                            {!p.is_verified && !p.is_featured && (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {(p.install_count ?? 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isPublished ? (
                              <Button
                                size="sm"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={modMut.isPending}
                                onClick={() =>
                                  handleEntityAction("plugin", p.id, p.name, "approve")
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {p.status === "pending_review" ? "Approve" : "Re-approve"}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                                disabled={modMut.isPending}
                                onClick={() =>
                                  handleEntityAction("plugin", p.id, p.name, "takedown")
                                }
                              >
                                <Archive className="h-3.5 w-3.5" />
                                Suspend
                              </Button>
                            )}

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 w-8 p-0"
                                  aria-label={`Manage ${p.name}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Controls</DropdownMenuLabel>
                                <DropdownMenuItem onClick={() => setInspectPlugin(p)}>
                                  <Eye className="mr-2 h-4 w-4" /> Inspect details
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => scanMut.mutate(p.id)}>
                                  <ShieldCheck className="mr-2 h-4 w-4" /> Run security scan
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => compatMut.mutate({ pluginId: p.id })}
                                >
                                  <Activity className="mr-2 h-4 w-4" /> Check compatibility
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleEntityAction(
                                      "plugin",
                                      p.id,
                                      p.name,
                                      p.is_featured ? "unfeature" : "feature",
                                    )
                                  }
                                >
                                  <Sparkles className="mr-2 h-4 w-4" />
                                  {p.is_featured ? "Remove featured" : "Mark featured"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleEntityAction(
                                      "plugin",
                                      p.id,
                                      p.name,
                                      p.is_verified ? "unverify" : "verify",
                                    )
                                  }
                                >
                                  <BadgeCheck className="mr-2 h-4 w-4" />
                                  {p.is_verified ? "Remove verified" : "Mark verified"}
                                </DropdownMenuItem>
                                {!isPublished && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleEntityAction("plugin", p.id, p.name, "approve")
                                    }
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4" />
                                    {p.status === "pending_review"
                                      ? "Approve & publish"
                                      : "Re-approve & publish"}
                                  </DropdownMenuItem>
                                )}
                                {p.status !== "archived" && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() =>
                                      handleEntityAction("plugin", p.id, p.name, "takedown")
                                    }
                                  >
                                    <Archive className="mr-2 h-4 w-4" /> Suspend / archive
                                  </DropdownMenuItem>
                                )}
                                {p.status !== "rejected" && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() =>
                                      handleEntityAction("plugin", p.id, p.name, "reject")
                                    }
                                  >
                                    <XCircle className="mr-2 h-4 w-4" /> Reject listing
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredPlugins.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                        {allPlugins.length === 0
                          ? "No plugins registered yet."
                          : "No plugins match the current filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {pluginsPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={pluginsPager.page}
                pageSize={pluginsPager.pageSize}
                total={pluginsPager.total}
                onPage={pluginsPager.setPage}
                onPageSize={pluginsPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="plugins"
              />
            )}
          </Card>
        </TabsContent>

        {/* Themes full lifecycle management */}
        <TabsContent value="themes" className="mt-0 space-y-3">
          <OpsToolbar
            search={themesSearch}
            onSearch={(next) => {
              setThemesSearch(next);
              themesPager.reset();
            }}
            placeholder="Search theme name, slug, or publisher..."
            isFetching={queue.isFetching}
            onRefresh={() => void queue.refetch()}
            filters={
              <Select
                value={themesStatus}
                onValueChange={(next) => {
                  setThemesStatus(next);
                  themesPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses ({allThemes.length})</SelectItem>
                  <SelectItem value="pending">Pending ({pendingThemeCount})</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <BulkModerationBar
            total={filteredThemes.length}
            pageCount={themesPager.rows.length}
            selectedIds={activeSelectedThemes}
            allPageSelected={allThemePageSelected}
            somePageSelected={someThemePageSelected}
            onTogglePage={(checked) =>
              setSelectedThemes((prev) =>
                checked === true
                  ? Array.from(new Set([...prev, ...themePageIds]))
                  : prev.filter((id) => !themePageIds.includes(id)),
              )
            }
            onClear={() => setSelectedThemes([])}
            disabled={bulkMut.isPending}
            onAction={(action) => handleBulkEntityAction("theme", action)}
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Theme catalog &amp; moderation ({filteredThemes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-9">
                      <Checkbox
                        checked={
                          allThemePageSelected
                            ? true
                            : someThemePageSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) =>
                          setSelectedThemes((prev) =>
                            checked === true
                              ? Array.from(new Set([...prev, ...themePageIds]))
                              : prev.filter((id) => !themePageIds.includes(id)),
                          )
                        }
                        aria-label="Select themes on page"
                      />
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.theme")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.publisher")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Status</TableHead>
                    <TableHead className="whitespace-nowrap">Flags</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Installs</TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {themesPager.rows.map((t) => {
                    const isApproved = t.status === "approved" || t.status === "published";
                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <Checkbox
                            checked={activeSelectedThemes.includes(t.id)}
                            onCheckedChange={() =>
                              setSelectedThemes((prev) =>
                                prev.includes(t.id)
                                  ? prev.filter((x) => x !== t.id)
                                  : [...prev, t.id],
                              )
                            }
                            aria-label={`Select ${t.name}`}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <button
                            type="button"
                            className="font-medium hover:underline text-left"
                            onClick={() => setInspectTheme(t)}
                          >
                            {t.name}
                          </button>
                          <div className="text-xs text-muted-foreground font-mono">{t.slug}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {t.publisher_name ?? "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline" className={statusPillTone(t.status)}>
                            {formatStatusLabel(t.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {t.is_verified && (
                              <Badge variant="secondary" className="text-[11px]">
                                Verified
                              </Badge>
                            )}
                            {t.is_featured && (
                              <Badge variant="secondary" className="text-[11px]">
                                Featured
                              </Badge>
                            )}
                            {!t.is_verified && !t.is_featured && (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {(t.install_count ?? 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isApproved ? (
                              <Button
                                size="sm"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={modMut.isPending}
                                onClick={() => handleEntityAction("theme", t.id, t.name, "approve")}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {t.status === "pending" ? "Approve" : "Re-approve"}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                                disabled={modMut.isPending}
                                onClick={() =>
                                  handleEntityAction("theme", t.id, t.name, "takedown")
                                }
                              >
                                <Archive className="h-3.5 w-3.5" />
                                Suspend
                              </Button>
                            )}

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 w-8 p-0"
                                  aria-label={`Manage ${t.name}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Controls</DropdownMenuLabel>
                                <DropdownMenuItem onClick={() => setInspectTheme(t)}>
                                  <Eye className="mr-2 h-4 w-4" /> Inspect details
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleEntityAction(
                                      "theme",
                                      t.id,
                                      t.name,
                                      t.is_featured ? "unfeature" : "feature",
                                    )
                                  }
                                >
                                  <Sparkles className="mr-2 h-4 w-4" />
                                  {t.is_featured ? "Remove featured" : "Mark featured"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleEntityAction(
                                      "theme",
                                      t.id,
                                      t.name,
                                      t.is_verified ? "unverify" : "verify",
                                    )
                                  }
                                >
                                  <BadgeCheck className="mr-2 h-4 w-4" />
                                  {t.is_verified ? "Remove verified" : "Mark verified"}
                                </DropdownMenuItem>
                                {!isApproved && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleEntityAction("theme", t.id, t.name, "approve")
                                    }
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4" />
                                    {t.status === "pending"
                                      ? "Approve & publish"
                                      : "Re-approve & publish"}
                                  </DropdownMenuItem>
                                )}
                                {t.status !== "suspended" && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() =>
                                      handleEntityAction("theme", t.id, t.name, "takedown")
                                    }
                                  >
                                    <Archive className="mr-2 h-4 w-4" /> Suspend theme
                                  </DropdownMenuItem>
                                )}
                                {t.status !== "rejected" && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() =>
                                      handleEntityAction("theme", t.id, t.name, "reject")
                                    }
                                  >
                                    <XCircle className="mr-2 h-4 w-4" /> Reject theme
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredThemes.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        {allThemes.length === 0
                          ? "No themes registered yet."
                          : "No themes match the current filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {themesPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={themesPager.page}
                pageSize={themesPager.pageSize}
                total={themesPager.total}
                onPage={themesPager.setPage}
                onPageSize={themesPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="themes"
              />
            )}
          </Card>
        </TabsContent>

        {/* Reviews */}
        <TabsContent value="reviews" className="mt-0 space-y-3">
          <OpsToolbar
            search={reviewsSearch}
            onSearch={(next) => {
              setReviewsSearch(next);
              reviewsPager.reset();
            }}
            placeholder="Search plugin or review text..."
            isFetching={queue.isFetching}
            onRefresh={() => void queue.refetch()}
            filters={
              <Select
                value={reviewsRating}
                onValueChange={(next) => {
                  setReviewsRating(next);
                  reviewsPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All ratings</SelectItem>
                  <SelectItem value="5">5 stars</SelectItem>
                  <SelectItem value="4">4 stars</SelectItem>
                  <SelectItem value="3">3 stars</SelectItem>
                  <SelectItem value="2">2 stars</SelectItem>
                  <SelectItem value="1">1 star</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {tx("marketplaceOpsConsole.recentReviews")} ({filteredReviews.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.plugin")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.rating")}
                    </TableHead>
                    <TableHead>{tx("marketplaceOpsConsole.review")}</TableHead>
                    <TableHead className="whitespace-nowrap">Submitted</TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviewsPager.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {r.plugins?.name ?? r.plugin_id}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {"★".repeat(r.rating)}
                        <span className="text-muted-foreground">{"★".repeat(5 - r.rating)}</span>
                      </TableCell>
                      <TableCell className="max-w-md truncate">
                        {r.title && <span className="font-medium">{r.title} — </span>}
                        <span className="text-muted-foreground">{r.body}</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setInspectReview(r)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                            disabled={reviewMut.isPending}
                            onClick={() => setReviewToRemove(r)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {tx("marketplaceOpsConsole.remove")}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredReviews.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                        {(q?.reviews.length ?? 0) === 0
                          ? "No reviews yet."
                          : "No reviews match your filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {reviewsPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={reviewsPager.page}
                pageSize={reviewsPager.pageSize}
                total={reviewsPager.total}
                onPage={reviewsPager.setPage}
                onPageSize={reviewsPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="reviews"
              />
            )}
          </Card>
        </TabsContent>

        {/* Security scans */}
        <TabsContent value="security" className="mt-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5 rounded-control border border-[var(--hairline)] p-3">
            <Select value={scanTargetPluginId} onValueChange={setScanTargetPluginId}>
              <SelectTrigger className="h-10 flex-1 min-w-[220px]">
                <SelectValue placeholder="Choose a plugin to run a security scan..." />
              </SelectTrigger>
              <SelectContent>
                {allPlugins.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({formatStatusLabel(p.status)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              className="h-10 gap-1.5"
              disabled={!scanTargetPluginId || scanMut.isPending}
              onClick={() => scanMut.mutate(scanTargetPluginId)}
            >
              {scanMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Run security scan
            </Button>
          </div>

          <OpsToolbar
            search={scansSearch}
            onSearch={(next) => {
              setScansSearch(next);
              scansPager.reset();
            }}
            placeholder="Search plugin, status, or severity..."
            isFetching={scans.isFetching}
            onRefresh={() => void scans.refetch()}
            filters={
              <Select
                value={scansStatus}
                onValueChange={(next) => {
                  setScansStatus(next);
                  scansPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All results</SelectItem>
                  <SelectItem value="passed">Passed</SelectItem>
                  <SelectItem value="warnings">Warnings</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {tx("marketplaceOpsConsole.securityScanHistory")} ({filteredScans.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.plugin")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.status")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.severity")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {tx("marketplaceOpsConsole.score")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Findings</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.scanned")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scansPager.rows.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {s.plugins?.name ?? s.plugin_id}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className={statusPillTone(s.status)}>
                          {s.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className={statusPillTone(s.severity)}>
                          {s.severity ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {s.score ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {Array.isArray(s.issues) ? `${s.issues.length} issue(s)` : "0"}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {new Date(s.scanned_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setInspectScan(s)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Findings
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            disabled={scanMut.isPending}
                            onClick={() => scanMut.mutate(s.plugin_id)}
                          >
                            <Play className="h-3.5 w-3.5" />
                            Re-scan
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredScans.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        {(scans.data?.scans.length ?? 0) === 0
                          ? "No security scans recorded yet. Select a plugin above to run a scan."
                          : "No scans match your filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {scansPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={scansPager.page}
                pageSize={scansPager.pageSize}
                total={scansPager.total}
                onPage={scansPager.setPage}
                onPageSize={scansPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="scans"
              />
            )}
          </Card>
        </TabsContent>

        {/* Compatibility */}
        <TabsContent value="compat" className="mt-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5 rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3">
            <Select value={compatTargetPluginId} onValueChange={setCompatTargetPluginId}>
              <SelectTrigger className="h-10 flex-1 min-w-[200px]">
                <SelectValue placeholder="Choose a plugin to check compatibility..." />
              </SelectTrigger>
              <SelectContent>
                {allPlugins.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({formatStatusLabel(p.status)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={compatPlatform} onValueChange={setCompatPlatform}>
              <SelectTrigger className="h-10 w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="swiftchat">swiftchat</SelectItem>
                <SelectItem value="web">web</SelectItem>
                <SelectItem value="mobile">mobile</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={compatVersion}
              onChange={(e) => setCompatVersion(e.target.value)}
              placeholder="Version (latest)"
              className="h-10 w-[140px]"
            />
            <Button
              className="h-10 gap-1.5"
              disabled={!compatTargetPluginId || compatMut.isPending}
              onClick={() =>
                compatMut.mutate({
                  pluginId: compatTargetPluginId,
                  targetPlatform: compatPlatform,
                  targetVersion: compatVersion,
                })
              }
            >
              {compatMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Activity className="h-4 w-4" />
              )}
              Run compatibility check
            </Button>
          </div>

          <OpsToolbar
            search={compatSearch}
            onSearch={(next) => {
              setCompatSearch(next);
              compatPager.reset();
            }}
            placeholder="Search plugin, platform, target version, or status..."
            isFetching={compat.isFetching}
            onRefresh={() => void compat.refetch()}
            filters={
              <Select
                value={compatStatus}
                onValueChange={(next) => {
                  setCompatStatus(next);
                  compatPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All results</SelectItem>
                  <SelectItem value="passed">Passed</SelectItem>
                  <SelectItem value="warnings">Warnings</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {tx("marketplaceOpsConsole.compatibilityCheckHistory")} ({filteredCompat.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.plugin")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.platform")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.target")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.status")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.checked")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {compatPager.rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {c.plugins?.name ?? c.plugin_id}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{c.target_platform}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {c.target_version ?? "latest"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className={statusPillTone(c.status)}>
                          {c.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {new Date(c.checked_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setInspectCompat(c)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            disabled={compatMut.isPending}
                            onClick={() =>
                              compatMut.mutate({
                                pluginId: c.plugin_id,
                                targetPlatform: c.target_platform,
                                targetVersion: c.target_version ?? undefined,
                              })
                            }
                          >
                            <Play className="h-3.5 w-3.5" />
                            Re-check
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredCompat.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        {(compat.data?.checks.length ?? 0) === 0
                          ? "No compatibility checks recorded yet. Select a plugin above to run a check."
                          : "No checks match your filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {compatPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={compatPager.page}
                pageSize={compatPager.pageSize}
                total={compatPager.total}
                onPage={compatPager.setPage}
                onPageSize={compatPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="checks"
              />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="mt-0">
          <MarketplacePaymentsPanel
            payments={paymentsQuery.data ?? []}
            isLoading={paymentsQuery.isLoading}
            isFetching={paymentsQuery.isFetching}
            onRefresh={() => void paymentsQuery.refetch()}
            onChanged={invalidateAll}
          />
        </TabsContent>

        {/* Log */}
        <TabsContent value="log" className="mt-0 space-y-3">
          <OpsToolbar
            search={logSearch}
            onSearch={(next) => {
              setLogSearch(next);
              logPager.reset();
            }}
            placeholder="Search entity name, action, reason, or moderator..."
            isFetching={log.isFetching}
            onRefresh={() => void log.refetch()}
            filters={
              <Select
                value={logEntityFilter}
                onValueChange={(next) => {
                  setLogEntityFilter(next);
                  logPager.reset();
                }}
              >
                <SelectTrigger className="h-10 w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All entities</SelectItem>
                  <SelectItem value="plugin">Plugin</SelectItem>
                  <SelectItem value="theme">Theme</SelectItem>
                  <SelectItem value="review">Review</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {tx("marketplaceOpsConsole.moderationAuditLog")} ({filteredLog.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.when")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.entity")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.action")}
                    </TableHead>
                    <TableHead>{tx("marketplaceOpsConsole.reason")}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {tx("marketplaceOpsConsole.moderator")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logPager.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {new Date(row.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className="mr-1.5">
                          {row.entity_type}
                        </Badge>
                        <span className="font-medium">
                          {entityNameById.get(row.entity_id) ?? row.entity_id.slice(0, 8)}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className={statusPillTone(row.action)}>
                          {row.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-xs truncate">
                        {row.reason ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs font-mono whitespace-nowrap">
                        {row.moderator_id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="gap-1.5"
                          onClick={() => setInspectLog(row)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredLog.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        {(log.data?.log.length ?? 0) === 0
                          ? "No moderation activity yet."
                          : "No log entries match your filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            {logPager.total > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={logPager.page}
                pageSize={logPager.pageSize}
                total={logPager.total}
                onPage={logPager.setPage}
                onPageSize={logPager.setPageSize}
                pageSizes={[10, 25, 50]}
                itemLabel="entries"
              />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Reject / Suspend dialog */}
      <Dialog
        open={!!decisionTarget}
        onOpenChange={(o) => {
          if (!o) {
            setDecisionTarget(null);
            setDecisionReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.action === "takedown" ? "Suspend / Takedown" : "Reject"}{" "}
              {decisionTarget?.label}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.action === "takedown"
                ? "This unpublishes the listing from public tenant catalogs until re-approved."
                : "Explain why this submission was rejected. You can re-approve it later from the catalog."}
            </DialogDescription>
          </DialogHeader>
          <RichTextarea
            value={decisionReason}
            onChange={(v) => setDecisionReason(v)}
            placeholder="Reason (logged to moderation audit trail)..."
            rows={4}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDecisionTarget(null);
                setDecisionReason("");
              }}
            >
              {tx("marketplaceOpsConsole.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={modMut.isPending || bulkMut.isPending}
              onClick={() => {
                if (!decisionTarget) return;
                const reason = decisionReason.trim() || undefined;
                if (decisionTarget.isBulk) {
                  bulkMut.mutate({
                    data: {
                      entityType: decisionTarget.type,
                      entityIds: decisionTarget.ids,
                      action: decisionTarget.action,
                      reason,
                    },
                  });
                } else {
                  modMut.mutate({
                    data: {
                      entityType: decisionTarget.type,
                      entityId: decisionTarget.ids[0]!,
                      action: decisionTarget.action,
                      reason,
                    },
                  });
                }
                setDecisionTarget(null);
                setDecisionReason("");
              }}
            >
              {decisionTarget?.action === "takedown"
                ? "Suspend"
                : tx("marketplaceOpsConsole.reject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Plugin inspection modal */}
      <Dialog open={!!inspectPlugin} onOpenChange={(o) => !o && setInspectPlugin(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{inspectPlugin?.name}</DialogTitle>
            <DialogDescription>
              {inspectPlugin?.slug} · {inspectPlugin?.category} ·{" "}
              {inspectPlugin?.publisher_name ?? "Platform"}
            </DialogDescription>
          </DialogHeader>
          {inspectPlugin && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className={statusPillTone(inspectPlugin.status)}>
                  {formatStatusLabel(inspectPlugin.status)}
                </Badge>
                <Badge variant="secondary">{inspectPlugin.pricing_model}</Badge>
                {inspectPlugin.price_cents ? (
                  <Badge variant="outline">
                    {((inspectPlugin.price_cents ?? 0) / 100).toFixed(2)}{" "}
                    {inspectPlugin.currency ?? "USD"}
                  </Badge>
                ) : null}
                {inspectPlugin.is_verified && <Badge variant="secondary">Verified</Badge>}
                {inspectPlugin.is_featured && <Badge variant="secondary">Featured</Badge>}
              </div>
              {inspectPlugin.tagline && <p className="font-medium">{inspectPlugin.tagline}</p>}
              {inspectPlugin.description && (
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {inspectPlugin.description}
                </p>
              )}
              {inspectPlugin.rejection_reason && (
                <div className="rounded-control border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400">
                  <strong>Moderation note:</strong> {inspectPlugin.rejection_reason}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 text-xs">
                <div>Installs: {(inspectPlugin.install_count ?? 0).toLocaleString()}</div>
                <div>
                  Rating: {inspectPlugin.rating_avg?.toFixed(2) ?? "—"} (
                  {inspectPlugin.rating_count ?? 0})
                </div>
                <div>Public listing: {inspectPlugin.is_public ? "Yes" : "No"}</div>
                <div>
                  Last moderated:{" "}
                  {inspectPlugin.moderated_at
                    ? new Date(inspectPlugin.moderated_at).toLocaleString()
                    : "Never"}
                </div>
              </div>
              {(inspectPlugin.homepage_url || inspectPlugin.repo_url) && (
                <div className="flex flex-wrap gap-3 text-xs">
                  {inspectPlugin.homepage_url && (
                    <a
                      href={inspectPlugin.homepage_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Homepage <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {inspectPlugin.repo_url && (
                    <a
                      href={inspectPlugin.repo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Repository <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2">
            {inspectPlugin && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => scanMut.mutate(inspectPlugin.id)}
                  disabled={scanMut.isPending}
                >
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Scan
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => compatMut.mutate({ pluginId: inspectPlugin.id })}
                  disabled={compatMut.isPending}
                >
                  <Activity className="mr-1.5 h-3.5 w-3.5" /> Compat
                </Button>
                {inspectPlugin.status !== "published" ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      handleEntityAction("plugin", inspectPlugin.id, inspectPlugin.name, "approve");
                      setInspectPlugin(null);
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Approve
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={() => {
                      const target = inspectPlugin;
                      setInspectPlugin(null);
                      handleEntityAction("plugin", target.id, target.name, "takedown");
                    }}
                  >
                    <Archive className="mr-1.5 h-3.5 w-3.5" /> Suspend
                  </Button>
                )}
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Theme inspection modal */}
      <Dialog open={!!inspectTheme} onOpenChange={(o) => !o && setInspectTheme(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{inspectTheme?.name}</DialogTitle>
            <DialogDescription>
              {inspectTheme?.slug} · {inspectTheme?.publisher_name ?? "Platform"}
            </DialogDescription>
          </DialogHeader>
          {inspectTheme && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className={statusPillTone(inspectTheme.status)}>
                  {formatStatusLabel(inspectTheme.status)}
                </Badge>
                {inspectTheme.is_verified && <Badge variant="secondary">Verified</Badge>}
                {inspectTheme.is_featured && <Badge variant="secondary">Featured</Badge>}
              </div>
              {inspectTheme.description && (
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {inspectTheme.description}
                </p>
              )}
              {inspectTheme.rejection_reason && (
                <div className="rounded-control border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400">
                  <strong>Moderation note:</strong> {inspectTheme.rejection_reason}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 text-xs">
                <div>Installs: {(inspectTheme.install_count ?? 0).toLocaleString()}</div>
                <div>Public listing: {inspectTheme.is_public ? "Yes" : "No"}</div>
                <div className="col-span-2">
                  Last moderated:{" "}
                  {inspectTheme.moderated_at
                    ? new Date(inspectTheme.moderated_at).toLocaleString()
                    : "Never"}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            {inspectTheme && inspectTheme.status !== "approved" ? (
              <Button
                size="sm"
                onClick={() => {
                  handleEntityAction("theme", inspectTheme.id, inspectTheme.name, "approve");
                  setInspectTheme(null);
                }}
              >
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Approve
              </Button>
            ) : inspectTheme ? (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => {
                  const target = inspectTheme;
                  setInspectTheme(null);
                  handleEntityAction("theme", target.id, target.name, "takedown");
                }}
              >
                <Archive className="mr-1.5 h-3.5 w-3.5" /> Suspend
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review full-text modal */}
      <Dialog open={!!inspectReview} onOpenChange={(o) => !o && setInspectReview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{inspectReview?.plugins?.name ?? "Plugin review"}</DialogTitle>
            <DialogDescription>
              {"★".repeat(inspectReview?.rating ?? 0)}{" "}
              {inspectReview?.created_at
                ? `· ${new Date(inspectReview.created_at).toLocaleString()}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            {inspectReview?.title && <p className="font-semibold">{inspectReview.title}</p>}
            <p className="text-muted-foreground whitespace-pre-wrap">
              {inspectReview?.body ?? "No written comment."}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectReview(null)}>
              Close
            </Button>
            {inspectReview && (
              <Button
                variant="destructive"
                onClick={() => {
                  const r = inspectReview;
                  setInspectReview(null);
                  setReviewToRemove(r);
                }}
              >
                Remove review
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove review confirmation */}
      <Dialog
        open={!!reviewToRemove}
        onOpenChange={(o) => {
          if (!o) {
            setReviewToRemove(null);
            setReviewRemoveReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove review?</DialogTitle>
            <DialogDescription>
              Deletes this review from {reviewToRemove?.plugins?.name ?? "the plugin"} and
              recalculates the plugin rating.
            </DialogDescription>
          </DialogHeader>
          <RichTextarea
            value={reviewRemoveReason}
            onChange={(v) => setReviewRemoveReason(v)}
            placeholder="Moderation reason (optional, logged to audit log)..."
            rows={3}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setReviewToRemove(null);
                setReviewRemoveReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reviewMut.isPending}
              onClick={() => {
                if (!reviewToRemove) return;
                reviewMut.mutate({
                  reviewId: reviewToRemove.id,
                  reason: reviewRemoveReason.trim() || undefined,
                });
              }}
            >
              Remove review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Security Scan Findings modal */}
      <Dialog open={!!inspectScan} onOpenChange={(o) => !o && setInspectScan(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Security scan findings</DialogTitle>
            <DialogDescription>
              {inspectScan?.plugins?.name ?? inspectScan?.plugin_id} · Score{" "}
              {inspectScan?.score ?? "—"} · {inspectScan?.scanner ?? "internal"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {Array.isArray(inspectScan?.issues) && inspectScan.issues.length > 0 ? (
              inspectScan.issues.map((issue, idx) => (
                <div
                  key={`${issue.code ?? "issue"}-${idx}`}
                  className="rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono font-medium">{issue.code ?? "finding"}</code>
                    <Badge variant="outline" className={statusPillTone(issue.severity)}>
                      {issue.severity ?? "info"}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{issue.message}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground py-2">
                No security issues reported in this scan.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectScan(null)}>
              Close
            </Button>
            {inspectScan && (
              <Button
                onClick={() => {
                  const id = inspectScan.plugin_id;
                  setInspectScan(null);
                  scanMut.mutate(id);
                }}
              >
                Re-scan now
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Compatibility Check Details modal */}
      <Dialog open={!!inspectCompat} onOpenChange={(o) => !o && setInspectCompat(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Compatibility check details</DialogTitle>
            <DialogDescription>
              {inspectCompat?.plugins?.name ?? inspectCompat?.plugin_id} ·{" "}
              {inspectCompat?.target_platform} ({inspectCompat?.target_version ?? "latest"})
            </DialogDescription>
          </DialogHeader>
          <pre className="rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
            {JSON.stringify(inspectCompat?.results ?? {}, null, 2)}
          </pre>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectCompat(null)}>
              Close
            </Button>
            {inspectCompat && (
              <Button
                onClick={() => {
                  const c = inspectCompat;
                  setInspectCompat(null);
                  compatMut.mutate({
                    pluginId: c.plugin_id,
                    targetPlatform: c.target_platform,
                    targetVersion: c.target_version ?? undefined,
                  });
                }}
              >
                Re-check now
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Audit Log Entry Details modal */}
      <Dialog open={!!inspectLog} onOpenChange={(o) => !o && setInspectLog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Moderation log entry</DialogTitle>
            <DialogDescription>
              {inspectLog ? new Date(inspectLog.created_at).toLocaleString() : ""}
            </DialogDescription>
          </DialogHeader>
          {inspectLog && (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{inspectLog.entity_type}</Badge>
                <span className="font-medium">
                  {entityNameById.get(inspectLog.entity_id) ?? inspectLog.entity_id}
                </span>
                <Badge variant="outline" className={statusPillTone(inspectLog.action)}>
                  {inspectLog.action}
                </Badge>
              </div>
              <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 text-xs space-y-1">
                <div>
                  <span className="text-muted-foreground">Entity ID: </span>
                  <span className="font-mono">{inspectLog.entity_id}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Moderator ID: </span>
                  <span className="font-mono">{inspectLog.moderator_id}</span>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Reason / Note</p>
                <p className="text-sm whitespace-pre-wrap">{inspectLog.reason ?? "—"}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Plugin purchases & manual/offline payment approvals across every status. */
function MarketplacePaymentsPanel({
  payments,
  isLoading,
  isFetching,
  onRefresh,
  onChanged,
}: {
  payments: MarketplacePaymentRow[];
  isLoading: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  onChanged: () => void;
}) {
  const decide = useServerFn(decidePluginPayment);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmDecision, setConfirmDecision] = useState<{
    payment: MarketplacePaymentRow;
    approve: boolean;
  } | null>(null);
  const [inspectPayment, setInspectPayment] = useState<MarketplacePaymentRow | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter === "paid") {
        if (!["paid", "succeeded", "completed"].includes(p.status)) return false;
      } else if (statusFilter !== "all" && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [p.plugins?.name, p.workspaces?.name, p.gateway_reference, p.gateway, p.status].some(
        (v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(q),
      );
    });
  }, [payments, search, statusFilter]);
  const pager = usePagedList(filtered, 10);

  const act = useMutation({
    mutationFn: (v: { purchaseId: string; approve: boolean }) => decide({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.approve ? "Payment confirmed. License issued." : "Payment rejected.");
      setConfirmDecision(null);
      onChanged();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Action failed"),
  });

  return (
    <div className="space-y-3">
      <OpsToolbar
        search={search}
        onSearch={(next) => {
          setSearch(next);
          pager.reset();
        }}
        placeholder="Search plugin, workspace, gateway, or reference..."
        isFetching={isFetching}
        onRefresh={onRefresh}
        filters={
          <Select
            value={statusFilter}
            onValueChange={(next) => {
              setStatusFilter(next);
              pager.reset();
            }}
          >
            <SelectTrigger className="h-10 w-[195px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All purchases ({payments.length})</SelectItem>
              <SelectItem value="awaiting_payment">Awaiting confirmation</SelectItem>
              <SelectItem value="paid">Paid / Completed</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Marketplace plugin payments ({filtered.length})
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Confirm or reject awaiting offline transfers, and audit completed Stripe, PayPal, or
            manual license purchases.
          </p>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Plugin</TableHead>
                <TableHead className="whitespace-nowrap">Workspace</TableHead>
                <TableHead className="whitespace-nowrap">Gateway</TableHead>
                <TableHead className="whitespace-nowrap">Reference</TableHead>
                <TableHead className="whitespace-nowrap">Status</TableHead>
                <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                <TableHead className="whitespace-nowrap">Purchased</TableHead>
                <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    Loading purchases…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    {payments.length === 0
                      ? "No marketplace plugin purchases recorded yet."
                      : "No payments match your filters."}
                  </TableCell>
                </TableRow>
              ) : (
                pager.rows.map((p) => {
                  const awaiting = p.status === "awaiting_payment";
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {p.plugins?.name ?? p.metadata?.plugin_name ?? "Plugin"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {p.workspaces?.name ?? "Workspace"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className="capitalize">
                          {p.gateway === "manual"
                            ? "Bank / invoice"
                            : (p.gateway ?? "custom").replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {p.gateway_reference ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className={statusPillTone(p.status)}>
                          {formatStatusLabel(p.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                        {(p.amount_cents / 100).toFixed(2)} {p.currency}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(p.purchased_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="gap-1.5"
                            onClick={() => setInspectPayment(p)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </Button>
                          {awaiting && (
                            <>
                              <Button
                                size="sm"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={act.isPending}
                                onClick={() => setConfirmDecision({ payment: p, approve: true })}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                                disabled={act.isPending}
                                onClick={() => setConfirmDecision({ payment: p, approve: false })}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
        {pager.total > 0 && (
          <ProPagination
            className="border-t border-[var(--hairline)] px-4 py-3"
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPage={pager.setPage}
            onPageSize={pager.setPageSize}
            pageSizes={[10, 25, 50]}
            itemLabel="payments"
          />
        )}
      </Card>

      {/* Payment confirmation AlertDialog */}
      <AlertDialog
        open={!!confirmDecision}
        onOpenChange={(o) => !o && !act.isPending && setConfirmDecision(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmDecision?.approve
                ? "Confirm plugin payment & issue license?"
                : "Reject this payment?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDecision
                ? `${confirmDecision.payment.plugins?.name ?? "Plugin"} · ${
                    confirmDecision.payment.workspaces?.name ?? "Workspace"
                  } · ${(confirmDecision.payment.amount_cents / 100).toFixed(2)} ${
                    confirmDecision.payment.currency
                  }`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={act.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmDecision?.approve ? undefined : buttonVariants({ variant: "destructive" })
              }
              disabled={act.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!confirmDecision) return;
                act.mutate({
                  purchaseId: confirmDecision.payment.id,
                  approve: confirmDecision.approve,
                });
              }}
            >
              {act.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {confirmDecision?.approve ? "Confirm payment" : "Reject payment"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Payment details modal */}
      <Dialog open={!!inspectPayment} onOpenChange={(o) => !o && setInspectPayment(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Purchase details</DialogTitle>
            <DialogDescription>
              {inspectPayment?.plugins?.name ?? "Plugin"} ·{" "}
              {inspectPayment?.workspaces?.name ?? "Workspace"}
            </DialogDescription>
          </DialogHeader>
          {inspectPayment && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-control border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3">
                <div>
                  <span className="text-muted-foreground">Status:</span>{" "}
                  <strong>{formatStatusLabel(inspectPayment.status)}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Gateway:</span>{" "}
                  <strong>{inspectPayment.gateway ?? "—"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Amount:</span>{" "}
                  <strong>
                    {(inspectPayment.amount_cents / 100).toFixed(2)} {inspectPayment.currency}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Net / Fee:</span>{" "}
                  <strong>
                    {((inspectPayment.net_cents ?? 0) / 100).toFixed(2)} /{" "}
                    {((inspectPayment.fee_cents ?? 0) / 100).toFixed(2)} {inspectPayment.currency}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Reference:</span>{" "}
                  <code className="font-mono">{inspectPayment.gateway_reference ?? "—"}</code>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">License ID:</span>{" "}
                  <code className="font-mono">{inspectPayment.license_id ?? "—"}</code>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

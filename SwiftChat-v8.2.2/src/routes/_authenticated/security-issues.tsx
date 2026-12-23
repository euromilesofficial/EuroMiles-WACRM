import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Eye, RefreshCcw, ShieldAlert } from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchBox } from "@/shared/components/search-box";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProPagination } from "@/components/ui/pro-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";
import { UnavailableSignalsBanner } from "@/components/security/unavailable-signals-banner";
import {
  getSecurityScan,
  type IssueSeverity,
  type IssueStatus,
  type SecurityIssue,
  type SurfaceStatus,
} from "@/lib/security/security-issues.functions";

export const Route = createFileRoute("/_authenticated/security-issues")({
  staticData: { breadcrumb: "Security Issues" },
  head: () => ({
    meta: [
      { title: "Security Issues" },
      {
        name: "description",
        content:
          "Actionable security findings with live status for every protected policy, hook, and endpoint.",
      },
      { property: "og:title", content: "Security Issues" },
      {
        property: "og:description",
        content:
          "Actionable security findings with live status for every protected policy, hook, and endpoint.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SecurityIssuesPage,
});

const SEV_CLASS: Record<IssueSeverity, string> = {
  critical: "bg-destructive/15 text-destructive border-destructive/30",
  high: "bg-destructive/10 text-destructive border-destructive/25",
  medium: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  low: "bg-muted text-muted-foreground border-border",
  info: "bg-muted text-muted-foreground border-border",
};

function formatRelativeTime(iso: string, language: string, justNowLabel: string) {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (Math.abs(diffSec) < 30) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(language || "en", { numeric: "auto" });
  const absMin = Math.round(Math.abs(diffSec) / 60);
  if (absMin < 60) return rtf.format(Math.round(diffSec / 60), "minute");
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

const STATUS_META: Record<
  IssueStatus,
  {
    labelKey:
      | "routes.securityIssues.statuses.action_required"
      | "routes.securityIssues.statuses.monitor"
      | "routes.securityIssues.statuses.passing";
    className: string;
    Icon: typeof CheckCircle2;
  }
> = {
  action_required: {
    labelKey: "routes.securityIssues.statuses.action_required",
    className: "bg-destructive/10 text-destructive border-destructive/25",
    Icon: ShieldAlert,
  },
  monitor: {
    labelKey: "routes.securityIssues.statuses.monitor",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    Icon: Eye,
  },
  passing: {
    labelKey: "routes.securityIssues.statuses.passing",
    className: "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    Icon: CheckCircle2,
  },
};

const SURFACE_META: Record<
  SurfaceStatus["status"],
  {
    labelKey:
      | "routes.securityIssues.surfacesStatus.protected"
      | "routes.securityIssues.surfacesStatus.degraded"
      | "routes.securityIssues.surfacesStatus.unprotected";
    className: string;
  }
> = {
  protected: {
    labelKey: "routes.securityIssues.surfacesStatus.protected",
    className: "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
  degraded: {
    labelKey: "routes.securityIssues.surfacesStatus.degraded",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  unprotected: {
    labelKey: "routes.securityIssues.surfacesStatus.unprotected",
    className: "bg-destructive/10 text-destructive border-destructive/25",
  },
};

const ACK_KEY = "swiftchat.security-issues.applied";
const AUTO_KEY = "swiftchat.security-issues.auto-rescan";

function readAck(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(ACK_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function SecurityIssuesPage() {
  const { t, i18n } = useTranslation("settings");
  const runScan = useServerFn(getSecurityScan);
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } = useQuery({
    queryKey: ["security-issues-scan"],
    queryFn: () => runScan(),
    refetchInterval: 60_000,
  });

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<IssueStatus | "all">("all");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [applied, setApplied] = useState<Record<string, string>>({});
  const [autoRescan, setAutoRescan] = useState(true);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setApplied(readAck());
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(AUTO_KEY);
      if (stored !== null) setAutoRescan(stored === "1");
    }
  }, []);

  const persistApplied = (next: Record<string, string>) => {
    setApplied(next);
    try {
      window.localStorage.setItem(ACK_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const toggleAuto = (v: boolean) => {
    setAutoRescan(v);
    try {
      window.localStorage.setItem(AUTO_KEY, v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const runRescan = async (): Promise<number | null> => {
    const res = await refetch();
    if (res.error) {
      toast.error(t("routes.securityIssues.toasts.scanFailed"), {
        description: (res.error as Error).message,
      });
      return null;
    }
    // Drop acknowledgements for findings the fresh scan now reports as passing.
    const fresh = res.data;
    if (fresh) {
      const stillOpen = new Set(
        fresh.issues.filter((i) => i.status !== "passing").map((i) => i.id),
      );
      const next = Object.fromEntries(
        Object.entries(readAck()).filter(([id]) => stillOpen.has(id)),
      );
      persistApplied(next);
    }
    return fresh?.summary?.action_required ?? 0;
  };

  const handleRerun = async () => {
    const found = await runRescan();
    if (found === null) return;
    toast.success(t("routes.securityIssues.toasts.scanComplete"), {
      description:
        found > 0
          ? t("routes.securityIssues.toasts.findingsNeedAttention", { count: found })
          : t("routes.securityIssues.toasts.noneNeedAttention"),
    });
  };

  const selectedIds = useMemo(
    () =>
      Object.entries(selected)
        .filter(([, v]) => v)
        .map(([id]) => id),
    [selected],
  );

  const handleApplySelected = async () => {
    if (selectedIds.length === 0) return;
    setApplying(true);
    try {
      const stamp = new Date().toISOString();
      const next = { ...readAck() };
      for (const id of selectedIds) next[id] = stamp;
      persistApplied(next);
      setSelected({});
      toast.success(t("routes.securityIssues.toasts.markedApplied", { count: selectedIds.length }));

      if (autoRescan) {
        const found = await runRescan();
        if (found !== null) {
          toast.success(t("routes.securityIssues.toasts.rescanComplete"), {
            description:
              found > 0
                ? t("routes.securityIssues.toasts.stillNeedAttention", { count: found })
                : t("routes.securityIssues.toasts.allClear"),
          });
        }
      }
    } finally {
      setApplying(false);
    }
  };

  const issues = useMemo(() => {
    const list = data?.issues ?? [];
    const q = query.trim().toLowerCase();
    return list.filter((i) => {
      if (statusFilter !== "all" && i.status !== statusFilter) return false;
      if (!q) return true;
      return [i.title, i.detail, i.category, i.evidence].join(" ").toLowerCase().includes(q);
    });
  }, [data, query, statusFilter]);

  const issuesPagination = useClientPagination(issues, 10);
  const surfacesPagination = useClientPagination(data?.surfaces ?? [], 10);

  const s = data?.summary;

  return (
    <div className="flex flex-col min-h-screen">
      <AppTopbar
        title={t("routes.securityIssues.title")}
        subtitle={t("routes.securityIssues.subtitle")}
        actions={
          <Button variant="outline" onClick={handleRerun} disabled={isFetching}>
            <RefreshCcw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            {isFetching
              ? t("routes.securityIssues.scanning")
              : t("routes.securityIssues.rerunScan")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-base text-muted-foreground">
            {data
              ? t("routes.securityIssues.lastScanned", {
                  when: formatRelativeTime(
                    data.generated_at,
                    i18n.language,
                    t("enterpriseSecurity.justNow"),
                  ),
                })
              : t("routes.securityIssues.runningScan")}
          </p>
          <div className="flex items-center gap-2">
            <Switch id="auto-rescan" checked={autoRescan} onCheckedChange={toggleAuto} />
            <Label htmlFor="auto-rescan" className="text-base text-muted-foreground">
              {t("routes.securityIssues.autoRescanLabel")}
            </Label>
          </div>
        </div>

        <UnavailableSignalsBanner signals={data?.unavailable} />

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <SummaryTile
            label={t("routes.securityIssues.statuses.action_required")}
            value={s?.action_required}
            tone="danger"
            loading={isLoading}
          />
          <SummaryTile
            label={t("routes.securityIssues.statuses.monitor")}
            value={s?.monitor}
            tone="warn"
            loading={isLoading}
          />
          <SummaryTile
            label={t("routes.securityIssues.statuses.passing")}
            value={s?.passing}
            tone="ok"
            loading={isLoading}
          />
          <SummaryTile
            label={t("routes.securityIssues.summary.protectedSurfaces")}
            value={s?.protected_surfaces}
            tone="ok"
            loading={isLoading}
          />
          <SummaryTile
            label={t("routes.securityIssues.summary.atRiskSurfaces")}
            value={s?.unprotected_surfaces}
            tone="danger"
            loading={isLoading}
          />
        </div>

        {Boolean(error) && (
          <Card className="border-destructive/30">
            <CardContent className="p-4 flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {t("routes.securityIssues.loadError")}
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="findings" className="space-y-4">
          <TabsList>
            <TabsTrigger value="findings">
              {t("routes.securityIssues.tabs.findings")}
              {s ? ` (${s.total})` : ""}
            </TabsTrigger>
            <TabsTrigger value="surfaces">
              {t("routes.securityIssues.tabs.surfaces")}
              {data ? ` (${data.surfaces.length})` : ""}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="findings" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <SearchBox
                size="sm"
                value={query}
                onValueChange={(next) => {
                  setQuery(next);
                  issuesPagination.onPage(1);
                }}
                placeholder={t("routes.securityIssues.searchPlaceholder")}
                aria-label={t("routes.securityIssues.searchPlaceholder")}
                className="flex-1"
              />
              <Select
                value={statusFilter}
                onValueChange={(next) => {
                  setStatusFilter(next as IssueStatus | "all");
                  issuesPagination.onPage(1);
                }}
              >
                <SelectTrigger
                  className="w-full sm:w-[210px] h-9"
                  aria-label={t("routes.securityIssues.filterAriaLabel")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("routes.securityIssues.filterAll")}</SelectItem>
                  <SelectItem value="action_required">
                    {t("routes.securityIssues.statuses.action_required")}
                  </SelectItem>
                  <SelectItem value="monitor">
                    {t("routes.securityIssues.statuses.monitor")}
                  </SelectItem>
                  <SelectItem value="passing">
                    {t("routes.securityIssues.statuses.passing")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {selectedIds.length > 0 && (
              <Card className="border-primary/30">
                <CardContent className="p-3 flex flex-wrap items-center gap-3">
                  <span className="text-base">
                    {t("routes.securityIssues.selectedCount", { count: selectedIds.length })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {autoRescan
                      ? t("routes.securityIssues.autoRescanOnHint")
                      : t("routes.securityIssues.autoRescanOffHint")}
                  </span>
                  <div className="ml-auto flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelected({})}
                      disabled={applying}
                    >
                      {t("routes.securityIssues.clear")}
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleApplySelected}
                      disabled={applying || isFetching}
                    >
                      {applying ? <RefreshCcw className="h-4 w-4 animate-spin" /> : null}
                      {applying
                        ? t("routes.securityIssues.applying")
                        : t("routes.securityIssues.applySelected")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {isLoading && (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 w-full" />
                ))}
              </div>
            )}

            {!isLoading && issues.length === 0 && (
              <Card>
                <CardContent className="p-8 text-center text-base text-muted-foreground">
                  {t("routes.securityIssues.emptyFiltered")}
                </CardContent>
              </Card>
            )}

            <div className="space-y-3">
              {issuesPagination.pageItems.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  selected={Boolean(selected[issue.id])}
                  appliedAt={applied[issue.id]}
                  scannedAt={dataUpdatedAt}
                  onSelectedChange={(v) => setSelected((prev) => ({ ...prev, [issue.id]: v }))}
                />
              ))}
            </div>

            {!isLoading && issuesPagination.total > 0 && (
              <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-2)] px-4 py-3">
                <ProPagination
                  page={issuesPagination.page}
                  pageSize={issuesPagination.pageSize}
                  total={issuesPagination.total}
                  pageSizes={[10, 25, 50]}
                  itemLabel={t("routes.securityIssues.findingsLabel")}
                  onPage={issuesPagination.onPage}
                  onPageSize={issuesPagination.onPageSize}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="surfaces" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("routes.securityIssues.surfacesCard.title")}
                </CardTitle>
                <CardDescription>
                  {t("routes.securityIssues.surfacesCard.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {isLoading ? (
                  <div className="p-4 space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {surfacesPagination.pageItems.map((sf) => {
                      const meta = SURFACE_META[sf.status];
                      return (
                        <li
                          key={sf.id}
                          className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 p-4"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-base truncate">{sf.name}</span>
                              <Badge variant="outline" className="uppercase text-[11px]">
                                {sf.kind}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{sf.guard}</p>
                            <p className="text-xs text-muted-foreground mt-1">{sf.note}</p>
                          </div>
                          <Badge variant="outline" className={meta.className}>
                            {t(meta.labelKey)}
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
              {!isLoading && surfacesPagination.total > 0 && (
                <ProPagination
                  className="border-t border-[var(--hairline)] px-4 py-3"
                  page={surfacesPagination.page}
                  pageSize={surfacesPagination.pageSize}
                  total={surfacesPagination.total}
                  pageSizes={[10, 25, 50]}
                  itemLabel={t("routes.securityIssues.surfacesLabel")}
                  onPage={surfacesPagination.onPage}
                  onPageSize={surfacesPagination.onPageSize}
                />
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function IssueCard({
  issue,
  selected,
  appliedAt,
  scannedAt,
  onSelectedChange,
}: {
  issue: SecurityIssue;
  selected: boolean;
  appliedAt?: string;
  scannedAt?: number;
  onSelectedChange: (v: boolean) => void;
}) {
  const { t } = useTranslation("settings");
  const meta = STATUS_META[issue.status];
  const Icon = meta.Icon;
  const selectable = issue.status !== "passing";
  const severityLabel = (sev: IssueSeverity) => {
    if (sev === "critical") return t("routes.securityIssues.severities.critical");
    if (sev === "high") return t("routes.securityIssues.severities.high");
    if (sev === "medium") return t("routes.securityIssues.severities.medium");
    if (sev === "low") return t("routes.securityIssues.severities.low");
    return t("routes.securityIssues.severities.info");
  };
  return (
    <Card className={issue.status === "action_required" ? "border-destructive/30" : undefined}>
      <CardContent className="p-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {selectable && (
            <Checkbox
              checked={selected}
              onCheckedChange={(v) => onSelectedChange(v === true)}
              aria-label={t("routes.securityIssues.card.selectAria", { title: issue.title })}
            />
          )}
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          <h2 className="font-medium text-base flex-1 min-w-0">{issue.title}</h2>
          {appliedAt &&
            (scannedAt && scannedAt > Date.parse(appliedAt) ? (
              // A scan ran after the fix was marked and still fails: say so
              // instead of "awaiting verification" forever.
              <Badge variant="outline" className="bg-warning/10 text-warning border-warning/25">
                {t("routes.securityIssues.card.fixNotDetectedBadge")}
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/25">
                {t("routes.securityIssues.card.fixAppliedBadge")}
              </Badge>
            ))}
          <Badge variant="outline" className={SEV_CLASS[issue.severity]}>
            {severityLabel(issue.severity)}
          </Badge>
          <Badge variant="outline" className={meta.className}>
            {t(meta.labelKey)}
          </Badge>
          <Badge variant="outline">{issue.category}</Badge>
        </div>
        <p className="text-base text-muted-foreground">{issue.detail}</p>
        <p className="text-xs">
          <span className="text-muted-foreground">
            {t("routes.securityIssues.card.evidenceLabel")}{" "}
          </span>
          {issue.evidence}
        </p>
        {issue.status !== "passing" && (
          <p className="text-xs">
            <span className="text-muted-foreground">
              {t("routes.securityIssues.card.fixLabel")}{" "}
            </span>
            {issue.remediation}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryTile({
  label,
  value,
  tone,
  loading,
}: {
  label: string;
  value?: number;
  tone: "ok" | "warn" | "danger";
  loading?: boolean;
}) {
  const toneClass =
    tone === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "text-destructive";
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-muted-foreground uppercase text-[11px]">{label}</div>
        {loading ? (
          <Skeleton className="h-7 w-10 mt-1" />
        ) : (
          <div className={`text-2xl font-semibold  ${toneClass}`}>{value ?? 0}</div>
        )}
      </CardContent>
    </Card>
  );
}

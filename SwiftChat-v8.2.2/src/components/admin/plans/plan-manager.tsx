import { confirmDialog } from "@/components/ui/confirm-dialog-host";
/**
 * Plan manager — super-admin CRUD UI over `public.plans`.
 *
 * Uses server-side RLS to enforce the super-admin gate: non-privileged users
 * see an empty list on read and get a permission error on write.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Plus,
  Pencil,
  Eye,
  EyeOff,
  Trash2,
  Star,
  Loader2,
  Link2,
  Package,
  CheckCircle2,
  Globe,
  Clock,
  Copy,
  Calendar,
  MoreHorizontal,
  LayoutGrid,
  List,
  Sparkles,
} from "lucide-react";

import { listAllPlans, upsertPlan, setPlanActive, deletePlan } from "@/lib/billing/plans.functions";
import { Button, footerButtonSizing } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/shared/components/page-header";
import { StatCard } from "@/shared/components/stat-card";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { SearchBox } from "@/shared/components/search-box";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PlanGatewayLinksDialog } from "./plan-gateway-links-dialog";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";

type PlanRow = {
  id: string;
  code: string;
  name: string;
  tier: string;
  description: string | null;
  tagline: string | null;
  badge: string | null;
  cta_label: string | null;
  price_cents: number;
  currency: string;
  interval: "month" | "year" | "lifetime";
  trial_days: number;
  features: Record<string, unknown>;
  limits: Record<string, unknown>;
  is_active: boolean;
  is_public: boolean;
  is_custom: boolean;
  highlight: boolean;
  sort_order: number;
  monthly_plan_code: string | null;
};

const emptyPlan: Partial<PlanRow> = {
  code: "",
  name: "",
  tier: "custom",
  description: "",
  tagline: "",
  badge: null,
  cta_label: null,
  price_cents: 0,
  currency: "USD",
  interval: "month",
  trial_days: 0,
  features: {},
  limits: {},
  is_active: true,
  is_public: true,
  is_custom: false,
  highlight: false,
  sort_order: 100,
};

function fmt(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

type IntervalFilter = "all" | "month" | "year" | "lifetime";
type StatusFilter = "all" | "active" | "inactive" | "public" | "hidden";
type ViewMode = "cards" | "table";

const INTERVAL_ORDER: PlanRow["interval"][] = ["month", "year", "lifetime"];

const LIMIT_LABELS: Record<string, string> = {
  messages_per_month: "Messages / mo",
  whatsapp_messages_per_month: "WA messages / mo",
  contacts: "Contacts",
  seats: "Team seats",
  channels: "Channels",
  workspaces: "Workspaces",
  ai_credits: "AI credits",
  workflows: "Workflows",
  chatbots: "Chatbots",
  agents: "Agents",
};

const PRIORITY_LIMIT_KEYS = [
  "seats",
  "messages_per_month",
  "whatsapp_messages_per_month",
  "contacts",
  "channels",
  "ai_credits",
  "workflows",
  "chatbots",
];

function formatLimitLabel(key: string): string {
  if (LIMIT_LABELS[key]) return LIMIT_LABELS[key];
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatLimitValue(val: unknown): string {
  if (val === -1 || val === null || val === "unlimited") return "Unlimited";
  if (typeof val === "number") return val.toLocaleString("en-US");
  if (typeof val === "boolean") return val ? "Included" : "—";
  return String(val ?? "—");
}

function summarizePlanQuotas(p: PlanRow) {
  const entries = Object.entries(p.limits ?? {}).filter(([, v]) => v !== undefined);
  entries.sort(([a], [b]) => {
    const ai = PRIORITY_LIMIT_KEYS.indexOf(a);
    const bi = PRIORITY_LIMIT_KEYS.indexOf(b);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });
  const topLimits = entries.slice(0, 3).map(([k, v]) => ({
    key: k,
    label: formatLimitLabel(k),
    value: formatLimitValue(v),
  }));
  const enabledFeatures = Object.values(p.features ?? {}).filter(Boolean).length;
  return { topLimits, extraLimitCount: Math.max(0, entries.length - 3), enabledFeatures };
}

function intervalUnit(interval: PlanRow["interval"]) {
  if (interval === "month") return "mo";
  if (interval === "year") return "yr";
  return "once";
}

function duplicateDraft(p: PlanRow): Partial<PlanRow> {
  return {
    ...p,
    id: undefined,
    code: `${p.code}_copy`,
    name: `${p.name} (Copy)`,
    is_public: false,
  };
}

function PlanActionMenu({
  plan,
  onEdit,
  onDuplicate,
  onGateways,
  onToggleActive,
  onArchive,
  editLabel,
  gatewaysLabel,
  archiveLabel,
}: {
  plan: PlanRow;
  onEdit: () => void;
  onDuplicate: () => void;
  onGateways: () => void;
  onToggleActive: () => void;
  onArchive: () => void;
  editLabel: string;
  gatewaysLabel: string;
  archiveLabel: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="iconSM" variant="ghost" aria-label={`More actions for ${plan.name}`}>
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil className="w-3.5 h-3.5 mr-2" />
          {editLabel}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate}>
          <Copy className="w-3.5 h-3.5 mr-2" />
          Duplicate plan
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onGateways}>
          <Link2 className="w-3.5 h-3.5 mr-2" />
          {gatewaysLabel}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onToggleActive}>
          {plan.is_active ? (
            <>
              <EyeOff className="w-3.5 h-3.5 mr-2" />
              Pause plan
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5 mr-2" />
              Activate plan
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onArchive}>
          <Trash2 className="w-3.5 h-3.5 mr-2" />
          {archiveLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PlanCard({
  plan: p,
  onEdit,
  onDuplicate,
  onGateways,
  onToggleActive,
  onArchive,
  labels,
}: {
  plan: PlanRow;
  onEdit: () => void;
  onDuplicate: () => void;
  onGateways: () => void;
  onToggleActive: () => void;
  onArchive: () => void;
  labels: {
    edit: string;
    gateways: string;
    archive: string;
    hidden: string;
    custom: string;
  };
}) {
  const { topLimits, extraLimitCount, enabledFeatures } = useMemo(
    () => summarizePlanQuotas(p),
    [p],
  );

  return (
    <article
      className={cn(
        "layer-2 rounded-[16px] p-5 flex flex-col justify-between gap-4 transition-colors",
        p.highlight && "border-2 border-[var(--brand-primary)]",
        !p.is_active && "opacity-75",
      )}
    >
      <div className="space-y-4">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={cn(
                "grid place-items-center w-9 h-9 rounded-[10px] shrink-0",
                p.highlight
                  ? "bg-[var(--brand-soft)] text-[var(--brand-primary)]"
                  : "bg-[var(--bg-recessed)] text-muted-foreground",
              )}
            >
              {p.highlight ? (
                <Star className="w-4 h-4 fill-current" />
              ) : (
                <Package className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-display font-semibold text-base text-foreground truncate">
                  {p.name}
                </h4>
                {p.badge && (
                  <Badge variant="brand" size="xs">
                    {p.badge}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                <span className="capitalize">{p.tier}</span>
                <span aria-hidden>·</span>
                <code className="font-mono text-[11px] truncate">{p.code}</code>
              </div>
            </div>
          </div>

          <PlanActionMenu
            plan={p}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onGateways={onGateways}
            onToggleActive={onToggleActive}
            onArchive={onArchive}
            editLabel={labels.edit}
            gatewaysLabel={labels.gateways}
            archiveLabel={labels.archive}
          />
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={p.is_active ? "success" : "neutral"} size="xs" dot>
            {p.is_active ? "Active" : "Paused"}
          </Badge>
          {p.is_public ? (
            <Badge variant="outline" size="xs">
              Public
            </Badge>
          ) : (
            <Badge variant="outline" size="xs">
              {labels.hidden}
            </Badge>
          )}
          {p.is_custom && (
            <Badge variant="purple" size="xs">
              {labels.custom}
            </Badge>
          )}
          {p.trial_days > 0 && (
            <Badge variant="info" size="xs">
              {p.trial_days}d free trial
            </Badge>
          )}
        </div>

        {/* Price & Tagline */}
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-semibold tabular-nums text-foreground">
              {fmt(p.price_cents, p.currency)}
            </span>
            <span className="text-xs text-muted-foreground">/{intervalUnit(p.interval)}</span>
            {p.price_cents === 0 && (
              <Badge variant="neutral" size="xs" className="ml-1">
                Free
              </Badge>
            )}
          </div>
          <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-2 min-h-[2.4rem]">
            {p.tagline || p.description || "No summary description configured yet."}
          </p>
        </div>

        {/* Limits & Entitlements Preview */}
        <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] uppercase text-muted-foreground font-medium">
            <span>Quotas & entitlements</span>
            <span className="inline-flex items-center gap-1 text-foreground tabular-nums">
              <Sparkles className="w-3 h-3 text-[var(--brand-primary)]" />
              {enabledFeatures} features
            </span>
          </div>
          {topLimits.length > 0 ? (
            <div className="grid grid-cols-1 gap-1.5 pt-0.5">
              {topLimits.map((lim) => (
                <div key={lim.key} className="flex items-center justify-between text-xs gap-2">
                  <span className="text-muted-foreground truncate">{lim.label}</span>
                  <span className="font-medium text-foreground tabular-nums shrink-0">
                    {lim.value}
                  </span>
                </div>
              ))}
              {extraLimitCount > 0 && (
                <div className="text-[11px] text-muted-foreground">
                  +{extraLimitCount} more limit{extraLimitCount === 1 ? "" : "s"}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">
              {p.is_custom
                ? "Custom contractual limits configured per tenant."
                : "Default platform quotas apply."}
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--hairline)] flex items-center gap-2">
        <Button variant="outline" className="flex-1" onClick={onEdit}>
          <Pencil className="w-3.5 h-3.5" />
          {labels.edit}
        </Button>
        <Button variant="ghost" onClick={onGateways}>
          <Link2 className="w-3.5 h-3.5" />
          Gateways
        </Button>
      </div>
    </article>
  );
}

export function PlanManager() {
  const { t: tx } = useTranslation("admin");
  // New plans are priced in the platform default currency, not hardcoded USD.
  const platformCurrency = useTenantCurrency();
  const list = useServerFn(listAllPlans);
  const upsert = useServerFn(upsertPlan);
  const toggle = useServerFn(setPlanActive);
  const del = useServerFn(deletePlan);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => list(),
  });

  const [editing, setEditing] = useState<Partial<PlanRow> | null>(null);
  const [gatewayPlan, setGatewayPlan] = useState<PlanRow | null>(null);
  const [search, setSearch] = useState("");
  const [intervalFilter, setIntervalFilter] = useState<IntervalFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");

  const saveMut = useMutation({
    mutationFn: (input: Partial<PlanRow>) => upsert({ data: input as never }),
    onSuccess: () => {
      toast.success(tx("planManager.toastPlanSaved"));
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      setEditing(null);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const toggleMut = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggle({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "plans"] }),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("planManager.toastPlanArchived"));
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
    },
  });

  const plans = (query.data ?? []) as PlanRow[];

  const stats = useMemo(() => {
    let active = 0;
    let publicCount = 0;
    let trialCount = 0;
    let monthCount = 0;
    let yearCount = 0;
    let lifetimeCount = 0;
    for (const p of plans) {
      if (p.is_active) active++;
      if (p.is_public) publicCount++;
      if (p.trial_days > 0) trialCount++;
      if (p.interval === "month") monthCount++;
      else if (p.interval === "year") yearCount++;
      else if (p.interval === "lifetime") lifetimeCount++;
    }
    return {
      total: plans.length,
      active,
      inactive: plans.length - active,
      publicCount,
      hiddenCount: plans.length - publicCount,
      trialCount,
      monthCount,
      yearCount,
      lifetimeCount,
    };
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter((p) => {
      if (intervalFilter !== "all" && p.interval !== intervalFilter) return false;
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (statusFilter === "public" && !p.is_public) return false;
      if (statusFilter === "hidden" && p.is_public) return false;
      if (q) {
        const hay = `${p.name} ${p.code} ${p.tier} ${p.tagline ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [plans, search, intervalFilter, statusFilter]);

  const grouped = useMemo(() => {
    const g: Partial<Record<PlanRow["interval"], PlanRow[]>> = {};
    for (const p of filteredPlans) (g[p.interval] ??= []).push(p);
    return INTERVAL_ORDER.filter((iv) => (g[iv]?.length ?? 0) > 0).map(
      (iv) => [iv, g[iv]!] as const,
    );
  }, [filteredPlans]);

  const hasFilters = search.trim() !== "" || intervalFilter !== "all" || statusFilter !== "all";

  const intervalOptions = useMemo(() => {
    const opts: { value: IntervalFilter; label: string }[] = [
      { value: "all", label: `All (${stats.total})` },
      { value: "month", label: `Monthly (${stats.monthCount})` },
      { value: "year", label: `Yearly (${stats.yearCount})` },
    ];
    if (stats.lifetimeCount > 0) {
      opts.push({ value: "lifetime", label: `Lifetime (${stats.lifetimeCount})` });
    }
    return opts;
  }, [stats]);

  const archivePlan = async (p: PlanRow) => {
    if (await confirmDialog(`Archive "${p.name}"? Existing subscribers keep access.`)) {
      delMut.mutate(p.id);
    }
  };

  const actionLabels = {
    edit: tx("planManager.edit"),
    gateways: tx("planManager.paymentGateways"),
    archive: tx("planManager.archive"),
    hidden: tx("planManager.hidden"),
    custom: tx("planManager.custom"),
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={tx("planManager.subscriptionPlans")}
        description={tx("planManager.manageTiersPricingTrialsAnd")}
        actions={
          <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing({ ...emptyPlan, currency: platformCurrency })}>
                <Plus className="w-4 h-4" /> {tx("planManager.newPlan")}
              </Button>
            </DialogTrigger>
            <PlanFormDialog
              value={editing}
              onChange={setEditing}
              onSubmit={(v) => saveMut.mutate(v)}
              saving={saveMut.isPending}
            />
          </Dialog>
        }
      />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Plans"
          value={stats.total}
          icon={<Package className="w-4 h-4" />}
          tone="brand"
          loading={query.isLoading}
          timeframe={`${stats.monthCount} monthly · ${stats.yearCount} yearly`}
        />
        <StatCard
          label="Active Plans"
          value={stats.active}
          icon={<CheckCircle2 className="w-4 h-4" />}
          tone="success"
          loading={query.isLoading}
          timeframe={stats.inactive > 0 ? `${stats.inactive} paused` : "All plans active"}
        />
        <StatCard
          label="Public on Pricing"
          value={stats.publicCount}
          icon={<Globe className="w-4 h-4" />}
          tone="neutral"
          loading={query.isLoading}
          timeframe={`${stats.hiddenCount} hidden / internal`}
        />
        <StatCard
          label="With Free Trial"
          value={stats.trialCount}
          icon={<Clock className="w-4 h-4" />}
          tone="brand"
          loading={query.isLoading}
          timeframe="Trial days configured"
        />
      </div>

      {/* Filter, Search & View Toolbar */}
      {plans.length > 0 && (
        <div className="layer-2 p-3 flex flex-col xl:flex-row xl:items-center gap-3">
          <SearchBox
            value={search}
            onValueChange={setSearch}
            placeholder="Search plans by name, code, or tier..."
            size="sm"
            className="w-full xl:w-72 shrink-0 [&_input]:!h-10"
          />
          <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            <SegmentedControl
              ariaLabel="Filter plans by billing interval"
              size="sm"
              value={intervalFilter}
              onChange={setIntervalFilter}
              options={intervalOptions}
            />
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger className="h-10 w-[150px] text-[13px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All visibility</SelectItem>
                <SelectItem value="active">Active only</SelectItem>
                <SelectItem value="inactive">Paused only</SelectItem>
                <SelectItem value="public">Public only</SelectItem>
                <SelectItem value="hidden">Hidden only</SelectItem>
              </SelectContent>
            </Select>
            <SegmentedControl
              ariaLabel="Switch plan layout view"
              size="sm"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "cards", label: "Cards", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                { value: "table", label: "Table", icon: <List className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
        </div>
      )}

      {query.isLoading ? (
        <div className="layer-2 p-8 flex items-center gap-2 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> {tx("planManager.loadingPlans")}
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--control-border-hover)] p-10 text-center text-base text-muted-foreground">
          {tx("planManager.noPlansYetCreateYour")}
        </div>
      ) : grouped.length === 0 ? (
        <div className="layer-2 p-10 text-center space-y-3">
          <p className="text-base text-muted-foreground">
            No plans match your current search or filter criteria.
          </p>
          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setIntervalFilter("all");
                setStatusFilter("all");
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
      ) : (
        grouped.map(([interval, rows]) => (
          <section key={interval} className="space-y-3">
            <header className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2.5">
                <span className="grid place-items-center w-7 h-7 rounded-[8px] bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <h3 className="font-display font-semibold capitalize text-[15px]">
                  {tx("planManager.plans", { interval })}
                </h3>
              </div>
              <Badge variant="neutral" className="tabular-nums">
                {tx("planManager.plans2", { length: rows.length })}
              </Badge>
            </header>

            {viewMode === "cards" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {rows.map((p) => (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    onEdit={() => setEditing(p)}
                    onDuplicate={() => setEditing(duplicateDraft(p))}
                    onGateways={() => setGatewayPlan(p)}
                    onToggleActive={() => toggleMut.mutate({ id: p.id, is_active: !p.is_active })}
                    onArchive={() => archivePlan(p)}
                    labels={actionLabels}
                  />
                ))}
              </div>
            ) : (
              <div className="layer-2 overflow-hidden">
                <Table className="min-w-[780px] table-fixed">
                  <TableHeader className="bg-[var(--bg-group-header)]">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[36%] px-5">{tx("planManager.plan")}</TableHead>
                      <TableHead className="w-[13%]">{tx("planManager.tier")}</TableHead>
                      <TableHead className="w-[15%] text-right">
                        {tx("planManager.price")}
                      </TableHead>
                      <TableHead className="w-[10%] text-right">
                        {tx("planManager.trial")}
                      </TableHead>
                      <TableHead className="w-[16%]">{tx("planManager.visibility")}</TableHead>
                      <TableHead className="w-[10%] text-right px-5">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="px-5 py-3.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {p.highlight ? (
                              <span
                                className="mt-0.5 grid place-items-center w-6 h-6 rounded-[7px] bg-[var(--brand-soft)] text-[var(--brand-primary)] shrink-0"
                                title="Highlighted on pricing page"
                              >
                                <Star className="w-3.5 h-3.5 fill-current" />
                              </span>
                            ) : (
                              <span className="mt-0.5 grid place-items-center w-6 h-6 rounded-[7px] bg-[var(--bg-recessed)] bg-card border text-muted-foreground shrink-0">
                                <Package className="w-3.5 h-3.5" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-foreground truncate">
                                  {p.name}
                                </span>
                                {p.badge && (
                                  <Badge variant="brand" size="xs">
                                    {p.badge}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 min-w-0">
                                <code className="font-mono shrink-0">{p.code}</code>
                                {p.tagline && (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span className="truncate">{p.tagline}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-3.5">
                          <Badge variant="outline" size="xs" className="capitalize">
                            {p.tier}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3.5 text-right tabular-nums">
                          <span className="font-semibold text-foreground">
                            {fmt(p.price_cents, p.currency)}
                          </span>
                          <span className="text-xs text-muted-foreground ml-1">
                            /{intervalUnit(p.interval)}
                          </span>
                        </TableCell>
                        <TableCell className="py-3.5 text-right tabular-nums text-muted-foreground">
                          {p.trial_days > 0 ? (
                            <Badge variant="info" size="xs">
                              {p.trial_days}d
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={p.is_active ? "success" : "neutral"} size="xs" dot>
                              {p.is_active ? "Active" : "Paused"}
                            </Badge>
                            {!p.is_public && (
                              <Badge variant="outline" size="xs">
                                {tx("planManager.hidden")}
                              </Badge>
                            )}
                            {p.is_custom && (
                              <Badge variant="purple" size="xs">
                                {tx("planManager.custom")}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-5 py-3.5">
                          <div className="flex justify-end items-center gap-1">
                            <Button
                              size="iconSM"
                              variant="ghost"
                              onClick={() => setEditing(p)}
                              aria-label={tx("planManager.edit")}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <PlanActionMenu
                              plan={p}
                              onEdit={() => setEditing(p)}
                              onDuplicate={() => setEditing(duplicateDraft(p))}
                              onGateways={() => setGatewayPlan(p)}
                              onToggleActive={() =>
                                toggleMut.mutate({ id: p.id, is_active: !p.is_active })
                              }
                              onArchive={() => archivePlan(p)}
                              editLabel={actionLabels.edit}
                              gatewaysLabel={actionLabels.gateways}
                              archiveLabel={actionLabels.archive}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        ))
      )}

      {gatewayPlan && (
        <PlanGatewayLinksDialog
          planId={gatewayPlan.id}
          planName={gatewayPlan.name}
          open={gatewayPlan !== null}
          onOpenChange={(v) => !v && setGatewayPlan(null)}
        />
      )}
    </div>
  );
}

function PlanFormDialog({
  value,
  onChange,
  onSubmit,
  saving,
}: {
  value: Partial<PlanRow> | null;
  onChange: (v: Partial<PlanRow> | null) => void;
  onSubmit: (v: Partial<PlanRow>) => void;
  saving: boolean;
}) {
  const { t: tx } = useTranslation("admin");
  const platformCurrency = useTenantCurrency();
  if (!value) return null;
  const set = <K extends keyof PlanRow>(k: K, v: PlanRow[K]) => onChange({ ...value, [k]: v });
  const priceDollars = (value.price_cents ?? 0) / 100;

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{value.id ? "Edit plan" : "New plan"}</DialogTitle>
        <DialogDescription>
          Configure tier, billing interval, pricing, marketing badge, and JSON entitlements.
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
        <div className="space-y-1.5">
          <Label htmlFor="plan-code">{tx("planFormDialog.code")}</Label>
          <Input
            id="plan-code"
            value={value.code ?? ""}
            onChange={(e) => set("code", e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
            placeholder="professional_yearly"
            disabled={!!value.id}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-name">{tx("planFormDialog.displayName")}</Label>
          <Input
            id="plan-name"
            value={value.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
            placeholder={tx("planFormDialog.professional")}
          />
        </div>

        <div className="space-y-1.5">
          <Label>{tx("planFormDialog.tier")}</Label>
          <Select value={value.tier} onValueChange={(v) => set("tier", v as PlanRow["tier"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                "free",
                "starter",
                "professional",
                "growth",
                "business",
                "enterprise",
                "custom",
              ].map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{tx("planFormDialog.interval")}</Label>
          <Select
            value={value.interval}
            onValueChange={(v) => set("interval", v as PlanRow["interval"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="month">{tx("planFormDialog.monthly")}</SelectItem>
              <SelectItem value="year">{tx("planFormDialog.yearly")}</SelectItem>
              <SelectItem value="lifetime">{tx("planFormDialog.lifetime")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="price">
            {tx("planFormDialog.priceIn")} {value.currency ?? platformCurrency})
          </Label>
          <Input
            id="price"
            type="number"
            min="0"
            step="0.01"
            value={priceDollars}
            onChange={(e) =>
              set("price_cents", Math.round(parseFloat(e.target.value || "0") * 100))
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trial">{tx("planFormDialog.trialDays")}</Label>
          <Input
            id="trial"
            type="number"
            min="0"
            value={value.trial_days ?? 0}
            onChange={(e) => set("trial_days", parseInt(e.target.value || "0", 10))}
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="tagline">{tx("planFormDialog.tagline")}</Label>
          <Input
            id="tagline"
            value={value.tagline ?? ""}
            onChange={(e) => set("tagline", e.target.value)}
            placeholder={tx("planFormDialog.forGrowingTeamsThatNeed")}
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="desc">{tx("planFormDialog.description")}</Label>
          <RichTextarea
            id="desc"
            value={value.description ?? ""}
            onChange={(v) => set("description", v)}
            rows={2}
            placeholder={tx("planFormDialog.shortSummaryShownOnThe")}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="badge">{tx("planFormDialog.badge")}</Label>
          <Input
            id="badge"
            value={value.badge ?? ""}
            onChange={(e) => set("badge", e.target.value)}
            placeholder={tx("planFormDialog.mostPopular")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cta">{tx("planFormDialog.ctaLabel")}</Label>
          <Input
            id="cta"
            value={value.cta_label ?? ""}
            onChange={(e) => set("cta_label", e.target.value)}
            placeholder={tx("planFormDialog.startFreeTrial")}
          />
        </div>

        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ["is_active", "Active", "Available for new subscriptions"],
              ["is_public", "Public", "Show on pricing page"],
              ["highlight", "Highlight", "Emphasize on pricing page"],
              ["is_custom", "Custom / enterprise", "Contact-sales only"],
            ] as const
          ).map(([key, title, hint]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3  rounded-[12px] bg-card border px-3 py-2"
            >
              <div className="min-w-0">
                <div className="text-base font-semibold">{title}</div>
                <div className="text-xs text-muted-foreground">{hint}</div>
              </div>
              <Switch
                checked={!!value[key]}
                onCheckedChange={(v) => set(key, v as PlanRow[typeof key])}
                aria-label={title}
              />
            </div>
          ))}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="limits">{tx("planFormDialog.limitsJson")}</Label>
          <JsonField
            id="limits"
            value={value.limits ?? {}}
            onChange={(parsed) => set("limits", parsed as PlanRow["limits"])}
          />
          <p className="text-xs text-muted-foreground">
            {tx("planFormDialog.exampleMessagesPerMonth25000")}
          </p>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="features">{tx("planFormDialog.featuresJson")}</Label>
          <JsonField
            id="features"
            value={value.features ?? {}}
            onChange={(parsed) => set("features", parsed as PlanRow["features"])}
          />
        </div>
      </div>

      <DialogFooter className={footerButtonSizing}>
        <Button variant="outline" onClick={() => onChange(null)}>
          {tx("planFormDialog.cancel")}
        </Button>
        <Button onClick={() => onSubmit(value)} disabled={saving || !value.code || !value.name}>
          {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
          {tx("planFormDialog.savePlan")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/**
 * JSON textarea that keeps its own draft string so intermediate (invalid)
 * keystrokes are not clobbered by re-serializing the parsed object.
 */
function JsonField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: unknown;
  onChange: (parsed: unknown) => void;
}) {
  const { t: tx } = useTranslation("admin");
  const serialized = useMemo(() => JSON.stringify(value ?? {}, null, 2), [value]);
  const [draft, setDraft] = useState(serialized);
  const [lastExternal, setLastExternal] = useState(serialized);

  if (serialized !== lastExternal) {
    setLastExternal(serialized);
    setDraft(serialized);
  }

  let invalid = false;
  try {
    JSON.parse(draft);
  } catch {
    invalid = true;
  }

  return (
    <>
      <Textarea
        id={id}
        rows={4}
        spellCheck={false}
        className={`font-mono text-xs ${invalid ? "border-destructive focus-visible:ring-destructive" : ""}`}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          try {
            onChange(JSON.parse(e.target.value));
          } catch {
            /* keep last valid value until JSON is well-formed again */
          }
        }}
      />
      {invalid && (
        <p className="text-xs text-destructive">{tx("jsonField.invalidJsonChangesAreNot")}</p>
      )}
    </>
  );
}

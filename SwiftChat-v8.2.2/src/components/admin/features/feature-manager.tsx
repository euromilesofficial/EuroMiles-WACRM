/**
 * Feature Management — configure per-plan Limits + Features via a structured
 * matrix (plans × capabilities). Super-admin only. Writes are performed via
 * the `upsertPlan` server function, which the RLS policy on `public.plans`
 * scopes to `superadmin` / `support` roles.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ChevronDown, Loader2, Save, Sparkles, RotateCcw } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { listAllPlans, upsertPlan } from "@/lib/billing/plans.functions";
import {
  CAPABILITIES,
  LIMITS,
  FEATURES,
  GROUP_LABELS,
  bucketForTier,
  type CapabilityDefinition,
  type CapabilityGroup,
} from "@/lib/billing/feature-catalog";
import { useTranslation } from "react-i18next";

type PlanRow = {
  id: string;
  code: string;
  name: string;
  tier: string;
  price_cents: number;
  currency: string;
  interval: string;
  features: Record<string, unknown>;
  limits: Record<string, unknown>;
  description: string | null;
  tagline: string | null;
  badge: string | null;
  cta_label: string | null;
  trial_days: number;
  is_active: boolean;
  is_public: boolean;
  is_custom: boolean;
  highlight: boolean;
  sort_order: number;
  monthly_plan_code: string | null;
};

type Draft = Record<
  string,
  { features: Record<string, boolean>; limits: Record<string, number | null> }
>;

export function FeatureManager() {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const listFn = useServerFn(listAllPlans);
  const upsertFn = useServerFn(upsertPlan);

  const plansQ = useQuery({
    queryKey: ["admin-all-plans"],
    queryFn: () => listFn(),
    staleTime: 30_000,
  });

  const plans = useMemo(() => (plansQ.data ?? []) as PlanRow[], [plansQ.data]);
  const monthlyPlans = useMemo(
    () => plans.filter((p) => p.interval === "month" && p.is_public !== false),
    [plans],
  );

  const [draft, setDraft] = useState<Draft>({});

  const effective = (planId: string) => draft[planId] ?? { features: {}, limits: {} };

  const getLimit = (plan: PlanRow, key: string): number | null | undefined => {
    const d = effective(plan.id).limits;
    if (key in d) return d[key];
    const raw = (plan.limits as Record<string, unknown>)?.[key];
    if (raw === null || raw === "unlimited") return null;
    if (typeof raw === "number") return raw;
    if (typeof raw === "string" && /^-?\d+$/.test(raw)) return Number(raw);
    // Unset: show the tier default, which is what the app enforces (usePlanFeatures).
    return LIMITS.find((l) => l.key === key)?.defaults[bucketForTier(plan.tier)] ?? undefined;
  };

  const getFeature = (plan: PlanRow, key: string): boolean => {
    const d = effective(plan.id).features;
    if (key in d) return d[key];
    const raw = (plan.features as Record<string, unknown>)?.[key];
    if (typeof raw === "boolean") return raw;
    // Unset: show the tier default, which is what the app enforces (usePlanFeatures).
    return FEATURES.find((f) => f.key === key)?.defaults[bucketForTier(plan.tier)] ?? false;
  };

  const setLimit = (planId: string, key: string, value: number | null | undefined) => {
    setDraft((prev) => {
      const cur = prev[planId] ?? { features: {}, limits: {} };
      const next = { ...cur, limits: { ...cur.limits } };
      if (value === undefined) delete next.limits[key];
      else next.limits[key] = value;
      return { ...prev, [planId]: next };
    });
  };

  const setFeature = (planId: string, key: string, value: boolean) => {
    setDraft((prev) => {
      const cur = prev[planId] ?? { features: {}, limits: {} };
      return { ...prev, [planId]: { ...cur, features: { ...cur.features, [key]: value } } };
    });
  };

  const resetPlan = (planId: string) => {
    setDraft((prev) => {
      const { [planId]: _, ...rest } = prev;
      return rest;
    });
  };

  const applyDefaults = (plan: PlanRow) => {
    const bucket = bucketForTier(plan.tier);
    setDraft((prev) => {
      const cur = prev[plan.id] ?? { features: {}, limits: {} };
      const nextLimits = { ...cur.limits };
      const nextFeatures = { ...cur.features };
      for (const l of LIMITS) nextLimits[l.key] = l.defaults[bucket];
      for (const f of FEATURES) nextFeatures[f.key] = f.defaults[bucket];
      return { ...prev, [plan.id]: { features: nextFeatures, limits: nextLimits } };
    });
  };

  const saveMut = useMutation({
    mutationFn: async (plan: PlanRow) => {
      const d = effective(plan.id);
      const mergedLimits = { ...(plan.limits ?? {}), ...d.limits };
      const mergedFeatures = { ...(plan.features ?? {}), ...d.features };
      // Trim undefined
      for (const k of Object.keys(mergedLimits))
        if (mergedLimits[k as keyof typeof mergedLimits] === undefined)
          delete mergedLimits[k as keyof typeof mergedLimits];
      return upsertFn({
        data: {
          code: plan.code,
          name: plan.name,
          tier: plan.tier as never,
          description: plan.description ?? null,
          tagline: plan.tagline ?? null,
          badge: plan.badge ?? null,
          cta_label: plan.cta_label ?? null,
          price_cents: plan.price_cents,
          currency: plan.currency,
          interval: plan.interval as never,
          trial_days: plan.trial_days,
          features: mergedFeatures,
          limits: mergedLimits,
          is_active: plan.is_active,
          is_public: plan.is_public,
          is_custom: plan.is_custom,
          highlight: plan.highlight,
          sort_order: plan.sort_order,
          monthly_plan_code: plan.monthly_plan_code ?? null,
        },
      });
    },
    onSuccess: (_row, plan) => {
      toast.success(t("featureManager.planSaved", { name: plan.name }));
      resetPlan(plan.id);
      qc.invalidateQueries({ queryKey: ["admin-all-plans"] });
      qc.invalidateQueries({ queryKey: ["my-subscription"] });
      qc.invalidateQueries({ queryKey: ["plans-public"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("featureManager.saveFailed")),
  });

  const dirtyPlanIds = useMemo(
    () =>
      Object.keys(draft).filter((id) => {
        const d = draft[id];
        return Object.keys(d.features).length + Object.keys(d.limits).length > 0;
      }),
    [draft],
  );

  const groups: CapabilityGroup[] = [
    "modules",
    "workspace",
    "crm",
    "sales",
    "marketing",
    "automation",
    "ai",
    "infrastructure",
    "customization",
  ];

  if (plansQ.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-w-0 space-y-4 sm:space-y-6">
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0 space-y-1">
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 shrink-0" />
                <span>{t("featureManager.featureManagement")}</span>
              </CardTitle>
              <CardDescription>
                {t("featureManager.everyCapabilityBelowIsEnforced")}{" "}
                <Badge variant="outline" className="mx-1">
                  {t("featureManager.unlimited")}
                </Badge>
                .
              </CardDescription>
            </div>
            <div className="shrink-0 text-xs text-muted-foreground sm:text-right">
              {t("featureManager.monthlyPlansLimitsFeatureFlags", {
                length: monthlyPlans.length,
                length2: LIMITS.length,
                length3: FEATURES.length,
              })}
            </div>
          </CardHeader>
        </Card>

        <Tabs defaultValue="modules" className="min-w-0 space-y-4">
          <TabsList className="w-full sm:w-auto">
            {groups.map((g) => (
              <TabsTrigger key={g} value={g} className="capitalize shrink-0">
                {t(`featureManager.group_${g}`, { defaultValue: GROUP_LABELS[g] })}
              </TabsTrigger>
            ))}
          </TabsList>

          {groups.map((g) => {
            const caps = CAPABILITIES.filter((c) => c.group === g);
            if (caps.length === 0) return null;
            return (
              <TabsContent key={g} value={g} className="min-w-0 space-y-4">
                <Card>
                  <CardContent className="p-0">
                    {/* Mobile stacked cards (avoids horizontal scrolling on narrow viewports) */}
                    <div className="md:hidden divide-y divide-[var(--hairline)]">
                      {caps.map((cap) => (
                        <MobileCapabilityCard
                          key={cap.key}
                          cap={cap}
                          plans={monthlyPlans}
                          dirtyPlanIds={dirtyPlanIds}
                          getLimit={getLimit}
                          getFeature={getFeature}
                          setLimit={setLimit}
                          setFeature={setFeature}
                        />
                      ))}
                    </div>

                    {/* Desktop matrix table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-base">
                        <thead className="bg-[var(--bg-group-header)]">
                          <tr className="border-b border-[var(--hairline)] text-xs uppercase text-foreground">
                            <th className="sticky left-0 z-10 bg-[var(--bg-group-header)] px-4 py-3 text-left font-semibold min-w-[240px]">
                              {t("featureManager.capability")}
                            </th>
                            {monthlyPlans.map((p) => (
                              <th
                                key={p.id}
                                className="px-4 py-3 text-left font-medium min-w-[160px]"
                              >
                                <div className="flex items-center gap-2">
                                  <span>{p.name}</span>
                                  {dirtyPlanIds.includes(p.id) && (
                                    <Badge variant="neutral" className="text-xs">
                                      {t("featureManager.unsaved")}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-xs font-normal text-muted-foreground capitalize">
                                  {p.tier}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {caps.map((cap) => (
                            <CapabilityRow
                              key={cap.key}
                              cap={cap}
                              plans={monthlyPlans}
                              getLimit={getLimit}
                              getFeature={getFeature}
                              setLimit={setLimit}
                              setFeature={setFeature}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            );
          })}
        </Tabs>

        {/* Save bar */}
        <Card>
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm sm:text-base text-muted-foreground">
              {dirtyPlanIds.length === 0
                ? t("featureManager.noChangesYet")
                : t("featureManager.plansWithUnsavedChanges", { count: dirtyPlanIds.length })}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="atlas-select-trigger control-focus inline-flex h-9 w-full sm:w-auto items-center justify-between sm:justify-center gap-2 rounded-[12px] px-3.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={saveMut.isPending || monthlyPlans.length === 0}
                >
                  <span className="inline-flex items-center gap-2">
                    {saveMut.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    {t("featureManager.planActions")}
                  </span>
                  <ChevronDown className="select-chevron size-4 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 w-64">
                {dirtyPlanIds.length > 0 && (
                  <DropdownMenuGroup aria-label={t("featureManager.allPlans")}>
                    <DropdownMenuItem onSelect={() => setDraft({})}>
                      <RotateCcw className="mr-2 size-4" /> {t("featureManager.discardAllChanges")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </DropdownMenuGroup>
                )}
                {monthlyPlans.map((p, index) => (
                  <DropdownMenuGroup key={p.id} aria-label={p.name}>
                    {index > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuLabel>
                      {p.name}
                      {dirtyPlanIds.includes(p.id) ? ` · ${t("featureManager.unsaved")}` : ""}
                    </DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => applyDefaults(p)}>
                      <RotateCcw className="mr-2 size-4" />{" "}
                      {t("featureManager.resetToDefaults", { name: p.name })}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!dirtyPlanIds.includes(p.id) || saveMut.isPending}
                      onSelect={() => saveMut.mutate(p)}
                    >
                      <Save className="mr-2 size-4" /> {t("featureManager.save", { name: p.name })}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}

interface RowProps {
  cap: CapabilityDefinition;
  plans: PlanRow[];
  getLimit: (plan: PlanRow, key: string) => number | null | undefined;
  getFeature: (plan: PlanRow, key: string) => boolean;
  setLimit: (planId: string, key: string, value: number | null | undefined) => void;
  setFeature: (planId: string, key: string, value: boolean) => void;
}

function CapabilityHeader({ cap }: { cap: CapabilityDefinition }) {
  const { t } = useTranslation("admin");
  const Icon = cap.icon;
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" />
      <div className="min-w-0">
        <div className="font-medium">{cap.label}</div>
        <div className="text-xs text-muted-foreground line-clamp-2">{cap.description}</div>
        <Badge variant="outline" className="mt-1 text-xs">
          {cap.kind === "limit"
            ? cap.unit
            : cap.group === "modules"
              ? t("featureManager.moduleBadge")
              : t("featureManager.featureFlag")}
        </Badge>
      </div>
    </div>
  );
}

function CapabilityControl({
  cap,
  plan,
  getLimit,
  getFeature,
  setLimit,
  setFeature,
}: {
  cap: CapabilityDefinition;
  plan: PlanRow;
  getLimit: (plan: PlanRow, key: string) => number | null | undefined;
  getFeature: (plan: PlanRow, key: string) => boolean;
  setLimit: (planId: string, key: string, value: number | null | undefined) => void;
  setFeature: (planId: string, key: string, value: boolean) => void;
}) {
  if (cap.kind === "limit") {
    return (
      <LimitInput value={getLimit(plan, cap.key)} onChange={(v) => setLimit(plan.id, cap.key, v)} />
    );
  }
  return (
    <Switch
      checked={getFeature(plan, cap.key)}
      onCheckedChange={(v) => setFeature(plan.id, cap.key, v)}
    />
  );
}

function MobileCapabilityCard({
  cap,
  plans,
  dirtyPlanIds,
  getLimit,
  getFeature,
  setLimit,
  setFeature,
}: RowProps & { dirtyPlanIds: string[] }) {
  const { t } = useTranslation("admin");
  return (
    <div className="p-4 space-y-3">
      <CapabilityHeader cap={cap} />
      <div className="space-y-2">
        {plans.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-layer-2)] px-3 py-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-medium">
                <span className="truncate">{p.name}</span>
                {dirtyPlanIds.includes(p.id) && (
                  <Badge variant="neutral" className="text-[10px]">
                    {t("featureManager.unsaved")}
                  </Badge>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground capitalize">{p.tier}</div>
            </div>
            <CapabilityControl
              cap={cap}
              plan={p}
              getLimit={getLimit}
              getFeature={getFeature}
              setLimit={setLimit}
              setFeature={setFeature}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function CapabilityRow({ cap, plans, getLimit, getFeature, setLimit, setFeature }: RowProps) {
  return (
    <tr className="border-b border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]">
      <td className="sticky left-0 z-10 bg-[var(--bg-layer-2)] px-4 py-3 align-top">
        <CapabilityHeader cap={cap} />
      </td>
      {plans.map((p) => (
        <td key={p.id} className="px-4 py-3 align-middle">
          <CapabilityControl
            cap={cap}
            plan={p}
            getLimit={getLimit}
            getFeature={getFeature}
            setLimit={setLimit}
            setFeature={setFeature}
          />
        </td>
      ))}
    </tr>
  );
}

function LimitInput({
  value,
  onChange,
}: {
  value: number | null | undefined;
  onChange: (v: number | null | undefined) => void;
}) {
  const { t } = useTranslation("admin");
  const unlimited = value === null;
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        min={0}
        className="h-9 w-24"
        placeholder="—"
        disabled={unlimited}
        value={unlimited || value === undefined ? "" : String(value)}
        onChange={(e) => {
          const s = e.target.value;
          if (s === "") onChange(undefined);
          else {
            const n = Number(s);
            onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
          }
        }}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1">
            <Switch checked={unlimited} onCheckedChange={(v) => onChange(v ? null : 0)} />
            <span className="uppercase text-[11px] text-muted-foreground">∞</span>
          </div>
        </TooltipTrigger>
        <TooltipContent>{t("limitInput.toggleUnlimited")}</TooltipContent>
      </Tooltip>
    </div>
  );
}

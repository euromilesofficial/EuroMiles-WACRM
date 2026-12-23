import * as React from "react";
import {
  Check,
  X,
  Loader2,
  Sparkles,
  Shield,
  Bot,
  SlidersHorizontal,
  Play,
  RotateCcw,
  CheckCheck,
  MoreHorizontal,
  PauseCircle,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SelectMenu } from "@/components/ui/select-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchBox } from "@/shared/components/search-box";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import {
  AUTOMATION_TYPES,
  AUTOMATION_META,
  useAutomationConfigMap,
  useUpdateAutomationConfig,
  useBulkUpdateAutomationConfig,
  useAnalyzableEntities,
  useAnalyzeAndSuggest,
  useSuggestions,
  useApplySuggestion,
  useRejectSuggestion,
  useBulkSuggestionsAction,
  type AutomationType,
  type AutomationCategory,
  type AnalyzableEntityType,
  type AutomationConfig,
  type AutomationSuggestion,
} from "@/hooks/use-ai-automations";
import { formatDistanceToNow } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTranslation } from "react-i18next";

const CATEGORIES: Array<"All" | AutomationCategory> = [
  "All",
  "Inbox & Support",
  "CRM & Leads",
  "Sales & Deals",
  "Booking, Social & Marketing",
];

const ENTITY_OPTIONS: Array<{ value: "all" | AnalyzableEntityType; label: string }> = [
  { value: "all", label: "All entities" },
  { value: "conversation", label: "Conversation" },
  { value: "lead", label: "Lead" },
  { value: "contact", label: "Contact" },
  { value: "deal", label: "Deal" },
  { value: "booking", label: "Booking" },
  { value: "social_post", label: "Social post" },
];

const THRESHOLD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "any", label: "Always (any confidence)" },
  { value: "0.7", label: ">= 70% confidence" },
  { value: "0.8", label: ">= 80% confidence" },
  { value: "0.85", label: ">= 85% confidence" },
  { value: "0.9", label: ">= 90% confidence" },
  { value: "0.95", label: ">= 95% confidence" },
];

export function AiAutomationsPanel() {
  const { t: tx } = useTranslation("automations");
  const { active } = useCurrentWorkspace();
  const wsId = active?.id;
  const { data: role } = useWorkspaceRole(wsId);
  const isAdmin = role === "owner" || role === "admin";

  const { map, isLoading } = useAutomationConfigMap(wsId);
  const update = useUpdateAutomationConfig(wsId);
  const bulkUpdate = useBulkUpdateAutomationConfig(wsId);

  const [category, setCategory] = React.useState<"All" | AutomationCategory>("All");
  const [entityFilter, setEntityFilter] = React.useState<"all" | AnalyzableEntityType>("all");
  const [search, setSearch] = React.useState("");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [showAnalyzer, setShowAnalyzer] = React.useState(false);

  React.useEffect(() => {
    if (!searchOpen) return;
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [searchOpen]);

  const enabledCount = React.useMemo(
    () => AUTOMATION_TYPES.filter((t) => Boolean(map.get(t)?.enabled)).length,
    [map],
  );

  const visibleTypes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return AUTOMATION_TYPES.filter((t) => {
      const meta = AUTOMATION_META[t];
      if (category !== "All" && meta.category !== category) return false;
      if (entityFilter !== "all" && !meta.entities.includes(entityFilter)) return false;
      if (!q) return true;
      return (
        meta.label.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.category.toLowerCase().includes(q) ||
        meta.entities.some((e) => e.toLowerCase().includes(q))
      );
    });
  }, [category, entityFilter, search]);

  const handleBulkToggle = (enabled: boolean) => {
    const targets = visibleTypes.length > 0 ? visibleTypes : [...AUTOMATION_TYPES];
    bulkUpdate.mutate(
      { enabled, types: targets },
      {
        onSuccess: (res) =>
          toast.success(`${enabled ? "Enabled" : "Paused"} ${res.updated} automations`),
        onError: (e) => toast.error((e as Error).message),
      },
    );
  };

  return (
    <section aria-label={tx("aiAutomationsPanel.aiAutomations")} className="space-y-4">
      <header className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-brand shrink-0" />
            <h2 className="font-semibold text-foreground truncate">
              {tx("aiAutomationsPanel.aiAutomations")}
            </h2>
            <Badge variant="neutral" size="xs" className="shrink-0">
              {enabledCount} / {AUTOMATION_TYPES.length} active
            </Badge>
            {!isAdmin && (
              <Badge variant="neutral" size="xs" className="gap-1 shrink-0">
                <Shield className="w-3 h-3" />
                {tx("aiAutomationsPanel.readOnly")}
              </Badge>
            )}
          </div>
          <p
            className="text-xs text-muted-foreground mt-0.5 truncate"
            title={tx("aiAutomationsPanel.enableAiDrivenActionsAcross")}
          >
            {tx("aiAutomationsPanel.enableAiDrivenActionsAcross")}
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 xl:shrink-0">
          {searchOpen ? (
            <div className="flex items-center gap-1">
              <SearchBox
                ref={searchInputRef}
                value={search}
                onValueChange={setSearch}
                placeholder="Search automations..."
                size="sm"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearch("");
                    setSearchOpen(false);
                  }
                }}
                className="w-44"
              />
              <Button
                type="button"
                variant="ghost"
                size="iconSM"
                onClick={() => {
                  setSearch("");
                  setSearchOpen(false);
                }}
                aria-label={tx("variablePicker.closeSearch")}
                title={tx("variablePicker.closeSearch")}
                className="h-9 w-9 shrink-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="iconSM"
              onClick={() => setSearchOpen(true)}
              aria-label="Search automations"
              title="Search automations"
              className="h-9 w-9 shrink-0"
            >
              <Search className="w-4 h-4" />
            </Button>
          )}

          <SelectMenu
            value={category}
            onChange={(e) => setCategory(e.target.value as "All" | AutomationCategory)}
            className="h-9 w-[168px]"
            aria-label="Category filter"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === "All" ? "All categories" : c}
              </option>
            ))}
          </SelectMenu>

          <SelectMenu
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value as "all" | AnalyzableEntityType)}
            className="h-9 w-[136px]"
            aria-label="Entity filter"
          >
            {ENTITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectMenu>

          <Button
            type="button"
            size="sm"
            className="rounded-full h-9 text-xs gap-1.5 shrink-0"
            onClick={() => setShowAnalyzer((v) => !v)}
          >
            <Play className="w-3.5 h-3.5" />
            Run AI analysis
          </Button>

          {isAdmin && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="iconSM"
                  variant="outline"
                  className="h-9 w-9 shrink-0"
                  disabled={bulkUpdate.isPending || isLoading}
                  aria-label={tx("workflowBuilder.moreActions", { defaultValue: "More actions" })}
                  title={tx("workflowBuilder.moreActions", { defaultValue: "More actions" })}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  disabled={bulkUpdate.isPending || isLoading}
                  onSelect={() => handleBulkToggle(true)}
                >
                  <CheckCheck className="w-4 h-4 text-emerald-600" />
                  Enable all
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={bulkUpdate.isPending || isLoading || enabledCount === 0}
                  onSelect={() => handleBulkToggle(false)}
                >
                  <PauseCircle className="w-4 h-4 text-muted-foreground" />
                  Pause all
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-3">
          {visibleTypes.length === 0 ? (
            <div className="layer-2 p-8 text-center text-xs text-muted-foreground">
              No AI automations match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleTypes.map((t) => (
                <AutomationCard
                  key={t}
                  type={t}
                  cfg={map.get(t)}
                  isAdmin={isAdmin}
                  disabled={isLoading || update.isPending}
                  onUpdate={(patch) =>
                    update.mutate(
                      { automationType: t, ...patch },
                      { onError: (e) => toast.error((e as Error).message) },
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-1 space-y-3 sticky top-4">
          {showAnalyzer && (
            <RunAnalysisBox
              workspaceId={wsId}
              enabledCount={enabledCount}
              onClose={() => setShowAnalyzer(false)}
            />
          )}
          <SuggestionQueue workspaceId={wsId} onOpenAnalyzer={() => setShowAnalyzer(true)} />
        </div>
      </div>
    </section>
  );
}

function AutomationCard({
  type,
  cfg,
  isAdmin,
  disabled,
  onUpdate,
}: {
  type: AutomationType;
  cfg: AutomationConfig | undefined;
  isAdmin: boolean;
  disabled: boolean;
  onUpdate: (patch: {
    enabled?: boolean;
    requireConfirmation?: boolean;
    autoApplyThreshold?: number | null;
    config?: Record<string, unknown>;
  }) => void;
}) {
  const { t: tx } = useTranslation("automations");
  const meta = AUTOMATION_META[type];
  const enabled = !!cfg?.enabled;
  const requireConfirm = cfg?.requireConfirmation ?? true;
  const thresholdValue = cfg?.autoApplyThreshold == null ? "any" : String(cfg.autoApplyThreshold);
  const savedPrompt = String(cfg?.config?.customPrompt ?? "");

  const [expanded, setExpanded] = React.useState(false);
  const [promptDraft, setPromptDraft] = React.useState(savedPrompt);

  React.useEffect(() => {
    setPromptDraft(savedPrompt);
  }, [savedPrompt]);

  return (
    <div className="layer-2 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" />
            <h3 className="font-semibold text-base truncate">{meta.label}</h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{meta.description}</p>
          <div className="flex flex-wrap items-center gap-1 mt-2">
            <Badge variant="outline" size="xs">
              {meta.category}
            </Badge>
            {meta.entities.map((e) => (
              <Badge key={e} variant="neutral" size="xs" className="capitalize">
                {e.replace("_", " ")}
              </Badge>
            ))}
          </div>
        </div>
        <Switch
          disabled={!isAdmin || disabled}
          checked={enabled}
          aria-label={`Enable ${meta.label}`}
          onCheckedChange={(v) => onUpdate({ enabled: v })}
        />
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t border-[var(--hairline)]">
        <label className="text-xs text-muted-foreground flex items-center gap-2">
          <Shield className="w-3 h-3" />
          {tx("aiAutomationsPanel.requireConfirmation")}
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!enabled}
            onClick={() => setExpanded((v) => !v)}
            title="Rule & confidence settings"
            className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1 disabled:opacity-40"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Rules
          </button>
          <Switch
            disabled={!isAdmin || !enabled}
            checked={requireConfirm}
            aria-label={`Require confirmation for ${meta.label}`}
            onCheckedChange={(v) => onUpdate({ requireConfirmation: v })}
          />
        </div>
      </div>

      {expanded && enabled && (
        <div className="pt-2.5 border-t border-[var(--hairline)] space-y-2.5 text-xs">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              Auto-apply threshold {requireConfirm ? "(turn off confirmation to auto-apply)" : ""}
            </div>
            <SelectMenu
              disabled={!isAdmin || requireConfirm}
              value={thresholdValue}
              onChange={(e) => {
                const raw = e.target.value;
                onUpdate({ autoApplyThreshold: raw === "any" ? null : Number(raw) });
              }}
              className="w-full h-8 text-xs"
            >
              {THRESHOLD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </SelectMenu>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              Custom rule / instruction
            </div>
            <div className="flex gap-1.5">
              <Input
                disabled={!isAdmin}
                value={promptDraft}
                onChange={(e) => setPromptDraft(e.target.value)}
                placeholder="e.g. Escalate billing issues within 2h"
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!isAdmin || promptDraft === savedPrompt}
                onClick={() =>
                  onUpdate({
                    config: { ...(cfg?.config ?? {}), customPrompt: promptDraft.trim() },
                  })
                }
                className="h-8 text-xs shrink-0"
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RunAnalysisBox({
  workspaceId,
  enabledCount,
  onClose,
}: {
  workspaceId: string | undefined;
  enabledCount: number;
  onClose: () => void;
}) {
  const [entityType, setEntityType] = React.useState<AnalyzableEntityType>("conversation");
  const [entityId, setEntityId] = React.useState("");

  const entities = useAnalyzableEntities(workspaceId, entityType, Boolean(workspaceId));
  const analyze = useAnalyzeAndSuggest(workspaceId);

  React.useEffect(() => {
    const list = entities.data ?? [];
    if (list.length > 0 && !list.some((x) => x.id === entityId)) {
      setEntityId(list[0].id);
    } else if (list.length === 0) {
      setEntityId("");
    }
  }, [entities.data, entityId]);

  const handleRun = () => {
    if (!entityId) return;
    analyze.mutate(
      { entityType, entityId },
      {
        onSuccess: (res) => {
          if (res.created.length === 0) {
            toast.info("Analysis finished — no new actionable suggestions for this record.");
          } else {
            toast.success(`Generated ${res.created.length} AI suggestion(s)`);
          }
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );
  };

  return (
    <div className="layer-2 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Play className="w-3.5 h-3.5 text-brand" />
          <h3 className="font-semibold text-base">Analyze a CRM record</h3>
        </div>
        <Button type="button" size="iconXS" variant="ghost" onClick={onClose} aria-label="Close">
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>

      {enabledCount === 0 ? (
        <div className="text-xs text-muted-foreground">
          Enable at least one AI automation before running an analysis.
        </div>
      ) : (
        <div className="space-y-2.5">
          <SelectMenu
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value as AnalyzableEntityType);
              setEntityId("");
            }}
            className="w-full h-9 text-xs"
          >
            {ENTITY_OPTIONS.filter((o) => o.value !== "all").map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectMenu>

          <SelectMenu
            value={entityId}
            disabled={entities.isLoading || (entities.data?.length ?? 0) === 0}
            onChange={(e) => setEntityId(e.target.value)}
            placeholder={
              entities.isLoading
                ? "Loading records..."
                : (entities.data?.length ?? 0) === 0
                  ? `No ${entityType.replace("_", " ")} records found`
                  : "Select record..."
            }
            className="w-full h-9 text-xs"
          >
            {(entities.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </SelectMenu>

          <Button
            type="button"
            size="sm"
            className="w-full rounded-full gap-1.5"
            disabled={!entityId || analyze.isPending}
            onClick={handleRun}
          >
            {analyze.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Generate suggestions
          </Button>
        </div>
      )}
    </div>
  );
}

function summarizePayload(s: AutomationSuggestion): string | null {
  const p = (s.payload ?? {}) as Record<string, unknown>;
  if (Array.isArray(p.tags) && p.tags.length) return `Tags: ${p.tags.join(", ")}`;
  if (Array.isArray(p.labels) && p.labels.length) return `Labels: ${p.labels.join(", ")}`;
  if (p.to_stage) return `Stage: ${String(p.to_stage)}`;
  if (p.reply) return String(p.reply);
  if (p.caption) return String(p.caption);
  if (p.message) return String(p.message);
  if (p.body) return String(p.body);
  if (p.score != null) return `Score: ${String(p.score)} (${String(p.rating ?? "")})`;
  if (p.priority) return `Priority: ${String(p.priority)}`;
  if (p.status) return `Status: ${String(p.status)}`;
  if (p.campaign_theme) return `Campaign: ${String(p.campaign_theme)}`;
  return null;
}

function SuggestionQueue({
  workspaceId,
  onOpenAnalyzer,
}: {
  workspaceId: string | undefined;
  onOpenAnalyzer: () => void;
}) {
  const { t: tx } = useTranslation("automations");
  const [statusTab, setStatusTab] = React.useState<"pending" | "applied" | "failed" | "rejected">(
    "pending",
  );
  const { data: list, isLoading } = useSuggestions(workspaceId, {
    status: statusTab,
    limit: 50,
  });
  const apply = useApplySuggestion(workspaceId);
  const reject = useRejectSuggestion(workspaceId);
  const bulkAction = useBulkSuggestionsAction(workspaceId);

  const items = list ?? [];

  const handleBulk = (action: "apply" | "reject") => {
    if (items.length === 0) return;
    bulkAction.mutate(
      { action, ids: items.map((s) => s.id) },
      {
        onSuccess: (res) =>
          toast.success(
            `${action === "apply" ? "Applied" : "Rejected"} ${res.succeeded} suggestion(s)${
              res.failed ? ` (${res.failed} failed)` : ""
            }`,
          ),
        onError: (e) => toast.error((e as Error).message),
      },
    );
  };

  return (
    <div className="layer-2 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-base text-foreground">
          {tx("suggestionQueue.pendingSuggestions")}
        </h3>
        <Badge variant="neutral" size="xs">
          {items.length}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-1">
        {(["pending", "applied", "failed", "rejected"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusTab(st)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${
              statusTab === st
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {statusTab === "pending" && items.length > 1 && (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            variant="outline"
            className="rounded-full flex-1 gap-1"
            disabled={bulkAction.isPending}
            onClick={() => handleBulk("apply")}
          >
            <CheckCheck className="w-3 h-3" />
            Apply all ({items.length})
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="rounded-full"
            disabled={bulkAction.isPending}
            onClick={() => handleBulk("reject")}
          >
            Dismiss all
          </Button>
        </div>
      )}

      {isLoading && (
        <div className="text-xs text-muted-foreground">{tx("suggestionQueue.loading")}</div>
      )}
      {!isLoading && items.length === 0 && (
        <div className="text-xs text-muted-foreground py-6 text-center space-y-2">
          <div>
            {statusTab === "pending"
              ? tx("suggestionQueue.noPendingAiSuggestionsEnable")
              : `No ${statusTab} suggestions yet.`}
          </div>
          {statusTab === "pending" && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              className="rounded-full gap-1"
              onClick={onOpenAnalyzer}
            >
              <Play className="w-3 h-3" /> Analyze a record now
            </Button>
          )}
        </div>
      )}
      <ScrollArea type="hover" viewportClassName="max-h-[65vh]">
        <div className="space-y-2">
          {items.map((s) => {
            const meta = AUTOMATION_META[s.automationType as AutomationType];
            const applying = apply.isPending && apply.variables === s.id;
            const rejecting = reject.isPending && reject.variables === s.id;
            const preview = summarizePayload(s);
            return (
              <div
                key={s.id}
                className="rounded-[12px] bg-[var(--bg-recessed)] bg-card border border border-[var(--hairline)] p-3 space-y-2 hover:bg-[var(--bg-row-hover)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="neutral" size="xs">
                    {meta?.label ?? s.automationType}
                  </Badge>
                  {s.confidence != null && (
                    <span className="text-[11px] text-muted-foreground">
                      {(s.confidence * 100).toFixed(0)}
                      {tx("suggestionQueue.confidence")}
                    </span>
                  )}
                </div>
                <div className="text-base font-semibold">{s.title}</div>
                {s.summary && (
                  <div className="text-xs text-muted-foreground line-clamp-3">{s.summary}</div>
                )}
                {preview && (
                  <div className="text-[11px] font-mono rounded-control border border-[var(--hairline)] bg-surface px-2 py-1.5 text-foreground/90 line-clamp-3">
                    {preview}
                  </div>
                )}
                {s.rationale && (
                  <div className="text-[11px] text-muted-foreground italic">{s.rationale}</div>
                )}
                {s.errorMessage && (
                  <div className="text-[11px] text-destructive">{s.errorMessage}</div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-muted-foreground">
                    {s.entityType.replace("_", " ")} ·{" "}
                    {formatDistanceToNow(new Date(s.createdAt), { addSuffix: true })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(statusTab === "pending" || statusTab === "failed") && (
                      <>
                        {statusTab === "pending" && (
                          <Button
                            type="button"
                            size="iconSM"
                            variant="ghost"
                            className="rounded-full"
                            disabled={rejecting || applying}
                            onClick={() => reject.mutate(s.id)}
                            aria-label="Reject suggestion"
                          >
                            {rejecting ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <X className="w-3 h-3" />
                            )}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          className="rounded-full"
                          disabled={applying || rejecting}
                          onClick={() => apply.mutate(s.id)}
                        >
                          {applying ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : statusTab === "failed" ? (
                            <RotateCcw className="w-3 h-3" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          <span className="ml-1 text-xs">
                            {statusTab === "failed" ? "Retry" : tx("suggestionQueue.apply")}
                          </span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}

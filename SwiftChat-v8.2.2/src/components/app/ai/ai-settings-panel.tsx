import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  Bot,
  Sparkles,
  Shield,
  Gauge,
  DollarSign,
  Save,
  RefreshCw,
  Loader2,
  History,
  KeyRound,
  EyeOff,
  ScrollText,
  AlertTriangle,
  Building2,
  Lock,
  Cpu,
  Trash2,
  ChevronDown,
  Plus,
  X,
} from "lucide-react";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  useAiSettings,
  useAiSettingsMutation,
  useAiQuotaUsage,
  useAiAuditLogs,
  useAiProviderOptions,
  useAiBusinessContext,
  useSaveAiBusinessContext,
  useSaveTenantAiProvider,
  useDeleteTenantAiProvider,
  type AiSettings,
} from "@/hooks/use-ai-settings";
import { AI_BUSINESS_CONTEXT_MAX } from "@/lib/ai/settings.functions";
import {
  resolveConversationActionsMode,
  type ConversationActionsMode,
} from "@/lib/ai/conversation-actions-core";
import { formatProviderOptionLabel, pickAutoProvider } from "@/lib/ai/model-kind";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { ProPagination } from "@/components/ui/pro-pagination";
import { cn } from "@/lib/utils";

const ROLE_OPTIONS = [
  { id: "owner", labelKey: "settings:ai.settings.roles.owner" },
  { id: "admin", labelKey: "settings:ai.settings.roles.admin" },
  { id: "member", labelKey: "settings:ai.settings.roles.member" },
  { id: "agent", labelKey: "settings:ai.settings.roles.agent" },
  { id: "viewer", labelKey: "settings:ai.settings.roles.viewer" },
] as const;

const MODERATION_CATEGORIES = [
  { id: "hate", labelKey: "settings:ai.settings.moderation.categories.hate" },
  { id: "sexual", labelKey: "settings:ai.settings.moderation.categories.sexual" },
  { id: "violence", labelKey: "settings:ai.settings.moderation.categories.violence" },
  { id: "self_harm", labelKey: "settings:ai.settings.moderation.categories.self_harm" },
  { id: "harassment", labelKey: "settings:ai.settings.moderation.categories.harassment" },
  { id: "illegal", labelKey: "settings:ai.settings.moderation.categories.illegal" },
] as const;

export function AiSettingsPanel() {
  const { t } = useTranslation(["settings", "common"]);
  const ws = useCurrentWorkspace();
  const workspaceId = ws.data?.id;
  const settingsQ = useAiSettings(workspaceId);
  const providersQ = useAiProviderOptions(workspaceId);
  const quotaQ = useAiQuotaUsage(workspaceId);
  const auditQ = useAiAuditLogs(workspaceId);
  const mutation = useAiSettingsMutation(workspaceId);
  // `ai_settings` is readable by every member but writable only by owners and
  // admins, so a member must be told that here rather than at save time.
  const roleQ = useWorkspaceRole(workspaceId);
  const canManage = roleQ.data === "owner" || roleQ.data === "admin";

  const [form, setForm] = useState<AiSettings | null>(null);
  const [syncedSnapshot, setSyncedSnapshot] = useState<string | null>(null);
  useEffect(() => {
    if (!settingsQ.data) return;
    const nextJson = JSON.stringify(settingsQ.data);
    setForm((prev) => {
      if (!prev || JSON.stringify(prev) === syncedSnapshot) return settingsQ.data;
      return prev;
    });
    setSyncedSnapshot(nextJson);
  }, [settingsQ.data, syncedSnapshot]);

  const dirty = useMemo(() => {
    if (!form || !settingsQ.data) return false;
    return JSON.stringify(form) !== JSON.stringify(settingsQ.data);
  }, [form, settingsQ.data]);

  if (!workspaceId || settingsQ.isLoading || !form) {
    return (
      <div className="flex items-center justify-center py-16 text-base text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> {t("settings:ai.settings.loading")}
      </div>
    );
  }

  function patch<K extends keyof AiSettings>(k: K, v: AiSettings[K]) {
    setForm((prev) => (prev ? { ...prev, [k]: v } : prev));
  }

  async function onSave() {
    if (!form || !settingsQ.data) return;
    const changed: Partial<AiSettings> = {};
    for (const key of Object.keys(form) as (keyof AiSettings)[]) {
      if (JSON.stringify(form[key]) !== JSON.stringify(settingsQ.data[key])) {
        (changed as Record<string, unknown>)[key as string] = form[key];
      }
    }
    if (Object.keys(changed).length === 0) return;
    delete (changed as Record<string, unknown>).workspace_id;
    delete (changed as Record<string, unknown>).created_at;
    delete (changed as Record<string, unknown>).updated_at;
    delete (changed as Record<string, unknown>).updated_by;
    await mutation.mutateAsync(changed);
  }

  function onReset() {
    if (settingsQ.data) setForm(settingsQ.data);
  }

  const providers = providersQ.data ?? [];
  const autoProvider = pickAutoProvider(providers);
  const isAutoProvider = !form.default_provider_id;
  const selectedProvider = isAutoProvider
    ? autoProvider
    : (providers.find((p) => p.id === form.default_provider_id) ?? autoProvider);
  // Never fall back across vendors — an OpenAI provider must never offer a
  // Gemini model id, and vice versa.
  const providerModels: { id: string; label: string }[] = selectedProvider?.models ?? [];
  const resolvedDefaultModel = providerModels[0];
  const selectedModelValue =
    form.default_model && providerModels.some((m) => m.id === form.default_model)
      ? form.default_model
      : "auto";
  const autoModelLabel = resolvedDefaultModel
    ? t("settings:ai.settings.model.autoModelWithResolved", {
        model: resolvedDefaultModel.label,
      })
    : t("settings:ai.settings.model.autoModel");
  const defaultProviderDesc =
    isAutoProvider && autoProvider
      ? `${t("settings:ai.settings.model.defaultProviderDesc")} · ${t("settings:ai.settings.model.autoProviderActive", { provider: formatProviderOptionLabel(autoProvider) })}`
      : t("settings:ai.settings.model.defaultProviderDesc");

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <Bot className="w-4 h-4 text-accent" /> {t("settings:ai.settings.title")}
          </h2>
          <p className="text-base text-muted-foreground">{t("settings:ai.settings.description")}</p>
        </div>
      </header>

      <Tabs defaultValue="model">
        <TabsList className="max-w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsTrigger value="model">
            <Sparkles className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.model")}
          </TabsTrigger>
          <TabsTrigger value="prompts">
            <ScrollText className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.prompts")}
          </TabsTrigger>
          <TabsTrigger value="access">
            <KeyRound className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.access")}
          </TabsTrigger>
          <TabsTrigger value="limits">
            <Gauge className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.limits")}
          </TabsTrigger>
          <TabsTrigger value="moderation">
            <Shield className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.moderation")}
          </TabsTrigger>
          <TabsTrigger value="privacy">
            <EyeOff className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.privacy")}
          </TabsTrigger>
          <TabsTrigger value="audit">
            <History className="h-3.5 w-3.5 mr-1.5" />
            {t("settings:ai.settings.tabs.audit")}
          </TabsTrigger>
        </TabsList>

        {/* ============ Model ============ */}
        <TabsContent value="model" className="mt-4 space-y-4">
          <ProviderManagerCard workspaceId={workspaceId} />

          <Row
            title={t("settings:ai.settings.model.defaultProviderTitle")}
            desc={defaultProviderDesc}
          >
            <Select
              value={form.default_provider_id ?? "auto"}
              onValueChange={(v) => {
                if (v === "auto") {
                  // Auto provider should default to Auto model rather than
                  // pinning a model id from one specific vendor.
                  setForm((prev) =>
                    prev
                      ? {
                          ...prev,
                          default_provider_id: null,
                          default_model: null,
                        }
                      : prev,
                  );
                  return;
                }
                const nextProvider = providers.find((p) => p.id === v);
                setForm((prev) => {
                  if (!prev) return prev;
                  const keepsModel =
                    Boolean(prev.default_model) &&
                    Boolean(nextProvider?.models.some((m) => m.id === prev.default_model));
                  return {
                    ...prev,
                    default_provider_id: v,
                    default_model: keepsModel
                      ? prev.default_model
                      : (nextProvider?.models[0]?.id ?? null),
                  };
                });
              }}
            >
              <SelectTrigger className="w-72">
                <SelectValue placeholder={t("settings:ai.settings.model.autoProvider")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{t("settings:ai.settings.model.autoProvider")}</SelectItem>
                {providers.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {formatProviderOptionLabel(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>

          <Row
            title={t("settings:ai.settings.model.defaultModelTitle")}
            desc={t("settings:ai.settings.model.defaultModelDesc")}
          >
            <Select
              value={selectedModelValue}
              onValueChange={(v) => patch("default_model", v === "auto" ? null : v)}
            >
              <SelectTrigger className="w-72">
                <SelectValue placeholder={autoModelLabel} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{autoModelLabel}</SelectItem>
                {providerModels.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>

          <Row
            title={t("settings:ai.settings.model.temperatureTitle")}
            desc={t("settings:ai.settings.model.temperatureDesc")}
          >
            <div className="w-72">
              <div className="flex items-center justify-between mb-1.5">
                <Slider
                  min={0}
                  max={2}
                  step={0.05}
                  value={[form.temperature]}
                  onValueChange={([v]) => patch("temperature", Math.round(v * 100) / 100)}
                  className="flex-1"
                />
                <Badge variant="outline" className="ml-3 font-mono">
                  {form.temperature.toFixed(2)}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("settings:ai.settings.model.temperatureScale")}
              </p>
            </div>
          </Row>

          <Row
            title={t("settings:ai.settings.model.maxTokensTitle")}
            desc={t("settings:ai.settings.model.maxTokensDesc")}
          >
            <Input
              type="number"
              min={1}
              max={200000}
              className="w-40"
              value={form.max_tokens}
              onChange={(e) => patch("max_tokens", Number(e.target.value) || 1024)}
            />
          </Row>

          <Row
            title={t("settings:ai.settings.model.conversationActionsTitle")}
            desc={t("settings:ai.settings.model.conversationActionsDesc")}
          >
            <Select
              value={resolveConversationActionsMode(form.config)}
              onValueChange={(v) =>
                patch("config", {
                  ...(form.config ?? {}),
                  conversation_actions_mode: v as ConversationActionsMode,
                })
              }
            >
              <SelectTrigger className="w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="suggest">
                  {t("settings:ai.settings.model.conversationActionsSuggest")}
                </SelectItem>
                <SelectItem value="auto">
                  {t("settings:ai.settings.model.conversationActionsAuto")}
                </SelectItem>
                <SelectItem value="off">
                  {t("settings:ai.settings.model.conversationActionsOff")}
                </SelectItem>
              </SelectContent>
            </Select>
          </Row>
        </TabsContent>

        {/* ============ Prompts ============ */}
        <TabsContent value="prompts" className="mt-4 space-y-4">
          <BusinessContextCard workspaceId={workspaceId} />
          <PromptField
            label={t("settings:ai.settings.prompts.orgTitle")}
            desc={t("settings:ai.settings.prompts.orgDesc")}
            value={form.organization_prompt ?? ""}
            onChange={(v) => patch("organization_prompt", v || null)}
          />
          <PromptField
            label={t("settings:ai.settings.prompts.workspaceTitle")}
            desc={t("settings:ai.settings.prompts.workspaceDesc")}
            value={form.workspace_prompt ?? ""}
            onChange={(v) => patch("workspace_prompt", v || null)}
          />
          <PromptField
            label={t("settings:ai.settings.prompts.systemTitle")}
            desc={t("settings:ai.settings.prompts.systemDesc")}
            value={form.system_prompt ?? ""}
            onChange={(v) => patch("system_prompt", v || null)}
          />
          <div className="rounded-control border border-dashed border-border p-3 text-xs text-muted-foreground flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 mt-0.5 text-accent" />
            <p>
              <Trans
                t={t}
                i18nKey="settings:ai.settings.prompts.stackHint"
                components={{ b: <b /> }}
              />
            </p>
          </div>
        </TabsContent>

        {/* ============ Access ============ */}
        <TabsContent value="access" className="mt-4 space-y-4">
          <Row
            title={t("settings:ai.settings.access.allowedRolesTitle")}
            desc={t("settings:ai.settings.access.allowedRolesDesc")}
          >
            <div className="flex flex-wrap gap-2 max-w-lg">
              {ROLE_OPTIONS.map((r) => {
                const active = form.allowed_roles.includes(r.id);
                return (
                  <FilterChip
                    key={r.id}
                    active={active}
                    onClick={() => {
                      const set = new Set(form.allowed_roles);
                      if (active) set.delete(r.id);
                      else set.add(r.id);
                      patch("allowed_roles", Array.from(set));
                    }}
                  >
                    {t(r.labelKey)}
                  </FilterChip>
                );
              })}
            </div>
          </Row>
          <Row
            title={t("settings:ai.settings.access.perUserDailyTitle")}
            desc={t("settings:ai.settings.access.perUserDailyDesc")}
          >
            <NumberOrBlank
              value={form.per_user_daily_limit}
              onChange={(v) => patch("per_user_daily_limit", v)}
            />
          </Row>
        </TabsContent>

        {/* ============ Limits & cost ============ */}
        <TabsContent value="limits" className="mt-4 space-y-4">
          <QuotaSummary quota={quotaQ.data} form={form} />
          <div className="grid md:grid-cols-2 gap-3">
            <NumberCard
              icon={Gauge}
              title={t("settings:ai.settings.limits.dailyRequestsTitle")}
              hint={t("settings:ai.settings.limits.dailyRequestsHint")}
              value={form.daily_request_limit}
              onChange={(v) => patch("daily_request_limit", v)}
              used={quotaQ.data?.todayRequests ?? 0}
            />
            <NumberCard
              icon={Gauge}
              title={t("settings:ai.settings.limits.monthlyRequestsTitle")}
              hint={t("settings:ai.settings.limits.monthlyRequestsHint")}
              value={form.monthly_request_limit}
              onChange={(v) => patch("monthly_request_limit", v)}
              used={quotaQ.data?.monthRequests ?? 0}
            />
            <NumberCard
              icon={Sparkles}
              title={t("settings:ai.settings.limits.dailyTokensTitle")}
              hint={t("settings:ai.settings.limits.dailyTokensHint")}
              value={form.daily_token_limit}
              onChange={(v) => patch("daily_token_limit", v)}
              used={quotaQ.data?.todayTokens ?? 0}
            />
            <NumberCard
              icon={Sparkles}
              title={t("settings:ai.settings.limits.monthlyTokensTitle")}
              value={form.monthly_token_limit}
              onChange={(v) => patch("monthly_token_limit", v)}
              used={quotaQ.data?.monthTokens ?? 0}
            />
            <NumberCard
              icon={DollarSign}
              title={t("settings:ai.settings.limits.monthlyCostTitle")}
              hint={t("settings:ai.settings.limits.monthlyCostHint")}
              value={form.monthly_cost_limit_usd}
              onChange={(v) => patch("monthly_cost_limit_usd", v)}
              used={quotaQ.data?.monthCostUsd ?? 0}
              currency
            />
          </div>
        </TabsContent>

        {/* ============ Moderation ============ */}
        <TabsContent value="moderation" className="mt-4 space-y-4">
          <ToggleRow
            title={t("settings:ai.settings.moderation.enabledTitle")}
            desc={t("settings:ai.settings.moderation.enabledDesc")}
            checked={form.moderation_enabled}
            onChange={(v) => patch("moderation_enabled", v)}
          />
          <Row
            title={t("settings:ai.settings.moderation.categoriesTitle")}
            desc={t("settings:ai.settings.moderation.categoriesDesc")}
          >
            <BlockedCategoriesDropdown
              selected={form.moderation_categories}
              disabled={!form.moderation_enabled}
              onChange={(next) => patch("moderation_categories", next)}
            />
          </Row>
          <CustomBlocklistCard
            terms={form.moderation_blocklist}
            disabled={!form.moderation_enabled}
            onChange={(next) => patch("moderation_blocklist", next)}
          />
        </TabsContent>

        {/* ============ Privacy ============ */}
        <TabsContent value="privacy" className="mt-4 space-y-4">
          <ToggleRow
            title={t("settings:ai.settings.privacy.redactPiiTitle")}
            desc={t("settings:ai.settings.privacy.redactPiiDesc")}
            checked={form.redact_pii}
            onChange={(v) => patch("redact_pii", v)}
          />
          <ToggleRow
            title={t("settings:ai.settings.privacy.logPromptsTitle")}
            desc={t("settings:ai.settings.privacy.logPromptsDesc")}
            checked={form.log_prompts}
            onChange={(v) => patch("log_prompts", v)}
          />
          <ToggleRow
            title={t("settings:ai.settings.privacy.logResponsesTitle")}
            desc={t("settings:ai.settings.privacy.logResponsesDesc")}
            checked={form.log_responses}
            onChange={(v) => patch("log_responses", v)}
          />
          <ToggleRow
            title={t("settings:ai.settings.privacy.trainingOptOutTitle")}
            desc={t("settings:ai.settings.privacy.trainingOptOutDesc")}
            checked={form.training_opt_out}
            onChange={(v) => patch("training_opt_out", v)}
          />
          <ToggleRow
            title={t("settings:ai.settings.privacy.auditTrailTitle")}
            desc={t("settings:ai.settings.privacy.auditTrailDesc")}
            checked={form.audit_enabled}
            onChange={(v) => patch("audit_enabled", v)}
          />
          <Row
            title={t("settings:ai.settings.privacy.retentionTitle")}
            desc={t("settings:ai.settings.privacy.retentionDesc")}
          >
            <Input
              type="number"
              min={1}
              max={3650}
              className="w-40"
              value={form.retention_days}
              onChange={(e) => patch("retention_days", Math.max(1, Number(e.target.value) || 90))}
            />
          </Row>
        </TabsContent>

        {/* ============ Audit log ============ */}
        <TabsContent value="audit" className="mt-4">
          <AuditLogList entries={auditQ.data} loading={auditQ.isLoading} />
        </TabsContent>
      </Tabs>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        {!canManage && roleQ.data && (
          <p className="mr-auto text-xs text-muted-foreground">
            {t("settings:ai.settings.readOnlyFooter")}
          </p>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full"
          onClick={onReset}
          disabled={!dirty || mutation.isPending}
        >
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> {t("settings:ai.settings.reset")}
        </Button>
        <Button
          size="sm"
          className="rounded-full"
          onClick={onSave}
          disabled={!dirty || mutation.isPending || !canManage}
        >
          {mutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5 mr-1.5" />
          )}
          {t("common:actions.saveChanges")}
        </Button>
      </div>
    </div>
  );
}

// ==================== Business context ====================

/** Platform providers and tenant-owned encrypted credentials for this workspace. */
function ProviderManagerCard({ workspaceId }: { workspaceId: string | undefined }) {
  const { t } = useTranslation("settings");
  const providersQ = useAiProviderOptions(workspaceId);
  const saveByok = useSaveTenantAiProvider(workspaceId);
  const deleteByok = useDeleteTenantAiProvider(workspaceId);
  const roleQ = useWorkspaceRole(workspaceId);
  const providers = providersQ.data ?? [];
  const canManage = roleQ.data === "owner" || roleQ.data === "admin";
  const [kind, setKind] = useState<"openai" | "gemini">("openai");
  const [apiKey, setApiKey] = useState("");
  const [organizationId, setOrganizationId] = useState("");

  async function saveKey() {
    await saveByok.mutateAsync({ kind, apiKey, organizationId: organizationId || undefined });
    setApiKey("");
  }

  return (
    <div className="layer-2 p-4 space-y-3">
      <div>
        <h3 className="text-md font-semibold flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-accent" /> {t("ai.settings.providers.title")}
        </h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t("ai.settings.providers.description")}
        </p>
      </div>
      {providersQ.isLoading ? (
        <div className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Loader2 className="h-3 w-3 animate-spin" /> {t("ai.settings.providers.loading")}
        </div>
      ) : providers.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("ai.settings.providers.empty")}</p>
      ) : (
        <div className="space-y-2">
          {providers.map((provider) => (
            <div
              key={provider.id}
              className="flex items-center gap-2 rounded-control border border-border px-3 py-2"
            >
              <span className="text-base font-medium truncate">{provider.name}</span>
              <Badge variant="secondary" className="text-xs">
                {provider.kind}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {provider.credentialSource === "workspace"
                  ? t("ai.settings.providers.tenantKey")
                  : t("ai.settings.providers.platformKey")}
              </Badge>
              {provider.keyLast4 && (
                <span className="text-xs font-mono text-muted-foreground">
                  ••••{provider.keyLast4}
                </span>
              )}
              {provider.credentialSource === "workspace" && provider.canManageByok && (
                <Button
                  type="button"
                  size="iconSM"
                  variant="outline"
                  className="ml-auto rounded-full text-destructive"
                  aria-label={t("ai.settings.providers.removeAria", { name: provider.name })}
                  disabled={deleteByok.isPending}
                  onClick={async () => {
                    if (
                      await confirmDialog(
                        t("ai.settings.providers.removeConfirm", { name: provider.name }),
                      )
                    ) {
                      deleteByok.mutate(provider.id);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      {canManage && (
        <div className="border-t border-border pt-3 space-y-3">
          <div>
            <p className="text-base font-medium flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-accent" />{" "}
              {t("ai.settings.providers.byokTitle")}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("ai.settings.providers.byokDescription")}
            </p>
          </div>
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <Select value={kind} onValueChange={(value) => setKind(value as "openai" | "gemini")}>
              <SelectTrigger className="h-9 md:w-[136px] shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openai">OpenAI</SelectItem>
                <SelectItem value="gemini">Google Gemini</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="password"
              autoComplete="off"
              className="h-9 min-w-0 md:flex-[1.2]"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={kind === "openai" ? "sk-…" : "AIza…"}
              aria-label={t("ai.settings.providers.apiKeyAria", { kind })}
            />
            {kind === "openai" && (
              <Input
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
                placeholder={t("ai.settings.providers.orgIdPlaceholder")}
                aria-label={t("ai.settings.providers.orgIdPlaceholder")}
                className="h-9 min-w-0 md:flex-1 md:max-w-[220px]"
              />
            )}
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-full shrink-0"
              onClick={saveKey}
              disabled={apiKey.trim().length < 12 || saveByok.isPending}
            >
              {saveByok.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {t("ai.settings.providers.encryptAndSave")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Workspace "business context" fed to the AI reply assistant's system prompt.
 * Saved independently of the main settings form (it lives in `settings`, not
 * `ai_settings`). Owners/admins edit; everyone else sees it read-only.
 */
function BusinessContextCard({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("settings");
  const q = useAiBusinessContext(workspaceId);
  const save = useSaveAiBusinessContext(workspaceId);
  const [text, setText] = useState<string | null>(null);

  // Reset the local draft whenever the server copy changes (load, save, workspace switch).
  useEffect(() => {
    if (q.data) setText(q.data.text);
  }, [q.data]);

  const canEdit = q.data?.canEdit ?? false;
  const value = text ?? "";
  const dirty = q.data ? value.trim() !== q.data.text : false;
  const tooLong = value.length > AI_BUSINESS_CONTEXT_MAX;

  return (
    <div className="layer-2 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-base font-medium flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-accent" />{" "}
            {t("ai.settings.businessContext.title")}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            {t("ai.settings.businessContext.description")}
          </p>
        </div>
        {q.data && !canEdit && (
          <Badge variant="outline" className="gap-1 text-xs">
            <Lock className="w-3 h-3" /> {t("ai.settings.businessContext.readOnly")}
          </Badge>
        )}
      </div>

      {q.isLoading ? (
        <div className="flex items-center gap-2 text-base text-muted-foreground py-6">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("ai.settings.businessContext.loading")}
        </div>
      ) : q.isError ? (
        <p className="text-base text-destructive">
          {q.error instanceof Error ? q.error.message : t("ai.settings.businessContext.loadError")}
        </p>
      ) : (
        <>
          <Textarea
            rows={8}
            value={value}
            onChange={(e) => setText(e.target.value)}
            disabled={!canEdit || save.isPending}
            placeholder={t("ai.settings.businessContext.placeholder")}
            className="text-base"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={cn("text-xs ", tooLong ? "text-destructive" : "text-muted-foreground")}>
              {value.length} / {AI_BUSINESS_CONTEXT_MAX}
              {!canEdit && ` · ${t("ai.settings.businessContext.readOnlyHint")}`}
            </p>
            {canEdit && (
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setText(q.data?.text ?? "")}
                  disabled={!dirty || save.isPending}
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> {t("ai.settings.reset")}
                </Button>
                <Button
                  size="sm"
                  className="rounded-full"
                  onClick={() => save.mutate(value)}
                  disabled={!dirty || tooLong || save.isPending}
                >
                  {save.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {t("ai.settings.businessContext.save")}
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ==================== Building blocks ====================

function Row({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-3 border-b border-border/60 last:border-0">
      <div className="max-w-md shrink min-w-0">
        <p className="text-base font-semibold">{title}</p>
        {desc && <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>}
      </div>
      {/*
       * `w-full` is only right in the stacked mobile layout (field spans the
       * row under its label). In the md:flex-row layout it was still setting
       * width:100% as this item's flex-basis, which — combined with
       * `shrink-0` refusing to give any of that back — claimed the entire
       * row for the field and squeezed the label column to its min-content,
       * wrapping it one word per line. `md:w-auto` lets it size to its actual
       * content (the Select/Input already carry their own fixed widths).
       */}
      <div className="shrink-0 w-full md:w-auto max-w-xl">{children}</div>
    </div>
  );
}

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Row title={title} desc={desc}>
      <Switch checked={checked} onCheckedChange={onChange} />
    </Row>
  );
}

function PromptField({
  label,
  desc,
  value,
  onChange,
}: {
  label: string;
  desc?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div>
        <Label className="text-base font-semibold">{label}</Label>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
      <Textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs"
      />
      <p className="text-xs text-muted-foreground text-right">{value.length} / 8000</p>
    </div>
  );
}

function NumberOrBlank({
  value,
  onChange,
  placeholder,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation("settings");
  return (
    <Input
      type="number"
      min={0}
      placeholder={placeholder ?? t("ai.settings.unlimited")}
      className="w-40"
      value={value ?? ""}
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === "" ? null : Math.max(0, Number(v)));
      }}
    />
  );
}

function NumberCard({
  icon: Icon,
  title,
  hint,
  value,
  onChange,
  used,
  currency,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  used: number;
  currency?: boolean;
}) {
  const { t, i18n } = useTranslation("settings");
  const pct = value && value > 0 ? Math.min(100, (used / value) * 100) : 0;
  const near = pct >= 80;
  const over = pct >= 100;
  const loc = i18n.language || "en";
  const usedFormatted = currency ? `$${used.toFixed(2)}` : used.toLocaleString(loc);
  return (
    <div className="layer-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-base font-medium flex items-center gap-1.5">
            <Icon className="w-3.5 h-3.5 text-muted-foreground" />
            {title}
          </p>
          {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
        </div>
        <NumberOrBlank value={value} onChange={onChange} />
      </div>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between text-xs text-muted-foreground ">
          <span>{t("ai.settings.limits.usedLabel", { value: usedFormatted })}</span>
          <span>
            {value
              ? `${currency ? "$" : ""}${value.toLocaleString(loc)}`
              : t("ai.settings.limits.noLimit")}
          </span>
        </div>
        {value && value > 0 && (
          <Progress
            value={pct}
            className={cn(
              "h-1.5",
              over && "[&>div]:bg-destructive",
              near && !over && "[&>div]:bg-amber-500",
            )}
          />
        )}
      </div>
    </div>
  );
}

function QuotaSummary({
  quota,
  form,
}: {
  quota: import("@/hooks/use-ai-settings").AiSettingsQuotaUsage | undefined;
  form: AiSettings;
}) {
  const { t } = useTranslation("settings");
  const alerts: string[] = [];
  if (quota && form.daily_request_limit && quota.todayRequests >= form.daily_request_limit)
    alerts.push(t("ai.settings.limits.alerts.dailyRequests"));
  if (quota && form.monthly_request_limit && quota.monthRequests >= form.monthly_request_limit)
    alerts.push(t("ai.settings.limits.alerts.monthlyRequests"));
  if (quota && form.monthly_cost_limit_usd && quota.monthCostUsd >= form.monthly_cost_limit_usd)
    alerts.push(t("ai.settings.limits.alerts.monthlyCost"));
  if (alerts.length === 0) return null;
  return (
    <div className="rounded-control border border-destructive/40 bg-destructive/5 p-3 text-base text-destructive flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 mt-0.5" />
      <div>
        <p className="font-medium">{t("ai.settings.limits.alerts.title")}</p>
        <ul className="list-disc pl-5 text-xs">
          {alerts.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function BlockedCategoriesDropdown({
  selected,
  disabled,
  onChange,
}: {
  selected: string[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation("settings");
  const activeCount = MODERATION_CATEGORIES.filter((c) => selected.includes(c.id)).length;
  const activeLabels = MODERATION_CATEGORIES.filter((c) => selected.includes(c.id)).map((c) =>
    t(c.labelKey),
  );
  const summary =
    activeCount === 0
      ? t("ai.settings.moderation.categoriesNone")
      : activeCount === MODERATION_CATEGORIES.length
        ? t("ai.settings.moderation.categoriesAllSelected", { count: activeCount })
        : activeLabels.length <= 2
          ? activeLabels.join(", ")
          : `${activeLabels.slice(0, 2).join(", ")} +${activeLabels.length - 2}`;

  const toggle = (id: string) => {
    const set = new Set(selected);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange(Array.from(set));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={t("ai.settings.moderation.categoriesTitle")}
          className="atlas-select-trigger flex h-10 w-full md:w-72 items-center justify-between gap-2 whitespace-nowrap rounded-[8px] px-3.5 py-2 text-base font-normal cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={cn("min-w-0 truncate", activeCount === 0 && "text-muted-foreground")}>
            {summary}
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {activeCount > 0 && (
              <Badge variant="secondary" size="xs" className="tabular-nums">
                {activeCount}
              </Badge>
            )}
            <ChevronDown className="atlas-chevron h-4 w-4 shrink-0 opacity-60" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-xs font-medium text-muted-foreground">
            {t("ai.settings.moderation.categoriesCount", { count: activeCount })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(MODERATION_CATEGORIES.map((c) => c.id))}
              className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              {t("ai.settings.moderation.categoriesSelectAll")}
            </button>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {t("ai.settings.moderation.categoriesClear")}
              </button>
            )}
          </div>
        </div>
        <DropdownMenuSeparator />
        {MODERATION_CATEGORIES.map((c) => {
          const checked = selected.includes(c.id);
          return (
            <DropdownMenuCheckboxItem
              key={c.id}
              checked={checked}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => toggle(c.id)}
            >
              {t(c.labelKey)}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CustomBlocklistCard({
  terms,
  disabled,
  onChange,
}: {
  terms: string[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation("settings");
  const [draft, setDraft] = useState("");
  const [bulkMode, setBulkMode] = useState(false);

  const addTerms = (raw: string) => {
    const parts = raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const seen = new Set(terms.map((item) => item.toLowerCase()));
    const next = [...terms];
    for (const part of parts) {
      const key = part.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        next.push(part);
      }
    }
    onChange(next);
    setDraft("");
  };

  const removeTerm = (term: string) => {
    onChange(terms.filter((item) => item !== term));
  };

  return (
    <div
      className={cn(
        "rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/35 p-4 space-y-3",
        disabled && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold">{t("ai.settings.moderation.blocklistTitle")}</p>
            <Badge variant="secondary" size="xs" className="tabular-nums">
              {t("ai.settings.moderation.blocklistCount", { count: terms.length })}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("ai.settings.moderation.blocklistDesc")}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => setBulkMode((v) => !v)}
          >
            {bulkMode
              ? t("ai.settings.moderation.blocklistChipView")
              : t("ai.settings.moderation.blocklistBulkEdit")}
          </Button>
          {terms.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange([])}
            >
              {t("ai.settings.moderation.blocklistClear")}
            </Button>
          )}
        </div>
      </div>

      {bulkMode ? (
        <Textarea
          rows={5}
          className="w-full font-mono text-xs"
          value={terms.join("\n")}
          onChange={(e) =>
            onChange(
              e.target.value
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            )
          }
          placeholder={t("ai.settings.moderation.blocklistPlaceholder")}
          disabled={disabled}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Input
              className="flex-1 min-w-0"
              value={draft}
              disabled={disabled}
              placeholder={t("ai.settings.moderation.blocklistAddPlaceholder")}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTerms(draft);
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (/[\n,]/.test(pasted)) {
                  e.preventDefault();
                  addTerms(pasted);
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="default"
              className="shrink-0 gap-1.5"
              disabled={disabled || !draft.trim()}
              onClick={() => addTerms(draft)}
            >
              <Plus className="h-3.5 w-3.5" />
              {t("ai.settings.moderation.addTerm")}
            </Button>
          </div>

          {terms.length === 0 ? (
            <p className="rounded-[8px] border border-dashed border-[var(--control-border)] px-3 py-3 text-xs text-muted-foreground">
              {t("ai.settings.moderation.blocklistEmpty")}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {terms.map((term) => (
                <span
                  key={term}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-layer-2)] px-2.5 py-1 text-xs font-medium text-foreground"
                >
                  <span className="max-w-[240px] truncate font-mono">{term}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={t("ai.settings.moderation.removeTermAria", { term })}
                    onClick={() => removeTerm(term)}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-[var(--bg-row-hover)] hover:text-foreground disabled:pointer-events-none cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AuditLogList({
  entries,
  loading,
}: {
  entries: import("@/hooks/use-ai-settings").AiAuditLogEntry[] | undefined;
  loading: boolean;
}) {
  const { t } = useTranslation("settings");
  const formatZoned = useZonedDateFormatter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  if (loading) {
    return (
      <div className="text-base text-muted-foreground flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> {t("ai.settings.audit.loading")}
      </div>
    );
  }
  if (!entries || entries.length === 0) {
    return (
      <p className="text-base text-muted-foreground py-8 text-center">
        {t("ai.settings.audit.empty")}
      </p>
    );
  }

  const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = entries.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border/60">
        {pagedEntries.map((e) => (
          <li key={e.id} className="py-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                {e.actor_name ?? t("ai.settings.audit.systemActor")}
              </span>
              <span className="text-muted-foreground ">
                {formatZoned(new Date(e.created_at), { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {e.action} · {e.target}
            </p>
            {e.changes && Object.keys(e.changes).length > 0 && (
              <div className="mt-1.5 rounded-control bg-muted/40 p-2 text-xs font-mono max-h-40 overflow-auto">
                {Object.entries(e.changes as Record<string, { from: unknown; to: unknown }>).map(
                  ([k, v]) => (
                    <div key={k}>
                      <span className="text-accent">{k}</span>:{" "}
                      <span className="text-muted-foreground">{fmt(v?.from)}</span>
                      {" → "}
                      <span>{fmt(v?.to)}</span>
                    </div>
                  ),
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="border-t border-[var(--hairline)] pt-3">
        <ProPagination
          page={safePage}
          pageSize={pageSize}
          total={entries.length}
          onPage={setPage}
          onPageSize={(next) => {
            setPageSize(next);
            setPage(1);
          }}
          itemLabel={t("ai.settings.audit.entriesLabel")}
        />
      </div>
    </div>
  );
}

function fmt(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (Array.isArray(v)) return v.length ? `[${v.join(", ")}]` : "[]";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

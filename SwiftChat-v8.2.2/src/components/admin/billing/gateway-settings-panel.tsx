/**
 * Payment gateway configuration panel.
 *
 * Add a gateway, configure an existing one (label, mode, keys, webhook),
 * enable/disable it, choose the platform default, or remove a custom gateway.
 * Rendered both on Admin → Payment Gateways and Platform Settings → Payments.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeftRight,
  CreditCard,
  Loader2,
  MoreHorizontal,
  Plus,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { Badge } from "@/components/ui/badge";
import { ProPagination } from "@/components/ui/pro-pagination";
import { FilterChip } from "@/components/ui/filter-chip";
import { GatewayAuditLog } from "./gateway-audit-log";
import { GatewayPermissionNotice } from "./gateway-permission-notice";
import { GatewayTestWebhook } from "./gateway-test-webhook";
import { GatewayWebhookHealth } from "./gateway-webhook-health";
import { GatewayWebhookReplay } from "./gateway-webhook-replay";
import { Button, footerButtonSizing } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SearchBox } from "@/shared/components/search-box";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { cn } from "@/lib/utils";
import {
  deleteGateway,
  listGateways,
  setDefaultGateway,
  setGatewayEnabled,
  setGatewayMode,
  upsertGateway,
} from "@/lib/billing/gateways.functions";
import {
  hasGatewayErrors,
  validateGatewayForm,
  type GatewayFieldErrors,
} from "@/lib/billing/gateway-validation";
import { useTranslation } from "react-i18next";

/** Inline field-level error message. */
function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

type Gateway = Awaited<ReturnType<typeof listGateways>>[number];

const PAYMENT_METHODS = [
  "card",
  "sepa",
  "ach",
  "apple_pay",
  "google_pay",
  "bank_transfer",
  "wallet",
  "upi",
  "pix",
  "mobile_money",
];

type FormState = {
  provider_id: string;
  adapter_id: string;
  display_label: string;
  mode: "sandbox" | "live";
  enabled: boolean;
  publishable_key: string;
  secret_name: string;
  webhook_secret_name: string;
  webhook_url: string;
  supported_methods: string[];
  notes: string;
  is_custom: boolean;
  /** Adapter config, kept whole so saving never drops keys; checkout_url is edited here. */
  config: Record<string, string | number | boolean | null>;
};

const emptyForm = (): FormState => ({
  config: {},
  provider_id: "",
  adapter_id: "custom",
  display_label: "",
  mode: "sandbox",
  enabled: false,
  publishable_key: "",
  secret_name: "",
  webhook_secret_name: "",
  webhook_url: "",
  supported_methods: ["card"],
  notes: "",
  is_custom: true,
});

const fromGateway = (g: Gateway): FormState => ({
  provider_id: g.id,
  adapter_id: g.adapterId ?? "custom",
  display_label: g.displayName ?? "",
  mode: g.mode,
  enabled: g.enabled,
  publishable_key: g.publishableKey ?? "",
  secret_name: g.secretName ?? "",
  webhook_secret_name: g.webhookSecretName ?? "",
  webhook_url: g.webhookUrl ?? "",
  supported_methods: g.supportedMethods?.length ? g.supportedMethods : ["card"],
  notes: g.notes ?? "",
  is_custom: !g.builtIn,
  config: (g.config ?? {}) as Record<string, string | number | boolean | null>,
});

type GatewayFilter = "all" | "enabled" | "live" | "sandbox";

export function GatewaySettingsPanel({
  compact = false,
  showTools = true,
}: {
  compact?: boolean;
  showTools?: boolean;
}) {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const gatewaysFn = useServerFn(listGateways);
  const toggleFn = useServerFn(setGatewayEnabled);
  const defaultFn = useServerFn(setDefaultGateway);
  const modeFn = useServerFn(setGatewayMode);
  const upsertFn = useServerFn(upsertGateway);
  const deleteFn = useServerFn(deleteGateway);

  const [editing, setEditing] = useState<{ mode: "add" | "edit"; form: FormState } | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GatewayFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const gatewaysQ = useQuery({
    queryKey: ["billing", "gateways"],
    queryFn: () => gatewaysFn(),
  });
  const gateways: Gateway[] = useMemo(() => gatewaysQ.data ?? [], [gatewaysQ.data]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["billing", "gateways"] });
    qc.invalidateQueries({ queryKey: ["payments", "providers"] });
    qc.invalidateQueries({ queryKey: ["billing", "gateway-audit"] });
  };

  const toggleMut = useMutation({
    mutationFn: (vars: { provider_id: string; enabled: boolean }) => toggleFn({ data: vars }),
    onSuccess: (res) => {
      toast.success(`${res.provider_id} ${res.enabled ? "enabled" : "disabled"}`);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const defaultMut = useMutation({
    mutationFn: (vars: { provider_id: string }) => defaultFn({ data: vars }),
    onSuccess: (res) => {
      toast.success(`${res.provider_id} is now the default gateway`);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const modeMut = useMutation({
    mutationFn: (vars: { provider_id: string; mode: "sandbox" | "live" }) => modeFn({ data: vars }),
    onSuccess: (res) => {
      toast.success(`${res.provider_id} switched to ${res.mode}`);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMut = useMutation({
    mutationFn: (form: FormState) => upsertFn({ data: form }),
    onSuccess: (res) => {
      toast.success(`${res.provider_id} saved`);
      setEditing(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (provider_id: string) => deleteFn({ data: { provider_id } }),
    onSuccess: (res) => {
      toast.success(`${res.provider_id} removed`);
      setEditing(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const enabledCount = useMemo(() => gateways.filter((g) => g.enabled).length, [gateways]);
  const liveCount = useMemo(() => gateways.filter((g) => g.mode === "live").length, [gateways]);
  const sandboxCount = gateways.length - liveCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gateways.filter((g) => {
      if (filter === "enabled" && !g.enabled) return false;
      if (filter === "live" && g.mode !== "live") return false;
      if (filter === "sandbox" && g.mode !== "sandbox") return false;
      if (q) {
        const hay = `${g.displayName} ${g.id} ${g.adapterId ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gateways, search, filter]);

  useEffect(() => {
    setPage(1);
  }, [search, filter]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visibleGateways = useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  if (gatewaysQ.isError) {
    return (
      <section className="space-y-3">
        <h3 className="text-md font-semibold">{t("gatewaySettingsPanel.registeredGateways")}</h3>
        <GatewayPermissionNotice error={gatewaysQ.error} />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold">
            {t("gatewaySettingsPanel.registeredGateways")}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("gatewaySettingsPanel.ofEnabledCredentialsAreStored", {
              enabledCount,
              length: gateways.length,
            })}
          </p>
        </div>
        <Button onClick={() => setEditing({ mode: "add", form: emptyForm() })}>
          <Plus className="w-4 h-4" /> {t("gatewaySettingsPanel.addGateway")}
        </Button>
      </div>

      {gateways.length > 0 && (
        <Card className="p-3 flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchBox
            value={search}
            onValueChange={setSearch}
            placeholder="Search gateways by name or id..."
            size="sm"
            className="w-full lg:w-72 shrink-0 [&_input]:!h-10"
          />
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <SegmentedControl
              ariaLabel="Filter gateways"
              size="sm"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: `All (${gateways.length})` },
                { value: "enabled", label: `Enabled (${enabledCount})` },
                { value: "live", label: `Live (${liveCount})` },
                { value: "sandbox", label: `Sandbox (${sandboxCount})` },
              ]}
            />
          </div>
        </Card>
      )}

      {gatewaysQ.isLoading ? (
        <Card className="p-8 text-base text-muted-foreground flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t("gatewaySettingsPanel.loadingGateways")}
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <p className="text-base text-muted-foreground">
            No gateways match your current search or filter criteria.
          </p>
          {(search.trim() !== "" || filter !== "all") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
            >
              Reset filters
            </Button>
          )}
        </Card>
      ) : (
        <>
          <div
            className={`grid gap-4 ${compact ? "md:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}
          >
            {visibleGateways.map((p) => {
              const implemented = Boolean(p.supports.payments && p.supports.checkout);
              const busy = toggleMut.isPending && toggleMut.variables?.provider_id === p.id;
              const capabilities = Object.entries(p.supports)
                .filter(([, v]) => v)
                .map(([k]) => k.replace(/_/g, " "));
              const shownCaps = capabilities.slice(0, 5);
              const extraCaps = Math.max(0, capabilities.length - 5);

              return (
                <Card
                  key={p.id}
                  className={cn(
                    "p-5 flex flex-col justify-between gap-4 transition-colors",
                    p.isDefault && "border-[var(--brand-border)]",
                  )}
                >
                  <div className="space-y-3.5">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={cn(
                            "grid place-items-center w-9 h-9 rounded-[10px] shrink-0",
                            p.enabled
                              ? "bg-[var(--brand-soft)] text-[var(--brand-primary)]"
                              : "bg-[var(--bg-recessed)] text-muted-foreground",
                          )}
                        >
                          <CreditCard className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-display font-semibold text-foreground truncate">
                              {p.displayName}
                            </span>
                            {p.isDefault && (
                              <Badge variant="brand" size="xs">
                                {t("gatewaySettingsPanel.default")}
                              </Badge>
                            )}
                            {!p.builtIn && (
                              <Badge variant="purple" size="xs">
                                {t("gatewaySettingsPanel.custom")}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                            {implemented ? (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            )}
                            <span className="truncate">
                              {implemented ? "Full adapter" : "Stub adapter"}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="shrink-0">
                              {p.secretName ? "Key configured" : "No key"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground mt-1 shrink-0" />
                      ) : (
                        <Switch
                          checked={p.enabled}
                          aria-label={`${p.enabled ? "Disable" : "Enable"} ${p.displayName}`}
                          onCheckedChange={(v) =>
                            toggleMut.mutate({ provider_id: p.id, enabled: v })
                          }
                        />
                      )}
                    </div>

                    {/* Status & Mode Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={p.enabled ? "success" : "neutral"} size="xs" dot>
                        {p.enabled ? "Enabled" : "Disabled"}
                      </Badge>
                      <Badge
                        variant={p.mode === "live" ? "warning" : "info"}
                        size="xs"
                        className="capitalize"
                      >
                        {p.mode}
                      </Badge>
                    </div>

                    {/* Capabilities */}
                    <div className="rounded-[10px] bg-[var(--bg-layer-1)] p-2.5">
                      {capabilities.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                          No capabilities listed
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {shownCaps.map((cap) => (
                            <Badge key={cap} variant="neutral" size="xs" className="capitalize">
                              {cap}
                            </Badge>
                          ))}
                          {extraCaps > 0 && (
                            <Badge variant="outline" size="xs" className="tabular-nums">
                              +{extraCaps} more
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Uniform Single-Line Card Footer */}
                  <div className="pt-3 border-t border-[var(--hairline)] flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => setEditing({ mode: "edit", form: fromGateway(p) })}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      {t("gatewaySettingsPanel.configure")}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={p.isDefault || defaultMut.isPending}
                      onClick={() => defaultMut.mutate({ provider_id: p.id })}
                    >
                      <Star className="w-3.5 h-3.5" />
                      {p.isDefault ? "Default" : "Set default"}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="iconSM"
                          variant="ghost"
                          aria-label={`More actions for ${p.displayName}`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem
                          onSelect={() => setEditing({ mode: "edit", form: fromGateway(p) })}
                        >
                          <Settings2 className="w-3.5 h-3.5 mr-2" />
                          {t("gatewaySettingsPanel.configure")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={p.isDefault || defaultMut.isPending}
                          onSelect={() => defaultMut.mutate({ provider_id: p.id })}
                        >
                          <Star className="w-3.5 h-3.5 mr-2" />
                          {p.isDefault ? "Already default" : "Make default"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={modeMut.isPending}
                          onSelect={() =>
                            modeMut.mutate({
                              provider_id: p.id,
                              mode: p.mode === "live" ? "sandbox" : "live",
                            })
                          }
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 mr-2" />
                          {t("gatewaySettingsPanel.switchTo")}{" "}
                          {p.mode === "live" ? "sandbox" : "live"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </Card>
              );
            })}
          </div>

          {filtered.length > 6 && (
            <Card className="px-4 py-3">
              <ProPagination
                page={safePage}
                pageSize={pageSize}
                total={filtered.length}
                onPage={setPage}
                onPageSize={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
                pageSizes={[6, 12, 24]}
                itemLabel="gateways"
              />
            </Card>
          )}
        </>
      )}

      {showTools && (
        <>
          <GatewayWebhookHealth />
          <GatewayTestWebhook gatewayIds={gateways.map((g) => g.id)} />
          <GatewayWebhookReplay gatewayIds={gateways.map((g) => g.id)} />
          <GatewayAuditLog />
        </>
      )}

      <GatewayDialog
        state={editing}
        onClose={() => setEditing(null)}
        onSave={(form) => saveMut.mutate(form)}
        onDelete={(id) => deleteMut.mutate(id)}
        saving={saveMut.isPending}
        deleting={deleteMut.isPending}
        existingIds={gateways.map((g) => g.id)}
      />
    </section>
  );
}

function GatewayDialog({
  state,
  onClose,
  onSave,
  onDelete,
  saving,
  deleting,
  existingIds,
}: {
  state: { mode: "add" | "edit"; form: FormState } | null;
  onClose: () => void;
  onSave: (form: FormState) => void;
  onDelete: (providerId: string) => void;
  saving: boolean;
  deleting: boolean;
  existingIds: string[];
}) {
  const { t } = useTranslation("admin");
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (state) {
      setForm(state.form);
      setSubmitted(false);
    }
  }, [state]);

  if (!state) return null;
  const isAdd = state.mode === "add";
  const patch = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));

  const allErrors = validateGatewayForm(form, { isNew: isAdd, existingIds });
  // Only surface inline errors after the first save attempt.
  const errors: GatewayFieldErrors = submitted ? allErrors : {};

  const submit = () => {
    setSubmitted(true);
    if (hasGatewayErrors(allErrors)) {
      toast.error(`Fix ${Object.keys(allErrors).length} field(s) before saving`);
      return;
    }
    onSave(form);
  };

  const toggleMethod = (m: string) => {
    const s = new Set(form.supported_methods);
    if (s.has(m)) s.delete(m);
    else s.add(m);
    patch({ supported_methods: Array.from(s) });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isAdd ? "Add payment gateway" : `Configure ${form.display_label || form.provider_id}`}
          </DialogTitle>
          <DialogDescription>
            {t("gatewayDialog.secretsLiveInTheBackend")} <em>{t("gatewayDialog.name")}</em>
            {t("gatewayDialog.notTheKeyValue")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {submitted && hasGatewayErrors(errors) && (
            <div className="rounded-control border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {t("gatewayDialog.fixTheHighlightedFieldsBefore")}
            </div>
          )}
          {isAdd && (
            <div className="grid gap-1.5">
              <Label>{t("gatewayDialog.gatewayId")}</Label>
              <Input
                value={form.provider_id}
                onChange={(e) =>
                  patch({ provider_id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })
                }
                placeholder="my_gateway"
                aria-invalid={Boolean(errors.provider_id)}
              />
              {errors.provider_id ? (
                <FieldError message={errors.provider_id} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t("gatewayDialog.lowercaseLettersNumbersAndUnderscore")}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-1.5">
            <Label>{t("gatewayDialog.displayName")}</Label>
            <Input
              value={form.display_label}
              onChange={(e) => patch({ display_label: e.target.value })}
              placeholder={t("gatewayDialog.myGateway")}
              aria-invalid={Boolean(errors.display_label)}
            />
            <FieldError message={errors.display_label} />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label>{t("gatewayDialog.mode")}</Label>
              <Select
                value={form.mode}
                onValueChange={(v) => patch({ mode: v as "sandbox" | "live" })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">{t("gatewayDialog.sandboxTest")}</SelectItem>
                  <SelectItem value="live">{t("gatewayDialog.live")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("gatewayDialog.enabled")}</Label>
              <div className="flex items-center gap-2 h-9">
                <Switch
                  checked={form.enabled}
                  aria-label={t("gatewayDialog.gatewayEnabled")}
                  onCheckedChange={(v) => patch({ enabled: v })}
                />
                <span className="text-base text-muted-foreground">
                  {form.enabled ? "Accepting new payments" : "Blocked for new payments"}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label>{t("gatewayDialog.publishableKey")}</Label>
            <Input
              value={form.publishable_key}
              onChange={(e) => patch({ publishable_key: e.target.value })}
              placeholder="pk_test_"
              aria-invalid={Boolean(errors.publishable_key)}
            />
            <FieldError message={errors.publishable_key} />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label>{t("gatewayDialog.secretKeyName")}</Label>
              <Input
                className="font-mono text-xs"
                value={form.secret_name}
                onChange={(e) => patch({ secret_name: e.target.value.toUpperCase() })}
                placeholder="MY_GATEWAY_SECRET_KEY"
                aria-invalid={Boolean(errors.secret_name)}
              />
              <FieldError message={errors.secret_name} />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("gatewayDialog.webhookSecretName")}</Label>
              <Input
                className="font-mono text-xs"
                value={form.webhook_secret_name}
                onChange={(e) => patch({ webhook_secret_name: e.target.value.toUpperCase() })}
                placeholder="MY_GATEWAY_WEBHOOK_SECRET"
                aria-invalid={Boolean(errors.webhook_secret_name)}
              />
              <FieldError message={errors.webhook_secret_name} />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label>{t("gatewayDialog.webhookUrl")}</Label>
            <Input
              value={form.webhook_url}
              onChange={(e) => patch({ webhook_url: e.target.value })}
              placeholder="https:///api/public/webhooks/my-gateway"
              aria-invalid={Boolean(errors.webhook_url)}
            />
            <FieldError message={errors.webhook_url} />
          </div>

          <div className="grid gap-1.5">
            <Label>Payment link (optional)</Label>
            <Input
              value={String(form.config.checkout_url ?? "")}
              onChange={(e) =>
                patch({ config: { ...form.config, checkout_url: e.target.value.trim() || null } })
              }
              placeholder="https://pay.example.com/your-page"
            />
            <p className="text-xs text-muted-foreground">
              For Custom / Manual gateways: buyers are sent here to pay, with a{" "}
              <code>?reference=</code> added. You confirm the payment in Marketplace Ops → Payments
              to confirm.
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label>{t("gatewayDialog.supportedPaymentMethods")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_METHODS.map((m) => {
                const on = form.supported_methods.includes(m);
                return (
                  <FilterChip
                    key={m}
                    type="button"
                    variant="solid"
                    active={on}
                    onClick={() => toggleMethod(m)}
                  >
                    {m.replace(/_/g, " ")}
                  </FilterChip>
                );
              })}
            </div>
            <FieldError message={errors.supported_methods} />
          </div>

          <div className="grid gap-1.5">
            <Label>{t("gatewayDialog.internalNotes")}</Label>
            <Textarea
              rows={3}
              value={form.notes}
              onChange={(e) => patch({ notes: e.target.value })}
              placeholder={t("gatewayDialog.whoOwnsThisAccountRollout")}
              aria-invalid={Boolean(errors.notes)}
            />
            <FieldError message={errors.notes} />
          </div>
        </div>

        <DialogFooter className={cn("gap-2 sm:justify-between", footerButtonSizing)}>
          <div>
            {!isAdd && form.is_custom && (
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={() => onDelete(form.provider_id)}
              >
                <Trash2 className="w-4 h-4 " /> {t("gatewayDialog.remove")}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              {t("gatewayDialog.cancel")}
            </Button>
            <Button disabled={saving} onClick={submit}>
              {saving ? "Saving" : isAdd ? "Add gateway" : "Save changes"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GoogleConnectorSettings } from "@/components/integrations/google-connector-settings";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { GatewaySettingsPanel } from "@/components/admin/billing/gateway-settings-panel";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  PLATFORM_SETTINGS_GROUPS,
  SettingsStickyRail,
} from "@/components/admin/platform/settings-nav-rail";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { GroupList, GroupListHeader, SectionHeader, Surface } from "@/components/ui/pro-patterns";
import { cn } from "@/lib/utils";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { ColorPicker } from "@/components/ui/color-picker";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { UI_LOCALES, isAiUiLocale, localeNativeName, uiLocaleCoverage } from "@/lib/i18n/ui";
import { AiLanguageTranslator } from "@/components/admin/localization/ai-language-translator";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Save, ExternalLink, ShieldAlert, Check, Plus } from "lucide-react";
import {
  getPlatformSettings,
  updatePlatformSetting,
  type PlatformSettingKey,
} from "@/lib/admin/platform-settings.functions";
import { platformFieldErrors } from "@/lib/admin/platform-settings-validation";
import {
  ANALYTICS_KEY_HINTS,
  ANALYTICS_PROVIDERS,
  ANALYTICS_PROVIDER_LABELS,
  type AnalyticsProvider,
} from "@/lib/analytics/config";
import { resolveWhatsAppCta } from "@/lib/marketing/whatsapp-cta";
import { FeatureToggleList } from "@/components/admin/platform/feature-toggle-list";
import { PLUGIN_ROUTE_PREFIXES, pluginRequiredKey } from "@/lib/admin/platform-features";
import { PLATFORM_RUNTIME_QUERY_KEY } from "@/hooks/use-platform-runtime";
import { PLATFORM_BRANDING_QUERY_KEY } from "@/hooks/use-platform-branding";
import { LocaleMultiSelect } from "@/components/admin/locale-multi-select";
import { InfoTooltip } from "@/shared/components/info-tooltip";
import {
  WORLD_LANGUAGES,
  WORLD_CURRENCIES,
  WORLD_TIMEZONES,
  COMMON_LANGUAGES,
  COMMON_CURRENCIES,
  COMMON_TIMEZONES,
  DATE_FORMAT_OPTIONS,
  languageLabel,
  currencyLabel,
  timezoneLabel,
  timezoneOffsetLabel,
  isRtlLanguage,
} from "@/lib/i18n/locale-data";
import { useTenantAccent, DEFAULT_ACCENT, ACCENT_PRESETS } from "@/lib/themes/tenant-accent";
import { ImageDropUpload } from "@/components/branding/image-drop-upload";
import { useBrandName } from "@/hooks/use-brand-name";
import { LANDING_SECTIONS } from "@/lib/marketing/landing-overrides";
import { useTranslation } from "react-i18next";

const ADMIN_SETTINGS_TAB_STORAGE_KEY = "swiftchat:admin-settings-tab";
const VALID_ADMIN_SETTINGS_TABS = new Set(
  PLATFORM_SETTINGS_GROUPS.flatMap((g) => g.items.map((item) => item.id)),
);

function isValidAdminSettingsTab(value: unknown): value is string {
  return typeof value === "string" && VALID_ADMIN_SETTINGS_TABS.has(value);
}

function readSavedAdminSettingsTab(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_SETTINGS_TAB_STORAGE_KEY);
    return isValidAdminSettingsTab(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeSavedAdminSettingsTab(tab: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_SETTINGS_TAB_STORAGE_KEY, tab);
  } catch {
    /* ignore storage errors */
  }
}

export const Route = createFileRoute("/_authenticated/_super-admin/admin/settings")({
  staticData: { breadcrumb: "Settings" },
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    ...search,
    section: typeof search.section === "string" ? search.section : undefined,
  }),
  head: () => ({
    meta: [{ title: "Super Admin — Platform Settings" }, { name: "robots", content: "noindex" }],
  }),
  component: PlatformSettingsPage,
});

type Values = Record<string, unknown>;

function useSettings() {
  const qc = useQueryClient();
  const getFn = useServerFn(getPlatformSettings);
  const setFn = useServerFn(updatePlatformSetting);

  const q = useQuery({ queryKey: ["admin", "platform-settings"], queryFn: () => getFn() });

  const save = useMutation({
    mutationFn: (input: { key: PlatformSettingKey; value: Values }) => setFn({ data: input }),
    onSuccess: (_r, v) => {
      toast.success(`${v.key} saved`);
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      // General/Branding drive the app shell (name, logo, favicon, accent) —
      // refresh the public branding cache so the change lands immediately.
      qc.invalidateQueries({ queryKey: PLATFORM_BRANDING_QUERY_KEY });
      // Maintenance / feature toggles / auth / security / localization are
      // enforced app-wide through the public runtime config.
      qc.invalidateQueries({ queryKey: PLATFORM_RUNTIME_QUERY_KEY });
      qc.invalidateQueries({ queryKey: ["white-label"] });
      // Landing-page copy/images are served to the public page via their own cache.
      qc.invalidateQueries({ queryKey: ["landing-overrides"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const read = (key: PlatformSettingKey): Values =>
    (q.data?.[key]?.value as Values | undefined) ?? {};

  return { q, save, read };
}

function PlatformSettingsPage() {
  const { t: tx } = useTranslation("admin");
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [activeTab, setActiveTab] = useState(() =>
    isValidAdminSettingsTab(search.section) ? search.section : "general",
  );
  const panelTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isValidAdminSettingsTab(search.section)) {
      setActiveTab(search.section);
      writeSavedAdminSettingsTab(search.section);
      return;
    }
    const saved = readSavedAdminSettingsTab();
    if (saved) {
      setActiveTab(saved);
      void navigate({
        search: (prev) => ({ ...prev, section: saved }),
        replace: true,
      });
    }
  }, [navigate, search.section]);

  function handleSelectTab(next: string) {
    if (!isValidAdminSettingsTab(next)) return;
    setActiveTab(next);
    writeSavedAdminSettingsTab(next);
    void navigate({
      search: (prev) => ({ ...prev, section: next }),
      replace: true,
    });
    const el = panelTopRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top < 72) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  return (
    <AdminPageShell
      title={tx("platformSettingsPage.platformSettings")}
      description={tx("platformSettingsPage.globalDefaultsInheritedByEvery")}
    >
      <Tabs
        value={activeTab}
        onValueChange={handleSelectTab}
        className="flex flex-col lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start gap-6 w-full"
      >
        <SettingsStickyRail activeTab={activeTab} onSelect={handleSelectTab} />

        <div ref={panelTopRef} className="min-w-0 flex-1 space-y-4">
          <TabsContent value="general" className="mt-0">
            <GeneralPanel />
          </TabsContent>
          <TabsContent value="branding" className="mt-0">
            <BrandingPanel />
          </TabsContent>
          <TabsContent value="localization" className="mt-0">
            <LocalizationPanel />
          </TabsContent>
          <TabsContent value="smtp" className="mt-0">
            <SmtpPanel />
          </TabsContent>
          <TabsContent value="storage" className="mt-0">
            <StoragePanel />
          </TabsContent>
          <TabsContent value="security" className="mt-0">
            <SecurityPanel />
          </TabsContent>
          <TabsContent value="authentication" className="mt-0">
            <AuthPanel />
          </TabsContent>
          <TabsContent value="billing" className="mt-0">
            <BillingPanel />
          </TabsContent>
          <TabsContent value="payments" className="mt-0">
            <PaymentsPanel />
          </TabsContent>
          <TabsContent value="whatsapp" className="mt-0">
            <WhatsAppPanel />
          </TabsContent>
          <TabsContent value="ai" className="mt-0">
            <LinkOutPanel
              to="/admin/ai-providers"
              label={tx("platformSettingsPage.aiProvidersDashboard")}
              description={tx("platformSettingsPage.configureProvidersModelsKeysDefaults")}
            />
          </TabsContent>
          <TabsContent value="api" className="mt-0">
            <ApiPanel />
          </TabsContent>
          <TabsContent value="integrations" className="mt-0">
            <GoogleConnectorSettings />
          </TabsContent>
          <TabsContent value="notifications" className="mt-0">
            <NotificationsPanel />
          </TabsContent>
          <TabsContent value="email_templates" className="mt-0">
            <EmailTemplatesPanel />
          </TabsContent>
          <TabsContent value="maintenance" className="mt-0">
            <MaintenancePanel />
          </TabsContent>
          <TabsContent value="analytics" className="mt-0">
            <AnalyticsPanel />
          </TabsContent>
          <TabsContent value="landing" className="mt-0">
            <LandingPanel />
          </TabsContent>
          <TabsContent value="feature_flags" className="mt-0">
            <FeatureFlagsPanel />
          </TabsContent>
        </div>
      </Tabs>
    </AdminPageShell>
  );
}

/* ---------- generic helpers ---------- */

function useLocalDraft<T extends Values>(source: T): [T, (patch: Partial<T>) => void, () => void] {
  const [draft, setDraft] = useState<T>(source);
  useEffect(() => {
    setDraft(source);
  }, [JSON.stringify(source)]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (p: Partial<T>) => setDraft((d) => ({ ...d, ...p }));
  const reset = () => setDraft(source);
  return [draft, patch, reset];
}

function SectionCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
      {footer && (
        <CardFooter className="justify-end border-t border-[var(--hairline)] pt-4">
          {footer}
        </CardFooter>
      )}
    </Card>
  );
}

function SaveButton({
  onSave,
  saving,
  disabled,
  size,
}: {
  onSave: () => void;
  saving: boolean;
  disabled?: boolean;
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const { t } = useTranslation("admin");
  return (
    <Button onClick={onSave} disabled={saving || disabled} size={size}>
      <Save width={16} height={16} className="h-4 w-4" />{" "}
      {saving ? t("platformSettingsPage.saving") : t("platformSettingsPage.saveChanges")}
    </Button>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5 [&>*]:min-w-0">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function LinkOutPanel({
  to,
  label,
  description,
}: {
  to: string;
  label: string;
  description: string;
}) {
  const { t: tx } = useTranslation("admin");
  return (
    <SectionCard title={label} description={description}>
      <Button asChild variant="light">
        <Link to={to}>
          {tx("linkOutPanel.open")} <ExternalLink width={16} height={16} className="h-4 w-4" />
        </Link>
      </Button>
    </SectionCard>
  );
}

/* ---------- General ---------- */

type GeneralValues = {
  platform_name?: string;
  support_email?: string;
  primary_url?: string;
  tagline?: string;
  default_org_size?: number;
  whatsapp_cta_enabled?: boolean;
  whatsapp_token?: string;
  whatsapp_message?: string;
  whatsapp_cta_label?: string;
  whatsapp_fallback_url?: string;
};

function GeneralPanel() {
  const { t: tx } = useTranslation("admin");
  const whatsappCtaId = useId();
  const { q, save, read } = useSettings();
  const saved = read("general") as GeneralValues;
  const [d, patch, reset] = useLocalDraft(saved);
  const [touched, setTouched] = useState(false);
  const errors = platformFieldErrors("general", { platform_name: "", ...d });
  const dirty = JSON.stringify(saved) !== JSON.stringify(d);

  const submit = () => {
    setTouched(true);
    const errCount = Object.keys(errors).length;
    if (errCount) {
      toast.error(`Fix ${errCount} field${errCount > 1 ? "s" : ""} before saving`);
      return;
    }
    save.mutate({ key: "general", value: d });
    setTouched(false);
  };

  if (q.isLoading)
    return <p className="text-base text-muted-foreground">{tx("generalPanel.loading")}</p>;

  return (
    <SectionCard
      title={tx("generalPanel.general")}
      description={tx("generalPanel.platformIdentityTheNameAnd")}
      footer={
        <>
          {dirty && (
            <Button variant="ghost" onClick={reset}>
              {tx("generalPanel.discard")}
            </Button>
          )}
          <SaveButton onSave={submit} saving={save.isPending} />
        </>
      }
    >
      {dirty && (
        <Badge variant="warning" dot className="w-fit">
          {tx("generalPanel.unsavedChanges")}
        </Badge>
      )}
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field
          label={tx("generalPanel.platformName")}
          hint={tx("generalPanel.shownInTheSidebarFooter")}
        >
          <Input
            value={d.platform_name ?? ""}
            onChange={(e) => patch({ platform_name: e.target.value })}
            placeholder={`${BRAND_NAME}`}
            aria-invalid={touched && !!errors["platform_name"]}
          />
          <FieldError show={touched} message={errors["platform_name"]} />
        </Field>
        <Field
          label={tx("generalPanel.tagline")}
          hint={tx("generalPanel.shortDescriptorUsedOnSign")}
        >
          <Input
            value={d.tagline ?? ""}
            onChange={(e) => patch({ tagline: e.target.value })}
            placeholder={tx("generalPanel.customerConversationsUnified")}
          />
          <FieldError show={touched} message={errors["tagline"]} />
        </Field>
        <Field
          label={tx("generalPanel.primaryUrl")}
          hint={tx("generalPanel.canonicalAppUrlUsedIn")}
        >
          <Input
            value={d.primary_url ?? ""}
            onChange={(e) => patch({ primary_url: e.target.value })}
            placeholder="https://app.swiftchat.app"
            aria-invalid={touched && !!errors["primary_url"]}
          />
          <FieldError show={touched} message={errors["primary_url"]} />
        </Field>
        <Field
          label={tx("generalPanel.supportEmail")}
          hint={tx("generalPanel.renderedAsTheContactLink")}
        >
          <Input
            type="email"
            value={d.support_email ?? ""}
            onChange={(e) => patch({ support_email: e.target.value })}
            placeholder="support@example.com"
            aria-invalid={touched && !!errors["support_email"]}
          />
          <FieldError show={touched} message={errors["support_email"]} />
        </Field>
        <Field
          label={tx("generalPanel.defaultSeatsPerNewOrg")}
          hint={tx("generalPanel.appliedWhenANewWorkspace")}
        >
          <Input
            type="number"
            min={1}
            value={d.default_org_size ?? 5}
            onChange={(e) => patch({ default_org_size: Number(e.target.value) })}
            aria-invalid={touched && !!errors["default_org_size"]}
          />
          <FieldError show={touched} message={errors["default_org_size"]} />
        </Field>
      </div>

      <div className="space-y-4 border-t border-[var(--hairline)] pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-0.5">
            <Label
              htmlFor={whatsappCtaId}
              className="block cursor-pointer font-heading text-[15px] font-semibold leading-snug text-foreground"
            >
              {tx("generalPanel.whatsappChatButton")}
            </Label>
            <p className="text-xs text-muted-foreground">
              {tx("generalPanel.showsAProminentClickTo")}
            </p>
          </div>
          <Switch
            id={whatsappCtaId}
            checked={d.whatsapp_cta_enabled !== false}
            onCheckedChange={(v) => patch({ whatsapp_cta_enabled: v })}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <Field
            label={tx("generalPanel.channelToken")}
            hint={tx("generalPanel.phoneNumberWithCountryCode")}
          >
            <Input
              value={d.whatsapp_token ?? ""}
              onChange={(e) => patch({ whatsapp_token: e.target.value })}
              placeholder="+971501234567"
              aria-invalid={touched && !!errors["whatsapp_token"]}
            />
            <FieldError show={touched} message={errors["whatsapp_token"]} />
          </Field>
          <Field
            label={tx("generalPanel.fallbackLink")}
            hint={tx("generalPanel.usedWhenNoTokenIs")}
          >
            <Input
              value={d.whatsapp_fallback_url ?? ""}
              onChange={(e) => patch({ whatsapp_fallback_url: e.target.value })}
              placeholder="/contact"
              aria-invalid={touched && !!errors["whatsapp_fallback_url"]}
            />
            <FieldError show={touched} message={errors["whatsapp_fallback_url"]} />
          </Field>
          <Field label={tx("generalPanel.buttonLabel")}>
            <Input
              value={d.whatsapp_cta_label ?? ""}
              onChange={(e) => patch({ whatsapp_cta_label: e.target.value })}
              placeholder={tx("generalPanel.chatOnWhatsapp")}
            />
            <FieldError show={touched} message={errors["whatsapp_cta_label"]} />
          </Field>
          <Field
            label={tx("generalPanel.prefilledMessage")}
            hint={tx("generalPanel.siteAndPageAreReplaced")}
          >
            <Input
              value={d.whatsapp_message ?? ""}
              onChange={(e) => patch({ whatsapp_message: e.target.value })}
              placeholder={tx("generalPanel.hiIDLikeTo")}
            />
            <FieldError show={touched} message={errors["whatsapp_message"]} />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground break-all">
          Preview:{" "}
          {
            resolveWhatsAppCta(
              {
                enabled: d.whatsapp_cta_enabled !== false,
                token: d.whatsapp_token ?? null,
                message: d.whatsapp_message ?? null,
                label: d.whatsapp_cta_label ?? null,
                fallbackUrl: d.whatsapp_fallback_url ?? null,
              },
              { site: d.platform_name || `${BRAND_NAME}`, page: "/" },
            ).href
          }
        </p>
      </div>

      <BrandPreview
        name={d.platform_name || `${BRAND_NAME}`}
        tagline={d.tagline}
        logoUrl={(read("branding") as { logo_url?: string }).logo_url}
      />
    </SectionCard>
  );
}

/* ---------- Landing Page ---------- */

/**
 * Landing-page copy and imagery. The page's layout is fixed code; every
 * editable slot is declared in `LANDING_SECTIONS`, so this panel is
 * generated from that registry — adding a slot there adds a field here.
 * An empty field means "use the built-in default", which is why each input
 * shows the shipped copy as its placeholder.
 */
function LandingPanel() {
  const { t: tx } = useTranslation("admin");
  const { q, save, read } = useSettings();
  const saved = read("landing") as Record<string, string>;
  const [d, patch, reset] = useLocalDraft(saved);
  const dirty = JSON.stringify(saved) !== JSON.stringify(d);

  const submit = () => {
    // Blank values are dropped rather than stored, so a cleared field falls
    // back to the built-in default instead of rendering as empty text.
    const value: Record<string, string> = {};
    for (const [k, v] of Object.entries(d)) {
      if (typeof v === "string" && v.trim()) value[k] = v.trim();
    }
    save.mutate({ key: "landing", value });
  };

  if (q.isLoading)
    return <p className="text-base text-muted-foreground">{tx("landingPanel.loading")}</p>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <CardTitle>{tx("landingPanel.landingPage")}</CardTitle>
              {dirty && (
                <Badge variant="warning" dot>
                  {tx("landingPanel.unsavedChanges")}
                </Badge>
              )}
            </div>
            <CardDescription>{tx("landingPanel.replaceThePublicLandingPage")}</CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild variant="light" size="sm">
              <Link to={"/admin/marketing-pages" as never}>
                {tx("landingPanel.manageMarketingPages")}
              </Link>
            </Button>
            <Button asChild variant="light" size="sm">
              <a href="/" target="_blank" rel="noreferrer">
                {tx("landingPanel.viewLandingPage")}
                <ExternalLink width={15} height={15} className="h-3.5 w-3.5" />
              </a>
            </Button>
            {dirty && (
              <Button variant="ghost" size="sm" onClick={reset}>
                {tx("landingPanel.discard")}
              </Button>
            )}
            <SaveButton onSave={submit} saving={save.isPending} size="sm" />
          </div>
        </CardHeader>
      </Card>

      {LANDING_SECTIONS.map((section) => (
        <Card key={section.id}>
          <CardHeader>
            <CardTitle>{section.title}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
            {section.fields.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                {f.kind === "image" ? (
                  <ImageDropUpload
                    label={f.label}
                    labelHidden
                    value={d[f.key]}
                    onChange={(v) => patch({ [f.key]: v ?? "" } as Partial<typeof d>)}
                    scope={{ kind: "platform" }}
                    slot={`landing-${f.key}`}
                    hint={tx("landingPanel.pngOrJpegKeepThe")}
                  />
                ) : f.kind === "textarea" ? (
                  <Textarea
                    rows={3}
                    value={d[f.key] ?? ""}
                    placeholder={f.fallback}
                    onChange={(e) => patch({ [f.key]: e.target.value } as Partial<typeof d>)}
                  />
                ) : (
                  <Input
                    value={d[f.key] ?? ""}
                    placeholder={f.fallback}
                    onChange={(e) => patch({ [f.key]: e.target.value } as Partial<typeof d>)}
                  />
                )}
              </Field>
            ))}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardFooter className="justify-end pt-5">
          {dirty && (
            <Button variant="ghost" onClick={reset}>
              {tx("landingPanel.discard")}
            </Button>
          )}
          <SaveButton onSave={submit} saving={save.isPending} />
        </CardFooter>
      </Card>
    </div>
  );
}

/* ---------- Branding ---------- */

type BrandingValues = {
  logo_url?: string;
  dark_logo_url?: string;
  favicon_url?: string;
  social_image_url?: string;
  primary_color?: string;
  accent_color?: string;
  footer_html?: string;
};

function BrandingPanel() {
  const { t: tx } = useTranslation("admin");
  const { q, save, read } = useSettings();
  const saved = read("branding") as BrandingValues;
  const [d, patch, reset] = useLocalDraft(saved);
  const [touched, setTouched] = useState(false);
  const { setPreviewAccent } = useTenantAccent();
  const errors = platformFieldErrors("branding", d);
  const dirty = JSON.stringify(saved) !== JSON.stringify(d);
  const generalName =
    (read("general") as { platform_name?: string }).platform_name || `${BRAND_NAME}`;

  // Live-preview the accent while editing; restore the saved one on unmount.
  useEffect(() => () => setPreviewAccent(null), [setPreviewAccent]);

  const submit = () => {
    setTouched(true);
    const errCount = Object.keys(errors).length;
    if (errCount) {
      toast.error(`Fix ${errCount} field${errCount > 1 ? "s" : ""} before saving`);
      return;
    }
    save.mutate({ key: "branding", value: d });
    setTouched(false);
    setPreviewAccent(null);
  };

  if (q.isLoading)
    return <p className="text-base text-muted-foreground">{tx("brandingPanel.loading")}</p>;

  return (
    <SectionCard
      title={tx("brandingPanel.branding")}
      description={tx("brandingPanel.logosColorsAndFooterCopy")}
      footer={
        <>
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                reset();
                setPreviewAccent(null);
              }}
            >
              {tx("brandingPanel.discard")}
            </Button>
          )}
          <SaveButton onSave={submit} saving={save.isPending} />
        </>
      }
    >
      {dirty && (
        <Badge variant="warning" dot className="w-fit">
          {tx("brandingPanel.unsavedChanges")}
        </Badge>
      )}
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field
          label={tx("brandingPanel.logoLight")}
          hint={tx("brandingPanel.sidebarAndFooterOnLight")}
        >
          <ImageDropUpload
            label={tx("brandingPanel.lightLogo")}
            value={d.logo_url}
            onChange={(v) => patch({ logo_url: v })}
            scope={{ kind: "platform" }}
            slot="logo-light"
          />
          <FieldError show={touched} message={errors["logo_url"]} />
        </Field>
        <Field label={tx("brandingPanel.logoDark")} hint={tx("brandingPanel.usedWhenTheAppIs")}>
          <ImageDropUpload
            label={tx("brandingPanel.darkLogo")}
            value={d.dark_logo_url}
            onChange={(v) => patch({ dark_logo_url: v })}
            scope={{ kind: "platform" }}
            slot="logo-dark"
            dark
          />
          <FieldError show={touched} message={errors["dark_logo_url"]} />
        </Field>
        <Field
          label={tx("brandingPanel.favicon")}
          hint={tx("brandingPanel.appliedToTheBrowserTab")}
        >
          <ImageDropUpload
            label={tx("brandingPanel.favicon")}
            value={d.favicon_url}
            onChange={(v) => patch({ favicon_url: v })}
            scope={{ kind: "platform" }}
            slot="favicon"
            hint={tx("brandingPanel.squarePngSvgOrIco")}
          />
          <FieldError show={touched} message={errors["favicon_url"]} />
        </Field>
        <Field
          label={tx("brandingPanel.socialShareImage")}
          hint={tx("brandingPanel.usedForLinkPreviewsOn")}
        >
          <ImageDropUpload
            label={tx("brandingPanel.socialImage")}
            value={d.social_image_url}
            onChange={(v) => patch({ social_image_url: v })}
            scope={{ kind: "platform" }}
            slot="social-image"
            hint={tx("brandingPanel.pngOrJpeg1200630")}
          />
          <FieldError show={touched} message={errors["social_image_url"]} />
        </Field>

        <Field
          label={tx("brandingPanel.primaryColor")}
          hint={tx("brandingPanel.basePrimaryTokenForButtons")}
        >
          <ColorPicker
            value={d.primary_color ?? ""}
            onChange={(primary_color) => patch({ primary_color })}
            placeholder="#2563eb"
            allowOpacity={false}
            ariaLabel={tx("brandingPanel.pickPrimaryColor")}
            className={
              touched && errors["primary_color"]
                ? "border-destructive ring-2 ring-destructive/20"
                : undefined
            }
          />
          <FieldError show={touched} message={errors["primary_color"]} />
        </Field>
        <Field
          label={tx("brandingPanel.accentColor")}
          hint={tx("brandingPanel.platformWideAccentPreviewedLive")}
        >
          <ColorPicker
            value={d.accent_color ?? ""}
            onChange={(accent_color) => {
              patch({ accent_color });
              setPreviewAccent(accent_color || null);
            }}
            placeholder={DEFAULT_ACCENT}
            allowOpacity={false}
            ariaLabel={tx("brandingPanel.pickAccentColor")}
            className={
              touched && errors["accent_color"]
                ? "border-destructive ring-2 ring-destructive/20"
                : undefined
            }
          />
          <FieldError show={touched} message={errors["accent_color"]} />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {ACCENT_PRESETS.map((p) => {
              const selected = d.accent_color?.toLowerCase() === p.value.toLowerCase();
              return (
                <button
                  key={p.value}
                  type="button"
                  title={p.label}
                  aria-label={`Use ${p.label} accent`}
                  aria-pressed={selected}
                  onClick={() => {
                    patch({ accent_color: p.value });
                    setPreviewAccent(p.value);
                  }}
                  className={cn(
                    "control-focus h-10 w-10 cursor-pointer rounded-full transition-transform hover:scale-105",
                    selected ? "border-0" : "border border-[var(--control-border)]",
                  )}
                  style={{
                    background: p.value,
                    ...(selected
                      ? { boxShadow: "0 0 0 2px var(--card), 0 0 0 4px var(--brand-primary)" }
                      : undefined),
                  }}
                />
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                patch({ accent_color: "" });
                setPreviewAccent(null);
              }}
            >
              {tx("brandingPanel.reset")}
            </Button>
          </div>
        </Field>
      </div>

      <Field
        label={tx("brandingPanel.footerCopy")}
        hint={tx("brandingPanel.plainTextOrSimpleHtml")}
      >
        <Textarea
          rows={3}
          value={d.footer_html ?? ""}
          onChange={(e) => patch({ footer_html: e.target.value })}
        />
        <FieldError show={touched} message={errors["footer_html"]} />
      </Field>

      <BrandPreview
        name={generalName}
        logoUrl={d.logo_url}
        accent={d.accent_color}
        primary={d.primary_color}
        footerHtml={d.footer_html}
      />
    </SectionCard>
  );
}

function FieldError({ show, message }: { show: boolean; message?: string }) {
  if (!show || !message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function BrandPreview({
  name,
  tagline,
  logoUrl,
  accent,
  primary,
  footerHtml,
}: {
  name: string;
  tagline?: string;
  logoUrl?: string;
  accent?: string;
  primary?: string;
  footerHtml?: string;
}) {
  const { t: tx } = useTranslation("admin");
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-[var(--hairline)] bg-[var(--bg-layer-1)] px-4 py-2.5">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="h-6 max-w-[120px] object-contain" />
        ) : (
          <span
            className="flex h-6 w-6 items-center justify-center rounded-[8px] text-xs font-semibold text-white"
            style={{ background: accent || primary || DEFAULT_ACCENT }}
          >
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-foreground">{name}</p>
          {tagline && <p className="truncate text-xs text-muted-foreground">{tagline}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 px-4 py-3">
        <span
          className="rounded-[8px] px-3 py-1.5 text-xs font-medium text-white"
          style={{ background: primary || accent || DEFAULT_ACCENT }}
        >
          {tx("brandPreview.primaryAction")}
        </span>
        <span
          className="rounded-[8px] border px-3 py-1.5 text-xs font-medium"
          style={{ borderColor: accent || DEFAULT_ACCENT, color: accent || DEFAULT_ACCENT }}
        >
          {tx("brandPreview.accent")}
        </span>
      </div>
      {footerHtml && (
        <div className="border-t border-[var(--hairline)] px-4 py-2.5 text-xs text-muted-foreground">
          {footerHtml.replace(/<[^>]*>/g, "")}
        </div>
      )}
    </Card>
  );
}

/* ---------- Localization ---------- */

function LocalizationPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("localization") as {
      default_language?: string;
      enabled_languages?: string[];
      default_currency?: string;
      enabled_currencies?: string[];
      default_timezone?: string;
      enabled_timezones?: string[];
      date_format?: string;
      time_format?: "12h" | "24h";
      rtl_auto?: boolean;
      allow_user_language?: boolean;
      fallback_language?: string;
      interface_languages?: string[];
      allow_workspace_language?: boolean;
      detect_browser_language?: boolean;
    },
  );
  // How complete each shipped translation is (loads the locale files on demand).
  const [coverage, setCoverage] = useState<Record<string, number>>({});
  useEffect(() => {
    let alive = true;
    void Promise.all(
      UI_LOCALES.map(async (l) => [l, await uiLocaleCoverage(l).catch(() => 0)] as const),
    ).then((rows) => alive && setCoverage(Object.fromEntries(rows)));
    return () => {
      alive = false;
    };
  }, []);

  const enabledLangs = d.enabled_languages?.length ? d.enabled_languages : COMMON_LANGUAGES;
  const enabledCurrencies = d.enabled_currencies?.length ? d.enabled_currencies : COMMON_CURRENCIES;
  const enabledTzs = d.enabled_timezones?.length ? d.enabled_timezones : COMMON_TIMEZONES;

  const langOptions = useMemo(
    () =>
      WORLD_LANGUAGES.map((l) => ({
        value: l.code,
        label: `${l.label} — ${l.native}`,
        hint: l.rtl ? `${l.code} · RTL` : l.code,
      })),
    [],
  );
  const currencyOptions = useMemo(
    () =>
      WORLD_CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.label}`,
        hint: c.symbol,
      })),
    [],
  );
  const tzOptions = useMemo(
    () =>
      WORLD_TIMEZONES.map((z) => ({
        value: z,
        label: z.replace(/_/g, " "),
        hint: timezoneOffsetLabel(z),
      })),
    [],
  );

  const defaultLang = d.default_language ?? "en";
  const defaultCurrency = d.default_currency ?? "USD";
  const defaultTz = d.default_timezone ?? "UTC";

  // The default must always be part of the enabled set.
  const langChoices = Array.from(new Set([...enabledLangs, defaultLang]));
  // Default and fallback decide the INTERFACE language (lib/i18n/ui.ts), so offer only
  // languages with interface translations, keeping a saved older value visible.
  // …and only the enabled ones (the same list the profile Language menu offers).
  const uiChoices = (saved: string | undefined) =>
    saved && !offeredUi.includes(saved) ? [saved, ...offeredUi] : offeredUi;
  // Enabled languages are the one list: each is offered in the app (profile →
  // Language) once it has a translation — shipped with the app or made with AI.
  const sameLang = (a: string, b: string) =>
    a === b || a.toLowerCase().split("-")[0] === b.toLowerCase().split("-")[0];
  const uiMatch = (code: string) =>
    UI_LOCALES.find((ui) => ui === code) ?? UI_LOCALES.find((ui) => sameLang(ui, code));
  // App translations that are not offered because their language is not enabled.
  const notEnabledUi = UI_LOCALES.filter((ui) => !langChoices.some((c) => sameLang(ui, c)));
  const offeredUi = UI_LOCALES.filter((ui) => !notEnabledUi.includes(ui));
  const enableLang = (code: string) =>
    patch({ enabled_languages: Array.from(new Set([...enabledLangs, code])) });
  const currencyChoices = Array.from(new Set([...enabledCurrencies, defaultCurrency]));
  const tzChoices = Array.from(new Set([...enabledTzs, defaultTz]));

  const sample = useMemo(() => {
    try {
      return {
        money: new Intl.NumberFormat(defaultLang, {
          style: "currency",
          currency: defaultCurrency,
        }).format(1234.56),
        time: new Intl.DateTimeFormat(defaultLang, {
          timeZone: defaultTz,
          dateStyle: "medium",
          timeStyle: "short",
          hour12: (d.time_format ?? "24h") === "12h",
        }).format(new Date()),
      };
    } catch {
      return { money: `${defaultCurrency} 1,234.56`, time: new Date().toISOString() };
    }
  }, [defaultLang, defaultCurrency, defaultTz, d.time_format]);

  return (
    <SectionCard
      title={tx("localizationPanel.localization")}
      description={tx("localizationPanel.languagesCurrenciesAndTimezonesOffer")}
      footer={
        <SaveButton
          onSave={() =>
            save.mutate({
              key: "localization",
              value: {
                ...d,
                enabled_languages: langChoices,
                enabled_currencies: currencyChoices,
                enabled_timezones: tzChoices,
              },
            })
          }
          saving={save.isPending}
        />
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 [&>*]:min-w-0">
        <Field label={tx("localizationPanel.defaultLanguage")}>
          <Select value={defaultLang} onValueChange={(v) => patch({ default_language: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {uiChoices(defaultLang).map((l) => (
                <SelectItem key={l} value={l}>
                  {UI_LOCALES.includes(l) ? localeNativeName(l) : languageLabel(l)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={tx("localizationPanel.defaultCurrency")}>
          <Select value={defaultCurrency} onValueChange={(v) => patch({ default_currency: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {currencyChoices.map((c) => (
                <SelectItem key={c} value={c}>
                  {currencyLabel(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={tx("localizationPanel.defaultTimezone")}>
          <Select value={defaultTz} onValueChange={(v) => patch({ default_timezone: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {tzChoices.map((z) => (
                <SelectItem key={z} value={z}>
                  {timezoneLabel(z)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 [&>*]:min-w-0">
        <LocaleMultiSelect
          label={tx("localizationPanel.enabledLanguages")}
          description={`${WORLD_LANGUAGES.length} languages available`}
          options={langOptions}
          selected={enabledLangs}
          onChange={(next) => patch({ enabled_languages: next })}
        />
        <LocaleMultiSelect
          label={tx("localizationPanel.enabledCurrencies")}
          description={`${WORLD_CURRENCIES.length} ISO 4217 currencies`}
          options={currencyOptions}
          selected={enabledCurrencies}
          onChange={(next) => patch({ enabled_currencies: next })}
        />
        <LocaleMultiSelect
          label={tx("localizationPanel.enabledTimezones")}
          description={`${WORLD_TIMEZONES.length} IANA timezones`}
          options={tzOptions}
          selected={enabledTzs}
          onChange={(next) => patch({ enabled_timezones: next })}
        />
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 [&>*]:min-w-0">
        <Field label={tx("localizationPanel.dateFormat")}>
          <Select
            value={d.date_format ?? "YYYY-MM-DD"}
            onValueChange={(v) => patch({ date_format: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_FORMAT_OPTIONS.map((f) => (
                <SelectItem key={f} value={f}>
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={tx("localizationPanel.timeFormat")}>
          <Select
            value={d.time_format ?? "24h"}
            onValueChange={(v) => patch({ time_format: v as "12h" | "24h" })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="12h">12-hour</SelectItem>
              <SelectItem value="24h">24-hour</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label={tx("localizationPanel.translationFallbackLanguage")}>
          <Select
            value={d.fallback_language ?? "en"}
            onValueChange={(v) => patch({ fallback_language: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {uiChoices(d.fallback_language ?? "en").map((l) => (
                <SelectItem key={l} value={l}>
                  {UI_LOCALES.includes(l) ? localeNativeName(l) : languageLabel(l)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Card className="grid gap-2.5 p-3">
        <div className="flex items-center gap-1.5">
          <div className="font-heading text-[14px] font-semibold leading-snug text-foreground">
            {tx("localizationPanel.appLanguages")}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{tx("localizationPanel.appLanguagesHelp")}</p>
        <div className="grid gap-2">
          {langChoices.map((code) => {
            const ui = uiMatch(code);
            // No shipped translation (or an AI one): translate / update / remove with AI.
            if (!ui || isAiUiLocale(ui)) return <AiLanguageTranslator key={code} code={code} />;
            return (
              <div
                key={code}
                className="flex flex-wrap items-center gap-3 rounded-[12px] border border-[var(--control-border)] px-3 py-2"
              >
                <span lang={ui} className="min-w-[110px] text-[13.5px] font-medium">
                  {localeNativeName(ui)}
                </span>
                <Badge variant="outline" className="text-[11px]">
                  {tx("localizationPanel.builtIn")}
                  {coverage[ui] !== undefined && ` · ${Math.floor(coverage[ui] * 100)}%`}
                </Badge>
                <span className="ml-auto inline-flex items-center gap-1 text-xs text-success">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  {tx("localizationPanel.inLanguageMenu")}
                </span>
              </div>
            );
          })}
        </div>
        {notEnabledUi.length > 0 && (
          <div className="grid gap-2 border-t border-[var(--hairline)] pt-2.5">
            <span className="text-xs text-muted-foreground">
              {tx("localizationPanel.notEnabledHelp")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {notEnabledUi.map((ui) => (
                <Button
                  key={ui}
                  size="sm"
                  variant="outline"
                  lang={ui}
                  onClick={() => enableLang(ui)}
                  aria-label={tx("localizationPanel.enableLanguage", {
                    name: localeNativeName(ui),
                  })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {localeNativeName(ui)}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card className="grid sm:grid-cols-2 overflow-hidden divide-y sm:divide-y-0 [&>*]:min-w-0 [&>*]:px-3.5 [&>*]:py-2.5 sm:[&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(-n+2)]:border-b">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span className="text-[13px] font-medium leading-snug">
              {tx("localizationPanel.allowWorkspaceLanguage")}
            </span>
            <InfoTooltip
              content={tx("localizationPanel.allowWorkspaceLanguageHelp")}
              label={tx("localizationPanel.allowWorkspaceLanguage")}
              className="shrink-0"
            />
          </div>
          <Switch
            checked={d.allow_workspace_language ?? true}
            onCheckedChange={(v) => patch({ allow_workspace_language: v })}
          />
        </div>
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span className="text-[13px] font-medium leading-snug">
              {tx("localizationPanel.detectBrowserLanguage")}
            </span>
            <InfoTooltip
              content={tx("localizationPanel.detectBrowserLanguageHelp")}
              label={tx("localizationPanel.detectBrowserLanguage")}
              className="shrink-0"
            />
          </div>
          <Switch
            checked={d.detect_browser_language ?? true}
            onCheckedChange={(v) => patch({ detect_browser_language: v })}
          />
        </div>
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span className="text-[13px] font-medium leading-snug">
              {tx("localizationPanel.automaticRightToLeft")}
            </span>
            <InfoTooltip
              content={tx("localizationPanel.flipLayoutDirectionForArabic")}
              label={tx("localizationPanel.automaticRightToLeft")}
              className="shrink-0"
            />
          </div>
          <Switch checked={d.rtl_auto ?? true} onCheckedChange={(v) => patch({ rtl_auto: v })} />
        </div>
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span className="text-[13px] font-medium leading-snug">
              {tx("localizationPanel.letMembersPickTheirLanguage")}
            </span>
            <InfoTooltip
              content={tx("localizationPanel.usersMayChooseAnyEnabled")}
              label={tx("localizationPanel.letMembersPickTheirLanguage")}
              className="shrink-0"
            />
          </div>
          <Switch
            checked={d.allow_user_language ?? true}
            onCheckedChange={(v) => patch({ allow_user_language: v })}
          />
        </div>
      </Card>

      <Surface className="px-3.5 py-2 text-xs text-muted-foreground rounded-md">
        {tx("localizationPanel.preview", { money: sample.money, time: sample.time })}
        {isRtlLanguage(defaultLang) && " · layout renders right-to-left"}
      </Surface>
    </SectionCard>
  );
}

/* ---------- SMTP ---------- */

function SmtpPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("smtp") as {
      provider?: string;
      host?: string;
      port?: number;
      username?: string;
      from_name?: string;
      from_email?: string;
      reply_to?: string;
      use_tls?: boolean;
      use_managed_email?: boolean;
    },
  );
  return (
    <SectionCard
      title={tx("smtpPanel.smtpEmailDelivery")}
      description={tx("smtpPanel.usesThePlatformSBuilt")}
      footer={
        <SaveButton onSave={() => save.mutate({ key: "smtp", value: d })} saving={save.isPending} />
      }
    >
      <ToggleRow
        label={tx("smtpPanel.useBuiltInManagedEmail")}
        description={tx("smtpPanel.recommendedHandlesSuppressionRetries")}
        checked={d.use_managed_email ?? true}
        onChange={(v) => patch({ use_managed_email: v })}
      />
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field label={tx("smtpPanel.fromName")}>
          <Input value={d.from_name ?? ""} onChange={(e) => patch({ from_name: e.target.value })} />
        </Field>
        <Field label={tx("smtpPanel.fromEmail")}>
          <Input
            value={d.from_email ?? ""}
            onChange={(e) => patch({ from_email: e.target.value })}
          />
        </Field>
        <Field label={tx("smtpPanel.replyTo")}>
          <Input value={d.reply_to ?? ""} onChange={(e) => patch({ reply_to: e.target.value })} />
        </Field>
        <Field label={tx("smtpPanel.provider")}>
          <Input
            value={d.provider ?? "resend"}
            onChange={(e) => patch({ provider: e.target.value })}
            placeholder={tx("smtpPanel.resendSmtp")}
          />
        </Field>
      </div>
      {!(d.use_managed_email ?? true) && (
        <div className="grid md:grid-cols-3 gap-4">
          <Field label={tx("smtpPanel.host")}>
            <Input value={d.host ?? ""} onChange={(e) => patch({ host: e.target.value })} />
          </Field>
          <Field label={tx("smtpPanel.port")}>
            <Input
              type="number"
              value={d.port ?? 587}
              onChange={(e) => patch({ port: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("smtpPanel.username")}>
            <Input value={d.username ?? ""} onChange={(e) => patch({ username: e.target.value })} />
          </Field>
          <ToggleRow
            label={tx("smtpPanel.useTls")}
            checked={d.use_tls ?? true}
            onChange={(v) => patch({ use_tls: v })}
            className="md:col-span-3"
          />
          <p className="text-xs text-muted-foreground md:col-span-3 flex gap-1 items-center">
            <ShieldAlert width={12} height={12} className="h-3 w-3 shrink-0" />
            {tx("smtpPanel.smtpPasswordIsStoredAs")}
          </p>
        </div>
      )}
    </SectionCard>
  );
}

/* ---------- Storage ---------- */

function StoragePanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("storage") as {
      provider?: string;
      bucket?: string;
      region?: string;
      max_upload_mb?: number;
      allowed_mime?: string;
      per_org_quota_gb?: number;
      virus_scan?: boolean;
    },
  );
  return (
    <SectionCard
      title={tx("storagePanel.storage")}
      description={tx("storagePanel.objectStorageDefaultsAndPer")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "storage", value: d })}
          saving={save.isPending}
        />
      }
    >
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field label={tx("storagePanel.provider")}>
          <Input
            value={d.provider ?? "supabase"}
            onChange={(e) => patch({ provider: e.target.value })}
            placeholder={tx("storagePanel.supabaseS3R2Gcs")}
          />
        </Field>
        <Field label={tx("storagePanel.defaultBucket")}>
          <Input value={d.bucket ?? ""} onChange={(e) => patch({ bucket: e.target.value })} />
        </Field>
        <Field label={tx("storagePanel.region")}>
          <Input value={d.region ?? ""} onChange={(e) => patch({ region: e.target.value })} />
        </Field>
        <Field label={tx("storagePanel.maxUploadMb")}>
          <Input
            type="number"
            value={d.max_upload_mb ?? 50}
            onChange={(e) => patch({ max_upload_mb: Number(e.target.value) })}
          />
        </Field>
        <Field label={tx("storagePanel.perOrgQuotaGb")}>
          <Input
            type="number"
            value={d.per_org_quota_gb ?? 25}
            onChange={(e) => patch({ per_org_quota_gb: Number(e.target.value) })}
          />
        </Field>
      </div>
      <Field
        label={tx("storagePanel.allowedMimeTypesCommaSeparated")}
        hint={tx("storagePanel.leaveEmptyToAllowAll")}
      >
        <Input
          value={d.allowed_mime ?? ""}
          onChange={(e) => patch({ allowed_mime: e.target.value })}
          placeholder={tx("storagePanel.imageApplicationPdf")}
        />
      </Field>
      <ToggleRow
        label={tx("storagePanel.virusScanUploadedFiles")}
        checked={d.virus_scan ?? false}
        onChange={(v) => patch({ virus_scan: v })}
      />
    </SectionCard>
  );
}

/* ---------- Security ---------- */

function SecurityPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("security") as {
      password_min_length?: number;
      password_require_symbols?: boolean;
      password_require_numbers?: boolean;
      password_hibp?: boolean;
      session_timeout_minutes?: number;
      max_failed_attempts?: number;
      lockout_minutes?: number;
      ip_allowlist?: string;
      force_https?: boolean;
    },
  );
  return (
    <div className="space-y-4">
      <SectionCard
        title={tx("securityPanel.security")}
        description={tx("securityPanel.passwordSessionAndLockoutDefaults")}
        footer={
          <SaveButton
            onSave={() => save.mutate({ key: "security", value: d })}
            saving={save.isPending}
          />
        }
      >
        <div className="grid md:grid-cols-3 gap-4">
          <Field label={tx("securityPanel.passwordMinLength")}>
            <Input
              type="number"
              value={d.password_min_length ?? 12}
              onChange={(e) => patch({ password_min_length: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("securityPanel.sessionTimeoutMinutes")}>
            <Input
              type="number"
              value={d.session_timeout_minutes ?? 60}
              onChange={(e) => patch({ session_timeout_minutes: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("securityPanel.maxFailedAttempts")}>
            <Input
              type="number"
              value={d.max_failed_attempts ?? 5}
              onChange={(e) => patch({ max_failed_attempts: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("securityPanel.lockoutDurationMinutes")}>
            <Input
              type="number"
              value={d.lockout_minutes ?? 15}
              onChange={(e) => patch({ lockout_minutes: Number(e.target.value) })}
            />
          </Field>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <ToggleRow
            label={tx("securityPanel.requireSymbols")}
            checked={d.password_require_symbols ?? true}
            onChange={(v) => patch({ password_require_symbols: v })}
          />
          <ToggleRow
            label={tx("securityPanel.requireNumbers")}
            checked={d.password_require_numbers ?? true}
            onChange={(v) => patch({ password_require_numbers: v })}
          />
          <ToggleRow
            label={tx("securityPanel.checkAgainstHibp")}
            checked={d.password_hibp ?? true}
            onChange={(v) => patch({ password_hibp: v })}
          />
          <ToggleRow
            label={tx("securityPanel.forceHttps")}
            checked={d.force_https ?? true}
            onChange={(v) => patch({ force_https: v })}
          />
        </div>
        <Field
          label={tx("securityPanel.globalIpAllowlistCommaSeparated")}
          hint={tx("securityPanel.emptyAllowAll")}
        >
          <Input
            value={d.ip_allowlist ?? ""}
            onChange={(e) => patch({ ip_allowlist: e.target.value })}
            placeholder="10.0.0.0/8, 192.168.1.0/24"
          />
        </Field>
      </SectionCard>
      <LinkOutPanel
        to="/admin/security"
        label={tx("securityPanel.securityCenter")}
        description={tx("securityPanel.viewLiveSecurityEventsIp")}
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  className,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <Card className={cn("flex items-center justify-between gap-3 px-4 py-3", className)}>
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={id} className="block cursor-pointer text-[13.5px] font-medium leading-snug">
          {label}
        </Label>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Card>
  );
}

/* ---------- Analytics ---------- */

type AnalyticsValues = {
  provider?: AnalyticsProvider;
  key?: string;
  host?: string;
  track_page_views?: boolean;
  require_consent?: boolean;
  debug?: boolean;
};

function AnalyticsPanel() {
  const { t: tx } = useTranslation("admin");
  const { q, save, read } = useSettings();
  const saved = read("analytics") as AnalyticsValues;
  const [d, patch] = useLocalDraft(saved);
  const [touched, setTouched] = useState(false);
  const provider = d.provider ?? "none";
  const errors = platformFieldErrors("analytics", d);

  const submit = () => {
    setTouched(true);
    const errCount = Object.keys(errors).length;
    if (errCount) {
      toast.error(`Fix ${errCount} field${errCount > 1 ? "s" : ""} before saving`);
      return;
    }
    save.mutate({ key: "analytics", value: d });
    setTouched(false);
  };

  if (q.isLoading)
    return <p className="text-base text-muted-foreground">{tx("analyticsPanel.loading")}</p>;

  return (
    <SectionCard
      title={tx("analyticsPanel.analytics")}
      description={tx("analyticsPanel.trackLandingCtasPricingClicks")}
      footer={<SaveButton onSave={submit} saving={save.isPending} />}
    >
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field label={tx("analyticsPanel.provider")}>
          <Select
            value={provider}
            onValueChange={(v) => patch({ provider: v as AnalyticsProvider })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ANALYTICS_PROVIDERS.map((p) => (
                <SelectItem key={p} value={p}>
                  {ANALYTICS_PROVIDER_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid gap-1.5">
          <Field label={tx("analyticsPanel.identifier")} hint={ANALYTICS_KEY_HINTS[provider]}>
            <Input
              value={d.key ?? ""}
              onChange={(e) => patch({ key: e.target.value })}
              placeholder={
                provider === "ga4"
                  ? "G-XXXXXXXXXX"
                  : provider === "gtm"
                    ? "GTM-XXXXXXX"
                    : provider === "posthog"
                      ? "phc_..."
                      : "swiftchat.app"
              }
              disabled={provider === "none"}
            />
          </Field>
          <FieldError show={touched} message={errors["key"]} />
        </div>
      </div>

      {(provider === "posthog" || provider === "plausible") && (
        <div className="grid gap-1.5">
          <Field
            label={tx("analyticsPanel.ingestHost")}
            hint={tx("analyticsPanel.leaveEmptyForTheVendor")}
          >
            <Input
              value={d.host ?? ""}
              onChange={(e) => patch({ host: e.target.value })}
              placeholder="https://eu.i.posthog.com"
            />
          </Field>
          <FieldError show={touched} message={errors["host"]} />
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-3">
        <ToggleRow
          label={tx("analyticsPanel.trackPageViews")}
          checked={d.track_page_views ?? true}
          onChange={(v) => patch({ track_page_views: v })}
        />
        <ToggleRow
          label={tx("analyticsPanel.requireCookieConsent")}
          checked={d.require_consent ?? true}
          onChange={(v) => patch({ require_consent: v })}
        />
        <ToggleRow
          label={tx("analyticsPanel.debugToConsole")}
          checked={d.debug ?? false}
          onChange={(v) => patch({ debug: v })}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {tx("analyticsPanel.eventsEmitted")} <code>page_view</code>, <code>cta_click</code>,{" "}
        <code>nav_click</code>, <code>pricing_click</code>, <code>whatsapp_click</code>,{" "}
        <code>lead_form_start</code>, <code>lead_form_submit</code>, <code>lead_form_success</code>,{" "}
        <code>lead_form_error</code>.
      </p>
    </SectionCard>
  );
}

/* ---------- Authentication ---------- */

function AuthPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("authentication") as {
      allow_signups?: boolean;
      require_email_verification?: boolean;
      require_mfa?: boolean;
      enable_google?: boolean;
      enable_apple?: boolean;
      enable_saml_sso?: boolean;
      enable_magic_link?: boolean;
      invite_only?: boolean;
      default_role?: string;
    },
  );
  return (
    <SectionCard
      title={tx("authPanel.authentication")}
      description={tx("authPanel.signInMethodsMfaPolicy")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "authentication", value: d })}
          saving={save.isPending}
        />
      }
    >
      <div className="grid md:grid-cols-2 gap-3">
        <ToggleRow
          label={tx("authPanel.allowPublicSignups")}
          checked={d.allow_signups ?? true}
          onChange={(v) => patch({ allow_signups: v })}
        />
        <ToggleRow
          label={tx("authPanel.inviteOnlyWorkspaces")}
          checked={d.invite_only ?? false}
          onChange={(v) => patch({ invite_only: v })}
        />
        <ToggleRow
          label={tx("authPanel.requireEmailVerification")}
          checked={d.require_email_verification ?? true}
          onChange={(v) => patch({ require_email_verification: v })}
        />
        <ToggleRow
          label={tx("authPanel.requireMfaForAllUsers")}
          checked={d.require_mfa ?? false}
          onChange={(v) => patch({ require_mfa: v })}
        />
        <ToggleRow
          label={tx("authPanel.enableGoogleOauth")}
          checked={d.enable_google ?? true}
          onChange={(v) => patch({ enable_google: v })}
        />
        <ToggleRow
          label={tx("authPanel.enableAppleOauth")}
          checked={d.enable_apple ?? false}
          onChange={(v) => patch({ enable_apple: v })}
        />
        <ToggleRow
          label={tx("authPanel.enableSamlSso")}
          checked={d.enable_saml_sso ?? false}
          onChange={(v) => patch({ enable_saml_sso: v })}
        />
        <ToggleRow
          label={tx("authPanel.enableMagicLinks")}
          checked={d.enable_magic_link ?? false}
          onChange={(v) => patch({ enable_magic_link: v })}
        />
      </div>
      <Field label={tx("authPanel.defaultRoleForNewUsers")}>
        <Input
          value={d.default_role ?? "member"}
          onChange={(e) => patch({ default_role: e.target.value })}
        />
      </Field>
    </SectionCard>
  );
}

/* ---------- Billing ---------- */

function BillingPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("billing") as {
      default_currency?: string;
      trial_days?: number;
      grace_period_days?: number;
      auto_charge?: boolean;
      invoice_prefix?: string;
      tax_inclusive?: boolean;
      company_name?: string;
      company_address?: string;
      vat_id?: string;
    },
  );
  return (
    <div className="space-y-4">
      <SectionCard
        title={tx("billingPanel.billing")}
        description={tx("billingPanel.defaultTrialGraceAndInvoice")}
        footer={
          <SaveButton
            onSave={() => save.mutate({ key: "billing", value: d })}
            saving={save.isPending}
          />
        }
      >
        <div className="grid md:grid-cols-3 gap-4">
          <Field label={tx("billingPanel.defaultCurrency")}>
            <Input
              value={d.default_currency ?? "USD"}
              onChange={(e) => patch({ default_currency: e.target.value })}
            />
          </Field>
          <Field label={tx("billingPanel.trialLengthDays")}>
            <Input
              type="number"
              value={d.trial_days ?? 14}
              onChange={(e) => patch({ trial_days: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("billingPanel.paymentGracePeriodDays")}>
            <Input
              type="number"
              value={d.grace_period_days ?? 7}
              onChange={(e) => patch({ grace_period_days: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("billingPanel.invoicePrefix")}>
            <Input
              value={d.invoice_prefix ?? "INV-"}
              onChange={(e) => patch({ invoice_prefix: e.target.value })}
            />
          </Field>
          <Field label={tx("billingPanel.companyName")}>
            <Input
              value={d.company_name ?? ""}
              onChange={(e) => patch({ company_name: e.target.value })}
            />
          </Field>
          <Field label={tx("billingPanel.taxVatId")}>
            <Input value={d.vat_id ?? ""} onChange={(e) => patch({ vat_id: e.target.value })} />
          </Field>
        </div>
        <Field label={tx("billingPanel.companyAddress")}>
          <Textarea
            rows={2}
            value={d.company_address ?? ""}
            onChange={(e) => patch({ company_address: e.target.value })}
          />
        </Field>
        <div className="grid md:grid-cols-2 gap-3">
          <ToggleRow
            label={tx("billingPanel.autoChargeOnRenewal")}
            checked={d.auto_charge ?? true}
            onChange={(v) => patch({ auto_charge: v })}
          />
          <ToggleRow
            label={tx("billingPanel.pricesAreTaxInclusive")}
            checked={d.tax_inclusive ?? false}
            onChange={(v) => patch({ tax_inclusive: v })}
          />
        </div>
      </SectionCard>
      <LinkOutPanel
        to="/admin/billing"
        label={tx("billingPanel.billingDashboard")}
        description={tx("billingPanel.invoicesDunningAndRevenueAnalytics")}
      />
    </div>
  );
}

/* ---------- Payments ---------- */

function PaymentsPanel() {
  const { t: tx } = useTranslation("admin");
  const brandName = useBrandName();
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("payments") as {
      webhook_base_url?: string;
      auto_capture?: boolean;
      statement_descriptor?: string;
      retry_failed_payments?: boolean;
    },
  );
  return (
    <div className="space-y-4">
      <Surface level={1} className="space-y-4 p-5">
        <SectionHeader
          title={tx("paymentsPanel.paymentGateways")}
          subtitle={tx("paymentsPanel.addAGatewayConfigureIts")}
        />
        <GatewaySettingsPanel compact />
      </Surface>

      <SectionCard
        title={tx("paymentsPanel.checkoutDefaults")}
        description={tx("paymentsPanel.appliedToEveryGatewayUnless")}
        footer={
          <SaveButton
            onSave={() => save.mutate({ key: "payments", value: d })}
            saving={save.isPending}
          />
        }
      >
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <Field
            label={tx("paymentsPanel.webhookBaseUrl")}
            hint={tx("paymentsPanel.usedWhenGeneratingGatewayWebhook")}
          >
            <Input
              value={d.webhook_base_url ?? ""}
              onChange={(e) => patch({ webhook_base_url: e.target.value })}
              placeholder="https:///api/public/webhooks"
            />
          </Field>
          <Field
            label={tx("paymentsPanel.statementDescriptor")}
            hint={tx("paymentsPanel.shownOnCustomerCardStatements")}
          >
            <Input
              value={d.statement_descriptor ?? ""}
              onChange={(e) => patch({ statement_descriptor: e.target.value })}
              placeholder={brandName}
            />
          </Field>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <ToggleRow
            label={tx("paymentsPanel.capturePaymentsAutomatically")}
            checked={d.auto_capture ?? true}
            onChange={(v) => patch({ auto_capture: v })}
          />
          <ToggleRow
            label={tx("paymentsPanel.retryFailedPayments")}
            checked={d.retry_failed_payments ?? true}
            onChange={(v) => patch({ retry_failed_payments: v })}
          />
        </div>
      </SectionCard>

      <LinkOutPanel
        to="/admin/gateways"
        label={tx("paymentsPanel.paymentGatewaysDashboard")}
        description={tx("paymentsPanel.paymentHistoryRefundsRetriesAnd")}
      />
    </div>
  );
}

/* ---------- WhatsApp ---------- */

function WhatsAppPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("whatsapp") as {
      api_version?: string;
      default_business_id?: string;
      rate_limit_per_second?: number;
      template_review_required?: boolean;
      media_max_mb?: number;
    },
  );
  return (
    <div className="space-y-4">
      <SectionCard
        title={tx("whatsAppPanel.whatsappDefaults")}
        description={tx("whatsAppPanel.cloudApiVersionRateLimiting")}
        footer={
          <SaveButton
            onSave={() => save.mutate({ key: "whatsapp", value: d })}
            saving={save.isPending}
          />
        }
      >
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <Field label={tx("whatsAppPanel.graphApiVersion")}>
            <Input
              value={d.api_version ?? "v20.0"}
              onChange={(e) => patch({ api_version: e.target.value })}
            />
          </Field>
          <Field label={tx("whatsAppPanel.defaultWabaId")}>
            <Input
              value={d.default_business_id ?? ""}
              onChange={(e) => patch({ default_business_id: e.target.value })}
            />
          </Field>
          <Field label={tx("whatsAppPanel.globalRateLimitMsgsSec")}>
            <Input
              type="number"
              value={d.rate_limit_per_second ?? 80}
              onChange={(e) => patch({ rate_limit_per_second: Number(e.target.value) })}
            />
          </Field>
          <Field label={tx("whatsAppPanel.mediaMaxSizeMb")}>
            <Input
              type="number"
              value={d.media_max_mb ?? 16}
              onChange={(e) => patch({ media_max_mb: Number(e.target.value) })}
            />
          </Field>
        </div>
        <ToggleRow
          label={tx("whatsAppPanel.requireInternalReviewBeforeSubmittin")}
          checked={d.template_review_required ?? true}
          onChange={(v) => patch({ template_review_required: v })}
        />
      </SectionCard>
      <LinkOutPanel
        to="/admin/whatsapp"
        label={tx("whatsAppPanel.whatsappPlatform")}
        description={tx("whatsAppPanel.manageWabasPhoneNumbersAnd")}
      />
    </div>
  );
}

/* ---------- API ---------- */

function ApiPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("api") as {
      public_api_enabled?: boolean;
      default_rate_limit_per_minute?: number;
      cors_origins?: string;
      deprecated_versions?: string;
      require_api_key?: boolean;
    },
  );
  return (
    <SectionCard
      title={tx("apiPanel.publicApi")}
      description={tx("apiPanel.rateLimitsCorsAndAccess")}
      footer={
        <SaveButton onSave={() => save.mutate({ key: "api", value: d })} saving={save.isPending} />
      }
    >
      <div className="grid md:grid-cols-2 gap-3">
        <ToggleRow
          label={tx("apiPanel.publicApiEnabled")}
          checked={d.public_api_enabled ?? true}
          onChange={(v) => patch({ public_api_enabled: v })}
        />
        <ToggleRow
          label={tx("apiPanel.requireApiKey")}
          checked={d.require_api_key ?? true}
          onChange={(v) => patch({ require_api_key: v })}
        />
      </div>
      <Field label={tx("apiPanel.defaultRateLimitRequestsMinute")}>
        <Input
          type="number"
          value={d.default_rate_limit_per_minute ?? 300}
          onChange={(e) => patch({ default_rate_limit_per_minute: Number(e.target.value) })}
        />
      </Field>
      <Field label={tx("apiPanel.corsOriginsCommaSeparated")} hint={tx("apiPanel.allowsAnyOrigin")}>
        <Input
          value={d.cors_origins ?? "*"}
          onChange={(e) => patch({ cors_origins: e.target.value })}
        />
      </Field>
      <Field
        label={tx("apiPanel.deprecatedVersions")}
        hint={tx("apiPanel.returnWarningHeaderForThese")}
      >
        <Input
          value={d.deprecated_versions ?? ""}
          onChange={(e) => patch({ deprecated_versions: e.target.value })}
          placeholder={tx("apiPanel.v1V11")}
        />
      </Field>
    </SectionCard>
  );
}

/* ---------- Notifications ---------- */

function NotificationsPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("notifications") as {
      channels?: {
        email?: boolean;
        sms?: boolean;
        push?: boolean;
        in_app?: boolean;
        webhook?: boolean;
      };
      digest_frequency?: string;
      system_status_channel?: string;
    },
  );
  const c = d.channels ?? { email: true, in_app: true, push: false, sms: false, webhook: false };
  return (
    <SectionCard
      title={tx("notificationsPanel.notifications")}
      description={tx("notificationsPanel.deliveryChannelsEnabledByDefault")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "notifications", value: d })}
          saving={save.isPending}
        />
      }
    >
      <div className="grid md:grid-cols-2 gap-3">
        <ToggleRow
          label={tx("notificationsPanel.email")}
          checked={c.email ?? true}
          onChange={(v) => patch({ channels: { ...c, email: v } })}
        />
        <ToggleRow
          label={tx("notificationsPanel.inApp")}
          checked={c.in_app ?? true}
          onChange={(v) => patch({ channels: { ...c, in_app: v } })}
        />
        <ToggleRow
          label={tx("notificationsPanel.pushMobileWeb")}
          checked={c.push ?? false}
          onChange={(v) => patch({ channels: { ...c, push: v } })}
        />
        <ToggleRow
          label="SMS"
          checked={c.sms ?? false}
          onChange={(v) => patch({ channels: { ...c, sms: v } })}
        />
        <ToggleRow
          label={tx("notificationsPanel.webhookFanOut")}
          checked={c.webhook ?? false}
          onChange={(v) => patch({ channels: { ...c, webhook: v } })}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field label={tx("notificationsPanel.defaultDigestFrequency")}>
          <Select
            value={d.digest_frequency ?? "daily"}
            onValueChange={(v) => patch({ digest_frequency: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="realtime">{tx("notificationsPanel.realTime")}</SelectItem>
              <SelectItem value="hourly">{tx("notificationsPanel.hourly")}</SelectItem>
              <SelectItem value="daily">{tx("notificationsPanel.daily")}</SelectItem>
              <SelectItem value="weekly">{tx("notificationsPanel.weekly")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field
          label={tx("notificationsPanel.systemStatusChannelUrl")}
          hint={tx("notificationsPanel.slackTeamsDiscordWebhook")}
        >
          <Input
            value={d.system_status_channel ?? ""}
            onChange={(e) => patch({ system_status_channel: e.target.value })}
          />
        </Field>
      </div>
    </SectionCard>
  );
}

/* ---------- Email templates ---------- */

type EmailVariable = { token: string; desc: string };

const COMMON_EMAIL_VARS: EmailVariable[] = [
  { token: "{{user.first_name}}", desc: "Recipient's first name" },
  { token: "{{user.full_name}}", desc: "Recipient's full name" },
  { token: "{{user.email}}", desc: "Recipient's email address" },
  { token: "{{org.name}}", desc: "Workspace / organization name" },
  { token: "{{platform.name}}", desc: "Product name" },
  { token: "{{support.email}}", desc: "Support contact email" },
];

type EmailTemplateDef = {
  k: string;
  label: string;
  subject: string;
  body: string;
  variables: EmailVariable[];
};

const EMAIL_TEMPLATE_DEFS: EmailTemplateDef[] = [
  {
    k: "welcome",
    label: "Welcome",
    subject: "Welcome to {{platform.name}}, {{user.first_name}}!",
    body: 'Hi {{user.first_name}},\n\nWelcome to {{platform.name}}! Your workspace "{{org.name}}" is ready to go.\n\nGet started: {{action.url}}\n\nIf you have any questions, just reply to this email or reach us at {{support.email}}.\n\n— The {{platform.name}} team',
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{action.url}}", desc: "Link to the app / onboarding" },
    ],
  },
  {
    k: "verify_email",
    label: "Verify email",
    subject: "Verify your email for {{platform.name}}",
    body: "Hi {{user.first_name}},\n\nPlease confirm your email address to activate your account.\n\nVerify now: {{verify.link}}\n\nThis link expires in {{verify.expires_in}}. If you didn't create this account, you can ignore this email.",
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{verify.link}}", desc: "One-time email verification link" },
      { token: "{{verify.expires_in}}", desc: "Link expiry window, e.g. 24 hours" },
    ],
  },
  {
    k: "reset_password",
    label: "Reset password",
    subject: "Reset your {{platform.name}} password",
    body: "Hi {{user.first_name}},\n\nWe received a request to reset your password.\n\nReset it here: {{reset.link}}\n\nThis link expires in {{reset.expires_in}}. If you didn't request this, you can safely ignore this email — your password won't change.",
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{reset.link}}", desc: "One-time password reset link" },
      { token: "{{reset.expires_in}}", desc: "Link expiry window, e.g. 1 hour" },
    ],
  },
  {
    k: "invite",
    label: "Team invitation",
    subject: "{{inviter.name}} invited you to join {{org.name}} on {{platform.name}}",
    body: 'Hi,\n\n{{inviter.name}} has invited you to join "{{org.name}}" as {{invite.role}} on {{platform.name}}.\n\nAccept the invitation: {{invite.link}}\n\nThis invite expires on {{invite.expires_at}}.',
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{inviter.name}}", desc: "Name of the person who sent the invite" },
      { token: "{{invite.role}}", desc: "Role being granted" },
      { token: "{{invite.link}}", desc: "Invite acceptance link" },
      { token: "{{invite.expires_at}}", desc: "Invite expiry date" },
    ],
  },
  {
    k: "trial_ending",
    label: "Trial ending",
    subject: "Your {{platform.name}} trial ends in {{trial.days_left}} days",
    body: 'Hi {{user.first_name}},\n\nYour trial for "{{org.name}}" ends on {{trial.end_date}}. Add a payment method to keep your workspace active without interruption.\n\nManage billing: {{billing.url}}',
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{trial.end_date}}", desc: "Trial expiry date" },
      { token: "{{trial.days_left}}", desc: "Days remaining in the trial" },
      { token: "{{billing.url}}", desc: "Link to billing settings" },
    ],
  },
  {
    k: "payment_failed",
    label: "Payment failed",
    subject: "Action needed: payment failed for {{org.name}}",
    body: "Hi {{user.first_name}},\n\nWe couldn't collect payment of {{invoice.amount}} for invoice {{invoice.number}}.\n\nPlease update your payment method to avoid service interruption: {{billing.url}}",
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{invoice.number}}", desc: "Invoice number" },
      { token: "{{invoice.amount}}", desc: "Amount due, formatted" },
      { token: "{{billing.url}}", desc: "Link to billing settings" },
    ],
  },
  {
    k: "invoice",
    label: "Invoice",
    subject: "Invoice {{invoice.number}} from {{platform.name}}",
    body: "Hi {{user.first_name}},\n\nYour invoice {{invoice.number}} for {{invoice.amount}} is ready.\n\nDue date: {{invoice.due_date}}\nView invoice: {{invoice.url}}\n\nThank you for your business.",
    variables: [
      ...COMMON_EMAIL_VARS,
      { token: "{{invoice.number}}", desc: "Invoice number" },
      { token: "{{invoice.amount}}", desc: "Invoice total, formatted" },
      { token: "{{invoice.due_date}}", desc: "Payment due date" },
      { token: "{{invoice.url}}", desc: "Link to view/download the invoice" },
    ],
  },
];

/** Splice `token` into `current` at the field's cursor (or the end, when the ref isn't mounted yet). */
function insertTokenInto(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  current: string,
  token: string,
): string {
  if (!el) return current + token;
  const start = el.selectionStart ?? current.length;
  const end = el.selectionEnd ?? current.length;
  return current.slice(0, start) + token + current.slice(end);
}

function EmailTemplatesPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const source = read("email_templates") as Record<
    string,
    { subject?: string; body?: string; enabled?: boolean }
  >;
  const [d, patch] = useLocalDraft(source as Values);
  const [active, setActive] = useState(EMAIL_TEMPLATE_DEFS[0].k);
  const def = EMAIL_TEMPLATE_DEFS.find((t) => t.k === active) ?? EMAIL_TEMPLATE_DEFS[0];
  const cur =
    (d[active] as { subject?: string; body?: string; enabled?: boolean } | undefined) ?? {};
  const [activeField, setActiveField] = useState<"subject" | "body">("body");
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const updateCurrent = (p: Partial<typeof cur>) => patch({ [active]: { ...cur, ...p } });

  function insertVariable(token: string) {
    const field = activeField;
    const el = field === "subject" ? subjectRef.current : bodyRef.current;
    const value = field === "subject" ? (cur.subject ?? "") : (cur.body ?? "");
    const next = insertTokenInto(el, value, token);
    updateCurrent(field === "subject" ? { subject: next } : { body: next });
    const caret = (el?.selectionStart ?? value.length) + token.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function handleDrop(field: "subject" | "body", e: React.DragEvent) {
    e.preventDefault();
    const token = e.dataTransfer.getData("text/plain");
    if (!token) return;
    setActiveField(field);
    const el = field === "subject" ? subjectRef.current : bodyRef.current;
    const value = field === "subject" ? (cur.subject ?? "") : (cur.body ?? "");
    updateCurrent(
      field === "subject"
        ? { subject: insertTokenInto(el, value, token) }
        : { body: insertTokenInto(el, value, token) },
    );
  }

  return (
    <SectionCard
      title={tx("emailTemplatesPanel.emailTemplates")}
      description={tx("emailTemplatesPanel.overrideTheBuiltInSubject")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "email_templates", value: d })}
          saving={save.isPending}
        />
      }
    >
      <div className="flex flex-wrap gap-2">
        {EMAIL_TEMPLATE_DEFS.map((t) => (
          <FilterChip key={t.k} active={active === t.k} onClick={() => setActive(t.k)}>
            {t.label}
          </FilterChip>
        ))}
      </div>
      <ToggleRow
        label={tx("emailTemplatesPanel.sendThisEmail")}
        checked={cur.enabled ?? true}
        onChange={(v) => updateCurrent({ enabled: v })}
      />

      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div className="min-w-0 space-y-4">
          <Field label={tx("emailTemplatesPanel.subject")}>
            <Input
              ref={subjectRef}
              value={cur.subject ?? ""}
              onFocus={() => setActiveField("subject")}
              onChange={(e) => updateCurrent({ subject: e.target.value })}
              onDrop={(e) => handleDrop("subject", e)}
              onDragOver={(e) => e.preventDefault()}
              placeholder={def.subject}
            />
          </Field>
          <Field
            label={tx("emailTemplatesPanel.body")}
            hint={tx("emailTemplatesPanel.clickOrDragAVariable")}
          >
            <Textarea
              ref={bodyRef}
              rows={10}
              value={cur.body ?? ""}
              onFocus={() => setActiveField("body")}
              onChange={(e) => updateCurrent({ body: e.target.value })}
              onDrop={(e) => handleDrop("body", e)}
              onDragOver={(e) => e.preventDefault()}
              placeholder={def.body}
            />
          </Field>
          {!cur.subject && !cur.body && (
            <Button
              type="button"
              variant="light"
              size="sm"
              onClick={() => updateCurrent({ subject: def.subject, body: def.body })}
            >
              {tx("emailTemplatesPanel.useDefaultTemplate")}
            </Button>
          )}
        </div>

        <div className="min-w-0">
          <GroupList>
            <GroupListHeader className="px-3 py-2.5">
              {tx("emailTemplatesPanel.variablesClickOrDragInto")}
            </GroupListHeader>
            {def.variables.map((v) => (
              <button
                key={v.token}
                type="button"
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", v.token)}
                onClick={() => insertVariable(v.token)}
                title={v.desc}
                className="list-row-hover control-focus flex w-full cursor-grab flex-col items-start gap-0.5 px-3 py-2 text-left text-xs active:cursor-grabbing"
              >
                <code className="font-mono text-xs font-medium text-[var(--accent-readable)]">
                  {v.token}
                </code>
                <span className="text-xs text-muted-foreground">{v.desc}</span>
              </button>
            ))}
          </GroupList>
        </div>
      </div>
    </SectionCard>
  );
}

/* ---------- Maintenance ---------- */

function MaintenancePanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const [d, patch] = useLocalDraft(
    read("maintenance") as {
      enabled?: boolean;
      scheduled_at?: string;
      ends_at?: string;
      message?: string;
      allowed_ips?: string;
      read_only?: boolean;
    },
  );
  return (
    <SectionCard
      title={tx("maintenancePanel.maintenanceMode")}
      description={tx("maintenancePanel.takeThePlatformOfflineFor")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "maintenance", value: d })}
          saving={save.isPending}
        />
      }
    >
      <div className="grid md:grid-cols-2 gap-3">
        <ToggleRow
          label={tx("maintenancePanel.maintenanceModeEnabled")}
          checked={d.enabled ?? false}
          onChange={(v) => patch({ enabled: v })}
        />
        <ToggleRow
          label={tx("maintenancePanel.readOnlyModeAllowReads")}
          checked={d.read_only ?? false}
          onChange={(v) => patch({ read_only: v })}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Field label={tx("maintenancePanel.startsAt")}>
          <DateTimePicker
            value={fromLocalDateTimeString(d.scheduled_at ?? "")}
            onChange={(v) => patch({ scheduled_at: toLocalDateTimeString(v) })}
          />
        </Field>
        <Field label={tx("maintenancePanel.endsAt")}>
          <DateTimePicker
            value={fromLocalDateTimeString(d.ends_at ?? "")}
            onChange={(v) => patch({ ends_at: toLocalDateTimeString(v) })}
          />
        </Field>
      </div>
      <Field label={tx("maintenancePanel.messageShownToUsers")}>
        <Textarea
          rows={3}
          value={d.message ?? ""}
          onChange={(e) => patch({ message: e.target.value })}
          placeholder={tx("maintenancePanel.weLlBeBackShortly")}
        />
      </Field>
      <Field
        label={tx("maintenancePanel.bypassIpsCommaSeparated")}
        hint={tx("maintenancePanel.theseIpsCanStillAccess")}
      >
        <Input
          value={d.allowed_ips ?? ""}
          onChange={(e) => patch({ allowed_ips: e.target.value })}
        />
      </Field>
    </SectionCard>
  );
}

/* ---------- Feature toggles ---------- */

const DEFAULT_FLAGS: Array<{ k: string; label: string; description: string; defaultOn: boolean }> =
  [
    {
      k: "ai_assistant",
      label: "AI Assistant",
      description: "Inbox reply suggestions and summaries.",
      defaultOn: true,
    },
    {
      k: "sales_crm",
      label: "Sales CRM",
      description: "Deals, pipelines, quotes, and invoices.",
      defaultOn: true,
    },
    {
      k: "marketing",
      label: "Marketing campaigns",
      description: "Broadcasts, segments, and drip flows.",
      defaultOn: true,
    },
    {
      k: "automations",
      label: "Workflow automations",
      description: "No-code automation builder.",
      defaultOn: true,
    },
    {
      k: "bi",
      label: "Business Intelligence",
      description: "Reports, dashboards, and forecasts.",
      defaultOn: true,
    },
    {
      k: "kb_rag",
      label: "Knowledge base (RAG)",
      description: "AI-searchable knowledge base.",
      defaultOn: true,
    },
    {
      k: "voice_notes",
      label: "Voice notes",
      description: "Voice messages in conversations.",
      defaultOn: true,
    },
    {
      k: "project_management",
      label: "Project management",
      description: "Projects, tasks, boards, and team workload.",
      defaultOn: true,
    },
    {
      k: "commerce",
      label: "Ecommerce",
      description: "Catalog, payment links, inventory, and shipping.",
      defaultOn: true,
    },
    {
      k: "booking",
      label: "Appointments & booking",
      description: "Booking pages, scheduling, and calendar sync.",
      defaultOn: true,
    },
    {
      k: "helpdesk",
      label: "Helpdesk",
      description: "Support tickets and customer satisfaction surveys.",
      defaultOn: true,
    },
    {
      k: "live_chat",
      label: "Live chat",
      description: "Website chat widget and live chat bots.",
      defaultOn: true,
    },
    {
      k: "chatbots",
      label: "Chatbots",
      description: "WhatsApp and website chatbot builder.",
      defaultOn: true,
    },
    {
      k: "beta_features",
      label: "Beta features",
      description: "Show experimental features to opt-in workspaces.",
      defaultOn: false,
    },
  ];

/** "Require plugin install" switches, one per gateable plugin (off by default). */
const PLUGIN_REQUIRE_FLAGS = Object.entries(PLUGIN_ROUTE_PREFIXES).map(([slug, { label }]) => ({
  k: pluginRequiredKey(slug),
  label,
  description: "When on, workspaces see this module only after installing the plugin.",
  defaultOn: false,
}));

function FeatureFlagsPanel() {
  const { t: tx } = useTranslation("admin");
  const { save, read } = useSettings();
  const source = (read("feature_flags") as Record<string, boolean>) ?? {};
  const [d, patch] = useLocalDraft(source as Values);
  return (
    <SectionCard
      title={tx("featureFlagsPanel.featureToggles")}
      description={tx("featureFlagsPanel.enableOrDisableModulesAcross")}
      footer={
        <SaveButton
          onSave={() => save.mutate({ key: "feature_flags", value: d })}
          saving={save.isPending}
        />
      }
    >
      <FeatureToggleList flags={DEFAULT_FLAGS} values={d} onChange={patch} />
      <div className="space-y-3 border-t border-[var(--hairline)] pt-5">
        <div className="space-y-0.5">
          <h3 className="font-heading text-[15px] font-semibold leading-snug text-foreground">
            {tx("featureFlagsPanel.requirePluginInstall")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {tx("featureFlagsPanel.requirePluginInstallHint")}
          </p>
        </div>
        <FeatureToggleList flags={PLUGIN_REQUIRE_FLAGS} values={d} onChange={patch} />
      </div>
    </SectionCard>
  );
}

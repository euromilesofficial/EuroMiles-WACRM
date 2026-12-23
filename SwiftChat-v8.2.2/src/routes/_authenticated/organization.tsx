import { useClientPagination } from "@/hooks/use-client-pagination";
import { ProPagination } from "@/components/ui/pro-pagination";
import { ColorField } from "@/components/settings/white-label-fields";
import { PlatformLocaleInfo } from "@/components/app/i18n/platform-locale-info";
import { usePlatformCurrencies, usePlatformTimezones } from "@/hooks/use-platform-locale";
import { useUiLanguage } from "@/lib/i18n/use-ui-language";
import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { TimePicker } from "@/shared/components";
import {
  Building2,
  MapPin,
  Globe,
  Clock,
  Palette,
  ScrollText,
  ShieldAlert,
  Loader2,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import {
  useActiveOrganization,
  useOrgRole,
  useOrgMembers,
  useUpdateOrganization,
  useTransferOwnership,
  useDeleteOrganization,
  useOrgAuditLog,
  type OrganizationRow,
} from "@/hooks/use-organization";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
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
import { AlertTriangle } from "lucide-react";
import { Autocomplete, type AutocompleteOption } from "@/shared/components/autocomplete";
import {
  WORLD_TIMEZONES,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
  timezoneOffsetLabel,
  timezonePickerOptions,
} from "@/lib/i18n/locale-data";
import { useRef } from "react";
import { Upload, X } from "lucide-react";
import {
  validateBrandingFile,
  uploadBrandingAsset,
  isBrandingAssetUrl,
  removeBrandingAsset,
  BRANDING_ACCEPT,
} from "@/lib/branding/upload";
import { SelectMenu } from "@/components/ui/select-menu";

const INDUSTRY_ITEMS = [
  { value: "Technology/Software", key: "technologySoftware" },
  { value: "Retail & E-commerce", key: "retailEcommerce" },
  { value: "Healthcare", key: "healthcare" },
  { value: "Finance & Banking", key: "financeBanking" },
  { value: "Insurance", key: "insurance" },
  { value: "Real Estate", key: "realEstate" },
  { value: "Education", key: "education" },
  { value: "Hospitality & Travel", key: "hospitalityTravel" },
  { value: "Food & Beverage", key: "foodBeverage" },
  { value: "Manufacturing", key: "manufacturing" },
  { value: "Professional Services", key: "professionalServices" },
  { value: "Marketing & Advertising", key: "marketingAdvertising" },
  { value: "Non-profit", key: "nonProfit" },
  { value: "Construction", key: "construction" },
  { value: "Transportation & Logistics", key: "transportationLogistics" },
  { value: "Media & Entertainment", key: "mediaEntertainment" },
  { value: "Legal", key: "legal" },
  { value: "Agriculture", key: "agriculture" },
  { value: "Energy & Utilities", key: "energyUtilities" },
  { value: "Telecommunications", key: "telecommunications" },
  { value: "Automotive", key: "automotive" },
  { value: "Beauty & Wellness", key: "beautyWellness" },
  { value: "Fitness & Sports", key: "fitnessSports" },
  { value: "Consumer Goods", key: "consumerGoods" },
  { value: "Fashion & Apparel", key: "fashionApparel" },
  { value: "Pharmaceuticals", key: "pharmaceuticals" },
  { value: "Government & Public Sector", key: "governmentPublicSector" },
  { value: "Human Resources & Staffing", key: "hrStaffing" },
  { value: "Consulting", key: "consulting" },
  { value: "Events & Entertainment Services", key: "eventsEntertainment" },
  { value: "Arts & Crafts", key: "artsCrafts" },
  { value: "Pet Care & Veterinary", key: "petCareVeterinary" },
  { value: "Logistics & Supply Chain", key: "logisticsSupplyChain" },
  { value: "Aerospace & Defense", key: "aerospaceDefense" },
  { value: "Mining & Metals", key: "miningMetals" },
  { value: "Other", key: "other" },
] as const;

export const Route = createFileRoute("/_authenticated/organization")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  component: OrganizationPage,
});

type SectionId = "profile" | "contact" | "locale" | "hours" | "brand" | "activity" | "danger";

const SECTIONS: { id: SectionId; icon: typeof Building2 }[] = [
  { id: "profile", icon: Building2 },
  { id: "contact", icon: MapPin },
  { id: "locale", icon: Globe },
  { id: "hours", icon: Clock },
  { id: "brand", icon: Palette },
  { id: "activity", icon: ScrollText },
  { id: "danger", icon: ShieldAlert },
];

const DAYS = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 }, { id: 0 }];

function OrganizationPage() {
  const { t } = useTranslation(["settings", "common"]);
  const [active, setActive] = useState<SectionId>("profile");
  const {
    active: org,
    activeId,
    isLoading,
    isError,
    error,
    refetch,
    isMissingContext,
  } = useActiveOrganization();

  const { data: role } = useOrgRole(org?.id);
  const canEdit = role === "owner" || role === "admin";

  function sectionLabel(id: SectionId): string {
    switch (id) {
      case "profile":
        return t("settings:organization.sections.profile");
      case "contact":
        return t("settings:organization.sections.contact");
      case "locale":
        return t("settings:organization.sections.locale");
      case "hours":
        return t("settings:organization.sections.hours");
      case "brand":
        return t("settings:organization.sections.brand");
      case "activity":
        return t("settings:organization.sections.activity");
      case "danger":
        return t("settings:organization.sections.danger");
    }
  }

  function roleLabel(r: "owner" | "admin" | "member" | null | undefined): string {
    switch (r) {
      case "owner":
        return t("settings:organization.roles.owner");
      case "admin":
        return t("settings:organization.roles.admin");
      default:
        return t("settings:organization.roles.member");
    }
  }

  return (
    <>
      <AppTopbar
        title={t("settings:organization.title")}
        subtitle={org ? `${org.name} · ${roleLabel(role)}` : t("common:actions.loading")}
      />
      <main className="p-6 max-w-7xl w-full mx-auto flex flex-col md:flex-row gap-6">
        <nav className="md:w-56 space-y-1 shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-control text-base font-medium text-left transition-colors ${
                active === s.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted text-foreground/80"
              }`}
            >
              <s.icon className="w-4 h-4" /> {sectionLabel(s.id)}
            </button>
          ))}
        </nav>

        <div className="flex-1 layer-2 p-6 min-h-[400px]">
          {isLoading ? (
            <div className="flex items-center gap-2 text-base text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> {t("settings:organization.loading")}
            </div>
          ) : isError ? (
            <div className="space-y-3" role="alert">
              <p className="text-base font-medium text-destructive">
                {t("settings:organization.loadErrorTitle")}
              </p>
              <p className="text-xs text-muted-foreground break-words">
                {(error as Error | null)?.message ?? t("settings:organization.unknownError")}
              </p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                {t("common:actions.retry")}
              </Button>
            </div>
          ) : isMissingContext ? (
            <div className="space-y-3" role="alert">
              <p className="text-base font-medium text-destructive">
                {t("settings:organization.missingContextTitle")}
              </p>
              <p className="text-base text-muted-foreground">
                {activeId
                  ? t("settings:organization.missingContextSelected")
                  : t("settings:organization.missingContextNone")}
              </p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                {t("common:actions.retry")}
              </Button>
            </div>
          ) : !org ? (
            <div className="flex items-center gap-2 text-base text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> {t("settings:organization.loading")}
            </div>
          ) : (
            <>
              {active === "profile" && <ProfileSection org={org} canEdit={canEdit} />}
              {active === "contact" && <ContactSection org={org} canEdit={canEdit} />}
              {active === "locale" && <LocaleSection org={org} canEdit={canEdit} />}
              {active === "hours" && <HoursSection org={org} canEdit={canEdit} />}
              {active === "brand" && <BrandSection org={org} canEdit={canEdit} />}
              {active === "activity" && <ActivitySection orgId={org.id} />}
              {active === "danger" && <DangerSection org={org} role={role} />}
            </>
          )}
        </div>
      </main>
    </>
  );
}

/* ------------------------------ Sections ------------------------------ */

function ProfileSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const [form, setForm] = useState({
    name: org.name,
    industry: org.industry ?? "",
    logo_url: org.logo_url ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  // Preserve a legacy/unlisted industry value already saved on the org —
  // don't silently drop it just because it's not one of our canonical
  // options. The column is plain text, not a DB enum, so this stays a
  // UI-only constraint.
  const industryOptions = useMemo<AutocompleteOption[]>(() => {
    const base: AutocompleteOption[] = INDUSTRY_ITEMS.map((item) => ({
      value: item.value,
      label: t(`settings:organization.industries.${item.key}`),
    }));
    const current = org.industry?.trim();
    if (current && !INDUSTRY_ITEMS.some((o) => o.value === current)) {
      return [{ value: current, label: current }, ...base];
    }
    return base;
  }, [org.industry, t]);

  async function save() {
    try {
      await mut.mutateAsync({
        name: form.name.trim(),
        industry: form.industry.trim() || null,
        logo_url: form.logo_url.trim() || null,
      });
      toast.success(t("settings:organization.profile.updatedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:organization.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("settings:organization.profile.title")}</h2>

      <LogoUpload
        label={t("settings:organization.profile.logoLabel")}
        logoUrl={form.logo_url}
        fallback={form.name.slice(0, 1).toUpperCase()}
        scope={{ kind: "org", orgId: org.id }}
        slot="logo"
        disabled={!canEdit}
        onChange={(v) => setForm({ ...form, logo_url: v })}
      />

      <Field
        label={t("settings:organization.profile.businessName")}
        value={form.name}
        onChange={(v) => setForm({ ...form, name: v })}
        disabled={!canEdit}
      />
      <div>
        <label className="text-xs font-medium text-muted-foreground">
          {t("settings:organization.profile.industryLabel")}
        </label>
        <div className="mt-1">
          <Autocomplete
            options={industryOptions}
            value={form.industry || null}
            onValueChange={(v) => setForm({ ...form, industry: v ?? "" })}
            disabled={!canEdit}
            placeholder={t("settings:organization.profile.industryPlaceholder")}
            searchPlaceholder={t("settings:organization.profile.industrySearch")}
          />
        </div>
      </div>
      <Field
        label={t("settings:organization.profile.slugLabel")}
        value={org.slug}
        disabled
        readOnly
      />

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

function ContactSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const [form, setForm] = useState({
    contact_email: org.contact_email ?? "",
    billing_email: org.billing_email ?? "",
    phone: org.phone ?? "",
    website: org.website ?? "",
    address: org.address ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  async function save() {
    try {
      await mut.mutateAsync({
        contact_email: form.contact_email.trim() || null,
        billing_email: form.billing_email.trim() || null,
        phone: form.phone.trim() || null,
        website: form.website.trim() || null,
        address: form.address.trim() || null,
      });
      toast.success(t("settings:organization.contact.updatedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:organization.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("settings:organization.contact.title")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("settings:organization.contact.contactEmail")}
          value={form.contact_email}
          onChange={(v) => setForm({ ...form, contact_email: v })}
          disabled={!canEdit}
          placeholder="hello@company.com"
        />
        <Field
          label={t("settings:organization.contact.billingEmail")}
          value={form.billing_email}
          onChange={(v) => setForm({ ...form, billing_email: v })}
          disabled={!canEdit}
          placeholder="billing@company.com"
        />
        <Field
          label={t("settings:organization.contact.phone")}
          value={form.phone}
          onChange={(v) => setForm({ ...form, phone: v })}
          disabled={!canEdit}
          placeholder="+1 555 010 0000"
        />
        <Field
          label={t("settings:organization.contact.website")}
          value={form.website}
          onChange={(v) => setForm({ ...form, website: v })}
          disabled={!canEdit}
          placeholder="https://company.com"
        />
      </div>
      <TextArea
        label={t("settings:organization.contact.address")}
        value={form.address}
        onChange={(v) => setForm({ ...form, address: v })}
        disabled={!canEdit}
      />

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

function LocaleSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const [form, setForm] = useState({
    timezone: org.timezone,
    currency: org.currency,
    language: org.language,
  });
  const mut = useUpdateOrganization(org.id);

  // Only what the super admin enabled in Platform Settings → Localization.
  const allowedZones = usePlatformTimezones();
  const allowedCurrencies = usePlatformCurrencies();
  const timezoneOptions = useMemo(() => timezonePickerOptions(allowedZones), [allowedZones]);
  const currencyOptions = useMemo(
    () =>
      allowedCurrencies.map((code) => {
        const c = WORLD_CURRENCIES.find((x) => x.code === code);
        return { value: code, label: c ? `${code} — ${c.label}` : code, description: c?.symbol };
      }),
    [allowedCurrencies],
  );
  // Only languages the app UI is translated into (same list as the top-bar picker).
  const uiLanguage = useUiLanguage();
  const languageOptions = useMemo(
    () => uiLanguage.options.map((o) => ({ value: o.code, label: o.label })),
    [uiLanguage.options],
  );

  // Preserve a value already saved in the DB even if it isn't in the canonical
  // list, so an older/freeform row doesn't silently disappear from the field.
  function withSavedFallback<T extends { value: string; label: string }>(
    options: T[],
    saved: string | null | undefined,
  ): T[] {
    return saved && !options.some((o) => o.value === saved)
      ? [{ value: saved, label: saved } as T, ...options]
      : options;
  }

  async function save() {
    try {
      await mut.mutateAsync(form);
      toast.success(t("settings:organization.locale.updatedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:organization.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("settings:organization.locale.title")}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("settings:organization.locale.timezoneLabel")} <PlatformLocaleInfo />
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(timezoneOptions, form.timezone)}
              value={form.timezone}
              onValueChange={(v) => setForm({ ...form, timezone: v ?? "" })}
              placeholder={t("settings:organization.locale.timezonePlaceholder")}
              searchPlaceholder={t("settings:organization.locale.timezoneSearch")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("settings:organization.locale.currencyLabel")} <PlatformLocaleInfo />
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(currencyOptions, form.currency)}
              value={form.currency}
              onValueChange={(v) => setForm({ ...form, currency: v ?? "" })}
              placeholder={t("settings:organization.locale.currencyPlaceholder")}
              searchPlaceholder={t("settings:organization.locale.currencySearch")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("settings:organization.locale.languageLabel")} <PlatformLocaleInfo />
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(languageOptions, form.language)}
              value={form.language}
              onValueChange={(v) => setForm({ ...form, language: v ?? "" })}
              placeholder={t("settings:organization.locale.languagePlaceholder")}
              searchPlaceholder={t("settings:organization.locale.languageSearch")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
      </div>
      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

function HoursSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const [workingDays, setWorkingDays] = useState<number[]>(org.working_days ?? [1, 2, 3, 4, 5]);
  const [hours, setHours] = useState<OrganizationRow["business_hours"]>(() => {
    const base: OrganizationRow["business_hours"] = {};
    DAYS.forEach((d) => {
      base[String(d.id)] = org.business_hours?.[String(d.id)] ?? { open: "09:00", close: "17:00" };
    });
    return base;
  });
  const mut = useUpdateOrganization(org.id);

  function dayShort(dayId: number): string {
    return new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2024, 0, 7 + dayId)),
    );
  }

  function toggleDay(d: number) {
    setWorkingDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort(),
    );
  }

  async function save() {
    try {
      await mut.mutateAsync({ working_days: workingDays, business_hours: hours });
      toast.success(t("settings:organization.hours.updatedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:organization.updateFailed"));
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="font-bold text-xl">{t("settings:organization.hours.workingDaysTitle")}</h2>
        <p className="text-base text-muted-foreground">
          {t("settings:organization.hours.workingDaysDesc")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DAYS.map((d) => {
            const on = workingDays.includes(d.id);
            return (
              <button
                key={d.id}
                onClick={() => canEdit && toggleDay(d.id)}
                disabled={!canEdit}
                className={`px-3 h-9 rounded-control text-base border transition-colors ${
                  on
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-input bg-surface text-foreground/70 hover:bg-muted"
                } disabled:opacity-60`}
              >
                {dayShort(d.id)}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="font-bold text-xl">{t("settings:organization.hours.businessHoursTitle")}</h2>
        <p className="text-base text-muted-foreground">
          {t("settings:organization.hours.businessHoursDesc", { timezone: org.timezone })}
        </p>
        <div className="mt-3 space-y-2">
          {DAYS.map((d) => {
            const h = hours[String(d.id)] ?? { open: "09:00", close: "17:00" };
            const enabled = workingDays.includes(d.id);
            return (
              <div
                key={d.id}
                className={`layer-2 flex items-center gap-3 p-3 ${!enabled ? "opacity-50" : ""}`}
              >
                <span className="w-12 text-base font-medium">{dayShort(d.id)}</span>
                <TimePicker
                  value={h.open}
                  disabled={!canEdit || !enabled}
                  onChange={(v) => setHours({ ...hours, [d.id]: { ...h, open: v ?? "" } })}
                  className="w-32"
                />
                <span className="text-xs text-muted-foreground">
                  {t("settings:organization.hours.to")}
                </span>
                <TimePicker
                  value={h.close}
                  disabled={!canEdit || !enabled}
                  onChange={(v) => setHours({ ...hours, [d.id]: { ...h, close: v ?? "" } })}
                  className="w-32"
                />
              </div>
            );
          })}
        </div>
      </div>

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

function BrandSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const [brand, setBrand] = useState({
    primary_color: org.brand_settings?.primary_color ?? "#303030",
    accent_color: org.brand_settings?.accent_color ?? "#22C55E",
    logo_dark_url: org.brand_settings?.logo_dark_url ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  async function save() {
    try {
      await mut.mutateAsync({ brand_settings: brand });
      toast.success(t("settings:organization.brand.updatedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:organization.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("settings:organization.brand.title")}</h2>
      <p className="text-base text-muted-foreground">{t("settings:organization.brand.desc")}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <ColorField
          label={t("settings:organization.brand.primaryColor")}
          value={brand.primary_color}
          onChange={(v) => setBrand({ ...brand, primary_color: v })}
          disabled={!canEdit}
        />
        <ColorField
          label={t("settings:organization.brand.accentColor")}
          value={brand.accent_color}
          onChange={(v) => setBrand({ ...brand, accent_color: v })}
          disabled={!canEdit}
        />
      </div>

      <LogoUpload
        label={t("settings:organization.brand.darkModeLogo")}
        logoUrl={brand.logo_dark_url}
        fallback={null}
        scope={{ kind: "org", orgId: org.id }}
        slot="logo-dark"
        disabled={!canEdit}
        onChange={(v) => setBrand({ ...brand, logo_dark_url: v })}
        previewClassName="bg-[#111114]"
      />

      <div className="layer-2 p-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-control" style={{ background: brand.primary_color }} />
        <div className="w-12 h-12 rounded-control" style={{ background: brand.accent_color }} />
        <span className="text-xs text-muted-foreground">
          {t("settings:organization.brand.preview")}
        </span>
      </div>

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending ? t("common:actions.saving") : t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

const ACTIVITY_PAGE_SIZE = 500;

function ActivitySection({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const [limit, setLimit] = useState(ACTIVITY_PAGE_SIZE);
  const { data, isLoading, isFetching } = useOrgAuditLog(orgId, limit);
  const hasMore = (data?.length ?? 0) === limit;
  const lang = i18n.language || "en";
  const pager = useClientPagination(data ?? [], 10);
  return (
    <div>
      <h2 className="font-bold text-xl mb-1">{t("settings:organization.activity.title")}</h2>
      <p className="text-base text-muted-foreground mb-4">
        {t("settings:organization.activity.desc")}
      </p>
      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : !data || data.length === 0 ? (
        <div className="layer-2 p-8 text-center text-base text-muted-foreground">
          {t("settings:organization.activity.empty")}
        </div>
      ) : (
        <>
          <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
            {pager.pageItems.map((row) => (
              <li key={row.id} className="p-3 flex items-baseline gap-3 text-base">
                <span
                  className={`shrink-0 mt-0.5 px-2 py-0.5 rounded-control text-xs font-medium ${badgeForAction(row.action)}`}
                >
                  {row.action}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {row.resource_type} <span className="text-muted-foreground font-normal">·</span>{" "}
                    <span className="text-muted-foreground font-mono text-xs">
                      {row.resource_id}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleString(lang)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {pager.total > 10 && (
            <ProPagination
              className="mt-4"
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPage={pager.onPage}
              onPageSize={pager.onPageSize}
            />
          )}
          {hasMore && pager.page === pager.totalPages && (
            <div className="mt-3 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setLimit((n) => n + ACTIVITY_PAGE_SIZE)}
                disabled={isFetching}
              >
                {isFetching
                  ? t("common:actions.loading")
                  : t("settings:organization.activity.loadMore")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function badgeForAction(a: string) {
  switch (a) {
    case "create":
      return "bg-(--brand-soft) text-success";
    case "delete":
      return "bg-destructive/10 text-destructive";
    case "update":
      return "bg-primary/10 text-primary";
    case "invite":
    case "login":
      return "bg-(--brand-soft) text-accent-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function DangerSection({
  org,
  role,
}: {
  org: OrganizationRow;
  role: "owner" | "admin" | "member" | null | undefined;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const isOwner = role === "owner";
  const { data: members } = useOrgMembers(org.id);
  const transferable = useMemo(() => (members ?? []).filter((m) => m.role !== "owner"), [members]);

  const [newOwnerId, setNewOwnerId] = useState<string>("");
  const [confirmName, setConfirmName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [transferStep, setTransferStep] = useState<0 | 1 | 2>(0); // 0=idle, 1=review, 2=type-to-confirm
  const [transferConfirmText, setTransferConfirmText] = useState("");
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0); // 0=idle, 1=warn, 2=type-to-confirm
  const [transferError, setTransferError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const transferMut = useTransferOwnership(org.id);
  const deleteMut = useDeleteOrganization(org.id);
  const navigate = useNavigate();

  const selectedMember = transferable.find((m) => m.user_id === newOwnerId);
  const memberLabel = (member: (typeof transferable)[number]) => {
    const name = member.display_name?.trim() || member.full_name?.trim();
    if (name && member.email) return `${name} — ${member.email}`;
    return (
      name ||
      member.email ||
      t("settings:organization.danger.memberFallback", { id: member.user_id.slice(0, 8) })
    );
  };
  const selectedMemberLabel = selectedMember
    ? memberLabel(selectedMember)
    : t("settings:organization.danger.selectedMember");
  const TRANSFER_PHRASE = "transfer ownership";
  const isBusy = transferMut.isPending || deleteMut.isPending;

  function openTransfer() {
    if (!newOwnerId) {
      toast.error(t("settings:organization.danger.pickMemberToast"));
      return;
    }
    setTransferError(null);
    setTransferConfirmText("");
    setTransferStep(1);
  }

  async function confirmTransfer() {
    setTransferError(null);
    try {
      await transferMut.mutateAsync(newOwnerId);
      toast.success(
        t("settings:organization.danger.transferredToast", { member: selectedMemberLabel }),
      );
      setNewOwnerId("");
      setTransferConfirmText("");
      setTransferStep(0);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("settings:organization.danger.transferFailed");
      setTransferError(msg);
      toast.error(msg);
    }
  }

  function openDelete() {
    if (confirmName !== org.name) {
      toast.error(t("settings:organization.danger.typeNameConfirmToast"));
      return;
    }
    setDeleteError(null);
    setConfirmDelete("");
    setDeleteStep(1);
  }

  async function confirmDeleteAction() {
    setDeleteError(null);
    try {
      await deleteMut.mutateAsync();
      toast.success(t("settings:organization.danger.deletedToast"));
      setDeleteStep(0);
      await supabase.auth.getSession();
      navigate({ to: "/dashboard", replace: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("settings:organization.danger.deleteFailed");
      setDeleteError(msg);
      toast.error(msg);
    }
  }

  if (!isOwner) {
    return (
      <div className="layer-2 p-6 text-base text-muted-foreground">
        {t("settings:organization.danger.ownerOnly")}
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-xl">
      {/* Transfer ownership */}
      <div className="layer-2 p-5">
        <h3 className="font-display font-semibold">
          {t("settings:organization.danger.transferTitle")}
        </h3>
        <p className="text-base text-muted-foreground mt-1">
          {t("settings:organization.danger.transferDesc")}
        </p>
        <div className="mt-4 space-y-3">
          <Select
            label={t("settings:organization.danger.newOwnerLabel")}
            value={newOwnerId}
            onChange={setNewOwnerId}
            disabled={isBusy}
            options={[
              { value: "", label: t("settings:organization.danger.selectMemberOption") },
              ...transferable.map((m) => ({
                value: m.user_id,
                label: memberLabel(m),
              })),
            ]}
          />
          <Button variant="outline" onClick={openTransfer} disabled={isBusy || !newOwnerId}>
            {transferMut.isPending
              ? t("settings:organization.danger.transferring")
              : t("settings:organization.danger.transferTitle")}
          </Button>
        </div>
      </div>

      {/* Delete organization */}
      <div className="rounded-control border border-destructive/40 p-5 bg-destructive/5">
        <h3 className="font-display font-semibold text-destructive">
          {t("settings:organization.danger.deleteTitle")}
        </h3>
        <p className="text-base text-muted-foreground mt-1">
          {t("settings:organization.danger.deleteDesc")}
        </p>
        <div className="mt-4 space-y-3">
          <Field
            label={t("settings:organization.danger.typeNameToEnable", { name: org.name })}
            value={confirmName}
            onChange={setConfirmName}
            placeholder={org.name}
            disabled={isBusy}
          />
          <Button
            variant="destructive"
            onClick={openDelete}
            disabled={isBusy || confirmName !== org.name}
          >
            {deleteMut.isPending
              ? t("settings:organization.danger.deleting")
              : t("settings:organization.danger.deletePermanently")}
          </Button>
        </div>
      </div>

      {/* Transfer: Step 1 — Review */}
      <AlertDialog
        open={transferStep === 1}
        onOpenChange={(o) => {
          if (!o && !transferMut.isPending) setTransferStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              {t("settings:organization.danger.reviewTransferTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-base">
                <p>
                  <Trans
                    t={t}
                    i18nKey="settings:organization.danger.reviewTransferIntro"
                    values={{ orgName: org.name, memberName: selectedMemberLabel }}
                    components={{ strong: <strong /> }}
                  />
                </p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>{t("settings:organization.danger.reviewBullet1")}</li>
                  <li>
                    <Trans
                      t={t}
                      i18nKey="settings:organization.danger.reviewBullet2"
                      components={{ strong: <strong /> }}
                    />
                  </li>
                  <li>{t("settings:organization.danger.reviewBullet3")}</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferMut.isPending}>
              {t("common:actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setTransferStep(2);
              }}
              disabled={transferMut.isPending}
            >
              {t("settings:organization.danger.continue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Transfer: Step 2 — Type to confirm */}
      <AlertDialog
        open={transferStep === 2}
        onOpenChange={(o) => {
          if (!o && !transferMut.isPending) setTransferStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("settings:organization.danger.confirmTransferTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-base">
                <p>
                  <Trans
                    t={t}
                    i18nKey="settings:organization.danger.transferTypePhrase"
                    values={{ phrase: TRANSFER_PHRASE }}
                    components={{
                      code: <code className="px-1 py-0.5 rounded bg-muted font-mono" />,
                    }}
                  />
                </p>
                <Field
                  label=""
                  value={transferConfirmText}
                  onChange={setTransferConfirmText}
                  placeholder={TRANSFER_PHRASE}
                  disabled={transferMut.isPending}
                />
                {transferError && (
                  <p className="text-destructive text-base" role="alert">
                    {transferError}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferMut.isPending}>
              {t("common:actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmTransfer();
              }}
              disabled={
                transferMut.isPending ||
                transferConfirmText.trim().toLowerCase() !== TRANSFER_PHRASE
              }
            >
              {transferMut.isPending
                ? t("settings:organization.danger.transferring")
                : t("settings:organization.danger.transferToMember", {
                    member: selectedMemberLabel,
                  })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete: Step 1 — Warn */}
      <AlertDialog
        open={deleteStep === 1}
        onOpenChange={(o) => {
          if (!o && !deleteMut.isPending) setDeleteStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              {t("settings:organization.danger.deleteWarnTitle", { name: org.name })}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-base">
                <p>{t("settings:organization.danger.deleteWarnIntro")}</p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>{t("settings:organization.danger.deleteBullet1")}</li>
                  <li>{t("settings:organization.danger.deleteBullet2")}</li>
                  <li>{t("settings:organization.danger.deleteBullet3")}</li>
                  <li>{t("settings:organization.danger.deleteBullet4")}</li>
                </ul>
                <p className="text-destructive font-medium pt-1">
                  {t("settings:organization.danger.deleteNoUndo")}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              {t("settings:organization.danger.keepOrganization")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setDeleteStep(2);
              }}
              disabled={deleteMut.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("settings:organization.danger.understandContinue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete: Step 2 — Final type-to-confirm */}
      <AlertDialog
        open={deleteStep === 2}
        onOpenChange={(o) => {
          if (!o && !deleteMut.isPending) setDeleteStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              {t("settings:organization.danger.finalConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-base">
                <p>
                  <Trans
                    t={t}
                    i18nKey="settings:organization.danger.finalConfirmPrompt"
                    values={{ name: org.name }}
                    components={{
                      code: <code className="px-1 py-0.5 rounded bg-muted font-mono" />,
                    }}
                  />
                </p>
                <Field
                  label=""
                  value={confirmDelete}
                  onChange={setConfirmDelete}
                  placeholder={org.name}
                  disabled={deleteMut.isPending}
                />
                {deleteError && (
                  <p className="text-destructive text-base" role="alert">
                    {deleteError}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              {t("common:actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteAction();
              }}
              disabled={deleteMut.isPending || confirmDelete !== org.name}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMut.isPending
                ? t("settings:organization.danger.deleting")
                : t("settings:organization.danger.deleteForever")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------ Inputs ------------------------------ */

function LogoUpload({
  label,
  logoUrl,
  fallback,
  scope,
  slot,
  disabled,
  onChange,
  previewClassName,
}: {
  label: string;
  logoUrl: string;
  fallback: string | null;
  scope: { kind: "org"; orgId: string };
  slot: string;
  disabled?: boolean;
  onChange: (v: string) => void;
  previewClassName?: string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const invalid = validateBrandingFile(file);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    setUploading(true);
    try {
      const prevUrl = logoUrl;
      const url = await uploadBrandingAsset(file, scope, slot);
      onChange(url);
      if (isBrandingAssetUrl(prevUrl) && prevUrl !== url) {
        void removeBrandingAsset(prevUrl);
      }
      toast.success(t("settings:organization.logoUpload.uploadedToast"));
    } catch (e2) {
      toast.error(
        e2 instanceof Error ? e2.message : t("settings:organization.logoUpload.uploadFailed"),
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    const prevUrl = logoUrl;
    onChange("");
    if (isBrandingAssetUrl(prevUrl)) {
      void removeBrandingAsset(prevUrl);
    }
  }

  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1 flex items-center gap-4">
        <div
          className={`w-16 h-16 rounded-control grid place-items-center text-accent-foreground font-display font-bold text-xl overflow-hidden shrink-0 ${
            previewClassName ?? "bg-gradient-accent"
          }`}
        >
          {logoUrl ? (
            <img src={logoUrl} alt={label} className="w-full h-full object-contain" />
          ) : (
            fallback
          )}
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={disabled || uploading}
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {uploading
                ? t("settings:organization.logoUpload.uploading")
                : t("settings:organization.logoUpload.upload")}
            </Button>
            {logoUrl && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={handleRemove}
                disabled={disabled || uploading}
              >
                <X className="w-3.5 h-3.5" /> {t("common:actions.remove")}
              </Button>
            )}
            <button
              type="button"
              onClick={() => setShowUrlField((v) => !v)}
              disabled={disabled}
              className="text-xs text-muted-foreground hover:text-foreground underline disabled:opacity-50"
            >
              {showUrlField
                ? t("settings:organization.logoUpload.hideUrlField")
                : t("settings:organization.logoUpload.pasteUrlInstead")}
            </button>
          </div>
          <input ref={fileRef} type="file" accept={BRANDING_ACCEPT} hidden onChange={handleFile} />
          {showUrlField && (
            <input
              value={logoUrl}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https:///logo.png"
              disabled={disabled}
              className="w-full h-9 px-3 rounded-control border border-input bg-surface text-base"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  className,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        className={`mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-base ${
          readOnly || disabled ? "bg-muted/40 text-muted-foreground" : ""
        }`}
      />
    </div>
  );
}

function TextArea({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={3}
        className="mt-1 w-full px-3 py-2 rounded-control border border-input bg-surface text-base disabled:bg-muted/40 disabled:text-muted-foreground"
      />
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <SelectMenu
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-base disabled:bg-muted/40 disabled:text-muted-foreground"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectMenu>
    </div>
  );
}

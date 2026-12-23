import { usePlatformCurrencies } from "@/hooks/use-platform-locale";
import { CURRENCY_CODES } from "@/lib/i18n/locale-data";
import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { X } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateCompany,
  useUpdateCompany,
  type CompanyInput,
  type CompanyRow,
} from "@/hooks/use-companies";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { CustomFieldsSection } from "@/components/app/custom-fields/custom-fields-section";
import { useTranslation } from "react-i18next";
import { useTenantCurrency } from "@/hooks/use-currency";

const INDUSTRIES = [
  { value: "Software", labelKey: "companyForm.industries.software" },
  { value: "SaaS", labelKey: "companyForm.industries.saas" },
  { value: "E-commerce", labelKey: "companyForm.industries.ecommerce" },
  { value: "Retail", labelKey: "companyForm.industries.retail" },
  { value: "Manufacturing", labelKey: "companyForm.industries.manufacturing" },
  { value: "Healthcare", labelKey: "companyForm.industries.healthcare" },
  { value: "Finance", labelKey: "companyForm.industries.finance" },
  { value: "Education", labelKey: "companyForm.industries.education" },
  { value: "Real Estate", labelKey: "companyForm.industries.realEstate" },
  { value: "Media", labelKey: "companyForm.industries.media" },
  { value: "Consulting", labelKey: "companyForm.industries.consulting" },
  { value: "Hospitality", labelKey: "companyForm.industries.hospitality" },
  { value: "Logistics", labelKey: "companyForm.industries.logistics" },
  { value: "Other", labelKey: "companyForm.industries.other" },
] as const;

const BUSINESS_TYPES = [
  { value: "B2B", labelKey: "companyForm.businessTypes.b2b" },
  { value: "B2C", labelKey: "companyForm.businessTypes.b2c" },
  { value: "B2B2C", labelKey: "companyForm.businessTypes.b2b2c" },
  { value: "Marketplace", labelKey: "companyForm.businessTypes.marketplace" },
  { value: "Nonprofit", labelKey: "companyForm.businessTypes.nonprofit" },
  { value: "Government", labelKey: "companyForm.businessTypes.government" },
] as const;

const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5000+"];

const STATUSES = [
  { value: "active", labelKey: "companyForm.statuses.active" },
  { value: "prospect", labelKey: "companyForm.statuses.prospect" },
  { value: "customer", labelKey: "companyForm.statuses.customer" },
  { value: "partner", labelKey: "companyForm.statuses.partner" },
  { value: "vendor", labelKey: "companyForm.statuses.vendor" },
  { value: "inactive", labelKey: "companyForm.statuses.inactive" },
] as const;

const CURRENCIES = CURRENCY_CODES;

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: CompanyRow | null;
};

export function CompanyFormDialog({ open, onOpenChange, initial }: Props) {
  const { t } = useTranslation(["crm", "common"]);
  const tenantCurrency = useTenantCurrency();
  const isEdit = !!initial;
  const { active } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(active?.id);
  const create = useCreateCompany();
  const update = useUpdateCompany();

  const [form, setForm] = useState<CompanyInput>(() => baseline(initial, tenantCurrency));
  const currencies = usePlatformCurrencies(form.currency ?? tenantCurrency);
  const [tagInput, setTagInput] = useState("");

  useMemo(() => {
    if (open) {
      setForm(baseline(initial, tenantCurrency));
      setTagInput("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const set = <K extends keyof CompanyInput>(k: K, v: CompanyInput[K]) =>
    setForm((s) => ({ ...s, [k]: v }));
  const setAddr = (k: keyof NonNullable<CompanyInput["address"]>, v: string) =>
    setForm((s) => ({ ...s, address: { ...(s.address ?? {}), [k]: v || undefined } }));

  const addTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    if (!(form.tags ?? []).includes(t)) set("tags", [...(form.tags ?? []), t]);
    setTagInput("");
  };
  const removeTag = (t: string) =>
    set(
      "tags",
      (form.tags ?? []).filter((x) => x !== t),
    );

  const submit = async () => {
    if (!form.name?.trim()) return toast.error(t("companyForm.toasts.nameRequired"));
    try {
      if (isEdit && initial) {
        await update.mutateAsync({ id: initial.id, patch: form });
        toast.success(t("companyForm.toasts.updated"));
      } else {
        await create.mutateAsync(form);
        toast.success(t("companyForm.toasts.created"));
      }
      onOpenChange(false);
    } catch (e: unknown) {
      toast.error((e as Error).message || t("companyForm.toasts.saveError"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {t(isEdit ? "companyForm.title.edit" : "companyForm.title.new")}
          </DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="profile">
          <TabsList className="w-full">
            <TabsTrigger value="profile" className="flex-1">
              {t("companyForm.tabs.profile")}
            </TabsTrigger>
            <TabsTrigger value="details" className="flex-1">
              {t("companyForm.tabs.details")}
            </TabsTrigger>
            <TabsTrigger value="address" className="flex-1">
              {t("companyForm.tabs.address")}
            </TabsTrigger>
            <TabsTrigger value="crm" className="flex-1">
              {t("companyForm.tabs.crm")}
            </TabsTrigger>
            <TabsTrigger value="custom" className="flex-1">
              {t("companyForm.tabs.custom")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="grid gap-3 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("companyForm.fields.nameRequired")}>
                <Input value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label={t("companyForm.fields.legalName")}>
                <Input
                  value={form.legal_name ?? ""}
                  onChange={(e) => set("legal_name", e.target.value)}
                />
              </Field>
              <Field label={t("companyForm.fields.logoUrl")}>
                <Input
                  value={form.logo_url ?? ""}
                  onChange={(e) => set("logo_url", e.target.value)}
                  placeholder="https://..."
                />
              </Field>
              <Field label={t("companyForm.fields.website")}>
                <Input
                  value={form.website ?? ""}
                  onChange={(e) => set("website", e.target.value)}
                  placeholder="https://..."
                />
              </Field>
              <Field label={t("companyForm.fields.domain")}>
                <Input
                  value={form.domain ?? ""}
                  onChange={(e) => set("domain", e.target.value)}
                  placeholder="acme.com"
                />
              </Field>
              <Field label={t("companyForm.fields.email")}>
                <Input
                  value={form.email ?? ""}
                  onChange={(e) => set("email", e.target.value)}
                  type="email"
                />
              </Field>
              <Field label={t("companyForm.fields.phone")}>
                <Input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
              </Field>
              <Field label={t("companyForm.fields.linkedinUrl")}>
                <Input
                  value={form.linkedin_url ?? ""}
                  onChange={(e) => set("linkedin_url", e.target.value)}
                />
              </Field>
              <Field label={t("companyForm.fields.twitterHandle")}>
                <Input
                  value={form.twitter_handle ?? ""}
                  onChange={(e) => set("twitter_handle", e.target.value)}
                  placeholder="@acme"
                />
              </Field>
            </div>
            <Field label={t("companyForm.fields.shortDescription")}>
              <RichTextarea
                rows={2}
                value={form.description ?? ""}
                onChange={(v) => set("description", v)}
              />
            </Field>
            <Field label={t("companyForm.fields.about")}>
              <RichTextarea rows={4} value={form.about ?? ""} onChange={(v) => set("about", v)} />
            </Field>
          </TabsContent>

          <TabsContent value="details" className="grid gap-3 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("companyForm.fields.industry")}>
                <Select
                  value={form.industry ?? ""}
                  onValueChange={(v) => set("industry", v || null)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("companyForm.placeholders.select")} />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRIES.map((i) => (
                      <SelectItem key={i.value} value={i.value}>
                        {t(i.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.businessType")}>
                <Select
                  value={form.business_type ?? ""}
                  onValueChange={(v) => set("business_type", v || null)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("companyForm.placeholders.select")} />
                  </SelectTrigger>
                  <SelectContent>
                    {BUSINESS_TYPES.map((i) => (
                      <SelectItem key={i.value} value={i.value}>
                        {t(i.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.companySize")}>
                <Select
                  value={form.company_size ?? ""}
                  onValueChange={(v) => set("company_size", v || null)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("companyForm.placeholders.select")} />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPANY_SIZES.map((i) => (
                      <SelectItem key={i} value={i}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.annualRevenue")}>
                <Input
                  type="number"
                  value={form.annual_revenue ?? ""}
                  onChange={(e) =>
                    set("annual_revenue", e.target.value ? Number(e.target.value) : null)
                  }
                />
              </Field>
              <Field label={t("companyForm.fields.currency")}>
                <Select
                  value={form.currency ?? tenantCurrency}
                  onValueChange={(v) => set("currency", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {currencies.map((i) => (
                      <SelectItem key={i} value={i}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.source")}>
                <Input
                  value={form.source ?? ""}
                  onChange={(e) => set("source", e.target.value)}
                  placeholder={t("companyForm.placeholders.source")}
                />
              </Field>
            </div>
          </TabsContent>

          <TabsContent value="address" className="grid gap-3 pt-3">
            <Field label={t("companyForm.fields.addressLine1")}>
              <Input
                value={form.address?.line1 ?? ""}
                onChange={(e) => setAddr("line1", e.target.value)}
              />
            </Field>
            <Field label={t("companyForm.fields.addressLine2")}>
              <Input
                value={form.address?.line2 ?? ""}
                onChange={(e) => setAddr("line2", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t("companyForm.fields.city")}>
                <Input
                  value={form.address?.city ?? ""}
                  onChange={(e) => setAddr("city", e.target.value)}
                />
              </Field>
              <Field label={t("companyForm.fields.state")}>
                <Input
                  value={form.address?.state ?? ""}
                  onChange={(e) => setAddr("state", e.target.value)}
                />
              </Field>
              <Field label={t("companyForm.fields.postalCode")}>
                <Input
                  value={form.address?.postal_code ?? ""}
                  onChange={(e) => setAddr("postal_code", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("companyForm.fields.country")}>
                <Input
                  value={form.address?.country ?? ""}
                  onChange={(e) => {
                    setAddr("country", e.target.value);
                    set("country", e.target.value || null);
                  }}
                />
              </Field>
              <Field label={t("companyForm.fields.timezone")}>
                <Input
                  value={form.timezone ?? ""}
                  onChange={(e) => set("timezone", e.target.value || null)}
                  placeholder="Europe/Oslo"
                />
              </Field>
            </div>
          </TabsContent>

          <TabsContent value="crm" className="grid gap-3 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("companyForm.fields.owner")}>
                <Select
                  value={form.owner_id ?? ""}
                  onValueChange={(v) => set("owner_id", v || null)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("companyForm.placeholders.unassigned")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(members ?? []).map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.display_name || m.user_id.slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.status")}>
                <Select value={form.status ?? "active"} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {t(s.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("companyForm.fields.assignedTeamId")}>
                <Input
                  value={form.assigned_team_id ?? ""}
                  onChange={(e) => set("assigned_team_id", e.target.value || null)}
                  placeholder={t("companyForm.placeholders.optional")}
                />
              </Field>
            </div>
            <Field label={t("companyForm.fields.tags")}>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(form.tags ?? []).map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-control bg-(--brand-soft) text-accent text-xs px-2 py-1"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="hover:opacity-70"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
                  placeholder={t("companyForm.placeholders.addTag")}
                />
                <Button type="button" variant="secondary" onClick={addTag}>
                  {t("common:actions.add")}
                </Button>
              </div>
            </Field>
            <div className="flex items-center justify-between rounded-control border p-3">
              <div>
                <div className="text-base font-semibold">
                  {t("companyForm.toggles.favorite.title")}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("companyForm.toggles.favorite.description")}
                </div>
              </div>
              <Switch checked={!!form.is_favorite} onCheckedChange={(v) => set("is_favorite", v)} />
            </div>
            <div className="flex items-center justify-between rounded-control border p-3">
              <div>
                <div className="text-base font-semibold">
                  {t("companyForm.toggles.archived.title")}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("companyForm.toggles.archived.description")}
                </div>
              </div>
              <Switch checked={!!form.is_archived} onCheckedChange={(v) => set("is_archived", v)} />
            </div>
          </TabsContent>

          <TabsContent value="custom" className="grid gap-3 pt-3">
            <CustomFieldsSection
              entity="company"
              values={(form.custom_fields ?? {}) as Record<string, unknown>}
              onChange={(v: Record<string, unknown>) => set("custom_fields", v)}
            />
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending}>
            {t(isEdit ? "common:actions.save" : "common:actions.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

/** `fallbackCurrency` is required: a new company is created in the tenant's currency. */
function baseline(c: CompanyRow | null | undefined, fallbackCurrency: string): CompanyInput {
  return {
    name: c?.name ?? "",
    legal_name: c?.legal_name ?? null,
    domain: c?.domain ?? null,
    website: c?.website ?? null,
    industry: c?.industry ?? null,
    business_type: c?.business_type ?? null,
    company_size: c?.company_size ?? null,
    annual_revenue: c?.annual_revenue ?? null,
    currency: c?.currency ?? fallbackCurrency,
    phone: c?.phone ?? null,
    email: c?.email ?? null,
    description: c?.description ?? null,
    about: c?.about ?? null,
    logo_url: c?.logo_url ?? null,
    linkedin_url: c?.linkedin_url ?? null,
    twitter_handle: c?.twitter_handle ?? null,
    status: c?.status ?? "active",
    source: c?.source ?? null,
    tags: c?.tags ?? [],
    address: c?.address ?? {},
    country: c?.country ?? null,
    timezone: c?.timezone ?? null,
    owner_id: c?.owner_id ?? null,
    assigned_team_id: c?.assigned_team_id ?? null,
    custom_fields: c?.custom_fields ?? {},
    is_favorite: c?.is_favorite ?? false,
    is_archived: c?.is_archived ?? false,
  };
}

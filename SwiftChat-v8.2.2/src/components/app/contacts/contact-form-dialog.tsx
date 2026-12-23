import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { X, Plus, Star, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateContact,
  useUpdateContact,
  useUploadContactAvatar,
  isValidEmail,
  isValidPhone,
  type ContactInput,
  type ContactRow,
  type EmailEntry,
  type PhoneEntry,
} from "@/hooks/use-contacts";

import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { useCompaniesLite } from "@/hooks/use-deals";
import { Autocomplete } from "@/shared/components/autocomplete";
import { CustomFieldsSection } from "@/components/app/custom-fields/custom-fields-section";
import { BirthdayPicker } from "@/shared/components";
import { format as fmtDate, parseISO } from "date-fns";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contact?: ContactRow | null;
};

const LEAD_STATUS = ["new", "contacted", "qualified", "proposal", "won", "lost"] as const;
const CUSTOMER_STATUS = ["prospect", "active", "at_risk", "churned", "vip"] as const;
const LIFECYCLE = ["lead", "opportunity", "customer", "other"] as const;

const LEAD_STATUS_KEYS = {
  new: "contactForm.leadStatus.new",
  contacted: "contactForm.leadStatus.contacted",
  qualified: "contactForm.leadStatus.qualified",
  proposal: "contactForm.leadStatus.proposal",
  won: "contactForm.leadStatus.won",
  lost: "contactForm.leadStatus.lost",
} as const;

const CUSTOMER_STATUS_KEYS = {
  prospect: "contactForm.customerStatus.prospect",
  active: "contactForm.customerStatus.active",
  at_risk: "contactForm.customerStatus.atRisk",
  churned: "contactForm.customerStatus.churned",
  vip: "contactForm.customerStatus.vip",
} as const;

const LIFECYCLE_KEYS = {
  lead: "contactForm.lifecycleStage.lead",
  opportunity: "contactForm.lifecycleStage.opportunity",
  customer: "contactForm.lifecycleStage.customer",
  other: "contactForm.lifecycleStage.other",
} as const;

export function ContactFormDialog({ open, onOpenChange, contact }: Props) {
  const { t } = useTranslation(["crm", "common"]);
  const isEdit = !!contact;
  const { active } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(active?.id);
  const create = useCreateContact();
  const update = useUpdateContact();
  const uploadAvatar = useUploadContactAvatar();
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const { data: companies } = useCompaniesLite();
  const [form, setForm] = useState<ContactInput>({});
  const [tagInput, setTagInput] = useState("");
  const [errors, setErrors] = useState<{ emails?: string[]; phones?: string[]; general?: string }>(
    {},
  );

  const isPending = create.isPending || update.isPending;

  async function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !active?.id) return;
    if (file.size > 5 * 1024 * 1024) return toast.error(t("contactForm.validation.avatarSize"));
    if (!file.type.startsWith("image/")) return toast.error(t("contactForm.validation.avatarType"));
    try {
      const url = await uploadAvatar.mutateAsync({ workspaceId: active.id, file });
      setField("avatar_url", url);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  useEffect(() => {
    if (open) {
      setErrors({});
      setTagInput("");
      setForm(
        contact
          ? {
              first_name: contact.first_name,
              last_name: contact.last_name,
              display_name:
                contact.display_name ||
                (!contact.first_name && !contact.last_name ? contact.name : null),
              avatar_url: contact.avatar_url,
              job_title: contact.job_title,
              department: contact.department,
              company_id: contact.company_id,
              phones: contact.phones?.length
                ? contact.phones.map((phone) => ({ ...phone }))
                : contact.phone
                  ? [{ number: contact.phone, is_primary: true }]
                  : [],
              emails: contact.emails?.length
                ? contact.emails.map((email) => ({ ...email }))
                : contact.email
                  ? [{ email: contact.email, is_primary: true }]
                  : [],
              whatsapp: contact.whatsapp,
              birthday: contact.birthday,
              website: contact.website,
              address: contact.address ?? {},
              tags: contact.tags ?? [],
              notes: contact.notes,
              lifecycle_stage: contact.lifecycle_stage,
              lead_status: contact.lead_status,
              customer_status: contact.customer_status,
              owner_id: contact.owner_id,
              assigned_agent_id: contact.assigned_agent_id,
              is_favorite: contact.is_favorite,
              is_archived: contact.is_archived,
              do_not_contact: contact.do_not_contact,
              custom_fields: contact.custom_fields ?? {},
            }
          : {
              phones: [],
              emails: [],
              tags: [],
              address: {},
              lifecycle_stage: "lead",
              custom_fields: {},
            },
      );
    }
  }, [open, contact]);

  const setField = <K extends keyof ContactInput>(k: K, v: ContactInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const addPhone = () =>
    setField("phones", [
      ...(form.phones ?? []),
      { number: "", label: t("contactForm.defaults.phoneLabel") },
    ]);
  const updPhone = (i: number, patch: Partial<PhoneEntry>) => {
    const next = [...(form.phones ?? [])];
    next[i] = { ...next[i], ...patch };
    setField("phones", next);
  };
  const rmPhone = (i: number) =>
    setField(
      "phones",
      (form.phones ?? []).filter((_, idx) => idx !== i),
    );
  const setPrimaryPhone = (i: number) =>
    setField(
      "phones",
      (form.phones ?? []).map((p, idx) => ({ ...p, is_primary: idx === i })),
    );

  const addEmail = () =>
    setField("emails", [
      ...(form.emails ?? []),
      { email: "", label: t("contactForm.defaults.emailLabel") },
    ]);
  const updEmail = (i: number, patch: Partial<EmailEntry>) => {
    const next = [...(form.emails ?? [])];
    next[i] = { ...next[i], ...patch };
    setField("emails", next);
  };
  const rmEmail = (i: number) =>
    setField(
      "emails",
      (form.emails ?? []).filter((_, idx) => idx !== i),
    );
  const setPrimaryEmail = (i: number) =>
    setField(
      "emails",
      (form.emails ?? []).map((e, idx) => ({ ...e, is_primary: idx === i })),
    );

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag) return;
    if (!(form.tags ?? []).includes(tag)) setField("tags", [...(form.tags ?? []), tag]);
    setTagInput("");
  };
  const rmTag = (tag: string) =>
    setField(
      "tags",
      (form.tags ?? []).filter((x) => x !== tag),
    );

  const submit = async () => {
    if (isPending) return; // double-submit guard
    // Clean empty rows before validation
    const cleanPhones = (form.phones ?? []).filter((p) => p.number.trim());
    const cleanEmails = (form.emails ?? []).filter((e) => e.email.trim());

    // Validation
    const emailErrs = cleanEmails
      .map((e) =>
        isValidEmail(e.email) ? "" : t("contactForm.validation.invalidEmail", { email: e.email }),
      )
      .filter(Boolean);
    const phoneErrs = cleanPhones
      .map((p) =>
        isValidPhone(p.number) ? "" : t("contactForm.validation.invalidPhone", { phone: p.number }),
      )
      .filter(Boolean);
    const nameOk =
      (form.first_name && form.first_name.trim()) ||
      (form.last_name && form.last_name.trim()) ||
      (form.display_name && form.display_name.trim()) ||
      cleanEmails[0] ||
      cleanPhones[0];
    const general = !nameOk ? t("contactForm.validation.nameRequired") : undefined;
    if (emailErrs.length || phoneErrs.length || general) {
      setErrors({ emails: emailErrs, phones: phoneErrs, general });
      toast.error(general ?? emailErrs[0] ?? phoneErrs[0] ?? t("contactForm.validation.failed"));
      return;
    }
    setErrors({});

    const payload: ContactInput = { ...form, phones: cleanPhones, emails: cleanEmails };
    try {
      if (isEdit && contact) {
        await update.mutateAsync({ id: contact.id, patch: payload });
        toast.success(t("contactForm.toasts.updated"));
      } else {
        await create.mutateAsync(payload);
        toast.success(t("contactForm.toasts.created"));
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("contactForm.toasts.saveFailed"));
    }
  };

  const address = form.address ?? {};

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && isPending) return;
        onOpenChange(v);
      }}
    >
      <DialogContent
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
        onEscapeKeyDown={(e) => {
          if (isPending) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (isPending) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (isPending) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit ? t("contactForm.titleEdit") : t("contactForm.titleNew")}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="basic" className="mt-2">
          <TabsList className="grid grid-cols-5 w-full">
            <TabsTrigger value="basic">{t("contactForm.tabs.basic")}</TabsTrigger>
            <TabsTrigger value="contact">{t("contactForm.tabs.contact")}</TabsTrigger>
            <TabsTrigger value="crm">{t("contactForm.tabs.crm")}</TabsTrigger>
            <TabsTrigger value="address">{t("contactForm.tabs.address")}</TabsTrigger>
            <TabsTrigger value="more">{t("contactForm.tabs.more")}</TabsTrigger>
          </TabsList>

          <TabsContent value="basic" className="space-y-3 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("contactForm.fields.firstName")}</Label>
                <Input
                  value={form.first_name ?? ""}
                  onChange={(e) => setField("first_name", e.target.value)}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.lastName")}</Label>
                <Input
                  value={form.last_name ?? ""}
                  onChange={(e) => setField("last_name", e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label>{t("contactForm.fields.displayName")}</Label>
              <Input
                value={form.display_name ?? ""}
                onChange={(e) => setField("display_name", e.target.value)}
                placeholder={t("contactForm.fields.displayNamePlaceholder")}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("contactForm.fields.jobTitle")}</Label>
                <Input
                  value={form.job_title ?? ""}
                  onChange={(e) => setField("job_title", e.target.value)}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.department")}</Label>
                <Input
                  value={form.department ?? ""}
                  onChange={(e) => setField("department", e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label>{t("contactForm.fields.company")}</Label>
              <Autocomplete
                options={(companies ?? []).map((c) => ({
                  value: c.id,
                  label: c.name,
                  description: c.industry ?? undefined,
                }))}
                value={form.company_id ?? null}
                onValueChange={(v) => setField("company_id", v)}
                placeholder={t("contactForm.fields.companyPlaceholder")}
                searchPlaceholder={t("contactForm.fields.companySearchPlaceholder")}
                emptyText={t("contactForm.fields.companyEmpty")}
              />
            </div>
            <div>
              <Label>{t("contactForm.fields.avatar")}</Label>
              <div className="flex items-center gap-3">
                <Avatar className="w-10 h-10 shrink-0">
                  <AvatarImage src={form.avatar_url ?? undefined} alt="" />
                  <AvatarFallback className="text-xs">
                    {(form.display_name || form.first_name || "?")[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => avatarFileRef.current?.click()}
                  disabled={uploadAvatar.isPending}
                >
                  {uploadAvatar.isPending && (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  )}
                  {t("contactForm.avatar.upload")}
                </Button>
                <input
                  ref={avatarFileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleAvatarFile}
                />
                <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                      {t("contactForm.avatar.choosePreset")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-3">
                    <p className="text-xs text-muted-foreground mb-2">
                      {t("contactForm.avatar.pickPreset")}
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {Array.from({ length: 12 }, (_, i) => `/avatars/preset-${i + 1}.svg`).map(
                        (url) => (
                          <button
                            key={url}
                            type="button"
                            className="rounded-control overflow-hidden border border-border hover:ring-2 hover:ring-ring transition-shadow"
                            onClick={() => setField("avatar_url", url)}
                          >
                            <img src={url} alt="" className="w-full h-full aspect-square" />
                          </button>
                        ),
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div>
              <Label>{t("contactForm.fields.birthday")}</Label>
              <BirthdayPicker
                value={form.birthday ? parseISO(form.birthday) : undefined}
                onChange={(d) => setField("birthday", d ? fmtDate(d, "yyyy-MM-dd") : null)}
              />
            </div>
          </TabsContent>

          <TabsContent value="contact" className="space-y-4 pt-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>{t("contactForm.fields.phoneNumbers")}</Label>
                <Button type="button" size="sm" variant="ghost" onClick={addPhone}>
                  <Plus className="w-3.5 h-3.5 " /> {t("common:actions.add")}
                </Button>
              </div>
              <div className="space-y-2">
                {(form.phones ?? []).map((p, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input
                      className="w-24"
                      placeholder={t("contactForm.fields.labelPlaceholder")}
                      value={p.label ?? ""}
                      onChange={(e) => updPhone(i, { label: e.target.value })}
                    />
                    <Input
                      className="flex-1"
                      placeholder="+1 555"
                      value={p.number}
                      onChange={(e) => updPhone(i, { number: e.target.value })}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant={p.is_primary ? "default" : "outline"}
                      onClick={() => setPrimaryPhone(i)}
                      title={t("contactForm.fields.primary")}
                    >
                      <Star className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={t("contactForm.fields.removePhone", { index: i + 1 })}
                      onClick={() => rmPhone(i)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>{t("contactForm.fields.emailAddresses")}</Label>
                <Button type="button" size="sm" variant="ghost" onClick={addEmail}>
                  <Plus className="w-3.5 h-3.5 " /> {t("common:actions.add")}
                </Button>
              </div>
              <div className="space-y-2">
                {(form.emails ?? []).map((e, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input
                      className="w-24"
                      placeholder={t("contactForm.fields.labelPlaceholder")}
                      value={e.label ?? ""}
                      onChange={(ev) => updEmail(i, { label: ev.target.value })}
                    />
                    <Input
                      className="flex-1"
                      type="email"
                      placeholder={t("contactForm.fields.emailPlaceholder")}
                      value={e.email}
                      onChange={(ev) => updEmail(i, { email: ev.target.value })}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant={e.is_primary ? "default" : "outline"}
                      onClick={() => setPrimaryEmail(i)}
                    >
                      <Star className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={t("contactForm.fields.removeEmail", { index: i + 1 })}
                      onClick={() => rmEmail(i)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>WhatsApp</Label>
                <Input
                  value={form.whatsapp ?? ""}
                  onChange={(e) => setField("whatsapp", e.target.value)}
                  placeholder="+1 555"
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.website")}</Label>
                <Input
                  value={form.website ?? ""}
                  onChange={(e) => setField("website", e.target.value)}
                  placeholder="https://"
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="crm" className="space-y-3 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("contactForm.fields.lifecycleStage")}</Label>
                <Select
                  value={form.lifecycle_stage ?? "lead"}
                  onValueChange={(v) => setField("lifecycle_stage", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LIFECYCLE.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(LIFECYCLE_KEYS[s])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("contactForm.fields.leadStatus")}</Label>
                <Select
                  value={form.lead_status ?? "__none"}
                  onValueChange={(v) => setField("lead_status", v === "__none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">{t("contactForm.fields.none")}</SelectItem>
                    {LEAD_STATUS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(LEAD_STATUS_KEYS[s])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("contactForm.fields.customerStatus")}</Label>
                <Select
                  value={form.customer_status ?? "__none"}
                  onValueChange={(v) => setField("customer_status", v === "__none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">{t("contactForm.fields.none")}</SelectItem>
                    {CUSTOMER_STATUS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(CUSTOMER_STATUS_KEYS[s])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("contactForm.fields.source")}</Label>
                <Input
                  value={form.source ?? ""}
                  onChange={(e) => setField("source", e.target.value)}
                  placeholder={t("contactForm.fields.sourcePlaceholder")}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.owner")}</Label>
                <Select
                  value={form.owner_id ?? "__none"}
                  onValueChange={(v) => setField("owner_id", v === "__none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("contactForm.fields.unassigned")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">{t("contactForm.fields.unassigned")}</SelectItem>
                    {(members ?? []).map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.display_name || m.email || m.user_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("contactForm.fields.assignedAgent")}</Label>
                <Select
                  value={form.assigned_agent_id ?? "__none"}
                  onValueChange={(v) => setField("assigned_agent_id", v === "__none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("contactForm.fields.unassigned")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">{t("contactForm.fields.unassigned")}</SelectItem>
                    {(members ?? []).map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.display_name || m.email || m.user_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>{t("contactForm.fields.tags")}</Label>
              <div className="flex gap-2">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder={t("contactForm.fields.tagPlaceholder")}
                />
                <Button type="button" variant="secondary" onClick={addTag}>
                  {t("common:actions.add")}
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(form.tags ?? []).map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1">
                    {tag}
                    <button type="button" onClick={() => rmTag(tag)}>
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="address" className="space-y-3 pt-4">
            <div>
              <Label>{t("contactForm.fields.addressLine1")}</Label>
              <Input
                value={address.line1 ?? ""}
                onChange={(e) => setField("address", { ...address, line1: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("contactForm.fields.addressLine2")}</Label>
              <Input
                value={address.line2 ?? ""}
                onChange={(e) => setField("address", { ...address, line2: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("contactForm.fields.city")}</Label>
                <Input
                  value={address.city ?? ""}
                  onChange={(e) => setField("address", { ...address, city: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.state")}</Label>
                <Input
                  value={address.state ?? ""}
                  onChange={(e) => setField("address", { ...address, state: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.postalCode")}</Label>
                <Input
                  value={address.postal_code ?? ""}
                  onChange={(e) => setField("address", { ...address, postal_code: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("contactForm.fields.country")}</Label>
                <Input
                  value={address.country ?? ""}
                  onChange={(e) => setField("address", { ...address, country: e.target.value })}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="more" className="space-y-3 pt-4">
            <div>
              <Label>{t("contactForm.fields.notes")}</Label>
              <RichTextarea
                rows={4}
                value={form.notes ?? ""}
                onChange={(v) => setField("notes", v)}
              />
            </div>
            <div className="flex items-center justify-between border rounded-control p-3">
              <div>
                <p className="text-base font-semibold">{t("contactForm.toggles.favorite")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("contactForm.toggles.favoriteHint")}
                </p>
              </div>
              <Switch
                checked={!!form.is_favorite}
                onCheckedChange={(v) => setField("is_favorite", v)}
              />
            </div>
            <div className="flex items-center justify-between border rounded-control p-3">
              <div>
                <p className="text-base font-semibold">{t("contactForm.toggles.archived")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("contactForm.toggles.archivedHint")}
                </p>
              </div>
              <Switch
                checked={!!form.is_archived}
                onCheckedChange={(v) => setField("is_archived", v)}
              />
            </div>
            <div className="flex items-center justify-between border rounded-control p-3">
              <div>
                <p className="text-base font-semibold">{t("contactForm.toggles.doNotContact")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("contactForm.toggles.doNotContactHint")}
                </p>
              </div>
              <Switch
                checked={!!form.do_not_contact}
                onCheckedChange={(v) => setField("do_not_contact", v)}
              />
            </div>
            <div>
              <Label>{t("contactForm.fields.customFields")}</Label>
              <div className="mt-2">
                <CustomFieldsSection
                  entity="contact"
                  values={(form.custom_fields ?? {}) as Record<string, unknown>}
                  onChange={(v: Record<string, unknown>) => setField("custom_fields", v)}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {(errors.general ||
          (errors.emails && errors.emails.length) ||
          (errors.phones && errors.phones.length)) && (
          <div className="mt-3 rounded-control border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive space-y-1">
            {errors.general && <p>{errors.general}</p>}
            {(errors.emails ?? []).map((m, i) => (
              <p key={`e-${i}`}>{m}</p>
            ))}
            {(errors.phones ?? []).map((m, i) => (
              <p key={`p-${i}`}>{m}</p>
            ))}
          </div>
        )}

        <DialogFooter className="mt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isPending}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={isPending}>
            {isPending
              ? t("common:actions.saving")
              : isEdit
                ? t("common:actions.saveChanges")
                : t("contactForm.submitCreate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Save,
  User as UserIcon,
  MapPin,
  Building2,
  Bell,
  Shield,
  Radio,
  Monitor,
  KeyRound,
  Camera,
  Trash2,
  Plus,
  CheckCircle2,
  LogOut,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import {
  getMyProfile,
  updateMyProfile,
  getMyPreferences,
  saveMyPreferences,
  listMyAddresses,
  saveMyAddress,
  deleteMyAddress,
  listMyChannels,
  listMySessions,
  revokeMySession,
  uploadMyAvatar,
} from "@/lib/client-portal/portal.functions";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/client/profile")({
  component: ProfilePage,
});

type TabKey =
  | "personal"
  | "address"
  | "company"
  | "communication"
  | "notifications"
  | "privacy"
  | "channels"
  | "sessions"
  | "security";
const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "personal", label: "Personal info", icon: UserIcon },
  { key: "address", label: "Address", icon: MapPin },
  { key: "company", label: "Company", icon: Building2 },
  { key: "communication", label: "Communication", icon: Radio },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "privacy", label: "Privacy", icon: Shield },
  { key: "channels", label: "Connected channels", icon: Radio },
  { key: "sessions", label: "Active sessions", icon: Monitor },
  { key: "security", label: "Security & 2FA", icon: KeyRound },
];

function ProfilePage() {
  const { t: tx } = useTranslation("portal");
  const [tab, setTab] = useState<TabKey>("personal");
  return (
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <aside className="space-y-1">
        <h2 className="font-display text-xl font-semibold mb-3">{tx("profilePage.account")}</h2>
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`side-nav-btn w-full text-left ${active ? "active" : ""}`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </aside>
      <div className="min-w-0">
        {tab === "personal" && <PersonalSection />}
        {tab === "address" && <AddressSection />}
        {tab === "company" && <CompanySection />}
        {tab === "communication" && (
          <PrefsSection
            kind="communication"
            title={tx("profilePage.communicationPreferences")}
            description={tx("profilePage.howWeContactYou")}
          />
        )}
        {tab === "notifications" && (
          <PrefsSection
            kind="notifications"
            title={tx("profilePage.notificationPreferences")}
            description={tx("profilePage.whatWeSendYou")}
          />
        )}
        {tab === "privacy" && <PrivacySection />}
        {tab === "channels" && <ChannelsSection />}
        {tab === "sessions" && <SessionsSection />}
        {tab === "security" && <SecuritySection />}
      </div>
    </div>
  );
}

function Card({
  children,
  title,
  description,
}: {
  children: React.ReactNode;
  title: string;
  description?: string;
}) {
  return (
    <section className="layer-2 overflow-hidden">
      <header className="px-6 py-4 border-b border-border">
        <h3 className="font-display text-lg font-semibold">{title}</h3>
        {description && <p className="text-base text-muted-foreground mt-0.5">{description}</p>}
      </header>
      <div className="p-6">{children}</div>
    </section>
  );
}

/* ---------- Personal ---------- */

function PersonalSection() {
  const { t: tx } = useTranslation("portal");
  const getFn = useServerFn(getMyProfile);
  const upFn = useServerFn(updateMyProfile);
  const upAvatar = useServerFn(uploadMyAvatar);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portal-profile"], queryFn: () => getFn() });
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    whatsapp: "",
    job_title: "",
    timezone: "",
    locale: "",
  });

  useEffect(() => {
    if (q.data) {
      const d = q.data as Record<string, string | null>;
      setForm({
        first_name: d.first_name ?? "",
        last_name: d.last_name ?? "",
        phone: d.phone ?? "",
        whatsapp: d.whatsapp ?? "",
        job_title: d.job_title ?? "",
        timezone: d.timezone ?? "",
        locale: d.locale ?? "",
      });
    }
  }, [q.data]);

  const saveMut = useMutation({
    mutationFn: () => upFn({ data: form }),
    onSuccess: () => {
      toast.success(tx("personalSection.toastProfileSaved"));
      qc.invalidateQueries({ queryKey: ["portal-profile"] });
      qc.invalidateQueries({ queryKey: ["client-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const avatarMut = useMutation({
    mutationFn: async (file: File) => {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      return upAvatar({ data: { data_url: dataUrl, filename: file.name } });
    },
    onSuccess: () => {
      toast.success(tx("personalSection.toastAvatarUpdated"));
      qc.invalidateQueries({ queryKey: ["portal-profile"] });
      qc.invalidateQueries({ queryKey: ["client-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <SectionLoading />;
  const d = q.data as { email?: string; avatar_url?: string | null; name?: string | null } | null;

  return (
    <Card
      title={tx("personalSection.personalInformation")}
      description={tx("personalSection.keepYourDetailsUpTo")}
    >
      <div className="flex items-center gap-4 mb-6">
        <div className="relative">
          <div className="w-20 h-20 rounded-full bg-muted overflow-hidden border border-border">
            {d?.avatar_url ? (
              <img
                src={d.avatar_url}
                alt={tx("personalSection.avatar")}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-2xl font-semibold text-muted-foreground">
                {(d?.name ?? d?.email ?? "?").slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={avatarMut.isPending}
            className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-primary text-primary-foreground grid place-items-center border-2 border-surface hover:opacity-90 disabled:opacity-50"
            aria-label={tx("personalSection.changeAvatar")}
          >
            {avatarMut.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) avatarMut.mutate(f);
              e.target.value = "";
            }}
          />
        </div>
        <div>
          <p className="text-base font-semibold">{d?.name || d?.email}</p>
          <p className="text-xs text-muted-foreground">{tx("personalSection.pngJpgOrWebpUp")}</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field
          label={tx("personalSection.firstName")}
          value={form.first_name}
          onChange={(v) => setForm((f) => ({ ...f, first_name: v }))}
        />
        <Field
          label={tx("personalSection.lastName")}
          value={form.last_name}
          onChange={(v) => setForm((f) => ({ ...f, last_name: v }))}
        />
      </div>
      <div className="mt-4">
        <Label>{tx("personalSection.email")}</Label>
        <Input value={d?.email ?? ""} disabled />
        <p className="text-xs text-muted-foreground mt-1">
          {tx("personalSection.contactSupportToChangeYour")}
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field
          label={tx("personalSection.phone")}
          value={form.phone}
          onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
          placeholder="+1 555 123 4567"
        />
        <Field
          label="WhatsApp"
          value={form.whatsapp}
          onChange={(v) => setForm((f) => ({ ...f, whatsapp: v }))}
          placeholder="+1 555 123 4567"
        />
      </div>
      <div className="mt-4">
        <Field
          label={tx("personalSection.jobTitle")}
          value={form.job_title}
          onChange={(v) => setForm((f) => ({ ...f, job_title: v }))}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field
          label={tx("personalSection.timezone")}
          value={form.timezone}
          onChange={(v) => setForm((f) => ({ ...f, timezone: v }))}
          placeholder="Europe/Oslo"
        />
        <Field
          label={tx("personalSection.locale")}
          value={form.locale}
          onChange={(v) => setForm((f) => ({ ...f, locale: v }))}
          placeholder={tx("personalSection.enUs")}
        />
      </div>
      <div className="flex justify-end mt-6">
        <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
          <Save className="w-4 h-4 mr-1.5" /> {tx("personalSection.saveChanges")}
        </Button>
      </div>
    </Card>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

function SectionLoading() {
  const { t: tx } = useTranslation("portal");
  return (
    <div className="p-8 flex items-center gap-2 text-muted-foreground">
      <Loader2 className="w-4 h-4 animate-spin" /> {tx("sectionLoading.loading")}
    </div>
  );
}

/* ---------- Address ---------- */

type AddressRow = {
  id: string;
  label: string | null;
  address_type: string;
  street1: string;
  street2: string | null;
  city: string;
  region: string | null;
  postal_code: string | null;
  country: string;
  is_primary: boolean;
};

function AddressSection() {
  const { t: tx } = useTranslation("portal");
  const listFn = useServerFn(listMyAddresses);
  const saveFn = useServerFn(saveMyAddress);
  const delFn = useServerFn(deleteMyAddress);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portal-addresses"], queryFn: () => listFn() });
  const [editing, setEditing] = useState<Partial<AddressRow> | null>(null);

  const saveMut = useMutation({
    mutationFn: (d: Partial<AddressRow>) =>
      saveFn({
        data: {
          id: d.id,
          label: d.label ?? null,
          address_type: (d.address_type ?? "home") as
            "billing" | "shipping" | "home" | "work" | "other",
          street1: d.street1 ?? "",
          street2: d.street2 ?? null,
          city: d.city ?? "",
          region: d.region ?? null,
          postal_code: d.postal_code ?? null,
          country: d.country ?? "",
          is_primary: d.is_primary ?? false,
        },
      }),
    onSuccess: () => {
      toast.success(tx("addressSection.toastAddressSaved"));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["portal-addresses"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("addressSection.toastAddressRemoved"));
      qc.invalidateQueries({ queryKey: ["portal-addresses"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <SectionLoading />;
  const rows = (q.data ?? []) as AddressRow[];

  return (
    <Card
      title={tx("addressSection.addresses")}
      description={tx("addressSection.billingAndShippingLocationsWe")}
    >
      {editing ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field
              label={tx("addressSection.label")}
              value={editing.label ?? ""}
              onChange={(v) => setEditing((e) => ({ ...(e ?? {}), label: v }))}
              placeholder={tx("addressSection.home")}
            />
            <div>
              <Label>{tx("addressSection.type")}</Label>
              <SelectMenu
                className="w-full"
                value={editing.address_type ?? "home"}
                onChange={(e) =>
                  setEditing((s) => ({ ...(s ?? {}), address_type: e.target.value }))
                }
              >
                {["home", "work", "billing", "shipping", "other"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SelectMenu>
            </div>
          </div>
          <Field
            label={tx("addressSection.street")}
            value={editing.street1 ?? ""}
            onChange={(v) => setEditing((e) => ({ ...(e ?? {}), street1: v }))}
          />
          <Field
            label={tx("addressSection.aptSuite")}
            value={editing.street2 ?? ""}
            onChange={(v) => setEditing((e) => ({ ...(e ?? {}), street2: v }))}
          />
          <div className="grid sm:grid-cols-3 gap-4">
            <Field
              label={tx("addressSection.city")}
              value={editing.city ?? ""}
              onChange={(v) => setEditing((e) => ({ ...(e ?? {}), city: v }))}
            />
            <Field
              label={tx("addressSection.region")}
              value={editing.region ?? ""}
              onChange={(v) => setEditing((e) => ({ ...(e ?? {}), region: v }))}
            />
            <Field
              label={tx("addressSection.postalCode")}
              value={editing.postal_code ?? ""}
              onChange={(v) => setEditing((e) => ({ ...(e ?? {}), postal_code: v }))}
            />
          </div>
          <Field
            label={tx("addressSection.country")}
            value={editing.country ?? ""}
            onChange={(v) => setEditing((e) => ({ ...(e ?? {}), country: v }))}
          />
          <div className="flex items-center gap-2 text-base">
            <Checkbox
              id="is-primary-address"
              checked={!!editing.is_primary}
              onCheckedChange={(v) => setEditing((s) => ({ ...(s ?? {}), is_primary: v === true }))}
            />
            <Label htmlFor="is-primary-address" className="font-normal">
              {tx("addressSection.setAsPrimary")}
            </Label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              {tx("addressSection.cancel")}
            </Button>
            <Button
              onClick={() => saveMut.mutate(editing)}
              disabled={saveMut.isPending || !editing.street1 || !editing.city || !editing.country}
            >
              <Save className="w-4 h-4 mr-1.5" /> {tx("addressSection.saveAddress")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.length === 0 ? (
            <p className="text-base text-muted-foreground text-center py-6">
              {tx("addressSection.noAddressesYet")}
            </p>
          ) : (
            rows.map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between gap-3 border border-border rounded-control p-4"
              >
                <div>
                  <p className="text-base font-medium capitalize">
                    {a.label || a.address_type}
                    {a.is_primary && (
                      <Badge variant="brand" className="ml-2">
                        {tx("addressSection.primary")}
                      </Badge>
                    )}
                  </p>
                  <p className="text-base text-muted-foreground mt-1">
                    {a.street1}
                    {a.street2 ? `, ${a.street2}` : ""}
                    <br />
                    {[a.city, a.region, a.postal_code].filter(Boolean).join(", ")}
                    <br />
                    {a.country}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="outline" size="sm" onClick={() => setEditing(a)}>
                    {tx("addressSection.edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label={tx("addressSection.removeAddress")}
                    onClick={async () => {
                      if (await confirmDialog("Remove this address?")) delMut.mutate(a.id);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
          <Button
            variant="outline"
            onClick={() => setEditing({ address_type: "home", country: "" })}
          >
            <Plus className="w-4 h-4 mr-1.5" /> {tx("addressSection.addAddress")}
          </Button>
        </div>
      )}
    </Card>
  );
}

/* ---------- Company ---------- */

function CompanySection() {
  const { t: tx } = useTranslation("portal");
  const getFn = useServerFn(getMyProfile);
  const q = useQuery({ queryKey: ["portal-profile"], queryFn: () => getFn() });
  if (q.isLoading) return <SectionLoading />;
  const d = q.data as { company_id?: string | null; job_title?: string | null } | null;
  return (
    <Card
      title={tx("companySection.company")}
      description={tx("companySection.yourOrganisationOnFile")}
    >
      {d?.company_id ? (
        <div className="space-y-2 text-base">
          <p>
            <span className="text-muted-foreground">{tx("companySection.companyId")}</span>{" "}
            <code className="font-mono text-xs">{d.company_id}</code>
          </p>
          <p>
            <span className="text-muted-foreground">{tx("companySection.jobTitle")}</span>{" "}
            {d.job_title || "—"}
          </p>
          <p className="text-xs text-muted-foreground pt-3">
            {tx("companySection.contactYourAccountManagerTo")}
          </p>
        </div>
      ) : (
        <p className="text-base text-muted-foreground">
          {tx("companySection.noCompanyLinkedToYour")}
        </p>
      )}
    </Card>
  );
}

/* ---------- Communication / Notifications / Privacy ---------- */

const LABELS: Record<string, Record<string, string>> = {
  communication: {
    email: "Email",
    sms: "SMS",
    whatsapp: "WhatsApp",
    push: "Push notifications",
    phone: "Phone calls",
  },
  notifications: {
    product_updates: "Product updates",
    invoices: "Invoice reminders",
    appointments: "Appointment reminders",
    tickets: "Support ticket updates",
    marketing: "Marketing offers",
    weekly_digest: "Weekly digest",
  },
  privacy: {
    profile_visible_to_agents: "Show my profile to support agents",
    share_activity_with_ai: "Let AI use my activity to personalize replies",
    personalized_recommendations: "Personalized recommendations",
  },
};

function PrefsSection({
  kind,
  title,
  description,
}: {
  kind: "communication" | "notifications";
  title: string;
  description: string;
}) {
  const { t: tx } = useTranslation("portal");
  const getFn = useServerFn(getMyPreferences);
  const saveFn = useServerFn(saveMyPreferences);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portal-prefs"], queryFn: () => getFn() });
  const [local, setLocal] = useState<Record<string, boolean> | null>(null);
  const [dnc, setDnc] = useState(false);

  useEffect(() => {
    if (q.data) {
      setLocal(q.data[kind]);
      setDnc(q.data.do_not_contact);
    }
  }, [q.data, kind]);

  const mut = useMutation({
    mutationFn: () =>
      saveFn({
        data: { [kind]: local ?? {}, ...(kind === "communication" ? { do_not_contact: dnc } : {}) },
      }),
    onSuccess: () => {
      toast.success(tx("prefsSection.toastPreferencesSaved"));
      qc.invalidateQueries({ queryKey: ["portal-prefs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const labels = LABELS[kind];
  const keys = useMemo(() => Object.keys(labels), [labels]);

  if (q.isLoading || !local) return <SectionLoading />;

  return (
    <Card title={title} description={description}>
      <div className="space-y-3">
        {keys.map((k) => (
          <div
            key={k}
            className="flex items-center justify-between py-2 border-b border-border last:border-b-0"
          >
            <span className="text-base">{labels[k]}</span>
            <Switch
              checked={!!local[k]}
              onCheckedChange={(v) => setLocal((s) => ({ ...(s ?? {}), [k]: v }))}
            />
          </div>
        ))}
        {kind === "communication" && (
          <div className="flex items-center justify-between py-2 border-t border-border pt-4 mt-2">
            <div>
              <p className="text-base font-medium text-destructive">
                {tx("prefsSection.doNotContact")}
              </p>
              <p className="text-xs text-muted-foreground">
                {tx("prefsSection.silenceAllOutboundMessagesAcross")}
              </p>
            </div>
            <Switch checked={dnc} onCheckedChange={setDnc} />
          </div>
        )}
      </div>
      <div className="flex justify-end mt-6">
        <Button onClick={() => mut.mutate()} disabled={mut.isPending}>
          <Save className="w-4 h-4 mr-1.5" /> {tx("prefsSection.save")}
        </Button>
      </div>
    </Card>
  );
}

function PrivacySection() {
  const { t: tx } = useTranslation("portal");
  const getFn = useServerFn(getMyPreferences);
  const saveFn = useServerFn(saveMyPreferences);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portal-prefs"], queryFn: () => getFn() });
  const [local, setLocal] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    if (q.data) setLocal(q.data.privacy);
  }, [q.data]);
  const mut = useMutation({
    mutationFn: () => saveFn({ data: { privacy: local ?? {} } }),
    onSuccess: () => {
      toast.success(tx("privacySection.toastPrivacySettingsSaved"));
      qc.invalidateQueries({ queryKey: ["portal-prefs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isLoading || !local) return <SectionLoading />;
  const labels = LABELS.privacy;
  return (
    <Card
      title={tx("privacySection.privacySettings")}
      description={tx("privacySection.controlHowYourDataIs")}
    >
      <div className="space-y-3">
        {Object.keys(labels).map((k) => (
          <div
            key={k}
            className="flex items-center justify-between py-2 border-b border-border last:border-b-0"
          >
            <span className="text-base">{labels[k]}</span>
            <Switch
              checked={!!local[k]}
              onCheckedChange={(v) => setLocal((s) => ({ ...(s ?? {}), [k]: v }))}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-end mt-6">
        <Button onClick={() => mut.mutate()} disabled={mut.isPending}>
          <Save className="w-4 h-4 mr-1.5" /> {tx("privacySection.save")}
        </Button>
      </div>
    </Card>
  );
}

/* ---------- Channels ---------- */

function ChannelsSection() {
  const { t: tx } = useTranslation("portal");
  const listFn = useServerFn(listMyChannels);
  const q = useQuery({ queryKey: ["portal-channels"], queryFn: () => listFn() });
  if (q.isLoading) return <SectionLoading />;
  const rows = (q.data ?? []) as Array<{
    id: string;
    channel: string;
    external_id: string;
    display_name: string | null;
    verified: boolean;
    last_seen_at: string | null;
  }>;
  return (
    <Card
      title={tx("channelsSection.connectedChannels")}
      description={tx("channelsSection.whereWeCanReachYou")}
    >
      {rows.length === 0 ? (
        <p className="text-base text-muted-foreground text-center py-6">
          {tx("channelsSection.noConnectedChannelsYet")}
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 border border-border rounded-control p-3"
            >
              <div>
                <p className="text-base font-medium capitalize inline-flex items-center gap-2">
                  {r.channel}
                  {r.verified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                </p>
                <p className="text-xs text-muted-foreground">{r.display_name || r.external_id}</p>
              </div>
              <div className="text-xs text-muted-foreground">
                {r.last_seen_at
                  ? `Last active ${new Date(r.last_seen_at).toLocaleDateString()}`
                  : "—"}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Sessions ---------- */

function SessionsSection() {
  const { t: tx } = useTranslation("portal");
  const listFn = useServerFn(listMySessions);
  const revokeFn = useServerFn(revokeMySession);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portal-sessions"], queryFn: () => listFn() });
  const mut = useMutation({
    mutationFn: (p: { id?: string; all_others?: boolean }) => revokeFn({ data: p }),
    onSuccess: async () => {
      toast.success(tx("sessionsSection.toastSessionRevoked"));
      qc.invalidateQueries({ queryKey: ["portal-sessions"] });
      // best-effort: sign out other Supabase sessions
      await supabase.auth.signOut({ scope: "others" }).catch(() => 0);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isLoading) return <SectionLoading />;
  const rows = (q.data ?? []) as Array<{
    id: string;
    device: string | null;
    user_agent: string | null;
    ip_address: string | null;
    location: string | null;
    last_seen_at: string | null;
    created_at: string;
  }>;
  return (
    <Card
      title={tx("sessionsSection.activeSessions")}
      description={tx("sessionsSection.devicesCurrentlySignedIntoYour")}
    >
      {rows.length === 0 ? (
        <p className="text-base text-muted-foreground text-center py-6">
          {tx("sessionsSection.noActiveSessionsOnRecord")}
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li
              key={s.id}
              className="flex items-start justify-between gap-3 border border-border rounded-control p-3"
            >
              <div className="min-w-0">
                <p className="text-base font-medium truncate">
                  {s.device || s.user_agent?.slice(0, 60) || "Unknown device"}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {[s.location, s.ip_address].filter(Boolean).join(" · ") || "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {tx("sessionsSection.lastActive")}{" "}
                  {s.last_seen_at ? new Date(s.last_seen_at).toLocaleString() : "—"}
                </p>
              </div>
              <button
                onClick={() => mut.mutate({ id: s.id })}
                disabled={mut.isPending}
                className="text-xs text-destructive hover:underline shrink-0"
              >
                {tx("sessionsSection.revoke")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 1 && (
        <div className="flex justify-end mt-4">
          <Button
            variant="outline"
            onClick={() => mut.mutate({ all_others: true })}
            disabled={mut.isPending}
          >
            <LogOut className="w-4 h-4 mr-1.5" /> {tx("sessionsSection.signOutAllOtherSessions")}
          </Button>
        </div>
      )}
    </Card>
  );
}

/* ---------- Security & 2FA ---------- */

function SecuritySection() {
  const { t: tx } = useTranslation("portal");
  const [factors, setFactors] = useState<Array<{
    id: string;
    status: string;
    friendly_name?: string | null;
  }> | null>(null);
  const [enrolling, setEnrolling] = useState<{
    factor_id: string;
    qr: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors(
      (data?.totp ?? []).map((f) => ({
        id: f.id,
        status: f.status,
        friendly_name: f.friendly_name,
      })),
    );
  }
  useEffect(() => {
    refresh();
  }, []);

  async function beginEnroll() {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Portal ${new Date().toLocaleDateString()}`,
      });
      if (error) throw error;
      setEnrolling({ factor_id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnroll() {
    if (!enrolling) return;
    setBusy(true);
    try {
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: enrolling.factor_id,
      });
      if (chErr) throw chErr;
      const { error } = await supabase.auth.mfa.verify({
        factorId: enrolling.factor_id,
        challengeId: ch.id,
        code: code.trim(),
      });
      if (error) throw error;
      toast.success(tx("securitySection.toastTwoFactorAuthenticationEnabled"));
      setEnrolling(null);
      setCode("");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unenroll(id: string) {
    if (!(await confirmDialog("Disable two-factor authentication for this device?"))) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
      if (error) throw error;
      toast.success(tx("securitySection.toastTwoFactorRemoved"));
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const email = userData.user?.email;
      if (!email) throw new Error("No email on record");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(tx("securitySection.toastPasswordResetEmailSent"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const active = (factors ?? []).filter((f) => f.status === "verified");

  return (
    <div className="space-y-4">
      <Card
        title={tx("securitySection.password")}
        description={tx("securitySection.updateYourAccountPasswordBy")}
      >
        <Button variant="outline" onClick={resetPassword} disabled={busy}>
          <KeyRound className="w-4 h-4 mr-1.5" /> {tx("securitySection.sendPasswordResetEmail")}
        </Button>
      </Card>

      <Card
        title={tx("securitySection.twoFactorAuthentication")}
        description={tx("securitySection.addATimeBasedOne")}
      >
        {enrolling ? (
          <div className="space-y-4">
            <p className="text-base">{tx("securitySection.scanThisQrCodeWith")}</p>
            <div className="flex items-start gap-4">
              <img
                src={enrolling.qr}
                alt={tx("securitySection.totpQrCode")}
                className="w-40 h-40 rounded-control border border-border bg-white"
              />
              <div className="text-xs space-y-2">
                <p className="text-muted-foreground">
                  {tx("securitySection.orEnterThisSecretManually")}
                </p>
                <div className="inline-flex items-center gap-1 bg-muted rounded px-2 py-1 font-mono">
                  {enrolling.secret}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(enrolling.secret);
                      toast.success(tx("securitySection.toastCopied"));
                    }}
                    className="ml-1"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
            <div>
              <Label>{tx("securitySection.verificationCode")}</Label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={8}
                placeholder="123456"
                className="max-w-[200px] font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setEnrolling(null);
                  setCode("");
                }}
              >
                {tx("securitySection.cancel")}
              </Button>
              <Button onClick={verifyEnroll} disabled={busy || code.length < 6}>
                <CheckCircle2 className="w-4 h-4 mr-1.5" /> {tx("securitySection.verifyEnable")}
              </Button>
            </div>
          </div>
        ) : active.length ? (
          <div className="space-y-3">
            {active.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between border border-border rounded-control p-3"
              >
                <div>
                  <p className="text-base font-medium inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />{" "}
                    {f.friendly_name || "Authenticator app"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tx("securitySection.totpVerified")}
                  </p>
                </div>
                <button
                  onClick={() => unenroll(f.id)}
                  disabled={busy}
                  className="text-xs text-destructive hover:underline"
                >
                  {tx("securitySection.remove")}
                </button>
              </div>
            ))}
            <Button variant="outline" onClick={beginEnroll} disabled={busy}>
              <Plus className="w-4 h-4 mr-1.5" /> {tx("securitySection.addAnotherDevice")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-base text-muted-foreground">
              {tx("securitySection.youDonTHaveTwo")}
            </p>
            <Button onClick={beginEnroll} disabled={busy}>
              <Shield className="w-4 h-4 mr-1.5" /> {tx("securitySection.enableTwoFactor")}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { StatCard } from "@/shared/components/stat-card";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { AppTopbar } from "@/components/app/app-topbar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { DatePicker, fromDateString, toDateString } from "@/shared/components";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  Download,
  Plus,
  AlertTriangle,
  FileClock,
  TrendingUp,
  MailX,
} from "lucide-react";
import { toast } from "sonner";
import {
  useConsentRecords,
  useConsentStats,
  useSuppressionList,
  useRecordConsent,
  useConfirmDoubleOptIn,
  useConsentAuditLogs,
  useGdprRequests,
  useCreateGdprRequest,
  useConsentRealtime,
  type ConsentStatus,
} from "@/hooks/use-consent";

export const Route = createFileRoute("/_authenticated/consent")({
  component: ConsentPage,
});

const STATUS_META: Record<ConsentStatus, { icon: typeof CheckCircle2; className: string }> = {
  opted_in: { icon: CheckCircle2, className: "bg-(--brand-soft) text-success" },
  opted_out: { icon: XCircle, className: "bg-destructive/10 text-destructive" },
  pending: { icon: Clock, className: "bg-warning/10 text-warning" },
  unsubscribed: { icon: MailX, className: "bg-muted text-muted-foreground" },
};

function consentStatusLabel(t: TFunction<["settings", "common"]>, status: string): string {
  switch (status) {
    case "opted_in":
      return t("settings:consent.statuses.optedIn");
    case "opted_out":
      return t("settings:consent.statuses.optedOut");
    case "pending":
      return t("settings:consent.statuses.pending");
    case "unsubscribed":
      return t("settings:consent.statuses.unsubscribed");
    default:
      return status.replace("_", " ");
  }
}

function consentChannelLabel(t: TFunction<["settings", "common"]>, channel: string): string {
  switch (channel.toLowerCase()) {
    case "whatsapp":
      return "WhatsApp";
    case "email":
      return t("settings:consent.channels.email");
    case "sms":
      return "SMS";
    case "voice":
      return t("settings:consent.channels.voice");
    case "push":
      return t("settings:consent.channels.push");
    default:
      return channel;
  }
}

function consentPurposeLabel(t: TFunction<["settings", "common"]>, purpose: string): string {
  switch (purpose.toLowerCase()) {
    case "marketing":
      return t("settings:consent.purposes.marketing");
    case "transactional":
      return t("settings:consent.purposes.transactional");
    case "utility":
      return t("settings:consent.purposes.utility");
    case "authentication":
      return t("settings:consent.purposes.authentication");
    case "service":
      return t("settings:consent.purposes.service");
    default:
      return purpose;
  }
}

function ConsentPage() {
  const { t } = useTranslation(["settings", "common"]);
  useConsentRealtime();
  const [tab, setTab] = useState("overview");
  return (
    <>
      <AppTopbar title={t("settings:consent.title")} subtitle={t("settings:consent.subtitle")} />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid grid-cols-2 md:grid-cols-6 w-full md:w-auto">
            <TabsTrigger value="overview">{t("settings:consent.tabs.overview")}</TabsTrigger>
            <TabsTrigger value="records">{t("settings:consent.tabs.records")}</TabsTrigger>
            <TabsTrigger value="suppression">{t("settings:consent.tabs.suppression")}</TabsTrigger>
            <TabsTrigger value="preferences">{t("settings:consent.tabs.preferences")}</TabsTrigger>
            <TabsTrigger value="gdpr">{t("settings:consent.tabs.gdpr")}</TabsTrigger>
            <TabsTrigger value="audit">{t("settings:consent.tabs.audit")}</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-6">
            <OverviewTab />
          </TabsContent>
          <TabsContent value="records" className="mt-6">
            <RecordsTab />
          </TabsContent>
          <TabsContent value="suppression" className="mt-6">
            <SuppressionTab />
          </TabsContent>
          <TabsContent value="preferences" className="mt-6">
            <PreferencesTab />
          </TabsContent>
          <TabsContent value="gdpr" className="mt-6">
            <GdprTab />
          </TabsContent>
          <TabsContent value="audit" className="mt-6">
            <AuditTab />
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

/* -------------------- Overview -------------------- */

function OverviewTab() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: stats, isLoading } = useConsentStats();
  if (isLoading || !stats) {
    return (
      <div className="text-base text-muted-foreground">{t("settings:consent.overview.loading")}</div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6">
        <StatCard
          label={t("settings:consent.overview.complianceScore")}
          value={`${stats.complianceScore}%`}
          icon={<ShieldCheck className="h-4.5 w-4.5" />}
          tone="success"
          timeframe={t("settings:consent.overview.optedInRatio")}
        />
        <StatCard
          label={t("settings:consent.overview.totalRecords")}
          value={stats.total}
          icon={<FileClock className="h-4.5 w-4.5" />}
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.statuses.optedIn")}
          value={stats.optedIn}
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          tone="success"
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.statuses.optedOut")}
          value={stats.optedOut}
          icon={<XCircle className="h-4.5 w-4.5" />}
          tone="danger"
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.overview.pendingDoubleOptIn")}
          value={stats.pending}
          icon={<Clock className="h-4.5 w-4.5" />}
          tone="warning"
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.statuses.unsubscribed")}
          value={stats.unsubscribed}
          icon={<MailX className="h-4.5 w-4.5" />}
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.overview.expiringSoon")}
          value={stats.expiringSoon}
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
          tone="warning"
          timeframe=""
        />
        <StatCard
          label={t("settings:consent.overview.expiredConsents")}
          value={stats.expired}
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
          tone="danger"
          timeframe=""
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-muted-foreground" />
            <div className="font-medium">{t("settings:consent.overview.byChannel")}</div>
          </div>
          <BarList items={stats.byChannel} formatKey={(k) => consentChannelLabel(t, k)} />
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-muted-foreground" />
            <div className="font-medium">{t("settings:consent.overview.byPurpose")}</div>
          </div>
          <BarList items={stats.byPurpose} formatKey={(k) => consentPurposeLabel(t, k)} />
        </Card>
      </div>
    </div>
  );
}

function BarList({
  items,
  formatKey,
}: {
  items: Record<string, number>;
  formatKey?: (k: string) => string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const entries = Object.entries(items).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  if (entries.length === 0)
    return (
      <div className="text-base text-muted-foreground">{t("settings:consent.overview.noData")}</div>
    );
  return (
    <div className="space-y-2">
      {entries.map(([k, v]) => (
        <div key={k}>
          <div className="flex justify-between text-xs mb-1">
            <span className="capitalize">{formatKey ? formatKey(k) : k}</span>
            <span className="text-muted-foreground">{v}</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{ width: `${(v / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------- Records -------------------- */

function RecordsTab() {
  const { t } = useTranslation(["settings", "common"]);
  const fmtZoned = useZonedDateFormatter();
  const [status, setStatus] = useState<string>("all");
  const [channel, setChannel] = useState<string>("all");
  const [purpose, setPurpose] = useState<string>("all");
  const [search, setSearch] = useState("");
  const { data, isLoading } = useConsentRecords({
    status: status === "all" ? undefined : (status as ConsentStatus),
    channel: channel === "all" ? undefined : channel,
    purpose: purpose === "all" ? undefined : purpose,
    limit: 1000,
  });
  const confirm = useConfirmDoubleOptIn();
  const filtered = (data ?? []).filter((r) => {
    if (!search) return true;
    const s = search.toLowerCase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c: any = r.contact;
    return (
      c?.first_name?.toLowerCase?.().includes(s) ||
      c?.last_name?.toLowerCase?.().includes(s) ||
      c?.phone_number?.toLowerCase?.().includes(s) ||
      c?.email?.toLowerCase?.().includes(s) ||
      r.source?.toLowerCase?.().includes(s)
    );
  });

  const exportCsv = () => {
    const header = "contact,channel,purpose,status,source,effective_at,expires_at,ip,notes\n";
    const rows = filtered
      .map((r) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const c: any = r.contact;
        const name = c
          ? `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() ||
            c.phone_number ||
            c.email ||
            r.contact_id
          : r.contact_id;
        return [
          name,
          r.channel,
          r.purpose,
          r.status,
          r.source ?? "",
          r.effective_at,
          r.expires_at ?? "",
          r.ip_address ?? "",
          (r.notes ?? "").replaceAll("\n", " "),
        ]
          .map((v) => `"${String(v).replaceAll('"', '""')}"`)
          .join(",");
      })
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `consent-records-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ExpandableSearch
          value={search}
          onChange={setSearch}
          placeholder={t("settings:consent.records.searchPlaceholder")}
        />
        <FiltersPopover
          count={
            (status !== "all" ? 1 : 0) + (channel !== "all" ? 1 : 0) + (purpose !== "all" ? 1 : 0)
          }
          onClear={() => {
            setStatus("all");
            setChannel("all");
            setPurpose("all");
          }}
          label={t("settings:consent.records.filters", { defaultValue: "Filters" })}
          clearLabel={t("settings:consent.records.clearFilters", { defaultValue: "Clear filters" })}
        >
          <FilterField label={t("settings:consent.fields.status")}>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue placeholder={t("settings:consent.fields.status")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("settings:consent.records.allStatuses")}</SelectItem>
                <SelectItem value="opted_in">{t("settings:consent.statuses.optedIn")}</SelectItem>
                <SelectItem value="opted_out">{t("settings:consent.statuses.optedOut")}</SelectItem>
                <SelectItem value="pending">{t("settings:consent.statuses.pending")}</SelectItem>
                <SelectItem value="unsubscribed">
                  {t("settings:consent.statuses.unsubscribed")}
                </SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label={t("settings:consent.fields.channel")}>
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger>
                <SelectValue placeholder={t("settings:consent.fields.channel")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("settings:consent.records.allChannels")}</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="email">{t("settings:consent.channels.email")}</SelectItem>
                <SelectItem value="sms">SMS</SelectItem>
                <SelectItem value="voice">{t("settings:consent.channels.voice")}</SelectItem>
                <SelectItem value="push">{t("settings:consent.channels.push")}</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label={t("settings:consent.fields.purpose")}>
            <Select value={purpose} onValueChange={setPurpose}>
              <SelectTrigger>
                <SelectValue placeholder={t("settings:consent.fields.purpose")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("settings:consent.records.allPurposes")}</SelectItem>
                <SelectItem value="marketing">
                  {t("settings:consent.purposes.marketing")}
                </SelectItem>
                <SelectItem value="transactional">
                  {t("settings:consent.purposes.transactional")}
                </SelectItem>
                <SelectItem value="utility">{t("settings:consent.purposes.utility")}</SelectItem>
                <SelectItem value="authentication">
                  {t("settings:consent.purposes.authentication")}
                </SelectItem>
                <SelectItem value="service">{t("settings:consent.purposes.service")}</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        </FiltersPopover>
        <div className="ml-auto flex items-center gap-2">
          <RecordConsentDialog />
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="w-4 h-4 " />
            {t("settings:consent.records.exportCsv")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <ShieldCheck className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
          <div className="font-medium">{t("settings:consent.records.emptyTitle")}</div>
          <div className="text-base text-muted-foreground mt-1">
            {t("settings:consent.records.emptyDesc")}
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead className="bg-muted/40 text-xs  text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.contact")}</th>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.channel")}</th>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.purpose")}</th>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.status")}</th>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.source")}</th>
                  <th className="text-left px-4 py-2.5">
                    {t("settings:consent.fields.effective")}
                  </th>
                  <th className="text-left px-4 py-2.5">{t("settings:consent.fields.expires")}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((r) => {
                  const meta = STATUS_META[r.status] ?? STATUS_META.pending;
                  const Icon = meta.icon;
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const c: any = r.contact;
                  const name = c
                    ? `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() ||
                      c.phone_number ||
                      c.email ||
                      "—"
                    : "—";
                  const expired = r.expires_at && new Date(r.expires_at) < new Date();
                  return (
                    <tr key={r.id} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{name}</div>
                        {c?.phone_number ? (
                          <div className="text-xs text-muted-foreground">{c.phone_number}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 capitalize">
                        {consentChannelLabel(t, r.channel)}
                      </td>
                      <td className="px-4 py-2.5 capitalize">
                        {consentPurposeLabel(t, r.purpose)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-control text-xs ${meta.className}`}
                        >
                          <Icon className="w-3 h-3" />
                          {consentStatusLabel(t, r.status)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{r.source ?? "—"}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {fmtZoned(new Date(r.effective_at), { dateStyle: "medium" })}
                      </td>
                      <td className="px-4 py-2.5">
                        {r.expires_at ? (
                          <span className={expired ? "text-destructive" : "text-muted-foreground"}>
                            {fmtZoned(new Date(r.expires_at), { dateStyle: "medium" })}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.status === "pending" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              confirm.mutate(r.id, {
                                onSuccess: () =>
                                  toast.success(t("settings:consent.records.doubleOptInConfirmed")),
                                onError: (e) => toast.error((e as Error).message),
                              })
                            }
                          >
                            {t("common:actions.confirm")}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function RecordConsentDialog() {
  const { t } = useTranslation(["settings", "common"]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    contact_id: "",
    channel: "whatsapp",
    purpose: "marketing",
    status: "opted_in" as ConsentStatus,
    source: "manual",
    notes: "",
    expires_at: "",
  });
  const mut = useRecordConsent();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="w-4 h-4 " />
          {t("settings:consent.recordDialog.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings:consent.recordDialog.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground">
              {t("settings:consent.recordDialog.contactId")}
            </label>
            <Input
              value={form.contact_id}
              onChange={(e) => setForm({ ...form, contact_id: e.target.value })}
              placeholder={t("settings:consent.recordDialog.contactIdPlaceholder")}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs text-muted-foreground">
                {t("settings:consent.fields.channel")}
              </label>
              <Select value={form.channel} onValueChange={(v) => setForm({ ...form, channel: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="email">{t("settings:consent.channels.email")}</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="voice">{t("settings:consent.channels.voice")}</SelectItem>
                  <SelectItem value="push">{t("settings:consent.channels.push")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {t("settings:consent.fields.purpose")}
              </label>
              <Select value={form.purpose} onValueChange={(v) => setForm({ ...form, purpose: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="marketing">
                    {t("settings:consent.purposes.marketing")}
                  </SelectItem>
                  <SelectItem value="transactional">
                    {t("settings:consent.purposes.transactional")}
                  </SelectItem>
                  <SelectItem value="utility">{t("settings:consent.purposes.utility")}</SelectItem>
                  <SelectItem value="authentication">
                    {t("settings:consent.purposes.authentication")}
                  </SelectItem>
                  <SelectItem value="service">{t("settings:consent.purposes.service")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {t("settings:consent.fields.status")}
              </label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v as ConsentStatus })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="opted_in">{t("settings:consent.statuses.optedIn")}</SelectItem>
                  <SelectItem value="opted_out">
                    {t("settings:consent.statuses.optedOut")}
                  </SelectItem>
                  <SelectItem value="pending">
                    {t("settings:consent.overview.pendingDoubleOptIn")}
                  </SelectItem>
                  <SelectItem value="unsubscribed">
                    {t("settings:consent.statuses.unsubscribed")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground">
                {t("settings:consent.fields.source")}
              </label>
              <Input
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                placeholder={t("settings:consent.recordDialog.sourcePlaceholder")}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {t("settings:consent.recordDialog.expiresAt")}
              </label>
              <DatePicker
                value={fromDateString(form.expires_at)}
                onChange={(d) => setForm({ ...form, expires_at: toDateString(d) })}
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">
              {t("settings:consent.recordDialog.notesLabel")}
            </label>
            <Input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder={t("settings:consent.recordDialog.notesPlaceholder")}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            disabled={!form.contact_id || mut.isPending}
            onClick={() =>
              mut.mutate(
                {
                  contact_id: form.contact_id,
                  channel: form.channel,
                  purpose: form.purpose,
                  status: form.status,
                  source: form.source,
                  notes: form.notes || undefined,
                  expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
                },
                {
                  onSuccess: () => {
                    toast.success(t("settings:consent.recordDialog.savedToast"));
                    setOpen(false);
                  },
                  onError: (e) => toast.error((e as Error).message),
                },
              )
            }
          >
            {mut.isPending ? t("common:actions.saving") : t("common:actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Suppression / Blacklist -------------------- */

function SuppressionTab() {
  const { t } = useTranslation(["settings", "common"]);
  const fmtZoned = useZonedDateFormatter();
  const { data, isLoading } = useSuppressionList();
  const record = useRecordConsent();
  return (
    <div className="space-y-4">
      <Card className="p-4 bg-destructive/5 border-destructive/20">
        <div className="flex items-start gap-3">
          <Ban className="w-5 h-5 text-destructive mt-0.5" />
          <div className="text-base">
            <div className="font-medium">{t("settings:consent.suppression.title")}</div>
            <div className="text-muted-foreground">
              {t("settings:consent.suppression.description")}
            </div>
          </div>
        </div>
      </Card>
      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : !data || data.length === 0 ? (
        <Card className="p-10 text-center">
          <ShieldCheck className="w-8 h-8 mx-auto text-success mb-3" />
          <div className="font-medium">{t("settings:consent.suppression.emptyTitle")}</div>
          <div className="text-base text-muted-foreground mt-1">
            {t("settings:consent.suppression.emptyDesc")}
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-base">
            <thead className="bg-muted/40 text-xs  text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2.5">{t("settings:consent.fields.contact")}</th>
                <th className="text-left px-4 py-2.5">{t("settings:consent.fields.channel")}</th>
                <th className="text-left px-4 py-2.5">
                  {t("settings:consent.suppression.reasonColumn")}
                </th>
                <th className="text-left px-4 py-2.5">{t("settings:consent.fields.source")}</th>
                <th className="text-left px-4 py-2.5">
                  {t("settings:consent.suppression.sinceColumn")}
                </th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const c: any = r.contact;
                const name = c
                  ? `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() ||
                    c.phone_number ||
                    c.email ||
                    "—"
                  : "—";
                return (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{name}</div>
                      {c?.phone_number ? (
                        <div className="text-xs text-muted-foreground">{c.phone_number}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{consentChannelLabel(t, r.channel)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className="capitalize">
                        {consentStatusLabel(t, r.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{r.source ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {fmtZoned(new Date(r.effective_at), { dateStyle: "medium" })}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          record.mutate(
                            {
                              contact_id: r.contact_id,
                              channel: r.channel,
                              purpose: r.purpose,
                              status: "opted_in",
                              source: "manual-reinstate",
                            },
                            {
                              onSuccess: () =>
                                toast.success(t("settings:consent.suppression.reinstatedToast")),
                              onError: (e) => toast.error((e as Error).message),
                            },
                          )
                        }
                      >
                        {t("settings:consent.suppression.reinstate")}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/* -------------------- Preferences -------------------- */

function PreferencesTab() {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="p-5">
        <div className="font-medium mb-2">{t("settings:consent.preferences.defaultsTitle")}</div>
        <div className="text-base text-muted-foreground mb-4">
          {t("settings:consent.preferences.defaultsDesc")}
        </div>
        <PreferenceRow label={t("settings:consent.preferences.requireDoubleOptIn")} defaultOn />
        <PreferenceRow label={t("settings:consent.preferences.honorUnsubscribe")} defaultOn />
        <PreferenceRow label={t("settings:consent.preferences.suppressOutsideHours")} defaultOn />
        <PreferenceRow label={t("settings:consent.preferences.expireInactivity")} />
      </Card>
      <Card className="p-5">
        <div className="font-medium mb-2">{t("settings:consent.preferences.commTitle")}</div>
        <div className="text-base text-muted-foreground mb-4">
          {t("settings:consent.preferences.commDesc")}
        </div>
        <PrefMatrix />
      </Card>
    </div>
  );
}

function PreferenceRow({ label, defaultOn }: { label: string; defaultOn?: boolean }) {
  const [on, setOn] = useState(!!defaultOn);
  return (
    <div className="flex items-center justify-between py-2 border-b border-border last:border-0">
      <div className="text-base">{label}</div>
      <Switch checked={on} onCheckedChange={() => setOn(!on)} aria-label={label} />
    </div>
  );
}

function PrefMatrix() {
  const { t } = useTranslation(["settings", "common"]);
  const purposes = ["marketing", "transactional", "utility", "authentication"] as const;
  const channels = ["whatsapp", "email", "sms"] as const;
  return (
    <table className="w-full text-base">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th className="text-left py-1"></th>
          {channels.map((c) => (
            <th key={c} className="text-center py-1">
              {consentChannelLabel(t, c)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {purposes.map((p) => (
          <tr key={p} className="border-t border-border">
            <td className="py-2 pr-2">{consentPurposeLabel(t, p)}</td>
            {channels.map((c) => (
              <td key={c} className="text-center py-2">
                <Checkbox
                  defaultChecked={p !== "marketing" || c === "whatsapp"}
                  className="mx-auto"
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* -------------------- GDPR -------------------- */

function GdprTab() {
  const { t } = useTranslation(["settings", "common"]);
  const fmtZoned = useZonedDateFormatter();
  const { data, isLoading } = useGdprRequests();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    subject_id: "",
    request_type: "export" as
      "export" | "erasure" | "restriction" | "rectification" | "portability",
    reason: "",
  });
  const create = useCreateGdprRequest();

  function gdprTypeLabel(reqType: string): string {
    switch (reqType) {
      case "export":
        return t("settings:consent.gdpr.types.export");
      case "erasure":
        return t("settings:consent.gdpr.types.erasure");
      case "rectification":
        return t("settings:consent.gdpr.types.rectification");
      case "restriction":
        return t("settings:consent.gdpr.types.restriction");
      case "portability":
        return t("settings:consent.gdpr.types.portability");
      default:
        return reqType;
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-base text-muted-foreground">{t("settings:consent.gdpr.subtitle")}</div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="w-4 h-4 " />
              {t("settings:consent.gdpr.newRequest")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:consent.gdpr.dialogTitle")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted-foreground">
                  {t("settings:consent.gdpr.subjectIdLabel")}
                </label>
                <Input
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">
                  {t("settings:consent.gdpr.requestTypeLabel")}
                </label>
                <Select
                  value={form.request_type}
                  onValueChange={(v) =>
                    setForm({ ...form, request_type: v as typeof form.request_type })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="export">
                      {t("settings:consent.gdpr.types.export")}
                    </SelectItem>
                    <SelectItem value="erasure">
                      {t("settings:consent.gdpr.types.erasure")}
                    </SelectItem>
                    <SelectItem value="rectification">
                      {t("settings:consent.gdpr.types.rectification")}
                    </SelectItem>
                    <SelectItem value="restriction">
                      {t("settings:consent.gdpr.types.restriction")}
                    </SelectItem>
                    <SelectItem value="portability">
                      {t("settings:consent.gdpr.types.portability")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">
                  {t("settings:consent.gdpr.reasonLabel")}
                </label>
                <Input
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                disabled={!form.subject_id || create.isPending}
                onClick={() =>
                  create.mutate(
                    {
                      subject_type: "contact",
                      subject_id: form.subject_id,
                      request_type: form.request_type,
                      reason: form.reason,
                    },
                    {
                      onSuccess: () => {
                        toast.success(t("settings:consent.gdpr.loggedToast"));
                        setOpen(false);
                      },
                      onError: (e) => toast.error((e as Error).message),
                    },
                  )
                }
              >
                {create.isPending ? t("common:actions.saving") : t("common:actions.create")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : !data || data.length === 0 ? (
        <Card className="p-10 text-center">
          <ShieldCheck className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
          <div className="font-medium">{t("settings:consent.gdpr.emptyTitle")}</div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-base">
            <thead className="bg-muted/40 text-xs  text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2.5">{t("settings:consent.gdpr.table.type")}</th>
                <th className="text-left px-4 py-2.5">
                  {t("settings:consent.gdpr.table.subject")}
                </th>
                <th className="text-left px-4 py-2.5">{t("settings:consent.fields.status")}</th>
                <th className="text-left px-4 py-2.5">
                  {t("settings:consent.gdpr.table.requested")}
                </th>
                <th className="text-left px-4 py-2.5">{t("settings:consent.gdpr.table.due")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const row: any = r;
                const overdue = row.status !== "completed" && new Date(row.due_at) < new Date();
                return (
                  <tr key={row.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">{gdprTypeLabel(row.request_type)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {row.subject_identifier ?? row.subject_id}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className="capitalize">
                        {row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {fmtZoned(new Date(row.requested_at), { dateStyle: "medium" })}
                    </td>
                    <td
                      className={`px-4 py-2.5 ${overdue ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {fmtZoned(new Date(row.due_at), { dateStyle: "medium" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/* -------------------- Audit -------------------- */

function AuditTab() {
  const { t } = useTranslation(["settings", "common"]);
  const fmtZoned = useZonedDateFormatter();
  const { data, isLoading } = useConsentAuditLogs();
  if (isLoading)
    return (
      <div className="text-base text-muted-foreground">{t("settings:consent.audit.loading")}</div>
    );
  if (!data || data.length === 0)
    return (
      <Card className="p-10 text-center">
        <FileClock className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
        <div className="font-medium">{t("settings:consent.audit.emptyTitle")}</div>
        <div className="text-base text-muted-foreground mt-1">
          {t("settings:consent.audit.emptyDesc")}
        </div>
      </Card>
    );
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-base">
        <thead className="bg-muted/40 text-xs  text-muted-foreground">
          <tr>
            <th className="text-left px-4 py-2.5">{t("settings:consent.audit.table.when")}</th>
            <th className="text-left px-4 py-2.5">{t("settings:consent.audit.table.action")}</th>
            <th className="text-left px-4 py-2.5">{t("settings:consent.audit.table.resource")}</th>
            <th className="text-left px-4 py-2.5">
              {t("settings:consent.audit.table.resourceId")}
            </th>
            <th className="text-left px-4 py-2.5">{t("settings:consent.audit.table.actor")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.map((row) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const r: any = row;
            return (
              <tr key={r.id} className="hover:bg-muted/20">
                <td className="px-4 py-2.5 text-muted-foreground">
                  {fmtZoned(new Date(r.created_at), { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="px-4 py-2.5 capitalize">{r.action}</td>
                <td className="px-4 py-2.5 capitalize">{r.resource_type}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground truncate max-w-[220px]">
                  {r.resource_id}
                </td>
                <td className="px-4 py-2.5 text-muted-foreground truncate max-w-[180px]">
                  {r.actor_id ?? t("settings:consent.audit.systemActor")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

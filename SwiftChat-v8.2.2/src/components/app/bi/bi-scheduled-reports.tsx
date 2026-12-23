import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Trash2,
  Play,
  Pause,
  Clock,
  Mail,
  MessageSquare,
  Download,
  Lock,
  X,
} from "lucide-react";
import { listSchedules, upsertSchedule, deleteSchedule } from "@/lib/bi/bi.functions";
import { useWorkspaceRole } from "@/hooks/use-workspace-role";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Props {
  workspaceId: string;
  reports: Array<{ id: string; name: string }>;
}

type Frequency = "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "custom";
type Delivery = "email" | "whatsapp" | "download";
type Format = "pdf" | "csv" | "xlsx" | "json";

const FREQUENCY_TO_CRON: Record<Exclude<Frequency, "custom">, string> = {
  daily: "0 8 * * *",
  weekly: "0 8 * * 1",
  monthly: "0 8 1 * *",
  quarterly: "0 8 1 1,4,7,10 *",
  yearly: "0 8 1 1 *",
};

const FREQUENCY_KEY: Record<
  Frequency,
  | "scheduledReports.frequencies.daily"
  | "scheduledReports.frequencies.weekly"
  | "scheduledReports.frequencies.monthly"
  | "scheduledReports.frequencies.quarterly"
  | "scheduledReports.frequencies.yearly"
  | "scheduledReports.frequencies.custom"
> = {
  daily: "scheduledReports.frequencies.daily",
  weekly: "scheduledReports.frequencies.weekly",
  monthly: "scheduledReports.frequencies.monthly",
  quarterly: "scheduledReports.frequencies.quarterly",
  yearly: "scheduledReports.frequencies.yearly",
  custom: "scheduledReports.frequencies.custom",
};

const DELIVERY_KEY: Record<
  Delivery,
  | "scheduledReports.delivery.email"
  | "scheduledReports.delivery.whatsapp"
  | "scheduledReports.delivery.download"
> = {
  email: "scheduledReports.delivery.email",
  whatsapp: "scheduledReports.delivery.whatsapp",
  download: "scheduledReports.delivery.download",
};

interface ScheduleRow {
  id: string;
  report_id: string;
  name: string;
  cron: string;
  frequency?: Frequency | null;
  recipients?: string[] | null;
  whatsapp_recipients?: string[] | null;
  format: Format;
  delivery: Delivery;
  enabled: boolean;
}

function cronToFrequency(cron: string): Frequency {
  for (const [k, v] of Object.entries(FREQUENCY_TO_CRON)) if (v === cron) return k as Frequency;
  return "custom";
}

export function BiScheduledReports({ workspaceId, reports }: Props) {
  const { t } = useTranslation(["dashboard", "common"]);
  const qc = useQueryClient();
  const list = useServerFn(listSchedules);
  const upsert = useServerFn(upsertSchedule);
  const del = useServerFn(deleteSchedule);
  const { canManageSchedules, isLoading: roleLoading } = useWorkspaceRole(workspaceId);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [reportId, setReportId] = useState(reports[0]?.id ?? "");
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [customCron, setCustomCron] = useState("0 8 * * *");
  const [delivery, setDelivery] = useState<Delivery>("email");
  const [format, setFormat] = useState<Format>("pdf");
  const [recipients, setRecipients] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const { data: schedules } = useQuery({
    queryKey: ["bi.schedules", workspaceId],
    queryFn: () => list({ data: { workspaceId } }),
  });

  const activeCron = frequency === "custom" ? customCron : FREQUENCY_TO_CRON[frequency];

  const createMut = useMutation({
    mutationFn: () =>
      upsert({
        data: {
          workspaceId,
          reportId,
          name,
          cron: activeCron,
          frequency,
          recipients:
            delivery === "email"
              ? recipients
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
          whatsappRecipients:
            delivery === "whatsapp"
              ? whatsapp
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
          format,
          delivery,
          enabled: true,
        } as never,
      }),
    onSuccess: () => {
      setShowForm(false);
      setName("");
      setRecipients("");
      setWhatsapp("");
      qc.invalidateQueries({ queryKey: ["bi.schedules", workspaceId] });
    },
  });

  const toggleMut = useMutation({
    mutationFn: (row: ScheduleRow) =>
      upsert({
        data: {
          id: row.id,
          workspaceId,
          reportId: row.report_id,
          name: row.name,
          cron: row.cron,
          frequency: row.frequency,
          recipients: row.recipients ?? [],
          whatsappRecipients: row.whatsapp_recipients ?? [],
          format: row.format,
          delivery: row.delivery,
          enabled: !row.enabled,
        } as never,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.schedules", workspaceId] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bi.schedules", workspaceId] }),
  });

  if (!roleLoading && !canManageSchedules) {
    return (
      <div className="layer-2 p-8 text-center">
        <Lock className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
        <p className="font-medium">{t("scheduledReports.restrictedTitle")}</p>
        <p className="text-base text-muted-foreground mt-1">
          {t("scheduledReports.restrictedDescription")}
        </p>
      </div>
    );
  }

  return (
    <div className="layer-2">
      <div className="flex items-center justify-between gap-3 p-4 border-b border-[var(--hairline)]">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary" />
          <h3 className="font-display font-semibold">{t("scheduledReports.title")}</h3>
        </div>
        <Button
          size="sm"
          variant={showForm ? "outline" : "brand"}
          onClick={() => setShowForm((s) => !s)}
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" />
              {t("common:actions.cancel")}
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              {t("scheduledReports.scheduleBtn")}
            </>
          )}
        </Button>
      </div>

      {showForm && (
        <div className="p-5 border-b border-[var(--hairline)] space-y-4 bg-[var(--bg-layer-1)]/60">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5 md:col-span-2">
              <Label>{t("scheduledReports.nameLabel")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("scheduledReports.namePlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.reportLabel")}</Label>
              <Select
                value={reportId || "__none__"}
                onValueChange={(v) => setReportId(v === "__none__" ? "" : v)}
                disabled={reports.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("scheduledReports.noReportsOption")} />
                </SelectTrigger>
                <SelectContent>
                  {reports.length === 0 ? (
                    <SelectItem value="__none__">
                      {t("scheduledReports.noReportsOption")}
                    </SelectItem>
                  ) : (
                    reports.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.frequencyLabel")}</Label>
              <Select value={frequency} onValueChange={(v) => setFrequency(v as Frequency)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FREQUENCY_KEY) as Frequency[]).map((f) => (
                    <SelectItem key={f} value={f}>
                      {t(FREQUENCY_KEY[f])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {frequency === "custom" && (
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.cronLabel")}</Label>
              <Input
                value={customCron}
                onChange={(e) => setCustomCron(e.target.value)}
                placeholder={t("scheduledReports.customCronPlaceholder")}
                className="w-full font-mono"
              />
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 items-start">
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.deliveryLabel")}</Label>
              <SegmentedControl<Delivery>
                ariaLabel={t("scheduledReports.deliveryLabel")}
                value={delivery}
                onChange={setDelivery}
                className="w-full"
                options={[
                  { value: "email", label: t(DELIVERY_KEY.email) },
                  { value: "whatsapp", label: t(DELIVERY_KEY.whatsapp) },
                  { value: "download", label: t(DELIVERY_KEY.download) },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.formatLabel")}</Label>
              <Select value={format} onValueChange={(v) => setFormat(v as Format)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["pdf", "csv", "xlsx", "json"] as Format[]).map((f) => (
                    <SelectItem key={f} value={f}>
                      {f.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {delivery === "email" && (
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.recipientsLabel")}</Label>
              <Input
                value={recipients}
                onChange={(e) => setRecipients(e.target.value)}
                placeholder={t("scheduledReports.recipientsPlaceholder")}
                className="w-full"
              />
            </div>
          )}
          {delivery === "whatsapp" && (
            <div className="space-y-1.5">
              <Label>{t("scheduledReports.recipientsLabel")}</Label>
              <Input
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder={t("scheduledReports.whatsappPlaceholder")}
                className="w-full"
              />
            </div>
          )}
          {delivery === "download" && (
            <p className="rounded-[10px] border border-[var(--hairline)] bg-background/80 px-3 py-2 text-xs text-muted-foreground">
              {t("scheduledReports.downloadNotice")}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--hairline)] pt-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowForm(false)}
              disabled={createMut.isPending}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              size="sm"
              disabled={!name || !reportId || createMut.isPending}
              onClick={() => createMut.mutate()}
            >
              {t("scheduledReports.saveSchedule")}
            </Button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-border">
        {((schedules ?? []) as ScheduleRow[]).map((s) => {
          const freq = s.frequency ?? cronToFrequency(s.cron);
          const DeliveryIcon =
            s.delivery === "whatsapp" ? MessageSquare : s.delivery === "download" ? Download : Mail;
          const count =
            s.delivery === "whatsapp"
              ? (s.whatsapp_recipients ?? []).length
              : (s.recipients ?? []).length;
          return (
            <li key={s.id} className="flex items-center justify-between px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-base">{s.name}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                  <span>
                    {FREQUENCY_KEY[freq as Frequency]
                      ? t(FREQUENCY_KEY[freq as Frequency])
                      : s.cron}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <DeliveryIcon className="h-3 w-3" />
                    {DELIVERY_KEY[s.delivery] ? t(DELIVERY_KEY[s.delivery]) : s.delivery}
                  </span>
                  <span>·</span>
                  <span>{s.format?.toUpperCase()}</span>
                  {s.delivery !== "download" && (
                    <>
                      <span>·</span>
                      <span>{t("scheduledReports.recipientsCount", { count })}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className={s.enabled ? "text-emerald-500" : "text-muted-foreground"}>
                    {s.enabled ? t("common:status.enabled") : t("scheduledReports.paused")}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="iconSM"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => toggleMut.mutate(s)}
                  title={s.enabled ? t("scheduledReports.pause") : t("scheduledReports.resume")}
                  aria-label={
                    s.enabled ? t("scheduledReports.pause") : t("scheduledReports.resume")
                  }
                >
                  {s.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
                <Button
                  size="iconSM"
                  variant="ghost"
                  className="rounded-full text-rose-500"
                  title={t("common:actions.delete")}
                  aria-label={t("common:actions.delete")}
                  onClick={async () => {
                    if (await confirmDialog(t("scheduledReports.confirmDelete", { name: s.name })))
                      deleteMut.mutate(s.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          );
        })}
        {schedules && schedules.length === 0 && (
          <li className="px-4 py-8 text-center text-base text-muted-foreground">
            {t("scheduledReports.empty")}
          </li>
        )}
      </ul>
    </div>
  );
}

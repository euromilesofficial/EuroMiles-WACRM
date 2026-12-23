import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Cake, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  useBirthdayReminderSettings,
  useUpsertBirthdayReminderSettings,
  useRunBirthdayRemindersNow,
  useUpcomingBirthdays,
} from "@/hooks/use-birthday-reminders";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FilterChip } from "@/components/ui/filter-chip";

const LEAD_CHOICES = [
  { value: 0, labelKey: "settings:birthdays.lead.d0" },
  { value: 1, labelKey: "settings:birthdays.lead.d1" },
  { value: 3, labelKey: "settings:birthdays.lead.d3" },
  { value: 7, labelKey: "settings:birthdays.lead.d7" },
  { value: 14, labelKey: "settings:birthdays.lead.d14" },
  { value: 30, labelKey: "settings:birthdays.lead.d30" },
] as const;

export function BirthdayRemindersPanel() {
  const { t } = useTranslation(["settings", "common"]);
  const { active: ws } = useCurrentWorkspace();
  const wsId = ws?.id;
  const { data: settings, isLoading } = useBirthdayReminderSettings(wsId);
  const { data: upcoming } = useUpcomingBirthdays(wsId, 30);
  const upsert = useUpsertBirthdayReminderSettings();
  const runNow = useRunBirthdayRemindersNow();

  const [enabled, setEnabled] = useState(false);
  const [inapp, setInapp] = useState(true);
  const [email, setEmail] = useState(false);
  const [leadDays, setLeadDays] = useState<number[]>([0, 1, 7]);

  useEffect(() => {
    if (!settings) return;
    setEnabled(!!settings.enabled);
    setInapp(!!settings.inapp_enabled);
    setEmail(!!settings.email_enabled);
    setLeadDays(Array.isArray(settings.lead_days) ? settings.lead_days : [0, 1, 7]);
  }, [settings]);

  const toggleLead = (v: number) => {
    setLeadDays((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v].sort((a, b) => a - b),
    );
  };

  const handleSave = async () => {
    if (!wsId) return;
    if (!leadDays.length) {
      toast.error(t("settings:birthdays.toasts.pickTiming"));
      return;
    }
    try {
      await upsert.mutateAsync({
        workspace_id: wsId,
        enabled,
        lead_days: leadDays,
        email_enabled: email,
        inapp_enabled: inapp,
      });
      toast.success(t("settings:birthdays.toasts.saved"));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("settings:birthdays.toasts.saveError"));
    }
  };

  const handleRunNow = async () => {
    if (!wsId) return;
    try {
      const res = await runNow.mutateAsync(wsId);
      toast.success(
        t("settings:birthdays.toasts.scanComplete", {
          matched: res.contacts_matched,
          sent: res.notifications_created,
        }),
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("settings:birthdays.toasts.runFailed"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <Cake className="w-5 h-5 text-primary" /> {t("settings:birthdays.title")}
          </h2>
          <p className="text-base text-muted-foreground mt-1">
            {t("settings:birthdays.description")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRunNow}
          disabled={runNow.isPending || !enabled}
        >
          {runNow.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          {t("settings:birthdays.runScan")}
        </Button>
      </div>

      <div className="layer-2 p-4 flex items-center justify-between">
        <div>
          <div className="font-semibold text-base">{t("settings:birthdays.enableTitle")}</div>
          <div className="text-xs text-muted-foreground">
            {t("settings:birthdays.enableDescription")}
          </div>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} disabled={isLoading} />
      </div>

      <div className="space-y-3">
        <Label className="text-base font-semibold">{t("settings:birthdays.remindMe")}</Label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LEAD_CHOICES.map((c) => {
            const on = leadDays.includes(c.value);
            return (
              <FilterChip
                key={c.value}
                variant="solid"
                active={on}
                onClick={() => toggleLead(c.value)}
                disabled={!enabled}
                className="w-full justify-start"
              >
                {t(c.labelKey)}
              </FilterChip>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-base font-semibold">{t("settings:birthdays.deliveryChannels")}</Label>
        <div className="layer-2 p-4 flex items-center justify-between">
          <div>
            <div className="text-base font-semibold">{t("settings:birthdays.inAppTitle")}</div>
            <div className="text-xs text-muted-foreground">
              {t("settings:birthdays.inAppDescription")}
            </div>
          </div>
          <Switch checked={inapp} onCheckedChange={setInapp} disabled={!enabled} />
        </div>
        <div className="layer-2 p-4 flex items-center justify-between">
          <div>
            <div className="text-base font-semibold">
              {t("settings:birthdays.emailTitle")}{" "}
              <span className="text-xs text-muted-foreground">
                {t("settings:birthdays.emailRequiresSetup")}
              </span>
            </div>
            <div className="text-xs text-muted-foreground">
              {t("settings:birthdays.emailDescription")}
            </div>
          </div>
          <Switch checked={email} onCheckedChange={setEmail} disabled={!enabled} />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={upsert.isPending || isLoading}>
          {upsert.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {t("common:actions.saveChanges")}
        </Button>
      </div>

      <div className="pt-2">
        <Label className="text-base font-semibold">{t("settings:birthdays.upcomingTitle")}</Label>
        <div className="mt-2 rounded-control border divide-y">
          {(upcoming ?? []).length === 0 && (
            <div className="p-6 text-center text-base text-muted-foreground">
              {t("settings:birthdays.upcomingEmpty")}
            </div>
          )}
          {(upcoming ?? []).map((u) => (
            <div key={u.id} className="p-3 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <Cake className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-medium truncate">{u.name}</div>
                  <div className="text-xs text-muted-foreground">{u.next_date}</div>
                </div>
              </div>
              <div className="text-xs font-medium text-primary shrink-0">
                {u.days_until === 0
                  ? t("settings:birthdays.today")
                  : t("settings:birthdays.inDays", { days: u.days_until })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BellRing, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import {
  useTaskReminderSettings,
  useUpsertTaskReminderSettings,
  useRunTaskRemindersNow,
} from "@/hooks/use-task-reminders";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import {
  isTaskReminderSoundEnabled,
  playTaskReminderSound,
  setTaskReminderSoundEnabled,
} from "@/lib/tasks/reminder-sound";

const LEAD_CHOICES = [
  { value: 0, labelKey: "settings:taskReminders.lead.m0" },
  { value: 15, labelKey: "settings:taskReminders.lead.m15" },
  { value: 30, labelKey: "settings:taskReminders.lead.m30" },
  { value: 60, labelKey: "settings:taskReminders.lead.m60" },
  { value: 240, labelKey: "settings:taskReminders.lead.m240" },
  { value: 1440, labelKey: "settings:taskReminders.lead.m1440" },
  { value: 2880, labelKey: "settings:taskReminders.lead.m2880" },
  { value: 10080, labelKey: "settings:taskReminders.lead.m10080" },
] as const;

export function TaskRemindersPanel() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: settings, isLoading } = useTaskReminderSettings();
  const upsert = useUpsertTaskReminderSettings();
  const runNow = useRunTaskRemindersNow();

  const [enabled, setEnabled] = useState(true);
  const [inapp, setInapp] = useState(true);
  const [email, setEmail] = useState(false);
  const [sound, setSound] = useState(false);
  const [notifyOverdue, setNotifyOverdue] = useState(true);
  const [overdueRepeat, setOverdueRepeat] = useState(0);
  const [leadMinutes, setLeadMinutes] = useState<number[]>([1440, 60, 0]);

  useEffect(() => {
    setSound(isTaskReminderSoundEnabled());
  }, []);

  useEffect(() => {
    if (!settings) return;
    setEnabled(!!settings.enabled);
    setInapp(!!settings.inapp_enabled);
    setEmail(!!settings.email_enabled);
    setNotifyOverdue(!!settings.notify_overdue);
    setOverdueRepeat(Number(settings.overdue_repeat_minutes ?? 0));
    setLeadMinutes(Array.isArray(settings.lead_minutes) ? settings.lead_minutes : [1440, 60, 0]);
  }, [settings]);

  const toggleLead = (v: number) => {
    setLeadMinutes((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v].sort((a, b) => b - a),
    );
  };

  const handleSave = async () => {
    try {
      await upsert.mutateAsync({
        enabled,
        lead_minutes: leadMinutes,
        notify_overdue: notifyOverdue,
        overdue_repeat_minutes: overdueRepeat,
        inapp_enabled: inapp,
        email_enabled: email,
      });
      toast.success(t("settings:taskReminders.toasts.saved"));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("settings:taskReminders.toasts.saveError"));
    }
  };

  const handleRunNow = async () => {
    try {
      const res = await runNow.mutateAsync();
      toast.success(
        res.emails_skipped
          ? t("settings:taskReminders.toasts.scanCompleteSkipped", {
              crm: res.tasks_scanned,
              project: res.project_tasks_scanned,
              alerts: res.notifications_created,
              emails: res.emails_sent,
              skipped: res.emails_skipped,
            })
          : t("settings:taskReminders.toasts.scanComplete", {
              crm: res.tasks_scanned,
              project: res.project_tasks_scanned,
              alerts: res.notifications_created,
              emails: res.emails_sent,
            }),
      );
      if (res.errors.length) {
        toast.error(
          t("settings:taskReminders.toasts.deliveryErrors", { count: res.errors.length }),
          {
            description: res.errors[0],
          },
        );
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("settings:taskReminders.toasts.runFailed"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <BellRing className="w-5 h-5 text-primary" /> {t("settings:taskReminders.title")}
          </h2>
          <p className="text-base text-muted-foreground mt-1">
            {t("settings:taskReminders.description")}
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
          {t("settings:taskReminders.runScan")}
        </Button>
      </div>

      <div className="layer-2 p-4 flex items-center justify-between">
        <div>
          <div className="font-semibold text-base">{t("settings:taskReminders.enableTitle")}</div>
          <div className="text-xs text-muted-foreground">
            {t("settings:taskReminders.enableDescription")}
          </div>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} disabled={isLoading} />
      </div>

      <div className="space-y-3">
        <Label className="text-base font-semibold">
          {t("settings:taskReminders.remindMeBeforeDue")}
        </Label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LEAD_CHOICES.map((c) => {
            const on = leadMinutes.includes(c.value);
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
        <p className="text-xs text-muted-foreground">{t("settings:taskReminders.remindHint")}</p>
      </div>

      <div className="space-y-2">
        <Label className="text-base font-semibold">{t("settings:taskReminders.overdueTitle")}</Label>
        <div className="layer-2 p-4 flex items-center justify-between">
          <div>
            <div className="text-base font-semibold">
              {t("settings:taskReminders.notifyOverdueTitle")}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("settings:taskReminders.notifyOverdueDescription")}
            </div>
          </div>
          <Switch checked={notifyOverdue} onCheckedChange={setNotifyOverdue} disabled={!enabled} />
        </div>
        <div className="layer-2 p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-base font-semibold">
              {t("settings:taskReminders.repeatEveryTitle")}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("settings:taskReminders.repeatEveryDescription")}
            </div>
          </div>
          <Input
            type="number"
            min={0}
            max={20160}
            step={15}
            value={overdueRepeat}
            onChange={(e) => setOverdueRepeat(Math.max(0, Number(e.target.value) || 0))}
            disabled={!enabled || !notifyOverdue}
            className="w-28"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-base font-semibold">
          {t("settings:taskReminders.deliveryChannels")}
        </Label>
        <div className="layer-2 p-4 flex items-center justify-between">
          <div>
            <div className="text-base font-semibold">{t("settings:taskReminders.inAppTitle")}</div>
            <div className="text-xs text-muted-foreground">
              {t("settings:taskReminders.inAppDescription")}
            </div>
          </div>
          <Switch checked={inapp} onCheckedChange={setInapp} disabled={!enabled} />
        </div>
        <div className="layer-2 p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-base font-semibold">{t("settings:taskReminders.emailTitle")}</div>
            <div className="text-xs text-muted-foreground">
              {t("settings:taskReminders.emailDescription")}
            </div>
            {settings?.email_available === false && (
              <div className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                {t("settings:taskReminders.emailUnavailableNotice")}
              </div>
            )}
          </div>
          <Switch
            checked={email}
            onCheckedChange={setEmail}
            disabled={!enabled || isLoading || settings?.email_available === false}
            aria-label={t("settings:taskReminders.emailAria")}
          />
        </div>
        <div className="layer-2 p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-base font-semibold">{t("settings:taskReminders.soundTitle")}</div>
            <div className="text-xs text-muted-foreground">
              {t("settings:taskReminders.soundDescription")}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => playTaskReminderSound(true)}
            >
              {t("settings:taskReminders.preview")}
            </Button>
            <Switch
              checked={sound}
              onCheckedChange={(value) => {
                setSound(value);
                setTaskReminderSoundEnabled(value);
              }}
              disabled={!enabled || !inapp}
              aria-label={t("settings:taskReminders.soundAria")}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          <Trans
            t={t}
            i18nKey="settings:taskReminders.soundsLinkHint"
            components={{
              soundsLink: (
                <Link
                  to="/settings/sounds"
                  className="text-primary underline-offset-2 hover:underline"
                />
              ),
            }}
          />
        </p>
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={upsert.isPending || isLoading}>
          {upsert.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {t("common:actions.saveChanges")}
        </Button>
      </div>
    </div>
  );
}

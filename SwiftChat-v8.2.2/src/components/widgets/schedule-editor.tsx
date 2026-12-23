import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DatePicker, fromDateString, toDateString } from "@/shared/components/date-picker";
import { TimePicker } from "@/shared/components/time-picker";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { RichTextarea } from "@/shared/components/rich-textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, X, CalendarClock, Clock, CalendarX } from "lucide-react";
import { DAY_LABELS, evaluateSchedule, type WidgetSchedule } from "@/lib/widgets/schedule";
import { TimezoneSelect } from "./timezone-select";
import { useTranslation } from "react-i18next";

interface Props {
  schedule: WidgetSchedule;
  onChange: (next: WidgetSchedule) => void;
}

export function WidgetScheduleEditor({ schedule, onChange }: Props) {
  const { t: tx } = useTranslation("helpdesk");
  const [blackoutInput, setBlackoutInput] = useState<Date | undefined>(undefined);
  const set = <K extends keyof WidgetSchedule>(k: K, v: WidgetSchedule[K]) =>
    onChange({ ...schedule, [k]: v });

  const evaluation = useMemo(() => evaluateSchedule(schedule), [schedule]);

  const setWindow = (day: number, idx: number, field: "from" | "to", val: string) => {
    const key = String(day);
    const windows = [...(schedule.weeklyHours[key] ?? [])];
    windows[idx] = { ...windows[idx], [field]: val };
    onChange({ ...schedule, weeklyHours: { ...schedule.weeklyHours, [key]: windows } });
  };
  const addWindow = (day: number) => {
    const key = String(day);
    onChange({
      ...schedule,
      weeklyHours: {
        ...schedule.weeklyHours,
        [key]: [...(schedule.weeklyHours[key] ?? []), { from: "09:00", to: "17:00" }],
      },
    });
  };
  const removeWindow = (day: number, idx: number) => {
    const key = String(day);
    onChange({
      ...schedule,
      weeklyHours: {
        ...schedule.weeklyHours,
        [key]: (schedule.weeklyHours[key] ?? []).filter((_, i) => i !== idx),
      },
    });
  };
  const copyMondayToWeekdays = () => {
    const monday = schedule.weeklyHours["1"] ?? [];
    onChange({
      ...schedule,
      weeklyHours: {
        ...schedule.weeklyHours,
        "2": [...monday],
        "3": [...monday],
        "4": [...monday],
        "5": [...monday],
      },
    });
  };
  const addBlackout = () => {
    const next = toDateString(blackoutInput);
    if (!next || schedule.blackoutDates.includes(next)) return;
    onChange({ ...schedule, blackoutDates: [...schedule.blackoutDates, next].sort() });
    setBlackoutInput(undefined);
  };

  return (
    <div className="grid gap-6">
      <Card className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-bold text-xl flex items-center gap-2">
              <CalendarClock className="size-5" /> {tx("widgetScheduleEditor.schedule")}
            </h3>
            <p className="mt-1 text-muted-foreground text-base">
              {tx("widgetScheduleEditor.automaticallyActivateTheWidgetWithin")}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant={evaluation.active ? "default" : "secondary"}>
              {evaluation.active ? "In window now" : "Offline now"}
            </Badge>
            <Switch
              checked={schedule.enabled}
              onCheckedChange={(v) => set("enabled", v)}
              aria-label={tx("widgetScheduleEditor.enableSchedule")}
            />
          </div>
        </div>

        <div className={schedule.enabled ? "" : "pointer-events-none opacity-60"}>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>{tx("widgetScheduleEditor.timezone")}</Label>
              <TimezoneSelect value={schedule.timezone} onChange={(v) => set("timezone", v)} />
            </div>
            <div className="space-y-1.5">
              <Label>{tx("widgetScheduleEditor.activeFromOptional")}</Label>
              <DatePicker
                value={fromDateString(schedule.activeFrom)}
                onChange={(d) => set("activeFrom", toDateString(d) || null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{tx("widgetScheduleEditor.activeUntilOptional")}</Label>
              <DatePicker
                value={fromDateString(schedule.activeUntil)}
                onChange={(d) => set("activeUntil", toDateString(d) || null)}
              />
            </div>
          </div>
        </div>
      </Card>

      <Card className={"p-6 " + (schedule.enabled ? "" : "pointer-events-none opacity-60")}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-xl flex items-center gap-2">
              <Clock className="size-5" /> {tx("widgetScheduleEditor.weeklyHours")}
            </h3>
            <p className="text-muted-foreground text-base">
              {tx("widgetScheduleEditor.timesAreInterpretedInThe")}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={copyMondayToWeekdays}>
            {tx("widgetScheduleEditor.copyMondayToTueFri")}
          </Button>
        </div>
        <div className="mt-4 grid gap-3">
          {DAY_LABELS.map((label, day) => {
            const windows = schedule.weeklyHours[String(day)] ?? [];
            return (
              <div
                key={day}
                className="flex items-start gap-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-1)] px-3.5 py-3"
              >
                <div className="w-28 shrink-0">
                  <p className="font-semibold text-base">{label}</p>
                  <p className="text-muted-foreground text-xs">
                    {windows.length === 0
                      ? "Closed"
                      : `${windows.length} window${windows.length === 1 ? "" : "s"}`}
                  </p>
                </div>
                <div className="flex-1 grid gap-2">
                  {windows.map((w, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <TimePicker
                        value={w.from}
                        onChange={(t) => setWindow(day, i, "from", t ?? w.from)}
                        clearable={false}
                        className="w-28"
                      />
                      <span className="text-muted-foreground text-xs">
                        {tx("widgetScheduleEditor.to")}
                      </span>
                      <TimePicker
                        value={w.to}
                        onChange={(t) => setWindow(day, i, "to", t ?? w.to)}
                        clearable={false}
                        className="w-28"
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={tx("widgetScheduleEditor.removeWindow")}
                        onClick={() => removeWindow(day, i)}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() => addWindow(day)}
                  >
                    <Plus className="mr-2 size-4" /> {tx("widgetScheduleEditor.addWindow")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className={"p-6 " + (schedule.enabled ? "" : "pointer-events-none opacity-60")}>
        <h3 className="font-bold text-xl flex items-center gap-2">
          <CalendarX className="size-5" /> {tx("widgetScheduleEditor.blackoutDates")}
        </h3>
        <p className="text-muted-foreground text-base">
          {tx("widgetScheduleEditor.forceTheWidgetOfflineOn")}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <DatePicker
            value={blackoutInput}
            onChange={setBlackoutInput}
            clearable={false}
            className="w-56"
          />
          <Button variant="outline" onClick={addBlackout} disabled={!blackoutInput}>
            <Plus className="mr-2 size-4" /> {tx("widgetScheduleEditor.addDate")}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {schedule.blackoutDates.length === 0 && (
            <p className="text-muted-foreground text-base">
              {tx("widgetScheduleEditor.noBlackoutDates")}
            </p>
          )}
          {schedule.blackoutDates.map((d) => (
            <Badge key={d} variant="secondary" className="gap-1">
              {d}
              <button
                aria-label={`Remove ${d}`}
                onClick={() =>
                  set(
                    "blackoutDates",
                    schedule.blackoutDates.filter((x) => x !== d),
                  )
                }
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      </Card>

      <Card className={"p-6 " + (schedule.enabled ? "" : "pointer-events-none opacity-60")}>
        <h3 className="font-bold text-xl">{tx("widgetScheduleEditor.offlineBehavior")}</h3>
        <p className="text-muted-foreground text-base">
          {tx("widgetScheduleEditor.whatHappensWhenTheWidget")}
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{tx("widgetScheduleEditor.whenOffline")}</Label>
            <Select
              value={schedule.offlineBehavior}
              onValueChange={(v) => set("offlineBehavior", v as WidgetSchedule["offlineBehavior"])}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="show_offline">
                  {tx("widgetScheduleEditor.showWidgetWithOfflineMessage")}
                </SelectItem>
                <SelectItem value="hide">
                  {tx("widgetScheduleEditor.hideWidgetCompletely")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label>{tx("widgetScheduleEditor.offlineMessage")}</Label>
            <RichTextarea
              rows={3}
              value={schedule.offlineMessage}
              onChange={(v) => set("offlineMessage", v)}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}

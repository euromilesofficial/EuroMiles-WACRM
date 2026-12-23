import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import type {
  SalesActivity,
  ActivityType,
  ActivityStatus,
  ActivityPriority,
  EntityType,
  RecurrenceRule,
} from "@/hooks/use-sales-activities";
import {
  useCreateActivity,
  useUpdateActivity,
  ACTIVITY_TYPE_META,
} from "@/hooks/use-sales-activities";
import {
  DatePicker,
  DateTimePicker,
  toLocalDateTimeString,
  fromLocalDateTimeString,
} from "@/shared/components";
import { format as fmtDate, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  activity?: SalesActivity | null;
  defaults?: Partial<SalesActivity>;
};

const TYPES: ActivityType[] = [
  "call",
  "meeting",
  "task",
  "email",
  "whatsapp",
  "demo",
  "follow_up",
  "note",
];
const STATUSES: ActivityStatus[] = ["planned", "in_progress", "completed", "cancelled", "no_show"];
const PRIORITIES: ActivityPriority[] = ["low", "normal", "high", "urgent"];
const ENTITIES: EntityType[] = ["contact", "company", "lead", "deal", "customer"];

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}

export function ActivityFormDialog({ open, onOpenChange, activity, defaults }: Props) {
  const { t: tx } = useTranslation("features");
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const isEdit = !!activity;

  const [type, setType] = useState<ActivityType>("task");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [status, setStatus] = useState<ActivityStatus>("planned");
  const [priority, setPriority] = useState<ActivityPriority>("normal");
  const [entityType, setEntityType] = useState<EntityType | "none">("none");
  const [entityId, setEntityId] = useState("");
  const [reminderAt, setReminderAt] = useState("");
  const [notes, setNotes] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [recFreq, setRecFreq] = useState<RecurrenceRule["freq"]>("weekly");
  const [recInterval, setRecInterval] = useState(1);
  const [recUntil, setRecUntil] = useState("");

  useEffect(() => {
    if (!open) return;
    const src = activity ?? defaults ?? {};
    setType(src.type ?? "task");
    setTitle(src.title ?? "");
    setDescription(src.description ?? "");
    setLocation(src.location ?? "");
    setMeetingUrl(src.meeting_url ?? "");
    setStartAt(toLocalInput(src.start_at));
    setEndAt(toLocalInput(src.end_at));
    setAllDay(src.all_day ?? false);
    setStatus(src.status ?? "planned");
    setPriority(src.priority ?? "normal");
    setEntityType((src.entity_type as EntityType) ?? "none");
    setEntityId(src.entity_id ?? "");
    setReminderAt(toLocalInput(src.reminder_at));
    setNotes(src.notes ?? "");
    const rec = src.recurrence as RecurrenceRule | null | undefined;
    setRecurring(!!rec);
    setRecFreq(rec?.freq ?? "weekly");
    setRecInterval(rec?.interval ?? 1);
    setRecUntil(rec?.until ? rec.until.slice(0, 10) : "");
  }, [open, activity, defaults]);

  const submit = async () => {
    if (!title.trim()) {
      toast.error(tx("activityFormDialog.toastTitleIsRequired"));
      return;
    }
    const payload: Partial<SalesActivity> = {
      type,
      title: title.trim(),
      description: description || null,
      location: location || null,
      meeting_url: meetingUrl || null,
      start_at: fromLocalInput(startAt),
      end_at: fromLocalInput(endAt),
      all_day: allDay,
      status,
      priority,
      entity_type: entityType === "none" ? null : entityType,
      entity_id: entityId || null,
      reminder_at: fromLocalInput(reminderAt),
      notes: notes || null,
      recurrence: recurring
        ? {
            freq: recFreq,
            interval: Math.max(1, recInterval),
            until: recUntil ? new Date(recUntil).toISOString() : null,
          }
        : null,
    };
    try {
      if (isEdit && activity) {
        await update.mutateAsync({ id: activity.id, patch: payload });
        toast.success(tx("activityFormDialog.toastActivityUpdated"));
      } else {
        await create.mutateAsync(payload);
        toast.success(tx("activityFormDialog.toastActivityCreated"));
      }
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit activity" : "New activity"}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="details" className="mt-2">
          <TabsList>
            <TabsTrigger value="details">{tx("activityFormDialog.details")}</TabsTrigger>
            <TabsTrigger value="schedule">{tx("activityFormDialog.schedule")}</TabsTrigger>
            <TabsTrigger value="link">{tx("activityFormDialog.linkNotes")}</TabsTrigger>
          </TabsList>
          <TabsContent value="details" className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{tx("activityFormDialog.type")}</Label>
                <Select value={type} onValueChange={(v) => setType(v as ActivityType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ACTIVITY_TYPE_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{tx("activityFormDialog.priority")}</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as ActivityPriority)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>{tx("activityFormDialog.title")}</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tx("activityFormDialog.eGDiscoveryCallWith")}
                autoFocus
              />
            </div>
            <div>
              <Label>{tx("activityFormDialog.description")}</Label>
              <RichTextarea value={description} onChange={(v) => setDescription(v)} rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{tx("activityFormDialog.location")}</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={tx("activityFormDialog.officePhoneAddress")}
                />
              </div>
              <div>
                <Label>{tx("activityFormDialog.meetingUrl")}</Label>
                <Input
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet"
                />
              </div>
            </div>
            <div>
              <Label>{tx("activityFormDialog.status")}</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ActivityStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </TabsContent>
          <TabsContent value="schedule" className="space-y-4">
            <div className="flex items-center justify-between rounded-control border p-3">
              <div>
                <Label className="mb-0">{tx("activityFormDialog.allDay")}</Label>
                <p className="text-xs text-muted-foreground">
                  {tx("activityFormDialog.spansTheWholeDayNo")}
                </p>
              </div>
              <Switch checked={allDay} onCheckedChange={setAllDay} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{tx("activityFormDialog.startsAt")}</Label>
                <DateTimePicker
                  value={fromLocalDateTimeString(startAt)}
                  onChange={(d) => setStartAt(toLocalDateTimeString(d))}
                />
              </div>
              <div>
                <Label>{tx("activityFormDialog.endsAt")}</Label>
                <DateTimePicker
                  value={fromLocalDateTimeString(endAt)}
                  onChange={(d) => setEndAt(toLocalDateTimeString(d))}
                />
              </div>
            </div>
            <div>
              <Label>{tx("activityFormDialog.reminder")}</Label>
              <DateTimePicker
                value={fromLocalDateTimeString(reminderAt)}
                onChange={(d) => setReminderAt(toLocalDateTimeString(d))}
              />
            </div>
            <div className="layer-2 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="mb-0">{tx("activityFormDialog.recurring")}</Label>
                <Switch checked={recurring} onCheckedChange={setRecurring} />
              </div>
              {recurring && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>{tx("activityFormDialog.frequency")}</Label>
                    <Select
                      value={recFreq}
                      onValueChange={(v) => setRecFreq(v as RecurrenceRule["freq"])}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">{tx("activityFormDialog.daily")}</SelectItem>
                        <SelectItem value="weekly">{tx("activityFormDialog.weekly")}</SelectItem>
                        <SelectItem value="monthly">{tx("activityFormDialog.monthly")}</SelectItem>
                        <SelectItem value="yearly">{tx("activityFormDialog.yearly")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{tx("activityFormDialog.every")}</Label>
                    <Input
                      type="number"
                      min={1}
                      value={recInterval}
                      onChange={(e) => setRecInterval(Number(e.target.value) || 1)}
                    />
                  </div>
                  <div>
                    <Label>{tx("activityFormDialog.until")}</Label>
                    <DatePicker
                      value={recUntil ? parseISO(recUntil) : undefined}
                      onChange={(d) => setRecUntil(d ? fmtDate(d, "yyyy-MM-dd") : "")}
                    />
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value="link" className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{tx("activityFormDialog.linkedTo")}</Label>
                <Select
                  value={entityType}
                  onValueChange={(v) => setEntityType(v as EntityType | "none")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{tx("activityFormDialog.nothing")}</SelectItem>
                    {ENTITIES.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{tx("activityFormDialog.recordId")}</Label>
                <Input
                  value={entityId}
                  onChange={(e) => setEntityId(e.target.value)}
                  placeholder={tx("activityFormDialog.uuid")}
                  disabled={entityType === "none"}
                />
              </div>
            </div>
            <div>
              <Label>{tx("activityFormDialog.internalNotes")}</Label>
              <RichTextarea value={notes} onChange={(v) => setNotes(v)} rows={5} />
            </div>
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tx("activityFormDialog.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending}>
            {isEdit ? "Save changes" : "Create activity"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

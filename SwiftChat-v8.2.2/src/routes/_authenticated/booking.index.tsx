import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listEventTypes,
  saveEventType,
  deleteEventType,
  listSchedules,
  saveSchedule,
  listAppointments,
  cancelAppointment,
  markNoShow,
  markAppointmentPaid,
  startAppointmentTranslatedCall,
  rescheduleAppointment,
  bookingStats,
} from "@/lib/booking/booking.functions";
import { extractAppointmentPaymentState, formatBookingMoney } from "@/lib/booking/payment";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Input } from "@/components/ui/input";
import {
  DateTimePicker,
  TimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { Label } from "@/components/ui/label";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Calendar as CalendarIcon,
  Clock,
  Users,
  Copy,
  Trash2,
  ExternalLink,
  BarChart3,
  LinkIcon,
  Ban,
  CheckCircle2,
  RotateCcw,
  Loader2,
  Search,
  Video,
  CreditCard,
  MessageCircle,
  Phone,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { formatDistanceToNow } from "date-fns";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { AppointmentTypesManager } from "@/components/app/booking/appointment-types-manager";
import { CalendarManager } from "@/components/app/booking/calendar-manager";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/booking/")({
  head: () => ({
    meta: [
      { title: "Appointments" },
      {
        name: "description",
        content:
          "Create meeting types, publish booking pages, manage availability and view all upcoming appointments.",
      },
    ],
  }),
  component: BookingPage,
});

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function BookingPage() {
  const { t } = useTranslation("booking");
  const fmtZoned = useZonedDateFormatter();
  const loc = useLocation();
  const search = (loc.search as { tab?: string } | undefined)?.tab ?? "appointments";
  const [tab, setTab] = useState<string>(search);
  const [status, setStatus] = useState<string>("all");
  return (
    <>
      <AppTopbar
        title={t("bookingPage.appointments")}
        subtitle={t("bookingPage.meetingTypesAvailabilityCalendarBook")}
        actions={
          <ActionBar
            primary={[
              <Link key="analytics" to="/booking/analytics">
                <Button variant="outline" size="sm">
                  <BarChart3 className="h-4 w-4" /> {t("bookingPage.analytics")}
                </Button>
              </Link>,
              <Link key="readiness" to="/booking/readiness">
                <Button variant="outline" size="sm">
                  <CheckCircle2 className="h-4 w-4" /> {t("bookingPage.readiness")}
                </Button>
              </Link>,
            ]}
            overflow={[
              <DropdownMenuItem key="ai" asChild>
                <Link to="/booking/ai-assistant">
                  <LinkIcon className="h-4 w-4" /> {t("bookingPage.aiScheduling")}
                </Link>
              </DropdownMenuItem>,
              <DropdownMenuItem key="calendars" asChild>
                <Link to="/booking/calendar-integrations">
                  <LinkIcon className="h-4 w-4" /> {t("bookingPage.calendars")}
                </Link>
              </DropdownMenuItem>,
              <DropdownMenuItem key="meetings" asChild>
                <Link to="/booking/meeting-integrations">
                  <LinkIcon className="h-4 w-4" /> {t("bookingPage.meetings")}
                </Link>
              </DropdownMenuItem>,
              <DropdownMenuItem key="notifications" asChild>
                <Link to="/booking/notifications">
                  <LinkIcon className="h-4 w-4" /> {t("bookingPage.notifications")}
                </Link>
              </DropdownMenuItem>,
            ]}
          />
        }
      />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="appointments">
                <CalendarIcon className="h-4 w-4 mr-2" />
                {t("bookingPage.appointments")}
              </TabsTrigger>
              <TabsTrigger value="event-types">
                <LinkIcon className="h-4 w-4 mr-2" />
                {t("bookingPage.appointmentTypes")}
              </TabsTrigger>
              <TabsTrigger value="availability">
                <Clock className="h-4 w-4 mr-2" />
                {t("bookingPage.availability")}
              </TabsTrigger>
              <TabsTrigger value="calendar">
                <CalendarIcon className="h-4 w-4 mr-2" />
                {t("bookingPage.calendar")}
              </TabsTrigger>
              <TabsTrigger value="overview">
                <BarChart3 className="h-4 w-4 mr-2" />
                {t("bookingPage.overview")}
              </TabsTrigger>
            </TabsList>
            {tab === "appointments" && (
              <div className="flex items-center gap-2 shrink-0">
                <Label className="uppercase text-[11px] text-muted-foreground">
                  {t("appointmentsTab.status")}
                </Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="h-9 w-auto rounded-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="all">{t("appointmentsTab.all")}</SelectItem>
                    <SelectItem value="confirmed">{t("appointmentsTab.confirmed")}</SelectItem>
                    <SelectItem value="pending">{t("appointmentsTab.pending")}</SelectItem>
                    <SelectItem value="cancelled">{t("appointmentsTab.toastCancelled")}</SelectItem>
                    <SelectItem value="completed">{t("appointmentsTab.completed")}</SelectItem>
                    <SelectItem value="no_show">{t("appointmentsTab.noShow")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <TabsContent value="appointments">
            <AppointmentsTab status={status} />
          </TabsContent>
          <TabsContent value="event-types">
            <AppointmentTypesManager />
          </TabsContent>
          <TabsContent value="availability">
            <AvailabilityTab />
          </TabsContent>
          <TabsContent value="calendar">
            <CalendarManager />
          </TabsContent>
          <TabsContent value="overview">
            <OverviewTab />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

/* ---------------- Overview ---------------- */

function OverviewTab() {
  const { t } = useTranslation("booking");
  const fmtZoned = useZonedDateFormatter();
  const stats = useServerFn(bookingStats);
  const list = useServerFn(listAppointments);
  const {
    data: s,
    error: statsError,
    refetch: refetchStats,
    isFetching,
  } = useQuery({
    queryKey: ["booking-stats"],
    queryFn: () => stats(),
    retry: false,
  });
  const { data: upcoming } = useQuery({
    queryKey: ["booking-upcoming"],
    queryFn: () => list({ data: { from: new Date().toISOString(), status: "confirmed" } }),
    retry: false,
  });

  const cards = [
    { label: "Upcoming", value: s?.upcoming ?? "—", icon: CalendarIcon },
    { label: "This week", value: s?.thisWeek ?? "—", icon: Users },
    { label: "No-show rate (30d)", value: s ? `${s.noShowRatePct}%` : "—", icon: Ban },
    { label: "Bookings (30d)", value: s?.total30d ?? "—", icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      {statsError && (
        <Card className="border-destructive/40">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-base">
              <div className="font-medium text-destructive">
                {t("overviewTab.couldnTLoadBookingStats")}
              </div>
              <div className="text-muted-foreground">{(statsError as Error).message}</div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetchStats()}
              disabled={isFetching}
            >
              {isFetching ? "Retrying" : "Retry"}
            </Button>
          </CardContent>
        </Card>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <KpiTile
            key={c.label}
            className="p-4"
            label={c.label}
            value={String(c.value)}
            icon={<c.icon />}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("overviewTab.next10Appointments")}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {(upcoming ?? []).slice(0, 10).map((a: any) => (
            <div key={a.id} className="py-3 flex items-center justify-between text-base">
              <div>
                <div className="font-medium">{a.customer_name}</div>
                <div className="text-muted-foreground text-xs">
                  {a.booking_event_types?.name ?? "—"} ·{" "}
                  {fmtZoned(new Date(a.start_at), { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  {a.source_channel}
                </div>
              </div>
              <Badge variant="outline" className="capitalize">
                {a.status}
              </Badge>
            </div>
          ))}
          {(!upcoming || upcoming.length === 0) && (
            <div className="py-8 text-center text-base text-muted-foreground">
              {t("overviewTab.noUpcomingAppointmentsYet")}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Event Types ---------------- */

interface EventTypeRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  duration_minutes: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  min_notice_minutes: number;
  max_advance_days: number;
  location_kind: string;
  color: string | null;
  is_active: boolean;
}

function EventTypesTab() {
  const { t } = useTranslation("booking");
  const listFn = useServerFn(listEventTypes);
  const saveFn = useServerFn(saveEventType);
  const deleteFn = useServerFn(deleteEventType);
  const qc = useQueryClient();

  const { data: rows, isLoading } = useQuery({
    queryKey: ["booking-event-types"],
    queryFn: () => listFn(),
  });
  const [editing, setEditing] = useState<Partial<EventTypeRow> | null>(null);

  const save = useMutation({
    mutationFn: (payload: any) => saveFn({ data: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-event-types"] });
      setEditing(null);
      toast.success(t("eventTypesTab.toastSaved"));
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to save"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-event-types"] });
      toast.success(t("eventTypesTab.toastDeleted"));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-base text-muted-foreground">
          {t("eventTypesTab.publishableMeetingTypesCustomersCan")}
        </p>
        <Button
          size="sm"
          onClick={() =>
            setEditing({
              name: "",
              slug: "",
              duration_minutes: 30,
              buffer_before_minutes: 0,
              buffer_after_minutes: 0,
              min_notice_minutes: 60,
              max_advance_days: 60,
              location_kind: "custom",
              is_active: true,
            })
          }
        >
          <Plus className="h-4 w-4 mr-2" />
          {t("eventTypesTab.newMeetingType")}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-base text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("eventTypesTab.loading")}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {((rows as EventTypeRow[] | undefined) ?? []).map((r) => {
            const url = `${typeof window !== "undefined" ? window.location.origin : ""}/book/${r.slug}`;
            return (
              <Card key={r.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ background: r.color ?? "#075E54" }}
                      />
                      <div>
                        <div className="text-base font-semibold">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {t("eventTypesTab.min", { duration_minutes: r.duration_minutes })}{" "}
                          {r.location_kind.replace("_", " ")}
                        </div>
                      </div>
                    </div>
                    <Badge variant={r.is_active ? "default" : "outline"}>
                      {r.is_active ? "Live" : "Paused"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs bg-[var(--bg-recessed)] bg-card border rounded-[10px] px-2 py-1.5">
                    <LinkIcon className="h-3 w-3 shrink-0" />
                    <span className="truncate flex-1">{url}</span>
                    <button
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        navigator.clipboard.writeText(url);
                        toast.success(t("eventTypesTab.toastLinkCopied"));
                      }}
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <Link to="/book/$slug" params={{ slug: r.slug }} target="_blank">
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                      {t("eventTypesTab.edit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (await confirmDialog("Delete this meeting type?")) remove.mutate(r.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {rows && rows.length === 0 && (
            <Card className="md:col-span-2">
              <CardContent className="p-8 text-center text-base text-muted-foreground">
                {t("eventTypesTab.noMeetingTypesYetCreate")}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit meeting type" : "New meeting type"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <Label>{t("eventTypesTab.name")}</Label>
                  <Input
                    value={editing.name ?? ""}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("eventTypesTab.urlSlug")}</Label>
                  <Input
                    value={editing.slug ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <Label>{t("eventTypesTab.description")}</Label>
                <RichTextarea
                  rows={2}
                  value={editing.description ?? ""}
                  onChange={(v) => setEditing({ ...editing, description: v })}
                />
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <div>
                  <Label>{t("eventTypesTab.durationMin")}</Label>
                  <Input
                    type="number"
                    min={5}
                    value={editing.duration_minutes ?? 30}
                    onChange={(e) =>
                      setEditing({ ...editing, duration_minutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>{t("eventTypesTab.bufferBefore")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.buffer_before_minutes ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, buffer_before_minutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>{t("eventTypesTab.bufferAfter")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.buffer_after_minutes ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, buffer_after_minutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>{t("eventTypesTab.minNoticeMin")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.min_notice_minutes ?? 60}
                    onChange={(e) =>
                      setEditing({ ...editing, min_notice_minutes: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <Label>{t("eventTypesTab.maxAdvanceDays")}</Label>
                  <Input
                    type="number"
                    min={1}
                    value={editing.max_advance_days ?? 60}
                    onChange={(e) =>
                      setEditing({ ...editing, max_advance_days: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>{t("eventTypesTab.location")}</Label>
                  <Select
                    value={editing.location_kind ?? "custom"}
                    onValueChange={(v) => setEditing({ ...editing, location_kind: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_person">{t("eventTypesTab.inPerson")}</SelectItem>
                      <SelectItem value="zoom">{t("eventTypesTab.zoom")}</SelectItem>
                      <SelectItem value="google_meet">{t("eventTypesTab.googleMeet")}</SelectItem>
                      <SelectItem value="phone">{t("eventTypesTab.phone")}</SelectItem>
                      <SelectItem value="whatsapp">WhatsApp</SelectItem>
                      <SelectItem value="custom">{t("eventTypesTab.custom")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("eventTypesTab.color")}</Label>
                  <ColorPicker
                    value={editing.color ?? "#075E54"}
                    onChange={(color) => setEditing({ ...editing, color })}
                    allowOpacity={false}
                    clearable={false}
                    ariaLabel={t("eventTypesTab.color")}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  checked={editing.is_active ?? true}
                  onCheckedChange={(v) => setEditing({ ...editing, is_active: v })}
                />
                <Label>{t("eventTypesTab.activeAcceptingBookings")}</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              {t("eventTypesTab.cancel")}
            </Button>
            <Button
              disabled={save.isPending}
              onClick={() =>
                save.mutate({
                  id: editing?.id,
                  name: editing?.name,
                  slug: editing?.slug,
                  description: editing?.description ?? null,
                  duration_minutes: editing?.duration_minutes,
                  buffer_before_minutes: editing?.buffer_before_minutes,
                  buffer_after_minutes: editing?.buffer_after_minutes,
                  min_notice_minutes: editing?.min_notice_minutes,
                  max_advance_days: editing?.max_advance_days,
                  location_kind: editing?.location_kind,
                  location_details: {},
                  questions: [],
                  color: editing?.color,
                  is_active: editing?.is_active,
                })
              }
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {t("eventTypesTab.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------- Availability ---------------- */

function AvailabilityTab() {
  const { t } = useTranslation("booking");
  const listFn = useServerFn(listSchedules);
  const saveFn = useServerFn(saveSchedule);
  const qc = useQueryClient();
  const { data: rows } = useQuery({ queryKey: ["booking-schedules"], queryFn: () => listFn() });
  const first: any = rows?.[0];

  const [tz, setTz] = useState<string>(
    first?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [slots, setSlots] = useState<
    Array<{ day_of_week: number; start_time: string; end_time: string }>
  >(
    first?.booking_availability_slots?.map((s: any) => ({
      day_of_week: s.day_of_week,
      start_time: s.start_time,
      end_time: s.end_time,
    })) ??
      [1, 2, 3, 4, 5].map((d) => ({
        day_of_week: d,
        start_time: "09:00:00",
        end_time: "17:00:00",
      })),
  );

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: { id: first?.id, name: "Working hours", timezone: tz, is_default: true, slots },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-schedules"] });
      toast.success(t("availabilityTab.toastScheduleSaved"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const grid = useMemo(() => {
    const byDay: Record<number, Array<{ start_time: string; end_time: string }>> = {};
    for (let i = 0; i < 7; i++) byDay[i] = [];
    slots.forEach((s) =>
      byDay[s.day_of_week].push({ start_time: s.start_time, end_time: s.end_time }),
    );
    return byDay;
  }, [slots]);

  function updateDay(day: number, idx: number, key: "start_time" | "end_time", value: string) {
    const dayEntries = grid[day];
    const globalIdx = slots.findIndex(
      (s, i) =>
        s.day_of_week === day &&
        slots.slice(0, i + 1).filter((x) => x.day_of_week === day).length === idx + 1,
    );
    if (globalIdx >= 0) {
      const next = [...slots];
      next[globalIdx] = { ...next[globalIdx], [key]: value.length === 5 ? `${value}:00` : value };
      setSlots(next);
    }
    void dayEntries;
  }
  function addRow(day: number) {
    setSlots([...slots, { day_of_week: day, start_time: "09:00:00", end_time: "17:00:00" }]);
  }
  function removeRow(day: number, idx: number) {
    let seen = 0;
    setSlots(
      slots.filter((s) => {
        if (s.day_of_week !== day) return true;
        const keep = seen !== idx;
        seen++;
        return keep;
      }),
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("availabilityTab.weeklySchedule")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <Label>{t("availabilityTab.timezone")}</Label>
              <Input value={tz} onChange={(e) => setTz(e.target.value)} />
            </div>
          </div>
          <div className="divide-y border rounded-control">
            {DAYS.map((label, day) => (
              <div key={day} className="p-3 flex items-start gap-4">
                <div className="w-14 pt-2 text-base font-medium">{label}</div>
                <div className="flex-1 space-y-2">
                  {grid[day].length === 0 && (
                    <div className="text-xs text-muted-foreground">
                      {t("availabilityTab.unavailable")}
                    </div>
                  )}
                  {grid[day].map((r, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <TimePicker
                        className="w-32"
                        value={r.start_time.slice(0, 5)}
                        onChange={(v) => updateDay(day, i, "start_time", v ?? "")}
                      />
                      <span className="text-muted-foreground">→</span>
                      <TimePicker
                        className="w-32"
                        value={r.end_time.slice(0, 5)}
                        onChange={(v) => updateDay(day, i, "end_time", v ?? "")}
                      />
                      <Button size="icon" variant="outline" onClick={() => removeRow(day, i)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => addRow(day)}>
                    <Plus className="h-3 w-3 " />
                    {t("availabilityTab.addHours")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            {t("availabilityTab.saveSchedule")}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Appointments ---------------- */

function AppointmentsTab({ status }: { status: string }) {
  const { t } = useTranslation("booking");
  const fmtZoned = useZonedDateFormatter();
  const listFn = useServerFn(listAppointments);
  const cancelFn = useServerFn(cancelAppointment);
  const noShowFn = useServerFn(markNoShow);
  const markPaidFn = useServerFn(markAppointmentPaid);
  const startCallFn = useServerFn(startAppointmentTranslatedCall);
  const rescheduleFn = useServerFn(rescheduleAppointment);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: rows } = useQuery({
    queryKey: ["booking-appointments", status],
    queryFn: () => listFn({ data: status === "all" ? {} : { status } }),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-appointments"] });
      toast.success(t("appointmentsTab.toastCancelled"));
    },
  });
  const noShow = useMutation({
    mutationFn: (id: string) => noShowFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-appointments"] });
      toast.success(t("appointmentsTab.toastMarkedNoShow"));
    },
  });
  const markPaid = useMutation({
    mutationFn: (id: string) => markPaidFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-appointments"] });
      toast.success("Payment recorded and appointment confirmed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const startCall = useMutation({
    mutationFn: (id: string) => startCallFn({ data: { id } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["booking-appointments"] });
      void navigate({ to: "/inbox", search: { startCall: res.conversationId } });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [rescheduling, setRescheduling] = useState<any | null>(null);
  const [newStart, setNewStart] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  const doReschedule = useMutation({
    mutationFn: () => {
      const start = new Date(newStart);
      const durMin =
        (new Date(rescheduling.end_at).getTime() - new Date(rescheduling.start_at).getTime()) /
        60_000;
      const end = new Date(start.getTime() + durMin * 60_000);
      return rescheduleFn({
        data: { id: rescheduling.id, start_at: start.toISOString(), end_at: end.toISOString() },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-appointments"] });
      setRescheduling(null);
      toast.success(t("appointmentsTab.toastRescheduled"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (rows ?? []) as Array<{
      id: string;
      customer_name: string;
      customer_email?: string | null;
      contact_id?: string | null;
      start_at: string;
      end_at: string;
      status: string;
      source_channel?: string | null;
      join_url?: string | null;
      manage_token?: string | null;
      customer_phone?: string | null;
      location_kind?: string | null;
      location_details?: Record<string, unknown> | null;
      booking_event_types?: {
        name?: string | null;
        price?: number | string | null;
        currency?: string | null;
      } | null;
    }>;
    if (!q) return list;
    return list.filter(
      (a) =>
        String(a.customer_name ?? "")
          .toLowerCase()
          .includes(q) ||
        String(a.customer_email ?? "")
          .toLowerCase()
          .includes(q) ||
        String(a.booking_event_types?.name ?? "")
          .toLowerCase()
          .includes(q),
    );
  }, [rows, query]);

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search appointments by name, email, or type..."
          className="h-9 pl-9 rounded-full"
        />
      </div>
      <Card>
        <CardContent className="p-0 divide-y">
          {filteredRows.map((a) => {
            const payState = extractAppointmentPaymentState(a, a.booking_event_types);
            return (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3 text-base">
                <div className="min-w-0 flex-1">
                  {a.contact_id ? (
                    <Link
                      to="/contacts/$contactId"
                      params={{ contactId: a.contact_id }}
                      className="font-medium truncate hover:underline inline-block max-w-full"
                    >
                      {a.customer_name}
                    </Link>
                  ) : (
                    <div className="font-medium truncate">{a.customer_name}</div>
                  )}
                  <div className="text-xs text-muted-foreground truncate">
                    {a.booking_event_types?.name ?? "—"} ·{" "}
                    {fmtZoned(new Date(a.start_at), { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {a.source_channel}
                    {a.customer_email && ` · ${a.customer_email}`}
                    {a.customer_phone && ` · ${a.customer_phone}`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {payState?.required && (
                    <Badge
                      variant={payState.status === "paid" ? "default" : "secondary"}
                      className="tabular-nums"
                    >
                      {payState.status === "paid"
                        ? `Paid ${formatBookingMoney(payState.amount, payState.currency)}`
                        : `Unpaid ${formatBookingMoney(payState.amount, payState.currency)}`}
                    </Badge>
                  )}
                  <Badge variant="outline" className="capitalize">
                    {a.status}
                  </Badge>
                  {payState?.required && payState.status !== "paid" && a.status !== "cancelled" && (
                    <>
                      {payState.payment_url && (
                        <Button
                          size="iconSM"
                          variant="ghost"
                          title="Copy payment link"
                          aria-label="Copy payment link"
                          onClick={() => {
                            const url = payState.payment_url!.startsWith("/")
                              ? `${window.location.origin}${payState.payment_url}`
                              : payState.payment_url!;
                            navigator.clipboard.writeText(url);
                            toast.success("Payment link copied");
                          }}
                        >
                          <CreditCard className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        size="iconSM"
                        variant="ghost"
                        title="Mark paid & confirm"
                        aria-label="Mark paid & confirm"
                        onClick={() => markPaid.mutate(a.id)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  {(() => {
                    const hostStartUrl =
                      a.location_details &&
                      typeof a.location_details.host_url === "string" &&
                      a.location_details.host_url
                        ? a.location_details.host_url
                        : a.join_url;
                    const cleanPhone = String(a.customer_phone ?? "").replace(/\D/g, "");
                    return (
                      <>
                        {hostStartUrl && (
                          <Button
                            asChild
                            size="iconSM"
                            variant="ghost"
                            title="Start / Join meeting"
                          >
                            <a
                              href={hostStartUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Start / Join meeting"
                            >
                              <Video className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                        {a.join_url && (
                          <Button
                            size="iconSM"
                            variant="ghost"
                            title="Copy meeting join link"
                            aria-label="Copy meeting join link"
                            onClick={() => {
                              navigator.clipboard.writeText(a.join_url!);
                              toast.success("Meeting link copied");
                            }}
                          >
                            <Share2 className="h-4 w-4" />
                          </Button>
                        )}
                        {cleanPhone && (
                          <Button
                            asChild
                            size="iconSM"
                            variant="ghost"
                            title="Message attendee on WhatsApp"
                          >
                            <a
                              href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                                `Hi ${a.customer_name}, here is your meeting link: ${a.join_url ?? `${window.location.origin}/book/manage/${a.manage_token ?? ""}`}`,
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Message attendee on WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                        <Button
                          size="iconSM"
                          variant="ghost"
                          title="Start translated call in Inbox"
                          aria-label="Start translated call in Inbox"
                          disabled={startCall.isPending && startCall.variables === a.id}
                          onClick={() => startCall.mutate(a.id)}
                        >
                          {startCall.isPending && startCall.variables === a.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Phone className="h-4 w-4" />
                          )}
                        </Button>
                      </>
                    );
                  })()}
                  {a.manage_token && (
                    <Button
                      size="iconSM"
                      variant="ghost"
                      title="Copy self-service link"
                      aria-label="Copy self-service link"
                      onClick={() => {
                        const manageUrl = `${window.location.origin}/book/manage/${a.manage_token}`;
                        navigator.clipboard.writeText(manageUrl);
                        toast.success("Self-service link copied");
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                  {["confirmed", "pending"].includes(a.status) && (
                    <>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        title={t("appointmentsTab.reschedule")}
                        aria-label={t("appointmentsTab.reschedule")}
                        onClick={() => {
                          setRescheduling(a);
                          setNewStart(toLocalDateTimeString(new Date(a.start_at)));
                        }}
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        onClick={() => noShow.mutate(a.id)}
                        title={t("appointmentsTab.markNoShow")}
                        aria-label={t("appointmentsTab.markNoShow")}
                      >
                        <Ban className="h-4 w-4" />
                      </Button>
                      <Button
                        size="iconSM"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive"
                        title={t("appointmentsTab.cancel")}
                        aria-label={t("appointmentsTab.cancel")}
                        onClick={async () => {
                          if (await confirmDialog(`Cancel appointment with ${a.customer_name}?`)) {
                            cancel.mutate(a.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filteredRows.length === 0 && (
            <div className="p-8 text-center text-base text-muted-foreground">
              {t("appointmentsTab.noAppointmentsInThisView")}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!rescheduling} onOpenChange={(o) => !o && setRescheduling(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("appointmentsTab.rescheduleAppointment")}</DialogTitle>
          </DialogHeader>
          {rescheduling && (
            <div className="space-y-2">
              <div className="text-base text-muted-foreground">
                {t("appointmentsTab.currently", { customer_name: rescheduling.customer_name })}{" "}
                {fmtZoned(new Date(rescheduling.start_at), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </div>
              <Label>{t("appointmentsTab.newStartTime")}</Label>
              <DateTimePicker
                value={fromLocalDateTimeString(newStart)}
                onChange={(d) => setNewStart(toLocalDateTimeString(d))}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRescheduling(null)}>
              {t("appointmentsTab.cancel")}
            </Button>
            <Button onClick={() => doReschedule.mutate()} disabled={doReschedule.isPending}>
              {doReschedule.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {t("appointmentsTab.reschedule")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

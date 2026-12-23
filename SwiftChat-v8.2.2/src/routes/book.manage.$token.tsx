/**
 * Public appointment self-service — /book/manage/$token
 * Lets guests reschedule or cancel without an account.
 */
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  MapPin,
  CreditCard,
  ExternalLink,
  Video,
  Copy,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  extractAppointmentPaymentState,
  formatBookingMoney,
  isAwaitingPaymentConfirmation,
} from "@/lib/booking/payment";
import {
  format,
  addDays,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  addMonths,
  isBefore,
  endOfMonth,
} from "date-fns";
import { ThemeToggle } from "@/components/app/booking/public/theme-toggle";
import { brandStyle } from "@/components/app/booking/public/theme";
import { useTranslation } from "react-i18next";

type Appointment = {
  id: string;
  event_type_id: string;
  start_at: string;
  end_at: string;
  status: "pending" | "confirmed" | "cancelled" | string;
  customer_name: string;
  customer_email: string | null;
  customer_timezone: string | null;
  location_kind: string;
  location_details?: Record<string, unknown> | null;
  join_url: string | null;
};
type EventType = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  duration_minutes: number;
  location_kind: string;
  location_details?: Record<string, unknown> | null;
  price?: number | null;
  currency?: string | null;
  color: string | null;
};

export const Route = createFileRoute("/book/manage/$token")({
  ssr: false,
  loader: async ({ params }) => {
    const res = await fetch(`/api/public/booking/manage?token=${encodeURIComponent(params.token)}`);
    if (!res.ok) throw notFound();
    return (await res.json()) as { appointment: Appointment; eventType: EventType | null };
  },
  head: () => ({
    meta: [
      { title: "Manage your booking" },
      { name: "description", content: "Reschedule or cancel your booking." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ManageBookingPage,
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("public");
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="text-center">
          <h1 className="text-2xl font-semibold mb-2">{t("page.linkNotFound")}</h1>
          <p className="text-muted-foreground">{t("page.thisManagementLinkIsInvalid")}</p>
        </div>
      </div>
    );
  },
});

function ManageBookingPage() {
  const { t } = useTranslation("public");
  const initial = Route.useLoaderData() as {
    appointment: Appointment;
    eventType: EventType | null;
  };
  const { token } = Route.useParams();
  const [appt, setAppt] = useState(initial.appointment);
  const [mode, setMode] = useState<"idle" | "reschedule" | "cancel">("idle");
  const brand = initial.eventType?.color ?? "#075E54";

  const [copiedJoin, setCopiedJoin] = useState(false);

  if (appt.status === "cancelled") {
    return (
      <Shell brand={brand}>
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <XCircle className="h-12 w-12 mx-auto text-muted-foreground" />
            <h1 className="text-xl font-semibold">
              {t("manageBookingPage.thisBookingIsCancelled")}
            </h1>
            <p className="text-base text-muted-foreground">
              {t("manageBookingPage.originallyScheduledFor")}{" "}
              {format(new Date(appt.start_at), "PPPP 'at' p")}.
            </p>
            {initial.eventType && (
              <Link
                to="/book/$slug"
                params={{ slug: initial.eventType.slug }}
                className="text-base underline"
              >
                {t("manageBookingPage.bookANewMeeting")}
              </Link>
            )}
          </CardContent>
        </Card>
      </Shell>
    );
  }

  const paymentState = extractAppointmentPaymentState(appt, initial.eventType);
  const awaitingPayment = isAwaitingPaymentConfirmation(appt);

  return (
    <Shell brand={brand}>
      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="space-y-2">
            <div className="h-1 w-10 rounded-full" style={{ background: brand }} />
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-2xl font-semibold">
                {initial.eventType?.name ?? "Your booking"}
              </h1>
              {paymentState?.required && (
                <Badge
                  variant={paymentState.status === "paid" ? "default" : "secondary"}
                  className="shrink-0"
                >
                  {paymentState.status === "paid"
                    ? `Paid · ${formatBookingMoney(paymentState.amount, paymentState.currency)}`
                    : `Payment ${formatBookingMoney(paymentState.amount, paymentState.currency)} due`}
                </Badge>
              )}
            </div>
            <p className="text-base text-muted-foreground">
              {awaitingPayment
                ? t("manageBookingPage.pendingPaymentFor", "Awaiting payment for")
                : t("manageBookingPage.confirmedFor")}{" "}
              <span className="text-foreground font-medium">{appt.customer_name}</span>
            </p>
          </div>

          {paymentState?.required && paymentState.status !== "paid" && (
            <div className="rounded-control border border-border/80 bg-muted/40 p-4 space-y-2.5 text-base">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-muted-foreground" />
                  {t("manageBookingPage.paymentRequired", "Payment")} ·{" "}
                  {formatBookingMoney(paymentState.amount, paymentState.currency)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {paymentState.timing === "before_booking"
                    ? t("manageBookingPage.requiredToConfirm", "Required to confirm")
                    : t("manageBookingPage.payViaLink", "Pay via link")}
                </span>
              </div>
              {paymentState.instructions && (
                <p className="text-xs text-muted-foreground whitespace-pre-line">
                  {paymentState.instructions}
                </p>
              )}
              {paymentState.payment_url && (
                <Button
                  asChild
                  size="sm"
                  className="rounded-full text-white"
                  style={{ background: brand }}
                >
                  {paymentState.payment_url.startsWith("/") ? (
                    <Link to={paymentState.payment_url as never}>
                      <CreditCard className="h-3.5 w-3.5" />
                      {t("manageBookingPage.payNow", "Complete payment")}
                    </Link>
                  ) : (
                    <a href={paymentState.payment_url} target="_blank" rel="noreferrer">
                      <CreditCard className="h-3.5 w-3.5" />
                      {t("manageBookingPage.payNow", "Complete payment")}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </Button>
              )}
            </div>
          )}

          <div className="space-y-2 text-base  rounded-[12px] bg-card p-4 space-y-3 border">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-muted-foreground" />
              {format(new Date(appt.start_at), "EEEE, MMMM d, yyyy")}
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              {format(new Date(appt.start_at), "p")} – {format(new Date(appt.end_at), "p")}
              {appt.customer_timezone && (
                <span className="text-muted-foreground">· {appt.customer_timezone}</span>
              )}
            </div>
            <div className="flex items-center gap-2 capitalize">
              <MapPin className="h-4 w-4 text-muted-foreground" />
              {String(appt.location_kind).replace(/_/g, " ")}
            </div>
            {!awaitingPayment && appt.join_url && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button
                  asChild
                  size="sm"
                  className="rounded-full text-white"
                  style={{ background: brand }}
                >
                  <a href={appt.join_url} target="_blank" rel="noreferrer">
                    <Video className="h-3.5 w-3.5" />
                    {appt.location_kind === "whatsapp"
                      ? t("manageBookingPage.openWhatsApp", "Open WhatsApp")
                      : t("manageBookingPage.joinLink")}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    navigator.clipboard.writeText(appt.join_url!);
                    setCopiedJoin(true);
                    setTimeout(() => setCopiedJoin(false), 2000);
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedJoin ? "Copied link" : "Copy link"}
                </Button>
              </div>
            )}
          </div>

          {mode === "idle" && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => setMode("reschedule")}
              >
                {t("manageBookingPage.reschedule")}
              </Button>
              <Button
                variant="ghost"
                className="rounded-full text-destructive hover:text-destructive"
                onClick={() => setMode("cancel")}
              >
                {t("manageBookingPage.cancelBooking")}
              </Button>
            </div>
          )}

          {mode === "cancel" && (
            <CancelForm
              token={token}
              onDone={() => setAppt({ ...appt, status: "cancelled" })}
              onBack={() => setMode("idle")}
            />
          )}

          {mode === "reschedule" && initial.eventType && (
            <RescheduleForm
              token={token}
              eventType={initial.eventType}
              onDone={(next) => {
                setAppt({ ...appt, start_at: next.start_at, end_at: next.end_at });
                setMode("idle");
              }}
              onBack={() => setMode("idle")}
              brand={brand}
            />
          )}
        </CardContent>
      </Card>
    </Shell>
  );
}

function Shell({ brand, children }: { brand: string; children: React.ReactNode }) {
  const { t } = useTranslation("public");
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-foreground" style={brandStyle(brand)}>
      <header className="border-b bg-background/85 backdrop-blur sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 md:px-8 h-header flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-full flex items-center justify-center text-white shadow-sm"
              style={{ background: brand }}
            >
              <CalendarIcon className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold">{t("shell.manageBooking")}</span>
          </div>
          <ThemeToggle />
        </div>
      </header>
      <div className="max-w-2xl mx-auto p-4 md:p-8">{children}</div>
    </div>
  );
}

function CancelForm({
  token,
  onDone,
  onBack,
}: {
  token: string;
  onDone: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation("public");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public/booking/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", token, reason: reason || undefined }),
      });
      if (!res.ok) throw new Error("Cancellation failed");
      setDone(true);
      setTimeout(onDone, 800);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="text-center py-6 space-y-2">
        <CheckCircle2 className="h-10 w-10 mx-auto text-primary" />
        <p className="text-base">{t("cancelForm.yourBookingHasBeenCancelled")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Button variant="outline" size="sm" className="rounded-full" onClick={onBack}>
        <ChevronLeft className="h-4 w-4" /> {t("cancelForm.back")}
      </Button>
      {error && (
        <div className="rounded-control border border-destructive/40 bg-destructive/10 px-3 py-2 text-base text-destructive">
          {error}
        </div>
      )}
      <div>
        <Label>{t("cancelForm.reasonForCancellingOptional")}</Label>
        <Textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("cancelForm.letUsKnowWhy")}
        />
      </div>
      <Button
        variant="destructive"
        className="w-full rounded-full"
        onClick={submit}
        disabled={busy}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {t("cancelForm.confirmCancellation")}
      </Button>
    </div>
  );
}

function RescheduleForm({
  token,
  eventType,
  onDone,
  onBack,
  brand,
}: {
  token: string;
  eventType: EventType;
  onDone: (next: { start_at: string; end_at: string }) => void;
  onBack: () => void;
  brand: string;
}) {
  const { t } = useTranslation("public");
  const [monthAnchor, setMonthAnchor] = useState(() => startOfMonth(new Date()));
  const [slots, setSlots] = useState<Array<{ start_at: string; end_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<{ start_at: string; end_at: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      try {
        const from = startOfDay(monthAnchor).toISOString();
        const to = addDays(endOfMonth(monthAnchor), 1).toISOString();
        const res = await fetch(
          `/api/public/booking/slots?event_type_id=${eventType.id}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        );
        const j = await res.json();
        const fetched = (j.slots ?? []) as Array<{ start_at: string; end_at: string }>;
        if (!cancelled) {
          setSlots(fetched);
          const today = startOfDay(new Date());
          const first = fetched.find((s) => !isBefore(new Date(s.start_at), today));
          if (first) {
            setSelectedDay((prev) =>
              prev && prev.getMonth() === monthAnchor.getMonth()
                ? prev
                : startOfDay(new Date(first.start_at)),
            );
          } else {
            setSelectedDay(null);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [eventType.id, monthAnchor]);

  const daysWithSlots = useMemo(() => {
    const s = new Set<string>();
    slots.forEach((x) => s.add(new Date(x.start_at).toDateString()));
    return s;
  }, [slots]);

  const monthGrid = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthAnchor), { weekStartsOn: 1 });
    return Array.from({ length: 42 }).map((_, i) => addDays(start, i));
  }, [monthAnchor]);

  const daySlots = useMemo(
    () => (selectedDay ? slots.filter((s) => isSameDay(new Date(s.start_at), selectedDay)) : []),
    [slots, selectedDay],
  );

  async function submit() {
    if (!selectedSlot) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public/booking/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          token,
          start_at: selectedSlot.start_at,
          end_at: selectedSlot.end_at,
        }),
      });
      const j = await res.json();
      if (!res.ok)
        throw new Error(
          j.error === "slot_taken" ? "That slot was just taken." : "Reschedule failed",
        );
      onDone({ start_at: selectedSlot.start_at, end_at: selectedSlot.end_at });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Button variant="outline" size="sm" className="rounded-full" onClick={onBack}>
        <ChevronLeft className="h-4 w-4" /> {t("rescheduleForm.back")}
      </Button>
      {error && (
        <div className="rounded-control border border-destructive/40 bg-destructive/10 px-3 py-2 text-base text-destructive">
          {error}
        </div>
      )}
      <div className="flex items-center justify-between">
        <div className="font-medium">{format(monthAnchor, "MMMM yyyy")}</div>
        <div className="flex gap-1.5">
          <Button
            size="iconSM"
            variant="outline"
            className="rounded-full"
            onClick={() => setMonthAnchor(addMonths(monthAnchor, -1))}
            disabled={isBefore(startOfMonth(monthAnchor), startOfMonth(new Date()))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="iconSM"
            variant="outline"
            className="rounded-full"
            onClick={() => setMonthAnchor(addMonths(monthAnchor, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 uppercase text-[11px] text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="text-center py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {monthGrid.map((d, i) => {
          const inMonth = d.getMonth() === monthAnchor.getMonth();
          const has = daysWithSlots.has(d.toDateString());
          const isSel = selectedDay && isSameDay(selectedDay, d);
          const past = isBefore(d, startOfDay(new Date()));
          const disabled = !has || past || !inMonth;
          const available = has && inMonth && !past;
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              onClick={() => setSelectedDay(d)}
              className={[
                "h-10 w-full rounded-full text-base flex items-center justify-center transition-all",
                isSel
                  ? "text-white font-semibold shadow-sm"
                  : available
                    ? "bg-muted/65 text-foreground hover:bg-muted font-medium cursor-pointer"
                    : inMonth
                      ? "text-muted-foreground/55 cursor-not-allowed"
                      : "text-muted-foreground/30 cursor-not-allowed",
              ].join(" ")}
              style={isSel ? { background: brand } : undefined}
            >
              {format(d, "d")}
            </button>
          );
        })}
      </div>
      <div className="border-t pt-4">
        <div className="uppercase text-[11px] text-muted-foreground mb-3">
          {selectedDay ? format(selectedDay, "EEEE, MMM d") : "Pick a day"}
        </div>
        {loading ? (
          <div className="text-base text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("rescheduleForm.loadingTimes")}
          </div>
        ) : selectedDay && daySlots.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("rescheduleForm.noTimesOnThisDay")}</p>
        ) : selectedDay ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
            {daySlots.map((s) => {
              const active = selectedSlot?.start_at === s.start_at;
              return (
                <Button
                  key={s.start_at}
                  variant="outline"
                  size="sm"
                  aria-pressed={active}
                  onClick={() => setSelectedSlot(s)}
                  className={active ? "rounded-full text-white hover:text-white" : "rounded-full"}
                  style={active ? { background: brand, borderColor: brand } : undefined}
                >
                  {format(new Date(s.start_at), "p")}
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>
      <Button
        className="w-full rounded-full text-white"
        style={{ background: brand }}
        disabled={!selectedSlot || busy}
        onClick={submit}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {t("rescheduleForm.confirmNewTime")}
      </Button>
    </div>
  );
}

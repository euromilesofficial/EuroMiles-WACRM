/**
 * Public booking page — /book/$slug
 * Beautiful, branded, themable Calendly-style flow.
 */
import { Brand } from "@/components/brand";
import { BRAND_NAME } from "@/lib/branding/brand";
import { platformBrandingQueryOptions } from "@/hooks/use-platform-branding";
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { WORLD_TIMEZONES, timezoneOffsetLabel } from "@/lib/i18n/locale-data";
import { SegmentedControl } from "@/shared/components/segmented-control";
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  Clock,
  MapPin,
  CheckCircle2,
  CreditCard,
  Copy,
  ShieldCheck,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Globe,
  DollarSign,
  ArrowRight,
  ExternalLink,
  Video,
  MessageCircle,
  Mail,
} from "lucide-react";
import {
  extractEventPaymentConfig,
  formatBookingMoney,
  type AppointmentPaymentState,
} from "@/lib/booking/payment";
import {
  format,
  addDays,
  startOfDay,
  isSameDay,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  addMonths,
  isBefore,
} from "date-fns";
import { ThemeToggle } from "@/components/app/booking/public/theme-toggle";
import { brandStyle } from "@/components/app/booking/public/theme";
import {
  CustomFieldsRenderer,
  type BookingQuestion,
} from "@/components/app/booking/public/custom-fields";
import { useTranslation } from "react-i18next";

type EventType = {
  id: string;
  name: string;
  slug: string;
  category?: string | null;
  description: string | null;
  duration_minutes: number;
  location_kind: string;
  location_details?: Record<string, unknown> | null;
  is_group?: boolean;
  max_participants?: number;
  color: string | null;
  confirmation_message: string | null;
  questions: BookingQuestion[];
  price: number | null;
  currency: string | null;
  redirect_url: string | null;
};

function connectionSummary(kind: string, details?: Record<string, unknown> | null): string {
  const k = String(kind).toLowerCase();
  const phone = typeof details?.phone === "string" ? details.phone.trim() : "";
  const address = typeof details?.address === "string" ? details.address.trim() : "";
  const url = typeof details?.url === "string" ? details.url.trim() : "";
  if (k === "whatsapp") {
    return phone
      ? `WhatsApp chat or call (${phone})`
      : "We'll message or call you on your WhatsApp number";
  }
  if (k === "phone") {
    return phone ? `Phone call (${phone})` : "We'll call your phone number at the booked time";
  }
  if (k === "in_person" || k === "offline") {
    return address || "In-person meeting (location shared on confirmation)";
  }
  if (url) return `Meeting link: ${url}`;
  return "Meeting join link is created automatically upon confirmation";
}

export const Route = createFileRoute("/book/$slug")({
  ssr: false,
  loader: async ({ params, context }) => {
    const brandingPromise = context.queryClient.ensureQueryData(platformBrandingQueryOptions());
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const { data } = await supabase
      .from("booking_event_types")
      .select(
        "id, name, slug, category, description, duration_minutes, location_kind, location_details, is_group, max_participants, color, confirmation_message, questions, price, currency, redirect_url, is_active",
      )
      .eq("slug", params.slug)
      .eq("is_active", true)
      .maybeSingle();
    if (!data) throw notFound();
    return { eventType: data as unknown as EventType, branding: await brandingPromise };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.eventType.name} · Book a meeting` : "Book a meeting" },
      {
        name: "description",
        content: loaderData?.eventType.description ?? "Pick a time that works for you.",
      },
      {
        property: "og:title",
        content: loaderData ? `${loaderData.eventType.name} · Book a meeting` : "Book",
      },
      {
        property: "og:description",
        content: loaderData?.eventType.description ?? "Pick a time that works for you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [
      { rel: "canonical", href: loaderData ? `/book/${loaderData.eventType.slug}` : "/book" },
    ],
    scripts: loaderData
      ? [
          {
            type: "application/ld+json",
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Service",
              name: loaderData.eventType.name,
              description: loaderData.eventType.description ?? undefined,
              provider: {
                "@type": "Organization",
                name: loaderData.branding.platformName || BRAND_NAME,
              },
              // `head()` is a route option, not a component, so there is no hook
              // to read the platform currency from here. Rather than assert
              // dollars in structured data a search engine will index, the offer
              // is omitted when the event type carries no currency of its own.
              offers:
                loaderData.eventType.price && loaderData.eventType.currency
                  ? {
                      "@type": "Offer",
                      price: loaderData.eventType.price,
                      priceCurrency: loaderData.eventType.currency,
                    }
                  : undefined,
            }),
          },
        ]
      : undefined,
  }),
  component: PublicBookingPage,
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("public");
    return (
      <div className="min-h-screen flex items-center justify-center p-8 text-center bg-background text-foreground">
        <div>
          <h1 className="text-2xl font-semibold mb-2">{t("page.meetingNotFound")}</h1>
          <p className="text-muted-foreground">{t("page.thisBookingLinkIsNo")}</p>
        </div>
      </div>
    );
  },
  errorComponent: function RouteErrorComponent() {
    const { t } = useTranslation("public");
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-background text-foreground">
        <p className="text-base text-muted-foreground">{t("page.somethingWentWrongLoadingThis")}</p>
      </div>
    );
  },
});

function formatSlotTime(iso: string, timeZone: string, format12h: boolean): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: format12h,
    }).format(new Date(iso));
  } catch {
    return format(new Date(iso), format12h ? "p" : "HH:mm");
  }
}

function formatSlotDay(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return format(new Date(iso), "PPPP");
  }
}

function toIcsTimestamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function downloadIcsFile(params: {
  title: string;
  description?: string | null;
  location?: string;
  startAt: string;
  endAt: string;
}) {
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SwiftChat//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${Date.now()}@booking`,
    `DTSTAMP:${toIcsTimestamp(new Date().toISOString())}`,
    `DTSTART:${toIcsTimestamp(params.startAt)}`,
    `DTEND:${toIcsTimestamp(params.endAt)}`,
    `SUMMARY:${params.title.replace(/\n/g, " ")}`,
    params.description ? `DESCRIPTION:${params.description.replace(/\n/g, "\\n")}` : "",
    params.location ? `LOCATION:${params.location.replace(/\n/g, " ")}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${params.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function PublicBookingPage() {
  const { t } = useTranslation("public");
  const { eventType } = Route.useLoaderData() as { eventType: EventType };
  const brand = eventType.color ?? "#075E54";

  const [monthAnchor, setMonthAnchor] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [slots, setSlots] = useState<Array<{ start_at: string; end_at: string }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", notes: "" });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [timeFormat, setTimeFormat] = useState<"12h" | "24h">("12h");
  const [confirmed, setConfirmed] = useState<{
    start_at: string;
    end_at: string;
    status?: string;
    manage_token?: string;
    join_url?: string | null;
    payment?: AppointmentPaymentState | null;
    delivery?: {
      contact_linked?: boolean;
      conversation_logged?: boolean;
      calendar_synced?: boolean;
      channels?: string[];
    } | null;
  } | null>(null);
  const [copiedPaymentLink, setCopiedPaymentLink] = useState(false);
  const [copiedJoinLink, setCopiedJoinLink] = useState(false);
  const [tz, setTz] = useState<string>("UTC");
  const paymentCfg = useMemo(() => extractEventPaymentConfig(eventType), [eventType]);

  useEffect(() => {
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, []);

  const timezoneOptions = useMemo(() => {
    const list = WORLD_TIMEZONES.map((z) => {
      const offset = timezoneOffsetLabel(z);
      return {
        value: z,
        label: offset ? `${z.replace(/_/g, " ")} (${offset})` : z.replace(/_/g, " "),
        keywords: `${z} ${offset}`,
      };
    });
    if (tz && !WORLD_TIMEZONES.includes(tz)) {
      const offset = timezoneOffsetLabel(tz);
      list.unshift({
        value: tz,
        label: offset ? `${tz.replace(/_/g, " ")} (${offset})` : tz.replace(/_/g, " "),
        keywords: `${tz} ${offset}`,
      });
    }
    return list;
  }, [tz]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoadingSlots(true);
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
          // Auto-select the first available upcoming day in this month so the visitor
          // immediately sees open times instead of an empty "Pick a day" state.
          const today = startOfDay(new Date());
          const firstFutureSlot = fetched.find((s) => !isBefore(new Date(s.start_at), today));
          if (firstFutureSlot) {
            const firstDay = startOfDay(new Date(firstFutureSlot.start_at));
            setSelectedDay((prev) =>
              prev &&
              prev.getMonth() === monthAnchor.getMonth() &&
              fetched.some((s) => isSameDay(new Date(s.start_at), prev))
                ? prev
                : firstDay,
            );
          } else {
            setSelectedDay(null);
          }
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [eventType.id, monthAnchor]);

  const daysWithSlots = useMemo(() => {
    const set = new Set<string>();
    slots.forEach((s) => set.add(new Date(s.start_at).toDateString()));
    return set;
  }, [slots]);

  const slotsForSelectedDay = useMemo(() => {
    if (!selectedDay) return [];
    return slots.filter((s) => isSameDay(new Date(s.start_at), selectedDay));
  }, [slots, selectedDay]);

  // Build a 6-row calendar grid for the current month
  const monthGrid = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthAnchor), { weekStartsOn: 1 });
    return Array.from({ length: 42 }).map((_, i) => addDays(start, i));
  }, [monthAnchor]);

  const questions = (eventType.questions ?? []) as BookingQuestion[];

  const requiredMissing = questions.some((q) => {
    if (!q.required) return false;
    const k = q.key ?? q.id ?? "";
    const v = answers[k];
    return v === undefined || v === null || v === "";
  });

  async function submit() {
    if (!selectedSlot || !form.name || !form.email || !agreed || requiredMissing) return;
    const slot = slots.find((s) => s.start_at === selectedSlot);
    if (!slot) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/public/booking/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_type_id: eventType.id,
          customer_name: form.name,
          customer_email: form.email,
          customer_phone: form.phone || null,
          customer_timezone: tz,
          start_at: slot.start_at,
          end_at: slot.end_at,
          answers: { ...answers, notes: form.notes || undefined },
          source_channel: "booking_page",
        }),
      });
      const j = await res.json();
      if (!res.ok)
        throw new Error(
          j.error === "slot_taken"
            ? "That slot was just taken. Please pick another."
            : (j.error ?? "Booking failed"),
        );
      setConfirmed({
        start_at: slot.start_at,
        end_at: slot.end_at,
        status: j.appointment?.status ?? "confirmed",
        manage_token: j.appointment?.manage_token,
        join_url: j.appointment?.join_url ?? null,
        payment: j.payment ?? null,
        delivery: j.delivery ?? null,
      });
      if (eventType.redirect_url && !(j.payment?.required && j.payment?.status !== "paid")) {
        setTimeout(() => {
          window.location.href = eventType.redirect_url!;
        }, 1200);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Booking failed");
    } finally {
      setSubmitting(false);
    }
  }

  const activeSlotObj = selectedSlot ? slots.find((s) => s.start_at === selectedSlot) : null;
  const isCurrentMonth = isSameDay(startOfMonth(monthAnchor), startOfMonth(new Date()));
  const hasAnySlotsInMonth = useMemo(() => {
    const today = startOfDay(new Date());
    return slots.some((s) => {
      const d = new Date(s.start_at);
      return d.getMonth() === monthAnchor.getMonth() && !isBefore(d, today);
    });
  }, [slots, monthAnchor]);

  if (confirmed) {
    const payState = confirmed.payment;
    const isPendingPayment = Boolean(
      payState?.required && payState.status !== "paid" && confirmed.status === "pending",
    );
    const isPayLaterUnpaid = Boolean(
      payState?.required && payState.status !== "paid" && !isPendingPayment,
    );
    const fullPayUrl = payState?.payment_url
      ? payState.payment_url.startsWith("/") && typeof window !== "undefined"
        ? `${window.location.origin}${payState.payment_url}`
        : payState.payment_url
      : null;

    const googleCalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      eventType.name,
    )}&dates=${toIcsTimestamp(confirmed.start_at)}/${toIcsTimestamp(confirmed.end_at)}&details=${encodeURIComponent(
      eventType.description ?? "",
    )}`;
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-foreground" style={brandStyle(brand)}>
        <TopBar brand={brand} />
        <div className="max-w-lg mx-auto p-4 sm:p-8 pt-10 sm:pt-14">
          <Card className="bg-card border border-border/70 rounded-[20px] shadow-sm">
            <CardContent className="p-8 text-center space-y-5">
              <div
                className="h-14 w-14 mx-auto rounded-full flex items-center justify-center shadow-sm"
                style={{ background: brand }}
              >
                {isPendingPayment ? (
                  <CreditCard className="h-7 w-7 text-white" />
                ) : (
                  <CheckCircle2 className="h-7 w-7 text-white" />
                )}
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-semibold">
                  {isPendingPayment
                    ? t("publicBookingPage.completePaymentToConfirm", "Complete payment to confirm")
                    : t("publicBookingPage.youReBooked")}
                </h1>
                <p className="text-base text-muted-foreground">
                  {formatSlotDay(confirmed.start_at, tz)} ·{" "}
                  <span className="font-medium text-foreground">
                    {formatSlotTime(confirmed.start_at, tz, timeFormat === "12h")} –{" "}
                    {formatSlotTime(confirmed.end_at, tz, timeFormat === "12h")}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">{tz}</p>
              </div>

              {(isPendingPayment || isPayLaterUnpaid) && payState && (
                <div className="rounded-control border border-border/80 bg-muted/45 px-4 py-4 text-left space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium uppercase text-[11px]  text-muted-foreground">
                      <CreditCard className="h-3.5 w-3.5" />
                      {isPendingPayment
                        ? t("publicBookingPage.paymentRequired", "Payment required")
                        : t("publicBookingPage.paymentDue", "Payment due")}
                    </div>
                    <Badge
                      variant={isPendingPayment ? "default" : "secondary"}
                      className="tabular-nums"
                    >
                      {formatBookingMoney(payState.amount, payState.currency)}
                    </Badge>
                  </div>
                  <p className="text-base text-foreground/90">
                    {payState.instructions
                      ? payState.instructions
                      : isPendingPayment
                        ? t(
                            "publicBookingPage.slotHeldPendingPayment",
                            "Your time slot is temporarily reserved. Complete payment to lock in your booking and unlock the meeting link.",
                          )
                        : t(
                            "publicBookingPage.payViaLinkBeforeOrAfter",
                            "Your meeting is booked. Use the payment link below to pay online.",
                          )}
                  </p>
                  {fullPayUrl && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Button
                        asChild
                        size="sm"
                        className="rounded-full text-white flex-1"
                        style={{ background: brand }}
                      >
                        {payState.payment_url?.startsWith("/") ? (
                          <Link to={payState.payment_url as never}>
                            <CreditCard className="h-3.5 w-3.5" />
                            {t("publicBookingPage.payNowAmount", {
                              defaultValue: "Pay {{amount}} now",
                              amount: formatBookingMoney(payState.amount, payState.currency),
                            })}
                          </Link>
                        ) : (
                          <a href={fullPayUrl} target="_blank" rel="noreferrer">
                            <CreditCard className="h-3.5 w-3.5" />
                            {t("publicBookingPage.payNowAmount", {
                              defaultValue: "Pay {{amount}} now",
                              amount: formatBookingMoney(payState.amount, payState.currency),
                            })}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        onClick={() => {
                          navigator.clipboard.writeText(fullPayUrl);
                          setCopiedPaymentLink(true);
                          setTimeout(() => setCopiedPaymentLink(false), 2000);
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedPaymentLink
                          ? t("publicBookingPage.copied", "Copied")
                          : t("publicBookingPage.copyPayLink", "Copy link")}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-control border border-border/70 bg-muted/40 px-4 py-3 text-left space-y-2.5">
                <div className="font-medium text-muted-foreground uppercase text-[11px] ">
                  {t("publicBookingPage.howToConnect", "How you'll connect")}
                </div>
                <div className="text-base text-foreground space-y-2">
                  <div>
                    {isPendingPayment
                      ? t(
                          "publicBookingPage.joinLinkAfterPayment",
                          "Connection details & meeting link unlock automatically after payment.",
                        )
                      : connectionSummary(eventType.location_kind, eventType.location_details)}
                  </div>
                  {!isPendingPayment && confirmed.join_url && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Button
                        asChild
                        size="sm"
                        className="rounded-full shrink-0 text-white"
                        style={{ background: brand }}
                      >
                        <a href={confirmed.join_url} target="_blank" rel="noreferrer">
                          <Video className="h-3.5 w-3.5" />
                          {eventType.location_kind === "whatsapp"
                            ? t("publicBookingPage.openWhatsApp", "Open WhatsApp")
                            : t("publicBookingPage.joinMeeting", "Join meeting")}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        onClick={() => {
                          navigator.clipboard.writeText(confirmed.join_url!);
                          setCopiedJoinLink(true);
                          setTimeout(() => setCopiedJoinLink(false), 2000);
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedJoinLink ? "Copied link" : "Copy link"}
                      </Button>
                      <Button asChild size="sm" variant="outline" className="rounded-full">
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `${eventType.name} — ${formatSlotDay(confirmed.start_at, tz)} at ${formatSlotTime(confirmed.start_at, tz, timeFormat === "12h")}\n${confirmed.join_url}`,
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="rounded-full">
                        <a
                          href={`mailto:?subject=${encodeURIComponent(eventType.name)}&body=${encodeURIComponent(
                            `${eventType.name} — ${formatSlotDay(confirmed.start_at, tz)} at ${formatSlotTime(confirmed.start_at, tz, timeFormat === "12h")}\nJoin: ${confirmed.join_url}`,
                          )}`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          {t("publicBookingPage.emailShort", "Email")}
                        </a>
                      </Button>
                    </div>
                  )}
                  {!isPendingPayment && confirmed.delivery && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {confirmed.delivery.contact_linked && (
                        <Badge variant="outline" className="text-[11px]">
                          {t("publicBookingPage.hostCrmNotified", "Host & CRM notified")}
                        </Badge>
                      )}
                      {confirmed.delivery.calendar_synced && (
                        <Badge variant="outline" className="text-[11px]">
                          {t("publicBookingPage.calendarSynced", "Calendar synced")}
                        </Badge>
                      )}
                      {(confirmed.delivery.channels?.length ?? 0) > 0 && (
                        <Badge variant="outline" className="text-[11px]">
                          {t("publicBookingPage.forwardedCount", {
                            defaultValue: "Forwarded ({{count}})",
                            count: confirmed.delivery.channels?.length ?? 0,
                          })}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {eventType.confirmation_message && !isPendingPayment && (
                <p className="text-base text-foreground/90 bg-muted/50 rounded-control px-4 py-3">
                  {eventType.confirmation_message}
                </p>
              )}

              {!isPendingPayment && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button asChild size="sm" variant="outline" className="rounded-full">
                    <a href={googleCalUrl} target="_blank" rel="noreferrer">
                      <CalendarPlus className="h-4 w-4" />
                      {t("publicBookingPage.addToGoogleCalendar", "Add to Google Calendar")}
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() =>
                      downloadIcsFile({
                        title: eventType.name,
                        description: eventType.description,
                        location: String(eventType.location_kind).replace(/_/g, " "),
                        startAt: confirmed.start_at,
                        endAt: confirmed.end_at,
                      })
                    }
                  >
                    <ExternalLink className="h-4 w-4" />
                    {t("publicBookingPage.downloadIcs", "Download .ics")}
                  </Button>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                {isPendingPayment
                  ? t(
                      "publicBookingPage.confirmationAfterPaymentEmail",
                      "Confirmation details will be sent to {{email}} once payment completes.",
                      { email: form.email },
                    )
                  : t("publicBookingPage.aConfirmationWasSentTo", { email: form.email })}
              </p>
              {confirmed.manage_token && (
                <div>
                  <Link
                    to="/book/manage/$token"
                    params={{ token: confirmed.manage_token }}
                    className="text-xs font-medium underline text-muted-foreground hover:text-foreground"
                  >
                    {t("publicBookingPage.rescheduleOrCancel")}
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-foreground" style={brandStyle(brand)}>
      <TopBar brand={brand} />
      <div className="max-w-5xl mx-auto px-4 py-6 md:px-8 md:py-10">
        <Card className="bg-card border border-border/70 overflow-hidden rounded-[20px] shadow-sm">
          <div className="grid lg:grid-cols-[280px_1fr]">
            {/* Left column — event summary & preferences */}
            <aside className="p-6 border-b lg:border-b-0 lg:border-r border-border/70 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-9 w-9 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: `${brand}1a`, color: brand }}
                  >
                    <CalendarIcon className="h-4 w-4" />
                  </span>
                  <Badge variant="outline" className="text-xs font-medium capitalize">
                    {eventType.category
                      ? String(eventType.category).replace(/_/g, " ")
                      : eventType.is_group
                        ? t("publicBookingPage.groupSession", "Group session")
                        : t("publicBookingPage.oneOnOne", "1-on-1")}
                  </Badge>
                </div>

                <div>
                  <h1 className="text-xl font-semibold leading-snug">{eventType.name}</h1>
                  {eventType.description && (
                    <p className="text-base text-muted-foreground mt-2 leading-relaxed">
                      {eventType.description}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 text-base text-muted-foreground pt-3 border-t border-border/60">
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 shrink-0 text-foreground/70" />
                    <span>
                      {t("publicBookingPage.minutes", {
                        duration_minutes: eventType.duration_minutes,
                      })}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-foreground/70" />
                    <div className="min-w-0">
                      <div className="capitalize text-foreground/90 font-medium">
                        {String(eventType.location_kind).replace(/_/g, " ")}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                        {connectionSummary(eventType.location_kind, eventType.location_details)}
                      </div>
                    </div>
                  </div>
                  {paymentCfg.isPaid && (
                    <div className="flex items-start gap-2.5">
                      <DollarSign className="h-4 w-4 shrink-0 mt-0.5 text-foreground/70" />
                      <div className="min-w-0">
                        <div className="font-medium text-foreground">
                          {formatBookingMoney(paymentCfg.amount, paymentCfg.currency)}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                          {paymentCfg.timing === "pay_later"
                            ? t(
                                "publicBookingPage.payViaLinkAfterBookingHint",
                                "Payment link provided after booking",
                              )
                            : t(
                                "publicBookingPage.payAtCheckoutHint",
                                "Paid via checkout to confirm booking",
                              )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-border/60">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5" /> {t("publicBookingPage.timezone", "Timezone")}
                  </Label>
                  <Combobox
                    options={timezoneOptions}
                    value={tz}
                    onChange={setTz}
                    placeholder={t("publicBookingPage.selectTimezone", "Select timezone")}
                    searchPlaceholder={t("publicBookingPage.searchTimezone", "Search timezone...")}
                    emptyText={t("publicBookingPage.noTimezoneFound", "No timezone found.")}
                    className="h-9 w-full rounded-full text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("publicBookingPage.timeFormat", "Time format")}
                  </span>
                  <SegmentedControl
                    value={timeFormat}
                    onChange={setTimeFormat}
                    size="sm"
                    ariaLabel="Time format"
                    options={[
                      { value: "12h", label: "12h" },
                      { value: "24h", label: "24h" },
                    ]}
                  />
                </div>
              </div>
            </aside>

            {/* Right area — Calendar + Slots OR Details Form */}
            <main className="min-w-0">
              {selectedSlot ? (
                <div className="p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="light"
                      size="sm"
                      className="rounded-full"
                      onClick={() => {
                        setSelectedSlot(null);
                        setSubmitError(null);
                      }}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      {t("publicBookingPage.backToTimeSlots")}
                    </Button>
                    <Badge variant="outline" className="text-xs font-normal">
                      {tz.replace(/_/g, " ")}
                    </Badge>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 text-base py-3 px-4 rounded-control border"
                    style={{
                      background: `${brand}10`,
                      borderColor: `${brand}30`,
                      color: brand,
                    }}
                  >
                    <div className="font-medium">
                      {formatSlotDay(selectedSlot, tz)} ·{" "}
                      {formatSlotTime(selectedSlot, tz, timeFormat === "12h")}
                      {activeSlotObj
                        ? ` – ${formatSlotTime(activeSlotObj.end_at, tz, timeFormat === "12h")}`
                        : ""}
                    </div>
                  </div>

                  {submitError && (
                    <div className="rounded-control border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-base text-destructive">
                      {submitError}
                    </div>
                  )}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <Label>
                        {t("publicBookingPage.yourName")}{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Alex Morgan"
                      />
                    </div>
                    <div>
                      <Label>
                        {t("publicBookingPage.email")} <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="alex@company.com"
                      />
                    </div>
                  </div>

                  <div>
                    <Label>
                      {eventType.location_kind === "whatsapp"
                        ? t("publicBookingPage.whatsappNumber", "WhatsApp number (recommended)")
                        : t("publicBookingPage.phoneOptional")}
                    </Label>
                    <Input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+1 555 0100"
                    />
                  </div>

                  <CustomFieldsRenderer
                    questions={questions}
                    answers={answers}
                    onChange={setAnswers}
                  />

                  <div>
                    <Label>{t("publicBookingPage.anythingWeShouldKnowOptional")}</Label>
                    <Textarea
                      rows={3}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>

                  {paymentCfg.isPaid && (
                    <div className="rounded-control border border-border/80 bg-muted/35 px-4 py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-base">
                        <span className="font-medium flex items-center gap-1.5 text-foreground">
                          <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                          {t("publicBookingPage.bookingFee", "Booking fee")}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatBookingMoney(paymentCfg.amount, paymentCfg.currency)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {paymentCfg.instructions
                          ? paymentCfg.instructions
                          : paymentCfg.timing === "pay_later"
                            ? t(
                                "publicBookingPage.payLaterFormNotice",
                                "Your slot will be booked immediately and a secure payment link will be shown on the next screen.",
                              )
                            : t(
                                "publicBookingPage.payBeforeFormNotice",
                                "After clicking continue, you'll be taken to a secure payment link to pay {{amount}} and confirm this booking.",
                                {
                                  amount: formatBookingMoney(
                                    paymentCfg.amount,
                                    paymentCfg.currency,
                                  ),
                                },
                              )}
                      </p>
                    </div>
                  )}

                  <div className="flex items-start gap-2 pt-1">
                    <Checkbox
                      id="terms"
                      checked={agreed}
                      onCheckedChange={(v) => setAgreed(Boolean(v))}
                    />
                    <Label htmlFor="terms" className="font-normal leading-snug text-base">
                      {t("publicBookingPage.iAgreeToThe")}{" "}
                      <a href="/terms" className="underline" target="_blank" rel="noreferrer">
                        {t("publicBookingPage.terms")}
                      </a>{" "}
                      {t("publicBookingPage.and")}{" "}
                      <a href="/privacy" className="underline" target="_blank" rel="noreferrer">
                        {t("publicBookingPage.privacyPolicy")}
                      </a>
                      .
                    </Label>
                  </div>

                  <Button
                    className="w-full rounded-full text-white"
                    style={{ background: brand }}
                    onClick={submit}
                    disabled={submitting || !form.name || !form.email || !agreed || requiredMissing}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {paymentCfg.isPaid
                      ? paymentCfg.timing === "pay_later"
                        ? t("publicBookingPage.bookAndGetPaymentLink", {
                            defaultValue: "Book & get payment link · {{amount}}",
                            amount: formatBookingMoney(paymentCfg.amount, paymentCfg.currency),
                          })
                        : t("publicBookingPage.continueToPayment", {
                            defaultValue: "Continue to payment · {{amount}}",
                            amount: formatBookingMoney(paymentCfg.amount, paymentCfg.currency),
                          })
                      : t("publicBookingPage.confirmBooking")}
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-[1fr_240px]">
                  {/* Calendar pane */}
                  <div className="p-6">
                    <div className="flex items-center justify-between gap-2 mb-5">
                      <div className="font-semibold text-base">
                        {format(monthAnchor, "MMMM yyyy")}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!isCurrentMonth && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3 text-xs"
                            onClick={() => setMonthAnchor(startOfMonth(new Date()))}
                          >
                            {t("publicBookingPage.today", "Today")}
                          </Button>
                        )}
                        <Button
                          size="iconSM"
                          variant="outline"
                          className="rounded-full"
                          onClick={() => setMonthAnchor(addMonths(monthAnchor, -1))}
                          disabled={isBefore(startOfMonth(monthAnchor), startOfMonth(new Date()))}
                          aria-label={t("publicBookingPage.previousMonth")}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                          size="iconSM"
                          variant="outline"
                          className="rounded-full"
                          onClick={() => setMonthAnchor(addMonths(monthAnchor, 1))}
                          aria-label={t("publicBookingPage.nextMonth")}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 font-medium uppercase text-[11px]  text-muted-foreground mb-2">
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
                        const isToday = isSameDay(d, new Date());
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
                              "relative h-10 w-full rounded-full text-base flex flex-col items-center justify-center transition-all",
                              isSel
                                ? "text-white font-semibold shadow-sm"
                                : available
                                  ? "bg-muted/65 text-foreground font-semibold hover:bg-muted cursor-pointer"
                                  : inMonth
                                    ? "text-muted-foreground/55 cursor-not-allowed"
                                    : "text-muted-foreground/30 cursor-not-allowed",
                              isToday && !isSel ? "ring-1 ring-border" : "",
                            ].join(" ")}
                            style={isSel ? { background: brand } : undefined}
                            aria-label={format(d, "PPP")}
                          >
                            <span>{format(d, "d")}</span>
                            {available && (
                              <span
                                className="absolute bottom-1 h-1 w-1 rounded-full"
                                style={{ background: isSel ? "#ffffff" : brand }}
                                aria-hidden
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {!loadingSlots && !hasAnySlotsInMonth && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-border/70 bg-muted/35 px-3.5 py-2.5 text-xs">
                        <span className="text-muted-foreground">
                          {t("publicBookingPage.noAvailableTimesLeftInMonth", {
                            defaultValue: "No available times left in {{month}}.",
                            month: format(monthAnchor, "MMMM"),
                          })}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full px-3 text-xs"
                          onClick={() => setMonthAnchor(addMonths(monthAnchor, 1))}
                        >
                          {format(addMonths(monthAnchor, 1), "MMMM")}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Time slots pane */}
                  <div className="border-t md:border-t-0 md:border-l border-border/70 p-6 flex flex-col">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="text-base font-semibold">
                        {selectedDay ? format(selectedDay, "EEE, MMM d") : "Pick a day"}
                      </div>
                      {selectedDay && !loadingSlots && slotsForSelectedDay.length > 0 && (
                        <Badge variant="secondary" className="text-[11px] tabular-nums">
                          {slotsForSelectedDay.length}
                        </Badge>
                      )}
                    </div>

                    {loadingSlots ? (
                      <div className="flex-1 flex items-center justify-center py-8 text-base text-muted-foreground gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t("publicBookingPage.loadingTimes")}
                      </div>
                    ) : selectedDay ? (
                      slotsForSelectedDay.length === 0 ? (
                        <p className="text-base text-muted-foreground">
                          {t("publicBookingPage.noTimesAvailableOnThis")}
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                          {slotsForSelectedDay.map((s) => (
                            <Button
                              key={s.start_at}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full h-9 rounded-full justify-center font-medium"
                              onClick={() => setSelectedSlot(s.start_at)}
                            >
                              {formatSlotTime(s.start_at, tz, timeFormat === "12h")}
                            </Button>
                          ))}
                        </div>
                      )
                    ) : (
                      <p className="text-base text-muted-foreground">
                        {t("publicBookingPage.availableDaysAreHighlightedPick")}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </main>
          </div>
        </Card>

        <p className="mt-5 text-xs text-center text-muted-foreground">
          {t("publicBookingPage.poweredBy")}{" "}
          <span className="font-medium text-foreground">
            <Brand />
          </span>
        </p>
      </div>
    </div>
  );
}

function TopBar({ brand }: { brand: string }) {
  const { t } = useTranslation("public");
  return (
    <header className="border-b bg-background/85 backdrop-blur sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 md:px-8 h-header flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="h-9 w-9 rounded-full flex items-center justify-center text-white shadow-sm"
            style={{ background: brand }}
          >
            <CalendarIcon className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold">{t("topBar.bookAMeeting")}</span>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}

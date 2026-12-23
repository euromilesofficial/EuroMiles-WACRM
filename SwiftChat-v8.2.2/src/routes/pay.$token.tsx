import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Info,
  Video,
  Copy,
  ExternalLink,
  Calendar as CalendarIcon,
  MessageCircle,
  Mail,
} from "lucide-react";
import { useTranslation } from "react-i18next";

type PublicPayLink = {
  token: string;
  provider: string;
  amount: number;
  currency: string;
  description: string | null;
  status: string;
  expires_at: string | null;
  paid_at: string | null;
  hosted_url: string | null;
  instructions: string | null;
  appointment_manage_token: string | null;
  booking_slug: string | null;
  mode: "stripe_checkout" | "sandbox";
};

type UnlockedAppointment = {
  manage_token: string;
  status: string;
  start_at: string;
  end_at: string;
  location_kind: string | null;
  join_url: string | null;
  event_type_name: string | null;
  delivery?: {
    contact_linked?: boolean;
    conversation_logged?: boolean;
    calendar_synced?: boolean;
    channels?: string[];
  } | null;
};

const PROVIDER_LABELS: Record<string, string> = {
  stripe: "Stripe",
  paypal: "PayPal",
  paddle: "Paddle",
  razorpay: "Razorpay",
  paystack: "Paystack",
  flutterwave: "Flutterwave",
  mollie: "Mollie",
  mercadopago: "Mercado Pago",
  midtrans: "Midtrans",
};

export const Route = createFileRoute("/pay/$token")({
  component: PayPage,
  head: () => ({ meta: [{ title: "Secure Payment" }, { name: "robots", content: "noindex" }] }),
});

function PayPage() {
  const { t } = useTranslation("public");
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [completedAppt, setCompletedAppt] = useState<UnlockedAppointment | null>(null);
  const [copiedJoin, setCopiedJoin] = useState(false);

  const { data: payload, isLoading } = useQuery<{
    link: PublicPayLink | null;
    appointment: UnlockedAppointment | null;
  }>({
    queryKey: ["pay-link", token],
    queryFn: async () => {
      const res = await fetch(`/api/public/pay?token=${encodeURIComponent(token)}`);
      if (!res.ok) return { link: null, appointment: null };
      const j = (await res.json()) as {
        link?: PublicPayLink;
        appointment?: UnlockedAppointment | null;
      };
      return { link: j.link ?? null, appointment: j.appointment ?? null };
    },
  });

  const data = payload?.link ?? null;
  const unlockedAppt = completedAppt ?? payload?.appointment ?? null;

  // Auto-verify returning Stripe Checkout sessions if ?session_id=... is present.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId) return;
    let cancelled = false;
    setPaying(true);
    fetch("/api/public/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, action: "verify_stripe", session_id: sessionId }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        if (j?.ok) {
          if (j.appointment) setCompletedAppt(j.appointment as UnlockedAppointment);
          qc.invalidateQueries({ queryKey: ["pay-link", token] });
        } else if (j?.error) {
          setPayError(String(j.error));
        }
      })
      .catch(() => {
        if (!cancelled) setPayError("Could not verify payment status.");
      })
      .finally(() => {
        if (!cancelled) setPaying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, qc]);

  async function handlePay() {
    if (!data || paying) return;
    setPaying(true);
    setPayError(null);
    try {
      const res = await fetch("/api/public/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action: data.mode === "stripe_checkout" ? "start" : "confirm",
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        redirectUrl?: string;
        manage_token?: string | null;
        appointment?: UnlockedAppointment | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(j.error ?? "Payment failed");
      }
      if (j.redirectUrl) {
        window.location.href = j.redirectUrl;
        return;
      }
      if (j.appointment) setCompletedAppt(j.appointment);
      await qc.invalidateQueries({ queryKey: ["pay-link", token] });
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setPaying(false);
    }
  }

  const manageToken = unlockedAppt?.manage_token ?? data?.appointment_manage_token ?? null;
  const providerLabel = data ? (PROVIDER_LABELS[data.provider] ?? data.provider) : "Card";
  const isPaid = data?.status === "paid";
  const isActive = data?.status === "active";

  const joinUrl = unlockedAppt?.join_url ?? null;
  const shareMessage = unlockedAppt
    ? `${unlockedAppt.event_type_name ?? "Meeting"} — ${new Date(unlockedAppt.start_at).toLocaleString()}${joinUrl ? `\nJoin: ${joinUrl}` : ""}`
    : "";

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)] text-foreground">
      <Card className="max-w-md w-full p-8 space-y-6 rounded-[20px]">
        <div className="text-center space-y-2">
          <div
            className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center ${
              isPaid
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-primary/10 text-primary"
            }`}
          >
            {isPaid ? <CheckCircle2 className="h-6 w-6" /> : <CreditCard className="h-6 w-6" />}
          </div>
          <h1 className="text-xl font-semibold">
            {isPaid
              ? t("payPage.paymentCompleted", "Payment completed")
              : t("payPage.securePayment")}
          </h1>
        </div>

        {isLoading && <Skeleton className="h-32 w-full" />}
        {!isLoading && !data && (
          <p className="text-center text-base text-muted-foreground">
            {t("payPage.thisPaymentLinkWasNot")}
          </p>
        )}

        {data && (
          <>
            <div className="text-center">
              <div className="text-3xl font-bold tabular-nums">
                {data.currency} {Number(data.amount).toFixed(2)}
              </div>
              {data.description && (
                <p className="text-base text-muted-foreground mt-2">{data.description}</p>
              )}
              <Badge
                className="mt-3 capitalize"
                variant={isPaid ? "default" : isActive ? "secondary" : "destructive"}
              >
                {data.status}
              </Badge>
            </div>

            {data.instructions && !isPaid && (
              <div className="rounded-control border border-border/70 bg-muted/40 px-4 py-3 text-base space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-muted-foreground uppercase text-[11px] ">
                  <Info className="h-3.5 w-3.5" />
                  {t("payPage.paymentInstructions", "Payment instructions")}
                </div>
                <p className="text-foreground/90 whitespace-pre-line">{data.instructions}</p>
              </div>
            )}

            {payError && (
              <div className="rounded-control border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-base text-destructive">
                {payError}
              </div>
            )}

            {isPaid ? (
              <div className="space-y-3">
                {unlockedAppt && (
                  <div className="rounded-control border border-border/70 bg-muted/40 p-4 space-y-3 text-left">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-medium uppercase text-[11px] ">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {unlockedAppt.event_type_name ?? "Confirmed booking"}
                      </span>
                      {unlockedAppt.location_kind && (
                        <Badge variant="outline" className="capitalize text-[11px]">
                          {String(unlockedAppt.location_kind).replace(/_/g, " ")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-base font-medium text-foreground">
                      {new Date(unlockedAppt.start_at).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </div>

                    {joinUrl && (
                      <div className="space-y-2 pt-1">
                        <Button asChild className="w-full rounded-full" size="sm">
                          <a href={joinUrl} target="_blank" rel="noreferrer">
                            <Video className="h-4 w-4" />
                            {unlockedAppt.location_kind === "whatsapp"
                              ? t("payPage.openWhatsApp", "Open WhatsApp chat")
                              : t("payPage.joinMeetingNow", "Join / Start meeting")}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-full flex-1 text-xs"
                            onClick={() => {
                              navigator.clipboard.writeText(joinUrl);
                              setCopiedJoin(true);
                              setTimeout(() => setCopiedJoin(false), 2000);
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            {copiedJoin ? "Copied link" : "Copy meeting link"}
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="rounded-full text-xs"
                          >
                            <a
                              href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp
                            </a>
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="rounded-full text-xs"
                          >
                            <a
                              href={`mailto:?subject=${encodeURIComponent(
                                unlockedAppt.event_type_name ?? "Meeting link",
                              )}&body=${encodeURIComponent(shareMessage)}`}
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {t("payPage.emailShort", "Email")}
                            </a>
                          </Button>
                        </div>
                      </div>
                    )}

                    {unlockedAppt.delivery && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-muted-foreground">
                        {unlockedAppt.delivery.contact_linked && (
                          <Badge variant="outline">
                            {t("payPage.hostCrmSynced", "Host & CRM synced")}
                          </Badge>
                        )}
                        {unlockedAppt.delivery.calendar_synced && (
                          <Badge variant="outline">
                            {t("payPage.calendarInvited", "Calendar invited")}
                          </Badge>
                        )}
                        {(unlockedAppt.delivery.channels?.length ?? 0) > 0 && (
                          <Badge variant="outline">
                            {t("payPage.forwardedCount", {
                              defaultValue: "Forwarded ({{count}})",
                              count: unlockedAppt.delivery.channels?.length ?? 0,
                            })}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <p className="text-center text-base text-muted-foreground">
                  {manageToken
                    ? t(
                        "payPage.bookingConfirmedAfterPay",
                        "Thank you! Your payment is recorded and your booking is confirmed.",
                      )
                    : t("payPage.paymentRecorded", "Thank you! Your payment has been recorded.")}
                </p>
                {manageToken && (
                  <Button asChild variant="outline" className="w-full rounded-full" size="sm">
                    <Link to="/book/manage/$token" params={{ token: manageToken }}>
                      {t("payPage.viewBookingConfirmation", "Manage / reschedule booking")}
                    </Link>
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <Button
                  type="button"
                  className="w-full rounded-full"
                  size="lg"
                  disabled={!isActive || paying}
                  onClick={handlePay}
                >
                  {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("payPage.payWith")} {providerLabel}
                </Button>
                {manageToken && (
                  <Button asChild variant="ghost" size="sm" className="w-full rounded-full">
                    <Link to="/book/manage/$token" params={{ token: manageToken }}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {t("payPage.backToBooking", "Back to booking details")}
                    </Link>
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-3 w-3" />
              <span>{t("payPage.paymentsAreEncryptedAndProcessed")}</span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

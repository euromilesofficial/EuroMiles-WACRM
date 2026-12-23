export type BookingPaymentTiming = "before_booking" | "pay_later";
export type BookingPaymentStatus = "unpaid" | "paid";

export interface EventPaymentConfig {
  isPaid: boolean;
  amount: number;
  currency: string;
  timing: BookingPaymentTiming;
  paymentUrl: string | null;
  instructions: string | null;
}

export interface AppointmentPaymentState {
  required: boolean;
  amount: number;
  currency: string;
  timing: BookingPaymentTiming;
  status: BookingPaymentStatus;
  payment_url: string | null;
  payment_link_token: string | null;
  instructions: string | null;
  provider: string | null;
  paid_at: string | null;
}

export function formatBookingMoney(amount: number, currency?: string | null): string {
  const code = (currency || "USD").toUpperCase();
  const formatted = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `${formatted} ${code}`;
}

export function extractEventPaymentConfig(eventType: {
  price?: number | string | null;
  currency?: string | null;
  location_details?: Record<string, unknown> | null;
}): EventPaymentConfig {
  const numPrice = eventType.price != null ? Number(eventType.price) : 0;
  const isPaid = Number.isFinite(numPrice) && numPrice > 0;
  const details =
    eventType.location_details && typeof eventType.location_details === "object"
      ? eventType.location_details
      : {};
  const timingRaw = details.payment_timing;
  const timing: BookingPaymentTiming = timingRaw === "pay_later" ? "pay_later" : "before_booking";
  const urlRaw = typeof details.payment_url === "string" ? details.payment_url.trim() : "";
  const instrRaw =
    typeof details.payment_instructions === "string" ? details.payment_instructions.trim() : "";

  return {
    isPaid,
    amount: isPaid ? numPrice : 0,
    currency: (eventType.currency || "USD").toUpperCase(),
    timing,
    paymentUrl: urlRaw || null,
    instructions: instrRaw || null,
  };
}

export function extractAppointmentPaymentState(
  appt:
    | { location_details?: Record<string, unknown> | null; status?: string | null }
    | null
    | undefined,
  eventType?: {
    price?: number | string | null;
    currency?: string | null;
    location_details?: Record<string, unknown> | null;
  } | null,
): AppointmentPaymentState | null {
  const details =
    appt?.location_details && typeof appt.location_details === "object"
      ? appt.location_details
      : {};
  const raw =
    details.payment && typeof details.payment === "object"
      ? (details.payment as Record<string, unknown>)
      : null;

  if (raw && raw.required) {
    const amount = Number(raw.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return {
      required: true,
      amount,
      currency: String(raw.currency || "USD").toUpperCase(),
      timing: raw.timing === "pay_later" ? "pay_later" : "before_booking",
      status: raw.status === "paid" ? "paid" : "unpaid",
      payment_url: typeof raw.payment_url === "string" && raw.payment_url ? raw.payment_url : null,
      payment_link_token:
        typeof raw.payment_link_token === "string" && raw.payment_link_token
          ? raw.payment_link_token
          : null,
      instructions:
        typeof raw.instructions === "string" && raw.instructions ? raw.instructions : null,
      provider: typeof raw.provider === "string" && raw.provider ? raw.provider : null,
      paid_at: typeof raw.paid_at === "string" && raw.paid_at ? raw.paid_at : null,
    };
  }

  if (eventType) {
    const cfg = extractEventPaymentConfig(eventType);
    if (!cfg.isPaid) return null;
    return {
      required: true,
      amount: cfg.amount,
      currency: cfg.currency,
      timing: cfg.timing,
      status: "unpaid",
      payment_url: cfg.paymentUrl,
      payment_link_token: null,
      instructions: cfg.instructions,
      provider: null,
      paid_at: null,
    };
  }

  return null;
}

export function isAwaitingPaymentConfirmation(
  appt:
    | { status?: string | null; location_details?: Record<string, unknown> | null }
    | null
    | undefined,
): boolean {
  const pay = extractAppointmentPaymentState(appt);
  if (!pay || !pay.required) return false;
  return appt?.status === "pending" && pay.timing === "before_booking" && pay.status !== "paid";
}

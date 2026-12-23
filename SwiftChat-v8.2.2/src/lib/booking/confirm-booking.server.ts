/**
 * Post-confirmation / post-payment booking orchestrator.
 *
 * Ensures that once a booking is confirmed (either immediately for free / pay_later
 * bookings or after payment completion):
 *  1. The attendee is matched or created as a CRM Contact (`contact_id` linked).
 *  2. Any active CRM Inbox conversation gets an internal timeline note containing
 *     the schedule, channel/join link, manage link, and payment status.
 *  3. Connected host calendars (Google / Microsoft) receive the calendar event.
 *  4. Notifications (`email` / `whatsapp` / host `in_app`) & reminders are dispatched.
 *  5. Delivery status is recorded onto `location_details.delivery` for UI transparency.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { sbAny } from "@/lib/supabase/untyped";
import { extractAppointmentPaymentState, formatBookingMoney } from "./payment";

export interface BookingDeliverySummary {
  contact_linked: boolean;
  conversation_logged: boolean;
  calendar_synced: boolean;
  channels: string[];
  forwarded_at: string;
}

export async function finalizeConfirmedBooking(
  admin: SupabaseClient,
  appointmentId: string,
): Promise<BookingDeliverySummary> {
  const { data: row } = await sbAny(admin)
    .from("booking_appointments")
    .select(
      "id, workspace_id, event_type_id, host_id, contact_id, source_conversation_id, customer_name, customer_email, customer_phone, customer_timezone, start_at, end_at, status, location_kind, location_details, join_url, external_calendar_events, manage_token, booking_event_types(name)",
    )
    .eq("id", appointmentId)
    .maybeSingle();

  const summary: BookingDeliverySummary = {
    contact_linked: false,
    conversation_logged: false,
    calendar_synced: false,
    channels: [],
    forwarded_at: new Date().toISOString(),
  };

  if (!row) return summary;

  const appt = row as {
    id: string;
    workspace_id: string;
    event_type_id: string | null;
    host_id: string | null;
    contact_id: string | null;
    source_conversation_id: string | null;
    customer_name: string;
    customer_email: string | null;
    customer_phone: string | null;
    customer_timezone: string;
    start_at: string;
    end_at: string;
    status: string;
    location_kind: string | null;
    location_details: Record<string, unknown> | null;
    join_url: string | null;
    external_calendar_events: Record<string, string> | null;
    manage_token: string;
    booking_event_types?: { name?: string | null } | null;
  };

  // 1. Link or create CRM Contact
  let contactId = appt.contact_id;
  try {
    if (!contactId && (appt.customer_email || appt.customer_phone)) {
      if (appt.customer_email) {
        const { data: byEmail } = await sbAny(admin)
          .from("contacts")
          .select("id")
          .eq("workspace_id", appt.workspace_id)
          .eq("email", appt.customer_email)
          .is("deleted_at", null)
          .limit(1)
          .maybeSingle();
        contactId = (byEmail as { id?: string } | null)?.id ?? null;
      }
      if (!contactId && appt.customer_phone) {
        const { data: byPhone } = await sbAny(admin)
          .from("contacts")
          .select("id")
          .eq("workspace_id", appt.workspace_id)
          .or(`phone.eq.${appt.customer_phone},whatsapp.eq.${appt.customer_phone}`)
          .is("deleted_at", null)
          .limit(1)
          .maybeSingle();
        contactId = (byPhone as { id?: string } | null)?.id ?? null;
      }
    }

    if (!contactId) {
      const { data: ws } = await sbAny(admin)
        .from("workspaces")
        .select("organization_id")
        .eq("id", appt.workspace_id)
        .maybeSingle();
      const orgId = (ws as { organization_id?: string | null } | null)?.organization_id ?? null;
      const { data: created } = await sbAny(admin)
        .from("contacts")
        .insert({
          workspace_id: appt.workspace_id,
          organization_id: orgId,
          name: appt.customer_name,
          display_name: appt.customer_name,
          email: appt.customer_email ?? null,
          phone: appt.customer_phone ?? null,
          whatsapp: appt.location_kind === "whatsapp" ? (appt.customer_phone ?? null) : null,
          timezone: appt.customer_timezone || "UTC",
          source: "booking",
          owner_id: appt.host_id ?? null,
        })
        .select("id")
        .single();
      contactId = (created as { id?: string } | null)?.id ?? null;
    }

    if (contactId && contactId !== appt.contact_id) {
      await sbAny(admin)
        .from("booking_appointments")
        .update({ contact_id: contactId })
        .eq("id", appt.id);
    }
    if (contactId) summary.contact_linked = true;
  } catch (e) {
    console.error("[booking-confirm] contact link failed", e);
  }

  // 2. Forward internal booking summary note into active CRM Inbox conversation (if present)
  try {
    let conversationId = appt.source_conversation_id;
    if (!conversationId && contactId) {
      const { data: conv } = await sbAny(admin)
        .from("conversations")
        .select("id")
        .eq("workspace_id", appt.workspace_id)
        .eq("contact_id", contactId)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      conversationId = (conv as { id?: string } | null)?.id ?? null;
    }
    if (conversationId) {
      const pay = extractAppointmentPaymentState(appt);
      const payLine = pay
        ? `\nPayment: ${formatBookingMoney(pay.amount, pay.currency)} (${pay.status})`
        : "";
      const linkLine = appt.join_url ? `\nJoin link: ${appt.join_url}` : "";
      const title = appt.booking_event_types?.name ?? "Appointment";
      await sbAny(admin)
        .from("messages")
        .insert({
          workspace_id: appt.workspace_id,
          conversation_id: conversationId,
          direction: "outbound",
          is_internal: true,
          message_type: "text",
          status: "sent",
          sent_by: appt.host_id ?? null,
          body: `Confirmed ${title} for ${appt.customer_name} on ${new Date(appt.start_at).toUTCString()}.${payLine}${linkLine}\nManage: /book/manage/${appt.manage_token}`,
          metadata: {
            kind: "booking.confirmed",
            appointment_id: appt.id,
            join_url: appt.join_url,
          },
        });
      if (!appt.source_conversation_id) {
        await sbAny(admin)
          .from("booking_appointments")
          .update({ source_conversation_id: conversationId })
          .eq("id", appt.id);
      }
      summary.conversation_logged = true;
    }
  } catch (e) {
    console.error("[booking-confirm] conversation note failed", e);
  }

  // 3. Push event to host's connected external calendars (Google / Microsoft)
  try {
    const { pushAppointmentToCalendars } = await import("./calendar-sync-engine.server");
    const pushed = await pushAppointmentToCalendars({
      id: appt.id,
      workspace_id: appt.workspace_id,
      host_id: appt.host_id,
      customer_name: appt.customer_name,
      customer_email: appt.customer_email,
      start_at: appt.start_at,
      end_at: appt.end_at,
      location_kind: appt.location_kind,
      location_details: appt.location_details,
      join_url: appt.join_url,
      external_calendar_events: appt.external_calendar_events,
      event_type_title: appt.booking_event_types?.name ?? null,
    });
    if (Object.keys(pushed).length > 0) summary.calendar_synced = true;
  } catch (e) {
    console.error("[booking-confirm] calendar sync failed", e);
  }

  // 4. Send notifications + schedule reminders
  try {
    const { sendAppointmentNotification, scheduleAppointmentReminders } =
      await import("./notifications-engine.server");
    const notifyRes = await sendAppointmentNotification(admin, appt.id, "confirmation");
    summary.channels = notifyRes.channels;
    await scheduleAppointmentReminders(admin, appt.id);
  } catch (e) {
    console.error("[booking-confirm] notifications failed", e);
  }

  // 5. Persist delivery summary on appointment location_details
  try {
    const details =
      appt.location_details && typeof appt.location_details === "object"
        ? appt.location_details
        : {};
    await sbAny(admin)
      .from("booking_appointments")
      .update({
        location_details: {
          ...details,
          delivery: summary,
        },
      })
      .eq("id", appt.id);
  } catch (e) {
    console.error("[booking-confirm] delivery status persist failed", e);
  }

  return summary;
}

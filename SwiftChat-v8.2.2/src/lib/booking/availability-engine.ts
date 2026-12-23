/**
 * Availability engine — computes free slot ranges for an event type over a date
 * range, taking weekly schedules, date overrides, existing bookings, buffers,
 * min-notice and max-advance windows into account.
 *
 * All times stored & returned as ISO UTC; the caller applies the customer TZ.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AvailabilitySlot {
  host_id: string;
  start_at: string;
  end_at: string;
}

interface AvailabilityRules {
  use_default_schedule?: boolean;
  weekly_hours?: WeeklySlot[];
  date_range_start?: string | null;
  date_range_end?: string | null;
}

interface EventType {
  id: string;
  workspace_id: string;
  duration_minutes: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  min_notice_minutes: number;
  max_advance_days: number;
  availability_rules?: AvailabilityRules | null;
}

const DEFAULT_FALLBACK_WEEKLY: WeeklySlot[] = [1, 2, 3, 4, 5].map((day_of_week) => ({
  day_of_week,
  start_time: "09:00:00",
  end_time: "17:00:00",
}));

interface WeeklySlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
}
interface HostSchedule {
  host_id: string;
  timezone: string;
  weekly: WeeklySlot[];
  overrides: Array<{
    override_date: string;
    is_blocked: boolean;
    start_time: string | null;
    end_time: string | null;
  }>;
  busy: Array<{ start_at: string; end_at: string }>;
}

function addMinutes(d: Date, m: number) {
  return new Date(d.getTime() + m * 60_000);
}
function parseTimeOnDate(date: Date, hhmm: string): Date {
  const [h, m, s] = hhmm.split(":").map(Number);
  const out = new Date(date);
  out.setUTCHours(h, m, s || 0, 0);
  return out;
}
function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function computeAvailability(
  supabase: SupabaseClient,
  eventTypeId: string,
  fromISO: string,
  toISO: string,
): Promise<AvailabilitySlot[]> {
  const { data: et } = await supabase
    .from("booking_event_types")
    .select(
      "id, workspace_id, duration_minutes, buffer_before_minutes, buffer_after_minutes, min_notice_minutes, max_advance_days, availability_rules, is_active",
    )
    .eq("id", eventTypeId)
    .maybeSingle();
  if (!et || !et.is_active) return [];
  const eventType = et as EventType;

  const { data: hostsData } = await supabase
    .from("booking_event_type_hosts")
    .select(
      "host_id, schedule_id, priority, booking_availability_schedules(timezone, booking_availability_slots(day_of_week, start_time, end_time))",
    )
    .eq("event_type_id", eventTypeId)
    .order("priority", { ascending: true });

  const now = new Date();
  let fromMs = Math.max(
    new Date(fromISO).getTime(),
    addMinutes(now, eventType.min_notice_minutes).getTime(),
  );
  const maxTo = addMinutes(now, eventType.max_advance_days * 24 * 60);
  let toMs = Math.min(new Date(toISO).getTime(), maxTo.getTime());

  const rules = eventType.availability_rules;
  if (rules?.date_range_start) {
    fromMs = Math.max(fromMs, new Date(`${rules.date_range_start}T00:00:00.000Z`).getTime());
  }
  if (rules?.date_range_end) {
    toMs = Math.min(toMs, new Date(`${rules.date_range_end}T23:59:59.999Z`).getTime());
  }
  const from = new Date(fromMs);
  const to = new Date(toMs);
  if (to <= from) return [];

  // Fallback schedule when a host has no explicit schedule_id attached.
  let workspaceDefaultSchedule: { timezone?: string; slots: WeeklySlot[] } | null = null;
  const customWeekly =
    rules?.use_default_schedule === false &&
    Array.isArray(rules.weekly_hours) &&
    rules.weekly_hours.length > 0
      ? rules.weekly_hours
      : null;

  if (!customWeekly) {
    type HostRowShape = {
      booking_availability_schedules?: {
        booking_availability_slots?: WeeklySlot[] | null;
      } | null;
    };
    const needsFallback = ((hostsData ?? []) as HostRowShape[]).some(
      (r) => !r.booking_availability_schedules?.booking_availability_slots?.length,
    );
    if (needsFallback) {
      const { data: defSched } = await supabase
        .from("booking_availability_schedules")
        .select("timezone, booking_availability_slots(day_of_week, start_time, end_time)")
        .eq("workspace_id", eventType.workspace_id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const typedSched = defSched as {
        timezone?: string | null;
        booking_availability_slots?: WeeklySlot[] | null;
      } | null;
      const defSlots = typedSched?.booking_availability_slots ?? [];
      workspaceDefaultSchedule = {
        timezone: typedSched?.timezone ?? "UTC",
        slots: defSlots.length > 0 ? defSlots : DEFAULT_FALLBACK_WEEKLY,
      };
    }
  }

  const hosts: HostSchedule[] = [];
  for (const row of (hostsData ?? []) as any[]) {
    const sched = row.booking_availability_schedules;
    const schedSlots = (sched?.booking_availability_slots ?? []) as WeeklySlot[];
    const weekly = customWeekly
      ? customWeekly
      : schedSlots.length > 0
        ? schedSlots
        : (workspaceDefaultSchedule?.slots ?? DEFAULT_FALLBACK_WEEKLY);
    hosts.push({
      host_id: row.host_id,
      timezone: sched?.timezone ?? workspaceDefaultSchedule?.timezone ?? "UTC",
      weekly,
      overrides: [],
      busy: [],
    });
  }
  if (hosts.length === 0) return [];

  const hostIds = hosts.map((h) => h.host_id);

  const { data: overrides } = await supabase
    .from("booking_availability_overrides")
    .select("host_id, override_date, is_blocked, start_time, end_time")
    .in("host_id", hostIds)
    .gte("override_date", toDateOnly(from))
    .lte("override_date", toDateOnly(to));
  for (const o of (overrides ?? []) as any[]) {
    const h = hosts.find((x) => x.host_id === o.host_id);
    if (h) h.overrides.push(o);
  }

  const { data: busyRows } = await supabase
    .from("booking_appointments")
    .select("host_id, start_at, end_at, status")
    .in("host_id", hostIds)
    .in("status", ["pending", "confirmed"])
    .lt("start_at", to.toISOString())
    .gt("end_at", from.toISOString());
  for (const b of (busyRows ?? []) as any[]) {
    const h = hosts.find((x) => x.host_id === b.host_id);
    if (h) h.busy.push({ start_at: b.start_at, end_at: b.end_at });
  }

  // Subtract busy time cached from connected external calendars
  // (Google / Microsoft / Apple ICS via the provider abstraction layer).
  const { data: extBusy } = await supabase
    .from("calendar_busy_cache")
    .select("host_id, start_at, end_at")
    .in("host_id", hostIds)
    .lt("start_at", to.toISOString())
    .gt("end_at", from.toISOString());
  for (const b of (extBusy ?? []) as Array<{ host_id: string; start_at: string; end_at: string }>) {
    const h = hosts.find((x) => x.host_id === b.host_id);
    if (h) h.busy.push({ start_at: b.start_at, end_at: b.end_at });
  }

  const slots: AvailabilitySlot[] = [];
  const step = eventType.duration_minutes;
  const bBefore = eventType.buffer_before_minutes;
  const bAfter = eventType.buffer_after_minutes;

  for (const host of hosts) {
    for (
      let day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
      day <= to;
      day = addMinutes(day, 24 * 60)
    ) {
      const dateStr = toDateOnly(day);
      const dow = day.getUTCDay();

      const override = host.overrides.find((o) => o.override_date === dateStr);
      let windows: Array<{ start: string; end: string }> = [];
      if (override) {
        if (override.is_blocked) continue;
        if (override.start_time && override.end_time)
          windows = [{ start: override.start_time, end: override.end_time }];
      } else {
        windows = host.weekly
          .filter((w) => w.day_of_week === dow)
          .map((w) => ({ start: w.start_time, end: w.end_time }));
      }

      for (const w of windows) {
        let cursor = parseTimeOnDate(day, w.start);
        const windowEnd = parseTimeOnDate(day, w.end);
        while (addMinutes(cursor, step) <= windowEnd) {
          const slotStart = cursor;
          const slotEnd = addMinutes(slotStart, step);
          const blockStart = addMinutes(slotStart, -bBefore);
          const blockEnd = addMinutes(slotEnd, bAfter);

          if (slotStart < from) {
            cursor = addMinutes(cursor, step);
            continue;
          }
          if (slotEnd > to) break;

          const conflict = host.busy.some((b) => {
            const bs = new Date(b.start_at);
            const be = new Date(b.end_at);
            return bs < blockEnd && be > blockStart;
          });
          if (!conflict) {
            slots.push({
              host_id: host.host_id,
              start_at: slotStart.toISOString(),
              end_at: slotEnd.toISOString(),
            });
          }
          cursor = addMinutes(cursor, step);
        }
      }
    }
  }

  slots.sort((a, b) => a.start_at.localeCompare(b.start_at));
  return slots;
}

/** Group slots by start time (round-robin picks first host per timeslot). */
export function dedupeSlotsByStart(slots: AvailabilitySlot[]): AvailabilitySlot[] {
  const seen = new Set<string>();
  const out: AvailabilitySlot[] = [];
  for (const s of slots) {
    if (seen.has(s.start_at)) continue;
    seen.add(s.start_at);
    out.push(s);
  }
  return out;
}

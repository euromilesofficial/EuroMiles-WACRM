/**
 * Calendar maths for `trigger.contact.date_field` (annual, per-contact dates
 * such as birthdays, visa expiries and intake deadlines).
 *
 * Pure: no database, no clock of its own — `today` is always injected so the
 * leap-year and offset rules can be unit-tested deterministically.
 *
 * Rules:
 *   - Dates are compared by month/day for annual recurrence.
 *   - Feb 29 occurrences fall back to Feb 28 in non-leap years.
 *   - Offsets are whole days (`days_before` / `days_after`) or whole hours
 *     (`hours_before` / `hours_after`); hours are floored to a day when the
 *     trigger is evaluated by the daily scanner, and used exactly by
 *     `nextOccurrence` for schedule display.
 */

export type DateFieldWhen = "on_date" | "days_before" | "days_after" | "hours_before" | "hours_after";

export const DATE_FIELD_WHEN_VALUES: DateFieldWhen[] = [
  "on_date",
  "days_before",
  "days_after",
  "hours_before",
  "hours_after",
];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  // month is 1-12
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Resolves the calendar date an annual value occurs on for a given year,
 * clamping Feb 29 to Feb 28 when the year is not a leap year.
 * Returns `null` when the input is not a usable `YYYY-MM-DD` date.
 */
export function occurrenceForYear(isoDate: string, year: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? "").trim());
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;

  const maxDay = daysInMonth(year, month);
  let resolvedDay = Math.min(day, maxDay);
  // Feb 29 in a non-leap year lands on Feb 28 (maxDay is already 28 there),
  // which is exactly the documented fallback. Guard against impossible dates
  // in *any* month (e.g. 31 April) by clamping to the last day of that month.
  if (resolvedDay < 1) resolvedDay = 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(resolvedDay).padStart(2, "0")}`;
}

/** Signed day offset implied by `when` + `offset` (`days_before 3` ⇒ -3). */
export function offsetDays(when: DateFieldWhen | string, offset: unknown): number {
  const n = Math.abs(Math.trunc(Number(offset) || 0));
  switch (when) {
    case "days_before":
      return -n;
    case "days_after":
      return n;
    case "hours_before":
      return -Math.floor(n / 24);
    case "hours_after":
      return Math.floor(n / 24);
    case "on_date":
    default:
      return 0;
  }
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * The date an annual value *fires on*, for the year that contains `today`.
 *
 * Example: birthday `1990-03-01`, `when = days_before`, `offset = 3`,
 * evaluated with `today = 2026-02-25` ⇒ `2026-02-26`.
 */
export function fireDateForToday(
  value: string | null | undefined,
  when: DateFieldWhen | string,
  offset: unknown,
  today: string,
): string | null {
  if (!value) return null;
  const year = Number(String(today).slice(0, 4));
  if (!Number.isInteger(year)) return null;
  const occurrence = occurrenceForYear(String(value), year);
  if (!occurrence) return null;
  return addDays(occurrence, offsetDays(when, offset));
}

/**
 * True when this trigger should fire today for the given stored value.
 * Also matches across the year boundary (e.g. a Jan 1 birthday with a
 * 5-day-before offset fires on Dec 27 of the *previous* year).
 */
export function isDueToday(
  value: string | null | undefined,
  when: DateFieldWhen | string,
  offset: unknown,
  today: string,
): boolean {
  if (!value) return false;
  if (fireDateForToday(value, when, offset, today) === today) return true;

  // Year-boundary check: evaluate the neighbour years' occurrences too.
  const year = Number(String(today).slice(0, 4));
  for (const y of [year - 1, year + 1]) {
    const occurrence = occurrenceForYear(String(value), y);
    if (!occurrence) continue;
    if (addDays(occurrence, offsetDays(when, offset)) === today) return true;
  }
  return false;
}

/** `"09:30"` ⇒ minutes since midnight; `null` when malformed. */
export function parseTimeOfDay(raw: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  if (!Number.isInteger(min) || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * True when `nowMinutes` (minutes since midnight in the workspace timezone)
 * has reached the configured send time. The daily scanner runs hourly, so this
 * is "due now or overdue today", never "exactly this minute".
 */
export function isPastTimeOfDay(timeOfDay: unknown, nowMinutes: number): boolean {
  const target = parseTimeOfDay(timeOfDay);
  if (target === null) return true; // no/garbled time configured ⇒ fire on first scan
  return nowMinutes >= target;
}

/**
 * Answer validation for `control.ask_question`.
 *
 * Pure and dependency-free so it can be unit-tested without a database and
 * imported from the builder UI for client-side previews.
 */

export type AnswerValidation =
  | "any"
  | "not_empty"
  | "one_of"
  | "regex"
  | "number"
  | "date";

export type ValidateAnswerOptions = {
  validation?: AnswerValidation | string | null;
  /** Comma- or newline-separated list for `one_of` (case-insensitive). */
  options?: string | null;
  /** Pattern body for `regex` (with or without surrounding slashes/flags). */
  pattern?: string | null;
  /**
   * IANA timezone of the workspace (`organizations.timezone`). Only consulted
   * for inputs that carry an explicit UTC offset — a bare calendar date is
   * taken as written, which is what a customer typing "1 August" means.
   *
   * Omitted ⇒ UTC. Never the server's local zone: that is how the old
   * implementation silently shifted dates by a day.
   */
  timezone?: string | null;
};

export type AnswerValidationResult = {
  valid: boolean;
  /** Trimmed answer, or `""` when the raw value was empty. */
  value: string;
  /** Machine-readable reason, `null` when valid. */
  reason:
    | null
    | "empty"
    | "not_in_options"
    | "pattern_mismatch"
    | "not_a_number"
    | "not_a_date"
    | "invalid_pattern";
};

/** Splits a free-text option list on commas and newlines, trimming empties. */
export function parseOptions(options: string | null | undefined): string[] {
  if (!options) return [];
  return options
    .split(/[,\n]/)
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

/**
 * Compiles a user-supplied regex safely. Accepts `/body/flags` or a bare body;
 * an unusable pattern yields `null` rather than throwing into the engine.
 */
export function compileAnswerPattern(pattern: string | null | undefined): RegExp | null {
  if (!pattern) return null;
  const trimmed = pattern.trim();
  if (!trimmed) return null;
  const slashForm = /^\/(.*)\/([a-z]*)$/s.exec(trimmed);
  const body = slashForm ? slashForm[1] : trimmed;
  const flags = slashForm ? slashForm[2].replace(/[gy]/g, "") : "";
  try {
    return new RegExp(body, flags);
  } catch {
    return null;
  }
}

/* ─────────────────────────── Date answers ─────────────────────────── */

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** `YYYY-MM-DD` from validated numeric parts, or `null` for an impossible date. */
function ymd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The calendar date `date` falls on in `timeZone` (default UTC).
 * Used only for inputs that name an exact instant; a wall-clock date never
 * needs it.
 */
function ymdInZone(date: Date, timeZone: string): string | null {
  const parts = (tz: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
  let resolved: Intl.DateTimeFormatPart[];
  try {
    resolved = parts(timeZone);
  } catch {
    // Invalid/legacy timezone string: fall back to UTC rather than shifting
    // into whatever zone the server happens to run in.
    resolved = parts("UTC");
  }
  const get = (type: string) => Number(resolved.find((p) => p.type === type)?.value ?? NaN);
  return ymd(get("year"), get("month"), get("day"));
}

/** True when the string pins an instant rather than naming a calendar day. */
function hasExplicitOffset(value: string): boolean {
  return /(?:z|[+-]\d{2}:?\d{2})$/i.test(value.trim()) || /\bGMT[+-]\d/i.test(value);
}

/**
 * Normalises a customer's date answer to `YYYY-MM-DD`.
 *
 * The bug this replaces: `new Date(value).toISOString().slice(0, 10)` renders
 * the instant in **UTC**, so a date parsed as local midnight anywhere east of
 * UTC came back a day earlier — `"August 1, 2026"` became `2026-07-31` in
 * IST (UTC+5:30). Dates are now taken apart as written:
 *
 *   1. `YYYY-MM-DD` / `YYYY/MM/DD` → used verbatim (after a real-date check).
 *   2. `August 1, 2026`, `1 August 2026`, `Aug 1 2026` → month-name mapping,
 *      so no `Date` parsing and no timezone can intervene.
 *   3. Anything else `Date.parse` understands (`01/08/2026`, ISO with `Z` or
 *      `+05:30`) → parsed, then read back in the *workspace* timezone for
 *      explicit instants and in the runtime's own calendar otherwise, which
 *      is exactly the day the input named.
 */
export function resolveAnswerDate(raw: unknown, timezone?: string | null): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;

  // 1. ISO-ish, unambiguous field order.
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value);
  if (iso) return ymd(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  // 2. Month-name forms: "August 1, 2026" / "1 August 2026" / "Aug 1 2026".
  const monthFirst = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(value);
  if (monthFirst) {
    const month = MONTH_NAMES[monthFirst[1].toLowerCase()];
    return month ? ymd(Number(monthFirst[3]), month, Number(monthFirst[2])) : null;
  }
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(value);
  if (dayFirst) {
    const month = MONTH_NAMES[dayFirst[2].toLowerCase()];
    return month ? ymd(Number(dayFirst[3]), month, Number(dayFirst[1])) : null;
  }

  // 3. Fall back to the platform parser, but never render the result in UTC.
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  const date = new Date(parsed);
  if (hasExplicitOffset(value)) return ymdInZone(date, timezone?.trim() || "UTC");
  // A wall-clock string parses at local midnight, so the runtime's own
  // calendar fields are the day that was written — in every timezone.
  return ymd(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * Validates one inbound answer against the node's configured rule.
 * Dates accept `YYYY-MM-DD` and anything `Date.parse` understands; numbers
 * accept `1`, `1.5`, `-3`, `1,5` and reject `12abc`.
 */
export function validateAnswer(
  raw: unknown,
  options: ValidateAnswerOptions = {},
): AnswerValidationResult {
  const value = String(raw ?? "").trim();
  const rule = (options.validation ?? "any") as AnswerValidation;

  switch (rule) {
    case "not_empty":
      return value
        ? { valid: true, value, reason: null }
        : { valid: false, value, reason: "empty" };

    case "one_of": {
      if (!value) return { valid: false, value, reason: "empty" };
      const allowed = parseOptions(options.options).map((o) => o.toLowerCase());
      if (allowed.length === 0) return { valid: true, value, reason: null };
      return allowed.includes(value.toLowerCase())
        ? { valid: true, value, reason: null }
        : { valid: false, value, reason: "not_in_options" };
    }

    case "regex": {
      if (!value) return { valid: false, value, reason: "empty" };
      const re = compileAnswerPattern(options.pattern);
      if (!re) return { valid: false, value, reason: "invalid_pattern" };
      return re.test(value)
        ? { valid: true, value, reason: null }
        : { valid: false, value, reason: "pattern_mismatch" };
    }

    case "number": {
      if (!value) return { valid: false, value, reason: "empty" };
      const normalised = value.replace(/,/g, ".");
      const numeric = /^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(normalised);
      return numeric && Number.isFinite(Number(normalised))
        ? { valid: true, value: normalised, reason: null }
        : { valid: false, value, reason: "not_a_number" };
    }

    case "date": {
      if (!value) return { valid: false, value, reason: "empty" };
      const iso = resolveAnswerDate(value, options.timezone);
      return iso
        ? { valid: true, value: iso, reason: null }
        : { valid: false, value, reason: "not_a_date" };
    }

    case "any":
    default:
      return { valid: true, value, reason: null };
  }
}

/** Human-readable retry hint appended to `retry_message` when one is not set. */
export function defaultRetryMessage(reason: AnswerValidationResult["reason"], options: string[]): string {
  switch (reason) {
    case "empty":
      return "I didn't catch that — could you send an answer?";
    case "not_in_options":
      return options.length
        ? `Please reply with one of: ${options.join(", ")}.`
        : "Sorry, that isn't one of the available options.";
    case "pattern_mismatch":
    case "invalid_pattern":
      return "That doesn't look right — could you try again?";
    case "not_a_number":
      return "Please reply with a number.";
    case "not_a_date":
      return "Please reply with a date (for example 2026-08-01).";
    default:
      return "Sorry, I didn't understand that.";
  }
}

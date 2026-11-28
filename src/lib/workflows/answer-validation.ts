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
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const parsed = Date.parse(value);
      return Number.isFinite(parsed)
        ? { valid: true, value: iso ? value : new Date(parsed).toISOString().slice(0, 10), reason: null }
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

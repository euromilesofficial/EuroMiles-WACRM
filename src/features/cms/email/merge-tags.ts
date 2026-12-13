/**
 * Merge-tag / personalization for email & newsletter content.
 * Ports app/Services/PersonalizationService.php (Mailpurse) — see
 * MAILPURSE_EMAIL_BUILDER_CATALOG.md §3 for the source-side behavior this
 * mirrors. Deliberately drops the source's bare-word fallback
 * (replaceBareStandardTags), which replaced unbraced literal words like
 * "name" anywhere in body text — a real bug-prone behavior, not a feature.
 */

export interface MergeTagRecipient {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  full_name?: string | null;
  name?: string | null;
  unsubscribe_url?: string | null;
  custom_fields?: Record<string, string | number | null> | null;
}

const STANDARD_TAG_KEYS = [
  "first_name",
  "last_name",
  "email",
  "full_name",
  "name",
  "unsubscribe_url",
] as const;

function resolveStandardTagValue(
  key: (typeof STANDARD_TAG_KEYS)[number],
  recipient: MergeTagRecipient,
): string {
  if (key === "full_name" && !recipient.full_name) {
    const first = recipient.first_name ?? "";
    const last = recipient.last_name ?? "";
    return `${first} ${last}`.trim();
  }
  return recipient[key] != null ? String(recipient[key]) : "";
}

function buildTagPattern(tagName: string): RegExp {
  // Matches {{tag}}, {tag}, and @{{tag}} — longest form first within the
  // alternation so @{{tag}} doesn't get partially eaten by the {{tag}} arm.
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`@\\{\\{\\s*${escaped}\\s*\\}\\}|\\{\\{\\s*${escaped}\\s*\\}\\}|\\{\\s*${escaped}\\s*\\}`, "g");
}

function replaceStandardTags(content: string, recipient: MergeTagRecipient): string {
  let result = content;
  for (const key of STANDARD_TAG_KEYS) {
    const value = resolveStandardTagValue(key, recipient);
    result = result.replace(buildTagPattern(key), value);
  }
  return result;
}

function buildCustomFieldPattern(fieldKey: string): RegExp {
  const escaped = fieldKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `@\\{\\{\\s*cf:${escaped}\\s*\\}\\}|\\{\\{\\s*cf:${escaped}\\s*\\}\\}|\\{\\{\\s*cf_${escaped}\\s*\\}\\}|\\{\\s*cf_${escaped}\\s*\\}`,
    "g",
  );
}

function replaceCustomFieldTags(content: string, recipient: MergeTagRecipient): string {
  const customFields = recipient.custom_fields ?? {};
  let result = content;
  for (const [key, value] of Object.entries(customFields)) {
    result = result.replace(buildCustomFieldPattern(key), value != null ? String(value) : "");
  }
  return result;
}

/** Personalizes email/newsletter body or subject text for one recipient. */
export function personalizeContent(content: string, recipient: MergeTagRecipient): string {
  if (!content) return content;
  const withCustomFields = replaceCustomFieldTags(content, recipient);
  return replaceStandardTags(withCustomFields, recipient);
}

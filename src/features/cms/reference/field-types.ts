/**
 * Converted from ElmapiCMS (Laravel/PHP) `app/Models/Field.php` and
 * `app/Ai/Tools/CreateSchema.php::FIELD_TYPES`. Original source is PHP;
 * this file is a faithful TypeScript port of the field-type contract only
 * (not a code copy — PHP has no TS equivalent to paste). Reference for
 * Arena when building the CMS's content-field schema.
 *
 * Source fields (ElmapiCMS `collection_fields` table, via `Field.php`):
 *   type, label, name, description, placeholder, options (array),
 *   validations (array), project_id, collection_id, parent_field_id,
 *   order, uuid.
 */

export const CMS_FIELD_TYPES = [
  "text",
  "longtext",
  "richtext",
  "slug",
  "email",
  "password",
  "number",
  "enumeration",
  "boolean",
  "color",
  "date",
  "time",
  "datetime",
  "media",
  "relation",
  "json",
  "group",
] as const;

export type CmsFieldType = (typeof CMS_FIELD_TYPES)[number];

/**
 * Mirrors `collection_fields` (ElmapiCMS's field-definition table), adapted
 * to this app's naming: "collection" → "cms_content_type", "project" →
 * implicit (scoped by workspace_id instead of a separate project concept —
 * EuroMilesCRM already has workspace isolation via RLS, no need for
 * ElmapiCMS's extra Project layer).
 */
export type CmsFieldDefinition = {
  id: string; // uuid
  workspaceId: string;
  contentTypeId: string; // ElmapiCMS: collection_id
  parentFieldId: string | null; // for `group` fields nesting other fields
  type: CmsFieldType;
  name: string; // machine key, e.g. "hero_headline"
  label: string; // human label, e.g. "Hero Headline"
  description: string | null;
  placeholder: string | null;
  options: Record<string, unknown> | null; // enumeration choices, media constraints, relation target, etc.
  validations: CmsFieldValidation | null;
  order: number;
};

export type CmsFieldValidation = {
  required?: boolean;
  unique?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string; // regex, for text-like types
  min?: number; // for number/date
  max?: number;
};

/**
 * Per-type validation message, following ElmapiCMS's "custom validation
 * messages" feature. Keep this simple — a flat map, not a template engine.
 */
export const CMS_FIELD_VALIDATION_MESSAGES: Partial<Record<CmsFieldType, string>> = {
  email: "Enter a valid email address",
  slug: "Use lowercase letters, numbers, and dashes only",
  number: "Enter a valid number",
  date: "Enter a valid date",
};

/**
 * Converted from ElmapiCMS `app/Ai/Tools/CreateSchema.php` (Laravel's
 * native `Laravel\Ai\Contracts\Tool` interface: `description()` +
 * `handle(Request)`). TypeScript port of the tool CONTRACT, not a code
 * copy. Wire this shape to whichever tool-calling mechanism this app's
 * AI provider gateway already exposes (check `src/lib/ai/` for how
 * `ai.classify` / `ai.generate_reply` already call OpenAI/Anthropic/
 * Gemini — all three support native function/tool calling; this is the
 * same mechanism, just a new tool registered on top).
 *
 * Original PHP tool: validates project access, then creates a collection
 * (schema) with fields, field types constrained to CMS_FIELD_TYPES
 * (see ../field-types.ts).
 */

import type { CmsFieldType } from "../field-types";

export const CREATE_SCHEMA_TOOL = {
  name: "cms_create_content_type",
  description:
    "Create a CMS content type (a page template or a reusable content " +
    "model, e.g. 'Blog Post' or 'Landing Page') with its fields, inside " +
    "the current workspace. Field types: text, longtext, richtext, slug, " +
    "email, password, number, enumeration, boolean, color, date, time, " +
    "datetime, media, relation, json, group.",
  parameters: {
    type: "object" as const,
    properties: {
      name: { type: "string", description: "Human-readable name, e.g. 'Blog Post'" },
      is_singleton: {
        type: "boolean",
        description: "True for a single-entry type (e.g. 'Homepage'), false for multi-entry (e.g. 'Blog Post').",
      },
      fields: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            label: { type: "string" },
            type: { type: "string", enum: [] as CmsFieldType[] }, // fill from CMS_FIELD_TYPES at registration time
            options: { type: "object", nullable: true },
            required: { type: "boolean", nullable: true },
          },
          required: ["name", "label", "type"],
        },
      },
    },
    required: ["name", "is_singleton", "fields"],
  },
};

/**
 * Handler contract. `workspaceId` and `userId` come from the authenticated
 * AI-chat session (never from the model's own output — same rule the app
 * already applies everywhere else: trust the session, not the payload).
 */
export async function handleCreateSchema(
  args: { name: string; is_singleton: boolean; fields: Array<{ name: string; label: string; type: CmsFieldType; options?: unknown; required?: boolean }> },
  ctx: { workspaceId: string; userId: string },
): Promise<{ contentTypeId: string } | { error: string }> {
  // TODO (Arena): implement against the new cms_content_types /
  // cms_fields tables from migrations-sketch/001_cms_core.sql.
  // Validate `fields[].type` against CMS_FIELD_TYPES before insert —
  // this is the one validation ElmapiCMS's original PHP tool relies on
  // the model layer to enforce; don't skip it just because the AI
  // "should" only send valid types.
  throw new Error("not implemented — see migrations-sketch/001_cms_core.sql");
}

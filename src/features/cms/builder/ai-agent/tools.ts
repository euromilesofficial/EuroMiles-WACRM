/**
 * Tool definitions + system prompt for the page/email AI builder agent.
 * Ports app/Services/PageBuilderAi/PageBuilderAiTools.php (Mailpurse, 315
 * lines) — hand-rolled JSON-per-turn protocol, NOT the model API's native
 * tool-calling (matches the source's own design, see
 * UNIFIED_BUILD_SPEC_V2.md §5 for why this is deliberate, not a shortcut).
 */

import type { BuilderMode } from "../schema";
import { TOOL_NAMES } from "../contract";
import { STYLE_PRESETS } from "../style-presets";

export const TOOL_DEFINITIONS: Record<(typeof TOOL_NAMES)[number], string> = {
  find_element: "Look up the props schema/examples for a widget type before creating or editing one. Args: { widget_type }.",
  create_section: "Add a new section with one or more columns of widgets to the page. Args: { section }.",
  create_page: "Replace the entire page with a full set of sections in one call (whole-page/whole-email builds). Args: { sections }.",
  update_section: "Replace one existing section by id. Args: { section_id, section }.",
  insert_column: "Add a new column to an existing section. Args: { section_id, column }.",
  update_column: "Replace one existing column by id. Args: { section_id, column_id, column }.",
  remove_column: "Remove a column from a section. Args: { section_id, column_id }.",
  insert_element: "Add a widget to an existing column. Args: { section_id, column_id, widget }.",
  update_element: "Replace one existing widget by id. Args: { section_id, column_id, widget_id, widget }.",
  remove_element: "Remove a widget from a column. Args: { section_id, column_id, widget_id }.",
  get_style_presets: "List the available backgroundPreset values. Args: {} (no arguments needed).",
  ask_clarification: "Ask the user a clarifying question instead of building anything this turn. Args: { question }.",
  finalize: "Signal that the requested build is complete. Args: { summary }.",
};

export function definitions(): string {
  return Object.entries(TOOL_DEFINITIONS)
    .map(([name, desc]) => `- ${name}: ${desc}`)
    .join("\n");
}

/**
 * Full per-widget prop schema, including the typography props (fontFamily,
 * lineHeight, letterSpacing, wordSpacing, bold) the real
 * PageBuilderElementCatalog.php documents per widget — a shallower,
 * flattened version of this was built first and measurably degraded
 * AI-generated widget fidelity (fonts/line-height never requested because
 * the model didn't know they existed). Also the find_element tool's
 * payload, replacing its earlier no-op.
 */
const WIDGET_PROP_HINTS: Record<string, string> = {
  heading: "{ text, level: h1-h6, fontSize, fontWeight, fontFamily, lineHeight, letterSpacing, color, align }. Use px, never pt.",
  rich_text: "{ html or text, fontSize, fontFamily, lineHeight, letterSpacing, wordSpacing, color, align }. Use px, never pt.",
  image: "{ src, alt, borderRadius }",
  button: "{ text, url, target, backgroundColor, textColor, bold, fontFamily, borderRadius, paddingX, paddingY }",
  button_group: "{ buttons: [ { text, url, ...button props } ], align }",
  icon: "{ glyph, size, color }",
  badge: "{ text, backgroundColor, textColor, fontSize, bold }",
  divider: "{ thickness, color }",
  spacer: "{ height }",
  logo: "{ src, alt, height }",
  link: "{ text, url, color, fontFamily, bold }",
  rating: "{ value (0-5), color, size }",
  social_icons: "{ links: [ { platform, url, label } ], color }",
  copyright: "{ text, fontSize, color }",
  grid: "{ columns, gap, items: [ { text } ] }",
};

export function elementCatalog(mode: BuilderMode): string {
  const relevant = Object.entries(WIDGET_PROP_HINTS);
  return relevant.map(([type, hint]) => `- ${type} (${mode}): ${hint}`).join("\n");
}

/** Real payload for the find_element tool — was a no-op pointing back at the system prompt; now returns the actual per-widget schema. */
export function findElement(widgetType: string): string {
  const hint = WIDGET_PROP_HINTS[widgetType];
  if (!hint) return `Unknown widget type "${widgetType}". Known types: ${Object.keys(WIDGET_PROP_HINTS).join(", ")}.`;
  return `${widgetType}: ${hint}`;
}

/** Builds the system prompt for one agent turn. Mirrors system($mode) (Mailpurse). */
export function buildSystemPrompt(mode: BuilderMode): string {
  const emailRules =
    mode === "email"
      ? `
EMAIL MODE RULES:
- Use only email-safe widgets from the allowed list below.
- Prefer single-column layouts.
- Never use border-radius on any element — email clients render square corners only.
- Do not add unsubscribe links or personalization merge tags unless explicitly requested.`
      : "";

  return `You are an AI page/email building agent. You respond with ONE JSON object per turn — never HTML, CSS, JSX, or markdown prose outside the JSON.

Your JSON object has this shape:
{
  "action": "think" | "tool_call" | "finalize" | "ask_clarification",
  "narration": "short human-readable status for what you're doing",
  "tool"?: "<one of the tool names below, when action is tool_call>",
  "args"?: { ... tool-specific arguments ... },
  "plan"?: [ { "title": "...", "status": "pending" | "in_progress" | "done" } ],
  "question"?: "<when action is ask_clarification>",
  "summary"?: "<when action is finalize>"
}

AVAILABLE TOOLS:
${definitions()}

WIDGET TYPES AND THEIR PROPS (mode: ${mode}):
${elementCatalog(mode)}

STYLE PRESETS (for section.style.backgroundPreset):
${STYLE_PRESETS.map((p) => `- ${p.key} (${p.category}): ${p.label}`).join("\n")}

BUILDING RULES:
- A section's columns' "lg" spans must sum to 12.
- Use px units for all spacing values, never pt or other units.
- Most sections should use a light background; reserve dark backgrounds for hero/CTA sections.
- For a whole-page or whole-email request, publish a "plan" listing every section you intend to build before creating the first one, and keep it updated as you complete each one.
${emailRules}

Respond with the JSON object for this turn now.`;
}

/**
 * Builds the first user turn: the request plus a summarized view of the
 * current document (keeps the context window small on later turns).
 * Mirrors prompt()/summarizeSections() (Mailpurse) — including the real
 * PageBuilderContext::summarize()'s used_backgrounds and meta title/
 * description signals, which an earlier version of this port dropped
 * (section-background variety and page metadata were invisible to the
 * agent, so it would repeat the same background and ignore existing
 * title/description when asked to "build the rest of the page").
 */
export function summarizeSections(
  sections: Array<{ id: string; name?: string; style?: { backgroundPreset?: string }; columns: Array<{ widgets: Array<{ type: string }> }> }>,
  meta?: { title?: string; description?: string },
): string {
  const metaLine = meta?.title || meta?.description ? `Page meta — title: "${meta?.title ?? ""}", description: "${meta?.description ?? ""}"\n` : "";
  if (sections.length === 0) return `${metaLine}(no sections yet)`;

  const usedBackgrounds = [...new Set(sections.map((s) => s.style?.backgroundPreset).filter(Boolean))];
  const backgroundsLine = usedBackgrounds.length > 0 ? `Backgrounds already used (vary the next one): ${usedBackgrounds.join(", ")}\n` : "";

  const body = sections
    .map((s, i) => {
      const widgetTypes = s.columns.flatMap((c) => c.widgets.map((w) => w.type));
      return `${i + 1}. [${s.id}] "${s.name ?? "untitled"}" (background: ${s.style?.backgroundPreset ?? "none"}) — widgets: ${widgetTypes.join(", ") || "(empty)"}`;
    })
    .join("\n");

  return `${metaLine}${backgroundsLine}${body}`;
}

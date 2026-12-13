/**
 * Builder document schema (page AND email — same shape, see §0 of
 * MAILPURSE_EMAIL_BUILDER_CATALOG.md: email mode is the same engine with a
 * filtered widget palette, not a separate document format).
 * Ports app/Services/AiBuilder/BuilderSchema.php (Mailpurse).
 */

export type BuilderMode = "page" | "email" | "form";

export interface WidgetSpans {
  base?: number;
  sm?: number;
  md?: number;
  lg?: number;
  xl?: number;
}

export interface Widget {
  id: string;
  type: string;
  props: Record<string, unknown>;
}

export interface Column {
  id: string;
  spans: WidgetSpans;
  widgets: Widget[];
}

export interface SectionStyle {
  backgroundType?: "color" | "gradient" | "image";
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backgroundRepeat?: string;
  backgroundPreset?: string;
  gradientFrom?: string;
  gradientTo?: string;
  gradientAngle?: number;
  gradientAnimate?: boolean;
  gridOverlay?: boolean;
  gridOverlaySize?: number;
  gridOverlayColor?: string;
  gridOverlayOpacity?: number;
  paddingY?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLinked?: boolean;
  gap?: number;
  maxWidth?: number;
  maxWidthType?: "boxed" | "full";
  innerMaxWidth?: number;
  boxedWidth?: number;
  minHeight?: number;
  marginTop?: number;
  marginBottom?: number;
  borderTopWidth?: number;
  borderTopColor?: string;
  borderBottomWidth?: number;
  borderBottomColor?: string;
  borderRadius?: number;
  overflow?: string;
  itemsDirection?: "row" | "column";
  itemsJustify?: string;
  itemsAlign?: string;
  justifyContent?: string;
  customClass?: string;
  customCss?: string;
}

export interface Section {
  id: string;
  name?: string;
  style: SectionStyle;
  columns: Column[];
}

export interface BuilderMeta {
  title?: string;
  description?: string;
  keywords?: string;
  featuredImage?: string;
}

export interface BuilderDocument {
  builder: "euromiles";
  version: 1;
  meta?: BuilderMeta;
  style?: Record<string, unknown>;
  customCss?: string;
  sections: Section[];
}

/**
 * Widget types allowed per mode. Mirrors BuilderSchema::allowedWidgetTypes()
 * (Mailpurse). Page mode's list was previously missing ~19 real widget
 * types the ported editor (page-builder-internals/elements/*.jsx) can
 * actually create — a type not in this list gets silently remapped to
 * "rich_text" by validateSection's mapUnknownWidgetType BEFORE the widget
 * is even saved, destroying its real structured props. Found in the final
 * audit's verification fork: a user building a pricing table or FAQ block
 * in the real canvas would save it, and it would already be corrupted by
 * the time it reached render.ts. Fixed by listing every real type the
 * editor's element files register (verified via each file's own `type:`
 * literal), matched one-for-one with render.ts's new cases for them.
 */
export const ALLOWED_WIDGET_TYPES: Record<BuilderMode, string[]> = {
  email: [
    "heading",
    "rich_text",
    "image",
    "button",
    "button_group",
    "divider",
    "spacer",
    "logo",
    "link",
    "rating",
    "social_icons",
    "copyright",
    "badge",
    "icon",
  ],
  page: [
    "heading",
    "rich_text",
    "image",
    "button",
    "button_group",
    "icon",
    "badge",
    "divider",
    "spacer",
    "logo",
    "link",
    "social_icons",
    "copyright",
    "grid",
    "rating",
    "faqs",
    "form_text",
    "form_email",
    "form_textarea",
    "form_select",
    "form_checkbox",
    "form_radio",
    "form_submit",
    "login_form",
    "register_form",
    "newsletter_form",
    "nav_menu",
    "social_proof",
    "tabs",
    "testimonial",
    "testimonials",
    "text_timeline",
    "pricing_table",
    "ai_prompt_input",
  ],
  form: [
    "form_text",
    "form_email",
    "form_textarea",
    "form_select",
    "form_checkbox",
    "form_radio",
    "form_submit",
  ],
};

export function isWidgetTypeAllowed(mode: BuilderMode, type: string): boolean {
  return ALLOWED_WIDGET_TYPES[mode].includes(type);
}

/** Remaps an AI-invented/unknown widget type to a safe fallback instead of rejecting the output. */
export function mapUnknownWidgetType(mode: BuilderMode, type: string): string {
  if (isWidgetTypeAllowed(mode, type)) return type;
  const fallbacks: Record<string, string> = {
    card: "icon",
    video: "image",
    carousel: "image",
    accordion: "rich_text",
    table: "rich_text",
  };
  return fallbacks[type] ?? "rich_text";
}

let idCounter = 0;
export function generateId(prefix: "sec" | "col" | "w"): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}`;
}

/**
 * Clones a saved component's sections with fresh ids for every section,
 * column, and widget — needed because "Save as component" snapshots real
 * section/column/widget ids, and inserting the same component twice (or
 * into a page that already has it) would otherwise collide, breaking
 * selection/editing for whichever copy shares an id. Wires
 * cms_components into the canvas — the library was previously save-only.
 */
export function cloneSectionsWithNewIds(sections: Section[]): Section[] {
  return sections.map((section) => ({
    ...section,
    id: generateId("sec"),
    columns: section.columns.map((column) => ({
      ...column,
      id: generateId("col"),
      widgets: column.widgets.map((widget) => ({ ...widget, id: generateId("w") })),
    })),
  }));
}

/** Strips script tags, event handlers, javascript: URIs, and deprecated presentational attrs from a string prop. Ports BuilderSchema::sanitizeProps (Mailpurse). */
export function sanitizeStringProp(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\s(align|valign|bgcolor)\s*=\s*"[^"]*"/gi, "")
    .replace(/\s(align|valign|bgcolor)\s*=\s*'[^']*'/gi, "");
}

export function sanitizeProps(props: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === "string") {
      let next = sanitizeStringProp(value);
      if (/^data:image/i.test(next)) {
        next = "/placeholder-image.png";
      }
      sanitized[key] = next;
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        item && typeof item === "object" ? sanitizeProps(item as Record<string, unknown>) : item,
      );
    } else if (value && typeof value === "object") {
      sanitized[key] = sanitizeProps(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

function normalizeSpans(spans: WidgetSpans | undefined): WidgetSpans {
  const base = spans?.base ?? spans?.lg ?? 12;
  return {
    base,
    sm: spans?.sm ?? base,
    md: spans?.md ?? base,
    lg: spans?.lg ?? base,
    xl: spans?.xl ?? spans?.lg ?? base,
  };
}

/** Validates/normalizes one section in place: spans, widget sanitization, unknown-type remap, empty-column removal. Ports a reduced scope of Validator.php (Mailpurse, 634 lines there — this covers the structural subset needed to safely render, not every cosmetic default it enforces). */
export function validateSection(section: Section, mode: BuilderMode): Section {
  const columns = section.columns
    .map((column) => ({
      ...column,
      id: column.id || generateId("col"),
      spans: normalizeSpans(column.spans),
      widgets: column.widgets
        .filter((widget) => widget.type)
        .map((widget) => {
          const type = mapUnknownWidgetType(mode, widget.type);
          return {
            id: widget.id || generateId("w"),
            type,
            props: sanitizeProps(widget.props ?? {}),
          };
        }),
    }))
    .filter((column) => column.widgets.length > 0);

  return {
    ...section,
    id: section.id || generateId("sec"),
    columns,
  };
}

export function validateDocument(doc: BuilderDocument, mode: BuilderMode): BuilderDocument {
  return {
    builder: "euromiles",
    version: 1,
    meta: doc.meta,
    style: doc.style,
    customCss: doc.customCss,
    sections: (doc.sections ?? []).map((section) => validateSection(section, mode)),
  };
}

export function emptyDocument(): BuilderDocument {
  return { builder: "euromiles", version: 1, sections: [] };
}

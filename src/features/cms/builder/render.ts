/**
 * Builder document -> HTML renderer. Shared by page preview/publish and
 * email rendering (email-renderer.ts wraps this output in a table shell).
 *
 * This is a scoped v1, not a full port of PageBuilderRenderer.php (Mailpurse,
 * 9,866 lines — the single largest file in that codebase, see
 * UNIFIED_BUILD_SPEC_V2.md §4). It implements real, working rendering for
 * every widget type in schema.ts's ALLOWED_WIDGET_TYPES (the 14 email-safe
 * types plus the page-mode set already wired into the ported editor UI):
 * heading, rich_text, image, button, button_group, icon, badge, divider,
 * spacer, logo, link, social_icons, copyright, grid. Widget types from
 * Mailpurse's fuller page-mode list that aren't implemented here yet
 * (pricing_table, faqs, nav_menu, text_timeline, tabs, social_proof,
 * newsletter_form, login_form, register_form, slider, marquee) render as an
 * empty HTML comment via the `default` case below rather than throwing —
 * finish those as real follow-up work, don't treat this file as complete
 * parity with Mailpurse's page mode.
 *
 * Output uses flexbox for page mode. Email mode needs table-based layout
 * instead — email-renderer.ts handles that by calling renderWidget() per
 * widget (table-safe) rather than renderSection()'s flex wrapper.
 */

import type { BuilderDocument, Section, Column, Widget, SectionStyle } from "./schema";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function px(value: unknown, fallback = 0): string {
  const n = typeof value === "number" ? value : Number(value);
  return `${Number.isFinite(n) ? n : fallback}px`;
}

function sectionStyleToCss(style: SectionStyle): string {
  const rules: string[] = [];
  if (style.backgroundType === "color" && style.backgroundColor) {
    rules.push(`background-color:${style.backgroundColor}`);
  } else if (style.backgroundType === "gradient" && style.gradientFrom && style.gradientTo) {
    rules.push(`background-image:linear-gradient(${style.gradientAngle ?? 135}deg,${style.gradientFrom},${style.gradientTo})`);
  } else if (style.backgroundType === "image" && style.backgroundImage) {
    rules.push(`background-image:url('${style.backgroundImage}')`);
    rules.push(`background-size:${style.backgroundSize ?? "cover"}`);
    rules.push(`background-position:${style.backgroundPosition ?? "center"}`);
    rules.push(`background-repeat:${style.backgroundRepeat ?? "no-repeat"}`);
  }
  rules.push(`padding-top:${px(style.paddingTop ?? style.paddingY ?? 48)}`);
  rules.push(`padding-bottom:${px(style.paddingBottom ?? style.paddingY ?? 48)}`);
  if (style.marginTop != null) rules.push(`margin-top:${px(style.marginTop)}`);
  if (style.marginBottom != null) rules.push(`margin-bottom:${px(style.marginBottom)}`);
  if (style.minHeight != null) rules.push(`min-height:${px(style.minHeight)}`);
  if (style.borderTopWidth) rules.push(`border-top:${px(style.borderTopWidth)} solid ${style.borderTopColor ?? "#000"}`);
  if (style.borderBottomWidth) rules.push(`border-bottom:${px(style.borderBottomWidth)} solid ${style.borderBottomColor ?? "#000"}`);
  if (style.borderRadius) rules.push(`border-radius:${px(style.borderRadius)}`);
  if (style.overflow) rules.push(`overflow:${style.overflow}`);
  if (style.customCss) rules.push(style.customCss);
  return rules.join(";");
}

function containerMaxWidth(style: SectionStyle): string {
  if (style.maxWidthType === "full") return "none";
  return px(style.innerMaxWidth ?? style.boxedWidth ?? style.maxWidth ?? 1200);
}

function renderWidget(widget: Widget): string {
  const p = widget.props ?? {};
  switch (widget.type) {
    case "heading": {
      const tag = typeof p.level === "string" && /^h[1-6]$/.test(p.level) ? p.level : "h2";
      return `<${tag} style="margin:0;font-weight:${esc(p.fontWeight ?? 700)};font-size:${px(p.fontSize ?? 28)};color:${esc(p.color ?? "#111827")};text-align:${esc(p.align ?? "left")}">${esc(p.text ?? "")}</${tag}>`;
    }
    case "rich_text":
      return `<div style="font-size:${px(p.fontSize ?? 16)};line-height:1.6;color:${esc(p.color ?? "#374151")};text-align:${esc(p.align ?? "left")}">${typeof p.html === "string" ? p.html : esc(p.text ?? "")}</div>`;
    case "image":
      return `<img src="${esc(p.src ?? "")}" alt="${esc(p.alt ?? "")}" style="display:block;max-width:100%;height:auto;border-radius:${px(p.borderRadius ?? 0)}" />`;
    case "logo":
      return `<img src="${esc(p.src ?? "")}" alt="${esc(p.alt ?? "Logo")}" style="display:block;height:${px(p.height ?? 40)};width:auto" />`;
    case "button":
      return `<a href="${esc(p.url ?? "#")}" target="${esc(p.target ?? "_self")}" style="display:inline-block;padding:${px(p.paddingY ?? 12)} ${px(p.paddingX ?? 24)};background-color:${esc(p.backgroundColor ?? "#2563eb")};color:${esc(p.textColor ?? "#ffffff")};border-radius:${px(p.borderRadius ?? 6)};text-decoration:none;font-weight:600">${esc(p.text ?? "Click here")}</a>`;
    case "button_group": {
      const buttons = Array.isArray(p.buttons) ? p.buttons : [];
      return `<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:${esc(p.align ?? "flex-start")}">${buttons
        .map((btn, i) => renderWidget({ id: `${widget.id}_btn${i}`, type: "button", props: (btn as Record<string, unknown>) ?? {} }))
        .join("")}</div>`;
    }
    case "link":
      return `<a href="${esc(p.url ?? "#")}" style="color:${esc(p.color ?? "#2563eb")};text-decoration:underline">${esc(p.text ?? p.url ?? "")}</a>`;
    case "divider":
      return `<hr style="border:none;border-top:${px(p.thickness ?? 1)} solid ${esc(p.color ?? "#e5e7eb")};margin:0" />`;
    case "spacer":
      return `<div style="height:${px(p.height ?? 24)}"></div>`;
    case "icon":
      return `<span style="font-size:${px(p.size ?? 24)};color:${esc(p.color ?? "#374151")}" aria-hidden="true">${esc(p.glyph ?? "•")}</span>`;
    case "badge":
      return `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${esc(p.backgroundColor ?? "#eef2ff")};color:${esc(p.textColor ?? "#4338ca")};font-size:${px(p.fontSize ?? 13)};font-weight:600">${esc(p.text ?? "")}</span>`;
    case "rating": {
      const value = Math.max(0, Math.min(5, Number(p.value) || 0));
      return `<div style="color:${esc(p.color ?? "#f59e0b")};font-size:${px(p.size ?? 18)}" aria-label="${value} out of 5">${"★".repeat(Math.round(value))}${"☆".repeat(5 - Math.round(value))}</div>`;
    }
    case "social_icons": {
      const links = Array.isArray(p.links) ? p.links : [];
      return `<div style="display:flex;gap:12px">${links
        .map((l) => {
          const link = l as Record<string, unknown>;
          return `<a href="${esc(link.url ?? "#")}" style="color:${esc(p.color ?? "#374151")};text-decoration:none">${esc(link.label ?? link.platform ?? "")}</a>`;
        })
        .join("")}</div>`;
    }
    case "copyright":
      return `<p style="font-size:${px(p.fontSize ?? 13)};color:${esc(p.color ?? "#6b7280")};margin:0">${esc(p.text ?? `© ${new Date().getFullYear()}`)}</p>`;
    case "grid": {
      const items = Array.isArray(p.items) ? p.items : [];
      const columns = Number(p.columns) || 3;
      return `<div style="display:grid;grid-template-columns:repeat(${columns},1fr);gap:${px(p.gap ?? 16)}">${items
        .map((item) => `<div>${esc((item as Record<string, unknown>).text ?? "")}</div>`)
        .join("")}</div>`;
    }
    default:
      return `<!-- widget type "${esc(widget.type)}" not implemented in render.ts yet -->`;
  }
}

function renderColumn(column: Column): string {
  const base = column.spans.base ?? 12;
  const widthPercent = Math.max(1, Math.min(100, (base / 12) * 100));
  return `<div style="flex:0 0 ${widthPercent}%;max-width:${widthPercent}%;display:flex;flex-direction:column;gap:16px;padding:0 8px;box-sizing:border-box">${column.widgets
    .map(renderWidget)
    .join("")}</div>`;
}

function renderSection(section: Section): string {
  const style = section.style ?? {};
  return `<section style="${sectionStyleToCss(style)}">
    <div style="max-width:${containerMaxWidth(style)};margin:0 auto;display:flex;flex-wrap:wrap;gap:${px(style.gap ?? 0)}">
      ${section.columns.map(renderColumn).join("\n")}
    </div>
  </section>`;
}

/** Renders a full page-mode document to flexbox-based HTML (browser preview/publish, not email-safe — see email-renderer.ts for the table-based path). */
export function renderDocument(doc: BuilderDocument): string {
  return doc.sections.map(renderSection).join("\n");
}

export { renderWidget, renderColumn, renderSection };

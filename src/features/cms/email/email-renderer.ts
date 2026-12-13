/**
 * Email-safe HTML renderer. Wraps the shared widget renderer (../builder/render.ts)
 * in table-based layout and inlines CSS — the two things
 * MAILPURSE_EMAIL_BUILDER_CATALOG.md §4 found missing from Mailpurse's own
 * email renderer (it reuses PageBuilderRenderer's flexbox/div output
 * directly, which breaks in Outlook). This file is new work, not a port.
 *
 * Needs the `juice` package added to package.json (not added here — this
 * package only ships application code, not dependency manifests). Without
 * it, inlineCss() falls back to returning the input unchanged (documented
 * below) rather than throwing, so this file is still safe to import before
 * that dependency lands — just without real inlining until it does.
 */

import type { BuilderDocument, Column, Section } from "../builder/schema";
import { renderWidget } from "../builder/render";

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

function renderColumnAsTableCell(column: Column): string {
  const base = column.spans.base ?? 12;
  const widthPercent = Math.max(1, Math.min(100, (base / 12) * 100));
  return `<td valign="top" style="width:${widthPercent}%;padding:0 8px" width="${widthPercent}%">
    ${column.widgets.map(renderWidget).join('<div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>')}
  </td>`;
}

function renderSectionAsTable(section: Section): string {
  const style = section.style ?? {};
  const bgColor = style.backgroundType === "color" ? style.backgroundColor ?? "#ffffff" : "#ffffff";
  const maxWidth = px(style.innerMaxWidth ?? style.boxedWidth ?? style.maxWidth ?? 600);
  return `<tr>
    <td align="center" style="background-color:${esc(bgColor)};padding:${px(style.paddingTop ?? style.paddingY ?? 24)} 0 ${px(style.paddingBottom ?? style.paddingY ?? 24)} 0">
      <table role="presentation" width="${parseInt(maxWidth, 10)}" cellpadding="0" cellspacing="0" border="0" style="max-width:${maxWidth};width:100%">
        <tr>${section.columns.map(renderColumnAsTableCell).join("")}</tr>
      </table>
    </td>
  </tr>`;
}

const GOOGLE_FONT_WIDGET_PROP_KEYS = ["fontFamily"] as const;

function collectNonSystemFonts(doc: BuilderDocument): string[] {
  const systemFonts = new Set(["Arial", "Helvetica", "Georgia", "Times New Roman", "Verdana", "sans-serif", "serif"]);
  const found = new Set<string>();
  for (const section of doc.sections) {
    for (const column of section.columns) {
      for (const widget of column.widgets) {
        for (const key of GOOGLE_FONT_WIDGET_PROP_KEYS) {
          const value = widget.props?.[key];
          if (typeof value === "string" && value && !systemFonts.has(value)) {
            found.add(value);
          }
        }
      }
    }
  }
  return [...found];
}

function googleFontsLinkTag(fonts: string[]): string {
  if (fonts.length === 0) return "";
  const family = fonts.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}`).join("&");
  return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${family}&display=swap" />`;
}

/** Inlines a document's <style> rules into each element's style="" attribute. Falls back to returning input unchanged if `juice` isn't installed yet (see file header). */
async function inlineCss(html: string): Promise<string> {
  try {
    // Dynamic import so this file doesn't hard-fail to load before the
    // dependency is added to package.json.
    const juiceModule = (await import("juice" as string)) as unknown as { default?: (html: string) => string } & ((html: string) => string);
    const juice = typeof juiceModule === "function" ? juiceModule : juiceModule.default;
    return juice ? juice(html) : html;
  } catch {
    return html;
  }
}

/**
 * Renders a builder document as production email HTML: one outer
 * `<table role="presentation">` shell, table-based section/column layout,
 * Google Fonts link injection, CSS inlined via `juice`. Always strips
 * `<script>` tags regardless of inlining outcome.
 */
export async function renderEmailDocument(doc: BuilderDocument): Promise<string> {
  const fonts = collectNonSystemFonts(doc);
  const bodyRows = doc.sections.map(renderSectionAsTable).join("\n");
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${googleFontsLinkTag(fonts)}
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6">
    ${bodyRows}
  </table>
</body>
</html>`;
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  return inlineCss(withoutScripts);
}

/** Naive HTML -> plain text, matching EmailTemplateRenderer::plainText() (Mailpurse) — no link-preservation or list/paragraph-break handling, same honest limitation as the source. */
export function renderPlainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

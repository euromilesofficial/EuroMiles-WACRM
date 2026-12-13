/**
 * Builder document -> HTML renderer. Shared by page preview/publish and
 * email rendering (email-renderer.ts wraps this output in a table shell).
 *
 * This is a scoped v1, not a full port of PageBuilderRenderer.php (Mailpurse,
 * 9,866 lines — the single largest file in that codebase, see
 * UNIFIED_BUILD_SPEC_V2.md §4). It implements real, working rendering for
 * every widget type the real ported editor (page-builder-internals/elements/)
 * can actually create: heading, rich_text, image, button, button_group,
 * icon, badge, divider, spacer, logo, link, social_icons, copyright, grid,
 * rating, faqs, form_text, form_email, form_textarea, form_select,
 * form_checkbox, form_radio, form_submit, login_form, register_form,
 * newsletter_form, nav_menu, social_proof, tabs, testimonial, testimonials,
 * text_timeline, pricing_table, ai_prompt_input — verified against each
 * element file's real `type:`/`defaultProps` (final audit, round 4; a
 * verification fork found the editor could create ~19 widget types this
 * file had no case for, which would also get silently remapped to
 * rich_text at save time by schema.ts's validateSection before ever
 * reaching here — see the ALLOWED_WIDGET_TYPES comment in schema.ts).
 *
 * Output uses flexbox for page mode. Email mode needs table-based layout
 * instead — email-renderer.ts handles that by calling renderWidget() per
 * widget (table-safe) rather than renderSection()'s flex wrapper.
 */

import type { BuilderDocument, Section, Column, Widget, SectionStyle } from "./schema";

/** A nav_menu widget resolved into real nested links — caller (pages.functions.ts) builds this from cms_menus/cms_menu_items via reference/menu-builder.ts before calling renderDocument, since this file has no DB access by design. */
export type ResolvedMenuNode = { label: string; url: string; children: ResolvedMenuNode[] };

/** Per-document render context, threaded through renderDocument -> renderSection -> renderColumn -> renderWidget. Optional everywhere — omitting it just falls back to each widget's own inline props. */
export interface RenderContext {
  menus?: ReadonlyMap<string, ResolvedMenuNode[]>;
  /** The saved cms_pages.id this document belongs to. Baked into a hidden field on any column containing form_* widgets so a plain HTML POST (no JS — this output is served as static HTML, see src/routes/api/public/cms-pages/$.ts) reaches /api/public/cms-forms/submit with enough context to resolve the workspace and store the lead. Omit for previews/templates that aren't a saved page yet — those columns still render the same input fields, just without a working <form> wrapper. */
  pageId?: string;
}

const FORM_FIELD_WIDGET_TYPES = new Set(["form_text", "form_email", "form_textarea", "form_select", "form_checkbox", "form_radio"]);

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

type MenuLinkNode = { label: string; url: string; children: MenuLinkNode[] };

/** Renders one menu tree as nested, CSS-only (no JS) hover dropdowns. Accepts either a widget's own snapshot `items` (label/url/children, with or without a `type: 'dropdown'` marker) or a DB-resolved ResolvedMenuNode tree — same shape either way. */
function renderMenuTree(nodes: MenuLinkNode[], navId: string, color: string): string {
  function renderNodes(items: MenuLinkNode[]): string {
    return items
      .map((item) => {
        const hasChildren = item.children.length > 0;
        return `<li style="position:relative;list-style:none">
          <a href="${esc(item.url)}" style="color:${esc(color)};text-decoration:none;font-weight:500;display:block;padding:8px 0">${esc(item.label)}</a>
          ${
            hasChildren
              ? `<ul class="${navId}-dropdown" style="position:absolute;top:100%;left:0;display:none;flex-direction:column;background:#fff;border:1px solid #e5e7eb;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.08);min-width:180px;padding:6px 0;margin:0;z-index:20">${renderNodes(
                  item.children,
                )}</ul>`
              : ""
          }
        </li>`;
      })
      .join("");
  }
  return `<style>.${navId}>li:hover>.${navId}-dropdown{display:flex}.${navId}-dropdown li{padding:0 14px}.${navId}-dropdown a{padding:8px 0}</style>${renderNodes(nodes)}`;
}

function renderWidget(widget: Widget, ctx: RenderContext = {}): string {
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
    case "faqs": {
      const items = Array.isArray(p.items) ? p.items : [];
      const align = p.align === "center" || p.align === "right" ? p.align : "left";
      return `<div style="display:flex;flex-direction:column;gap:${px(p.gap ?? 10)};text-align:${align}">${items
        .map((it, i) => {
          const item = it as Record<string, unknown>;
          const open = i === 0 && p.openFirst === true;
          return `<details ${open ? "open" : ""} style="border:${px(1)} solid ${esc(p.itemBorderColor ?? "#e5e7eb")};border-radius:${px(p.itemBorderRadius ?? 10)};background:${esc(p.itemBackgroundColor ?? "#ffffff")};padding:12px 16px">
            <summary style="cursor:pointer;font-weight:600">${esc(item.question ?? "")}</summary>
            <div style="margin-top:8px;color:#374151">${typeof item.answer === "string" ? item.answer : esc(item.answer ?? "")}</div>
          </details>`;
        })
        .join("")}</div>`;
    }
    case "form_text":
    case "form_email": {
      const inputType = widget.type === "form_email" ? "email" : "text";
      return `<div style="width:100%"><label style="display:block;margin-bottom:4px;font-size:13px;font-weight:500;color:${esc(p.labelColor ?? "#374151")}">${esc(p.label ?? (inputType === "email" ? "Email" : "Text Input"))}${p.required ? ' <span style="color:#ef4444">*</span>' : ""}</label><input type="${inputType}" name="${esc(p.name ?? "")}" placeholder="${esc(p.placeholder ?? "")}" ${p.required ? "required" : ""} style="width:100%;padding:8px 12px;border:1px solid ${esc(p.borderColor ?? "#d1d5db")};border-radius:${px(p.borderRadiusTop ?? 6)};background:${esc(p.backgroundColor ?? "#ffffff")};color:${esc(p.textColor ?? "#111827")}" /></div>`;
    }
    case "form_textarea":
      return `<div style="width:100%"><label style="display:block;margin-bottom:4px;font-size:13px;font-weight:500;color:${esc(p.labelColor ?? "#374151")}">${esc(p.label ?? "Message")}${p.required ? ' <span style="color:#ef4444">*</span>' : ""}</label><textarea name="${esc(p.name ?? "")}" placeholder="${esc(p.placeholder ?? "")}" ${p.required ? "required" : ""} rows="4" style="width:100%;padding:8px 12px;border:1px solid ${esc(p.borderColor ?? "#d1d5db")};border-radius:${px(p.borderRadiusTop ?? 6)}"></textarea></div>`;
    case "form_select": {
      const options = Array.isArray(p.options) ? p.options : [];
      return `<div style="width:100%"><label style="display:block;margin-bottom:4px;font-size:13px;font-weight:500">${esc(p.label ?? "Select")}</label><select name="${esc(p.name ?? "")}" ${p.required ? "required" : ""} style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px">${options
        .map((o) => `<option value="${esc((o as Record<string, unknown>).value ?? o)}">${esc((o as Record<string, unknown>).label ?? o)}</option>`)
        .join("")}</select></div>`;
    }
    case "form_checkbox":
      return `<label style="display:flex;align-items:center;gap:8px;font-size:14px"><input type="checkbox" name="${esc(p.name ?? "")}" ${p.required ? "required" : ""} /> ${esc(p.label ?? "Checkbox")}</label>`;
    case "form_radio": {
      const options = Array.isArray(p.options) ? p.options : [];
      return `<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;font-weight:500">${esc(p.label ?? "")}</span>${options
        .map((o) => `<label style="display:flex;align-items:center;gap:8px"><input type="radio" name="${esc(p.name ?? "")}" value="${esc((o as Record<string, unknown>).value ?? o)}" /> ${esc((o as Record<string, unknown>).label ?? o)}</label>`)
        .join("")}</div>`;
    }
    case "form_submit":
      return `<button type="submit" style="padding:10px 24px;background:${esc(p.backgroundColor ?? "#2563eb")};color:${esc(p.textColor ?? "#ffffff")};border:none;border-radius:${px(p.borderRadius ?? 6)};font-weight:600;cursor:pointer">${esc(p.label ?? p.text ?? "Submit")}</button>`;
    case "login_form":
      return `<form style="display:flex;flex-direction:column;gap:12px;max-width:360px"><div><label style="display:block;margin-bottom:4px;font-size:13px">${esc(p.emailLabel ?? "Email")}</label><input type="email" placeholder="${esc(p.emailPlaceholder ?? "you@example.com")}" style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px" /></div><div><label style="display:block;margin-bottom:4px;font-size:13px">${esc(p.passwordLabel ?? "Password")}</label><input type="password" placeholder="${esc(p.passwordPlaceholder ?? "••••••••")}" style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px" /></div><button type="submit" style="padding:10px 24px;background:#2563eb;color:#fff;border:none;border-radius:6px;font-weight:600">${esc(p.buttonText ?? "Sign In")}</button>${p.showRegisterLink ? `<p style="font-size:13px;color:#6b7280">${esc(p.registerPrefix ?? "Don't have an account?")} <a href="#" style="color:#2563eb">${esc(p.registerText ?? "Create account")}</a></p>` : ""}</form>`;
    case "register_form":
      return `<form style="display:flex;flex-direction:column;gap:12px;max-width:360px"><div><label style="display:block;margin-bottom:4px;font-size:13px">${esc(p.emailLabel ?? "Email")}</label><input type="email" placeholder="${esc(p.emailPlaceholder ?? "you@example.com")}" style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px" /></div><div><label style="display:block;margin-bottom:4px;font-size:13px">${esc(p.passwordLabel ?? "Password")}</label><input type="password" placeholder="${esc(p.passwordPlaceholder ?? "••••••••")}" style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px" /></div><div><label style="display:block;margin-bottom:4px;font-size:13px">${esc(p.confirmPasswordLabel ?? "Confirm password")}</label><input type="password" style="width:100%;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px" /></div><button type="submit" style="padding:10px 24px;background:#2563eb;color:#fff;border:none;border-radius:6px;font-weight:600">${esc(p.buttonText ?? "Create account")}</button></form>`;
    case "newsletter_form":
      // Same capture path as the standalone form_* widgets (renderColumn
      // only wraps those in a <form>, and this widget is self-contained,
      // so it needs its own real <form>/action/hidden fields here).
      return `<form method="POST" action="/api/public/cms-forms/submit" style="display:flex;gap:8px">${
        ctx.pageId ? `<input type="hidden" name="page_id" value="${esc(ctx.pageId)}" />` : ""
      }<input type="text" name="_hp" value="" autocomplete="off" tabindex="-1" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0" aria-hidden="true" /><input type="email" name="email" required placeholder="${esc(p.placeholder ?? "Enter your email")}" style="flex:1;padding:10px 12px;border:1px solid #d1d5db;border-radius:6px" /><button type="submit" style="padding:10px 20px;background:#2563eb;color:#fff;border:none;border-radius:6px;font-weight:600">${esc(p.buttonText ?? "Subscribe")}</button></form>`;
    case "nav_menu": {
      const color = typeof p.color === "string" ? p.color : "#374151";
      const navId = `nm_${widget.id}`;

      // The editor bakes a saved menu's items onto the widget as a snapshot
      // the moment it's selected (navMenuInspectors.jsx's selectMenu()) —
      // that snapshot, nested dropdowns included, is the real source of
      // truth for what the user sees in the editor, so it's rendered here
      // exactly as stored, not re-fetched live from cms_menus.
      function toLinkNode(raw: unknown): MenuLinkNode {
        const item = (raw ?? {}) as Record<string, unknown>;
        const children = Array.isArray(item.children) ? item.children.map(toLinkNode) : [];
        return { label: typeof item.label === "string" ? item.label : "Link", url: typeof item.url === "string" ? item.url : "#", children };
      }
      const rawItems = Array.isArray(p.items) ? p.items : [];
      if (rawItems.length > 0) {
        return `<nav><ul class="${navId}" style="display:flex;gap:${px(p.gap ?? 20)};margin:0;padding:0">${renderMenuTree(rawItems.map(toLinkNode), navId, color)}</ul></nav>`;
      }

      // No snapshot saved yet (e.g. a stale/legacy widget) — fall back to a
      // fresh DB resolution of the bound menu, if any.
      const resolved = typeof p.nav_menu_id === "string" ? ctx.menus?.get(p.nav_menu_id) : undefined;
      if (resolved) {
        return `<nav><ul class="${navId}" style="display:flex;gap:${px(p.gap ?? 20)};margin:0;padding:0">${renderMenuTree(resolved, navId, color)}</ul></nav>`;
      }
      return `<nav style="display:flex;gap:${px(p.gap ?? 20)}"></nav>`;
    }
    case "social_proof": {
      const avatars = Array.isArray(p.avatars) ? p.avatars : [];
      const rating = Math.max(0, Math.min(5, Number(p.rating) || 5));
      return `<div style="display:flex;align-items:center;gap:12px;text-align:${esc(p.align ?? "left")}">${
        p.showAvatars
          ? `<div style="display:flex">${avatars.map((a) => `<img src="${esc((a as Record<string, unknown>).url ?? "")}" style="width:${px(p.avatarSize ?? 48)};height:${px(p.avatarSize ?? 48)};border-radius:999px;margin-left:-8px;border:2px solid #fff" />`).join("")}</div>`
          : ""
      }<div>${p.showStars ? `<div style="color:${esc(p.starColor ?? "#F59E0B")};font-size:${px(p.starSize ?? 22)}">${"★".repeat(Math.round(rating))}${"☆".repeat(5 - Math.round(rating))}</div>` : ""}<p style="margin:0;color:${esc(p.textColor ?? "#334155")};font-size:${px(p.textSize ?? 18)}">${esc(p.text ?? "Trusted by 1000+ clients")}</p></div></div>`;
    }
    case "tabs": {
      const items = Array.isArray(p.items) ? p.items : [{ title: "Tab 1", content: "Content for tab 1" }];
      return `<div><div style="display:flex;gap:4px;border-bottom:1px solid #e5e7eb">${items
        .map((it, i) => `<div style="padding:8px 16px;font-weight:600;${i === 0 ? "border-bottom:2px solid #2563eb" : "color:#6b7280"}">${esc((it as Record<string, unknown>).title ?? `Tab ${i + 1}`)}</div>`)
        .join("")}</div><div style="padding:16px 0">${esc((items[0] as Record<string, unknown>)?.content ?? "")}</div></div>`;
    }
    case "testimonial":
    case "testimonials": {
      const items = Array.isArray(p.items) ? p.items : [p];
      return `<div style="display:flex;gap:16px;flex-wrap:wrap">${items
        .map((it) => {
          const item = it as Record<string, unknown>;
          const rating = Math.max(0, Math.min(5, Number(item.rating) || 0));
          return `<div style="flex:1;min-width:240px;padding:20px;border-radius:${px(p.borderRadiusTop ?? 10)};border:1px solid #f1f1f1">${rating ? `<div style="color:${esc(p.starColor ?? "#F59E0B")}">${"★".repeat(Math.round(rating))}${"☆".repeat(5 - Math.round(rating))}</div>` : ""}<p style="color:${esc(p.quoteColor ?? "#374151")}">"${esc(item.quote ?? "")}"</p><div style="display:flex;align-items:center;gap:10px;margin-top:12px">${item.avatarUrl ? `<img src="${esc(item.avatarUrl)}" style="width:${px(p.avatarSize ?? 40)};height:${px(p.avatarSize ?? 40)};border-radius:999px" />` : ""}<div><div style="font-weight:600;color:${esc(p.nameColor ?? "#111827")}">${esc(item.name ?? "")}</div><div style="font-size:13px;color:${esc(p.roleColor ?? "#6b7280")}">${esc(item.role ?? "")}</div></div></div></div>`;
        })
        .join("")}</div>`;
    }
    case "text_timeline": {
      const items = Array.isArray(p.items) ? p.items : [];
      return `<div style="display:flex;flex-direction:column;gap:${px(p.gap ?? 34)}">${items
        .map((it) => {
          const item = it as Record<string, unknown>;
          return `<div style="display:flex;gap:16px"><div style="width:12px;height:12px;border-radius:${p.markerShape === "square" ? "0" : "999px"};background:${esc(p.markerColor ?? "#111827")};margin-top:4px;flex-shrink:0"></div><div style="padding:16px;border-radius:${px(p.cardRadius ?? 0)};border:1px solid ${esc(p.cardBorderColor ?? "#f1f1f1")};background:${esc(p.cardColor ?? "#ffffff")};flex:1"><div style="font-weight:600">${esc(item.title ?? "")}</div><div style="font-size:13px;color:#6b7280">${esc(item.date ?? "")}</div><div style="margin-top:6px">${esc(item.description ?? "")}</div></div></div>`;
        })
        .join("")}</div>`;
    }
    case "pricing_table": {
      const plan = typeof p.plan === "object" && p.plan ? (p.plan as Record<string, unknown>) : null;
      const plans = plan ? [plan] : Array.isArray(p.plans) ? p.plans : [];
      return `<div style="display:flex;gap:16px;flex-wrap:wrap">${plans
        .map((pl) => {
          const item = pl as Record<string, unknown>;
          const features = Array.isArray(item.features) ? item.features : [];
          return `<div style="flex:1;min-width:220px;padding:24px;border-radius:12px;border:1px solid #e5e7eb;${item.featured ? "border-color:#2563eb;box-shadow:0 0 0 1px #2563eb" : ""}"><h3 style="margin:0 0 4px">${esc(item.title ?? "")}</h3><p style="color:#6b7280;font-size:14px">${esc(item.description ?? "")}</p><div style="font-size:32px;font-weight:700;margin:12px 0">${esc(item.monthlyPrice ?? item.price ?? "")}<span style="font-size:14px;font-weight:400;color:#6b7280">${esc(item.monthlyPeriod ?? item.period ?? "")}</span></div><ul style="list-style:none;padding:0;margin:0 0 16px;display:flex;flex-direction:column;gap:6px">${features.map((f) => `<li>✓ ${esc(f)}</li>`).join("")}</ul><a href="${esc(item.buttonUrl ?? "#")}" style="display:block;text-align:center;padding:10px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">${esc(item.buttonText ?? "Choose plan")}</a></div>`;
        })
        .join("")}</div>`;
    }
    case "ai_prompt_input":
      return `<form action="${esc(p.submitUrl ?? "#")}" style="display:flex;gap:8px;max-width:${px(p.maxWidth ?? 640)};border:1px solid ${esc(p.borderColor ?? "#d1d5db")};border-radius:${px(p.borderRadius ?? 12)};padding:8px;background:${esc(p.backgroundColor ?? "#ffffff")}"><input type="text" placeholder="${esc(p.placeholder ?? "")}" style="flex:1;border:none;outline:none;color:${esc(p.textColor ?? "#111827")}" /><button type="submit" style="padding:8px 16px;background:#2563eb;color:#fff;border:none;border-radius:8px">Go</button></form>`;
    default:
      return `<!-- widget type "${esc(widget.type)}" not implemented in render.ts yet -->`;
  }
}

function renderColumn(column: Column, ctx: RenderContext = {}): string {
  const base = column.spans.base ?? 12;
  const widthPercent = Math.max(1, Math.min(100, (base / 12) * 100));
  const widgetsHtml = column.widgets.map((w) => renderWidget(w, ctx)).join("");
  const hasFormFields = column.widgets.some((w) => FORM_FIELD_WIDGET_TYPES.has(w.type));
  const inner = hasFormFields
    ? `<form method="POST" action="/api/public/cms-forms/submit" style="display:flex;flex-direction:column;gap:16px;width:100%">${
        ctx.pageId ? `<input type="hidden" name="page_id" value="${esc(ctx.pageId)}" />` : ""
      }<input type="text" name="_hp" value="" autocomplete="off" tabindex="-1" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0" aria-hidden="true" />${widgetsHtml}</form>`
    : widgetsHtml;
  return `<div style="flex:0 0 ${widthPercent}%;max-width:${widthPercent}%;display:flex;flex-direction:column;gap:16px;padding:0 8px;box-sizing:border-box">${inner}</div>`;
}

function renderSection(section: Section, ctx: RenderContext = {}): string {
  const style = section.style ?? {};
  return `<section style="${sectionStyleToCss(style)}">
    <div style="max-width:${containerMaxWidth(style)};margin:0 auto;display:flex;flex-wrap:wrap;gap:${px(style.gap ?? 0)}">
      ${section.columns.map((c) => renderColumn(c, ctx)).join("\n")}
    </div>
  </section>`;
}

/** Renders a full page-mode document to flexbox-based HTML (browser preview/publish, not email-safe — see email-renderer.ts for the table-based path). Pass `ctx.menus` to resolve nav_menu widgets bound to a saved cms_menus row (see ResolvedMenuNode) into real nested links; omit it and those widgets fall back to their own flat inline items. */
export function renderDocument(doc: BuilderDocument, ctx: RenderContext = {}): string {
  return doc.sections.map((s) => renderSection(s, ctx)).join("\n");
}

export { renderWidget, renderColumn, renderSection };

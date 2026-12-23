/**
 * Workspace email branding (Settings → Customization → Brand → Email). Server-only.
 *
 * Automated emails (booking notices, task reminders, workflow and invoice
 * emails) pass this to sendResendEmail, which then:
 *   - uses `fromName` when the email account has no from-name of its own,
 *   - appends the footer to the plain-text body,
 *   - sends an HTML version with the logo, header color, and footer.
 * Inbox replies and security codes stay plain text and are not branded.
 */
import { sbAny } from "@/lib/supabase/untyped";

export type EmailBrand = {
  fromName: string | null;
  logoUrl: string | null;
  headerColor: string | null;
  primaryColor: string | null;
  footer: string | null;
  brandName: string | null;
};

const HEX = /^#[0-9a-f]{3,8}$/i;

function clean(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Color fields take hex or an HSL triplet ("220 90% 56%"); emails get hex. */
function color(value: unknown): string | null {
  const v = clean(value);
  if (!v) return null;
  if (HEX.test(v)) return v;
  const m = v.match(/^(?:hsl\()?\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*\)?$/i);
  if (!m) return null;
  const h = (((Number(m[1]) % 360) + 360) % 360) / 360;
  const s = Math.min(100, Number(m[2])) / 100;
  const l = Math.min(100, Number(m[3])) / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    const c =
      x < 1 / 6
        ? p + (q - p) * 6 * x
        : x < 1 / 2
          ? q
          : x < 2 / 3
            ? p + (q - p) * (2 / 3 - x) * 6
            : p;
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(h + 1 / 3)}${channel(h)}${channel(h - 1 / 3)}`;
}

function httpsUrl(value: unknown): string | null {
  const v = clean(value);
  return v && /^https:\/\//i.test(v) ? v : null;
}

/** The live brand of a workspace, or null when it has none. Never throws. */
export async function loadEmailBrand(
  client: unknown,
  workspaceId: string,
): Promise<EmailBrand | null> {
  try {
    const { data } = await sbAny(client)
      .from("white_label_configs")
      .select(
        "is_active, brand_name, logo_url, primary_color, email_logo_url, email_from_name, email_primary_color, email_header_color, custom_email_footer",
      )
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    const c = data as Record<string, unknown> | null;
    if (!c?.is_active) return null;
    const brand: EmailBrand = {
      fromName: clean(c.email_from_name),
      logoUrl: httpsUrl(c.email_logo_url) ?? httpsUrl(c.logo_url),
      headerColor: color(c.email_header_color),
      primaryColor: color(c.email_primary_color) ?? color(c.primary_color),
      footer: clean(c.custom_email_footer),
      brandName: clean(c.brand_name),
    };
    return Object.values(brand).some(Boolean) ? brand : null;
  } catch {
    return null;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escaped text with line breaks kept and bare https links made clickable. */
function textToHtml(text: string, linkColor: string): string {
  return escapeHtml(text)
    .replace(
      /https:\/\/[^\s<]+/g,
      (url) => `<a href="${url}" style="color:${linkColor}">${url}</a>`,
    )
    .replace(/\r?\n/g, "<br>");
}

/** Plain-text body with the brand footer appended. */
export function brandedText(text: string, brand: EmailBrand | null | undefined): string {
  return brand?.footer ? `${text}\n\n--\n${brand.footer}` : text;
}

/** A simple, table-based HTML email (renders in Gmail, Outlook, Apple Mail). */
export function brandedHtml(text: string, brand: EmailBrand): string {
  const header = brand.headerColor ?? "#ffffff";
  const accent = brand.primaryColor ?? "#111827";
  const alt = escapeHtml(brand.brandName ?? "");
  const logo = brand.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl)}" alt="${alt}" height="40" style="display:block;max-height:40px;border:0">`
    : alt
      ? `<span style="font-size:18px;font-weight:600;color:${accent}">${alt}</span>`
      : "";
  const footer = brand.footer
    ? `<tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font-size:12px;line-height:18px;color:#6b7280">${textToHtml(brand.footer, accent)}</td></tr>`
    : "";
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden">
${logo ? `<tr><td style="padding:16px 24px;background:${header};border-bottom:3px solid ${accent}">${logo}</td></tr>` : `<tr><td style="height:4px;background:${accent}"></td></tr>`}
<tr><td style="padding:24px;font-size:14px;line-height:22px;color:#111827">${textToHtml(text, accent)}</td></tr>
${footer}
</table></body></html>`;
}

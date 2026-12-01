/* ============================================================
   Global Footer — the link columns, shared by the builder's
   footer block, the Module 7 layout frame and the region drawer.
   Column 1 is always the brand; `groups` are the link columns
   that follow it. Stored on the footer variant's block props, so
   Save writes them with the variant (one revision for all layouts).
   ============================================================ */

import type { LinkRef } from "./menu-db";

/** One footer link: its label, its typed destination, and the address resolved when the menu was applied. */
export interface FooterLink { label: string; link: LinkRef | null; href: string | null }
export interface FooterGroup { title: string; links: FooterLink[] }

/* The footer as it has always been drawn. A variant without `groups` renders exactly this. */
const plain = (labels: string[]): FooterLink[] => labels.map((label) => ({ label, link: null, href: null }));
export const DEFAULT_FOOTER_GROUPS: FooterGroup[] = [
  { title: "Company", links: plain(["About us", "Careers", "Press"]) },
  { title: "Study", links: plain(["Destinations", "Scholarships", "Intakes"]) },
  { title: "Support", links: plain(["Contact", "Eligibility", "Help centre"]) }
];

/** Number of columns including the brand column; 1..4, default 2 (the builder's default). */
export function footerCols(p: { columns?: unknown }): number {
  return Math.max(1, Math.min(4, Number(p.columns ?? 2)));
}

/** The stored link columns, or the default when the variant has none (or a malformed list). */
export function footerGroups(p: { groups?: unknown }): FooterGroup[] {
  const g = p.groups;
  if (!Array.isArray(g)) return DEFAULT_FOOTER_GROUPS;
  const ok = g.every((x) => x && typeof x === "object" && typeof (x as FooterGroup).title === "string" && Array.isArray((x as FooterGroup).links));
  if (!ok) return DEFAULT_FOOTER_GROUPS;
  /* older variants stored link names as strings: read them as plain links with no destination */
  return (g as { title: string; links: unknown[] }[]).map((grp) => ({
    title: grp.title,
    links: grp.links.map((l): FooterLink => typeof l === "string"
      ? { label: l, link: null, href: null }
      : { label: String((l as FooterLink).label ?? ""), link: (l as FooterLink).link ?? null, href: (l as FooterLink).href ?? null }),
  }));
}

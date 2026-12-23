import { useRouterState } from "@tanstack/react-router";
import { NAV_ITEMS, NAV_GROUPS } from "@/components/app/nav-config";
import { findApiConfigAncestry } from "@/components/app/settings/api-config-sections";
import { useNavLabel } from "@/lib/i18n/nav-label";

export type Crumb = { label: string; to?: string };

const NAV_BY_PATH = new Map(NAV_ITEMS.map((i) => [i.to, i]));
const GROUP_LABEL = new Map(NAV_GROUPS.map((g) => [g.id, g.label]));

/**
 * Derives breadcrumbs from the current route match chain.
 *
 * Precedence for each match:
 *  1. Matching `NAV_ITEMS` entry — builds the full sidebar hierarchy (group,
 *     then `category` sub-group, e.g. "Communications → WhatsApp") so
 *     breadcrumbs and the sidebar are always in lockstep. `staticData.breadcrumb`,
 *     if also set on the route, only overrides the leaf's display text — it
 *     no longer skips the hierarchy (it used to be checked first and replace
 *     the whole trail with a single flat crumb, which is why routes with both
 *     a nav entry *and* a static breadcrumb — most list pages — lost their
 *     group/category prefix entirely).
 *  2. `staticData.breadcrumb` alone, for routes with no `NAV_ITEMS` entry
 *     (dynamic detail pages like `/contacts/:id` aren't in the sidebar).
 *  3. Titleised path segment fallback.
 */
export function useBreadcrumbs(): Crumb[] {
  const matches = useRouterState({ select: (s) => s.matches });
  const navLabel = useNavLabel();

  const crumbs: Crumb[] = [];
  const pushGroupCrumb = (label: string) => {
    const last = crumbs.at(-1);
    if (!last || last.label !== label) crumbs.push({ label });
  };

  let lastNavTrail: { group: string; category?: string; start: number } | null = null;

  for (const m of matches) {
    if (m.pathname === "/" || m.routeId === "__root__") continue;
    const normPath = m.pathname.length > 1 ? m.pathname.replace(/\/+$/, "") : m.pathname;
    const staticLabel = (m.staticData as { breadcrumb?: string } | undefined)?.breadcrumb;
    const nav = NAV_BY_PATH.get(normPath);

    // A layout route and its index route share one pathname ("/helpdesk" and
    // "/helpdesk/") — don't repeat the whole trail for the second match.
    if (crumbs.at(-1)?.to === normPath) continue;

    if (normPath.startsWith("/api-config/")) {
      const sectionId = normPath.slice("/api-config/".length).split("/")[0] ?? "";
      const ancestry = findApiConfigAncestry(sectionId);
      if (ancestry) {
        pushGroupCrumb(navLabel("API Configurations"));
        pushGroupCrumb(navLabel(ancestry.groupLabel));
        if (ancestry.subgroupLabel) pushGroupCrumb(navLabel(ancestry.subgroupLabel));
        crumbs.push({ label: staticLabel ?? navLabel(ancestry.section.label), to: normPath });
        continue;
      }
    }

    if (nav) {
      // A layout route and its child pages are often both sidebar entries in the
      // same group/category (e.g. /helpdesk "Ticket Queue" + /helpdesk/manage).
      // The child's trail already contains the whole path, so it replaces the
      // parent's instead of being appended after it (which repeated the group
      // and category: "Communications › Helpdesk › Ticket Queue › Communications …").
      if (
        lastNavTrail &&
        lastNavTrail.group === nav.group &&
        lastNavTrail.category === nav.category
      ) {
        crumbs.length = lastNavTrail.start;
      }
      lastNavTrail = { group: nav.group, category: nav.category, start: crumbs.length };
      const groupLabel = GROUP_LABEL.get(nav.group);
      if (groupLabel && groupLabel !== nav.label) pushGroupCrumb(groupLabel);
      if (nav.category && nav.category !== nav.label) pushGroupCrumb(nav.category);
      crumbs.push({ label: staticLabel ?? nav.label, to: normPath });
      continue;
    }

    if (staticLabel) {
      crumbs.push({ label: staticLabel, to: normPath });
      continue;
    }

    // Fall back to the last path segment; skip pathless layout ids.
    if (m.routeId.split("/").at(-1)?.startsWith("_")) continue;
    const seg = normPath.split("/").filter(Boolean).at(-1);
    if (!seg) continue;
    const label =
      seg.startsWith(":") || seg.match(/^[0-9a-f-]{8,}$/i)
        ? `#${seg.slice(0, 6)}`
        : seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " ");
    crumbs.push({ label, to: normPath });
  }
  // Never show the same label twice in a row (e.g. category "Helpdesk" then a
  // leaf labelled "Helpdesk").
  return crumbs.filter((c, i) => i === 0 || c.label !== crumbs[i - 1].label);
}

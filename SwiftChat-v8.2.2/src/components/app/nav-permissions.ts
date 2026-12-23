import { NAV_ITEMS } from "./nav-config";

/**
 * Path -> required permission lookup derived from `NAV_ITEMS`.
 *
 * Hiding a sidebar link is not access control: only 11 of the ~265 routes under
 * `src/routes/_authenticated/` carry their own `beforeLoad` gate, so a
 * restricted user could simply type `/billing` or `/roles` and get the full
 * page. This map lets ONE gate at the authenticated layout enforce every
 * nav-reachable path instead of touching every route file.
 *
 * Rules:
 * - External entries (`external: true`, e.g. the docs link) are not app paths.
 * - Several entries share the same `to` (Social Studio alone has ten). We take
 *   the LEAST restrictive reading: if ANY entry for a path has no `permission`,
 *   the path is ungated; when they all have permissions but disagree, holding
 *   any ONE of them is enough.
 * - `feature` keys are a second, independent check read the same way: if any
 *   entry for a path has no `feature`, none is needed; otherwise holding any
 *   ONE of them is enough (the page itself hides the areas the user lacks,
 *   e.g. Social Studio tabs).
 */
type PathRule = { permissions: Set<string> | null; features: Set<string> | null };

const PATH_RULES: ReadonlyMap<string, PathRule> = (() => {
  const map = new Map<string, PathRule>();
  // An entry without a key wins outright — least restrictive.
  const merge = (keys: Set<string> | null, key: string | undefined) =>
    keys && key ? keys.add(key) : null;

  for (const item of NAV_ITEMS) {
    if (item.external) continue;
    const path = normalizePath(item.to);
    // "/" would prefix-match the entire app; it is never a gate.
    if (path === "/" || !path.startsWith("/")) continue;

    const rule = map.get(path);
    if (!rule) {
      map.set(path, {
        permissions: item.permission ? new Set([item.permission]) : null,
        features: item.feature ? new Set([item.feature]) : null,
      });
      continue;
    }
    rule.permissions = merge(rule.permissions, item.permission);
    rule.features = merge(rule.features, item.feature);
  }

  return map;
})();

/** Strip the query/hash and any trailing slash, keeping a leading "/". */
function normalizePath(input: string): string {
  const path = input.split("?")[0].split("#")[0];
  if (path.length > 1 && path.endsWith("/")) return path.replace(/\/+$/, "") || "/";
  return path;
}

/**
 * Permissions that satisfy `pathname`, by longest-prefix match so nested
 * routes inherit their parent's gate (`/deals/123` -> `/deals`). Returns an
 * empty array when the path is ungated or unknown to the nav config.
 *
 * Holding ANY returned permission grants access (see the least-restrictive
 * rule above).
 */
export function requiredPermissionsForPath(pathname: string): string[] {
  const keys = matchRule(pathname)?.permissions;
  return keys ? [...keys] : [];
}

/**
 * Feature keys `pathname` needs on top of its module permission
 * (`/helpdesk/macros` -> `helpdesk.setup`). Holding ANY returned key is
 * enough; empty when the path needs none.
 */
export function requiredFeaturesForPath(pathname: string): string[] {
  const keys = matchRule(pathname)?.features;
  return keys ? [...keys] : [];
}

/** Longest-prefix match, so nested routes inherit their parent's rule. */
function matchRule(pathname: string): PathRule | undefined {
  const path = normalizePath(pathname);
  let bestLength = -1;
  let best: PathRule | undefined;

  for (const [navPath, rule] of PATH_RULES) {
    const isMatch = path === navPath || path.startsWith(`${navPath}/`);
    if (!isMatch) continue;
    if (navPath.length <= bestLength) continue;
    bestLength = navPath.length;
    best = rule;
  }

  return best;
}

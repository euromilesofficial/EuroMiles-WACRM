export type NavMatchTarget = {
  to?: string;
  exact?: boolean;
  hash?: string;
  defaultHash?: boolean;
};

export function normalizeNavHash(hash?: string | null): string {
  return typeof hash === "string" ? hash.replace(/^#/, "") : "";
}

export function isNavTargetActive(
  node: NavMatchTarget,
  pathname: string,
  rawHash?: string | null,
  siblings: readonly NavMatchTarget[] = [],
): boolean {
  if (!node.to) return false;

  const shadowed =
    pathname !== node.to &&
    siblings.some(
      (other) =>
        !!other.to &&
        other.to !== node.to &&
        other.to.startsWith(`${node.to}/`) &&
        (pathname === other.to || pathname.startsWith(`${other.to}/`)),
    );

  const exact = node.exact || shadowed;
  const pathMatches = exact
    ? pathname === node.to
    : pathname === node.to || pathname.startsWith(`${node.to}/`);
  if (!pathMatches) return false;

  const currentHash = normalizeNavHash(rawHash);
  if (node.hash !== undefined) {
    if (pathname !== node.to) return false;
    if (currentHash === node.hash) return true;
    return !!node.defaultHash && currentHash === "";
  }

  const hasHashedSiblings = siblings.some(
    (other) => other.to === node.to && other.hash !== undefined,
  );
  if (hasHashedSiblings && currentHash !== "") {
    return false;
  }

  return true;
}

export function hasActiveNavDescendant<T extends NavMatchTarget & { children?: readonly T[] }>(
  node: T,
  pathname: string,
  rawHash?: string | null,
  siblings: readonly T[] = [],
): boolean {
  if (isNavTargetActive(node, pathname, rawHash, siblings)) return true;
  const children = node.children ?? [];
  return children.some((child) => hasActiveNavDescendant(child, pathname, rawHash, children));
}

/** True on full-bleed canvas builders where chrome yields to the workspace. */
export function isFlowBuilderRoute(pathname: string): boolean {
  return (
    /^\/automations\/[^/]+(?:\/|$)/.test(pathname) ||
    /^\/chatbots\/[^/]+\/builder(?:\/|$)/.test(pathname)
  );
}

/** True on routes that force the mini 60px icon sidebar (Inbox, Flow Builders). */
export function isSidebarLockedMiniRoute(pathname: string): boolean {
  return pathname === "/inbox" || pathname.startsWith("/inbox/") || isFlowBuilderRoute(pathname);
}

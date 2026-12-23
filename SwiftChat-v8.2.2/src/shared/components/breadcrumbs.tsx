import { Link } from "@tanstack/react-router";
import { ChevronRight, Home } from "lucide-react";
import { useBreadcrumbs } from "@/shared/hooks/use-breadcrumbs";

/**
 * Breadcrumb trail rendered from the current route match chain.
 * Drop into any page — it reads directly from the router.
 */
export function Breadcrumbs({
  homeTo = "/dashboard",
  pageTitle,
}: {
  homeTo?: string;
  /** The bold title rendered right after the trail; an ancestor that repeats it is dropped. */
  pageTitle?: string;
}) {
  const crumbs = useBreadcrumbs();
  /*
   * The trail's last crumb always restates the current page — the same text
   * the bold page title (rendered right after this component) already shows.
   * Stacked on their own rows that repetition read as a path vs. a heading,
   * but inline on one line it reads as a literal duplicate ("Custom Fields
   * Custom Fields"). Only the ancestor path adds information, so the trail
   * stops one short of "you are here" and a trailing chevron hands off to
   * the title instead of restating it.
   */
  const ancestors = crumbs.slice(0, -1);
  // Drop the trailing ancestor when it just restates the page title
  // ("Communications › Helpdesk › Helpdesk").
  const wanted = pageTitle?.trim().toLowerCase();
  if (wanted && (ancestors.at(-1)?.label ?? "").trim().toLowerCase() === wanted) ancestors.pop();
  if (ancestors.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-1.5 text-xs text-muted-foreground"
    >
      <Link
        to={homeTo}
        aria-label="Home"
        className="control-focus inline-flex items-center gap-1 rounded-sm hover:text-foreground"
      >
        <Home className="w-3 h-3" aria-hidden="true" />
      </Link>
      {ancestors.map((c, i) => (
        <span key={`${c.to ?? "group"}-${i}`} className="inline-flex items-center gap-1.5">
          <ChevronRight className="w-3 h-3 opacity-60" aria-hidden="true" />
          {c.to ? (
            <Link to={c.to} className="control-focus rounded-sm hover:text-foreground">
              {c.label}
            </Link>
          ) : (
            <span>{c.label}</span>
          )}
        </span>
      ))}
      <ChevronRight className="w-3 h-3 opacity-60" aria-hidden="true" />
    </nav>
  );
}

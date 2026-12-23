import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import DOMPurify from "dompurify";
import { HeaderSlot } from "@/lib/layout/header-height";
import { useTenantBrand, socialUrl, type TenantSocials } from "@/hooks/use-tenant-brand";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { APP_VERSION_LABEL } from "@/lib/app-version";
import { docsUrl } from "@/lib/docs/links";
import { SHOW_RESOURCE_LINKS } from "@/lib/docs/visibility";

const footerLinkClass =
  "rounded-control control-focus px-1 -mx-1 text-muted-foreground hover:text-foreground transition-colors text-xs";

export function AppFooter() {
  const { t } = useTranslation("shell");
  const year = new Date().getFullYear();
  const brand = useTenantBrand();
  const platform = usePlatformBranding();
  return (
    <HeaderSlot
      as="footer"
      data-area="footer"
      border="top"
      tone="surface"
      role="contentinfo"
      aria-label={t("footer.ariaLabel")}
      className="bg-[var(--footer-background,var(--color-white))] dark:bg-[var(--footer-background,var(--bg-layer-1))] text-[var(--footer-foreground,var(--foreground))] border-[var(--footer-border,var(--hairline))]"
    >
      <div className="flex w-full items-center justify-between gap-4 text-base text-muted-foreground">
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="flex min-w-0 items-center gap-2"
        >
          <span
            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-success animate-pulse"
            aria-hidden="true"
          />
          <span className="truncate">{t("footer.operational")}</span>
          <span className="opacity-40 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs">
            {brand.name} · {APP_VERSION_LABEL}
          </span>
        </div>
        <BrandSocials socials={brand.socials} />
        <nav
          aria-label={t("footer.navAriaLabel")}
          className="hidden sm:flex items-center gap-x-4 whitespace-nowrap"
        >
          <Link to="/settings" className={footerLinkClass}>
            {t("footer.settings")}
          </Link>
          {SHOW_RESOURCE_LINKS && (
            <a
              href={docsUrl()}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("footer.docsAriaLabel")}
              className={`${footerLinkClass} hidden md:inline`}
            >
              {t("footer.docs")}
            </a>
          )}
          {SHOW_RESOURCE_LINKS && (
            <a
              href={docsUrl("changelog")}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("footer.changelogAriaLabel")}
              className={`${footerLinkClass} hidden md:inline`}
            >
              {t("footer.changelog")}
            </a>
          )}
          {SHOW_RESOURCE_LINKS && (
            <a
              href={docsUrl("status")}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("footer.statusAriaLabel")}
              className={`${footerLinkClass} hidden lg:inline`}
            >
              {t("footer.status")}
            </a>
          )}
          {/* A workspace's own support link (Brand → Identity) replaces the docs one. */}
          {(brand.supportHref || SHOW_RESOURCE_LINKS) && (
            <a
              href={brand.supportHref ?? docsUrl("support")}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("footer.supportAriaLabel")}
              className={`${footerLinkClass} hidden lg:inline`}
            >
              {t("footer.support")}
            </a>
          )}
          {platform.supportEmail && (
            <a
              href={`mailto:${platform.supportEmail}`}
              className={`${footerLinkClass} hidden lg:inline`}
              aria-label={t("footer.contactAriaLabel", { email: platform.supportEmail })}
            >
              {t("footer.contact")}
            </a>
          )}
          {platform.footerHtml && (
            <span
              className="hidden lg:inline text-muted-foreground [&_a]:underline hover:[&_a]:text-foreground"
              // Allow-list sanitized server-side, then sanitized again here on render.
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(platform.footerHtml, {
                  ALLOWED_TAGS: ["a", "span", "b", "strong", "i", "em", "u", "small", "br", "p"],
                  ALLOWED_ATTR: ["href", "target", "rel", "title"],
                }),
              }}
            />
          )}
          <span className="text-muted-foreground text-xs">
            {t("footer.copyright", { year, brand: brand.name })}
          </span>
        </nav>
        <span className="sm:hidden text-muted-foreground">
          {t("footer.copyright", { year, brand: brand.name })}
        </span>
      </div>
    </HeaderSlot>
  );
}

const SOCIAL_BRAND_LABELS: Partial<Record<keyof TenantSocials, string>> = {
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  threads: "Threads",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

const SOCIAL_KEYS: (keyof TenantSocials)[] = [
  "x",
  "instagram",
  "facebook",
  "tiktok",
  "threads",
  "youtube",
  "linkedin",
  "website",
];

/** Real workspace social handles from White Label settings. Hidden until set. */
function BrandSocials({ socials }: { socials: TenantSocials }) {
  const { t } = useTranslation("shell");
  const links = SOCIAL_KEYS.map((k) => ({
    key: k,
    label: SOCIAL_BRAND_LABELS[k] ?? t("footer.website"),
    href: socialUrl(k, socials[k]),
  })).filter((l) => !!l.href);
  if (links.length === 0) return null;
  return (
    <nav
      aria-label={t("footer.socialLinksAriaLabel")}
      className="hidden lg:flex items-center gap-x-3 whitespace-nowrap"
    >
      {links.map((l) => (
        <a
          key={l.key}
          href={l.href as string}
          target="_blank"
          rel="noreferrer noopener me"
          className={footerLinkClass}
        >
          {l.label}
        </a>
      ))}
    </nav>
  );
}

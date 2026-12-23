import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SiInstagram, SiMessenger, SiTelegram, SiWhatsapp } from "react-icons/si";
import { Brand, BrandWordmark, PlatformLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ctaAttrs } from "@/lib/analytics/events";
import { openCookiePreferences } from "@/lib/compliance/cookie-consent";
import { docsUrl } from "@/lib/docs/links";
import { SHOW_RESOURCE_LINKS } from "@/lib/docs/visibility";
import { useLandingContent } from "@/lib/marketing/landing-overrides";

function CornerPlus({
  corner,
  className,
  size = "size-3.5",
}: {
  corner: "tl" | "tr" | "bl" | "br";
  className?: string;
  size?: string;
}) {
  const vertical = corner[0] === "t" ? "top-0 -translate-y-1/2" : "bottom-0 translate-y-1/2";
  const horizontal = corner[1] === "l" ? "left-0 -translate-x-1/2" : "right-0 translate-x-1/2";
  return (
    <svg
      aria-hidden
      viewBox="0 0 10 10"
      className={`absolute z-10 ${size} ${className ?? "text-foreground/90"} ${vertical} ${horizontal}`}
    >
      <path d="M5 0v10M0 5h10" stroke="currentColor" strokeWidth="0.3" />
    </svg>
  );
}

type FooterLinkItem = {
  label: string;
  href: string;
  external?: boolean;
};

function FooterColumnLink({ item }: { item: FooterLinkItem }) {
  const content = (
    <>
      <span className="size-1 rounded-full bg-hero-foreground/30 transition-colors group-hover:bg-hero-accent" />
      <span className="transition-transform group-hover:translate-x-0.5">{item.label}</span>
    </>
  );

  if (item.external || /^https?:\/\//i.test(item.href)) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        className="link-marketing-onhero group inline-flex items-center gap-1.5"
      >
        {content}
      </a>
    );
  }

  if (item.href.includes("#")) {
    return (
      <a href={item.href} className="link-marketing-onhero group inline-flex items-center gap-1.5">
        {content}
      </a>
    );
  }

  return (
    <Link
      to={item.href as never}
      className="link-marketing-onhero group inline-flex items-center gap-1.5"
    >
      {content}
    </Link>
  );
}

export function MarketingFooter() {
  const { t } = useTranslation("public");
  const lc = useLandingContent();

  const columns: { title: string; links: FooterLinkItem[] }[] = [
    {
      title: lc.text("footer_col1_title"),
      links: [
        { label: lc.text("footer_link_features"), href: "/features" },
        { label: lc.text("footer_link_tour"), href: "/product" },
        { label: lc.text("footer_link_solutions"), href: "/solutions" },
        { label: lc.text("footer_link_pricing"), href: "/pricing" },
      ],
    },
    {
      title: lc.text("footer_col2_title"),
      links: [
        ...(SHOW_RESOURCE_LINKS
          ? [
              { label: lc.text("footer_link_docs"), href: docsUrl(), external: true },
              { label: lc.text("footer_link_install"), href: "/install" },
            ]
          : []),
        { label: lc.text("footer_link_about"), href: "/about" },
        { label: lc.text("footer_link_contact"), href: "/contact" },
      ],
    },
    {
      title: lc.text("footer_col3_title"),
      links: [
        { label: lc.text("footer_link_privacy"), href: "/legal/privacy-policy" },
        { label: lc.text("footer_link_terms"), href: "/legal/terms-of-service" },
        { label: lc.text("footer_link_cookies"), href: "/legal/cookie-policy" },
        { label: lc.text("footer_link_dpa"), href: "/legal/dpa" },
      ],
    },
  ];

  const channels = [
    { Icon: SiWhatsapp, name: "WhatsApp" },
    { Icon: SiMessenger, name: "Messenger" },
    { Icon: SiInstagram, name: "Instagram" },
    { Icon: SiTelegram, name: "Telegram" },
  ];

  return (
    <footer className="relative border-t border-white/10 bg-gradient-hero">
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        <DotPattern className="fill-white/10 [mask-image:radial-gradient(640px_circle_at_15%_0%,white,transparent)]" />
        <div className="pointer-events-none absolute -top-24 right-0 size-[420px] rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/4 size-[360px] rounded-full bg-accent/25 blur-3xl" />
      </div>

      <div className="relative container-marketing border-white/10! pt-20 pb-14 lg:pt-24">
        <CornerPlus corner="tl" className="text-hero-foreground/60" />
        <CornerPlus corner="tr" className="text-hero-foreground/60" />

        <div className="row-bleed-marketing px-0 border-y border-white/10">
          <div className="grid gap-0 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
            <div className="min-w-0 border-b border-white/10 px-8 py-12 md:border-r lg:border-b-0 lg:px-12">
              <Link to="/" className="flex min-w-0 items-center gap-2 cursor-pointer">
                <PlatformLogo alt="" className="size-6 shrink-0 object-contain" />
                <BrandWordmark className="brand-wordmark min-w-0 truncate text-xl text-hero-foreground" />
              </Link>
              <p className="mt-4 max-w-xs text-base text-hero-foreground-muted/75">
                {lc.text("footer_tagline")}
              </p>
              <div className="mt-6 flex items-center gap-3">
                {channels.map(({ Icon, name }) => (
                  <span
                    key={name}
                    title={name}
                    className="flex size-8 items-center justify-center rounded-full bg-white/10 text-hero-foreground-muted/80 transition-colors hover:bg-white/20 hover:text-hero-foreground"
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                ))}
              </div>
              <Button asChild variant="primary" size="sm" className="mt-6">
                <Link
                  to="/auth"
                  search={{ mode: "sign-up" }}
                  {...ctaAttrs("start-free-trial", "footer")}
                >
                  {lc.text("footer_cta")} <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {columns.map((c, index) => (
              <div
                key={c.title}
                className={`min-w-0 border-t border-white/10 px-8 py-12 md:border-t-0 ${
                  index === 0 ? "md:border-b lg:border-b-0" : ""
                } ${index === 1 ? "md:border-r" : ""} lg:border-r lg:last:border-r-0`}
              >
                <p className="font-display font-semibold uppercase text-[11px] text-hero-foreground-muted/60">
                  {c.title}
                </p>
                <ul className="mt-5 space-y-3 text-base text-hero-foreground-muted/80">
                  {c.links.map((l) => (
                    <li key={l.label}>
                      <FooterColumnLink item={l} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-6 text-base text-hero-foreground-muted/75 sm:flex-row sm:items-center sm:justify-between">
          <span className="truncate">
            &copy; {new Date().getFullYear()} <Brand />.{" "}
            <span className="hidden sm:inline-flex">{lc.text("footer_rights")}</span>
          </span>
          <div className="shrink-0 flex flex-wrap items-center gap-4 uppercase text-[11px] text-hero-foreground-muted/75">
            {SHOW_RESOURCE_LINKS && (
              <>
                <a
                  href={docsUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-hero-foreground"
                >
                  <BookOpen className="size-3" aria-hidden="true" /> {lc.text("footer_bottom_docs")}
                </a>
                <span className="h-1 w-1 rounded-full bg-white/25" />
              </>
            )}
            <Link
              to="/install"
              className="inline-flex items-center gap-2 transition-colors hover:text-hero-foreground"
            >
              <Server className="size-3" aria-hidden="true" /> {lc.text("footer_bottom_selfhost")}
            </Link>
            <span className="h-1 w-1 rounded-full bg-white/25" />
            <button
              type="button"
              onClick={() => openCookiePreferences()}
              className="inline-flex items-center gap-2 uppercase transition-colors hover:text-hero-foreground cursor-pointer"
            >
              {t("marketingUi.cookiePreferences", { defaultValue: "Cookie preferences" })}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

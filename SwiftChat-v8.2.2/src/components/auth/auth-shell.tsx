import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import swiftchatLogo from "@/assets/swiftchat-logo.png";
import { SwiftChatLogo } from "@/components/brand";
import { APP_VERSION_LABEL } from "@/lib/app-version";
import { LanguageButton } from "@/components/app/language-menu";
import { cn } from "@/lib/utils";

type AuthLayoutMode = "split" | "centered" | "minimal";

interface AuthShellProps {
  displayName: string;
  displayLogo?: string | null;
  /** Light/white logo mark used on the dark split hero panel (`brand.logoDarkUrl`). */
  displayDarkLogo?: string | null;
  layout?: AuthLayoutMode;
  backgroundUrl?: string | null;
  brandStyle?: CSSProperties;
  heroTitle?: ReactNode;
  heroSubtitle?: ReactNode;
  floatingChips?: readonly [string, string, string, string];
  topAction?: ReactNode;
  contentClassName?: string;
  children: ReactNode;
}

const AVATAR_STYLES = [
  {
    initials: "SC",
    bg: "linear-gradient(135deg, rgba(255,255,255,0.92), rgba(226,232,240,0.88))",
    fg: "#0f172a",
  },
  {
    initials: "AR",
    bg: "linear-gradient(135deg, color-mix(in oklab, var(--brand-primary) 72%, white), var(--brand-primary))",
    fg: "#ffffff",
  },
  {
    initials: "MK",
    bg: "linear-gradient(135deg, #1e293b, #0f172a)",
    fg: "#f8fafc",
  },
  {
    initials: "JL",
    bg: "linear-gradient(135deg, color-mix(in oklab, var(--hero-accent) 45%, white), color-mix(in oklab, var(--brand-primary) 85%, black))",
    fg: "#ffffff",
  },
  {
    initials: "TN",
    bg: "linear-gradient(135deg, rgba(255,255,255,0.82), rgba(203,213,225,0.85))",
    fg: "#1e293b",
  },
] as const;

function AuthBrandMark({
  src,
  variant = "brand",
}: {
  src?: string | null;
  variant?: "brand" | "light";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || src === swiftchatLogo || failedSrc === src) {
    return <SwiftChatLogo className="size-5 shrink-0" variant={variant} />;
  }
  return (
    <img src={src} alt="" className="size-5 object-contain" onError={() => setFailedSrc(src)} />
  );
}

function FloatingCallout({
  label,
  pointerCorner,
  className,
  floatDuration = "6.8s",
  floatDelay = "0s",
  liveDot = false,
}: {
  label: string;
  pointerCorner: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  className?: string;
  floatDuration?: string;
  floatDelay?: string;
  liveDot?: boolean;
}) {
  const pointerPos =
    pointerCorner === "bottom-right"
      ? "-bottom-3.5 -right-3 rotate-0"
      : pointerCorner === "bottom-left"
        ? "-bottom-3.5 -left-3 -scale-x-100"
        : pointerCorner === "top-right"
          ? "-top-3.5 -right-3 -scale-y-100"
          : "-top-3.5 -left-3 -scale-100";

  return (
    <div
      className={cn("auth-callout-float group/pill relative w-fit select-none", className)}
      style={
        {
          "--float-dur": floatDuration,
          "--float-delay": floatDelay,
        } as CSSProperties
      }
    >
      <span className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-4 py-1.5 text-xs font-medium text-white/95 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_26px_-8px_rgba(0,0,0,0.28)] transition-all duration-300 group-hover/pill:scale-[1.04] group-hover/pill:border-white/35 group-hover/pill:bg-white/[0.14]">
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            liveDot
              ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)] motion-safe:animate-pulse"
              : "bg-white/75",
          )}
        />
        {label}
      </span>
      <span className={cn("pointer-events-none absolute shrink-0", pointerPos)} aria-hidden="true">
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="auth-cursor-drift text-white/45 transition-colors duration-300 group-hover/pill:text-white/80"
        >
          <path
            d="M2.5 2.5L13.5 7.2L8.4 9.1L6.5 14L2.5 2.5Z"
            fill="currentColor"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </div>
  );
}

/**
 * Architectural outer canvas backdrop shared across all auth views:
 * subtle studio gallery lighting, dynamic brand-tinted ambient aurora orbs,
 * diagonal light sweep, and compact precision micro-dot grid keyed off
 * `--brand-primary`.
 */
function AuthCanvasBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Primary brand-tinted ambient glow cradling the showcased brand panel */}
      <div
        className="auth-canvas-aura-a absolute -left-28 -top-28 h-[520px] w-[520px] rounded-full blur-[64px] opacity-90 dark:opacity-65"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--brand-primary) 34%, transparent) 0%, color-mix(in oklab, var(--primary) 16%, transparent) 44%, transparent 72%)",
        }}
      />

      {/* Counter-balanced bottom-right sheen for gentle full-canvas depth */}
      <div
        className="auth-canvas-aura-b absolute -bottom-32 -right-24 h-[500px] w-[500px] rounded-full blur-[70px] opacity-85 dark:opacity-55"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--primary) 24%, transparent) 0%, color-mix(in oklab, var(--brand-primary) 12%, transparent) 46%, transparent 74%)",
        }}
      />

      {/* Crisp sweeping diagonal luminous ribbon across the canvas */}
      <div
        className="auth-canvas-sheen absolute -inset-y-24 left-0 w-[56%] blur-[48px] dark:opacity-55"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, color-mix(in oklab, var(--brand-primary) 12%, rgba(255,255,255,0.62)) 50%, transparent 100%)",
        }}
      />

      {/* Crisp overhead studio spotlight beam */}
      <div
        className="absolute inset-x-0 top-0 h-[380px] opacity-80 dark:opacity-30"
        style={{
          background:
            "radial-gradient(62% 100% at 50% 0%, rgba(255,255,255,0.62) 0%, transparent 100%)",
        }}
      />

      {/* Precision compact radial-masked micro-dot matrix */}
      <div className="auth-canvas-dots absolute inset-0" />
    </div>
  );
}

/**
 * Framed split showcase shell shared by all auth flow routes (`/auth`,
 * `/forgot-password`, `/reset-password`, `/invite/$token`,
 * `/onboarding/organization`, `/demo-login`).
 */
export function AuthShell({
  displayName,
  displayLogo,
  displayDarkLogo,
  layout = "split",
  backgroundUrl,
  brandStyle,
  heroTitle,
  heroSubtitle,
  floatingChips,
  topAction,
  contentClassName,
  children,
}: AuthShellProps) {
  const { t } = useTranslation(["auth", "public"]);

  const chips =
    floatingChips ??
    ([
      t("auth:hero.metrics.inboxTitle"),
      t("auth:hero.channels.ai"),
      t("auth:hero.channels.flows"),
      t("auth:hero.trust.realtime"),
    ] as const);

  if (layout !== "split") {
    return (
      <div
        className="auth-canvas-surface relative isolate min-h-dvh overflow-hidden flex items-center justify-center p-4 sm:p-6 lg:p-8"
        style={brandStyle}
      >
        <AuthCanvasBackdrop />
        <div
          className={cn(
            "relative z-10 w-full max-w-[440px] rounded-[24px] bg-white p-6 sm:p-8 shadow-[0_28px_72px_-22px_rgba(15,23,42,0.18)] dark:bg-[var(--bg-layer-1)]",
            contentClassName,
          )}
        >
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link to="/" className="flex w-fit items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-[9px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] shadow-xs">
                <AuthBrandMark src={displayLogo} />
              </span>
              <span className="font-display text-base font-bold text-foreground">
                {displayName}
              </span>
            </Link>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {topAction}
              <LanguageButton />
            </div>
          </div>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className="auth-canvas-surface relative isolate min-h-dvh overflow-hidden flex items-center justify-center p-3 sm:p-6 lg:p-8"
      style={brandStyle}
    >
      <AuthCanvasBackdrop />
      <div className="relative z-10 grid w-full max-w-[1160px] min-h-[min(740px,calc(100dvh-4rem))] overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_-24px_rgba(15,23,42,0.18),0_8px_24px_-8px_rgba(15,23,42,0.08)] dark:bg-[var(--bg-layer-1)] lg:grid-cols-2">
        {/* Left brand showcase panel — rich brand gradient, architectural grid, staggered glass pills */}
        <aside
          className="relative hidden flex-col justify-between overflow-hidden p-10 text-white xl:p-12 lg:flex"
          style={{
            background:
              "linear-gradient(148deg, color-mix(in oklab, var(--hero-base) 92%, black) 0%, color-mix(in oklab, var(--primary) 32%, var(--hero-base)) 46%, color-mix(in oklab, var(--brand-primary) 64%, var(--hero-base)) 100%)",
          }}
        >
          {backgroundUrl && (
            <>
              <img
                src={backgroundUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/35 to-black/45"
              />
            </>
          )}

          {/* Subtle square architectural grid concentrated cleanly in the brand glow corner */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.065) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              WebkitMaskImage:
                "radial-gradient(ellipse 92% 85% at 74% 82%, rgba(0,0,0,0.9) 10%, transparent 74%)",
              maskImage:
                "radial-gradient(ellipse 92% 85% at 74% 82%, rgba(0,0,0,0.9) 10%, transparent 74%)",
            }}
          />

          {/* Bottom-right brand luminance & top-left vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-20 h-96 w-96 rounded-full blur-3xl opacity-45"
            style={{ background: "var(--brand-primary)" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-black/35 blur-3xl"
          />

          {/* Top-left brand lockup — dark frosted glass badge so white/light platform marks remain crisp */}
          <Link to="/" className="group relative z-10 flex w-fit items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-[9px] border border-white/20 bg-white/[0.12] backdrop-blur-md shadow-[0_4px_14px_rgba(0,0,0,0.2)] transition-transform duration-200 group-hover:scale-105">
              <AuthBrandMark src={displayDarkLogo ?? displayLogo} variant="light" />
            </span>
            <span className="font-display text-[17px] font-semibold text-white">{displayName}</span>
          </Link>

          {/* Editorial middle stage with staggered glass pills + center sparkle lockup */}
          <div className="relative z-10 my-auto flex flex-col justify-center space-y-8 py-4">
            <div className="flex flex-col space-y-4">
              <FloatingCallout
                label={chips[0]}
                pointerCorner="bottom-right"
                floatDuration="6.4s"
                floatDelay="0s"
                className="ml-2 xl:ml-8"
              />
              <FloatingCallout
                label={chips[1]}
                pointerCorner="bottom-left"
                floatDuration="7.2s"
                floatDelay="-1.8s"
                className="self-end mr-1 xl:mr-5"
              />
            </div>

            <div className="space-y-5 px-1 xl:px-4">
              <svg
                width="30"
                height="30"
                viewBox="0 0 32 32"
                aria-hidden="true"
                className="auth-sparkle-breathe shrink-0 text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.4)]"
              >
                <path
                  d="M16 2C16.9 10.1 21.9 15.1 30 16C21.9 16.9 16.9 21.9 16 30C15.1 21.9 10.1 16.9 2 16C10.1 15.1 15.1 10.1 16 2Z"
                  fill="currentColor"
                />
              </svg>

              <div className="font-display text-[2.2rem] xl:text-[2.65rem] font-semibold leading-[1.09] text-white">
                {heroTitle ?? (
                  <>
                    <span>{t("auth:hero.headline")} </span>
                    <span className="text-white/90">{t("auth:hero.headlineAccent")}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3.5 pt-0.5">
                <div className="flex shrink-0 -space-x-2.5" aria-hidden="true">
                  {AVATAR_STYLES.map((av) => (
                    <span
                      key={av.initials}
                      className="flex size-8 items-center justify-center rounded-full border-2 border-white/25 text-[10px] font-semibold shadow-sm"
                      style={{ background: av.bg, color: av.fg }}
                    >
                      {av.initials}
                    </span>
                  ))}
                </div>
                <p className="text-[13px] leading-snug text-white/80 line-clamp-2">
                  {heroSubtitle ?? t("auth:hero.subheadline")}
                </p>
              </div>
            </div>

            <div className="flex flex-col space-y-4">
              <FloatingCallout
                label={chips[2]}
                pointerCorner="top-right"
                floatDuration="6.8s"
                floatDelay="-3.1s"
                className="ml-3 xl:ml-9"
              />
              <FloatingCallout
                label={chips[3]}
                pointerCorner="top-left"
                floatDuration="7.6s"
                floatDelay="-4.7s"
                liveDot
                className="self-end mr-2 xl:mr-6"
              />
            </div>
          </div>

          {/* Minimal legal & version footer matching reference proportions */}
          <div className="relative z-10 flex items-center justify-between gap-4 text-[11.5px] text-white/65">
            <span className="flex items-center gap-2">
              <span>
                © {new Date().getFullYear()} {displayName}
              </span>
              <span className="rounded-full border border-white/15 bg-white/[0.07] px-2 py-0.5 font-mono text-[10.5px] text-white/80">
                {APP_VERSION_LABEL}
              </span>
            </span>
            <div className="flex items-center gap-4">
              <Link to="/legal/terms-of-service" className="transition-colors hover:text-white">
                {t("public:publicBookingPage.terms")}
              </Link>
              <Link to="/legal/privacy-policy" className="transition-colors hover:text-white">
                {t("public:publicBookingPage.privacyPolicy")}
              </Link>
            </div>
          </div>
        </aside>

        {/* Right crisp interactive form panel */}
        <div className="flex flex-col justify-between bg-white p-6 dark:bg-[var(--bg-layer-1)] sm:p-10 xl:p-12">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex w-fit items-center gap-2.5 lg:hidden">
              <span className="flex size-8 items-center justify-center rounded-[9px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] shadow-xs">
                <AuthBrandMark src={displayLogo} />
              </span>
              <span className="font-display text-base font-bold text-foreground">
                {displayName}
              </span>
            </Link>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {topAction}
              <LanguageButton />
            </div>
          </div>

          <div
            className={cn("mx-auto my-auto w-full max-w-[360px] py-4 sm:py-6", contentClassName)}
          >
            {children}
          </div>

          <div className="hidden h-5 lg:block" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

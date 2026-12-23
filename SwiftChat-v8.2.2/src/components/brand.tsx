/**
 * <Brand /> — renders the active brand name (workspace white-label, then
 * platform settings, then the shipped default). Use this instead of writing
 * the product name into JSX so white-label deployments never leak it.
 */
import { useBrandName } from "@/hooks/use-brand-name";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { useTheme } from "@/shared/providers/theme-provider";
import { useState, type ReactNode } from "react";

export interface SwiftChatLogoProps {
  className?: string;
  variant?: "brand" | "light";
  alt?: string;
}

/** Inline SVG brand mark powered by `--primary` (or crisp white via `variant="light"`). */
export function SwiftChatLogo({ className = "", variant = "brand", alt = "" }: SwiftChatLogoProps) {
  const fill = variant === "light" ? "#ffffff" : "var(--primary, #0dbf84)";
  const a11yProps = alt
    ? { role: "img" as const, "aria-label": alt }
    : { "aria-hidden": true as const };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      {...a11yProps}
    >
      {variant === "brand" && <circle cx="256" cy="256" r="246" fill="#ffffff" />}
      <path
        d="M312.91 157.49H199.09a88.08 88.08 0 0 0-62.67 150 10 10 0 0 1 1.34 12.37L116 354.26l69.75-20.75a10.1 10.1 0 0 1 3.9-.35 91 91 0 0 0 9.44.5h113.82a88.09 88.09 0 1 0 0-176.17m-121.84 109a16.65 16.65 0 1 1 16.65-16.65 16.65 16.65 0 0 1-16.65 16.61zm64.93 0a16.65 16.65 0 1 1 16.65-16.65A16.64 16.64 0 0 1 256 266.45zm64.93 0a16.65 16.65 0 1 1 16.65-16.65 16.64 16.64 0 0 1-16.65 16.61z"
        fill={fill}
      />
      <path
        d="M256 0C114.62 0 0 114.62 0 256s114.62 256 256 256 256-114.62 256-256S397.38 0 256 0m56.91 353.66H199.09c-3.15 0-6.34-.14-9.51-.42l-68.68 20.43a19.7 19.7 0 0 1-5.7.84 19.7 19.7 0 0 1-16.55-30.22l18.12-28.67a108.08 108.08 0 0 1 82.32-178.13h113.82a108.09 108.09 0 1 1 0 216.17"
        fill={fill}
      />
    </svg>
  );
}

export function Brand({ children }: { children?: ReactNode }) {
  return (
    <>
      {useBrandName()}
      {children}
    </>
  );
}

/** Consistent typographic treatment for the brand name beside the logo mark. */
export function BrandWordmark({ className = "" }: { className?: string }) {
  return <span className={`brand-wordmark ${className}`}>{useBrandName()}</span>;
}

/** Resolved workspace/platform logo with the dynamic SVG mark as the final fallback. */
export function PlatformLogo({
  className = "",
  alt = "",
  variant = "brand",
}: {
  className?: string;
  alt?: string;
  variant?: "brand" | "light";
}) {
  const brand = usePlatformBranding();
  const { resolvedTheme } = useTheme();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src =
    resolvedTheme === "dark"
      ? brand.logoDarkUrl || brand.logoUrl || null
      : brand.logoUrl || brand.logoDarkUrl || null;

  if (!src || failedSrc === src) {
    return <SwiftChatLogo className={className} variant={variant} alt={alt} />;
  }

  return <img src={src} alt={alt} className={className} onError={() => setFailedSrc(src)} />;
}

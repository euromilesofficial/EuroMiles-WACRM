import { ConfirmDialogHost } from "@/components/ui/confirm-dialog-host";
import { Brand } from "@/components/brand";
import { BRAND_NAME } from "@/lib/branding/brand";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TenantAccentProvider } from "@/lib/themes/tenant-accent";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useNavigate,
  HeadContent,
  Scripts,
  retainSearchParams,
} from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { OrgUrlSync } from "@/lib/tenant/org-url-sync";
import { guardAppEntry } from "@/lib/setup/first-run-guard";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { I18nextProvider, Trans, useTranslation } from "react-i18next";
import {
  createUiI18n,
  decodeWorkspaceUiLanguage,
  UI_NAMESPACES,
  loadUiNamespaces,
  preloadUiNamespaces,
  readUiLangCookieFromDocument,
  readWorkspaceLangCookieFromDocument,
  registerAiLocales,
  resolveUiLanguage,
  setAiBundleLoader,
  switchUiLocale,
} from "@/lib/i18n/ui";
import { getAiUiBundle } from "@/lib/i18n/ai-locales.functions";

// Languages translated with AI in Super Admin have no locale files: their
// namespaces are fetched from the database (see ai-locales.functions.ts).
setAiBundleLoader(
  (locale, ns) =>
    getAiUiBundle({ data: { locale, ns } }) as Promise<Record<string, unknown> | null>,
);
import { getCustomerPageLanguage, getUiLanguageChoice } from "@/lib/i18n/ui-language.functions";
import { clearTwoFactorClearance } from "@/lib/security/two-factor-clearance";
import { CUSTOMER_PAGE_PATH, type CustomerUiLanguage } from "@/lib/i18n/ui";
import { routeNamespaces } from "@/lib/i18n/route-namespaces.generated";

/** Browser-side memo so client navigations don't refetch the same page's language. */
const customerLangMemo = new Map<string, Promise<CustomerUiLanguage | null>>();
function customerPageLanguage(path: string): Promise<CustomerUiLanguage | null> {
  const fetchIt = () => getCustomerPageLanguage({ data: { path } }).catch(() => null);
  if (typeof window === "undefined") return fetchIt();
  let hit = customerLangMemo.get(path);
  if (!hit) {
    hit = fetchIt();
    customerLangMemo.set(path, hit);
  }
  return hit;
}
import { PublicLanguageSwitcher } from "@/components/app/public-language-switcher";
import {
  PLATFORM_RUNTIME_QUERY_KEY,
  platformRuntimeQueryOptions,
} from "@/hooks/use-platform-runtime";
import { PLATFORM_RUNTIME_FALLBACK } from "@/lib/admin/platform-runtime.functions";

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { InboundMessageBackdrop } from "@/components/app/inbox/inbound-message-toast";
import { MediaLightboxProvider } from "@/components/ui/media-lightbox";
import { IdleLogoutSentinel } from "@/hooks/use-idle-logout";
import { clearActiveOrgState, hydrateActiveOrgFromProfile } from "@/hooks/use-organization";
import { setCurrentUserId } from "@/lib/storage/active-user";
import { auditAuthEvent } from "@/lib/security/audit-telemetry";
import { MARKETING_PATHS } from "@/lib/auth/marketing-redirect";

import { ThemeProvider } from "@/shared/providers/theme-provider";
import { DemoModeBanner } from "@/components/demo-mode-banner";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { PlatformBrandingApplier } from "@/components/platform-branding-applier";
import {
  PLATFORM_BRANDING_QUERY_KEY,
  platformBrandingQueryOptions,
} from "@/hooks/use-platform-branding";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { PlatformMaintenanceGate } from "@/components/platform-maintenance-gate";
import { RouteProgressBar } from "@/components/app/route-progress-bar";

import { initInstallPromptCapture } from "@/lib/pwa/install";

const THEME_BOOTSTRAP_SCRIPT = `(function(){try{var t=localStorage.getItem('swiftchat:theme');if(t!=='light'&&t!=='dark'&&t!=='system')t='system';var r=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;var e=document.documentElement;e.classList.remove('light','dark');e.classList.add(r);e.dataset.theme=r;e.dataset.colorMode=t;e.style.colorScheme=r;var s=JSON.parse(localStorage.getItem('swiftchat:theme-snapshot:v1')||'null'),m=s&&s[r];if(m&&m.tokens){for(var k in m.tokens)e.style.setProperty(k,m.tokens[k]);if(m.css){var sh=new CSSStyleSheet();sh.replaceSync(m.css);document.adoptedStyleSheets=document.adoptedStyleSheets.concat(sh);window.__swiftchatBootSheet=sh}}}catch(e){}})()`;
// Snapshot CSS goes into adoptedStyleSheets (not a <style> in <head>) because
// hydration would remove a head element React didn't render; apply.ts drops
// this sheet once the live rules are written.
// The snapshot part paints the last live workspace theme (saved by
// ThemeApplier via saveThemeSnapshot) before first render, so a reload doesn't
// flash the fallback colours. Key must match THEME_SNAPSHOT_KEY in apply.ts.

/**
 * Strip TanStack pathless layout segments (leading underscore, e.g.
 * `_authenticated`, `_admin`) from a URL path. Returns the suggested public
 * path when at least one segment was stripped, otherwise null.
 */
function suggestPublicPath(pathname: string): string | null {
  const segments = pathname.split("/").filter(Boolean);
  const cleaned = segments.filter((seg) => !seg.startsWith("_"));
  if (cleaned.length === segments.length) return null;
  const rebuilt = "/" + cleaned.join("/");
  return rebuilt === pathname ? null : rebuilt || "/";
}

function NotFoundComponent() {
  const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
  const search = typeof window !== "undefined" ? window.location.search : "";
  const hash = typeof window !== "undefined" ? window.location.hash : "";
  const suggested = suggestPublicPath(pathname);
  const suggestedHref = suggested ? `${suggested}${search}${hash}` : null;
  const { t } = useTranslation();

  // Redirect synchronously during render — no visible "Redirecting" flash.
  if (suggestedHref && typeof window !== "undefined") {
    window.location.replace(suggestedHref);
    return null;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="uppercase text-[11px] text-muted-foreground">
          <Brand />
        </p>
        <h1 className="mt-4 font-display text-7xl font-semibold text-foreground">404</h1>
        <h2 className="mt-2 text-lg font-medium text-foreground">{t("notFound.title")}</h2>
        <p className="mt-2 text-base text-muted-foreground">
          <Trans
            i18nKey="notFound.body"
            values={{ path: pathname }}
            components={{
              code: (
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground" />
              ),
            }}
          />
        </p>

        {suggestedHref && (
          <div className="mt-5 rounded-control border border-border bg-muted/40 p-4 text-left">
            <p className="font-medium uppercase text-[11px] text-muted-foreground">
              {t("notFound.didYouMean")}
            </p>
            <p className="mt-1 text-base text-foreground">
              <code className="rounded bg-background px-1.5 py-0.5 font-mono text-xs">
                {suggested}
              </code>
              ?
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              <Trans
                i18nKey="notFound.underscoreHint"
                components={{ code: <code className="font-mono" /> }}
              />
            </p>
            <a
              href={suggestedHref}
              className="mt-3 inline-flex items-center justify-center rounded-control bg-primary px-4 py-2 text-base font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {t("notFound.goTo", { path: suggested })}
            </a>
          </div>
        )}

        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-control border border-input bg-background px-4 py-2 text-base font-medium hover:bg-muted hover:text-foreground"
          >
            {t("notFound.home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Redact a URL path so it never contains query params, hashes, tokens, emails,
 * or long ID-shaped segments before we render or log it.
 */
function sanitizePath(rawPath: string): string {
  try {
    // Drop query + hash — they commonly carry tokens, emails, invite codes.
    const pathOnly = rawPath.split("?")[0].split("#")[0] || "/";
    const segments = pathOnly.split("/").map((seg) => {
      if (!seg) return seg;
      // UUID
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ":id";
      // JWT-ish / very long tokens
      if (seg.length > 40) return ":token";
      // Numeric IDs
      if (/^\d{4,}$/.test(seg)) return ":id";
      // Emails
      if (/@/.test(seg)) return ":email";
      return seg;
    });
    const joined = segments.join("/") || "/";
    return joined.length > 120 ? `${joined.slice(0, 117)}` : joined;
  } catch {
    return "/";
  }
}

function makeErrorId(path: string, error: Error): string {
  const input = `${path}:${error?.name ?? "Error"}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 8).padStart(8, "0");
}

function ErrorComponent({ error: rawError, reset }: { error: unknown; reset: () => void }) {
  const error = rawError instanceof Error ? rawError : new Error(String(rawError));
  const router = useRouter();
  const rawPath =
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : "/";
  const path = sanitizePath(rawPath);
  // Short correlation id so users can quote it in support requests without
  // us exposing the underlying error message or stack.
  const errorId = makeErrorId(path, error);

  // Log the raw error to the console (dev tools + server logs pick this up)
  // with a short correlation id for support.
  console.error(`[route-error ${errorId}] ${path}`, error);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        {/* The shipped brand name, not <Brand />: this fallback renders when the
            root tree failed, which includes the case where the query provider
            that resolves live branding is the thing that broke. */}
        <p className="uppercase text-[11px] text-muted-foreground">{BRAND_NAME}</p>
        <h1 className="mt-4 font-display text-2xl font-semibold text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          Something went wrong while loading{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
            {path}
          </code>
          . Try again or head back home.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          Reference: <span className="font-mono">{errorId}</span>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-control bg-primary px-4 py-2 text-base font-medium text-primary-foreground hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-control border border-input bg-background px-4 py-2 text-base font-medium hover:bg-muted hover:text-foreground"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // First-run gate for the whole router: an installation without a super admin
  // shows its marketing pages and the setup wizard, and nothing else. Here
  // rather than on each route so anything added later is gated by default.
  beforeLoad: async ({ location }) => {
    // Client navigations (and hover preloads): fetch the next page's
    // translation namespaces alongside the entry guard, so it renders without
    // suspending. The first load gets them from the loader below instead.
    await Promise.all([
      guardAppEntry(location.pathname),
      preloadUiNamespaces(routeNamespaces(location.pathname)),
    ]);
  },
  loader: async ({ context, location }) => {
    const [branding, runtime] = await Promise.all([
      context.queryClient.ensureQueryData(platformBrandingQueryOptions()),
      context.queryClient
        .ensureQueryData(platformRuntimeQueryOptions())
        .catch(() => PLATFORM_RUNTIME_FALLBACK),
    ]);
    registerAiLocales(runtime.localization?.aiLocales);
    // Interface language: decided here, once, so the server render and the
    // first client render use the same strings (a mismatch is React #418).
    const cookies =
      typeof window === "undefined"
        ? await getUiLanguageChoice().catch(() => ({
            choice: null,
            workspace: null,
            browser: null,
          }))
        : {
            choice: readUiLangCookieFromDocument(),
            workspace: readWorkspaceLangCookieFromDocument(),
            browser: (navigator.languages ?? [navigator.language]).join(","),
          };
    // The active workspace's language policy (default + allowed languages),
    // mirrored into a cookie by WorkspaceLanguageSync.
    // Customer-facing pages follow the owning workspace's customer language
    // instead of the member policy.
    const customerPage = CUSTOMER_PAGE_PATH.test(location.pathname);
    const customer = customerPage ? await customerPageLanguage(location.pathname) : null;
    const workspace = customerPage ? null : decodeWorkspaceUiLanguage(cookies.workspace);
    const lang = resolveUiLanguage({
      choice: cookies.choice,
      platform: runtime.localization,
      workspace,
      customer: customerPage ? (customer ?? {}) : null,
      browser: cookies.browser,
    });
    // Only this URL's namespaces travel to the browser (serialized with the
    // loader data). The server warms every namespace first so its render
    // never misses a string a component asks for outside the route map.
    if (typeof window === "undefined") await loadUiNamespaces(lang, UI_NAMESPACES);
    const messages = await loadUiNamespaces(lang, routeNamespaces(location.pathname));
    return { branding, runtime, ui: { lang, messages, workspace } };
  },
  // Global search param: the active organization id. Declared at the root
  // so every child route inherits the typed slot and TanStack Router keeps
  // it in the URL across navigations (see `retainSearchParams` below).
  validateSearch: zodValidator(
    z.object({
      org: z
        .string()
        .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
        .optional(),
    }),
  ),
  search: { middlewares: [retainSearchParams(["org"])] },
  head: ({ loaderData }) => {
    const brand = loaderData?.branding;
    const brandName = brand?.platformName ?? BRAND_NAME;
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title: `${brandName} — The AI-Powered WhatsApp CRM Platform` },
        {
          name: "description",
          content: `${brandName} is the modern, self-hosted WhatsApp CRM for sales, support, marketing, and AI automation. Enterprise-grade, multi-tenant, production-ready.`,
        },
        { name: "author", content: brandName },
        { property: "og:title", content: `${brandName} — The AI-Powered WhatsApp CRM` },
        {
          property: "og:description",
          content:
            "Sales, support, marketing, and AI automation on one WhatsApp CRM. Self-hosted, multi-tenant, enterprise-ready.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: brandName },
        { property: "og:image", content: "/og-image.png" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${brandName} — The AI-Powered WhatsApp CRM` },
        {
          name: "twitter:description",
          content: "Modern WhatsApp CRM for sales, support, marketing, and AI automation.",
        },
        { name: "twitter:image", content: "/og-image.png" },
        { name: "application-name", content: brandName },
        { name: "apple-mobile-web-app-title", content: brandName },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "icon", type: "image/svg+xml", href: brand?.faviconUrl ?? "/favicon.svg" },
        { rel: "icon", href: brand?.faviconUrl ?? "/favicon.png" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/api/public/manifest.webmanifest" },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the theme bootstrap script (and ThemeApplier)
    // set className/data-theme/data-color-mode on <html> before React
    // hydrates, which the server can't know — an expected, harmless mismatch
    // on this one element, not a bug to patch.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const { branding: loaderBranding, runtime: loaderRuntime, ui: loaderUi } = Route.useLoaderData();
  // The query cache isn't dehydrated to the client, so without this the first
  // client render uses the fallback branding and hydration fails (React #418).
  if (loaderBranding && !queryClient.getQueryData(PLATFORM_BRANDING_QUERY_KEY)) {
    queryClient.setQueryData(PLATFORM_BRANDING_QUERY_KEY, loaderBranding);
  }
  // Same for the runtime config: the server render now has it (the loader
  // needs the localization defaults), so the client must start with it too.
  if (loaderRuntime && !queryClient.getQueryData(PLATFORM_RUNTIME_QUERY_KEY)) {
    queryClient.setQueryData(PLATFORM_RUNTIME_QUERY_KEY, loaderRuntime);
  }
  // The loader doesn't re-run on hydration: register AI-translated languages
  // here too so the browser knows them before the first render.
  registerAiLocales(loaderRuntime?.localization?.aiLocales);
  // One i18next instance per render tree (per request on the server).
  const [i18n] = useState(() => createUiI18n(loaderUi.lang, loaderUi.messages));
  useEffect(() => {
    void switchUiLocale(i18n, loaderUi.lang, loaderUi.messages);
  }, [i18n, loaderUi.lang, loaderUi.messages]);

  useEffect(() => {
    let activeAuthUserId: string | null | undefined;
    // On boot, adopt whatever session Supabase already restored so
    // `getActiveOrgId()` can key by user id before the first auth event
    // fires. This is what keeps the correct org selected after a hard
    // reload of an already-signed-in tab.
    void supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id ?? null;
      setCurrentUserId(uid);
      if (uid) void hydrateActiveOrgFromProfile(uid);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextAuthUserId = session?.user?.id ?? null;
      if (event === "INITIAL_SESSION") activeAuthUserId = nextAuthUserId;
      // Recheck a marketing route after initial session hydration so a direct
      // visit or OAuth return enters the app.
      if (
        event === "INITIAL_SESSION" &&
        session &&
        MARKETING_PATHS.includes(router.state.location.pathname as (typeof MARKETING_PATHS)[number])
      ) {
        router.invalidate();
        return;
      }
      // Supabase can emit SIGNED_IN again when a tab regains focus. Refresh
      // app data only when the signed-in identity actually changes.
      if (event === "SIGNED_IN" && activeAuthUserId === nextAuthUserId) return;
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        activeAuthUserId = nextAuthUserId;
      }
      // Security audit trail: record identity transitions (incl. password
      // recovery + MFA) before any cache/router work so a sign-out still
      // carries the outgoing user id.
      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY" ||
        event === "MFA_CHALLENGE_VERIFIED"
      ) {
        auditAuthEvent(event, {
          userId: session?.user?.id ?? null,
          email: session?.user?.email ?? null,
        });
      }
      // Filter to identity transitions only. TOKEN_REFRESHED (~hourly + tab
      // focus) and INITIAL_SESSION (every mount) would thrash router + cache.
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_OUT") {
        // Purge tenant-scoped browser state before router.invalidate() so any
        // refetch sees a clean slate (no stale active org id, no cached data).
        clearActiveOrgState();
        clearTwoFactorClearance();
        setCurrentUserId(null);
        queryClient.clear();
        router.invalidate();
        // Do NOT invalidateQueries on SIGNED_OUT — refetching against a
        // cleared session storms the app with 401s.
        return;
      }
      const uid = session?.user?.id ?? null;
      setCurrentUserId(uid);
      if (uid) void hydrateActiveOrgFromProfile(uid);
      router.invalidate();
      queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  useEffect(() => {
    return initInstallPromptCapture();
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <TenantAccentProvider>
            <MediaLightboxProvider>
              <PlatformBrandingApplier />
              <RouteProgressBar />
              <AnalyticsProvider />
              <DemoModeBanner />
              <PwaProvider />
              <OrgUrlSync />
              <PlatformMaintenanceGate>
                {/* A page using a translation namespace that wasn't preloaded
                    suspends here until it loads (see createUiI18n). */}
                <Suspense fallback={null}>
                  <Outlet />
                </Suspense>
              </PlatformMaintenanceGate>

              <IdleLogoutSentinel />
              <PublicLanguageSwitcher />
              <CookieConsentBanner />
              <InboundMessageBackdrop />
              <Toaster position="top-right" closeButton />
              <ConfirmDialogHost />
            </MediaLightboxProvider>
          </TenantAccentProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}

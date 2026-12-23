import { createFileRoute, useNavigate, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthShell } from "@/components/auth/auth-shell";
import { LazyDemoCredentials } from "@/components/auth/demo-credentials-lazy";
import { DEMO_MODE_ENABLED } from "@/lib/demo/mode";
import { usePlatformRuntime } from "@/hooks/use-platform-runtime";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { safeNext, safeNextFromSearch } from "@/lib/auth/next-path";
import { getHostedDomainBrand } from "@/lib/white-label/hosted-domain";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { requireAuthEntry } from "@/lib/setup/first-run-guard";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { TwoFactorChallengePanel } from "@/components/app/security/two-factor-challenge";
import {
  clearTwoFactorClearance,
  readTwoFactorClearance,
} from "@/lib/security/two-factor-clearance";
import {
  markMfaChallengeStarted,
  verifyTwoFactorClearance,
} from "@/lib/security/two-factor.functions";
import { sbAny } from "@/lib/supabase/untyped";

type Mode = "sign-in" | "sign-up" | "magic-link";

/**
 * Reads the user's 2FA flag. A Supabase query builder is thenable but has no
 * `.catch()`, so errors are handled with try/catch; any failure means "no 2FA row".
 */
async function loadTwoFaRow(userId: string): Promise<{ enabled?: boolean } | null> {
  try {
    const { data } = await sbAny(supabase)
      .from("user_2fa")
      .select("enabled")
      .eq("user_id", userId)
      .maybeSingle();
    return (data as { enabled?: boolean } | null) ?? null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/auth")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { next?: string; mode?: Mode; challenge?: "2fa" } => {
    const mode =
      search.mode === "sign-in" || search.mode === "sign-up" || search.mode === "magic-link"
        ? search.mode
        : undefined;
    const challenge = search.challenge === "2fa" ? "2fa" : undefined;
    if (typeof search.next === "string") return { next: search.next, mode, challenge };
    if (typeof search.plan === "string" && /^[a-z0-9_-]{1,40}$/i.test(search.plan)) {
      return { next: `/billing?plan=${encodeURIComponent(search.plan)}`, mode, challenge };
    }
    return { mode, challenge };
  },
  head: () => ({
    meta: [
      { title: "Sign in or create an account" },
      {
        name: "description",
        content: "Sign in or create your account to manage customer conversations.",
      },
      { property: "og:title", content: "Sign in or create an account" },
      { property: "og:description", content: "Access your customer conversation workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ location, search }) => {
    // An install with no super admin has nothing to sign in to — send the
    // operator to the wizard before they can create an ordinary account.
    // Checked on the server too, so a fresh deployment never paints the
    // sign-in form at all; the rest of this guard needs the browser session.
    await requireAuthEntry();

    if (typeof window === "undefined") return;

    // Use a race to avoid hanging the route transition if Supabase is slow
    const session = await Promise.race([
      supabase.auth
        .getSession()
        .then(({ data }) => data.session)
        .catch(() => null),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);

    if (session) {
      const twoFaRow = await loadTwoFaRow(session.user.id);
      if (twoFaRow?.enabled) {
        const verdict = await verifyTwoFactorClearance({
          data: { clearanceToken: readTwoFactorClearance(session.user.id) },
        }).catch(() => ({ required: true, valid: false }));
        if (verdict.required && !verdict.valid) {
          return;
        }
      }

      const raw = safeNextFromSearch(location.searchStr ?? "");
      const target = search.next?.startsWith("/billing?plan=") ? search.next : raw;

      // Prevent self-redirect loop if next is /auth
      if (target.startsWith("/auth")) {
        throw redirect({ to: "/dashboard" });
      }

      throw redirect({ href: target });
    }
  },
  component: AuthPage,
});

// Schemas take `t` so validation messages follow the interface language.
const credsSchema = (min: number, t: TFunction<"auth">) =>
  z.object({
    email: z.string().email(t("validation.email")),
    password: z.string().min(min, t("validation.passwordMin", { count: min })),
  });
const magicSchema = (t: TFunction<"auth">) =>
  z.object({ email: z.string().email(t("validation.email")) });

function AuthPage() {
  const { t } = useTranslation("auth");
  const brand = usePlatformBranding();
  const hostname = typeof window === "undefined" ? "" : window.location.hostname;
  const { data: domainBrand } = useQuery({
    queryKey: ["hosted-domain-brand", hostname],
    queryFn: () => getHostedDomainBrand(hostname),
    enabled: !!hostname,
    staleTime: 60_000,
    retry: false,
  });
  const displayName = domainBrand?.brand_name || brand.platformName;
  const displayLogo = domainBrand?.logo_url || brand.logoUrl || undefined;
  const displayDarkLogo = domainBrand?.logo_url || brand.logoDarkUrl || brand.logoUrl || undefined;
  const loginLayout = domainBrand?.login_layout ?? "split";
  const publicColor = (value: string | null | undefined) =>
    value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
  const customPrimary = publicColor(domainBrand?.primary_color);
  const customAccent = publicColor(domainBrand?.accent_color);
  const brandStyle = {
    ...(customPrimary ? { "--primary": customPrimary } : {}),
    ...(customAccent ? { "--accent": customAccent } : {}),
    ...(customAccent || customPrimary ? { "--brand-primary": customAccent || customPrimary } : {}),
  } as React.CSSProperties;

  useEffect(() => {
    if (!domainBrand) return;
    const priorTitle = document.title;
    const favicon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    const priorFavicon = favicon?.getAttribute("href") ?? null;
    if (domainBrand.meta_title) document.title = domainBrand.meta_title;
    if (domainBrand.favicon_url && favicon) favicon.href = domainBrand.favicon_url;
    return () => {
      document.title = priorTitle;
      if (favicon && priorFavicon !== null) favicon.href = priorFavicon;
    };
  }, [domainBrand]);
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<Mode>(search.mode ?? "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "apple" | "facebook" | null>(null);
  const [magicSent, setMagicSent] = useState(false);
  const [signUpSent, setSignUpSent] = useState(false);
  const [twoFactorRequired, setTwoFactorRequired] = useState(search.challenge === "2fa");
  const next = search.next?.startsWith("/billing?plan=") ? search.next : safeNext();
  const { config: platform } = usePlatformRuntime();
  const authCfg = platform.auth;
  const minPassword = 8;

  const modes = (["sign-in", "magic-link", "sign-up"] as const).filter(
    (m) => (m !== "magic-link" || authCfg.magicLink) && (m !== "sign-up" || authCfg.allowSignups),
  );
  useEffect(() => {
    if (!modes.includes(mode)) setMode("sign-in");
  }, [modes, mode]);

  useEffect(() => {
    setMode(search.mode ?? "sign-in");
    setMagicSent(false);
    setSignUpSent(false);
  }, [search.mode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const uid = data.session?.user?.id;
      if (!uid) {
        setTwoFactorRequired(false);
        return;
      }
      const twoFaRow = await loadTwoFaRow(uid);
      if (!active) return;
      if (twoFaRow?.enabled) {
        const verdict = await verifyTwoFactorClearance({
          data: { clearanceToken: readTwoFactorClearance(uid) },
        }).catch(() => ({ required: true, valid: false }));
        if (active && verdict.required && !verdict.valid) {
          setTwoFactorRequired(true);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("platform.remember", remember ? "1" : "0");
  }, [remember]);

  function finishSignInNavigation() {
    navigate({ href: next, replace: true });
    void import("@/components/app/team/auto-invite-panel")
      .then((m) => m.applyAutoInviteRulesForCurrentUser())
      .then((joined) => {
        if (joined > 0) toast.info(t("toast.autoJoined", { count: joined }));
      })
      .catch(() => 0);
  }

  async function handleCancelTwoFactor() {
    await supabase.auth.signOut();
    clearTwoFactorClearance();
    setTwoFactorRequired(false);
  }

  async function handleCredentials(e: React.FormEvent) {
    e.preventDefault();
    const parsed = credsSchema(mode === "sign-up" ? minPassword : 8, t).safeParse({
      email,
      password,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    if (mode === "sign-up" && password !== confirmPassword) {
      toast.error(t("validation.passwordMismatch"));
      return;
    }
    setLoading(true);
    try {
      if (mode === "sign-in") {
        clearTwoFactorClearance();
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!remember && typeof window !== "undefined" && data.session) {
          const keys = Object.keys(window.localStorage).filter((k) => k.startsWith("sb-"));
          keys.forEach((k) => {
            const v = window.localStorage.getItem(k);
            if (v) window.sessionStorage.setItem(k, v);
            window.localStorage.removeItem(k);
          });
        }
        if (data.user?.id) {
          const twoFaRow = await loadTwoFaRow(data.user.id);
          if (twoFaRow?.enabled) {
            void markMfaChallengeStarted().catch(() => {});
            setTwoFactorRequired(true);
            return;
          }
        }
        toast.success(t("toast.welcomeBack"));
        finishSignInNavigation();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + next },
        });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        if (data.session) {
          toast.success(t("toast.accountCreated"));
          navigate({ href: next, replace: true });
        } else {
          setSignUpSent(true);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const parsed = magicSchema(t).safeParse({ email });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + next },
      });
      if (error) throw error;
      setMagicSent(true);
      toast.success(t("toast.magicSent"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    setOauthLoading("google");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}${next}` },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("social.googleFailed"));
      setOauthLoading(null);
      setLoading(false);
    }
  }

  async function handleApple() {
    setLoading(true);
    setOauthLoading("apple");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: { redirectTo: `${window.location.origin}${next}` },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("social.appleFailed"));
      setOauthLoading(null);
      setLoading(false);
    }
  }

  async function handleFacebook() {
    setLoading(true);
    setOauthLoading("facebook");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "facebook",
        options: { redirectTo: `${window.location.origin}${next}` },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("social.facebookFailed"));
      setOauthLoading(null);
      setLoading(false);
    }
  }

  const isSignUp = mode === "sign-up";
  const isMagic = mode === "magic-link";
  const showSocialLogin =
    (authCfg.google || authCfg.apple) && !(isMagic && magicSent) && !(isSignUp && signUpSent);
  const socialProviderCount = [authCfg.google, authCfg.apple, true].filter(Boolean).length;

  const customTagline =
    brand.tagline && brand.tagline.trim().toLowerCase() !== "customer conversations, unified"
      ? brand.tagline
      : null;

  const passwordValid = password.length >= minPassword;

  return (
    <AuthShell
      displayName={displayName}
      displayLogo={displayLogo}
      displayDarkLogo={displayDarkLogo}
      layout={loginLayout}
      backgroundUrl={domainBrand?.login_background_url}
      brandStyle={brandStyle}
      heroTitle={
        domainBrand?.login_headline || customTagline ? (
          <span>{domainBrand?.login_headline || customTagline}</span>
        ) : undefined
      }
      heroSubtitle={domainBrand?.login_subheadline || undefined}
    >
      <div className="text-center">
        <h1 className="font-display text-[26px] sm:text-[28px] font-semibold text-foreground">
          {twoFactorRequired
            ? t("twoFactor.heading")
            : isSignUp
              ? t("heading.signUp")
              : isMagic
                ? t("heading.magicLink")
                : t("heading.signIn")}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          {twoFactorRequired
            ? t("twoFactor.subheading")
            : domainBrand?.login_subheadline && !isSignUp && !isMagic
              ? domainBrand.login_subheadline
              : isSignUp
                ? t("subheading.signUp", { brand: displayName })
                : isMagic
                  ? t("subheading.magicLink")
                  : t("subheading.signIn")}
        </p>
      </div>

      {twoFactorRequired ? (
        <div className="mt-6">
          <TwoFactorChallengePanel
            onVerified={finishSignInNavigation}
            onSignOut={handleCancelTwoFactor}
          />
        </div>
      ) : (
        <>
          {modes.length > 1 && (
            <SegmentedControl<Mode>
              className="mt-6"
              fullWidth
              ariaLabel={t("modes.ariaLabel")}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setMagicSent(false);
                setSignUpSent(false);
              }}
              options={modes.map((m) => ({
                value: m,
                label:
                  m === "sign-in"
                    ? t("modes.password")
                    : m === "magic-link"
                      ? t("modes.magicLink")
                      : t("modes.signUp"),
              }))}
            />
          )}

          <div className="mt-5">
            {isMagic ? (
              magicSent ? (
                <div className="rounded-[14px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] p-4 text-base">
                  <p className="font-medium text-foreground">{t("magicSent.title")}</p>
                  <p className="mt-1 text-muted-foreground">
                    <Trans
                      t={t}
                      i18nKey="magicSent.body"
                      values={{ email }}
                      components={{ email: <span className="font-medium text-foreground" /> }}
                    />
                  </p>
                </div>
              ) : (
                <form onSubmit={handleMagicLink} className="space-y-4">
                  <div>
                    <Label htmlFor="magic-email" className="text-xs font-medium text-foreground">
                      {t("fields.email")}
                    </Label>
                    <Input
                      id="magic-email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      type="email"
                      autoComplete="email"
                      required
                      className="mt-1.5 h-11"
                    />
                  </div>
                  <Button type="submit" disabled={loading} className="w-full h-11 font-medium">
                    {loading ? t("submit.sending") : t("submit.sendMagic")}
                  </Button>
                </form>
              )
            ) : signUpSent && isSignUp ? (
              <div
                role="status"
                className="rounded-[14px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] p-4 text-base"
              >
                <p className="font-medium text-foreground">{t("signUpSent.title")}</p>
                <p className="mt-1 text-muted-foreground">
                  <Trans
                    t={t}
                    i18nKey="signUpSent.body"
                    values={{ email }}
                    components={{ email: <span className="font-medium text-foreground" /> }}
                  />
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode("sign-in");
                    setSignUpSent(false);
                  }}
                  className="mt-4 text-xs font-medium text-primary hover:underline"
                >
                  {t("signUpSent.signInInstead")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleCredentials} className="space-y-4">
                <div>
                  <Label htmlFor="auth-email" className="text-xs font-medium text-foreground">
                    {t("fields.email")}
                  </Label>
                  <Input
                    id="auth-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="email"
                    required
                    className="mt-1.5 h-11"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="auth-password" className="text-xs font-medium text-foreground">
                      {t("fields.password")}
                    </Label>
                    {!isSignUp && (
                      <Link
                        to="/forgot-password"
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        {t("fields.forgot")}
                      </Link>
                    )}
                  </div>
                  <div className="mt-1.5">
                    <PasswordInput
                      id="auth-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={isSignUp ? "new-password" : "current-password"}
                      required
                      minLength={isSignUp ? minPassword : 8}
                      placeholder="••••••••"
                      className="h-11"
                    />
                  </div>
                  {isSignUp && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                      {passwordValid ? (
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="size-3.5 shrink-0 text-muted-foreground/60"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={
                          passwordValid
                            ? "font-medium text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }
                      >
                        {t("fields.minLength", { count: minPassword })}
                      </span>
                    </div>
                  )}
                </div>

                {isSignUp && (
                  <div>
                    <Label
                      htmlFor="confirm-signup-password"
                      className="text-xs font-medium text-foreground"
                    >
                      {t("fields.confirmPassword")}
                    </Label>
                    <div className="mt-1.5">
                      <PasswordInput
                        id="confirm-signup-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={minPassword}
                        placeholder={t("fields.confirmPlaceholder")}
                        className="h-11"
                      />
                    </div>
                  </div>
                )}

                {!isSignUp && (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="remember-me"
                      checked={remember}
                      onCheckedChange={(v) => setRemember(v === true)}
                    />
                    <Label
                      htmlFor="remember-me"
                      className="select-none text-sm font-normal text-muted-foreground"
                    >
                      {t("fields.remember")}
                    </Label>
                  </div>
                )}

                <Button type="submit" disabled={loading} className="w-full h-11 font-medium">
                  {loading ? t("submit.wait") : isSignUp ? t("submit.signUp") : t("submit.signIn")}
                </Button>
              </form>
            )}
          </div>

          {showSocialLogin && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs font-medium text-muted-foreground">
                <div className="h-px flex-1 bg-[var(--hairline)]" />
                <span>{t("orContinueWith")}</span>
                <div className="h-px flex-1 bg-[var(--hairline)]" />
              </div>

              <div
                className="grid gap-2.5"
                style={{
                  gridTemplateColumns: `repeat(${socialProviderCount}, minmax(0, 1fr))`,
                }}
              >
                {authCfg.google && (
                  <Button
                    type="button"
                    onClick={handleGoogle}
                    disabled={loading}
                    variant="white"
                    aria-label="Google"
                    title="Google"
                    className="h-11 w-full justify-center gap-2 font-medium"
                  >
                    {oauthLoading === "google" ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        className="h-[18px] w-[18px] shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"
                        />
                      </svg>
                    )}
                    <span className={socialProviderCount > 2 ? "sr-only" : undefined}>Google</span>
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={handleFacebook}
                  disabled={loading}
                  variant="white"
                  aria-label="Facebook"
                  title="Facebook"
                  className="h-11 w-full justify-center gap-2 font-medium"
                >
                  {oauthLoading === "facebook" ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      className="h-[18px] w-[18px] shrink-0"
                      aria-hidden="true"
                    >
                      <path
                        fill="#1877F2"
                        d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"
                      />
                    </svg>
                  )}
                  <span className={socialProviderCount > 2 ? "sr-only" : undefined}>Facebook</span>
                </Button>
                {authCfg.apple && (
                  <Button
                    type="button"
                    onClick={handleApple}
                    disabled={loading}
                    aria-label={t("social.appleAria")}
                    title={t("social.appleAria")}
                    variant="white"
                    className="h-11 w-full justify-center gap-2 font-medium"
                  >
                    {oauthLoading === "apple" ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        className="h-[18px] w-[18px] fill-current shrink-0"
                        aria-hidden="true"
                      >
                        <path d="M16.365 1.43c0 1.14-.42 2.22-1.13 3.02-.76.86-2 1.53-3.02 1.45-.13-1.11.42-2.28 1.09-3.02.76-.86 2.05-1.5 3.06-1.45zM20.5 17.24c-.55 1.27-.82 1.84-1.54 2.96-1 1.57-2.4 3.52-4.15 3.54-1.56.02-1.96-1.02-4.07-1.01-2.11.02-2.55 1.03-4.11 1.01-1.75-.02-3.08-1.78-4.08-3.34C-.24 16.4-1.11 10.5 1.66 6.83c1.55-2.06 3.99-3.28 6.28-3.28 2.35 0 3.83 1.29 5.77 1.29 1.88 0 3.02-1.3 5.74-1.3 2.05 0 4.22 1.12 5.77 3.06-5.07 2.78-4.25 10.04 1.28 10.64z" />
                      </svg>
                    )}
                    <span className={socialProviderCount > 2 ? "sr-only" : undefined}>Apple</span>
                  </Button>
                )}
              </div>
            </>
          )}

          {isSignUp && !(signUpSent && isSignUp) && (
            <p className="mt-5 text-center text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => {
                  setMode("sign-in");
                  setSignUpSent(false);
                }}
                className="font-medium text-primary hover:underline"
              >
                {t("signUpSent.signInInstead")}
              </button>
            </p>
          )}
        </>
      )}

      {!twoFactorRequired && DEMO_MODE_ENABLED && mode === "sign-in" && (
        <div className="mt-7 border-t border-[var(--hairline)] pt-5">
          <LazyDemoCredentials
            onAutofill={(demoEmail, demoPassword) => {
              setEmail(demoEmail);
              setPassword(demoPassword);
            }}
          />
        </div>
      )}
    </AuthShell>
  );
}

import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { CheckCircle2, Circle } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { AuthShell } from "@/components/auth/auth-shell";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  // head() is not a React component — hooks must never run here.
  head: () => ({
    meta: [
      { title: "Set a new password" },
      { name: "description", content: "Choose a new password for your account." },
      { property: "og:title", content: "Set a new password" },
      { property: "og:description", content: "Choose a new password for your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

const schema = (t: TFunction<"auth">) =>
  z
    .object({
      password: z.string().min(8, t("validation.passwordMin", { count: 8 })),
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, {
      message: t("validation.passwordMismatch"),
      path: ["confirm"],
    });

function ResetPasswordPage() {
  const brand = usePlatformBranding();
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);

  useEffect(() => {
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const search = typeof window !== "undefined" ? window.location.search : "";
    const isRecoveryLink =
      /(?:^|[#&?])type=recovery(?:&|$)/.test(hash) || /(?:^|[?&])type=recovery(?:&|$)/.test(search);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    if (isRecoveryLink) setReady(true);
    const timer = window.setTimeout(() => {
      setReady((r) => {
        if (!r) setInvalidLink(true);
        return r;
      });
    }, 4000);
    return () => {
      sub.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema(t).safeParse({ password, confirm });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success(t("reset.updatedToast"));
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  const displayLogo = brand.logoUrl || undefined;
  const displayDarkLogo = brand.logoDarkUrl || brand.logoUrl || undefined;
  const passwordValid = password.length >= 8;

  return (
    <AuthShell
      displayName={brand.platformName}
      displayLogo={displayLogo}
      displayDarkLogo={displayDarkLogo}
      heroTitle={<span>{t("reset.title")}</span>}
      heroSubtitle={t("reset.subtitle")}
    >
      <div className="text-center">
        <h1 className="font-display text-[26px] sm:text-[28px] font-semibold text-foreground">
          {t("reset.title")}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          {t("reset.subtitle")}
        </p>
      </div>

      {!ready ? (
        invalidLink ? (
          <div className="mt-6 space-y-3 rounded-[14px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] p-4 text-base">
            <p className="font-medium text-foreground">{t("reset.invalidTitle")}</p>
            <p className="text-muted-foreground">{t("reset.invalidBody")}</p>
            <div className="flex gap-3 pt-1">
              <Link to="/forgot-password" className="font-medium text-primary hover:underline">
                {t("reset.requestNew")}
              </Link>
              <Link to="/auth" className="text-muted-foreground hover:underline">
                {t("backToSignIn")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-[14px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] p-4 text-base text-muted-foreground">
            {t("reset.verifying")}
          </div>
        )
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="reset-new-password" className="text-xs font-medium text-foreground">
              {t("reset.newPassword")}
            </Label>
            <div className="mt-1.5">
              <PasswordInput
                id="reset-new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                placeholder={t("reset.newPlaceholder", { count: 8 })}
                className="h-11"
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {passwordValid ? (
                <CheckCircle2
                  className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
              )}
              <span
                className={
                  passwordValid
                    ? "font-medium text-emerald-700 dark:text-emerald-400"
                    : "text-muted-foreground"
                }
              >
                {t("fields.minLength", { count: 8 })}
              </span>
            </div>
          </div>
          <div>
            <Label htmlFor="reset-confirm-password" className="text-xs font-medium text-foreground">
              {t("fields.confirmPassword")}
            </Label>
            <div className="mt-1.5">
              <PasswordInput
                id="reset-confirm-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
                placeholder={t("reset.confirmPlaceholder")}
                className="h-11"
              />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="w-full h-11 font-medium">
            {loading ? t("reset.updating") : t("reset.submit")}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-xs text-muted-foreground">
        <Link to="/auth" className="font-medium text-primary hover:underline">
          {t("backToSignIn")}
        </Link>
      </p>
    </AuthShell>
  );
}

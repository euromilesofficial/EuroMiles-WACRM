import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

export const Route = createFileRoute("/forgot-password")({
  ssr: false,
  // head() is not a React component — hooks must never run here.
  head: () => ({
    meta: [
      { title: "Reset your password" },
      { name: "description", content: "Request a password reset link for your account." },
      { property: "og:title", content: "Reset your password" },
      { property: "og:description", content: "Request a password reset link for your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForgotPasswordPage,
});

const schema = (t: TFunction<"auth">) =>
  z.object({ email: z.string().email(t("validation.email")) });

function ForgotPasswordPage() {
  const brand = usePlatformBranding();
  const { t } = useTranslation("auth");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema(t).safeParse({ email });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
      toast.success(t("forgot.sentToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  const displayLogo = brand.logoUrl || undefined;
  const displayDarkLogo = brand.logoDarkUrl || brand.logoUrl || undefined;

  return (
    <AuthShell
      displayName={brand.platformName}
      displayLogo={displayLogo}
      displayDarkLogo={displayDarkLogo}
      heroTitle={<span>{t("forgot.title")}</span>}
      heroSubtitle={t("forgot.subtitle")}
    >
      <div className="text-center">
        <h1 className="font-display text-[26px] sm:text-[28px] font-semibold text-foreground">
          {t("forgot.title")}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          {t("forgot.subtitle")}
        </p>
      </div>

      {sent ? (
        <div
          role="status"
          className="mt-6 rounded-[14px] border border-[var(--control-border)] bg-[var(--bg-layer-2)] p-4 text-base"
        >
          <p className="font-medium text-foreground">{t("forgot.sentTitle")}</p>
          <p className="mt-1 text-muted-foreground">
            <Trans
              t={t}
              i18nKey="forgot.sentBody"
              values={{ email }}
              components={{ email: <span className="font-medium text-foreground" /> }}
            />
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="forgot-email" className="text-xs font-medium text-foreground">
              {t("fields.email")}
            </Label>
            <Input
              id="forgot-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="email"
              required
              className="mt-1.5 h-11"
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full h-11 font-medium">
            {loading ? t("forgot.sending") : t("forgot.submit")}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {t("forgot.remembered")}{" "}
        <Link to="/auth" className="font-medium text-primary hover:underline">
          {t("backToSignIn")}
        </Link>
      </p>
    </AuthShell>
  );
}

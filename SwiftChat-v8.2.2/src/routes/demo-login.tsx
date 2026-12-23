import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/auth-shell";
import { LazyDemoCredentials } from "@/components/auth/demo-credentials-lazy";
import { usePlatformBranding } from "@/hooks/use-platform-branding";

export const Route = createFileRoute("/demo-login")({
  head: () => ({
    meta: [
      { title: "Demo login" },
      {
        name: "description",
        content: `Instantly explore ${BRAND_NAME} with a one-click demo account for every role.`,
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const { DEMO_MODE_ENABLED } = await import("@/lib/demo/mode");
    if (!DEMO_MODE_ENABLED) throw redirect({ to: "/auth" });
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/dashboard" });
  },
  component: DemoLoginPage,
});

function DemoLoginPage() {
  const navigate = useNavigate();
  const brand = usePlatformBranding();
  const [ready, setReady] = useState(true);

  useEffect(() => setReady(true), []);

  return (
    <AuthShell
      displayName={brand.platformName}
      displayLogo={brand.logoUrl || undefined}
      displayDarkLogo={brand.logoDarkUrl || brand.logoUrl || undefined}
      contentClassName="max-w-[440px]"
      topAction={
        <Link
          to="/auth"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--control-border)] px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-[var(--bg-row-hover)] hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Standard sign in
        </Link>
      }
    >
      <div className="mb-5 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Instant demo
        </span>
        <h1 className="mt-3 font-display text-[26px] sm:text-[28px] font-semibold text-foreground">
          Pick a role to explore
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          One click signs you in with a shared demo account. No email verification, no setup.
        </p>
      </div>

      {ready ? (
        <LazyDemoCredentials
          variant="grid"
          onAfterSignIn={(acct) => navigate({ to: acct.redirect as never, replace: true })}
        />
      ) : null}

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Demo accounts are shared across visitors. Please avoid entering real personal data.
      </p>
    </AuthShell>
  );
}

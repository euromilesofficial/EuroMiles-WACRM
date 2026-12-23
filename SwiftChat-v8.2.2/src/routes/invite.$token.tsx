import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { useAcceptInvitation, useInvitationByToken } from "@/hooks/use-workspace";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/invite/$token")({
  component: InvitePage,
});

function invitationErrorMessage(error: unknown, fallback: string): string {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return fallback;
}

function InvitePage() {
  const { t } = useTranslation("public");
  const brand = usePlatformBranding();
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const { data: inv, isLoading, isError, error: lookupError } = useInvitationByToken(token);
  const accept = useAcceptInvitation();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAuthed(!!data.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s?.user));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function onAccept() {
    setAcceptError(null);
    try {
      await accept.mutateAsync(token);
      toast.success(t("invitePage.toastWelcomeToTheWorkspace"));
      navigate({ to: "/dashboard" });
    } catch (e) {
      const message = invitationErrorMessage(e, "Could not accept invitation. Please try again.");
      setAcceptError(message);
      toast.error(message);
    }
  }

  return (
    <AuthShell
      displayName={brand.platformName}
      displayLogo={brand.logoUrl || undefined}
      displayDarkLogo={brand.logoDarkUrl || brand.logoUrl || undefined}
    >
      {isLoading || authed === null ? (
        <div className="flex items-center justify-center gap-2 py-8 text-base text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("invitePage.loadingInvitation")}
        </div>
      ) : isError ? (
        <Empty
          title={t("invitePage.couldNotLoadInvitation")}
          desc={invitationErrorMessage(
            lookupError,
            "Please try opening the invitation link again.",
          )}
        />
      ) : !inv ? (
        <Empty
          title={t("invitePage.invitationNotFound")}
          desc="This link is invalid or has been removed."
        />
      ) : inv.status !== "pending" ? (
        <Empty
          title={`Invitation ${inv.status}`}
          desc={`This invitation is ${inv.status} and can no longer be used.`}
        />
      ) : new Date(inv.expires_at) < new Date() ? (
        <Empty
          title={t("invitePage.invitationExpired")}
          desc="Ask the workspace owner for a fresh invitation link."
        />
      ) : (
        <div className="space-y-6 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-[16px] bg-gradient-accent text-2xl font-display font-semibold text-accent-foreground shadow-sm">
            {inv.workspace?.name?.slice(0, 1).toUpperCase() ?? "W"}
          </div>
          <div>
            <h1 className="font-display text-[24px] font-semibold text-foreground">
              {t("invitePage.join")} {inv.workspace?.name ?? "workspace"}
            </h1>
            <p className="mt-1.5 text-base text-muted-foreground">
              {t("invitePage.youVeBeenInvitedTo")}{" "}
              <span className="font-medium text-foreground">{inv.role}</span>.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("invitePage.invitedEmail", { email: inv.email })}
            </p>
          </div>
          {authed ? (
            <div className="space-y-2.5">
              <Button
                onClick={onAccept}
                disabled={accept.isPending}
                className="w-full h-11 font-medium"
              >
                {accept.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("invitePage.acceptInvitation")}
              </Button>
              {acceptError && (
                <p role="alert" className="text-base text-destructive">
                  {acceptError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-base text-muted-foreground">
                {t("invitePage.signInToAcceptThis")}
              </p>
              <Button asChild className="w-full h-11 font-medium">
                <Link to="/auth" search={{ next: `/invite/${token}` }}>
                  {t("invitePage.signInToAccept")}
                </Link>
              </Button>
            </div>
          )}
        </div>
      )}
    </AuthShell>
  );
}

function Empty({ title, desc }: { title: string; desc: string }) {
  const { t } = useTranslation("public");
  return (
    <div className="text-center space-y-3">
      <XCircle className="mx-auto h-10 w-10 text-muted-foreground" />
      <h1 className="font-display text-lg font-semibold">{title}</h1>
      <p className="text-base text-muted-foreground">{desc}</p>
      <Button asChild variant="outline">
        <Link to="/">{t("empty.backToHome")}</Link>
      </Button>
      <CheckCircle2 className="hidden" />
    </div>
  );
}

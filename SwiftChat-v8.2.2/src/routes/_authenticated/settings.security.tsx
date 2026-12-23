import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AppTopbar } from "@/components/app/app-topbar";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";
import { PasswordChangeCard } from "@/components/app/security/password-change-card";
import { TwoFactorAuthCard } from "@/components/app/security/two-factor-controls";
import {
  getIdleMinutes,
  isTrustedDevice,
  setIdleMinutes,
  setTrustedDevice,
} from "@/hooks/use-idle-logout";
import { useMySessions, useRevokeSession } from "@/hooks/use-profile";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/security")({
  component: SecuritySettings,
  head: () => ({
    meta: [
      { title: "Security — Account Settings" },
      {
        name: "description",
        content: "Change your password, manage two-factor authentication, and active sessions.",
      },
    ],
  }),
});

function SecuritySettings() {
  const { t } = useTranslation(["settings", "common"]);
  const sessions = useMySessions();
  const revoke = useRevokeSession();
  const sessionsPagination = useClientPagination(sessions.data ?? []);
  const formatZoned = useZonedDateFormatter();
  const [idle, setIdle] = useState<number>(getIdleMinutes());
  const [trusted, setTrusted] = useState<boolean>(isTrustedDevice());
  const [signOutAll, setSignOutAll] = useState(false);

  useEffect(() => {
    setIdleMinutes(idle);
  }, [idle]);

  async function revokeSession(id: string) {
    try {
      await revoke.mutateAsync(id);
      toast.success(t("settings:routes.security.toasts.sessionRevoked"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.security.toasts.revokeFailed"),
      );
    }
  }

  async function signOutEverywhere() {
    setSignOutAll(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (error) throw error;
      toast.success(t("settings:routes.security.toasts.signedOutAll"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.security.toasts.signOutFailed"),
      );
    } finally {
      setSignOutAll(false);
    }
  }

  return (
    <>
      <AppTopbar
        title={t("settings:routes.security.title")}
        subtitle={t("settings:routes.security.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <PasswordChangeCard layout="stacked" />

        <TwoFactorAuthCard mode="settings" />

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.security.sessionCard.title")}</CardTitle>
            <CardDescription>
              {t("settings:routes.security.sessionCard.description")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4 max-w-md">
              <div>
                <Label htmlFor="trusted-device">
                  {t("settings:routes.security.sessionCard.trustLabel")}
                </Label>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("settings:routes.security.sessionCard.trustDescription")}
                </p>
              </div>
              <Switch
                id="trusted-device"
                checked={trusted}
                onCheckedChange={(v) => {
                  setTrusted(v);
                  setTrustedDevice(v);
                  toast.success(
                    v
                      ? t("settings:routes.security.toasts.deviceTrusted")
                      : t("settings:routes.security.toasts.deviceUntrusted"),
                  );
                }}
              />
            </div>
            <div className="grid gap-2 max-w-xs">
              <Label htmlFor="idle">{t("settings:routes.security.sessionCard.idleLabel")}</Label>
              <Input
                id="idle"
                type="number"
                min={5}
                max={480}
                value={idle}
                disabled={trusted}
                onChange={(e) => setIdle(Number(e.target.value) || 30)}
              />
            </div>
            <Button variant="outline" onClick={signOutEverywhere} disabled={signOutAll}>
              {signOutAll
                ? t("settings:routes.security.sessionCard.signingOut")
                : t("settings:routes.security.sessionCard.signOutAll")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.security.activeSessionsCard.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {sessions.isLoading ? (
              <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
            ) : (sessions.data ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.security.activeSessionsCard.empty")}
              </p>
            ) : (
              <>
                <ul className="divide-y">
                  {sessionsPagination.pageItems.map((s) => (
                    <li key={s.id} className="flex items-center justify-between py-3">
                      <div className="min-w-0">
                        <div className="text-base font-medium truncate">
                          {s.device ??
                            s.user_agent ??
                            t("settings:routes.security.activeSessionsCard.unknownDevice")}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {(s.location ?? s.ip_address) ? `${s.location ?? s.ip_address} · ` : ""}
                          {t("settings:routes.security.activeSessionsCard.lastSeen", {
                            date: formatZoned(new Date(s.last_seen_at), {
                              dateStyle: "short",
                              timeStyle: "medium",
                            }),
                          })}
                          {s.revoked_at && (
                            <span className="ml-2 text-destructive">
                              {t("settings:routes.security.activeSessionsCard.revoked")}
                            </span>
                          )}
                        </div>
                      </div>
                      {!s.revoked_at && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={revoke.isPending && revoke.variables === s.id}
                          onClick={() => revokeSession(s.id)}
                        >
                          {t("settings:routes.security.activeSessionsCard.revoke")}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 border-t border-[var(--hairline)] pt-4">
                  <ProPagination
                    page={sessionsPagination.page}
                    pageSize={sessionsPagination.pageSize}
                    total={sessionsPagination.total}
                    pageSizes={[10, 25, 50, 100]}
                    itemLabel={t("settings:routes.security.activeSessionsCard.sessionsLabel")}
                    onPage={sessionsPagination.onPage}
                    onPageSize={sessionsPagination.onPageSize}
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

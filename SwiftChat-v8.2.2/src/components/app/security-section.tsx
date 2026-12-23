import { Brand } from "@/components/brand";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import {
  getIdleMinutes,
  isTrustedDevice,
  setIdleMinutes,
  setTrustedDevice,
} from "@/hooks/use-idle-logout";
import { Shield, KeyRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/shared/components/segmented-control";

export function SecuritySection() {
  const { t } = useTranslation("settings");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [idle, setIdle] = useState<number>(getIdleMinutes());
  const [trusted, setTrusted] = useState<boolean>(isTrustedDevice());
  const [signingOutAll, setSigningOutAll] = useState(false);

  const pwSchema = z
    .object({
      password: z.string().min(8, t("securitySection.validation.minLength")),
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, {
      message: t("securitySection.validation.mismatch"),
      path: ["confirm"],
    });

  useEffect(() => {
    setIdleMinutes(idle);
  }, [idle]);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    const parsed = pwSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success(t("securitySection.toasts.passwordUpdated"));
      setPassword("");
      setConfirm("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("securitySection.toasts.passwordError"));
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOutEverywhere() {
    setSigningOutAll(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (error) throw error;
      toast.success(t("securitySection.toasts.signedOutAll"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("securitySection.toasts.signOutError"));
    } finally {
      setSigningOutAll(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <KeyRound className="w-4 h-4 text-muted-foreground" />
          <h2 className="font-bold text-xl">{t("securitySection.changePassword.title")}</h2>
        </div>
        <p className="text-base text-muted-foreground">
          {t("securitySection.changePassword.description")}
        </p>
        <form onSubmit={handleChangePassword} className="mt-4 grid gap-3 max-w-md">
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("securitySection.changePassword.newLabel")}
            </label>
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
              className="mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("securitySection.changePassword.confirmLabel")}
            </label>
            <Input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
              className="mt-1 w-full"
            />
          </div>
          <Button type="submit" disabled={saving} className="justify-self-start">
            {saving
              ? t("securitySection.changePassword.updating")
              : t("securitySection.changePassword.submit")}
          </Button>
        </form>
      </div>

      <div>
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-4 h-4 text-muted-foreground" />
          <h2 className="font-bold text-xl">{t("securitySection.autoSignOut.title")}</h2>
        </div>
        <p className="text-base text-muted-foreground">
          {t("securitySection.autoSignOut.description")}
        </p>
        <label className="mt-4 flex items-center gap-2 text-base">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={trusted}
            onChange={(e) => {
              setTrusted(e.target.checked);
              setTrustedDevice(e.target.checked);
              toast.success(
                e.target.checked
                  ? t("securitySection.autoSignOut.trustedToast")
                  : t("securitySection.autoSignOut.untrustedToast"),
              );
            }}
          />
          {t("securitySection.autoSignOut.trustCheckbox")}
        </label>
        <div
          className={`mt-4 flex flex-wrap gap-2 ${trusted ? "pointer-events-none opacity-50" : ""}`}
        >
          <SegmentedControl
            ariaLabel={t("securitySection.autoSignOut.ariaLabel")}
            value={String(idle)}
            onChange={(v) => setIdle(Number(v))}
            options={[
              { value: "0", label: t("securitySection.autoSignOut.options.off") },
              { value: "15", label: t("securitySection.autoSignOut.options.15m") },
              { value: "30", label: t("securitySection.autoSignOut.options.30m") },
              { value: "60", label: t("securitySection.autoSignOut.options.1h") },
              { value: "240", label: t("securitySection.autoSignOut.options.4h") },
            ]}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 mb-1">
          <LogOut className="w-4 h-4 text-muted-foreground" />
          <h2 className="font-bold text-xl">{t("securitySection.activeSessions.title")}</h2>
        </div>
        <p className="text-base text-muted-foreground">
          <Trans
            t={t}
            i18nKey="securitySection.activeSessions.description"
            components={{ brand: <Brand /> }}
          />
        </p>
        <Button
          variant="destructive"
          onClick={handleSignOutEverywhere}
          disabled={signingOutAll}
          className="mt-4"
        >
          {signingOutAll
            ? t("securitySection.activeSessions.signingOut")
            : t("securitySection.activeSessions.submit")}
        </Button>
      </div>
    </div>
  );
}

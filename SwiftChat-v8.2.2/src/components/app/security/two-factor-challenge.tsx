import { useEffect, useState } from "react";
import { KeyRound, Loader2, Mail, MessageSquare, ShieldCheck, Smartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useSendTwoFactorOtp,
  useTwoFactorStatus,
  useVerifyTwoFactorChallenge,
  useVerifyTwoFactorOtp,
} from "@/hooks/use-security";
import type { TwoFactorMethod } from "@/lib/security/two-factor.functions";

type ChallengeOption = TwoFactorMethod | "recovery";

export interface TwoFactorChallengePanelProps {
  onVerified: () => void;
  onSignOut: () => Promise<void> | void;
}

/**
 * Interactive second-factor verification challenge shown during sign-in
 * whenever the authenticated account has 2FA enabled. Supports Authenticator
 * App (TOTP), Email OTP fallback, SMS OTP fallback, and one-time recovery codes.
 */
export function TwoFactorChallengePanel({ onVerified, onSignOut }: TwoFactorChallengePanelProps) {
  const { t } = useTranslation(["auth", "common"]);
  const { data: status, isLoading } = useTwoFactorStatus();
  const sendOtp = useSendTwoFactorOtp();
  const verifyOtp = useVerifyTwoFactorOtp();
  const verifyChallenge = useVerifyTwoFactorChallenge();

  const [selected, setSelected] = useState<ChallengeOption>("totp");
  const [code, setCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);

  const availableOptions: ChallengeOption[] = [];
  if (status?.totpConfigured) availableOptions.push("totp");
  if (status?.emailEnabled) availableOptions.push("email");
  if (status?.smsEnabled) availableOptions.push("sms");
  if ((status?.recoveryCodesRemaining ?? 0) > 0) availableOptions.push("recovery");

  useEffect(() => {
    if (!status) return;
    if (!status.enabled) {
      onVerified();
      return;
    }
    const preferred =
      status.method === "email" && status.emailEnabled
        ? "email"
        : status.method === "sms" && status.smsEnabled
          ? "sms"
          : status.totpConfigured
            ? "totp"
            : status.emailEnabled
              ? "email"
              : status.smsEnabled
                ? "sms"
                : "recovery";
    setSelected(preferred);
  }, [status, onVerified]);

  const handleSendOtp = async (channel: "email" | "sms") => {
    try {
      const res = await sendOtp.mutateAsync({ channel, purpose: "challenge" });
      setOtpSentTo(res.destination);
      setCode("");
      toast.success(t("twoFactor.codeSentToast", { destination: res.destination }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      return toast.error(t("twoFactor.codeRequired"));
    }
    try {
      if (selected === "email" || selected === "sms") {
        await verifyOtp.mutateAsync({
          channel: selected,
          code: trimmed,
          purpose: "challenge",
        });
      } else {
        await verifyChallenge.mutateAsync({
          mode: selected,
          code: trimmed,
        });
      }
      toast.success(t("toast.welcomeBack"));
      onVerified();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const busy = verifyChallenge.isPending || verifyOtp.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 p-3.5">
        <ShieldCheck className="h-5 w-5 text-accent shrink-0 mt-0.5" />
        <div className="space-y-1 text-base">
          <p className="font-semibold text-foreground">{t("twoFactor.title")}</p>
          <p className="text-xs text-muted-foreground">{t("twoFactor.subtitle")}</p>
        </div>
      </div>

      {isLoading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-base text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("common:actions.loading")}
        </div>
      ) : (
        <>
          {availableOptions.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {availableOptions.map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  size="sm"
                  variant={selected === opt ? "default" : "outline"}
                  onClick={() => {
                    setSelected(opt);
                    setCode("");
                    setOtpSentTo(null);
                  }}
                >
                  {opt === "totp" && <Smartphone className="h-3.5 w-3.5" />}
                  {opt === "email" && <Mail className="h-3.5 w-3.5" />}
                  {opt === "sms" && <MessageSquare className="h-3.5 w-3.5" />}
                  {opt === "recovery" && <KeyRound className="h-3.5 w-3.5" />}
                  {t(`twoFactor.methods.${opt}`)}
                </Button>
              ))}
            </div>
          )}

          {(selected === "email" || selected === "sms") && (
            <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--hairline)] px-3 py-2.5 text-xs">
              <span className="text-muted-foreground truncate">
                {otpSentTo
                  ? t("twoFactor.sentToHint", { destination: otpSentTo })
                  : selected === "email"
                    ? (status?.emailAddress ?? "")
                    : (status?.phoneNumber ?? "")}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={sendOtp.isPending}
                onClick={() => void handleSendOtp(selected)}
              >
                {otpSentTo ? t("twoFactor.resendCode") : t("twoFactor.sendCode")}
              </Button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="login-twofa-input">
                {selected === "recovery"
                  ? t("twoFactor.recoveryInputLabel")
                  : t("twoFactor.otpInputLabel")}
              </Label>
              <Input
                id="login-twofa-input"
                autoComplete="one-time-code"
                inputMode={selected === "recovery" ? "text" : "numeric"}
                maxLength={selected === "recovery" ? 24 : 6}
                value={code}
                onChange={(e) =>
                  setCode(
                    selected === "recovery" ? e.target.value : e.target.value.replace(/\D/g, ""),
                  )
                }
                placeholder={selected === "recovery" ? "a1b2c3d4e5" : "123456"}
                className="font-mono text-center"
              />
            </div>

            <Button type="submit" disabled={busy} className="w-full h-11 rounded-[10px]">
              {busy ? t("twoFactor.verifying") : t("twoFactor.verifyButton")}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="text-xs text-muted-foreground hover:text-foreground underline block mx-auto"
          >
            {t("twoFactor.useDifferentAccount")}
          </button>
        </>
      )}
    </div>
  );
}

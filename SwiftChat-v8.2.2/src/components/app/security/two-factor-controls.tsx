import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Check,
  Copy,
  KeyRound,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  useConfirmTotpSetup,
  useDisableTwoFactorChannel,
  useRegenerateRecoveryCodes,
  useSaveTwoFactorPhone,
  useSendTwoFactorOtp,
  useSetPrimaryTwoFactorMethod,
  useStartTotpSetup,
  useTwoFactorStatus,
  useVerifyTwoFactorChallenge,
  useVerifyTwoFactorOtp,
} from "@/hooks/use-security";
import type { TwoFactorMethod } from "@/lib/security/two-factor.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

function formatRelative(iso: string, lang: string): string {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, "hour");
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, "day");
  const diffMo = Math.round(diffDay / 30);
  if (Math.abs(diffMo) < 12) return rtf.format(diffMo, "month");
  return rtf.format(Math.round(diffDay / 365), "year");
}

export function TwoFactorAuthCard({ mode = "center" }: { mode?: "settings" | "center" }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const formatZoned = useZonedDateFormatter();

  const { data: status } = useTwoFactorStatus();
  const startTotp = useStartTotpSetup();
  const confirmTotp = useConfirmTotpSetup();
  const savePhone = useSaveTwoFactorPhone();
  const sendOtp = useSendTwoFactorOtp();
  const verifyOtp = useVerifyTwoFactorOtp();
  const verifyChallenge = useVerifyTwoFactorChallenge();
  const setPrimary = useSetPrimaryTwoFactorMethod();
  const disableChannel = useDisableTwoFactorChannel();
  const regen = useRegenerateRecoveryCodes();

  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [otpModal, setOtpModal] = useState<{
    channel: "email" | "sms";
    destination: string;
  } | null>(null);
  const [channelOtpCode, setChannelOtpCode] = useState("");
  const [phoneInput, setPhoneInput] = useState("");

  const [codes, setCodes] = useState<string[] | null>(null);
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [disableTarget, setDisableTarget] = useState<"totp" | "email" | "sms" | "all" | null>(null);

  useEffect(() => {
    if (status?.phoneNumber !== undefined && status.phoneNumber !== null) {
      setPhoneInput((prev) => (prev === "" ? (status.phoneNumber ?? "") : prev));
    }
  }, [status?.phoneNumber]);

  const isSettingsMode = mode === "settings";
  const isEnabled = Boolean(status?.enabled);
  const totpConfigured = Boolean(status?.totpConfigured);
  const totpPending = Boolean(status?.totpPending);
  const emailEnabled = Boolean(status?.emailEnabled);
  const smsEnabled = Boolean(status?.smsEnabled);
  const primaryMethod: TwoFactorMethod = status?.method ?? "totp";
  const recoveryCount = status?.recoveryCodesRemaining ?? 0;

  const startAuthenticatorSetup = async () => {
    try {
      const r = await startTotp.mutateAsync();
      setTotpCode("");
      setCopiedSecret(false);
      setTotpSetup(r);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const finishAuthenticatorSetup = async () => {
    if (totpCode.trim().length < 6) {
      return toast.error(t("settings:securityCenter.twoFa.enter6DigitToast"));
    }
    try {
      const res = await confirmTotp.mutateAsync({
        code: totpCode.trim(),
        makePrimary: !isEnabled || primaryMethod === "totp",
      });
      if (res.recoveryCodes) setCodes(res.recoveryCodes);
      setTotpSetup(null);
      setTotpCode("");
      toast.success(t("settings:securityCenter.twoFa.enabledToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleSendChannelOtp = async (channel: "email" | "sms") => {
    try {
      const phone = channel === "sms" ? phoneInput.trim() || status?.phoneNumber || "" : undefined;
      const res = await sendOtp.mutateAsync({
        channel,
        purpose: "setup",
        ...(phone ? { phone } : {}),
      });
      setChannelOtpCode("");
      setOtpModal({ channel, destination: res.destination });
      toast.success(
        t("settings:routes.security.twoFactorCard.otpSentToast", {
          destination: res.destination,
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleVerifyChannelOtp = async () => {
    if (!otpModal) return;
    if (channelOtpCode.trim().length < 6) {
      return toast.error(t("settings:securityCenter.twoFa.enter6DigitToast"));
    }
    try {
      const res = await verifyOtp.mutateAsync({
        channel: otpModal.channel,
        code: channelOtpCode.trim(),
        purpose: "setup",
        makePrimary: !isEnabled,
      });
      if (res.recoveryCodes) setCodes(res.recoveryCodes);
      setOtpModal(null);
      setChannelOtpCode("");
      toast.success(
        otpModal.channel === "email"
          ? t("settings:routes.security.twoFactorCard.emailEnabledToast")
          : t("settings:routes.security.twoFactorCard.smsEnabledToast"),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleSavePhone = async () => {
    const trimmed = phoneInput.trim();
    if (!trimmed) {
      return toast.error(t("settings:routes.security.twoFactorCard.phoneRequiredToast"));
    }
    try {
      const res = await savePhone.mutateAsync(trimmed);
      setPhoneInput(res.phone);
      toast.success(t("settings:routes.security.twoFactorCard.phoneSavedToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleSetPrimary = async (method: TwoFactorMethod) => {
    try {
      await setPrimary.mutateAsync(method);
      toast.success(t("settings:routes.security.twoFactorCard.primaryUpdatedToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleRegenerateCodes = async () => {
    try {
      const c = await regen.mutateAsync();
      setCodes(c);
      toast.success(t("settings:securityCenter.twoFa.codesRegeneratedToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleRedeemRecoveryCode = async () => {
    const normalized = recoveryInput.trim();
    if (!normalized) {
      return toast.error(t("settings:routes.security.twoFactorCard.enterRecoveryCodeToast"));
    }
    try {
      const res = await verifyChallenge.mutateAsync({
        mode: "recovery",
        code: normalized,
      });
      setRecoveryModalOpen(false);
      setRecoveryInput("");
      toast.success(
        t("settings:routes.security.twoFactorCard.recoveryCodeUsedToast", {
          count: res.remainingCodes,
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const handleConfirmDisable = async () => {
    if (!disableTarget) return;
    try {
      const res = await disableChannel.mutateAsync(disableTarget);
      if (!res.stillEnabled) setCodes(null);
      setDisableTarget(null);
      toast.success(
        res.stillEnabled
          ? t("settings:routes.security.twoFactorCard.channelDisabledToast")
          : t("settings:routes.security.toasts.twoFactorDisabled"),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common:status.somethingWrong"));
    }
  };

  const copySecret = async () => {
    if (!totpSetup) return;
    await navigator.clipboard.writeText(totpSetup.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 1500);
    toast.success(t("common:actions.copied"));
  };

  const methodRowClass =
    "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 p-4";

  return (
    <Card id="two-factor" className="scroll-mt-28">
      <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5" />
              {isSettingsMode
                ? t("settings:routes.security.twoFactorCard.title")
                : t("settings:securityCenter.twoFa.title")}
            </CardTitle>
            <Badge variant={isEnabled ? "success" : "neutral"} dot>
              {isEnabled ? t("common:status.enabled") : t("common:status.disabled")}
            </Badge>
          </div>
          <CardDescription>
            {isSettingsMode
              ? t("settings:routes.security.twoFactorCard.description")
              : t("settings:securityCenter.twoFa.description")}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isEnabled && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setDisableTarget("all")}
              disabled={disableChannel.isPending}
            >
              {t("settings:routes.security.twoFactorCard.disableAll")}
            </Button>
          )}
          {isSettingsMode && (
            <Button asChild variant="outline" size="sm" className="gap-1.5 shrink-0">
              <Link to="/security" hash="two-factor">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("settings:routes.security.twoFactorCard.openSecurityCenter")}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* 1. Authenticator App (TOTP) */}
        <div className={methodRowClass}>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Smartphone className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-base font-semibold">
                {t("settings:routes.security.twoFactorCard.totpLabel")}
              </span>
              {totpConfigured ? (
                <Badge variant="success" dot>
                  {t("common:status.enabled")}
                </Badge>
              ) : totpPending ? (
                <Badge variant="warning" dot>
                  {t("settings:routes.security.twoFactorCard.setupIncomplete")}
                </Badge>
              ) : (
                <Badge variant="neutral" dot>
                  {t("common:status.disabled")}
                </Badge>
              )}
              {isEnabled && primaryMethod === "totp" && totpConfigured && (
                <Badge variant="default">
                  {t("settings:routes.security.twoFactorCard.primaryBadge")}
                </Badge>
              )}
            </div>

            <div className="text-xs text-muted-foreground space-y-1">
              {status?.verifiedAt && totpConfigured ? (
                <p>
                  {isSettingsMode
                    ? t("settings:routes.security.twoFactorCard.verifiedAt", {
                        date: formatZoned(new Date(status.verifiedAt), { dateStyle: "short" }),
                      })
                    : t("settings:securityCenter.twoFa.verifiedAt", {
                        time: formatRelative(status.verifiedAt, lang),
                      })}
                </p>
              ) : (
                <p>{t("settings:routes.security.twoFactorCard.totpHint")}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {totpConfigured && primaryMethod !== "totp" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleSetPrimary("totp")}
                disabled={setPrimary.isPending}
              >
                {t("settings:routes.security.twoFactorCard.setPrimary")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={totpConfigured ? "outline" : "default"}
              onClick={startAuthenticatorSetup}
              disabled={startTotp.isPending}
            >
              {totpConfigured
                ? t("settings:routes.security.twoFactorCard.reconfigure")
                : totpPending
                  ? t("settings:routes.security.twoFactorCard.completeSetup")
                  : t("settings:routes.security.twoFactorCard.setupAuthenticator")}
            </Button>
            {isSettingsMode ? (
              <Switch
                aria-label={t("settings:routes.security.twoFactorCard.totpLabel")}
                checked={totpConfigured}
                disabled={startTotp.isPending || disableChannel.isPending}
                onCheckedChange={(next) => {
                  if (next) void startAuthenticatorSetup();
                  else setDisableTarget("totp");
                }}
              />
            ) : (
              totpConfigured && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setDisableTarget("totp")}
                  disabled={disableChannel.isPending}
                >
                  {t("settings:securityCenter.twoFa.disable")}
                </Button>
              )
            )}
          </div>
        </div>

        {/* 2. Email OTP */}
        <div className={methodRowClass}>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-base font-semibold">
                {t("settings:routes.security.twoFactorCard.emailOtpLabel")}
              </span>
              <Badge variant={emailEnabled ? "success" : "neutral"} dot>
                {emailEnabled ? t("common:status.enabled") : t("common:status.disabled")}
              </Badge>
              {isEnabled && primaryMethod === "email" && emailEnabled && (
                <Badge variant="default">
                  {t("settings:routes.security.twoFactorCard.primaryBadge")}
                </Badge>
              )}
              {status?.emailProvider.ready ? (
                <Badge variant="neutral">
                  {t("settings:routes.security.twoFactorCard.providerReady", {
                    provider: status.emailProvider.provider,
                  })}
                </Badge>
              ) : (
                <Badge variant="warning">
                  {t("settings:routes.security.twoFactorCard.providerNotConfigured")}
                </Badge>
              )}
            </div>

            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                {status?.emailAddress
                  ? t("settings:routes.security.twoFactorCard.emailAddressDesc", {
                      email: status.emailAddress,
                    })
                  : t("settings:routes.security.twoFactorCard.emailFallbackDesc")}
              </p>
              {!status?.emailProvider.ready && (
                <p>
                  {t("settings:routes.security.twoFactorCard.emailSetupHint")}{" "}
                  <Link
                    to="/api-config/$section"
                    params={{ section: "email" }}
                    className="font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    {t("settings:routes.security.twoFactorCard.configureEmailLink")}
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {emailEnabled && primaryMethod !== "email" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleSetPrimary("email")}
                disabled={setPrimary.isPending}
              >
                {t("settings:routes.security.twoFactorCard.setPrimary")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={emailEnabled ? "outline" : "default"}
              disabled={sendOtp.isPending || !status?.emailAddress || !status?.emailProvider.ready}
              onClick={() => void handleSendChannelOtp("email")}
            >
              {emailEnabled
                ? t("settings:routes.security.twoFactorCard.sendTestCode")
                : t("settings:routes.security.twoFactorCard.verifyEmailOtp")}
            </Button>
            {isSettingsMode ? (
              <Switch
                aria-label={t("settings:routes.security.twoFactorCard.emailOtpLabel")}
                checked={emailEnabled}
                disabled={
                  sendOtp.isPending ||
                  disableChannel.isPending ||
                  (!emailEnabled && (!status?.emailAddress || !status?.emailProvider.ready))
                }
                onCheckedChange={(next) => {
                  if (next) void handleSendChannelOtp("email");
                  else setDisableTarget("email");
                }}
              />
            ) : (
              emailEnabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setDisableTarget("email")}
                  disabled={disableChannel.isPending}
                >
                  {t("settings:securityCenter.twoFa.disable")}
                </Button>
              )
            )}
          </div>
        </div>

        {/* 3. SMS OTP */}
        <div className="rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="text-base font-semibold">
                  {t("settings:routes.security.twoFactorCard.smsOtpLabel")}
                </span>
                <Badge variant={smsEnabled ? "success" : "neutral"} dot>
                  {smsEnabled ? t("common:status.enabled") : t("common:status.disabled")}
                </Badge>
                {isEnabled && primaryMethod === "sms" && smsEnabled && (
                  <Badge variant="default">
                    {t("settings:routes.security.twoFactorCard.primaryBadge")}
                  </Badge>
                )}
                {status?.smsProvider.ready ? (
                  <Badge variant="neutral">
                    {t("settings:routes.security.twoFactorCard.providerReady", {
                      provider: status.smsProvider.provider,
                    })}
                  </Badge>
                ) : (
                  <Badge variant="warning">
                    {t("settings:routes.security.twoFactorCard.providerNotConfigured")}
                  </Badge>
                )}
              </div>

              <div className="text-xs text-muted-foreground space-y-1">
                <p>{t("settings:routes.security.twoFactorCard.smsFallbackDesc")}</p>
                {!status?.smsProvider.ready && (
                  <p>
                    {t("settings:routes.security.twoFactorCard.smsSetupHint")}{" "}
                    <Link
                      to="/api-config/$section"
                      params={{ section: "sms" }}
                      className="font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      {t("settings:routes.security.twoFactorCard.configureSmsLink")}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {smsEnabled && primaryMethod !== "sms" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleSetPrimary("sms")}
                  disabled={setPrimary.isPending}
                >
                  {t("settings:routes.security.twoFactorCard.setPrimary")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant={smsEnabled ? "outline" : "default"}
                disabled={
                  sendOtp.isPending ||
                  !status?.smsProvider.ready ||
                  !(phoneInput.trim() || status?.phoneNumber)
                }
                onClick={() => void handleSendChannelOtp("sms")}
              >
                {smsEnabled
                  ? t("settings:routes.security.twoFactorCard.sendTestCode")
                  : t("settings:routes.security.twoFactorCard.verifySmsOtp")}
              </Button>
              {isSettingsMode ? (
                <Switch
                  aria-label={t("settings:routes.security.twoFactorCard.smsOtpLabel")}
                  checked={smsEnabled}
                  disabled={
                    sendOtp.isPending ||
                    disableChannel.isPending ||
                    (!smsEnabled &&
                      (!status?.smsProvider.ready || !(phoneInput.trim() || status?.phoneNumber)))
                  }
                  onCheckedChange={(next) => {
                    if (next) void handleSendChannelOtp("sms");
                    else setDisableTarget("sms");
                  }}
                />
              ) : (
                smsEnabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setDisableTarget("sms")}
                    disabled={disableChannel.isPending}
                  >
                    {t("settings:securityCenter.twoFa.disable")}
                  </Button>
                )
              )}
            </div>
          </div>

          <div className="space-y-1.5 max-w-md pt-1">
            <Label htmlFor="twofa-sms-phone" className="text-xs">
              {t("settings:routes.security.twoFactorCard.smsPhoneLabel")}
            </Label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Input
                id="twofa-sms-phone"
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+8801712345678"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={handleSavePhone}
                disabled={savePhone.isPending}
              >
                {t("common:actions.save")}
              </Button>
            </div>
          </div>
        </div>

        {/* 4. Recovery ("Reserve") Codes */}
        <div className={methodRowClass}>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <KeyRound className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-base font-semibold">
                {t("settings:routes.security.twoFactorCard.recoveryCodesTitle")}
              </span>
              <Badge
                variant={
                  recoveryCount === 0 && isEnabled
                    ? "warning"
                    : recoveryCount > 0 && recoveryCount <= 3
                      ? "warning"
                      : "neutral"
                }
                dot
              >
                {t("settings:routes.security.twoFactorCard.recoveryCodesSaved", {
                  count: recoveryCount,
                })}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("settings:routes.security.twoFactorCard.recoveryCodesDesc")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {recoveryCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setRecoveryInput("");
                  setRecoveryModalOpen(true);
                }}
              >
                {t("settings:routes.security.twoFactorCard.useRecoveryCodeAction")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRegenerateCodes}
              disabled={regen.isPending || !isEnabled}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regen.isPending ? "animate-spin" : ""}`} />
              {t("settings:securityCenter.twoFa.newRecoveryCodes")}
            </Button>
          </div>
        </div>

        {isSettingsMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1 pt-1">
            <span>{t("settings:routes.security.twoFactorCard.exploreSecurityCenter")}</span>
            <Link
              to="/security"
              hash="two-factor"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline shrink-0"
            >
              {t("settings:routes.security.twoFactorCard.openSecurityCenter")}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {codes && (
          <Alert>
            <AlertTitle>{t("settings:securityCenter.twoFa.recoveryAlertTitle")}</AlertTitle>
            <AlertDescription>
              <p className="mb-2">{t("settings:securityCenter.twoFa.recoveryAlertDesc")}</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-base">
                {codes.map((c) => (
                  <div
                    key={c}
                    className="rounded-[6px] border border-[var(--hairline)] bg-background px-2.5 py-1.5 text-center"
                  >
                    {c}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(codes.join("\n"));
                    toast.success(t("settings:securityCenter.twoFa.copiedAllToast"));
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> {t("settings:securityCenter.twoFa.copyAll")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setCodes(null)}>
                  {t("settings:securityCenter.twoFa.savedThem")}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>

      {/* TOTP Authenticator Setup Modal */}
      <Dialog open={!!totpSetup} onOpenChange={(o) => !o && setTotpSetup(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-xl max-h-[88vh] flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
          <DialogHeader className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4">
            <DialogTitle>{t("settings:securityCenter.twoFa.setupTitle")}</DialogTitle>
            <DialogDescription>{t("settings:securityCenter.twoFa.setupDesc")}</DialogDescription>
          </DialogHeader>

          {totpSetup && (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 p-4">
                <div className="rounded-[12px] border border-[var(--hairline)] bg-white p-3 shrink-0">
                  <QRCodeSVG
                    value={totpSetup.otpauthUrl}
                    size={152}
                    aria-label={t("settings:routes.security.twoFactorCard.qrCodeAlt")}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2.5 w-full">
                  <p className="text-xs text-muted-foreground">
                    {t("settings:routes.security.twoFactorCard.issuerHint")}
                  </p>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium uppercase text-muted-foreground">
                      {t("settings:securityCenter.twoFa.secretKeyLabel")}
                    </p>
                    <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--hairline)] bg-background px-3 py-2">
                      <code className="text-xs font-mono break-all">{totpSetup.secret}</code>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0 gap-1"
                        onClick={copySecret}
                      >
                        {copiedSecret ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedSecret ? t("common:actions.copied") : t("common:actions.copy")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="twofa-otp">{t("settings:securityCenter.twoFa.otpLabel")}</Label>
                <Input
                  id="twofa-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="font-mono text-center"
                />
              </div>
            </div>
          )}

          <DialogFooter className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setTotpSetup(null)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="button"
              onClick={finishAuthenticatorSetup}
              disabled={confirmTotp.isPending}
            >
              {t("settings:securityCenter.twoFa.verifyAndEnable")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Email / SMS OTP Verification Modal */}
      <Dialog open={!!otpModal} onOpenChange={(o) => !o && setOtpModal(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
          <DialogHeader className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4">
            <DialogTitle>
              {otpModal?.channel === "email"
                ? t("settings:routes.security.twoFactorCard.verifyEmailModalTitle")
                : t("settings:routes.security.twoFactorCard.verifySmsModalTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("settings:routes.security.twoFactorCard.verifyChannelModalDesc", {
                destination: otpModal?.destination ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-4 space-y-2">
            <Label htmlFor="twofa-channel-otp">{t("settings:securityCenter.twoFa.otpLabel")}</Label>
            <Input
              id="twofa-channel-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={channelOtpCode}
              onChange={(e) => setChannelOtpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="font-mono text-center"
            />
          </div>
          <DialogFooter className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setOtpModal(null)}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="button" onClick={handleVerifyChannelOtp} disabled={verifyOtp.isPending}>
              {t("settings:securityCenter.twoFa.verifyAndEnable")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recovery ("Reserve") Code Verification Modal */}
      <Dialog open={recoveryModalOpen} onOpenChange={setRecoveryModalOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
          <DialogHeader className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4">
            <DialogTitle>
              {t("settings:routes.security.twoFactorCard.useRecoveryModalTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("settings:routes.security.twoFactorCard.useRecoveryModalDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-4 space-y-2">
            <Label htmlFor="twofa-recovery-code">
              {t("settings:routes.security.twoFactorCard.recoveryCodeInputLabel")}
            </Label>
            <Input
              id="twofa-recovery-code"
              autoComplete="one-time-code"
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
              placeholder="a1b2c3d4e5"
              className="font-mono text-center "
            />
          </div>
          <DialogFooter className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setRecoveryModalOpen(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="button"
              onClick={handleRedeemRecoveryCode}
              disabled={verifyChallenge.isPending}
            >
              {t("settings:routes.security.twoFactorCard.verifyRecoveryAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable Confirmation */}
      <AlertDialog open={!!disableTarget} onOpenChange={(o) => !o && setDisableTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {disableTarget === "all"
                ? t("settings:securityCenter.twoFa.disableConfirmTitle")
                : t("settings:routes.security.twoFactorCard.disableChannelTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {disableTarget === "all"
                ? t("settings:securityCenter.twoFa.disableConfirmDesc")
                : t("settings:routes.security.twoFactorCard.disableChannelDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDisable}>
              {t("settings:securityCenter.twoFa.disableAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

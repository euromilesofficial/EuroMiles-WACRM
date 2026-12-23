import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ColorPicker } from "@/components/ui/color-picker";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  Rocket,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  UserPlus,
  Palette,
  Settings2,
  Server,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Combobox } from "@/components/ui/combobox";
import { Badge } from "@/components/ui/badge";
import {
  WORLD_TIMEZONES,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
  timezoneOffsetLabel,
} from "@/lib/i18n/locale-data";
import {
  validateEnvironment,
  bootstrapSuperAdmin,
  type Probe,
  type ProbeStatus,
} from "@/lib/release/installation.functions";
import { markWizardBootstrappedAdmin, requireOpenInstaller } from "@/lib/setup/first-run-guard";
import {
  saveSetupBranding,
  saveSetupSystemConfig,
  saveSetupSaas,
  completeSetup,
} from "@/lib/setup/setup.functions";

export const Route = createFileRoute("/setup")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Setup Wizard" },
      {
        name: "description",
        content: `Initialize your ${BRAND_NAME} installation: create the first administrator, brand the app, and configure system defaults.`,
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: () => requireOpenInstaller("/setup"),
  component: SetupWizard,
});

type StepKey = "environment" | "admin" | "branding" | "system" | "saas" | "confirm";
const STEPS = [
  { key: "environment", labelKey: "steps.environment", icon: ShieldCheck },
  { key: "admin", labelKey: "steps.admin", icon: UserPlus },
  { key: "branding", labelKey: "steps.branding", icon: Palette },
  { key: "system", labelKey: "steps.system", icon: Settings2 },
  { key: "saas", labelKey: "steps.saas", icon: Server },
  { key: "confirm", labelKey: "steps.confirm", icon: Rocket },
] as const;

const PROBE_STATUS_KEYS: Record<ProbeStatus, `probes.status.${ProbeStatus}`> = {
  pass: "probes.status.pass",
  warn: "probes.status.warn",
  fail: "probes.status.fail",
  info: "probes.status.info",
};

const STRENGTH_KEYS = [
  "passwordStrength.tooShort",
  "passwordStrength.weak",
  "passwordStrength.fair",
  "passwordStrength.good",
  "passwordStrength.strong",
  "passwordStrength.excellent",
] as const;

const statusIcon = (s: ProbeStatus) => {
  if (s === "pass") return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
  if (s === "warn") return <AlertTriangle className="h-4 w-4 text-amber-500" />;
  if (s === "fail") return <XCircle className="h-4 w-4 text-rose-500" />;
  return <Info className="h-4 w-4 text-sky-500" />;
};

function ProbeList({ probes }: { probes: Probe[] }) {
  const { t } = useTranslation("setup");
  return (
    <ul className="space-y-2">
      {probes.map((p) => (
        <li key={p.id} className="flex items-start gap-3  layer-2">
          <div className="mt-0.5">{statusIcon(p.status)}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{p.label}</span>
              <Badge
                variant={
                  p.status === "pass"
                    ? "success"
                    : p.status === "warn"
                      ? "warning"
                      : p.status === "fail"
                        ? "danger"
                        : "neutral"
                }
                className="uppercase text-[11px]"
              >
                {t(PROBE_STATUS_KEYS[p.status])}
              </Badge>
            </div>
            <p className="break-words text-base text-muted-foreground">{p.detail}</p>
            {p.fix && <p className="mt-1 text-xs text-amber-600">→ {p.fix}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function passwordStrengthScore(pw: string): number {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

function SetupWizard() {
  const { t, i18n } = useTranslation(["setup", "common"]);
  const navigate = useNavigate();
  const { existingSuperAdmin, setupStatusError } = Route.useRouteContext();
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx].key;

  const envFn = useServerFn(validateEnvironment);
  const bootstrapFn = useServerFn(bootstrapSuperAdmin);
  const brandingFn = useServerFn(saveSetupBranding);
  const systemFn = useServerFn(saveSetupSystemConfig);
  const saasFn = useServerFn(saveSetupSaas);
  const completeFn = useServerFn(completeSetup);

  const env = useQuery({
    queryKey: ["setup.env"],
    queryFn: () => envFn(),
    enabled: step === "environment",
  });

  // Admin
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPassword2, setAdminPassword2] = useState("");
  const [adminName, setAdminName] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [adminMsg, setAdminMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [createdAdmin, setCreatedAdmin] = useState(false);
  const adminReady = existingSuperAdmin || createdAdmin;
  const strengthScore = useMemo(() => passwordStrengthScore(adminPassword), [adminPassword]);
  const strength = { score: strengthScore, label: t(STRENGTH_KEYS[strengthScore]) };
  const passwordsMatch = adminPassword.length > 0 && adminPassword === adminPassword2;
  const passwordValid = strength.score >= 3 && passwordsMatch;

  const bootstrapMut = useMutation({
    mutationFn: async () => {
      const r = await bootstrapFn({
        data: {
          email: adminEmail,
          password: adminPassword,
          setup_token: setupToken,
          full_name: adminName || undefined,
        },
      });
      if (r.ok) {
        // Signing in below fires router.invalidate(), which re-runs this
        // route's guard. Claim the session first so it lets the wizard finish.
        markWizardBootstrappedAdmin();
        // A promoted account kept its own password, so the one typed here is
        // not its password — do not try it and do not report a failure.
        if (!r.promoted) {
          const { error } = await supabase.auth.signInWithPassword({
            email: adminEmail,
            password: adminPassword,
          });
          if (error) throw new Error(t("admin.signInFailed", { message: error.message }));
        }
      }
      return r;
    },
    onSuccess: (r) => {
      setAdminMsg({ ok: r.ok, msg: r.message });
      if (r.ok) {
        setCreatedAdmin(true);
        setAdminPassword("");
        setAdminPassword2("");
        setSetupToken("");
      }
    },
    onError: (e: Error) => setAdminMsg({ ok: false, msg: e.message }),
  });

  // Branding
  const [appName, setAppName] = useState(`${BRAND_NAME}`);
  const [tagline, setTagline] = useState(() => t("branding.defaultTagline"));
  const [primaryColor, setPrimaryColor] = useState("#B91C1C");
  const [logoUrl, setLogoUrl] = useState("");
  const [faviconUrl, setFaviconUrl] = useState("");
  const brandingMut = useMutation({
    mutationFn: () =>
      brandingFn({
        data: {
          app_name: appName.trim(),
          tagline: tagline.trim() || null,
          primary_color: primaryColor.trim() || null,
          logo_url: logoUrl.trim() || null,
          favicon_url: faviconUrl.trim() || null,
        },
      }),
  });

  // Localization options: the same world-wide catalogues Platform Settings
  // uses, not a hand-picked subset, so an installation anywhere can set its own.
  const tzOptions = useMemo(
    () =>
      WORLD_TIMEZONES.map((z) => ({
        value: z,
        label: `${z.replace(/_/g, " ")} (${timezoneOffsetLabel(z)})`,
        keywords: z.replace(/[/_]/g, " "),
      })),
    [],
  );
  const currencyOptions = useMemo(
    () =>
      WORLD_CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.label}`,
        keywords: c.symbol,
      })),
    [],
  );
  const languageOptions = useMemo(
    () =>
      WORLD_LANGUAGES.map((l) => ({
        value: l.code,
        label: l.native && l.native !== l.label ? `${l.label} — ${l.native}` : l.label,
        keywords: l.code,
      })),
    [],
  );

  // System
  const [timezone, setTimezone] = useState(
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : "UTC",
  );
  const [currency, setCurrency] = useState("USD");
  const [dateFormat, setDateFormat] = useState<"MM/DD/YYYY" | "DD/MM/YYYY" | "YYYY-MM-DD">(
    "YYYY-MM-DD",
  );
  const [language, setLanguage] = useState("en");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState<number | "">(587);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpFromEmail, setSmtpFromEmail] = useState("");
  const [smtpFromName, setSmtpFromName] = useState("");
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyInApp, setNotifyInApp] = useState(true);
  const smtpEmailValid =
    smtpFromEmail.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtpFromEmail);
  const systemMut = useMutation({
    mutationFn: () =>
      systemFn({
        data: {
          timezone,
          currency,
          date_format: dateFormat,
          language,
          smtp: {
            host: smtpHost.trim() || null,
            port: smtpPort === "" ? null : Number(smtpPort),
            username: smtpUser.trim() || null,
            from_email: smtpFromEmail.trim() || null,
            from_name: smtpFromName.trim() || null,
            secure: smtpSecure,
          },
          notifications: { email_enabled: notifyEmail, in_app_enabled: notifyInApp },
        },
      }),
  });

  // SaaS
  const [saasEnabled, setSaasEnabled] = useState(false);
  const [subsEnabled, setSubsEnabled] = useState(false);
  const [multiTenant, setMultiTenant] = useState(false);
  const [defaultPlan, setDefaultPlan] = useState("starter");
  const saasMut = useMutation({
    mutationFn: () =>
      saasFn({
        data: {
          saas_enabled: saasEnabled,
          subscriptions_enabled: subsEnabled,
          default_plan: defaultPlan || null,
          multi_tenant: multiTenant,
        },
      }),
  });

  // Finalize
  const finalizeMut = useMutation({
    mutationFn: async () => {
      const r = await completeFn();
      return r;
    },
    onSuccess: () => {
      setTimeout(() => navigate({ to: "/dashboard" as string as never }), 800);
    },
  });

  const canProceed = (() => {
    switch (step) {
      case "environment":
        return !setupStatusError && !!env.data && env.data.overall !== "fail";
      case "admin":
        return adminReady;
      case "branding":
        return brandingMut.data?.ok || false;
      case "system":
        return systemMut.data?.ok || false;
      case "saas":
        return saasMut.data?.ok || false;
      case "confirm":
        return false;
    }
  })();

  return (
    <div className="min-h-dvh bg-gradient-to-b from-background via-background to-muted/30">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 text-center sm:mb-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-control bg-gradient-to-br from-primary to-primary/60 shadow-lg">
            <Rocket className="h-7 w-7 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{t("header.title")}</h1>
          <p className="text-base text-muted-foreground sm:text-base">
            {t("header.stepCounter", {
              current: stepIdx + 1,
              total: STEPS.length,
              label: t(STEPS[stepIdx].labelKey),
            })}
          </p>
        </div>

        <div className="mb-6">
          <Progress value={((stepIdx + 1) / STEPS.length) * 100} />
          <div className="mt-3 hidden justify-between text-xs text-muted-foreground sm:flex">
            {STEPS.map((s, i) => (
              <span key={s.key} className={i === stepIdx ? "font-medium text-foreground" : ""}>
                {t(s.labelKey)}
              </span>
            ))}
          </div>
        </div>

        <Card>
          {step === "environment" && (
            <>
              <CardHeader>
                <CardTitle>{t("environment.title")}</CardTitle>
                <CardDescription>{t("environment.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                {setupStatusError && (
                  <p className="mb-4 rounded-control border border-rose-500/40 bg-rose-500/10 p-3 text-base">
                    {setupStatusError}
                  </p>
                )}
                {env.isLoading && (
                  <p className="text-base text-muted-foreground">{t("environment.scanning")}</p>
                )}
                {env.isError && (
                  <p className="text-base text-rose-500">{(env.error as Error).message}</p>
                )}
                {env.data && <ProbeList probes={env.data.probes} />}
                {env.data?.overall === "fail" && (
                  <div className="mt-4 rounded-control border border-rose-500/40 bg-rose-500/10 p-3 text-base">
                    {t("environment.criticalFailed")}
                  </div>
                )}
              </CardContent>
            </>
          )}

          {step === "admin" && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-primary" /> {t("admin.title")}
                </CardTitle>
                <CardDescription>{t("admin.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {existingSuperAdmin ? (
                  <div className="flex items-start gap-2 rounded-control border border-emerald-500/40 bg-(--brand-soft) p-3 text-base">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{t("admin.existingNotice")}</span>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-2">
                      <Label htmlFor="admin-name">{t("admin.fullName")}</Label>
                      <Input
                        id="admin-name"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="Jane Doe"
                        disabled={adminReady}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="admin-email">{t("admin.email")}</Label>
                      <Input
                        id="admin-email"
                        type="email"
                        autoComplete="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="you@example.com"
                        disabled={adminReady}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="admin-password">{t("admin.password")}</Label>
                      <Input
                        id="admin-password"
                        type="password"
                        autoComplete="new-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder={t("admin.passwordPlaceholder")}
                        disabled={adminReady}
                      />
                      {adminPassword.length > 0 && (
                        <div className="flex items-center gap-2">
                          <Progress value={(strength.score / 5) * 100} className="h-1.5 flex-1" />
                          <span className="w-20 text-right text-xs text-muted-foreground">
                            {strength.label}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="admin-password2">{t("admin.confirmPassword")}</Label>
                      <Input
                        id="admin-password2"
                        type="password"
                        autoComplete="new-password"
                        value={adminPassword2}
                        onChange={(e) => setAdminPassword2(e.target.value)}
                        disabled={adminReady}
                      />
                      {adminPassword2.length > 0 && !passwordsMatch && (
                        <p className="text-xs text-rose-500">{t("admin.passwordsMismatch")}</p>
                      )}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="setup-token">
                        {t("admin.setupToken")}{" "}
                        <span className="text-muted-foreground">{t("admin.optional")}</span>
                      </Label>
                      <Input
                        id="setup-token"
                        type="password"
                        autoComplete="off"
                        value={setupToken}
                        onChange={(e) => setSetupToken(e.target.value)}
                        disabled={adminReady}
                      />
                      <p className="text-xs text-muted-foreground">{t("admin.setupTokenHelp")}</p>
                    </div>
                    <Button
                      onClick={() => bootstrapMut.mutate()}
                      disabled={
                        bootstrapMut.isPending || !adminEmail || !passwordValid || adminReady
                      }
                    >
                      {adminReady
                        ? t("admin.ready")
                        : bootstrapMut.isPending
                          ? t("admin.creating")
                          : t("admin.createButton")}
                    </Button>
                    {adminMsg && (
                      <div
                        className={`flex items-start gap-2 rounded-control border p-3 text-base ${
                          adminMsg.ok
                            ? "border-emerald-500/40 bg-(--brand-soft)"
                            : "border-rose-500/40 bg-rose-500/10"
                        }`}
                      >
                        {adminMsg.ok ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                        )}
                        <span className="break-words">{adminMsg.msg}</span>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">{t("admin.existingAuthHelp")}</p>
                  </>
                )}
              </CardContent>
            </>
          )}

          {step === "branding" && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5 text-primary" /> {t("branding.title")}
                </CardTitle>
                <CardDescription>{t("branding.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="app-name">{t("branding.appName")}</Label>
                    <Input
                      id="app-name"
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="primary-color">{t("branding.primaryColor")}</Label>
                    <ColorPicker
                      id="primary-color"
                      value={primaryColor}
                      onChange={setPrimaryColor}
                      placeholder="#B91C1C"
                      allowOpacity={false}
                      ariaLabel={t("branding.pickColor")}
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="tagline">{t("branding.tagline")}</Label>
                  <Input
                    id="tagline"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    maxLength={200}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="logo-url">{t("branding.logoUrl")}</Label>
                    <Input
                      id="logo-url"
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https:///logo.png"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="favicon-url">{t("branding.faviconUrl")}</Label>
                    <Input
                      id="favicon-url"
                      type="url"
                      value={faviconUrl}
                      onChange={(e) => setFaviconUrl(e.target.value)}
                      placeholder="https:///favicon.png"
                    />
                  </div>
                </div>
                <Button
                  onClick={() => brandingMut.mutate()}
                  disabled={brandingMut.isPending || !appName.trim()}
                >
                  {brandingMut.data?.ok
                    ? t("branding.saved")
                    : brandingMut.isPending
                      ? t("common:actions.saving")
                      : t("branding.saveButton")}
                </Button>
                {brandingMut.isError && (
                  <p className="text-base text-rose-500 break-words">
                    {(brandingMut.error as Error).message}
                  </p>
                )}
              </CardContent>
            </>
          )}

          {step === "system" && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings2 className="h-5 w-5 text-primary" /> {t("system.title")}
                </CardTitle>
                <CardDescription>{t("system.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label>{t("system.timezone")}</Label>
                    {/* The whole IANA list, searchable — the wizard used to
                     * offer twelve hand-picked zones, so most installations
                     * could not set their own. */}
                    <Combobox
                      options={tzOptions}
                      value={timezone}
                      onChange={setTimezone}
                      placeholder={t("system.selectTimezone")}
                      searchPlaceholder={t("system.searchTimezone")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("system.timezoneCount", {
                        count: WORLD_TIMEZONES.length,
                      })}
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label>{t("system.currency")}</Label>
                    <Combobox
                      options={currencyOptions}
                      value={currency}
                      onChange={setCurrency}
                      placeholder={t("system.selectCurrency")}
                      searchPlaceholder={t("system.searchCurrency")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("system.currencyCount", {
                        count: WORLD_CURRENCIES.length,
                      })}
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label>{t("system.dateFormat")}</Label>
                    <Select
                      value={dateFormat}
                      onValueChange={(v) => setDateFormat(v as typeof dateFormat)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="YYYY-MM-DD">{t("system.dateFormatIso")}</SelectItem>
                        <SelectItem value="MM/DD/YYYY">{t("system.dateFormatUs")}</SelectItem>
                        <SelectItem value="DD/MM/YYYY">{t("system.dateFormatEu")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>{t("system.defaultLanguage")}</Label>
                    <Combobox
                      options={languageOptions}
                      value={language}
                      onChange={setLanguage}
                      placeholder={t("system.selectLanguage")}
                      searchPlaceholder={t("system.searchLanguage")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("system.languageCount", {
                        count: WORLD_LANGUAGES.length,
                      })}
                    </p>
                  </div>
                </div>

                <div className="rounded-control border p-4">
                  <p className="mb-3 text-base font-medium">{t("system.smtpHeading")}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-2 sm:col-span-2">
                      <Label htmlFor="smtp-host">{t("system.smtpHost")}</Label>
                      <Input
                        id="smtp-host"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.example.com"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="smtp-port">{t("system.smtpPort")}</Label>
                      <Input
                        id="smtp-port"
                        type="number"
                        min={1}
                        max={65535}
                        value={smtpPort}
                        onChange={(e) =>
                          setSmtpPort(e.target.value === "" ? "" : Number(e.target.value))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="smtp-user">{t("system.smtpUsername")}</Label>
                      <Input
                        id="smtp-user"
                        value={smtpUser}
                        onChange={(e) => setSmtpUser(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="smtp-from-email">{t("system.smtpFromEmail")}</Label>
                      <Input
                        id="smtp-from-email"
                        type="email"
                        value={smtpFromEmail}
                        onChange={(e) => setSmtpFromEmail(e.target.value)}
                        placeholder="noreply@example.com"
                      />
                      {!smtpEmailValid && (
                        <p className="text-xs text-rose-500">{t("system.smtpInvalidEmail")}</p>
                      )}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="smtp-from-name">{t("system.smtpFromName")}</Label>
                      <Input
                        id="smtp-from-name"
                        value={smtpFromName}
                        onChange={(e) => setSmtpFromName(e.target.value)}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-base sm:col-span-2">
                      <Switch checked={smtpSecure} onCheckedChange={setSmtpSecure} />
                      {t("system.smtpTls")}
                    </label>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{t("system.smtpSecretNote")}</p>
                </div>

                <div className="rounded-control border p-4">
                  <p className="mb-3 text-base font-medium">{t("system.notificationsHeading")}</p>
                  <div className="space-y-2">
                    <label className="flex items-center justify-between text-base">
                      <span>{t("system.emailNotifications")}</span>
                      <Switch checked={notifyEmail} onCheckedChange={setNotifyEmail} />
                    </label>
                    <label className="flex items-center justify-between text-base">
                      <span>{t("system.inAppNotifications")}</span>
                      <Switch checked={notifyInApp} onCheckedChange={setNotifyInApp} />
                    </label>
                  </div>
                </div>

                <Button
                  onClick={() => systemMut.mutate()}
                  disabled={systemMut.isPending || !smtpEmailValid}
                >
                  {systemMut.data?.ok
                    ? t("system.saved")
                    : systemMut.isPending
                      ? t("common:actions.saving")
                      : t("system.saveButton")}
                </Button>
                {systemMut.isError && (
                  <p className="text-base text-rose-500 break-words">
                    {(systemMut.error as Error).message}
                  </p>
                )}
              </CardContent>
            </>
          )}

          {step === "saas" && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-5 w-5 text-primary" /> {t("saas.title")}
                </CardTitle>
                <CardDescription>{t("saas.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center justify-between rounded-control border p-3 text-base">
                  <div>
                    <p className="font-medium">{t("saas.enableMode")}</p>
                    <p className="text-xs text-muted-foreground">{t("saas.enableModeDesc")}</p>
                  </div>
                  <Switch checked={saasEnabled} onCheckedChange={setSaasEnabled} />
                </label>
                <label className="flex items-center justify-between rounded-control border p-3 text-base">
                  <div>
                    <p className="font-medium">{t("saas.subscriptions")}</p>
                    <p className="text-xs text-muted-foreground">{t("saas.subscriptionsDesc")}</p>
                  </div>
                  <Switch checked={subsEnabled} onCheckedChange={setSubsEnabled} />
                </label>
                <label className="flex items-center justify-between rounded-control border p-3 text-base">
                  <div>
                    <p className="font-medium">{t("saas.multiTenant")}</p>
                    <p className="text-xs text-muted-foreground">{t("saas.multiTenantDesc")}</p>
                  </div>
                  <Switch checked={multiTenant} onCheckedChange={setMultiTenant} />
                </label>
                {saasEnabled && (
                  <div className="grid gap-2">
                    <Label htmlFor="default-plan">{t("saas.defaultPlan")}</Label>
                    <Input
                      id="default-plan"
                      value={defaultPlan}
                      onChange={(e) => setDefaultPlan(e.target.value)}
                      placeholder="starter"
                    />
                  </div>
                )}
                <Button onClick={() => saasMut.mutate()} disabled={saasMut.isPending}>
                  {saasMut.data?.ok
                    ? t("saas.saved")
                    : saasMut.isPending
                      ? t("common:actions.saving")
                      : t("saas.saveButton")}
                </Button>
                {saasMut.isError && (
                  <p className="text-base text-rose-500 break-words">
                    {(saasMut.error as Error).message}
                  </p>
                )}
              </CardContent>
            </>
          )}

          {step === "confirm" && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Rocket className="h-5 w-5 text-primary" /> {t("confirm.title")}
                </CardTitle>
                <CardDescription>{t("confirm.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-control border">
                  <SummaryRow
                    label={t("steps.admin")}
                    value={existingSuperAdmin ? t("confirm.existingAdmin") : adminEmail}
                  />
                  <SummaryRow label={t("confirm.appName")} value={appName} />
                  <SummaryRow
                    label={t("branding.primaryColor")}
                    value={
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 rounded border"
                          style={{ backgroundColor: primaryColor }}
                        />
                        <span className="font-mono text-xs">{primaryColor}</span>
                      </span>
                    }
                  />
                  <SummaryRow label={t("system.timezone")} value={timezone} />
                  <SummaryRow label={t("system.currency")} value={currency} />
                  <SummaryRow label={t("system.dateFormat")} value={dateFormat} />
                  <SummaryRow label={t("confirm.language")} value={language} />
                  <SummaryRow label={t("confirm.smtpHost")} value={smtpHost || "—"} />
                  <SummaryRow
                    label={t("confirm.saasMode")}
                    value={saasEnabled ? t("common:status.enabled") : t("common:status.disabled")}
                  />
                  <SummaryRow
                    label={t("confirm.multiTenant")}
                    value={multiTenant ? t("common:status.enabled") : t("common:status.disabled")}
                  />
                </div>
                <div className="rounded-control border border-amber-500/40 bg-amber-500/10 p-3 text-base">
                  <p className="font-medium">{t("confirm.lockTitle")}</p>
                  <p className="text-muted-foreground">{t("confirm.lockBody")}</p>
                </div>
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => finalizeMut.mutate()}
                  disabled={finalizeMut.isPending || finalizeMut.data?.ok}
                >
                  {finalizeMut.data?.ok
                    ? t("confirm.launching")
                    : finalizeMut.isPending
                      ? t("confirm.finalizing")
                      : t("confirm.launchButton")}
                </Button>
                {finalizeMut.isError && (
                  <p className="text-base text-rose-500 break-words">
                    {(finalizeMut.error as Error).message}
                  </p>
                )}
              </CardContent>
            </>
          )}
        </Card>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button
            variant="outline"
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0 || finalizeMut.data?.ok}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> {t("common:actions.back")}
          </Button>
          {step !== "confirm" && (
            <Button
              onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
              disabled={!canProceed}
              className="w-full sm:w-auto"
            >
              {t("common:actions.next")} <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b p-3 text-base last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{value}</span>
    </div>
  );
}

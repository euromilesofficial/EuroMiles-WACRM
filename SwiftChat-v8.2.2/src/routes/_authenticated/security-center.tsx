import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Globe,
  Smartphone,
  KeyRound,
  AlertTriangle,
  Lock,
  Zap,
  Webhook,
  ScrollText,
  RefreshCcw,
  TrendingUp,
  MapPin,
  Fingerprint,
  Server,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getSecurityOverview, type Severity } from "@/lib/security/security-center.functions";
import { AppTopbar } from "@/components/app/app-topbar";
import { UnavailableSignalsBanner } from "@/components/security/unavailable-signals-banner";

export const Route = createFileRoute("/_authenticated/security-center")({
  staticData: { breadcrumb: "Security Center" },
  head: () => ({
    meta: [
      { title: "Enterprise Security Center" },
      {
        name: "description",
        content:
          "Centralized security posture, threat detection, and OWASP-aligned recommendations.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SecurityCenterPage,
});

const sevColor: Record<Severity, string> = {
  critical: "bg-destructive/15 text-destructive border-destructive/30",
  high: "bg-destructive/10 text-destructive border-destructive/25",
  medium: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  low: "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  info: "bg-muted text-muted-foreground border-border",
};

function formatRelativeTime(iso: string, language: string, justNowLabel: string) {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (Math.abs(diffSec) < 30) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(language || "en", { numeric: "auto" });
  const absMin = Math.round(Math.abs(diffSec) / 60);
  if (absMin < 60) return rtf.format(Math.round(diffSec / 60), "minute");
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

function SeverityBadge({ s }: { s: Severity }) {
  const { t } = useTranslation("settings");
  const sevLabel = (sev: Severity) => {
    if (sev === "critical") return t("routes.securityIssues.severities.critical");
    if (sev === "high") return t("routes.securityIssues.severities.high");
    if (sev === "medium") return t("routes.securityIssues.severities.medium");
    if (sev === "low") return t("routes.securityIssues.severities.low");
    return t("routes.securityIssues.severities.info");
  };
  return (
    <Badge variant="outline" className={sevColor[s]}>
      {sevLabel(s)}
    </Badge>
  );
}

function SecurityCenterPage() {
  const { t, i18n } = useTranslation("settings");
  const fetchOverview = useServerFn(getSecurityOverview);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["security-center"],
    queryFn: () => fetchOverview(),
    refetchInterval: 30_000,
  });

  const score = data?.security_score ?? 0;
  const posture = data?.posture ?? "fair";
  const m = data?.metrics;
  const gradient = useMemo(() => {
    if (posture === "strong") return "from-emerald-500/20 via-emerald-500/5 to-transparent";
    if (posture === "fair") return "from-amber-500/20 via-amber-500/5 to-transparent";
    return "from-destructive/25 via-destructive/5 to-transparent";
  }, [posture]);

  const postureLabel = (p: string) => {
    if (p === "strong") return t("routes.securityCenter.posture.strong");
    if (p === "fair") return t("routes.securityCenter.posture.fair");
    if (p === "weak" || p === "at_risk" || p === "poor")
      return t("routes.securityCenter.posture.weak");
    return p.toUpperCase();
  };

  const priorityLabel = (p: string) => {
    if (p === "high") return t("routes.securityCenter.priority.high");
    if (p === "medium") return t("routes.securityCenter.priority.medium");
    if (p === "low") return t("routes.securityCenter.priority.low");
    return p;
  };

  const yesLabel = t("routes.securityCenter.yes");
  const noLabel = t("routes.securityCenter.no");
  const justNow = t("enterpriseSecurity.justNow");

  return (
    <>
      <AppTopbar
        title={t("routes.securityCenter.title")}
        subtitle={t("routes.securityCenter.subtitle")}
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCcw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            {t("routes.securityCenter.refresh")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {isError && (
          <div
            role="alert"
            className="rounded-control border border-destructive/40 bg-destructive/5 p-4 text-base"
          >
            {t("routes.securityCenter.loadError", {
              message:
                error instanceof Error ? error.message : t("routes.securityCenter.unknownError"),
            })}
          </div>
        )}
        <UnavailableSignalsBanner signals={data?.unavailable} />

        {/* Hero: Security Score */}
        <Card className={`relative overflow-hidden border-border/60`}>
          <div className={`absolute inset-0 bg-gradient-to-br ${gradient} pointer-events-none`} />
          <CardContent className="relative p-6 md:p-8 grid md:grid-cols-3 gap-6 items-center">
            <div className="flex flex-col items-center justify-center">
              <div className="relative w-40 h-40">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    strokeWidth="8"
                    className="stroke-muted/40"
                    fill="none"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={`${(score / 100) * 264} 264`}
                    className={
                      posture === "strong"
                        ? "stroke-emerald-500"
                        : posture === "fair"
                          ? "stroke-amber-500"
                          : "stroke-destructive"
                    }
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-4xl font-bold ">{isLoading ? "--" : score}</div>
                  <div className="text-xs text-muted-foreground ">
                    {t("routes.securityCenter.scoreLabel")}
                  </div>
                </div>
              </div>
              <Badge
                className="mt-3"
                variant={
                  posture === "strong"
                    ? "default"
                    : posture === "fair"
                      ? "secondary"
                      : "destructive"
                }
              >
                {posture === "strong" ? (
                  <ShieldCheck className="h-3 w-3 " />
                ) : (
                  <ShieldAlert className="h-3 w-3 " />
                )}
                {postureLabel(posture)}
              </Badge>
            </div>
            <div className="md:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatTile
                icon={AlertTriangle}
                label={t("routes.securityCenter.kpis.failedLogins24h")}
                value={m?.failed_logins_24h}
                tone="warn"
              />
              <StatTile
                icon={Activity}
                label={t("routes.securityCenter.kpis.suspiciousEvents24h")}
                value={m?.suspicious_events_24h}
                tone="warn"
              />
              <StatTile
                icon={Lock}
                label={t("routes.securityCenter.kpis.lockedAccounts")}
                value={m?.locked_accounts}
                tone="danger"
              />
              <StatTile
                icon={Fingerprint}
                label={t("routes.securityCenter.kpis.activeSessions")}
                value={m?.active_sessions}
              />
              <StatTile
                icon={Globe}
                label={t("routes.securityCenter.kpis.loginIps7d")}
                value={m?.unique_login_ips_7d}
              />
              <StatTile
                icon={MapPin}
                label={t("routes.securityCenter.kpis.countries7d")}
                value={m?.unique_countries_7d}
              />
              <StatTile
                icon={Smartphone}
                label={t("routes.securityCenter.kpis.devices7d")}
                value={m?.unique_devices_7d}
              />
              <StatTile
                icon={ScrollText}
                label={t("routes.securityCenter.kpis.auditEvents24h")}
                value={m?.audit_events_24h}
              />
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="threats" className="space-y-4">
          <TabsList>
            <TabsTrigger value="threats">{t("routes.securityCenter.tabs.threats")}</TabsTrigger>
            <TabsTrigger value="access">{t("routes.securityCenter.tabs.access")}</TabsTrigger>
            <TabsTrigger value="api">{t("routes.securityCenter.tabs.api")}</TabsTrigger>
            <TabsTrigger value="alerts">{t("routes.securityCenter.tabs.alerts")}</TabsTrigger>
            <TabsTrigger value="recommendations">
              {t("routes.securityCenter.tabs.recommendations")}
            </TabsTrigger>
            <TabsTrigger value="timeline">{t("routes.securityCenter.tabs.timeline")}</TabsTrigger>
          </TabsList>

          <TabsContent value="threats" className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Zap className="h-4 w-4 text-amber-500" />{" "}
                  {t("routes.securityCenter.threats.bruteForceTitle")}
                </CardTitle>
                <CardDescription>
                  {t("routes.securityCenter.threats.bruteForceDesc")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <IpList
                  rows={data?.threat.brute_force_ips ?? []}
                  valueKey="attempts"
                  valueLabel={t("routes.securityCenter.threats.attempts")}
                  empty={t("routes.securityCenter.threats.bruteForceEmpty")}
                  language={i18n.language}
                  justNow={justNow}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="h-4 w-4 text-destructive" />{" "}
                  {t("routes.securityCenter.threats.suspiciousTitle")}
                </CardTitle>
                <CardDescription>
                  {t("routes.securityCenter.threats.suspiciousDesc")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <IpList
                  rows={data?.threat.suspicious_ips ?? []}
                  valueKey="events"
                  valueLabel={t("routes.securityCenter.threats.events")}
                  empty={t("routes.securityCenter.threats.suspiciousEmpty")}
                  language={i18n.language}
                  justNow={justNow}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Globe className="h-4 w-4" /> {t("routes.securityCenter.threats.geoTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Distribution
                  rows={data?.threat.geo_distribution ?? []}
                  labelKey="location"
                  valueKey="logins"
                  empty={t("routes.securityCenter.threats.geoEmpty")}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Smartphone className="h-4 w-4" />{" "}
                  {t("routes.securityCenter.threats.deviceTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Distribution
                  rows={data?.threat.devices ?? []}
                  labelKey="device"
                  valueKey="logins"
                  empty={t("routes.securityCenter.threats.deviceEmpty")}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="access" className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <KeyRound className="h-4 w-4" />{" "}
                  {t("routes.securityCenter.access.passwordPolicyTitle")}
                </CardTitle>
                <CardDescription>
                  {data?.password_policy.configured
                    ? t("routes.securityCenter.access.active")
                    : t("routes.securityCenter.access.notConfigured")}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-base space-y-2">
                <Row
                  k={t("routes.securityCenter.access.minLength")}
                  v={data?.password_policy.min_length ?? "—"}
                />
                <Row
                  k={t("routes.securityCenter.access.requireUppercase")}
                  v={boolTxt(data?.password_policy.require_uppercase, yesLabel, noLabel)}
                />
                <Row
                  k={t("routes.securityCenter.access.requireNumber")}
                  v={boolTxt(data?.password_policy.require_number, yesLabel, noLabel)}
                />
                <Row
                  k={t("routes.securityCenter.access.requireSymbol")}
                  v={boolTxt(data?.password_policy.require_symbol, yesLabel, noLabel)}
                />
                <Row
                  k={t("routes.securityCenter.access.maxAgeDays")}
                  v={data?.password_policy.max_age_days ?? "—"}
                />
                <Row
                  k={t("routes.securityCenter.access.lockoutThreshold")}
                  v={data?.password_policy.lockout_threshold ?? "—"}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4" />{" "}
                  {t("routes.securityCenter.access.accountProtectionTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base space-y-2">
                <Row
                  k={t("routes.securityCenter.kpis.lockedAccounts")}
                  v={m?.locked_accounts ?? 0}
                />
                <Row
                  k={t("routes.securityCenter.kpis.failedLogins24h")}
                  v={m?.failed_logins_24h ?? 0}
                />
                <Row
                  k={t("routes.securityCenter.access.failedLogins7d")}
                  v={m?.failed_logins_7d ?? 0}
                />
                <Row
                  k={t("routes.securityCenter.access.successfulLogins24h")}
                  v={m?.successful_logins_24h ?? 0}
                />
                <Row
                  k={t("routes.securityCenter.access.ipAllowlistRules")}
                  v={m?.ip_allowlist_rules ?? 0}
                />
                <Row
                  k={t("routes.securityCenter.kpis.activeSessions")}
                  v={m?.active_sessions ?? 0}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="api" className="grid md:grid-cols-3 gap-4">
            <MiniKpi
              icon={Server}
              label={t("routes.securityCenter.api.rateLimitHits24h")}
              value={m?.rate_limit_hits_24h}
            />
            <MiniKpi
              icon={Sparkles}
              label={t("routes.securityCenter.api.apiErrors24h")}
              value={m?.api_errors_24h}
              tone="warn"
            />
            <MiniKpi
              icon={Webhook}
              label={t("routes.securityCenter.api.webhookFailures24h")}
              value={m?.webhook_failures_24h}
              tone="warn"
            />
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />{" "}
                  {t("routes.securityCenter.api.surfaceHealthTitle")}
                </CardTitle>
                <CardDescription>
                  {t("routes.securityCenter.api.surfaceHealthDesc")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-base">
                <Bar
                  label={t("routes.securityCenter.api.apiErrorRate")}
                  value={Math.min(100, (m?.api_errors_24h ?? 0) / 10)}
                />
                <Bar
                  label={t("routes.securityCenter.api.webhookFailureRate")}
                  value={Math.min(100, (m?.webhook_failures_24h ?? 0) * 5)}
                />
                <Bar
                  label={t("routes.securityCenter.api.rateLimitPressure")}
                  value={Math.min(100, (m?.rate_limit_hits_24h ?? 0) / 20)}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="alerts">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />{" "}
                  {t("routes.securityCenter.alerts.title")}
                </CardTitle>
                <CardDescription>{t("routes.securityCenter.alerts.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                {(data?.alerts?.length ?? 0) === 0 ? (
                  <p className="text-base text-muted-foreground py-8 text-center">
                    {t("routes.securityCenter.alerts.empty")}
                  </p>
                ) : (
                  <ScrollArea className="h-[420px] pr-2">
                    <ul className="space-y-2">
                      {data!.alerts.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-start gap-3 p-3 rounded-control border bg-card/50 hover:bg-card transition-colors"
                        >
                          <div className="pt-0.5">
                            <SeverityBadge s={a.severity} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium">{a.title}</span>
                              <Badge variant="secondary" className="text-xs">
                                {a.category}
                              </Badge>
                            </div>
                            <p className="text-base text-muted-foreground">{a.detail}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {formatRelativeTime(a.timestamp, i18n.language, justNow)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="recommendations">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />{" "}
                  {t("routes.securityCenter.recommendations.title")}
                </CardTitle>
                <CardDescription>
                  {t("routes.securityCenter.recommendations.description")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {(data?.recommendations?.length ?? 0) === 0 ? (
                  <p className="text-base text-muted-foreground py-8 text-center">
                    {t("routes.securityCenter.recommendations.empty")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data!.recommendations.map((r) => (
                      <li key={r.id} className="p-3 rounded-control border bg-card/50">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant={
                              r.priority === "high"
                                ? "destructive"
                                : r.priority === "medium"
                                  ? "secondary"
                                  : "outline"
                            }
                          >
                            {priorityLabel(r.priority)}
                          </Badge>
                          <span className="font-medium">{r.title}</span>
                          {r.owasp && (
                            <Badge variant="outline" className="text-xs">
                              {r.owasp}
                            </Badge>
                          )}
                        </div>
                        <p className="text-base text-muted-foreground mt-1">{r.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="timeline">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ScrollText className="h-4 w-4" /> {t("routes.securityCenter.timeline.title")}
                </CardTitle>
                <CardDescription>{t("routes.securityCenter.timeline.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                {(data?.timeline?.length ?? 0) === 0 ? (
                  <p className="text-base text-muted-foreground py-8 text-center">
                    {t("routes.securityCenter.timeline.empty")}
                  </p>
                ) : (
                  <ScrollArea className="h-[500px] pr-2">
                    <ol className="relative border-l border-border/60 ml-2 space-y-4">
                      {data!.timeline.map((item) => (
                        <li key={`${item.source}-${item.id}`} className="ml-4">
                          <span
                            className={`absolute -left-1.5 w-3 h-3 rounded-full border-2 border-background ${
                              item.severity === "critical" || item.severity === "high"
                                ? "bg-destructive"
                                : item.severity === "medium"
                                  ? "bg-amber-500"
                                  : "bg-primary"
                            }`}
                          />
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-base">{item.action}</span>
                            <Badge variant="outline" className="text-xs">
                              {item.source}
                            </Badge>
                            <SeverityBadge s={item.severity} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatRelativeTime(item.timestamp, i18n.language, justNow)}
                            {item.ip ? ` • ${item.ip}` : ""}
                            {item.actor
                              ? ` • ${t("routes.securityCenter.timeline.actorPrefix", { id: item.actor.slice(0, 8) })}`
                              : ""}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function boolTxt(v: boolean | null | undefined, yesLabel: string, noLabel: string) {
  if (v === null || v === undefined) return "—";
  return v ? yesLabel : noLabel;
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium ">{v}</span>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  value: number | undefined;
  tone?: "warn" | "danger";
}) {
  const color =
    tone === "danger" && (value ?? 0) > 0
      ? "text-destructive"
      : tone === "warn" && (value ?? 0) > 0
        ? "text-amber-500"
        : "text-foreground";
  return (
    <div className="p-3 rounded-control border bg-card/70 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className={`text-2xl font-semibold  mt-1 ${color}`}>{value ?? "--"}</div>
    </div>
  );
}

function MiniKpi({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  value: number | undefined;
  tone?: "warn";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-base text-muted-foreground">
          <Icon className="h-4 w-4" /> {label}
        </div>
        <div
          className={`text-3xl font-semibold  mt-1 ${tone === "warn" && (value ?? 0) > 0 ? "text-amber-500" : ""}`}
        >
          {value ?? "--"}
        </div>
      </CardContent>
    </Card>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className="">{Math.round(value)}%</span>
      </div>
      <Progress value={value} />
    </div>
  );
}

function IpList({
  rows,
  valueKey,
  valueLabel,
  empty,
  language,
  justNow,
}: {
  rows: Array<{ ip: string; last_seen: string; [key: string]: string | number }>;
  valueKey: string;
  valueLabel: string;
  empty: string;
  language: string;
  justNow: string;
}) {
  if (rows.length === 0)
    return <p className="text-base text-muted-foreground py-6 text-center">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li
          key={r.ip}
          className="flex items-center justify-between gap-2 p-2 rounded-control border bg-card/50 text-base"
        >
          <span className="font-mono">{r.ip}</span>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{formatRelativeTime(r.last_seen, language, justNow)}</span>
            <Badge variant="secondary" className="">
              {r[valueKey]} {valueLabel}
            </Badge>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Distribution({
  rows,
  labelKey,
  valueKey,
  empty,
}: {
  rows: Array<Record<string, string | number>>;
  labelKey: string;
  valueKey: string;
  empty: string;
}) {
  if (rows.length === 0)
    return <p className="text-base text-muted-foreground py-6 text-center">{empty}</p>;
  const max = Math.max(...rows.map((r) => Number(r[valueKey])));
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={i} className="space-y-1">
          <div className="flex items-center justify-between text-base">
            <span className="truncate">{r[labelKey]}</span>
            <span className=" text-muted-foreground">{r[valueKey]}</span>
          </div>
          <Progress value={max > 0 ? (Number(r[valueKey]) / max) * 100 : 0} />
        </li>
      ))}
    </ul>
  );
}

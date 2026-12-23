import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  Shield,
  KeyRound,
  Smartphone,
  Globe,
  History,
  AlertTriangle,
  MailCheck,
  Bell,
  Copy,
  Check,
  X,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";

import { useMyProfile, useMySessions, useRevokeSession } from "@/hooks/use-profile";
import { useActiveOrganization } from "@/hooks/use-organization";
import {
  useLoginHistory,
  usePersonalAccessTokens,
  useCreatePAT,
  useRevokePAT,
  useDeletePAT,
  useMy2FA,
  useMyLockout,
  usePasswordPolicy,
  useSavePasswordPolicy,
  useRevokeOtherSessions,
} from "@/hooks/use-security";
import { supabase } from "@/integrations/supabase/client";
import { EnterpriseSecurityPanel } from "@/components/app/security/enterprise-security-panel";
import { PasswordChangeCard } from "@/components/app/security/password-change-card";
import { TwoFactorAuthCard } from "@/components/app/security/two-factor-controls";
import { AppTopbar } from "@/components/app/app-topbar";
import { ProPagination } from "@/components/ui/pro-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";

export const Route = createFileRoute("/_authenticated/security")({
  component: SecurityPage,
});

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

function SecurityPage() {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <>
      <AppTopbar
        title={t("settings:securityCenter.title")}
        subtitle={t("settings:securityCenter.subtitle")}
      />
      <main className="container mx-auto max-w-6xl p-6 space-y-6">
        <OverviewCards />

        <Tabs defaultValue="account" className="space-y-4">
          <TabsList>
            <TabsTrigger value="account">{t("settings:securityCenter.tabs.account")}</TabsTrigger>
            <TabsTrigger value="sessions">{t("settings:securityCenter.tabs.sessions")}</TabsTrigger>
            <TabsTrigger value="activity">{t("settings:securityCenter.tabs.activity")}</TabsTrigger>
            <TabsTrigger value="tokens">{t("settings:securityCenter.tabs.tokens")}</TabsTrigger>
            <TabsTrigger value="notifications">
              {t("settings:securityCenter.tabs.alerts")}
            </TabsTrigger>
            <TabsTrigger value="policy">{t("settings:securityCenter.tabs.policy")}</TabsTrigger>
            <TabsTrigger value="enterprise">
              {t("settings:securityCenter.tabs.enterprise")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="account" className="space-y-4">
            <TwoFactorAuthCard mode="center" />
            <EmailVerificationCard />
            <PasswordChangeCard layout="grid" />
            <LockoutCard />
          </TabsContent>
          <TabsContent value="sessions">
            <SessionsCard />
          </TabsContent>
          <TabsContent value="activity">
            <ActivityCard />
          </TabsContent>
          <TabsContent value="tokens">
            <TokensCard />
          </TabsContent>
          <TabsContent value="notifications">
            <NotificationsCard />
          </TabsContent>
          <TabsContent value="policy">
            <PolicyCard />
          </TabsContent>
          <TabsContent value="enterprise">
            <EnterpriseSecurityPanel />
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

/* --- Overview --- */
function OverviewCards() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: twoFa } = useMy2FA();
  const { data: sessions } = useMySessions();
  const { data: history } = useLoginHistory(50);
  const { data: profile } = useMyProfile();
  const activeSessions = (sessions ?? []).filter((s) => !s.revoked_at).length;
  const failedRecent = (history ?? []).filter(
    (h) => h.event === "failed" && Date.now() - new Date(h.created_at).getTime() < 30 * 86400_000,
  ).length;

  const score = useMemo(() => {
    let s = 0;
    if (twoFa?.enabled) s += 40;
    if (profile?.email) s += 20;
    if (activeSessions <= 3) s += 20;
    if (failedRecent === 0) s += 20;
    return s;
  }, [twoFa, profile, activeSessions, failedRecent]);

  return (
    <div className="grid gap-4 md:grid-cols-4">
      <MetricCard
        label={t("settings:securityCenter.overview.securityScore")}
        value={`${score}/100`}
        icon={Shield}
        tone={score >= 80 ? "good" : score >= 40 ? "warn" : "bad"}
      />
      <MetricCard
        label={t("settings:securityCenter.overview.twoFactorAuth")}
        value={
          twoFa?.enabled
            ? t("settings:securityCenter.overview.on")
            : t("settings:securityCenter.overview.off")
        }
        icon={Smartphone}
        tone={twoFa?.enabled ? "good" : "warn"}
      />
      <MetricCard
        label={t("settings:securityCenter.overview.activeSessions")}
        value={activeSessions}
        icon={Globe}
        tone="neutral"
      />
      <MetricCard
        label={t("settings:securityCenter.overview.failedLogins30d")}
        value={failedRecent}
        icon={AlertTriangle}
        tone={failedRecent === 0 ? "good" : "warn"}
      />
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  icon: typeof Shield;
  tone: "good" | "warn" | "bad" | "neutral";
}) {
  const cls = {
    good: "text-emerald-600 dark:text-emerald-400",
    warn: "text-amber-600 dark:text-amber-400",
    bad: "text-destructive",
    neutral: "text-primary",
  }[tone];
  return (
    <Card>
      <CardContent className="p-4 flex items-start justify-between">
        <div>
          <p className="uppercase text-[11px] text-muted-foreground">{label}</p>
          <p className={`text-2xl font-semibold ${cls}`}>{value}</p>
        </div>
        <Icon className={`h-5 w-5 ${cls}`} />
      </CardContent>
    </Card>
  );
}

/* --- Email verification --- */
function EmailVerificationCard() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: profile } = useMyProfile();
  const [sending, setSending] = useState(false);
  const email = profile?.email ?? "";

  const resend = async () => {
    if (!email) return;
    setSending(true);
    const { error } = await supabase.auth.resend({ type: "signup", email });
    setSending(false);
    if (error) toast.error(error.message);
    else toast.success(t("settings:securityCenter.emailVerification.sentToast"));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MailCheck className="h-5 w-5" /> {t("settings:securityCenter.emailVerification.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="font-medium">
            {email || t("settings:securityCenter.emailVerification.noEmail")}
          </p>
          <p className="text-base text-muted-foreground">
            {t("settings:securityCenter.emailVerification.description")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="default" className="gap-1">
            <Check className="h-3 w-3" /> {t("settings:securityCenter.emailVerification.verified")}
          </Badge>
          <Button variant="outline" onClick={resend} disabled={sending || !email}>
            {t("settings:securityCenter.emailVerification.resend")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* --- Lockout --- */
function LockoutCard() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: lockout } = useMyLockout();
  const formatZoned = useZonedDateFormatter();
  const locked = lockout?.locked_until && new Date(lockout.locked_until) > new Date();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" /> {t("settings:securityCenter.lockout.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="text-base">
            {t("settings:securityCenter.lockout.failedAttemptsLabel")}{" "}
            <span className="text-base font-semibold">{lockout?.failed_attempts ?? 0}</span>
          </p>
          {locked && lockout?.locked_until && (
            <p className="text-base text-destructive">
              {t("settings:securityCenter.lockout.lockedUntil", {
                time: formatZoned(new Date(lockout.locked_until), {
                  dateStyle: "short",
                  timeStyle: "medium",
                }),
              })}
            </p>
          )}
          {!locked && (
            <p className="text-base text-muted-foreground">
              {t("settings:securityCenter.lockout.goodStanding")}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* --- Sessions & devices --- */
function SessionsCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const { data: sessions } = useMySessions();
  const revoke = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();
  const pagination = useClientPagination(sessions ?? []);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between border-b">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" /> {t("settings:securityCenter.sessions.title")}
          </CardTitle>
          <CardDescription>{t("settings:securityCenter.sessions.description")}</CardDescription>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            const n = await revokeOthers.mutateAsync(undefined);
            toast.success(t("settings:securityCenter.sessions.revokedToast", { count: n }));
          }}
        >
          {t("settings:securityCenter.sessions.signOutOthers")}
        </Button>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("settings:securityCenter.sessions.columns.device")}</TableHead>
              <TableHead>{t("settings:securityCenter.sessions.columns.ip")}</TableHead>
              <TableHead>{t("settings:securityCenter.sessions.columns.lastActive")}</TableHead>
              <TableHead>{t("settings:securityCenter.sessions.columns.status")}</TableHead>
              <TableHead className="w-16" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="font-medium">
                    {s.device ?? t("settings:securityCenter.sessions.unknownDevice")}
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-[280px]">
                    {s.user_agent}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">{s.ip_address ?? "—"}</TableCell>
                <TableCell className="text-base">{formatRelative(s.last_seen_at, lang)}</TableCell>
                <TableCell>
                  {s.revoked_at ? (
                    <Badge variant="secondary">
                      {t("settings:securityCenter.statuses.revoked")}
                    </Badge>
                  ) : (
                    <Badge variant="default" className="gap-1">
                      <Check className="h-3 w-3" /> {t("settings:securityCenter.statuses.active")}
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  {!s.revoked_at && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={revoke.isPending && revoke.variables === s.id}
                      onClick={() => revoke.mutate(s.id)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {pagination.total === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                  {t("settings:securityCenter.sessions.empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {pagination.total > 0 && (
          <div className="mt-4 border-t border-[var(--hairline)] pt-4 px-4">
            <ProPagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              total={pagination.total}
              pageSizes={[10, 25, 50, 100]}
              itemLabel={t("settings:securityCenter.sessions.itemLabel")}
              onPage={pagination.onPage}
              onPageSize={pagination.onPageSize}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* --- Login activity --- */
function ActivityCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const { data: history } = useLoginHistory(200);
  const ips = useMemo(() => {
    const seen = new Map<string, { count: number; last: string }>();
    (history ?? []).forEach((h) => {
      if (!h.ip_address) return;
      const cur = seen.get(h.ip_address);
      if (cur) {
        cur.count++;
        if (h.created_at > cur.last) cur.last = h.created_at;
      } else seen.set(h.ip_address, { count: 1, last: h.created_at });
    });
    return Array.from(seen.entries()).map(([ip, v]) => ({ ip, ...v }));
  }, [history]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" /> {t("settings:securityCenter.activity.historyTitle")}
          </CardTitle>
          <CardDescription>{t("settings:securityCenter.activity.historyDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:securityCenter.activity.columns.when")}</TableHead>
                <TableHead>{t("settings:securityCenter.activity.columns.event")}</TableHead>
                <TableHead>{t("settings:securityCenter.sessions.columns.ip")}</TableHead>
                <TableHead>{t("settings:securityCenter.sessions.columns.device")}</TableHead>
                <TableHead>{t("settings:securityCenter.activity.columns.notes")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(history ?? []).map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="text-base whitespace-nowrap">
                    {formatRelative(h.created_at, lang)}
                  </TableCell>
                  <TableCell>
                    <EventBadge event={h.event} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">{h.ip_address ?? "—"}</TableCell>
                  <TableCell className="text-base">
                    {h.device ?? h.user_agent?.slice(0, 40) ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {h.failure_reason ?? ""}
                  </TableCell>
                </TableRow>
              ))}
              {(history ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    {t("settings:securityCenter.activity.emptyHistory")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>{t("settings:securityCenter.activity.ipTitle")}</CardTitle>
          <CardDescription>{t("settings:securityCenter.activity.ipDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:securityCenter.sessions.columns.ip")}</TableHead>
                <TableHead>{t("settings:securityCenter.activity.columns.events")}</TableHead>
                <TableHead>{t("settings:securityCenter.activity.columns.lastSeen")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ips.map((r) => (
                <TableRow key={r.ip}>
                  <TableCell className="font-mono">{r.ip}</TableCell>
                  <TableCell>{r.count}</TableCell>
                  <TableCell>{formatRelative(r.last, lang)}</TableCell>
                </TableRow>
              ))}
              {ips.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground py-6">
                    {t("settings:securityCenter.activity.emptyIp")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function EventBadge({ event }: { event: string }) {
  const { t } = useTranslation(["settings", "common"]);
  const variantMap: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    success: "default",
    failed: "destructive",
    logout: "secondary",
    locked: "destructive",
    password_reset: "outline",
    mfa_challenge: "outline",
    mfa_success: "default",
    mfa_failed: "destructive",
  };
  function eventLabel(ev: string): string {
    switch (ev) {
      case "success":
        return t("settings:securityCenter.events.success");
      case "failed":
        return t("settings:securityCenter.events.failed");
      case "logout":
        return t("settings:securityCenter.events.logout");
      case "locked":
        return t("settings:securityCenter.events.locked");
      case "password_reset":
        return t("settings:securityCenter.events.passwordReset");
      case "mfa_challenge":
        return t("settings:securityCenter.events.mfaChallenge");
      case "mfa_success":
        return t("settings:securityCenter.events.mfaSuccess");
      case "mfa_failed":
        return t("settings:securityCenter.events.mfaFailed");
      default:
        return ev;
    }
  }
  return <Badge variant={variantMap[event] ?? "outline"}>{eventLabel(event)}</Badge>;
}

/* --- Tokens --- */
function TokensCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const { data: tokens } = usePersonalAccessTokens();
  const formatZoned = useZonedDateFormatter();
  const create = useCreatePAT();
  const revoke = useRevokePAT();
  const del = useDeletePAT();
  const [name, setName] = useState("");
  const [days, setDays] = useState<number | "">(90);
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const submit = async () => {
    if (!name.trim()) return toast.error(t("settings:securityCenter.tokens.nameRequiredToast"));
    const r = await create.mutateAsync({
      name: name.trim(),
      scopes,
      expiresInDays: days === "" ? null : Number(days),
    });
    setNewToken(r.token);
    setName("");
  };

  const toggleScope = (s: string) => {
    setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  };

  function scopeLabel(scope: string): string {
    switch (scope) {
      case "read":
        return t("settings:securityCenter.tokens.scopes.read");
      case "write":
        return t("settings:securityCenter.tokens.scopes.write");
      case "delete":
        return t("settings:securityCenter.tokens.scopes.delete");
      case "admin":
        return t("settings:securityCenter.tokens.scopes.admin");
      default:
        return scope;
    }
  }

  function tokenStatusLabel(status: "active" | "revoked" | "expired"): string {
    switch (status) {
      case "active":
        return t("settings:securityCenter.statuses.active");
      case "revoked":
        return t("settings:securityCenter.statuses.revoked");
      case "expired":
        return t("settings:securityCenter.statuses.expired");
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between border-b">
        <div>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> {t("settings:securityCenter.tokens.title")}
          </CardTitle>
          <CardDescription>{t("settings:securityCenter.tokens.description")}</CardDescription>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setNewToken(null);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" /> {t("settings:securityCenter.tokens.newButton")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:securityCenter.tokens.createTitle")}</DialogTitle>
            </DialogHeader>
            {newToken ? (
              <Alert>
                <AlertTitle>{t("settings:securityCenter.tokens.copyNowTitle")}</AlertTitle>
                <AlertDescription>
                  {t("settings:securityCenter.tokens.copyNowDesc")}
                  <div className="mt-3 flex items-center gap-2 rounded border bg-background p-2">
                    <code className="text-xs break-all flex-1">{newToken}</code>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        navigator.clipboard.writeText(newToken);
                        toast.success(t("common:actions.copied"));
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-3">
                <div>
                  <Label>{t("settings:securityCenter.tokens.tokenNameLabel")}</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("settings:securityCenter.tokens.namePlaceholder")}
                  />
                </div>
                <div>
                  <Label>{t("settings:securityCenter.tokens.expiresInLabel")}</Label>
                  <Input
                    type="number"
                    value={days}
                    onChange={(e) => setDays(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                </div>
                <div>
                  <Label>{t("settings:securityCenter.tokens.scopesLabel")}</Label>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {["read", "write", "delete", "admin"].map((s) => (
                      <Button
                        key={s}
                        type="button"
                        size="sm"
                        variant={scopes.includes(s) ? "default" : "outline"}
                        onClick={() => toggleScope(s)}
                      >
                        {scopeLabel(s)}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              {newToken ? (
                <Button
                  onClick={() => {
                    setNewToken(null);
                    setOpen(false);
                  }}
                >
                  {t("settings:securityCenter.tokens.done")}
                </Button>
              ) : (
                <Button onClick={submit} disabled={create.isPending}>
                  {t("settings:securityCenter.tokens.createAction")}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("settings:securityCenter.tokens.columns.name")}</TableHead>
              <TableHead>{t("settings:securityCenter.tokens.columns.prefix")}</TableHead>
              <TableHead>{t("settings:securityCenter.tokens.columns.scopes")}</TableHead>
              <TableHead>{t("settings:securityCenter.tokens.columns.lastUsed")}</TableHead>
              <TableHead>{t("settings:securityCenter.tokens.columns.expires")}</TableHead>
              <TableHead>{t("settings:securityCenter.sessions.columns.status")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {(tokens ?? []).map((tok) => {
              const expired = tok.expires_at && new Date(tok.expires_at) < new Date();
              const status = tok.revoked_at ? "revoked" : expired ? "expired" : "active";
              return (
                <TableRow key={tok.id}>
                  <TableCell className="font-medium">{tok.name}</TableCell>
                  <TableCell className="font-mono text-xs">{tok.prefix}</TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap">
                      {tok.scopes.map((s) => (
                        <Badge key={s} variant="outline">
                          {scopeLabel(s)}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-base">
                    {tok.last_used_at
                      ? formatRelative(tok.last_used_at, lang)
                      : t("settings:securityCenter.tokens.never")}
                  </TableCell>
                  <TableCell className="text-base">
                    {tok.expires_at
                      ? formatZoned(new Date(tok.expires_at), { dateStyle: "short" })
                      : t("settings:securityCenter.tokens.never")}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        status === "active"
                          ? "default"
                          : status === "revoked"
                            ? "secondary"
                            : "destructive"
                      }
                    >
                      {tokenStatusLabel(status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {status === "active" ? (
                      <Button size="sm" variant="ghost" onClick={() => revoke.mutate(tok.id)}>
                        {t("settings:securityCenter.tokens.revoke")}
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => del.mutate(tok.id)}>
                        {t("common:actions.delete")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {(tokens ?? []).length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  {t("settings:securityCenter.tokens.empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* --- Notifications --- */
function NotificationsCard() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: profile } = useMyProfile();
  const prefs = profile?.notification_preferences;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" /> {t("settings:securityCenter.notifications.title")}
        </CardTitle>
        <CardDescription>{t("settings:securityCenter.notifications.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {[
          { key: "new_signin", label: t("settings:securityCenter.notifications.items.newSignin") },
          {
            key: "failed_signin",
            label: t("settings:securityCenter.notifications.items.failedSignin"),
          },
          {
            key: "password_changed",
            label: t("settings:securityCenter.notifications.items.passwordChanged"),
          },
          {
            key: "2fa_changed",
            label: t("settings:securityCenter.notifications.items.twoFaChanged"),
          },
          {
            key: "token_created",
            label: t("settings:securityCenter.notifications.items.tokenCreated"),
          },
          {
            key: "recovery_used",
            label: t("settings:securityCenter.notifications.items.recoveryUsed"),
          },
        ].map((row) => (
          <div
            key={row.key}
            className="flex items-center justify-between rounded-control border px-3 py-2"
          >
            <span className="text-base">{row.label}</span>
            <Switch defaultChecked={prefs?.email_security ?? true} />
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          <Trans
            t={t}
            i18nKey="settings:securityCenter.notifications.manageChannels"
            components={{ link: <a href="/profile" className="underline" /> }}
          />
        </p>
      </CardContent>
    </Card>
  );
}

/* --- Password policy (org-level) --- */
function PolicyCard() {
  const { t } = useTranslation(["settings", "common"]);
  const { active } = useActiveOrganization();
  const orgId = active?.id;
  const { data: policy } = usePasswordPolicy(orgId);
  const save = useSavePasswordPolicy();
  const [draft, setDraft] = useState<Partial<import("@/hooks/use-security").PasswordPolicy>>({});
  const val = { ...defaultsPolicy(orgId), ...policy, ...draft };

  const submit = async () => {
    if (!orgId) return;
    await save.mutateAsync({ ...val, organization_id: orgId });
    toast.success(t("settings:securityCenter.policy.savedToast"));
    setDraft({});
  };

  if (!orgId)
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          {t("settings:securityCenter.policy.selectOrg")}
        </CardContent>
      </Card>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" /> {t("settings:securityCenter.policy.title")}
        </CardTitle>
        <CardDescription>{t("settings:securityCenter.policy.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-3">
          <h3 className="font-semibold text-base">
            {t("settings:securityCenter.policy.passwordRequirements")}
          </h3>
          <div>
            <Label>
              {t("settings:securityCenter.policy.minLength", { count: val.min_length })}
            </Label>
            <Slider
              min={8}
              max={64}
              step={1}
              value={[val.min_length ?? 12]}
              onValueChange={(v) => setDraft((d) => ({ ...d, min_length: v[0] }))}
            />
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            <SwitchRow
              label={t("settings:securityCenter.policy.requireUppercase")}
              value={!!val.require_uppercase}
              onChange={(v) => setDraft((d) => ({ ...d, require_uppercase: v }))}
            />
            <SwitchRow
              label={t("settings:securityCenter.policy.requireLowercase")}
              value={!!val.require_lowercase}
              onChange={(v) => setDraft((d) => ({ ...d, require_lowercase: v }))}
            />
            <SwitchRow
              label={t("settings:securityCenter.policy.requireNumber")}
              value={!!val.require_number}
              onChange={(v) => setDraft((d) => ({ ...d, require_number: v }))}
            />
            <SwitchRow
              label={t("settings:securityCenter.policy.requireSymbol")}
              value={!!val.require_symbol}
              onChange={(v) => setDraft((d) => ({ ...d, require_symbol: v }))}
            />
            <SwitchRow
              label={t("settings:securityCenter.policy.disallowCommon")}
              value={!!val.disallow_common}
              onChange={(v) => setDraft((d) => ({ ...d, disallow_common: v }))}
            />
            <SwitchRow
              label={t("settings:securityCenter.policy.require2fa")}
              value={!!val.require_2fa}
              onChange={(v) => setDraft((d) => ({ ...d, require_2fa: v }))}
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <NumberRow
              label={t("settings:securityCenter.policy.rotationDays")}
              value={val.rotation_days ?? 90}
              onChange={(v) => setDraft((d) => ({ ...d, rotation_days: v }))}
            />
            <NumberRow
              label={t("settings:securityCenter.policy.historyCount")}
              value={val.history_count ?? 5}
              onChange={(v) => setDraft((d) => ({ ...d, history_count: v }))}
            />
          </div>
        </section>

        <Separator />

        <section className="space-y-3">
          <h3 className="font-semibold text-base">
            {t("settings:securityCenter.policy.accountLockout")}
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <NumberRow
              label={t("settings:securityCenter.policy.maxFailedAttempts")}
              value={val.max_failed_attempts ?? 5}
              onChange={(v) => setDraft((d) => ({ ...d, max_failed_attempts: v }))}
            />
            <NumberRow
              label={t("settings:securityCenter.policy.lockoutDuration")}
              value={val.lockout_minutes ?? 15}
              onChange={(v) => setDraft((d) => ({ ...d, lockout_minutes: v }))}
            />
          </div>
        </section>

        <Separator />

        <section className="space-y-3">
          <h3 className="font-semibold text-base">
            {t("settings:securityCenter.policy.sessionLimits")}
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <NumberRow
              label={t("settings:securityCenter.policy.idleTimeout")}
              value={val.session_idle_minutes ?? 30}
              onChange={(v) => setDraft((d) => ({ ...d, session_idle_minutes: v }))}
            />
            <NumberRow
              label={t("settings:securityCenter.policy.absoluteSession")}
              value={val.session_absolute_hours ?? 168}
              onChange={(v) => setDraft((d) => ({ ...d, session_absolute_hours: v }))}
            />
          </div>
        </section>

        <div className="flex justify-end">
          <Button onClick={submit} disabled={save.isPending}>
            {t("settings:securityCenter.policy.saveAction")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-control border px-3 py-2">
      <span className="text-base">{label}</span>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}
function NumberRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
function defaultsPolicy(orgId: string | undefined) {
  return {
    organization_id: orgId ?? "",
    min_length: 12,
    require_uppercase: true,
    require_lowercase: true,
    require_number: true,
    require_symbol: true,
    disallow_common: true,
    rotation_days: 90,
    history_count: 5,
    max_failed_attempts: 5,
    lockout_minutes: 15,
    session_idle_minutes: 30,
    session_absolute_hours: 168,
    require_2fa: false,
  };
}

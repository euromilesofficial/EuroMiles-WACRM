import { BRAND_NAME } from "@/lib/branding/brand";
import { requireOrgRole } from "@/lib/rbac";
import { AppTopbar } from "@/components/app/app-topbar";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  getSecurityOverview,
  listIpRules,
  upsertIpRule,
  deleteIpRule,
  getCorsConfig,
  saveCorsConfig,
  listSecurityEvents,
  listAuditLogs,
  type SecurityEventRow,
  type AuditLogRow,
  rotateApiKeySecurity,
  listAbuseSignals,
} from "@/lib/api/security.functions";
import { listApiKeys } from "@/lib/developer/api-keys.functions";
import { useResolvedOrgId } from "@/hooks/use-organization";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { ProPagination } from "@/components/ui/pro-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Fingerprint,
  KeyRound,
  Globe,
  ScrollText,
  Ban,
  Plus,
  Trash2,
  RefreshCw,
  Copy,
  AlertTriangle,
  Activity,
  Gauge,
  Webhook,
} from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer/api-security")({
  beforeLoad: requireOrgRole("owner", "admin"),
  staticData: { breadcrumb: "API Security" },
  head: () => ({
    meta: [
      { title: `API Security — ${BRAND_NAME}` },
      {
        name: "description",
        content:
          "Rate limits, IP rules, signatures, CORS, audit logs, and OWASP-aligned protections for the API.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ApiSecurityPage,
});

function ApiSecurityPage() {
  const { t } = useTranslation("developer");
  const overviewFn = useServerFn(getSecurityOverview);
  const { data: overview } = useQuery({
    queryKey: ["sec-overview"],
    queryFn: () => overviewFn({}),
  });

  return (
    <>
      <AppTopbar
        title={t("apiSecurityPage.apiSecurity")}
        subtitle={t("apiSecurityPage.ipAllowlistsCorsSigningAnd")}
        actions={
          <div className="flex items-center gap-2">
            <DeveloperOrgSwitcher />
            <Badge variant="outline" className="text-xs">
              <ShieldCheck className="h-3 w-3 " /> {t("apiSecurityPage.hardened")}
            </Badge>
          </div>
        }
      />
      <div className="container mx-auto px-4 md:px-6 py-8 space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            icon={<KeyRound className="h-4 w-4" />}
            label={t("apiSecurityPage.activeKeys")}
            value={overview?.keys.active ?? 0}
            sublabel={`${overview?.keys.expiring_soon ?? 0} expiring soon`}
          />
          <MetricCard
            icon={<Globe className="h-4 w-4" />}
            label={t("apiSecurityPage.ipRules")}
            value={overview?.ip_rules.total ?? 0}
            sublabel={`${overview?.ip_rules.allow ?? 0} allow · ${overview?.ip_rules.deny ?? 0} deny`}
          />
          <MetricCard
            icon={<AlertTriangle className="h-4 w-4" />}
            label={t("apiSecurityPage.alerts7d")}
            value={overview?.alerts.total_7d ?? 0}
            sublabel={`${overview?.alerts.critical ?? 0} critical`}
            tone={(overview?.alerts.critical ?? 0) > 0 ? "destructive" : undefined}
          />
          <MetricCard
            icon={<Activity className="h-4 w-4" />}
            label={t("apiSecurityPage.rateLimitHits24h")}
            value={overview?.abuse.rate_limited ?? 0}
            sublabel={`${overview?.abuse.unique_ips ?? 0} unique IPs`}
            tone={(overview?.abuse.rate_limited ?? 0) > 0 ? "destructive" : undefined}
          />
        </div>

        <Tabs defaultValue="rate-limits" className="space-y-4">
          <TabsList>
            <TabsTrigger value="rate-limits">{t("apiSecurityPage.rateLimitsQuotas")}</TabsTrigger>
            <TabsTrigger value="ip">{t("apiSecurityPage.ipRules")}</TabsTrigger>
            <TabsTrigger value="signing">{t("apiSecurityPage.signingValidation")}</TabsTrigger>
            <TabsTrigger value="cors">{t("apiSecurityPage.corsCsrf")}</TabsTrigger>
            <TabsTrigger value="encryption">{t("apiSecurityPage.encryption")}</TabsTrigger>
            <TabsTrigger value="audit">{t("apiSecurityPage.auditAlerts")}</TabsTrigger>
            <TabsTrigger value="abuse">{t("apiSecurityPage.abuseDetection")}</TabsTrigger>
            <TabsTrigger value="keys">{t("apiSecurityPage.keyRotation")}</TabsTrigger>
          </TabsList>

          <TabsContent value="rate-limits" className="space-y-4">
            <RateLimitsPanel overview={overview} />
          </TabsContent>
          <TabsContent value="ip">
            <IpRulesPanel />
          </TabsContent>
          <TabsContent value="signing">
            <SigningPanel />
          </TabsContent>
          <TabsContent value="cors">
            <CorsPanel />
          </TabsContent>
          <TabsContent value="encryption">
            <EncryptionPanel />
          </TabsContent>
          <TabsContent value="audit">
            <AuditPanel />
          </TabsContent>
          <TabsContent value="abuse">
            <AbusePanel />
          </TabsContent>
          <TabsContent value="keys">
            <KeyRotationPanel />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

// -------- Rate limits & quotas --------

type Overview = Awaited<ReturnType<typeof getSecurityOverview>>;

function RateLimitsPanel({ overview }: { overview: Overview | undefined }) {
  const { t } = useTranslation("developer");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="h-5 w-5" /> {t("rateLimitsPanel.gatewayLimiter")}
          </CardTitle>
          <CardDescription>
            {t("rateLimitsPanel.tokenBucketPerApiKey")}{" "}
            <code className="font-mono text-xs">rate_limit_buckets</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-base">
          <Row label={t("rateLimitsPanel.defaultLimit")} value="600 req / minute" />
          <Row label={t("rateLimitsPanel.burst")} value="1200 req / minute" />
          <Row label={t("rateLimitsPanel.response")} value="429 rate_limited" />
          <Row label={t("rateLimitsPanel.headers")} value="X-RateLimit-Limit, -Remaining, -Reset" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("rateLimitsPanel.apiQuotas")}</CardTitle>
          <CardDescription>{t("rateLimitsPanel.perBillingPeriodUsageVs")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(overview?.quotas ?? []).length === 0 && (
            <p className="text-base text-muted-foreground">
              {t("rateLimitsPanel.noQuotasConfiguredForThis")}
            </p>
          )}
          {(overview?.quotas ?? []).map((q) => (
            <div key={q.meter} className="space-y-1">
              <div className="flex justify-between text-base">
                <code className="font-mono">{q.meter}</code>
                <span className="text-muted-foreground">
                  {q.used.toLocaleString()} / {q.included.toLocaleString()}
                </span>
              </div>
              <Progress value={q.pct} className={q.pct > 90 ? "[&>div]:bg-destructive" : ""} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-xs">{value}</span>
    </div>
  );
}

// -------- IP rules --------

function IpRulesPanel() {
  const { t } = useTranslation("developer");
  const list = useServerFn(listIpRules);
  const upsert = useServerFn(upsertIpRule);
  const del = useServerFn(deleteIpRule);
  const qc = useQueryClient();
  const { data: rules = [] } = useQuery({ queryKey: ["sec-ip-rules"], queryFn: () => list({}) });

  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [cidr, setCidr] = useState("");
  const [type, setType] = useState<"allow" | "deny">("allow");

  const saveMut = useMutation({
    mutationFn: () => upsert({ data: { label, cidr, applies_to: type, is_active: true } }),
    onSuccess: () => {
      toast.success(t("ipRulesPanel.toastIpRuleSaved"));
      setOpen(false);
      setLabel("");
      setCidr("");
      qc.invalidateQueries({ queryKey: ["sec-ip-rules"] });
      qc.invalidateQueries({ queryKey: ["sec-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success(t("ipRulesPanel.toastDeleted"));
      qc.invalidateQueries({ queryKey: ["sec-ip-rules"] });
      qc.invalidateQueries({ queryKey: ["sec-overview"] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{t("ipRulesPanel.ipAllowlistBlocklist")}</CardTitle>
          <CardDescription>{t("ipRulesPanel.cidrRangesCheckedBeforeEvery")}</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 " /> {t("ipRulesPanel.addRule")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("ipRulesPanel.newIpRule")}</DialogTitle>
              <DialogDescription>
                {t("ipRulesPanel.allowRulesTakePrecedenceOver")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("ipRulesPanel.label")}</Label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={t("ipRulesPanel.officeHq")}
                />
              </div>
              <div>
                <Label>{t("ipRulesPanel.cidrIp")}</Label>
                <Input
                  value={cidr}
                  onChange={(e) => setCidr(e.target.value)}
                  placeholder="203.0.113.0/24"
                />
              </div>
              <div>
                <Label>{t("ipRulesPanel.type")}</Label>
                <Select value={type} onValueChange={(v) => setType(v as "allow" | "deny")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="allow">{t("ipRulesPanel.allow")}</SelectItem>
                    <SelectItem value="deny">{t("ipRulesPanel.denyBlock")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => saveMut.mutate()}
                disabled={!label || !cidr || saveMut.isPending}
              >
                {t("ipRulesPanel.save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ipRulesPanel.label")}</TableHead>
              <TableHead>{t("ipRulesPanel.cidr")}</TableHead>
              <TableHead>{t("ipRulesPanel.type")}</TableHead>
              <TableHead>{t("ipRulesPanel.status")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-base">
                  {t("ipRulesPanel.noIpRulesRequestsFrom")}
                </TableCell>
              </TableRow>
            )}
            {rules.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.label}</TableCell>
                <TableCell>
                  <code className="font-mono text-xs">{r.cidr}</code>
                </TableCell>
                <TableCell>
                  <Badge variant={r.applies_to === "deny" ? "destructive" : "secondary"}>
                    {r.applies_to === "deny" ? (
                      <Ban className="h-3 w-3 " />
                    ) : (
                      <ShieldCheck className="h-3 w-3 " />
                    )}
                    {r.applies_to}
                  </Badge>
                </TableCell>
                <TableCell>
                  {r.is_active ? (
                    <Badge>{t("ipRulesPanel.active")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("ipRulesPanel.disabled")}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => delMut.mutate(r.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// -------- Signing --------

function SigningPanel() {
  const { t } = useTranslation("developer");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Fingerprint className="h-5 w-5" /> {t("signingPanel.requestSigning")}
          </CardTitle>
          <CardDescription>{t("signingPanel.optionalHmacSha256SignatureFor")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-base">
          <p>{t("signingPanel.attachTheseHeadersToEach")}</p>
          <CodeBlock
            text={`X-SwiftChat-Timestamp: 1731523200
X-SwiftChat-Signature: sha256=<hex>

signature = HMAC_SHA256(secret, "\${timestamp}.\${method}.\${path}.\${body}")`}
          />
          <p className="text-muted-foreground text-xs">
            {t("signingPanel.rejectedIf")} <code>{t("signingPanel.nowTimestamp")}</code>{" "}
            {t("signingPanel.text300sReplayProtectionConstantTime")}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="h-5 w-5" /> {t("signingPanel.webhookSignatureValidation")}
          </CardTitle>
          <CardDescription>{t("signingPanel.verifyInboundAndOutboundWebhooks")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-base">
          <CodeBlock
            text={`// Outbound (${BRAND_NAME} → your server)
Header: X-SwiftChat-Signature: t=<ts>,v1=<hex>

expected = HMAC_SHA256(endpoint_secret, "\${t}.\${raw_body}")
timingSafeEqual(v1, expected) === true`}
          />
          <p className="text-muted-foreground text-xs">{t("signingPanel.eachEndpointHasItsOwn")}</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("signingPanel.requestResponseValidation")}</CardTitle>
          <CardDescription>{t("signingPanel.zodSchemasEnforcedOnEvery")}</CardDescription>
        </CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4 text-base">
          <Check label={t("signingPanel.requestBodyValidatedWithStrict")} />
          <Check label={t("signingPanel.queryPathParamsTypedAnd")} />
          <Check label={t("signingPanel.responseBodySerializedThroughA")} />
          <Check label={t("signingPanel.contentTypeEnforcedApplicationJson")} />
          <Check label={t("signingPanel.maximumBodySize1Mb")} />
          <Check label={t("signingPanel.unknownFieldsRejectedMassAssignment")} />
        </CardContent>
      </Card>
    </div>
  );
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function Check({ label }: { label: string }) {
  return (
    <div className="flex items-start gap-2">
      <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
      <span>{decodeEntities(label)}</span>
    </div>
  );
}

function CodeBlock({ text }: { text: string }) {
  const { t } = useTranslation("developer");
  return (
    <div className="relative">
      <pre className="bg-muted rounded-control p-3 text-xs font-mono overflow-auto whitespace-pre-wrap break-all">
        {text}
      </pre>
      <Button
        size="iconSM"
        variant="light"
        className="absolute top-2 right-2 rounded-full"
        onClick={() => {
          navigator.clipboard.writeText(text);
          toast.success(t("codeBlock.toastCopied"));
        }}
      >
        <Copy className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

// -------- CORS --------

function CorsPanel() {
  const { t } = useTranslation("developer");
  const getFn = useServerFn(getCorsConfig);
  const saveFn = useServerFn(saveCorsConfig);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["sec-cors"], queryFn: () => getFn({}) });

  const [origins, setOrigins] = useState("");
  const [methods, setMethods] = useState("");
  const [headers, setHeaders] = useState("");
  const [credentials, setCredentials] = useState(false);
  const [maxAge, setMaxAge] = useState(86400);

  // hydrate once
  useState(() => {
    if (data) {
      setOrigins(data.allowed_origins.join("\n"));
      setMethods(data.allowed_methods.join(", "));
      setHeaders(data.allowed_headers.join(", "));
      setCredentials(data.allow_credentials);
      setMaxAge(data.max_age_seconds);
    }
    return null;
  });

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          allowed_origins: origins
            .split(/\n+/)
            .map((s) => s.trim())
            .filter(Boolean),
          allowed_methods: methods
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
          allowed_headers: headers
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          allow_credentials: credentials,
          max_age_seconds: maxAge,
        },
      }),
    onSuccess: () => {
      toast.success(t("corsPanel.toastCorsSaved"));
      qc.invalidateQueries({ queryKey: ["sec-cors"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("corsPanel.corsConfiguration")}</CardTitle>
          <CardDescription>{t("corsPanel.crossOriginRulesForThe")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>{t("corsPanel.allowedOrigins")}</Label>
            <Textarea
              placeholder={t("corsPanel.httpsAppExampleComHttps")}
              value={origins}
              onChange={(e) => setOrigins(e.target.value)}
              rows={4}
            />
            <p className="text-xs text-muted-foreground mt-1">
              {t("corsPanel.onePerLineUse")} <code>*</code> {t("corsPanel.forPublicApiOnlyWhen")}
            </p>
          </div>
          <div>
            <Label>{t("corsPanel.methods")}</Label>
            <Input value={methods} onChange={(e) => setMethods(e.target.value)} />
          </div>
          <div>
            <Label>{t("corsPanel.allowedHeaders")}</Label>
            <Input value={headers} onChange={(e) => setHeaders(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>{t("corsPanel.allowCredentials")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("corsPanel.sendCookiesAuthorizationFromThe")}
              </p>
            </div>
            <Switch checked={credentials} onCheckedChange={setCredentials} />
          </div>
          <div>
            <Label>{t("corsPanel.preflightMaxAgeSeconds")}</Label>
            <Input
              type="number"
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value))}
            />
          </div>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {t("corsPanel.saveCors")}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("corsPanel.csrfProtection")}</CardTitle>
          <CardDescription>{t("corsPanel.appliedAutomaticallyToBrowserCookie")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-base">
          <Check label={t("corsPanel.sessionCookiesSetCodeSamesite")} />
          <Check label={t("corsPanel.doubleSubmitTokenOnState")} />
          <Check label={t("corsPanel.originRefererHeadersVerifiedOn")} />
          <Check label={t("corsPanel.bearerTokenApisAreExempt")} />
          <Check label={t("corsPanel.preflightRequiredForCodeContent")} />
        </CardContent>
      </Card>
    </div>
  );
}

// -------- Encryption --------

function EncryptionPanel() {
  const { t } = useTranslation("developer");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" /> {t("encryptionPanel.inTransit")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-base">
          <Check label={t("encryptionPanel.tls13EnforcedOn")} />
          <Check label={t("encryptionPanel.hstsCodeMaxAge63072000")} />
          <Check label={t("encryptionPanel.modernCipherSuitesOnlyAead")} />
          <Check label={t("encryptionPanel.httpHttps301WithNo")} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" /> {t("encryptionPanel.atRest")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-base">
          <Check label={t("encryptionPanel.aes256EncryptionOnAll")} />
          <Check label={t("encryptionPanel.secretsSealedWithEnvelopeEncryption")} />
          <Check label={t("encryptionPanel.apiKeysStoredAsSha")} />
          <Check label={t("encryptionPanel.webhookSecretsStoredHashedWith")} />
          <Check label={t("encryptionPanel.backupsEncryptedWithASeparate")} />
        </CardContent>
      </Card>
    </div>
  );
}

// -------- Audit + Alerts --------

function AuditPanel() {
  const { t } = useTranslation("developer");
  const formatZoned = useZonedDateFormatter();
  const eventsFn = useServerFn(listSecurityEvents);
  const auditFn = useServerFn(listAuditLogs);
  const [severity, setSeverity] = useState<string>("all");
  const { data: eventsData } = useQuery({
    queryKey: ["sec-events", severity],
    queryFn: () =>
      eventsFn({ data: { severity: severity === "all" ? undefined : severity, limit: 100 } }),
  });
  const { data: auditData } = useQuery({
    queryKey: ["sec-audit"],
    queryFn: () => auditFn({ data: { limit: 100 } }),
  });
  const events = useMemo<SecurityEventRow[]>(
    () => (Array.isArray(eventsData) ? (eventsData as SecurityEventRow[]) : []),
    [eventsData],
  );
  const audit = useMemo<AuditLogRow[]>(
    () => (Array.isArray(auditData) ? (auditData as AuditLogRow[]) : []),
    [auditData],
  );
  const eventsPagination = useClientPagination(events, 10);
  const auditPagination = useClientPagination(audit, 10);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> {t("auditPanel.securityAlerts")}
            </CardTitle>
            <CardDescription>{t("auditPanel.signalsProducedByTheGateway")}</CardDescription>
          </div>
          <Select
            value={severity}
            onValueChange={(v) => {
              setSeverity(v);
              eventsPagination.onPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("auditPanel.allSeverities")}</SelectItem>
              <SelectItem value="critical">{t("auditPanel.critical")}</SelectItem>
              <SelectItem value="high">{t("auditPanel.high")}</SelectItem>
              <SelectItem value="medium">{t("auditPanel.medium")}</SelectItem>
              <SelectItem value="low">{t("auditPanel.low")}</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("auditPanel.time")}</TableHead>
                <TableHead>{t("auditPanel.severity")}</TableHead>
                <TableHead>{t("auditPanel.event")}</TableHead>
                <TableHead>{t("auditPanel.ip")}</TableHead>
                <TableHead>{t("auditPanel.resource")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground text-base">
                    {t("auditPanel.noSecurityEventsRecorded")}
                  </TableCell>
                </TableRow>
              )}
              {eventsPagination.pageItems.map((e) => (
                <TableRow key={String(e.id)}>
                  <TableCell className="text-xs">
                    {formatZoned(new Date(String(e.created_at)), {
                      dateStyle: "short",
                      timeStyle: "medium",
                    })}
                  </TableCell>
                  <TableCell>
                    <SeverityBadge sev={String(e.severity ?? "low")} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">{String(e.event_type ?? "")}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {e.ip_address ? String(e.ip_address) : "—"}
                  </TableCell>
                  <TableCell className="text-xs">{String(e.resource_type ?? "—")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {events.length > 0 && (
            <div className="border-t border-[var(--hairline)] pt-3 mt-3">
              <ProPagination
                page={eventsPagination.page}
                pageSize={eventsPagination.pageSize}
                total={eventsPagination.total}
                onPage={eventsPagination.onPage}
                onPageSize={eventsPagination.onPageSize}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-5 w-5" /> {t("auditPanel.auditTrail")}
          </CardTitle>
          <CardDescription>{t("auditPanel.immutableLogOfEveryPrivileged")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("auditPanel.time")}</TableHead>
                <TableHead>{t("auditPanel.action")}</TableHead>
                <TableHead>{t("auditPanel.resource")}</TableHead>
                <TableHead>{t("auditPanel.actor")}</TableHead>
                <TableHead>{t("auditPanel.ip")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground text-base">
                    {t("auditPanel.noAuditEntriesYet")}
                  </TableCell>
                </TableRow>
              )}
              {auditPagination.pageItems.map((a) => (
                <TableRow key={String(a.id)}>
                  <TableCell className="text-xs">
                    {formatZoned(new Date(String(a.created_at)), {
                      dateStyle: "short",
                      timeStyle: "medium",
                    })}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{String(a.action ?? "")}</TableCell>
                  <TableCell className="text-xs">
                    {String(a.resource_type ?? "")}{" "}
                    {a.resource_id ? (
                      <span className="text-muted-foreground">
                        / {String(a.resource_id).slice(0, 8)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {a.actor_id ? String(a.actor_id).slice(0, 8) + "" : "system"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {a.ip_address ? String(a.ip_address) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {audit.length > 0 && (
            <div className="border-t border-[var(--hairline)] pt-3 mt-3">
              <ProPagination
                page={auditPagination.page}
                pageSize={auditPagination.pageSize}
                total={auditPagination.total}
                onPage={auditPagination.onPage}
                onPageSize={auditPagination.onPageSize}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SeverityBadge({ sev }: { sev: string }) {
  const map: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    critical: "destructive",
    high: "destructive",
    medium: "default",
    low: "secondary",
  };
  return <Badge variant={map[sev] ?? "outline"}>{sev}</Badge>;
}

// -------- Abuse --------

function AbusePanel() {
  const { t } = useTranslation("developer");
  const fn = useServerFn(listAbuseSignals);
  const { data } = useQuery({ queryKey: ["sec-abuse"], queryFn: () => fn({}) });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <AbuseList
        title={t("abusePanel.topOffendingIps")}
        icon={<Globe className="h-4 w-4" />}
        rows={data?.top_ips ?? []}
      />
      <AbuseList
        title={t("abusePanel.mostHitFailingPaths")}
        icon={<ShieldAlert className="h-4 w-4" />}
        rows={data?.top_paths ?? []}
      />
      <AbuseList
        title={t("abusePanel.keysWithMostErrors")}
        icon={<KeyRound className="h-4 w-4" />}
        rows={data?.top_keys ?? []}
      />
    </div>
  );
}

function AbuseList({
  title,
  icon,
  rows,
}: {
  title: string;
  icon: React.ReactNode;
  rows: Array<{ key: string; count: number }>;
}) {
  const { t } = useTranslation("developer");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon} {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {t("abuseList.nothingSuspiciousInTheLast")}
          </p>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.key} className="flex justify-between text-base gap-2">
                <code className="font-mono text-xs truncate">{r.key}</code>
                <Badge variant="destructive">{r.count}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// -------- Key rotation --------

function KeyRotationPanel() {
  const { t } = useTranslation("developer");
  const formatZoned = useZonedDateFormatter();
  const { organizationId } = useResolvedOrgId();
  const keysFn = useServerFn(listApiKeys);
  const rotateFn = useServerFn(rotateApiKeySecurity);
  const qc = useQueryClient();
  const { data: keysData } = useQuery({
    queryKey: ["sec-api-keys", organizationId],
    enabled: !!organizationId,
    queryFn: () => keysFn({ data: { organizationId: organizationId! } }),
  });
  const keys = Array.isArray(keysData) ? [] : (keysData?.keys ?? []);
  const [revealed, setRevealed] = useState<string | null>(null);

  const rotate = useMutation({
    mutationFn: (id: string) => rotateFn({ data: { id } }),
    onSuccess: (res) => {
      setRevealed(res.secret);
      toast.success(t("keyRotationPanel.toastKeyRotatedOldKeyExpires"));
      qc.invalidateQueries({ queryKey: ["sec-api-keys"] });
      qc.invalidateQueries({ queryKey: ["sec-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCw className="h-5 w-5" /> {t("keyRotationPanel.apiKeyRotation")}
        </CardTitle>
        <CardDescription>{t("keyRotationPanel.createANewSecretWithout")}</CardDescription>
      </CardHeader>
      <CardContent>
        {revealed && (
          <div className="mb-4 rounded-control border border-primary/40 bg-primary/5 p-3">
            <p className="text-base font-medium mb-2">{t("keyRotationPanel.newKeyCopyItNow")}</p>
            <CodeBlock text={revealed} />
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("keyRotationPanel.name")}</TableHead>
              <TableHead>{t("keyRotationPanel.prefix")}</TableHead>
              <TableHead>{t("keyRotationPanel.status")}</TableHead>
              <TableHead>{t("keyRotationPanel.lastUsed")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {keys.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-muted-foreground text-base">
                  {t("keyRotationPanel.noApiKeysYet")}
                </TableCell>
              </TableRow>
            )}
            {keys.map((k) => (
              <TableRow key={k.id}>
                <TableCell>{k.name}</TableCell>
                <TableCell>
                  <code className="font-mono text-xs">{k.prefix}</code>
                </TableCell>
                <TableCell>
                  {k.revoked_at ? (
                    <Badge variant="destructive">{t("keyRotationPanel.revoked")}</Badge>
                  ) : (
                    <Badge>{t("keyRotationPanel.active")}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {k.last_used_at
                    ? formatZoned(new Date(k.last_used_at), {
                        dateStyle: "short",
                        timeStyle: "medium",
                      })
                    : "—"}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!k.revoked_at || rotate.isPending}
                    onClick={() => rotate.mutate(k.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5 " /> {t("keyRotationPanel.rotate")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// -------- shared --------

function MetricCard({
  icon,
  label,
  value,
  sublabel,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: "destructive";
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-2 text-muted-foreground text-base">
          {icon}
          {label}
        </div>
        <div
          className={`mt-2 text-3xl font-semibold ${tone === "destructive" ? "text-destructive" : ""}`}
        >
          {value}
        </div>
        {sublabel && <div className="text-xs text-muted-foreground mt-1">{sublabel}</div>}
      </CardContent>
    </Card>
  );
}

import { BRAND_NAME } from "@/lib/branding/brand";
import { docsUrl } from "@/lib/docs/links";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { FormattedText } from "@/components/app/inbox/formatted-text";
import {
  Package,
  Download,
  RefreshCcw,
  Activity,
  Sparkles,
  FileText,
  KeyRound,
  Bug,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  ArrowUpCircle,
  Loader2,
} from "lucide-react";
import {
  activateLicense,
  checkForUpdates,
  verifyLicense,
  runHealthReport,
  runOptimizationReport,
  runErrorDiagnostics,
  getDocumentationPackage,
  runOneClickUpgrade,
  type ProbeStatus,
} from "@/lib/release/installation.functions";
import { requirePlatformRole } from "@/lib/rbac";
import { pickTranslation, type Translations } from "@/lib/i18n/languages";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/release-center")({
  staticData: { breadcrumb: "Release Center" },
  // License, diagnostics and upgrade checks are platform-wide: super admins only.
  beforeLoad: requirePlatformRole("superadmin"),
  head: () => ({
    meta: [
      { title: `Release Center — ${BRAND_NAME} CodeCanyon Toolkit` },
      {
        name: "description",
        content: `License, updates, health, optimization, diagnostics, and documentation package for ${BRAND_NAME}.`,
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReleaseCenter,
});

const statusIcon = (s: ProbeStatus) => {
  if (s === "pass") return <CheckCircle2 className="h-4 w-4 text-success" />;
  if (s === "warn") return <AlertTriangle className="h-4 w-4 text-warning" />;
  if (s === "fail") return <XCircle className="h-4 w-4 text-danger" />;
  return <Info className="h-4 w-4 text-info" />;
};

/** Show only the end of a purchase code / key on screen. */
const mask = (v: string | null | undefined) =>
  v ? (v.length > 8 ? `••••${v.slice(-6)}` : v) : null;

function ReleaseCenter() {
  const { t, i18n } = useTranslation("features");
  const qc = useQueryClient();
  const licenseFn = useServerFn(verifyLicense);
  const activateFn = useServerFn(activateLicense);
  const updateFn = useServerFn(checkForUpdates);
  const healthFn = useServerFn(runHealthReport);
  const optFn = useServerFn(runOptimizationReport);
  const diagFn = useServerFn(runErrorDiagnostics);
  const docsFn = useServerFn(getDocumentationPackage);
  const upgradeFn = useServerFn(runOneClickUpgrade);

  const license = useQuery({ queryKey: ["rc.license"], queryFn: () => licenseFn() });
  const updates = useQuery({ queryKey: ["rc.updates"], queryFn: () => updateFn() });
  const health = useQuery({ queryKey: ["rc.health"], queryFn: () => healthFn() });
  const opt = useQuery({ queryKey: ["rc.opt"], queryFn: () => optFn() });
  const diag = useQuery({ queryKey: ["rc.diag"], queryFn: () => diagFn() });
  const docs = useQuery({ queryKey: ["rc.docs"], queryFn: () => docsFn() });

  const upgradeMut = useMutation({ mutationFn: () => upgradeFn() });

  const [tab, setTab] = useState("license");
  const [activateOpen, setActivateOpen] = useState(false);
  const [form, setForm] = useState({ purchase_code: "", buyer: "", domain: "" });
  const activateMut = useMutation({
    mutationFn: () =>
      activateFn({
        data: {
          purchase_code: form.purchase_code.trim(),
          buyer: form.buyer.trim() || undefined,
          domain: form.domain.trim() || undefined,
        },
      }),
    onSuccess: (info) => {
      if (!info.active) {
        toast.error(info.message);
        return;
      }
      toast.success(info.message);
      setActivateOpen(false);
      setForm({ purchase_code: "", buyer: "", domain: "" });
      void qc.invalidateQueries({ queryKey: ["rc.license"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  const fmtDate = (v: string | null | undefined) =>
    v ? new Date(v).toLocaleDateString(i18n.language, { dateStyle: "medium" }) : null;
  const tierLabel = (tier: string | undefined) =>
    tier ? t(`releaseCenter.tier_${tier}`, { defaultValue: tier }) : "—";
  const refreshAll = () => {
    for (const k of ["rc.license", "rc.updates", "rc.health", "rc.opt", "rc.diag"])
      void qc.invalidateQueries({ queryKey: [k] });
  };

  return (
    <>
      <AppTopbar
        title={t("releaseCenter.releaseCenter")}
        subtitle={t("releaseCenter.codecanyonToolkitLicenseUpdatesHealt")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={refreshAll}>
              <RefreshCcw className="h-4 w-4" />
              {t("releaseCenter.refresh")}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/release-readiness">{t("releaseCenter.releaseReadiness")}</Link>
            </Button>
          </>
        }
      />
      <div className="container mx-auto max-w-6xl p-6 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <SummaryCard label={t("releaseCenter.license")} onClick={() => setTab("license")}>
            <div className="text-xl font-semibold">{tierLabel(license.data?.tier)}</div>
            <Badge variant={license.data?.active ? "default" : "outline"} className="mt-1">
              {license.data?.active ? t("releaseCenter.active") : t("releaseCenter.notActivated")}
            </Badge>
          </SummaryCard>
          <SummaryCard label={t("releaseCenter.version")} onClick={() => setTab("updates")}>
            <div className="text-xl font-semibold">{updates.data?.current ?? "—"}</div>
            <p className="text-xs text-muted-foreground">
              {updates.data?.update_available
                ? t("releaseCenter.updateTo", { version: updates.data.latest })
                : t("releaseCenter.upToDate")}
            </p>
          </SummaryCard>
          <SummaryCard label={t("releaseCenter.healthScore")} onClick={() => setTab("health")}>
            <div className="text-xl font-semibold">
              {health.data ? `${health.data.score}%` : "—"}
            </div>
            <Progress value={health.data?.score ?? 0} className="mt-2" />
          </SummaryCard>
          <SummaryCard
            label={t("releaseCenter.recommendations")}
            onClick={() => setTab("optimization")}
          >
            <div className="text-xl font-semibold">{opt.data?.tips.length ?? "—"}</div>
            <p className="text-xs text-muted-foreground">
              {t("releaseCenter.openOptimizationTips")}
            </p>
          </SummaryCard>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <ScrollArea orientation="horizontal" type="hover" className="w-full">
            <TabsList>
              <TabsTrigger value="license">
                <KeyRound className="h-4 w-4" />
                {t("releaseCenter.license")}
              </TabsTrigger>
              <TabsTrigger value="updates">
                <RefreshCcw className="h-4 w-4" />
                {t("releaseCenter.updates")}
              </TabsTrigger>
              <TabsTrigger value="health">
                <Activity className="h-4 w-4" />
                {t("releaseCenter.health")}
              </TabsTrigger>
              <TabsTrigger value="optimization">
                <Sparkles className="h-4 w-4" />
                {t("releaseCenter.optimization")}
              </TabsTrigger>
              <TabsTrigger value="diagnostics">
                <Bug className="h-4 w-4" />
                {t("releaseCenter.diagnostics")}
              </TabsTrigger>
              <TabsTrigger value="docs">
                <FileText className="h-4 w-4" />
                {t("releaseCenter.documentation")}
              </TabsTrigger>
            </TabsList>
          </ScrollArea>

          <TabsContent value="license">
            <Card>
              <CardHeader>
                <CardTitle>{t("releaseCenter.licenseVerification")}</CardTitle>
                <CardDescription>
                  {license.data?.active ? license.data.message : t("releaseCenter.noLicenseFound")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-base">
                <QueryState q={license} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field label={t("releaseCenter.product")} value={license.data?.product} />
                  <Field label={t("releaseCenter.tier")} value={tierLabel(license.data?.tier)} />
                  <Field
                    label={t("releaseCenter.licenseKey")}
                    value={mask(license.data?.license_key)}
                  />
                  <Field
                    label={t("releaseCenter.purchaseCode")}
                    value={mask(license.data?.purchase_code)}
                  />
                  <Field label={t("releaseCenter.buyer")} value={license.data?.buyer} />
                  <Field
                    label={t("releaseCenter.activated")}
                    value={fmtDate(license.data?.activated_at)}
                  />
                  <Field
                    label={t("releaseCenter.expires")}
                    value={
                      license.data?.active
                        ? (fmtDate(license.data.expires_at) ?? t("releaseCenter.never"))
                        : null
                    }
                  />
                  <Field label={t("releaseCenter.domain")} value={license.data?.domain} />
                </div>
                <Button onClick={() => setActivateOpen(true)}>
                  <KeyRound className="h-4 w-4" />
                  {license.data?.active
                    ? t("releaseCenter.changeLicense")
                    : t("releaseCenter.activateLicense")}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="updates">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5" /> {t("releaseCenter.updateChecker")}
                </CardTitle>
                <CardDescription>
                  {t("releaseCenter.channelReleased", { channel: updates.data?.channel ?? "—" })}{" "}
                  {fmtDate(updates.data?.released_at) ?? "—"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <QueryState q={updates} />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border p-4">
                  <div>
                    <p className="font-medium">
                      {t("releaseCenter.currentV", { current: updates.data?.current ?? "—" })}
                    </p>
                    <p className="text-base text-muted-foreground">
                      {updates.data?.update_available
                        ? t("releaseCenter.newVersionAvailable", { version: updates.data.latest })
                        : t("releaseCenter.onLatestRelease")}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => upgradeMut.mutate()}
                    disabled={upgradeMut.isPending}
                  >
                    {upgradeMut.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowUpCircle className="h-4 w-4" />
                    )}
                    {t("releaseCenter.runUpgradeChecks")}
                  </Button>
                </div>

                {upgradeMut.error && (
                  <p className="text-base text-danger">{(upgradeMut.error as Error).message}</p>
                )}
                {upgradeMut.data && (
                  <ul className="space-y-2">
                    {upgradeMut.data.steps.map((s) => (
                      <li key={s.id} className="flex items-start gap-3 rounded-control border p-3">
                        {statusIcon(s.status)}
                        <div>
                          <p className="font-medium">{s.label}</p>
                          <p className="text-base text-muted-foreground">{s.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {(updates.data?.highlights.length ?? 0) > 0 && (
                  <div>
                    <p className="mb-2 text-base font-medium">{t("releaseCenter.highlights")}</p>
                    <ul className="space-y-1 text-base text-muted-foreground">
                      {updates.data?.highlights.map((h) => (
                        <li key={h}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <p className="mb-2 text-base font-medium">{t("releaseCenter.releaseNotes")}</p>
                  {(updates.data?.notes.length ?? 0) === 0 ? (
                    <p className="text-base text-muted-foreground">
                      {t("releaseCenter.noPublishedNotes")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {updates.data?.notes.map((n) => {
                        const text = pickTranslation(
                          n.translations as Translations | null,
                          { title: n.title, body: n.body },
                          i18n.language,
                        );
                        return (
                          <li key={n.id} className="rounded-control border p-3">
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className="font-mono text-[11px]">
                                {`v${n.version}`}
                              </Badge>
                              <span className="font-medium">{text.title}</span>
                              <span className="text-xs text-muted-foreground">
                                {fmtDate(n.published_at)}
                              </span>
                            </div>
                            <FormattedText
                              text={text.body}
                              className="text-muted-foreground line-clamp-4"
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="health">
            <Card>
              <CardHeader>
                <CardTitle>{t("releaseCenter.healthReport")}</CardTitle>
                <CardDescription>
                  {t("releaseCenter.liveDiagnosticsAcrossDatabaseAuth")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <QueryState q={health} />
                <ul className="space-y-2">
                  {health.data?.sections.map((s) => (
                    <li key={s.key} className="flex items-start gap-3 rounded-control border p-3">
                      {statusIcon(s.status)}
                      <div>
                        <p className="font-medium">{s.label}</p>
                        <p className="text-base text-muted-foreground">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="optimization">
            <Card>
              <CardHeader>
                <CardTitle>{t("releaseCenter.optimizationReport")}</CardTitle>
                <CardDescription>
                  {t("releaseCenter.actionablePerformanceCostAndUx")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <QueryState q={opt} />
                {opt.data?.tips.length === 0 && (
                  <p className="rounded-control border border-success/40 bg-success-muted p-4 text-base">
                    {t("releaseCenter.everythingLooksGreatNoRecommendation")}
                  </p>
                )}
                <ul className="space-y-3">
                  {opt.data?.tips.map((tip) => (
                    <li key={tip.id} className="rounded-control border p-3">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="uppercase text-[11px]">
                          {tip.category}
                        </Badge>
                        <Badge
                          variant={
                            tip.severity === "high"
                              ? "destructive"
                              : tip.severity === "medium"
                                ? "default"
                                : "secondary"
                          }
                          className="uppercase text-[11px]"
                        >
                          {tip.severity}
                        </Badge>
                        <span className="font-medium">{tip.title}</span>
                      </div>
                      <p className="text-base text-muted-foreground">{tip.detail}</p>
                      <p className="mt-1 text-xs text-primary">→ {tip.action}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="diagnostics">
            <Card>
              <CardHeader>
                <CardTitle>{t("releaseCenter.errorDiagnostics")}</CardTitle>
                <CardDescription>{t("releaseCenter.recentEventsFromTheAudit")}</CardDescription>
              </CardHeader>
              <CardContent>
                <QueryState q={diag} />
                {diag.data?.events.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("releaseCenter.noRecentEventsSystemIs")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {diag.data?.events.map((e) => (
                      <li
                        key={e.id}
                        className="flex items-start justify-between gap-3 rounded-control border p-3 text-base"
                      >
                        <div className="min-w-0">
                          <p className="font-medium break-words">{e.message}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(e.when).toLocaleString(i18n.language)} · {e.source}
                          </p>
                        </div>
                        <Badge variant="outline" className="uppercase text-[11px]">
                          {e.severity}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="docs">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Download className="h-5 w-5" /> {t("releaseCenter.documentationPackage")}
                </CardTitle>
                <CardDescription>
                  {t("releaseCenter.documentsV", {
                    package_name: docs.data?.package_name ?? "—",
                    length: docs.data?.files.length ?? 0,
                    version: docs.data?.version ?? "—",
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <QueryState q={docs} />
                <ul className="space-y-1 text-base">
                  {docs.data?.files.map((f) => (
                    <li
                      key={f.path}
                      className="flex items-center justify-between gap-3 rounded-md border bg-card/40 px-3 py-2"
                    >
                      <span className="font-medium">{f.title}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {f.path} · {(f.bytes / 1024).toFixed(1)} KB
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={docsUrl()} target="_blank" rel="noreferrer">
                      {t("releaseCenter.openDocumentation")}
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href="/api/public/changelog.pdf" target="_blank" rel="noreferrer">
                      <Download className="h-4 w-4" />
                      {t("releaseCenter.downloadChangelog")}
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={activateOpen} onOpenChange={setActivateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("releaseCenter.activateLicense")}</DialogTitle>
            <DialogDescription>{t("releaseCenter.activateHint")}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (form.purchase_code.trim().length >= 6) activateMut.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="rc-purchase-code">{t("releaseCenter.purchaseCode")}</Label>
              <Input
                id="rc-purchase-code"
                autoComplete="off"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={form.purchase_code}
                onChange={(e) => setForm({ ...form, purchase_code: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rc-buyer">{t("releaseCenter.buyerOptional")}</Label>
              <Input
                id="rc-buyer"
                value={form.buyer}
                onChange={(e) => setForm({ ...form, buyer: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rc-domain">{t("releaseCenter.domainOptional")}</Label>
              <Input
                id="rc-domain"
                placeholder={typeof window !== "undefined" ? window.location.hostname : ""}
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setActivateOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={activateMut.isPending || form.purchase_code.trim().length < 6}
              >
                {activateMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("releaseCenter.activate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SummaryCard({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onClick()}
      className="control-focus cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
    >
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Loading spinner / error line for one report. */
function QueryState({ q }: { q: { isLoading: boolean; error: unknown } }) {
  if (q.isLoading)
    return <Loader2 className="mb-2 h-4 w-4 animate-spin text-muted-foreground" aria-hidden />;
  if (q.error)
    return (
      <p className="mb-2 text-base text-danger">
        {q.error instanceof Error ? q.error.message : String(q.error)}
      </p>
    );
  return null;
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="layer-2 p-3">
      <p className="uppercase text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-base font-medium">{value || "—"}</p>
    </div>
  );
}

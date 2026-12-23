import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GitBranch, AlertTriangle, Info, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-tools/versioning")({
  staticData: { breadcrumb: "Versioning Guide" },
  head: () => ({ meta: [{ title: `Versioning Guide — ${BRAND_NAME} Developer Tools` }] }),
  component: VersioningGuide,
});

const BUMPS = [
  {
    label: "MAJOR",
    desc: "Breaking API or manifest changes. Existing installs need explicit upgrade.",
    variant: "danger" as const,
  },
  {
    label: "MINOR",
    desc: "New capabilities, backwards-compatible. Auto-upgrade eligible.",
    variant: "info" as const,
  },
  {
    label: "PATCH",
    desc: "Bug fixes and internal improvements. Ships silently to all installs.",
    variant: "success" as const,
  },
];

function VersioningGuide() {
  const { t } = useTranslation("developer");
  return (
    <div className="space-y-4">
      <header>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-(--brand-soft) text-accent grid place-items-center">
            <GitBranch className="w-4 h-4" aria-hidden />
          </div>
          <h2 className="font-display text-xl font-semibold">
            {t("versioningGuide.versioningGuide")}
          </h2>
          <Badge variant="secondary" className="text-xs">
            {t("versioningGuide.semver20")}
          </Badge>
        </div>
        <p className="text-base text-muted-foreground mt-1">
          {t("versioningGuide.shipConfidentlyPredictableVersionsSa")}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {BUMPS.map((b) => (
          <Card key={b.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">{b.label}</CardTitle>
              <Badge variant={b.variant} className="font-mono">
                1.X.Y
              </Badge>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{b.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("versioningGuide.breakingChanges")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-base">
          <Line
            icon={AlertTriangle}
            tone="warn"
            text="Removed permission, extension point, or API — bump MAJOR."
          />
          <Line
            icon={AlertTriangle}
            tone="warn"
            text="Renamed a manifest field or storage key — bump MAJOR and ship a migration."
          />
          <Line icon={Info} tone="info" text="Added a new optional capability — bump MINOR." />
          <Line
            icon={CheckCircle2}
            tone="ok"
            text="Internal refactor, dependency bump, log fix — bump PATCH."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("versioningGuide.changelogFormat")}</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className=" layer-2 font-mono text-xs leading-relaxed overflow-x-auto">{`# Changelog

## [1.4.0] — 2026-07-15
### Added
- Workflow node "Send Slack message".
### Changed
- Faster inbox widget render (<200ms).
### Fixed
- Correct locale for date formatter.

## [1.3.2] — 2026-06-30
### Fixed
- Regression in webhook signature verification.
`}</pre>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("versioningGuide.compatibilityRanges")}</CardTitle>
        </CardHeader>
        <CardContent className="text-base text-muted-foreground space-y-1.5">
          <p>
            <code>{t("versioningGuide.enginesWacrm140")}</code>{" "}
            {t("versioningGuide.accepts14XThrough")}
          </p>
          <p>
            <code>{t("versioningGuide.enginesWacrm1402")}</code>{" "}
            {t("versioningGuide.accepts14XOnly")}
          </p>
          <p>
            <code>{t("versioningGuide.enginesWacrm1403")}</code>{" "}
            {t("versioningGuide.explicitWindow")}
          </p>
          <p>{t("versioningGuide.theMarketplaceRefusesInstallsThat")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("versioningGuide.rollback")}</CardTitle>
        </CardHeader>
        <CardContent className="text-base text-muted-foreground space-y-2">
          <p>{t("versioningGuide.everyPublishedVersionStoresA")}</p>
          <pre className=" layer-2 font-mono text-xs">
            {t("versioningGuide.wacrmRollback132")}
          </pre>
          <p>
            {t("versioningGuide.orUseOneClickRollback")}{" "}
            <em>{t("versioningGuide.settingsPluginManagement")}</em>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Line({
  icon: Icon,
  tone,
  text,
}: {
  icon: typeof Info;
  tone: "info" | "warn" | "ok";
  text: string;
}) {
  const color =
    tone === "warn" ? "text-amber-600" : tone === "ok" ? "text-emerald-600" : "text-blue-600";
  return (
    <div className="flex items-start gap-2">
      <Icon className={`w-4 h-4 mt-0.5 ${color}`} aria-hidden />
      <p>{text}</p>
    </div>
  );
}

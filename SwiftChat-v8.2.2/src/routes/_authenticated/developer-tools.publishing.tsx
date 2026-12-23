import { Brand } from "@/components/brand";
import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Rocket, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-tools/publishing")({
  staticData: { breadcrumb: "Publishing Guide" },
  head: () => ({ meta: [{ title: `Publishing Guide — ${BRAND_NAME} Developer Tools` }] }),
  component: PublishingGuide,
});

const STEPS: { title: string; body: string; code?: string }[] = [
  {
    title: "1. Lint the manifest",
    body: "Ensure required fields (slug, name, version, permissions) are correct.",
    code: "swiftchat lint",
  },
  {
    title: "2. Bundle a production build",
    body: "Produce a tree-shaken, minified dist/ folder.",
    code: "swiftchat build --minify",
  },
  {
    title: "3. Run the review suite",
    body: "Automated checks for security, permissions, and compatibility.",
    code: "swiftchat review",
  },
  {
    title: "4. Bump the version",
    body: "Follow semver. Breaking → major, feature → minor, fix → patch.",
    code: "swiftchat version minor",
  },
  {
    title: "5. Publish",
    body: "Upload to the Marketplace. The first release is draft until you promote it.",
    code: "swiftchat publish",
  },
  {
    title: "6. Promote",
    body: "Move the release from draft to public, or invite beta testers.",
    code: "swiftchat promote --stable",
  },
];

const CHECKLIST = [
  "Manifest slug is unique and permanent",
  "Version follows semver",
  "Requested permissions match code usage",
  "Screenshots (1280×800) attached to listing",
  "README covers install, config, and troubleshooting",
  "License field present (MIT/Apache-2.0/Proprietary)",
  "Icon uploaded (SVG or PNG 512×512)",
  "Changelog entry for this version",
  "Sandbox smoke test passes",
  "No secrets committed to the repo",
];

function PublishingGuide() {
  const { t } = useTranslation("developer");
  return (
    <div className="space-y-4">
      <header>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-(--brand-soft) text-accent grid place-items-center">
            <Rocket className="w-4 h-4" aria-hidden />
          </div>
          <h2 className="font-display text-xl font-semibold">
            {t("publishingGuide.publishingGuide")}
          </h2>
          <Badge variant="secondary" className="text-xs">
            {t("publishingGuide.text6Steps")}
          </Badge>
        </div>
        <p className="text-base text-muted-foreground mt-1">
          {t("publishingGuide.from")} <code>dist/</code>{" "}
          {t("publishingGuide.toTheMarketplaceWithReview")}
        </p>
      </header>

      <p className="text-base text-muted-foreground">
        {t("publishingGuide.inMyPluginsSaveThe")} <code>{t("publishingGuide.activateApi")}</code>{" "}
        {t("publishingGuide.throughCommonjs")} <code>module.exports</code>
        {t("publishingGuide.aReviewerMustApproveThe")}
      </p>

      <pre className=" layer-2 font-mono text-xs overflow-x-auto">{`module.exports = {
  activate(api) {
    api.log('info', 'Plugin activated');
    api.hooks.on('contact.created', (contact) => api.log('info', contact.id));
  },
};`}</pre>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {STEPS.map((s) => (
          <Card key={s.title}>
            <CardHeader>
              <CardTitle className="text-base">{s.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{s.body}</p>
              {s.code && (
                <pre className="mt-2  rounded-[12px] bg-card border p-2.5 font-mono text-xs">
                  {s.code}
                </pre>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("publishingGuide.preFlightChecklist")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1.5">
            {CHECKLIST.map((item) => (
              <li key={item} className="flex items-center gap-2 text-base">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("publishingGuide.reviewCriteria")}</CardTitle>
        </CardHeader>
        <CardContent className="text-base text-muted-foreground space-y-2">
          <p>
            <strong className="text-foreground">Security:</strong>{" "}
            {t("publishingGuide.noHardcodedCredentialsRespectsDeclar")}
          </p>
          <p>
            <strong className="text-foreground">Performance:</strong>{" "}
            {t("publishingGuide.firstRenderUnder300Ms")}
          </p>
          <p>
            <strong className="text-foreground">Quality:</strong>{" "}
            {t("publishingGuide.handlesErrorStatesRespectsAccessibil")} <Brand />{" "}
            {t("publishingGuide.designTokens")}
          </p>
          <p>
            <strong className="text-foreground">Compatibility:</strong>{" "}
            {t("publishingGuide.declaresTheCorrect")} <code>engines.swiftchat</code> range.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

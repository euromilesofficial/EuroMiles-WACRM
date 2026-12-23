import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { LegalPageShell } from "@/components/app/legal-page-shell";
import { Button } from "@/components/ui/button";
import { openCookiePreferences } from "@/lib/compliance/cookie-consent";
import { renderBrandText, renderLegalBody, useGeneralPage } from "@/lib/marketing/general-pages";

const DESCRIPTION = `How ${BRAND_NAME} uses essential, preference, and analytics cookies, and how to manage your choices.`;
const TITLE = "Cookie Policy";

export const Route = createFileRoute("/legal/cookie-policy")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/legal/cookie-policy" },
    ],
    links: [{ rel: "canonical", href: "/legal/cookie-policy" }],
  }),
  component: CookiePolicyPage,
});

function CookiePolicyPage() {
  const page = useGeneralPage("cookies");
  return (
    <LegalPageShell title={page.title} subtitle={page.subtitle}>
      {page.intro ? <p>{renderBrandText(page.intro)}</p> : null}
      {page.sections.map((section, idx) => (
        <div key={idx}>
          <h2>{section.heading}</h2>
          {renderLegalBody(section.body)}
        </div>
      ))}
      <p className="not-prose">
        <Button type="button" variant="outline" size="sm" onClick={() => openCookiePreferences()}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Cookie preferences
        </Button>
      </p>
    </LegalPageShell>
  );
}

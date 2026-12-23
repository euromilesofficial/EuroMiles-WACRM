import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPageShell } from "@/components/app/legal-page-shell";
import { renderBrandText, renderLegalBody, useGeneralPage } from "@/lib/marketing/general-pages";

const DESCRIPTION = `${BRAND_NAME}'s Terms of Service: rules, rights, and responsibilities when using our platform.`;
const TITLE = "Terms of Service";

export const Route = createFileRoute("/legal/terms-of-service")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/legal/terms-of-service" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
    ],
    links: [{ rel: "canonical", href: "/legal/terms-of-service" }],
  }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  const page = useGeneralPage("terms");
  return (
    <LegalPageShell title={page.title} subtitle={page.subtitle}>
      {page.intro ? <p>{renderBrandText(page.intro)}</p> : null}
      {page.sections.map((section, idx) => (
        <div key={idx}>
          <h2>{section.heading}</h2>
          {renderLegalBody(section.body)}
        </div>
      ))}
    </LegalPageShell>
  );
}

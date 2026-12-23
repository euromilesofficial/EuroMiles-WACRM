import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPageShell } from "@/components/app/legal-page-shell";
import { renderBrandText, renderLegalBody, useGeneralPage } from "@/lib/marketing/general-pages";

const DESCRIPTION = `The terms that govern your use of ${BRAND_NAME}, including acceptable use, billing, availability, and account termination.`;
const TITLE = "Terms of Service";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/legal/terms" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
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

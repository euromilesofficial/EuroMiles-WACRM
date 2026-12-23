import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPageShell } from "@/components/app/legal-page-shell";
import { renderBrandText, renderLegalBody, useGeneralPage } from "@/lib/marketing/general-pages";

const DESCRIPTION = `How ${BRAND_NAME} collects, uses, stores, and protects your data, including retention and your privacy rights.`;
const TITLE = "Privacy Policy";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/legal/privacy" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const page = useGeneralPage("privacy");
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

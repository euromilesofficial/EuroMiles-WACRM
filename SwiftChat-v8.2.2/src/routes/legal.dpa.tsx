import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPageShell } from "@/components/app/legal-page-shell";
import { renderBrandText, renderLegalBody, useGeneralPage } from "@/lib/marketing/general-pages";

const DESCRIPTION = `${BRAND_NAME}'s GDPR Data Processing Agreement (DPA), covering roles, sub-processors, transfers, and security measures.`;
const TITLE = "Data Processing Agreement";

export const Route = createFileRoute("/legal/dpa")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/legal/dpa" },
    ],
    links: [{ rel: "canonical", href: "/legal/dpa" }],
  }),
  component: DpaPage,
});

function DpaPage() {
  const page = useGeneralPage("dpa");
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

/**
 * CMS module landing — entry points into content types, pages, templates,
 * and email campaigns. Add a sidebar link to /cms wherever this app's own
 * nav config lives (not touched here — a one-line addition, not part of
 * this module's own files).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { Layers, FileText, LayoutTemplate, Mail, Link2, Menu, Puzzle, Palette, Image, Inbox } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AppTopbar } from "@/components/app/app-topbar";

export const Route = createFileRoute("/_authenticated/cms/")({
  component: CmsLandingPage,
});

const SECTIONS = [
  { to: "/cms/content-types", icon: Layers, title: "Content types", description: "Structured content — blog posts, FAQs, anything with its own fields." },
  { to: "/cms/pages", icon: FileText, title: "Pages", description: "Build and publish pages with the visual page builder." },
  { to: "/cms/templates", icon: LayoutTemplate, title: "Templates", description: "Starter layouts for pages and emails." },
  { to: "/cms/email-campaigns", icon: Mail, title: "Email & newsletters", description: "Design newsletters and campaign emails." },
  { to: "/cms/site-layouts", icon: Layers, title: "Site layouts", description: "Header, footer, and mega-menu blocks reused across pages." },
  { to: "/cms/menus", icon: Menu, title: "Menus", description: "Build navigation menus linking to pages or external URLs." },
  { to: "/cms/redirects", icon: Link2, title: "Redirects", description: "301/302 redirects for renamed or moved pages." },
  { to: "/cms/components", icon: Puzzle, title: "Components", description: "Reusable saved sections you can reuse across pages." },
  { to: "/cms/design-system", icon: Palette, title: "Design system", description: "Brand colors, fonts, spacing, and radius applied to every published page." },
  { to: "/cms/media", icon: Image, title: "Media library", description: "Browse, upload, and reuse images across pages, entries, and emails." },
  { to: "/cms/form-submissions", icon: Inbox, title: "Form submissions", description: "Leads captured from any lead-form page on your site." },
] as const;

function CmsLandingPage() {
  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="CMS" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SECTIONS.map((s) => (
            <Link key={s.to} to={s.to}>
              <Card className="h-full transition-colors hover:border-primary">
                <CardHeader>
                  <s.icon className="mb-2 h-6 w-6 text-primary" />
                  <CardTitle className="text-base">{s.title}</CardTitle>
                  <CardDescription>{s.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

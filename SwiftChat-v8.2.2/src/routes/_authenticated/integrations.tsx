import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { useSlidingIndicator } from "@/components/ui/use-sliding-indicator";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import { Store, PackageCheck, Settings as SettingsIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/integrations")({
  component: IntegrationsLayout,
  staticData: { breadcrumb: "Integrations" },
  head: () => ({
    meta: [
      { title: "Integrations" },
      {
        name: "description",
        content: `Connect ${BRAND_NAME} to Google Workspace, Microsoft 365, Slack, Zoom, Zapier, and 15+ tools through the provider abstraction layer.`,
      },
    ],
  }),
});

const NAV = [
  { to: "/integrations/marketplace", label: "Marketplace", icon: Store },
  { to: "/integrations/installed", label: "Installed", icon: PackageCheck },
  { to: "/integrations/settings", label: "Settings", icon: SettingsIcon },
] as const;

/** Header copy per tab — the layout owns the single page header so child
 *  routes never stack a second sticky <AppTopbar> under the tab strip. */
const HEADERS: Record<string, { title: string; subtitle: string }> = {
  "/integrations/marketplace": {
    title: "Integrations Marketplace",
    subtitle: `Browse and connect ${ALL_PROVIDERS.length} providers across productivity, communication, storage, automation, and developer categories.`,
  },
  "/integrations/installed": {
    title: "Installed integrations",
    subtitle:
      "Manage active connections, sync status, and lifecycle for every installed integration.",
  },
  "/integrations/settings": {
    title: "Integration settings",
    subtitle: "Global defaults, credentials, and webhook behaviour for the provider layer.",
  },
};

function IntegrationsLayout() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  // Provider detail/install routes render their own header + no tab strip.
  const isDetail = /^\/integrations\/marketplace\/[^/]+/.test(pathname);
  const { containerRef, indicatorRef } = useSlidingIndicator<HTMLElement>(
    '[aria-selected="true"]',
    [pathname],
    "pill",
  );
  const header = HEADERS[pathname] ?? {
    title: "Integrations",
    subtitle: `Extensible provider layer — ${ALL_PROVIDERS.length} integrations active`,
  };

  if (isDetail) return <Outlet />;

  return (
    <>
      <AppTopbar title={header.title} subtitle={header.subtitle} />
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-4 md:px-6">
        <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <nav
            ref={containerRef}
            className="atlas-track has-indicator min-h-11 w-auto justify-start"
            role="tablist"
          >
            <span ref={indicatorRef} aria-hidden className="atlas-track-indicator" />
            {NAV.map((item) => {
              const active = pathname === item.to || pathname.startsWith(item.to + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  role="tab"
                  aria-selected={active}
                  className={cn(
                    "atlas-track-btn control-focus inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-[13.5px] [&_svg]:size-4",
                    active && "is-active",
                  )}
                >
                  <Icon className="shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div id="integrations-toolbar-slot" className="flex shrink-0 items-center gap-2" />
      </div>
      <div className="w-full max-w-7xl mx-auto">
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </>
  );
}

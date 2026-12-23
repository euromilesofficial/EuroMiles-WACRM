import { createFileRoute, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Send,
  UsersRound,
  ShieldCheck,
  Radio,
  BarChart3,
  Filter,
  ListChecks,
  GitBranch,
  LayoutTemplate,
  MessageSquareText,
  CalendarClock,
  CheckCircle2,
  Eye,
  MessageSquareReply,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useMarketingDashboard, useMarketingExtrasRealtime } from "@/hooks/use-marketing-extras";
import { useMarketingRealtime } from "@/hooks/use-marketing";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/marketing")({
  component: MarketingDashboard,
});

interface ModuleTile {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  iconTint: string;
  metric?: string;
}

function MarketingDashboard() {
  const { t: tx } = useTranslation("campaigns");
  useMarketingRealtime();
  useMarketingExtrasRealtime();
  const { data, isLoading } = useMarketingDashboard();

  const kpis = [
    {
      label: tx("marketingDashboard.messagesSent", "Messages sent"),
      value: data?.totals.sent ?? 0,
      icon: Send,
      tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    },
    {
      label: tx("marketingDashboard.deliveryRate", "Delivery rate"),
      value: pct(data?.totals.deliveryRate ?? 0),
      icon: CheckCircle2,
      tint: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
    },
    {
      label: tx("marketingDashboard.readRate", "Read rate"),
      value: pct(data?.totals.readRate ?? 0),
      icon: Eye,
      tint: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
    },
    {
      label: tx("marketingDashboard.replyRate", "Reply rate"),
      value: pct(data?.totals.replyRate ?? 0),
      icon: MessageSquareReply,
      tint: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    },
  ];

  const counts = data?.counts;
  const totals = data?.totals;

  const tiles: ModuleTile[] = [
    {
      to: "/campaigns",
      label: tx("marketingDashboard.modulesList.campaigns", "Campaigns"),
      description: tx(
        "marketingDashboard.modulesDesc.campaigns",
        "Create, target, and track multi-channel outbound campaigns.",
      ),
      icon: Send,
      iconTint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      metric: `${(counts?.campaigns ?? 0).toLocaleString()} total · ${(counts?.running ?? 0).toLocaleString()} live`,
    },
    {
      to: "/broadcasts",
      label: tx("marketingDashboard.modulesList.broadcasts", "Broadcasts"),
      description: tx(
        "marketingDashboard.modulesDesc.broadcasts",
        "Send high-volume announcements to subscriber lists.",
      ),
      icon: Radio,
      iconTint: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
      metric: `${(counts?.broadcasts ?? 0).toLocaleString()} one-time · ${(counts?.liveBroadcasts ?? 0).toLocaleString()} live`,
    },
    {
      to: "/segments",
      label: tx("marketingDashboard.modulesList.segments", "Segments"),
      description: tx(
        "marketingDashboard.modulesDesc.segments",
        "Dynamic audience filters built from live customer behavior.",
      ),
      icon: Filter,
      iconTint: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
      metric: `${(counts?.segments ?? 0).toLocaleString()} active`,
    },
    {
      to: "/audience",
      label: tx("marketingDashboard.modulesList.audience", "Audience"),
      description: tx(
        "marketingDashboard.modulesDesc.audience",
        "Browse subscriber reachability, tags, and contact profiles.",
      ),
      icon: UsersRound,
      iconTint: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
      metric: `${(counts?.optedIn ?? 0).toLocaleString()} opted in`,
    },
    {
      to: "/contact-lists",
      label: tx("marketingDashboard.modulesList.contactLists", "Contact Lists"),
      description: tx(
        "marketingDashboard.modulesDesc.contactLists",
        "Organize curated static lists for quick campaign targeting.",
      ),
      icon: ListChecks,
      iconTint: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
      metric: `${(counts?.lists ?? 0).toLocaleString()} lists`,
    },
    {
      to: "/drip",
      label: tx("marketingDashboard.modulesList.dripCampaigns", "Drip Campaigns"),
      description: tx(
        "marketingDashboard.modulesDesc.dripCampaigns",
        "Automate multi-step nurturing sequences triggered by events.",
      ),
      icon: GitBranch,
      iconTint: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
      metric: `${(counts?.activeDrips ?? 0).toLocaleString()} active`,
    },
    {
      to: "/campaign-templates",
      label: tx("marketingDashboard.modulesList.templates", "Templates"),
      description: tx(
        "marketingDashboard.modulesDesc.templates",
        "Reusable copy blocks and layouts for rapid campaign setup.",
      ),
      icon: LayoutTemplate,
      iconTint: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
      metric: `${(counts?.templates ?? 0).toLocaleString()} saved`,
    },
    {
      to: "/whatsapp-templates",
      label: tx("marketingDashboard.modulesList.whatsappTemplates", "WhatsApp Templates"),
      description: tx(
        "marketingDashboard.modulesDesc.whatsappTemplates",
        "Manage and sync Meta-approved WhatsApp message templates.",
      ),
      icon: MessageSquareText,
      iconTint: "bg-teal-500/12 text-teal-600 dark:text-teal-400",
      metric: "Meta sync",
    },
    {
      to: "/scheduling",
      label: tx("marketingDashboard.modulesList.scheduling", "Scheduling"),
      description: tx(
        "marketingDashboard.modulesDesc.scheduling",
        "Queue future send windows and monitor dispatch timing.",
      ),
      icon: CalendarClock,
      iconTint: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400",
      metric: `${(counts?.scheduled ?? 0).toLocaleString()} queued`,
    },
    {
      to: "/consent",
      label: tx("marketingDashboard.modulesList.consentCenter", "Consent Center"),
      description: tx(
        "marketingDashboard.modulesDesc.consentCenter",
        "Audit opt-in records, unsubscribes, and channel compliance.",
      ),
      icon: ShieldCheck,
      iconTint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      metric: `${(counts?.optedOut ?? 0).toLocaleString()} opted out`,
    },
    {
      to: "/campaign-analytics",
      label: tx("marketingDashboard.modulesList.analytics", "Analytics"),
      description: tx(
        "marketingDashboard.modulesDesc.analytics",
        "Inspect delivery funnels, engagement trends, and ROI.",
      ),
      icon: BarChart3,
      iconTint: "bg-purple-500/12 text-purple-600 dark:text-purple-400",
      metric: `${pct(totals?.deliveryRate ?? 0)} delivered`,
    },
  ];

  return (
    <>
      <AppTopbar
        title={tx("marketingDashboard.marketing")}
        subtitle={tx("marketingDashboard.commandCenterForCampaignsAudiences")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <div key={k.label} className="layer-2 p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="text-2xl font-display font-semibold mt-1.5 tabular-nums">
                  {isLoading
                    ? "—"
                    : typeof k.value === "number"
                      ? k.value.toLocaleString()
                      : k.value}
                </div>
              </div>
              <div className={cn("h-9 w-9 rounded-full grid place-items-center shrink-0", k.tint)}>
                <k.icon className="w-4 h-4" />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-medium uppercase text-[11px]  text-muted-foreground">
              {tx("marketingDashboard.modules")}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {tiles.length} {tx("marketingDashboard.modulesCount", "modules")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {tiles.map((tile) => (
              <Link
                key={tile.to}
                to={tile.to}
                className="group rounded-control border-2 border-border bg-card p-4 flex flex-col justify-between gap-3 transition-colors hover:border-primary/45 hover:bg-primary/[0.03] active:border-primary active:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={cn(
                      "h-10 w-10 rounded-full grid place-items-center shrink-0 transition-transform group-hover:scale-105",
                      tile.iconTint,
                    )}
                  >
                    <tile.icon className="w-4 h-4" />
                  </div>
                  {tile.metric && (
                    <Badge
                      variant="secondary"
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums"
                    >
                      {isLoading ? "…" : tile.metric}
                    </Badge>
                  )}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-base font-semibold truncate text-foreground">
                      {tile.label}
                    </span>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/60 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {tile.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="layer-2">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div className="font-medium">{tx("marketingDashboard.recentCampaigns")}</div>
            <Link
              to="/campaigns"
              className="text-[11px] font-semibold text-primary uppercase hover:underline"
            >
              {tx("marketingDashboard.viewAll")}
            </Link>
          </div>
          <div className="divide-y divide-border">
            {isLoading ? (
              <div className="p-6 text-base text-muted-foreground">
                {tx("marketingDashboard.loading")}
              </div>
            ) : (data?.campaigns ?? []).slice(0, 8).length === 0 ? (
              <div className="p-6 text-base text-muted-foreground">
                {tx("marketingDashboard.noCampaignsYet")}
              </div>
            ) : (
              (data?.campaigns ?? []).slice(0, 8).map((c: Record<string, unknown>) => {
                const cid = String(c.id ?? "");
                return (
                  <Link
                    key={cid}
                    to="/campaigns/$campaignId"
                    params={{ campaignId: cid }}
                    className="p-4 flex items-center gap-3 hover:bg-[var(--bg-row-hover)] active:bg-[var(--bg-row-active)] transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 grid place-items-center shrink-0">
                      <Send className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-base font-medium truncate">
                        {tx("marketingDashboard.campaign")} {cid.slice(0, 8)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {Number(c.total_recipients ?? 0).toLocaleString()}{" "}
                        {tx("marketingDashboard.recipients")}{" "}
                        {Number(c.sent_count ?? 0).toLocaleString()} {tx("marketingDashboard.sent")}
                      </div>
                    </div>
                    <Badge variant="secondary" className="rounded-full text-xs capitalize">
                      {String(c.status ?? "draft")}
                    </Badge>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </main>
    </>
  );
}

function pct(v: number) {
  return `${(v * 100).toFixed(1)}%`;
}

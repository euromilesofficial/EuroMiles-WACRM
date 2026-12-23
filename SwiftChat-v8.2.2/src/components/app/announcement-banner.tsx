/**
 * Platform announcements and scheduled-maintenance notices for tenants.
 *
 * Super Admin → Announcements publishes rows into `platform_announcements`;
 * RLS already lets any signed-in user read rows that are published and not
 * expired. This shows them on authenticated screens, filtered by start time,
 * audience and page, in the user's interface language (per-language
 * `translations`, English fallback). How each one looks — top banner, popup
 * or floating card; soft or solid; dismissible; icon — comes from its display
 * settings (src/lib/announcements/display.ts). Dismissal is remembered per
 * notice version in localStorage, so an edited notice shows again.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Gift,
  Info,
  Megaphone,
  Rocket,
  ShieldAlert,
  Sparkles,
  Tag,
  Wrench,
  X,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { useActiveOrganization } from "@/hooks/use-organization";
import { getMySubscription } from "@/lib/billing/plans.functions";
import { pickTranslation, type Translations } from "@/lib/i18n/languages";
import {
  readAnnouncementDisplay,
  type AnnouncementDisplay,
  type AnnouncementIconName,
} from "@/lib/announcements/display";
import { FormattedText } from "@/components/app/inbox/formatted-text";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AnnouncementSeverity = "info" | "success" | "warning" | "critical";

type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  kind: string;
  audience: string;
  cta_label: string | null;
  cta_url: string | null;
  starts_at: string | null;
  expires_at: string | null;
  updated_at: string;
  translations: Translations | null;
};

const DISMISS_KEY = "swiftchat:dismissed-announcements";
const MAX_BANNERS = 2;

function readDismissed(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DISMISS_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeDismissed(ids: Set<string>) {
  try {
    // Keep the list short: only the most recent 50 dismissals matter.
    localStorage.setItem(DISMISS_KEY, JSON.stringify(Array.from(ids).slice(-50)));
  } catch {
    /* storage full or blocked — dismissal just won't persist */
  }
}

const dismissId = (a: AnnouncementRow) => `${a.id}:${a.updated_at}`;

/** Only http(s) and in-app paths; never `javascript:` or other schemes. */
function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = url.trim();
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  return /^https?:\/\//i.test(u) ? u : null;
}

const TONE: Record<
  AnnouncementSeverity,
  { soft: string; solid: string; icon: string; Icon: typeof Info }
> = {
  info: {
    soft: "border-info/30 bg-info-muted text-foreground",
    solid: "border-info bg-info text-info-foreground",
    icon: "text-info",
    Icon: Info,
  },
  success: {
    soft: "border-success/30 bg-success-muted text-foreground",
    solid: "border-success bg-success text-success-foreground",
    icon: "text-success",
    Icon: CheckCircle2,
  },
  warning: {
    soft: "border-warning/30 bg-warning-muted text-foreground",
    solid: "border-warning bg-warning text-warning-foreground",
    icon: "text-warning",
    Icon: AlertTriangle,
  },
  critical: {
    soft: "border-danger/30 bg-danger-muted text-foreground",
    solid: "border-danger bg-danger text-danger-foreground",
    icon: "text-danger",
    Icon: AlertTriangle,
  },
};

const CUSTOM_ICONS: Record<Exclude<AnnouncementIconName, "auto">, typeof Info> = {
  megaphone: Megaphone,
  sparkles: Sparkles,
  bell: Bell,
  gift: Gift,
  tag: Tag,
  info: Info,
  alert: AlertTriangle,
  wrench: Wrench,
  check: CheckCircle2,
  rocket: Rocket,
  shield: ShieldAlert,
};

export type AnnouncementNoticeProps = {
  title: string;
  body?: string | null;
  severity: AnnouncementSeverity;
  kind?: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  display: AnnouncementDisplay;
  onDismiss?: () => void;
  className?: string;
};

/**
 * One notice as a bar or card. Used by the live banner and by the admin
 * editor's preview, so what Super Admin sees is what tenants get.
 */
export function AnnouncementNotice({
  title,
  body,
  severity,
  kind,
  ctaLabel,
  ctaUrl,
  display,
  onDismiss,
  className,
}: AnnouncementNoticeProps) {
  const { t } = useTranslation("common");
  const tone = TONE[severity] ?? TONE.info;
  const solid = display.appearance === "solid";
  const Icon =
    display.icon && display.icon !== "auto" && CUSTOM_ICONS[display.icon]
      ? CUSTOM_ICONS[display.icon]
      : kind === "maintenance"
        ? Wrench
        : severity === "info"
          ? Megaphone
          : tone.Icon;
  const href = safeHref(ctaUrl);
  const external = href ? /^https?:/i.test(href) : false;
  const isCard = display.placement !== "banner";
  const ctaStyle = display.ctaStyle ?? "link";
  const isButtonCta = ctaStyle === "button" || ctaStyle === "pill";
  return (
    <div
      role={severity === "critical" ? "alert" : "status"}
      data-area="announcement"
      data-appearance={solid ? "solid" : "soft"}
      data-placement={display.placement}
      className={cn(
        "flex items-start gap-3",
        solid ? tone.solid : tone.soft,
        isCard ? "rounded-xl border p-4 shadow-lg" : "border-b px-4 py-2.5 sm:px-6",
        className,
      )}
    >
      {display.showIcon && (
        <span data-announcement-icon-wrap="" className="mt-0.5 inline-flex shrink-0">
          <Icon
            data-announcement-icon=""
            className={cn("h-4 w-4 shrink-0", solid ? "opacity-90" : tone.icon)}
            aria-hidden
          />
        </span>
      )}
      <div className={cn("min-w-0 flex-1 text-base", isCard ? "space-y-1" : "")}>
        <p data-announcement-title="" className="font-semibold">
          {kind === "maintenance" ? `${t("announcementBanner.maintenance")}: ` : null}
          {title}
        </p>
        {body ? (
          <div data-announcement-body="">
            <FormattedText
              text={body}
              className={cn(solid ? "opacity-90" : "text-muted-foreground", !isCard && "text-sm")}
            />
          </div>
        ) : null}
        {href ? (
          <a
            href={href}
            data-announcement-cta=""
            data-cta-style={ctaStyle}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
            className={cn(
              isButtonCta
                ? cn(
                    "mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold transition-colors",
                    ctaStyle === "pill" ? "rounded-full" : "rounded-md",
                    solid
                      ? "bg-white/20 text-current hover:bg-white/30"
                      : "bg-primary text-primary-foreground hover:bg-primary/90",
                  )
                : cn(
                    "inline-block font-medium hover:underline",
                    solid ? "underline underline-offset-2" : "text-accent",
                  ),
            )}
          >
            {ctaLabel || t("announcementBanner.learnMore")}
          </a>
        ) : null}
      </div>
      {display.dismissible && onDismiss ? (
        <button
          type="button"
          data-announcement-dismiss=""
          onClick={onDismiss}
          className={cn(
            "control-focus -mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors",
            solid
              ? "hover:bg-black/10"
              : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
          )}
          aria-label={t("announcementBanner.dismiss")}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function AnnouncementBanner() {
  const { t, i18n } = useTranslation("common");
  const pathname = useLocation({ select: (l) => l.pathname });
  const { active: workspace } = useCurrentWorkspace();
  const { data: role } = useWorkspaceRole(workspace?.id);
  const { active: org } = useActiveOrganization();
  const fetchSub = useServerFn(getMySubscription);
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed());
  // Popups closed in this tab. A non-dismissible popup closes for now but
  // comes back on the next visit, so it can never lock the app.
  const [closedPopups, setClosedPopups] = useState<Set<string>>(() => new Set());

  const announcements = useQuery({
    queryKey: ["tenant-announcements"],
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<AnnouncementRow[]> => {
      const { data, error } = await sbAny(supabase)
        .from("platform_announcements")
        .select(
          "id, title, body, severity, kind, audience, cta_label, cta_url, starts_at, expires_at, updated_at, translations",
        )
        .not("published_at", "is", null)
        .order("published_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? []) as AnnouncementRow[];
    },
  });

  const needsPlan = (announcements.data ?? []).some(
    (a) => a.audience === "paid" || a.audience === "trial",
  );
  // Same query key as usePlanFeatures, so the subscription is fetched once.
  const subscription = useQuery({
    queryKey: ["my-subscription", org?.id],
    enabled: needsPlan && !!org?.id,
    staleTime: 60_000,
    queryFn: () => fetchSub({ data: { organization_id: org!.id } }),
  });

  const items = useMemo(() => {
    const now = Date.now();
    const sub = subscription.data as
      { status?: string | null; plan?: { tier?: string | null } | null } | null | undefined;
    const isTrial = sub?.status === "trialing";
    const isPaid = !!sub?.plan && sub.plan.tier !== "free" && !isTrial;
    const audienceOk = (a: AnnouncementRow) => {
      switch (a.audience) {
        case "owners":
          return role === "owner";
        case "admins":
          return role === "owner" || role === "admin";
        case "paid":
          return isPaid;
        case "trial":
          return isTrial;
        default:
          return true;
      }
    };
    const onDashboard = pathname === "/dashboard" || pathname === "/";
    return (announcements.data ?? [])
      .filter((a) => !a.starts_at || new Date(a.starts_at).getTime() <= now)
      .filter((a) => !a.expires_at || new Date(a.expires_at).getTime() > now)
      .filter(audienceOk)
      .filter((a) => !dismissed.has(dismissId(a)))
      .map((a) => ({
        row: a,
        display: readAnnouncementDisplay(a.translations as Record<string, unknown> | null),
        text: pickTranslation(a.translations, { title: a.title, body: a.body }, i18n.language),
      }))
      .filter((x) => x.display.pages === "all" || onDashboard);
  }, [announcements.data, subscription.data, role, dismissed, pathname, i18n.language]);

  if (items.length === 0) return null;

  const dismiss = (a: AnnouncementRow) => {
    const next = new Set(dismissed);
    next.add(dismissId(a));
    writeDismissed(next);
    setDismissed(next);
  };

  const banners = items.filter((x) => x.display.placement === "banner").slice(0, MAX_BANNERS);
  const cards = items.filter((x) => x.display.placement === "card").slice(0, 2);
  // One popup at a time; the next one shows after this is closed.
  const popup = items.find(
    (x) => x.display.placement === "popup" && !closedPopups.has(dismissId(x.row)),
  );
  const closePopup = (row: AnnouncementRow, remember: boolean) => {
    if (remember) dismiss(row);
    setClosedPopups((prev) => new Set(prev).add(dismissId(row)));
  };

  return (
    <>
      {banners.length > 0 && (
        <div role="region" aria-label={t("announcementBanner.region")}>
          {banners.map(({ row, display, text }) => (
            <AnnouncementNotice
              key={row.id}
              title={text.title}
              body={text.body}
              severity={row.severity}
              kind={row.kind}
              ctaLabel={row.cta_label}
              ctaUrl={row.cta_url}
              display={display}
              onDismiss={() => dismiss(row)}
            />
          ))}
        </div>
      )}
      {cards.length > 0 && (
        <div
          role="region"
          aria-label={t("announcementBanner.region")}
          className="fixed bottom-4 right-4 z-40 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 max-md:bottom-20"
        >
          {cards.map(({ row, display, text }) => (
            <AnnouncementNotice
              key={row.id}
              title={text.title}
              body={text.body}
              severity={row.severity}
              kind={row.kind}
              ctaLabel={row.cta_label}
              ctaUrl={row.cta_url}
              display={display}
              onDismiss={() => dismiss(row)}
            />
          ))}
        </div>
      )}
      {popup && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) closePopup(popup.row, popup.display.dismissible);
          }}
        >
          <DialogContent className="max-w-md gap-0 overflow-hidden p-0 [&>button.absolute]:hidden">
            <DialogTitle className="sr-only">{popup.text.title}</DialogTitle>
            <AnnouncementNotice
              title={popup.text.title}
              body={popup.text.body}
              severity={popup.row.severity}
              kind={popup.row.kind}
              ctaLabel={popup.row.cta_label}
              ctaUrl={popup.row.cta_url}
              display={{ ...popup.display, dismissible: false }}
              className="rounded-none border-0 shadow-none"
            />
            <div className="flex justify-end border-t border-[var(--hairline)] bg-background p-3">
              <Button size="sm" onClick={() => closePopup(popup.row, popup.display.dismissible)}>
                {t("announcementBanner.gotIt")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { ChatbotChannel, ChatbotChannelSetupTarget } from "@/lib/chatbots/channels";

/**
 * Type-safe TanStack Router link wrapper for `ChatbotChannelSetupTarget`,
 * avoiding raw casts across channel cards.
 */
export function ChannelSetupLink({
  target,
  className,
  children,
}: {
  target: ChatbotChannelSetupTarget;
  className?: string;
  children: ReactNode;
}) {
  if (target.to === "/api-config/$section") {
    return (
      <Link to="/api-config/$section" params={target.params} className={className}>
        {children}
      </Link>
    );
  }
  if (target.to === "/widgets") {
    return (
      <Link to="/widgets" className={className}>
        {children}
      </Link>
    );
  }
  return (
    <Link to="/livechat" className={className}>
      {children}
    </Link>
  );
}

/**
 * Quiet 1-line account readiness indicator placed directly under a channel
 * title so cards avoid heavy warning banners and duplicate setup links.
 */
export function ChannelStatusSubline({
  channel,
  accountCount,
}: {
  channel: ChatbotChannel;
  accountCount: number;
}) {
  const { t } = useTranslation("chatbots");
  const isReady = channel === "livechat" || accountCount > 0;
  const label =
    channel === "livechat"
      ? (t("channelRoutingPage.livechatReady", {
          defaultValue: "Built-in workspace inbox ready",
        }) as string)
      : accountCount > 0
        ? channel === "web"
          ? (t("channelRoutingPage.widgetsCount", {
              count: accountCount,
              defaultValue: "{{count}} widget(s) ready",
            }) as string)
          : (t("channelRoutingPage.accountsCount", {
              count: accountCount,
              defaultValue: "{{count}} account(s) connected",
            }) as string)
        : (t("channelRoutingPage.setupRequired", {
            defaultValue: "Not configured yet",
          }) as string);

  return (
    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground truncate">
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          isReady ? "bg-emerald-500" : "bg-muted-foreground/40"
        }`}
        aria-hidden="true"
      />
      <span className="truncate">{label}</span>
    </div>
  );
}

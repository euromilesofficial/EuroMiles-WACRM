/**
 * Inbound-message toast.
 *
 * A brief, self-contained notification for a new message — no page-dimming
 * overlay behind it, so it never gets in the way of whatever the agent is
 * doing. Renders through the shared `proToast.message` variant so it uses
 * the same elevated-float card, typography and timer bar as every other
 * toast in the app, instead of its own one-off dark panel.
 */
import { ChannelIcon, channelMeta } from "./channel-icon";
import { proToast } from "@/components/ui/pro-toast";

const TOAST_DURATION_MS = 3000;

/** No-op now that the toast has no backdrop; kept so existing mounts (e.g.
 *  __root.tsx) don't need touching. */
export function InboundMessageBackdrop() {
  return null;
}

/** "1 Jan 2026, 9:23 pm" — the format used across the notification panels. */
function stamp(date: Date) {
  const locale = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en";
  const day = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .toLowerCase();
  return `${day}, ${time}`;
}

export function showInboundMessageToast(args: {
  channel: string;
  rawChannel?: string | null;
  name: string;
  body: string;
  onOpen: () => void;
}) {
  const { color } = channelMeta(args.rawChannel ?? args.channel);
  proToast.message(args.name, args.body, {
    icon: (
      <ChannelIcon
        channel={args.rawChannel ?? args.channel}
        boxed
        className="h-8 w-8 ring-1 ring-[var(--control-border)]"
      />
    ),
    time: stamp(new Date()),
    color,
    duration: TOAST_DURATION_MS,
    onOpen: args.onOpen,
  });
}

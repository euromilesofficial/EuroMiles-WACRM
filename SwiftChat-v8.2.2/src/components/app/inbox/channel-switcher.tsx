import {
  ChevronDown,
  Check,
  Star,
  Flag,
  Shield,
  Clock,
  AlertTriangle,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useChannelSwitcher, type ChannelOption } from "@/hooks/use-channel-switcher";
import type { ConversationRow } from "@/hooks/use-conversations";
import { ChannelIcon } from "./channel-icon";

function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (!Number.isFinite(diffSeconds)) return "";
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });
  if (absSeconds < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffSeconds / 3600);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffSeconds / 86400);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, "month");
  return rtf.format(Math.round(diffDays / 365), "year");
}

function StatusDot({ status }: { status: ChannelOption["status"] }) {
  const cls =
    status === "active"
      ? "bg-emerald-500"
      : status === "degraded"
        ? "bg-amber-500"
        : status === "unavailable"
          ? "bg-destructive"
          : "bg-muted-foreground/50";
  return <span className={cn("inline-block h-1.5 w-1.5 rounded-full", cls)} aria-hidden />;
}

type Props = {
  conversation: ConversationRow;
  align?: "start" | "end";
  className?: string;
};

/**
 * Channel Switcher — lets an agent reply via any linked channel for the contact,
 * all inside the same conversation. Displays availability, verified state,
 * last-used, preferred / primary / fallback markers, and suggests a fallback
 * automatically when the current channel is failing.
 */
export function ChannelSwitcher({ conversation, align = "start", className }: Props) {
  const { t } = useTranslation("inbox");
  const {
    options,
    currentChannel,
    hasFailure,
    suggestedFallback,
    switchChannel,
    setChannelRole,
    isLoading,
  } = useChannelSwitcher(conversation);

  const current = options.find((o) => o.isCurrent);

  return (
    <TooltipProvider delayDuration={200}>
      <div className={cn("flex items-center gap-1.5", className)}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hdr-ghost-trigger control-focus flex h-9 items-center gap-2 px-3"
              aria-label={t("channelSwitcher.switchChannel")}
              disabled={isLoading}
            >
              {currentChannel ? (
                <>
                  <ChannelIcon
                    channel={currentChannel}
                    boxed
                    className="h-4 w-4 rounded-full"
                    iconClassName="h-full w-full"
                  />
                  <span className="text-xs font-medium">{current?.label ?? currentChannel}</span>
                  {current && <StatusDot status={current.status} />}
                </>
              ) : (
                <span className="text-xs">{t("channelSwitcher.channel")}</span>
              )}
              <ChevronDown className="select-chevron h-3 w-3 opacity-60" />
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align={align} className="w-80">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>{t("channelSwitcher.replyVia")}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {t("channelSwitcher.available", {
                  count: options.filter((o) => o.canReply).length,
                })}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />

            {options.length === 0 && (
              <div className="px-2 py-4 text-xs text-muted-foreground">
                {t("channelSwitcher.empty")}
              </div>
            )}

            {options.map((opt) => (
              <ChannelRow
                key={opt.channel}
                opt={opt}
                onSelect={() => !opt.isCurrent && opt.canReply && switchChannel.mutate(opt)}
                onRole={(role, enabled) =>
                  setChannelRole.mutate({ role, channel: opt.channel, enabled })
                }
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {hasFailure && suggestedFallback && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                size="sm"
                className="gap-1.5 animate-fade-in"
                onClick={() => switchChannel.mutate(suggestedFallback)}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-xs">
                  {t("channelSwitcher.tryFallback", { channel: suggestedFallback.label })}
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs max-w-[220px]">
              {t("channelSwitcher.fallbackTooltip", { channel: suggestedFallback.label })}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
}

function ChannelRow({
  opt,
  onSelect,
  onRole,
}: {
  opt: ChannelOption;
  onSelect: () => void;
  onRole: (role: "preferred" | "primary" | "fallback", enabled: boolean) => void;
}) {
  const { t, i18n } = useTranslation("inbox");
  const disabled = !opt.canReply && !opt.isCurrent;

  return (
    <div
      className={cn(
        "chan-row flex min-w-0 items-start gap-2.5 px-2.5 py-2",
        !disabled && "cursor-pointer",
        opt.isCurrent && "is-active",
      )}
      role="button"
      tabIndex={0}
      aria-disabled={disabled}
      onClick={disabled ? undefined : onSelect}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <ChannelIcon
        channel={opt.channel}
        boxed
        className={cn(
          "mt-0.5 h-5 w-5 rounded-full ring-1 ring-inset ring-border/60",
          opt.isCurrent && "ring-2 ring-accent/50",
          disabled && "opacity-50",
        )}
        iconClassName="h-full w-full"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-base font-medium truncate">{opt.label}</span>
          <StatusDot status={opt.status} />
          {opt.isCurrent && (
            <Badge variant="secondary" className="h-5 px-1 text-xs gap-0.5 leading-[normal]">
              {t("channelSwitcher.badges.active")}
            </Badge>
          )}
          {opt.isPreferred && (
            <Badge variant="outline" className="h-5 px-1 text-xs gap-0.5 leading-[normal]">
              <Star className="h-3 w-3" /> {t("channelSwitcher.badges.preferred")}
            </Badge>
          )}
          {opt.isPrimary && !opt.isCurrent && (
            <Badge variant="outline" className="h-5 px-1 text-xs gap-0.5 leading-[normal]">
              <Shield className="h-3 w-3" /> {t("channelSwitcher.badges.primary")}
            </Badge>
          )}
          {opt.isFallback && (
            <Badge variant="outline" className="h-5 px-1 text-xs gap-0.5 leading-[normal]">
              <Flag className="h-3 w-3" /> {t("channelSwitcher.badges.fallback")}
            </Badge>
          )}
          {opt.isLastUsed && !opt.isCurrent && (
            <Badge variant="outline" className="h-5 px-1 text-xs gap-0.5 leading-[normal]">
              <Clock className="h-3 w-3" /> {t("channelSwitcher.badges.lastUsed")}
            </Badge>
          )}
          {opt.verified && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Check
                  className="h-3 w-3 text-emerald-500"
                  aria-label={t("channelSwitcher.verifiedIdentity")}
                />
              </TooltipTrigger>
              <TooltipContent side="right" className="text-xs">
                {t("channelSwitcher.verifiedIdentity")}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate mt-0.5">
          {opt.externalId && <span className="mr-2">{opt.externalId}</span>}
          {opt.lastUsedAt && (
            <span className="mr-2">
              {t("channelSwitcher.lastReply", {
                time: formatRelativeTime(opt.lastUsedAt, i18n.language || "en"),
              })}
            </span>
          )}
          {/* The current channel is proven reachable — this conversation is
              already happening on it — so "no connected account" would be
              misleading here even if no channel_accounts row was found. */}
          {!opt.isCurrent && !opt.canReply && !opt.hasAccount && (
            <span>{t("channelSwitcher.noConnectedAccount")}</span>
          )}
          {opt.statusReason && opt.status !== "active" && (
            <span className="ml-1 text-amber-600">· {opt.statusReason}</span>
          )}
        </div>
      </div>

      <DropdownMenuSub>
        {/*
         * The shared SubTrigger always appends a trailing ChevronRight
         * ("opens a submenu to the right") after its children. That's meant
         * for full-width rows where `ml-auto` pushes it to the far edge; in
         * this icon-only 24px box it had nowhere to go and overlapped the
         * "..." dots. `[&>svg:last-child]:hidden` drops just that chevron
         * here — the three dots alone are enough to say "more options".
         */}
        <DropdownMenuSubTrigger
          className="h-7 w-7 shrink-0 p-0 flex items-center justify-center rounded hover:bg-muted [&>svg:last-child]:hidden"
          onClick={(e) => e.stopPropagation()}
          aria-label={t("channelSwitcher.moreOptions")}
        >
          <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent backLabel={opt.label}>
          <DropdownMenuItem onSelect={() => onRole("preferred", !opt.isPreferred)}>
            <Star className="h-3.5 w-3.5" />
            {opt.isPreferred
              ? t("channelSwitcher.actions.removePreferred")
              : t("channelSwitcher.actions.markPreferred")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onRole("primary", !opt.isPrimary)}>
            <Shield className="h-3.5 w-3.5" />
            {opt.isPrimary
              ? t("channelSwitcher.actions.unsetPrimary")
              : t("channelSwitcher.actions.setPrimary")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onRole("fallback", !opt.isFallback)}>
            <Flag className="h-3.5 w-3.5" />
            {opt.isFallback
              ? t("channelSwitcher.actions.unsetFallback")
              : t("channelSwitcher.actions.setFallback")}
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </div>
  );
}

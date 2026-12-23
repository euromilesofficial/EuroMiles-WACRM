import { useTranslation } from "react-i18next";
import { Bell, BellOff, CircleDot, WifiOff, RefreshCcw, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useRealtimeMessaging, type ConnectionState } from "@/hooks/use-realtime-messaging";

const STATUS_LABEL_KEYS = {
  connected: "realtimeStatus.states.connected",
  reconnecting: "realtimeStatus.states.reconnecting",
  offline: "realtimeStatus.states.offline",
  paused: "realtimeStatus.states.paused",
  connecting: "realtimeStatus.states.connecting",
} as const satisfies Record<ConnectionState, string>;

export function RealtimeStatusIndicator({
  className,
  flat = false,
}: {
  className?: string;
  /** Borderless, full-width stacked rows for use inside a menu/panel, instead
   * of the default compact chip meant for a toolbar. */
  flat?: boolean;
}) {
  const { t } = useTranslation("inbox");
  const {
    connectionState,
    onlineUsers,
    notificationsPermission,
    requestDesktopNotifications,
    pendingOfflineCount,
  } = useRealtimeMessaging();

  const onlineCount = Object.keys(onlineUsers).length;

  const dot =
    connectionState === "connected"
      ? "bg-emerald-500"
      : connectionState === "reconnecting"
      ? "bg-amber-500 animate-pulse"
      : connectionState === "offline"
      ? "bg-destructive"
      : connectionState === "paused"
      ? "bg-muted-foreground"
      : "bg-muted-foreground animate-pulse";

  const label = t(STATUS_LABEL_KEYS[connectionState]);

  const Icon =
    connectionState === "offline" || connectionState === "paused"
      ? WifiOff
      : connectionState === "reconnecting"
      ? RefreshCcw
      : CircleDot;

  const showNotificationRow =
    notificationsPermission !== "unsupported" && notificationsPermission !== "granted";

  const notificationText =
    notificationsPermission === "denied"
      ? t("realtimeStatus.notificationsBlocked")
      : t("realtimeStatus.enableNotifications");

  if (flat) {
    return (
      <div className={cn("flex flex-col gap-1.5", className)}>
        <div className="flex items-center gap-2 text-xs">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className={cn("absolute inset-0 rounded-full opacity-60", dot)} />
            <span className={cn("relative h-2 w-2 rounded-full", dot)} />
          </span>
          <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="font-medium">{label}</span>
          {onlineCount > 0 && connectionState === "connected" && (
            <span className="text-muted-foreground">
              · {t("realtimeStatus.teammatesOnline", { count: onlineCount })}
            </span>
          )}
        </div>

        {pendingOfflineCount > 0 && (
          <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
            <CloudUpload className="h-3.5 w-3.5 shrink-0" />
            <span>{t("realtimeStatus.messagesQueuedForRetry", { count: pendingOfflineCount })}</span>
          </div>
        )}

        {showNotificationRow && (
          <button
            type="button"
            onClick={() => void requestDesktopNotifications()}
            className="flex items-center gap-2 rounded-[8px] px-1.5 py-1 -mx-1 text-xs text-muted-foreground hover:bg-muted hover:text-accent-foreground"
          >
            {notificationsPermission === "denied" ? (
              <BellOff className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Bell className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{notificationText}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className={cn("flex items-center gap-1.5", className)}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--control-border)] bg-[var(--bg-layer-2)] px-2.5 py-1 text-xs font-medium">
              <span className={cn("relative flex h-2 w-2")}>
                <span
                  className={cn(
                    "absolute inset-0 rounded-full opacity-60",
                    dot,
                  )}
                />
                <span className={cn("relative rounded-full h-2 w-2", dot)} />
              </span>
              <Icon className="h-3 w-3 text-muted-foreground" />
              <span>{label}</span>
              {onlineCount > 0 && connectionState === "connected" && (
                <span className="text-muted-foreground">· {onlineCount}</span>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            <div className="font-medium">{label}</div>
            <div className="text-white/80">
              {t("realtimeStatus.teammatesOnline", { count: onlineCount })}
            </div>
          </TooltipContent>
        </Tooltip>

        {pendingOfflineCount > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1 rounded-control border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                <CloudUpload className="h-3 w-3" />
                {pendingOfflineCount}
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              {t("realtimeStatus.queuedForRetry", { count: pendingOfflineCount })}
            </TooltipContent>
          </Tooltip>
        )}

        {showNotificationRow && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                onClick={() => void requestDesktopNotifications()}
                aria-label={t("realtimeStatus.enableNotifications")}
              >
                {notificationsPermission === "denied" ? (
                  <BellOff className="h-3.5 w-3.5" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              {notificationText}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
}

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Pro UI toast studio — the 10 variants from the design system plus one
 * app-specific addition (`message`, for inbound conversation notifications),
 * rendered through sonner (`toast.custom`) so stacking, swipe, position and
 * the 3-toast cap come from the app-wide <Toaster /> in src/components/ui/sonner.
 *
 *   proToast.mint("Sent to Legal Agent")
 *   proToast.error("Sync failed", { description: "…", onRetry: retry })
 *   proToast.undo("Archived thread", { onUndo })
 *   const p = proToast.progress("Syncing…"); p.update(60); p.done();
 *   proToast.message("Febry", "oke sir i try", { icon: <ChannelIcon ... />, onOpen })
 */
type Id = string | number;
type Base = { description?: React.ReactNode; duration?: number; timer?: boolean };

const DEFAULT_MS = 4400;
const card =
  "pro-toast-custom elevated-float relative w-[min(400px,calc(100vw-24px))] overflow-hidden";

function Close({ id }: { id: Id }) {
  return (
    <Button
      type="button"
      variant="close"
      size="iconXS"
      aria-label="Dismiss"
      onClick={() => toast.dismiss(id)}
      className="shrink-0 text-muted-foreground"
    >
      <X width={14} height={14} className="h-3.5 w-3.5" />
    </Button>
  );
}

function Timer({ ms, show, color }: { ms: number; show?: boolean; color?: string }) {
  if (show === false) return null;
  return (
    <div
      className="toast-timer-bar"
      style={{
        ["--toast-duration" as string]: `${ms}ms`,
        ...(color ? { backgroundColor: color } : null),
      }}
    />
  );
}

function IconCard({
  id,
  badge,
  icon,
  title,
  description,
  action,
  ms,
  timer,
}: {
  id: Id;
  badge: string;
  icon: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  ms: number;
  timer?: boolean;
}) {
  return (
    <div className={cn(card, "p-4")}>
      <div className="flex items-start gap-3">
        <div
          className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]", badge)}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold text-foreground">{title}</div>
          {description != null && (
            <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
          )}
        </div>
        {action ?? <Close id={id} />}
      </div>
      {!action && <Timer ms={ms} show={timer} />}
    </div>
  );
}

const ICON = { width: 16, height: 16, className: "h-4 w-4" } as const;

export const proToast = {
  /** 1. Mint confirmation pill. */
  mint(title: React.ReactNode, opts: Base = {}) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <div className="pro-toast-custom mint-pill-toast flex w-[min(400px,calc(100vw-24px))] items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 {...ICON} className="h-4 w-4 shrink-0" />
            <div className="truncate text-[13px] font-medium">
              {title}
              {opts.description != null && <> · {opts.description}</>}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => toast.dismiss(id)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X width={14} height={14} className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
      { duration: ms },
    );
  },
  /** 2. Brand action toast with brand orb + timer hairline. */
  brand(title: React.ReactNode, opts: Base = {}) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <IconCard
          id={id}
          ms={ms}
          timer={opts.timer}
          badge="brand-orb !rounded-full text-[13px] font-bold"
          icon="✦"
          title={title}
          description={opts.description}
        />
      ),
      { duration: ms },
    );
  },
  /** 3. Elevated info card. */
  info(title: React.ReactNode, opts: Base = {}) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <IconCard
          id={id}
          ms={ms}
          timer={opts.timer}
          badge="badge-soft-blue"
          icon={<Info {...ICON} />}
          title={title}
          description={opts.description}
        />
      ),
      { duration: ms },
    );
  },
  /** 4. Warning notice. */
  warning(title: React.ReactNode, opts: Base = {}) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <IconCard
          id={id}
          ms={ms}
          timer={opts.timer}
          badge="badge-soft-amber"
          icon={<AlertTriangle {...ICON} />}
          title={title}
          description={opts.description}
        />
      ),
      { duration: ms },
    );
  },
  /** 5. Error / destructive toast with optional Retry. */
  error(title: React.ReactNode, opts: Base & { onRetry?: () => void } = {}) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <IconCard
          id={id}
          ms={ms}
          badge="badge-soft-rose"
          icon={<XCircle {...ICON} />}
          title={title}
          description={opts.description}
          action={
            opts.onRetry ? (
              <Button
                type="button"
                variant="light"
                size="xs"
                onClick={() => {
                  toast.dismiss(id);
                  opts.onRetry?.();
                }}
                className="shrink-0"
              >
                Retry
              </Button>
            ) : undefined
          }
        />
      ),
      { duration: ms },
    );
  },
  /** 6. Undo action toast. */
  undo(title: React.ReactNode, opts: { onUndo: () => void; duration?: number; label?: string }) {
    return toast.custom(
      (id) => (
        <div className={cn(card, "flex items-center justify-between gap-3 p-3.5")}>
          <div className="pl-1 text-[13px] font-medium text-foreground">{title}</div>
          <Button
            type="button"
            variant="dark"
            size="xs"
            onClick={() => {
              toast.dismiss(id);
              opts.onUndo();
            }}
            className="shrink-0"
          >
            {opts.label ?? "Undo"}
          </Button>
        </div>
      ),
      { duration: opts.duration ?? DEFAULT_MS },
    );
  },
  /** 7. Async progress toast. Returns a controller. */
  progress(title: React.ReactNode, initial = 0) {
    const id = `pro-progress-${Date.now()}`;
    const render = (pct: number, label: React.ReactNode) =>
      toast.custom(
        () => (
          <div className={cn(card, "space-y-2.5 p-4")}>
            <div className="flex items-center justify-between">
              <span className="text-[13.5px] font-semibold text-foreground">{label}</span>
              <span className="font-mono text-xs text-muted-foreground">{Math.round(pct)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-recessed)] bg-card border">
              <div
                className="h-full rounded-full bg-brand transition-all duration-700"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ),
        { id, duration: Infinity },
      );
    render(initial, title);
    return {
      id,
      update: (pct: number, label: React.ReactNode = title) =>
        render(Math.max(0, Math.min(100, pct)), label),
      done: (label: React.ReactNode = title) => {
        render(100, label);
        setTimeout(() => toast.dismiss(id), 1200);
      },
      dismiss: () => toast.dismiss(id),
    };
  },
  /** 8. Agent / person message toast with avatar. */
  agent(
    name: string,
    message: React.ReactNode,
    opts: { avatar?: React.ReactNode; time?: string; duration?: number; timer?: boolean } = {},
  ) {
    const ms = opts.duration ?? DEFAULT_MS;
    const initials = name
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return toast.custom(
      () => (
        <div className={cn(card, "p-4")}>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-600 text-xs font-semibold text-white">
              {opts.avatar ?? initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-semibold text-foreground">{name}</span>
                <span className="text-xs text-muted-foreground">{opts.time ?? "Just now"}</span>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">{message}</div>
            </div>
          </div>
          <Timer ms={ms} show={opts.timer} />
        </div>
      ),
      { duration: ms },
    );
  },
  /** 9. Dark monochrome micro pill. */
  pill(label: React.ReactNode, opts: { duration?: number } = {}) {
    return toast.custom(
      () => (
        <div className="pro-toast-custom dark-micro-pill inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium">
          <span className="h-2 w-2 rounded-full bg-brand" />
          <span>{label}</span>
        </div>
      ),
      { duration: opts.duration ?? 2600 },
    );
  },
  /** 10. Multi-action approval toast. */
  approval(
    title: React.ReactNode,
    opts: {
      description?: React.ReactNode;
      onApprove: () => void;
      onDismiss?: () => void;
      approveLabel?: string;
      dismissLabel?: string;
    },
  ) {
    return toast.custom(
      (id) => (
        <div className={cn(card, "space-y-3 p-4")}>
          <div>
            <div className="text-[13.5px] font-semibold text-foreground">{title}</div>
            {opts.description != null && (
              <div className="mt-0.5 text-xs text-muted-foreground">{opts.description}</div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="dark"
              size="xs"
              onClick={() => {
                toast.dismiss(id);
                opts.onApprove();
              }}
            >
              {opts.approveLabel ?? "Approve"}
            </Button>
            <Button
              type="button"
              variant="light"
              size="xs"
              onClick={() => {
                toast.dismiss(id);
                opts.onDismiss?.();
              }}
            >
              {opts.dismissLabel ?? "Dismiss"}
            </Button>
          </div>
        </div>
      ),
      { duration: Infinity },
    );
  },
  /** 11. Inbound conversation message — icon, name + time, 2-line body, and text actions. */
  message(
    name: React.ReactNode,
    body: React.ReactNode,
    opts: {
      icon: React.ReactNode;
      time?: string;
      color?: string;
      onOpen: () => void;
      onDismiss?: () => void;
      duration?: number;
      timer?: boolean;
    },
  ) {
    const ms = opts.duration ?? DEFAULT_MS;
    return toast.custom(
      (id) => (
        <div className={cn(card, "p-3.5")}>
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full">
              {opts.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[13.5px] font-semibold text-foreground">{name}</span>
                {opts.time && (
                  <span className="shrink-0 text-xs text-muted-foreground">{opts.time}</span>
                )}
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{body}</p>
              <div className="mt-2 flex items-center gap-3 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(id);
                    opts.onOpen();
                  }}
                  className="text-accent underline-offset-2 hover:underline"
                >
                  Open conversation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(id);
                    opts.onDismiss?.();
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <Close id={id} />
          </div>
          <Timer ms={ms} show={opts.timer} color={opts.color} />
        </div>
      ),
      { duration: ms },
    );
  },
  dismiss: (id?: Id) => toast.dismiss(id),
};

import * as React from "react";
import { AlertTriangle, Eye, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

export const OP_STATUS_TONE: Record<string, string> = {
  active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  connected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  published: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  approved: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  won: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  accepted: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  qualified: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  converted: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  completed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  resolved: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  done: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  verified: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  open: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  new: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  running: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  scheduled: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  in_progress: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  planning: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  sent: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  paused: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  on_hold: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  review: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  working: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  nurturing: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  overdue: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  draft: "bg-muted text-muted-foreground border-[var(--hairline)]",
  backlog: "bg-muted text-muted-foreground border-[var(--hairline)]",
  todo: "bg-muted text-muted-foreground border-[var(--hairline)]",
  archived: "bg-muted text-muted-foreground border-[var(--hairline)]",
  closed: "bg-muted text-muted-foreground border-[var(--hairline)]",
  not_required: "bg-muted text-muted-foreground border-[var(--hairline)]",
  disabled: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  lost: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  void: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  cancelled: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  unqualified: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  urgent: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  high: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
};

export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diff = Date.now() - ts;
  if (diff < 0) return `in ${Math.max(1, Math.round(-diff / 86_400_000))}d`;
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function fmtAmount(amount: number | null | undefined, currency = "USD"): string {
  const n = Number(amount ?? 0);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString()}`;
  }
}

export function OpKpiCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: string | null;
  icon: React.ComponentType<{ className?: string }>;
  tone?: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{label}</span>
          <Icon className={`w-4 h-4 shrink-0 ${tone ?? "text-muted-foreground"}`} />
        </div>
        {value === null ? (
          <Skeleton className="h-7 w-16 mt-2" />
        ) : (
          <div className="text-2xl font-semibold mt-1">{value}</div>
        )}
        {hint && <div className="text-xs text-muted-foreground mt-1 truncate">{hint}</div>}
      </CardContent>
    </Card>
  );
}

export function OpErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="border-destructive/30">
      <CardContent className="p-6 text-base">
        <div className="flex items-center gap-2 text-destructive font-medium">
          <AlertTriangle className="w-4 h-4" />
          Failed to load module data
        </div>
        <p className="text-muted-foreground mt-1">{message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

export function OpNoticesBanner({ notices }: { notices: string[] }) {
  if (!notices.length) return null;
  return (
    <Card className="border-amber-500/30 bg-amber-500/5">
      <CardContent className="p-3.5 text-xs text-muted-foreground flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-medium text-foreground">Schema notice: </span>
          {notices.slice(0, 3).join(" · ")}
        </div>
      </CardContent>
    </Card>
  );
}

export function OpInspectDialog({
  open,
  onClose,
  title,
  subtitle,
  status,
  reason,
  fields,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  status?: string | null;
  reason?: string | null;
  fields: Array<{ label: string; value: string | number | boolean | null | undefined }>;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-muted-foreground" />
            <span className="truncate">{title}</span>
          </DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {status && (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Status:</span>
              <Badge variant="outline" className={OP_STATUS_TONE[status] ?? ""}>
                {status}
              </Badge>
            </div>
          )}
          {reason && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-rose-600 dark:text-rose-400">
              {reason}
            </div>
          )}
          <div className="space-y-1.5 rounded-lg border border-[var(--hairline)] p-3">
            {fields
              .filter((f) => f.value !== undefined && f.value !== null && f.value !== "")
              .map((f) => (
                <div key={f.label} className="flex items-start justify-between gap-4">
                  <span className="text-muted-foreground shrink-0">{f.label}</span>
                  <span className="font-mono text-right break-all">{String(f.value)}</span>
                </div>
              ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

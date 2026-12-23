import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, RotateCcw, Trash2, ShieldCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  clearTelegramWebhookEvents,
  listTelegramWebhookEvents,
  retryTelegramWebhookEvent,
  type TelegramWebhookEvent,
} from "@/lib/telegram/webhook-events.functions";
import { useTranslation } from "react-i18next";

const FILTERS = [
  { id: "", labelKey: "telegramWebhookEventsPanel.filterAll" },
  { id: "failed", labelKey: "telegramWebhookEventsPanel.filterFailed" },
  { id: "unauthorized", labelKey: "telegramWebhookEventsPanel.filterUnauthorized" },
  { id: "processed", labelKey: "telegramWebhookEventsPanel.filterProcessed" },
  { id: "ignored", labelKey: "telegramWebhookEventsPanel.filterIgnored" },
] as const;

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "failed" || status === "unauthorized") return "destructive";
  if (status === "processed") return "default";
  return "secondary";
}

export function TelegramWebhookEventsPanel({ workspaceId }: { workspaceId: string | null }) {
  const { t } = useTranslation("channels");
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("");

  const eventsQuery = useQuery({
    queryKey: ["telegram-webhook-events", workspaceId, status],
    enabled: !!workspaceId,
    queryFn: async () => {
      const res = await listTelegramWebhookEvents({
        data: { workspaceId: workspaceId as string, status: status || null, limit: 50 },
      });
      return res.events as TelegramWebhookEvent[];
    },
  });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["telegram-webhook-events", workspaceId] });

  const retry = useMutation({
    mutationFn: async (eventId: string) => retryTelegramWebhookEvent({ data: { eventId } }),
    onSuccess: (r) => {
      if (r.status === "processed")
        toast.success(t("telegramWebhookEventsPanel.toastEventReProcessedIntoThe"));
      else if (r.status === "ignored")
        toast.info(t("telegramWebhookEventsPanel.toastNothingToIngestInThis"));
      else toast.error(r.error ?? "Retry failed");
      void invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const clear = useMutation({
    mutationFn: async () =>
      clearTelegramWebhookEvents({ data: { workspaceId: workspaceId as string } }),
    onSuccess: () => {
      toast.success(t("telegramWebhookEventsPanel.toastWebhookEventLogCleared"));
      void invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const events = eventsQuery.data ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <CardTitle className="text-base">
            {t("telegramWebhookEventsPanel.webhookEventLog")}
          </CardTitle>
          <CardDescription>
            {t("telegramWebhookEventsPanel.everyIncomingTelegramUpdateWith")}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Select value={status || "all"} onValueChange={(v) => setStatus(v === "all" ? "" : v)}>
            <SelectTrigger
              className="w-[155px]"
              aria-label={t("telegramWebhookEventsPanel.filterByStatus")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((f) => (
                <SelectItem key={f.id || "all"} value={f.id || "all"}>
                  {t(f.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="default"
            variant="outline"
            onClick={() => void eventsQuery.refetch()}
            disabled={eventsQuery.isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${eventsQuery.isFetching ? "animate-spin" : ""}`}
            />
            {t("telegramWebhookEventsPanel.refresh")}
          </Button>
          <Button
            size="default"
            variant="ghost"
            onClick={() => clear.mutate()}
            disabled={clear.isPending || events.length === 0}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
            {t("telegramWebhookEventsPanel.clear")}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {eventsQuery.isLoading ? (
          <p className="text-base text-muted-foreground">
            {t("telegramWebhookEventsPanel.loadingEvents")}
          </p>
        ) : events.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {t("telegramWebhookEventsPanel.noWebhookEventsRecordedYet")}
          </p>
        ) : (
          <div className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
            {events.map((e) => (
              <div key={e.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(e.status)} className="text-xs">
                      {e.status}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      {e.verified ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
                      )}
                      {e.verified ? "Signature verified" : "Verification failed"}
                    </span>
                    {e.update_id != null && (
                      <span className="text-xs text-muted-foreground">
                        {t("telegramWebhookEventsPanel.update", { update_id: e.update_id })}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {new Date(e.created_at).toLocaleString()}
                    </span>
                    {e.retry_count > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {t("telegramWebhookEventsPanel.retr", { retry_count: e.retry_count })}
                        {e.retry_count === 1 ? "y" : "ies"}
                      </span>
                    )}
                  </div>
                  {e.error_message && (
                    <p className="mt-1 text-xs text-destructive [overflow-wrap:anywhere]">
                      {e.error_message}
                    </p>
                  )}
                </div>
                {(e.status === "failed" || e.status === "ignored") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => retry.mutate(e.id)}
                    disabled={retry.isPending}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                    {t("telegramWebhookEventsPanel.retry")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

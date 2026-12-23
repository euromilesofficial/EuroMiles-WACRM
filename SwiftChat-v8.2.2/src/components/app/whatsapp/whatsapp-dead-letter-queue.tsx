/**
 * WhatsApp webhook dead-letter queue.
 *
 * Lists envelopes that exhausted their automatic retries (or are still in
 * the backoff window) and lets a workspace admin inspect the raw payload
 * and requeue them for another processing pass.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchBox } from "@/shared/components/search-box";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { useChannelAccounts, type ChannelAccountRow } from "@/hooks/use-channel-accounts";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  listWhatsAppFailedWebhooks,
  retryWhatsAppWebhookEvents,
  type FailedWebhookRow,
  type FailedWebhookSummary,
} from "@/lib/messaging/webhook-stats.functions";
import { useTranslation } from "react-i18next";

function relative(ts: string | null | undefined) {
  if (!ts) return "—";
  try {
    return formatDistanceToNow(new Date(ts), { addSuffix: true });
  } catch {
    return ts;
  }
}

export function WhatsAppDeadLetterQueue({ limit = 100 }: { limit?: number }) {
  const { t } = useTranslation("whatsapp");
  const { data: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;
  const { data: accountsData } = useChannelAccounts(workspaceId);
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<string[]>([]);
  const [inspecting, setInspecting] = useState<FailedWebhookRow | null>(null);
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState<"all" | "dead_lettered" | "retrying">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const accountNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of (accountsData?.accounts ?? []) as unknown as ChannelAccountRow[]) {
      m.set(a.id, a.display_name ?? a.id);
    }
    return m;
  }, [accountsData?.accounts]);

  const listFn = useServerFn(listWhatsAppFailedWebhooks);
  const retryFn = useServerFn(retryWhatsAppWebhookEvents);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["whatsapp-webhook-dead-letters", workspaceId, limit],
    queryFn: () => listFn({ data: { workspaceId: workspaceId!, limit, includePayload: true } }),
    enabled: !!workspaceId,
    refetchInterval: 60_000,
  });

  const events: FailedWebhookRow[] = useMemo(() => data?.events ?? [], [data?.events]);
  const summary: FailedWebhookSummary | undefined = data?.summary;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (stateFilter === "dead_lettered" && !e.dead_letter_at) return false;
      if (stateFilter === "retrying" && e.dead_letter_at) return false;
      if (!q) return true;
      const accountName = e.channel_account_id
        ? (accountNames.get(e.channel_account_id) ?? "Unmatched")
        : "Unmatched";
      return [
        accountName,
        e.event_type ?? "",
        e.last_error_kind ?? "",
        e.last_error ?? "",
        e.process_error ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [events, stateFilter, search, accountNames]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  const retry = useMutation({
    mutationFn: (vars: { eventIds?: string[]; allDeadLettered?: boolean }) =>
      retryFn({ data: { workspaceId: workspaceId!, runNow: true, ...vars } }),
    onSuccess: (result) => {
      toast.success(result.message);
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ["whatsapp-webhook-dead-letters"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-webhook-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-webhook-stats"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof Error ? err.message : "Could not reprocess these envelopes."),
  });

  const pageIds = useMemo(() => visible.map((e) => e.id), [visible]);
  const pageSelectedCount = pageIds.filter((id) => selected.includes(id)).length;
  const allPageSelected = visible.length > 0 && pageSelectedCount === visible.length;
  const somePageSelected = pageSelectedCount > 0 && !allPageSelected;
  const togglePage = () =>
    setSelected((prev) => {
      if (allPageSelected) return prev.filter((id) => !pageIds.includes(id));
      return Array.from(new Set([...prev, ...pageIds]));
    });
  const toggleOne = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-medium text-base flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-muted-foreground" />{" "}
            {t("whatsAppDeadLetterQueue.failedDeadLetteredWebhooks")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("whatsAppDeadLetterQueue.envelopesRetryAutomaticallyWithExpon")}
          </p>
        </div>
        {summary && summary.total > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="destructive">
              {t("whatsAppDeadLetterQueue.deadLettered", { deadLettered: summary.deadLettered })}
            </Badge>
            <Badge variant="secondary">
              {t("whatsAppDeadLetterQueue.awaitingRetry", { retrying: summary.retrying })}
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search account, event, or failure reason..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={stateFilter}
          onValueChange={(next) => {
            setStateFilter(next as "all" | "dead_lettered" | "retrying");
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            <SelectItem value="dead_lettered">Dead-lettered</SelectItem>
            <SelectItem value="retrying">Awaiting retry</SelectItem>
          </SelectContent>
        </Select>
        <Button
          size="icon"
          variant="outline"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-10 w-10 shrink-0"
          aria-label={t("whatsAppDeadLetterQueue.refresh")}
        >
          {isFetching ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
        </Button>
        <Button
          variant="outline"
          className="h-10 gap-1.5"
          disabled={selected.length === 0 || retry.isPending}
          onClick={() => retry.mutate({ eventIds: selected })}
        >
          {retry.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RotateCcw className="w-4 h-4" />
          )}
          {t("whatsAppDeadLetterQueue.reprocessSelected")}
          {selected.length > 0 ? ` (${selected.length})` : ""}
        </Button>
        <Button
          className="h-10 gap-1.5"
          disabled={!summary?.deadLettered || retry.isPending}
          onClick={() => retry.mutate({ allDeadLettered: true })}
        >
          <RotateCcw className="w-4 h-4" />
          {t("whatsAppDeadLetterQueue.reprocessAllDeadLettered")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : events.length === 0 ? (
        <Alert>
          <CheckCircle2 className="w-4 h-4" />
          <AlertTitle>{t("whatsAppDeadLetterQueue.noFailedWebhooks")}</AlertTitle>
          <AlertDescription>
            {t("whatsAppDeadLetterQueue.everyInboundEnvelopeHasBeen")}
          </AlertDescription>
        </Alert>
      ) : filtered.length === 0 ? (
        <Alert>
          <AlertTriangle className="w-4 h-4" />
          <AlertTitle>No matching failed events</AlertTitle>
          <AlertDescription>Try adjusting your search query or state filter.</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-3">
          <div className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-recessed)] text-muted-foreground border-b border-[var(--hairline)]">
                <tr className="text-left">
                  <th className="px-3 py-2.5 w-8">
                    <Checkbox
                      checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
                      onCheckedChange={togglePage}
                      aria-label={t("whatsAppDeadLetterQueue.selectAll")}
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppDeadLetterQueue.received")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppDeadLetterQueue.account")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">{t("whatsAppDeadLetterQueue.event")}</th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppDeadLetterQueue.attempts")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">{t("whatsAppDeadLetterQueue.state")}</th>
                  <th className="px-3 py-2.5 font-medium">{t("whatsAppDeadLetterQueue.error")}</th>
                  <th className="px-3 py-2.5 font-medium text-right">
                    {t("whatsAppDeadLetterQueue.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((e) => (
                  <tr
                    key={e.id}
                    className="border-t border-[var(--hairline)] first:border-t-0 align-top"
                  >
                    <td className="px-3 py-2.5">
                      <Checkbox
                        checked={selected.includes(e.id)}
                        onCheckedChange={() => toggleOne(e.id)}
                        aria-label={t("whatsAppDeadLetterQueue.selectEnvelope")}
                      />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{relative(e.received_at)}</td>
                    <td className="px-3 py-2.5">
                      {e.channel_account_id
                        ? (accountNames.get(e.channel_account_id) ?? "Unmatched")
                        : "Unmatched"}
                    </td>
                    <td className="px-3 py-2.5 font-mono">{e.event_type ?? "—"}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {e.attempts ?? 0}/{e.max_attempts ?? 8}
                    </td>
                    <td className="px-3 py-2.5">
                      {e.dead_letter_at ? (
                        <Badge variant="destructive" className="text-xs">
                          {t("whatsAppDeadLetterQueue.deadLetter")} {relative(e.dead_letter_at)}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          {t("whatsAppDeadLetterQueue.retry")} {relative(e.next_attempt_at)}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-w-[20rem] text-muted-foreground break-words">
                      {e.last_error_kind ? `[${e.last_error_kind}] ` : ""}
                      {e.last_error ?? e.process_error ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setInspecting(e)}>
                          {t("whatsAppDeadLetterQueue.payload")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate({ eventIds: [e.id] })}
                        >
                          {t("whatsAppDeadLetterQueue.reprocess")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ProPagination
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            onPage={setPage}
            onPageSize={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizes={[10, 25, 50]}
            itemLabel="events"
          />
        </div>
      )}

      <Dialog open={!!inspecting} onOpenChange={(open) => !open && setInspecting(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("whatsAppDeadLetterQueue.webhookPayload")}</DialogTitle>
            <DialogDescription>
              {t("whatsAppDeadLetterQueue.rawEnvelopeReceivedFromMeta")}
              {inspecting ? ` · ${relative(inspecting.received_at)}` : ""}.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border">
            <pre className="p-3 text-xs font-mono whitespace-pre-wrap break-words">
              {inspecting?.payload ?? "{}"}
            </pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/**
 * Recent WhatsApp webhook delivery log.
 *
 * Lists the newest raw envelopes recorded in `webhook_events` for the
 * active workspace so admins can confirm Meta is delivering, see whether
 * signatures validated, and read the last processing error. Payload
 * bodies are deliberately not shown.
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle2, Inbox, Loader2, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { listWhatsAppWebhookDeliveries } from "@/lib/messaging/webhook-stats.functions";
import { useTranslation } from "react-i18next";

type DeliveryFilter = "all" | "processed" | "pending" | "dead_letter" | "invalid_signature";

function relative(ts: string | null) {
  if (!ts) return "—";
  try {
    return formatDistanceToNow(new Date(ts), { addSuffix: true });
  } catch {
    return ts;
  }
}

export function WhatsAppWebhookDeliveries({ limit = 100 }: { limit?: number }) {
  const { t } = useTranslation("whatsapp");
  const { data: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;
  const { data: accountsData } = useChannelAccounts(workspaceId);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DeliveryFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const accountNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of (accountsData?.accounts ?? []) as unknown as ChannelAccountRow[]) {
      m.set(a.id, a.display_name ?? a.id);
    }
    return m;
  }, [accountsData?.accounts]);

  const listFn = useServerFn(listWhatsAppWebhookDeliveries);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["whatsapp-webhook-deliveries", workspaceId, limit],
    queryFn: () => listFn({ data: { workspaceId: workspaceId!, limit } }),
    enabled: !!workspaceId,
    refetchInterval: 30_000,
  });

  const filtered = useMemo(() => {
    const rows = data?.deliveries ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter((d) => {
      if (filter === "processed" && (!d.processed || d.dead_letter_at)) return false;
      if (filter === "pending" && (d.processed || d.dead_letter_at)) return false;
      if (filter === "dead_letter" && !d.dead_letter_at) return false;
      if (filter === "invalid_signature" && d.signature_valid) return false;
      if (!q) return true;
      const accountName = d.channel_account_id
        ? (accountNames.get(d.channel_account_id) ?? "Unmatched")
        : "Unmatched";
      return [
        accountName,
        d.event_type ?? "",
        d.process_error ?? "",
        d.last_error_kind ?? "",
        d.external_event_id ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [data?.deliveries, filter, search, accountNames]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-medium text-base flex items-center gap-2">
            <Inbox className="w-4 h-4 text-muted-foreground" />{" "}
            {t("whatsAppWebhookDeliveries.lastWebhookDeliveries")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("whatsAppWebhookDeliveries.newestEnvelopesReceivedFromMeta", { limit })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search account, event type, ID, or error..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={filter}
          onValueChange={(next) => {
            setFilter(next as DeliveryFilter);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[185px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All results</SelectItem>
            <SelectItem value="processed">Processed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="dead_letter">Dead letter</SelectItem>
            <SelectItem value="invalid_signature">Invalid signature</SelectItem>
          </SelectContent>
        </Select>
        <Button
          size="icon"
          variant="outline"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-10 w-10 shrink-0"
          aria-label={t("whatsAppWebhookDeliveries.refresh")}
        >
          {isFetching ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (data?.deliveries?.length ?? 0) === 0 ? (
        <Alert>
          <ShieldAlert className="w-4 h-4" />
          <AlertTitle>{t("whatsAppWebhookDeliveries.noWebhookDeliveriesYet")}</AlertTitle>
          <AlertDescription>{t("whatsAppWebhookDeliveries.onceMetaIsPointedAt")}</AlertDescription>
        </Alert>
      ) : filtered.length === 0 ? (
        <Alert>
          <Inbox className="w-4 h-4" />
          <AlertTitle>No matching deliveries</AlertTitle>
          <AlertDescription>
            Try adjusting your search query or delivery result filter.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-3">
          <div className="rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-recessed)] text-muted-foreground border-b border-[var(--hairline)]">
                <tr className="text-left">
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.received")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.account")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.event")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.signature")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.result")}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t("whatsAppWebhookDeliveries.detail")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => (
                  <tr
                    key={d.id}
                    className="border-t border-[var(--hairline)] first:border-t-0 align-top"
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">{relative(d.received_at)}</td>
                    <td className="px-3 py-2.5">
                      {d.channel_account_id
                        ? (accountNames.get(d.channel_account_id) ?? "Unmatched")
                        : "Unmatched"}
                    </td>
                    <td className="px-3 py-2.5 font-mono">{d.event_type ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      {d.signature_valid ? (
                        <Badge
                          variant="outline"
                          className="gap-1 text-xs border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        >
                          <CheckCircle2 className="w-3 h-3" />{" "}
                          {t("whatsAppWebhookDeliveries.valid")}
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1 text-xs">
                          <XCircle className="w-3 h-3" /> {t("whatsAppWebhookDeliveries.invalid")}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {d.dead_letter_at ? (
                        <Badge variant="destructive" className="text-xs">
                          {t("whatsAppWebhookDeliveries.deadLetter")}
                        </Badge>
                      ) : d.processed ? (
                        <Badge variant="outline" className="text-xs">
                          {t("whatsAppWebhookDeliveries.processed")} {relative(d.processed_at)}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          {t("whatsAppWebhookDeliveries.pending")}
                          {d.attempts ? ` · ${d.attempts} attempts` : ""}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-w-[22rem] text-muted-foreground break-words">
                      {d.process_error ? (
                        `${d.last_error_kind ? `[${d.last_error_kind}] ` : ""}${d.process_error}`
                      ) : d.external_event_id ? (
                        <span className="font-mono">{d.external_event_id}</span>
                      ) : (
                        "—"
                      )}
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
            itemLabel="deliveries"
          />
        </div>
      )}
    </section>
  );
}

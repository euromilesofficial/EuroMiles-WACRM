import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format, formatDistanceToNow } from "date-fns";
import { LifeBuoy, Search, Loader2, Lock, Send } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  listTickets,
  getTicketDetail,
  replyTicket,
  updateTicket,
} from "@/lib/admin/communications.functions";
import { useTranslation } from "react-i18next";

type Priority = "low" | "normal" | "high" | "urgent";
type Status = "open" | "pending" | "in_progress" | "resolved" | "closed";

interface Ticket {
  id: string;
  subject: string;
  description: string | null;
  category: string;
  priority: Priority;
  status: Status;
  organization_id: string | null;
  requester_id: string | null;
  assigned_to: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  updated_at: string;
  created_at: string;
}

interface TicketMessage {
  id: string;
  ticket_id: string;
  author_id: string | null;
  body: string;
  is_internal: boolean;
  created_at: string;
}

const priorityStyles: Record<Priority, string> = {
  low: "badge-soft-neutral",
  normal: "badge-soft-blue",
  high: "badge-soft-amber",
  urgent: "badge-soft-rose",
};
const statusStyles: Record<Status, string> = {
  open: "badge-soft-rose",
  pending: "badge-soft-amber",
  in_progress: "badge-soft-blue",
  resolved: "badge-soft-emerald",
  closed: "badge-soft-neutral",
};

const CATEGORIES = [
  "billing",
  "technical",
  "onboarding",
  "abuse",
  "feature_request",
  "other",
] as const;

export function SupportTicketsManager() {
  const { t: tx } = useTranslation("admin");
  const fetchList = useServerFn(listTickets);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["platform_support_tickets", search, statusFilter],
    queryFn: () =>
      fetchList({
        data: {
          search: search || undefined,
          status: statusFilter.length ? statusFilter : undefined,
        },
      }),
  });

  const toggleStatus = (s: Status) =>
    setStatusFilter((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <>
      <div className="layer-2">
        <div className="p-3 border-b border-[var(--hairline)] flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 max-w-md min-w-[240px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder={tx("supportTicketsManager.searchTickets")}
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(["open", "pending", "in_progress", "resolved"] as const).map((s) => (
              <FilterChip
                key={s}
                active={statusFilter.includes(s)}
                onClick={() => toggleStatus(s)}
                className="capitalize"
              >
                {s.replace("_", " ")}
              </FilterChip>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-base">
            <thead>
              <tr className="text-left text-xs uppercase text-muted-foreground bg-[var(--bg-group-header)] border-b border-[var(--hairline)]">
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.ticket")}</th>
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.subject")}</th>
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.category")}</th>
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.priority")}</th>
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.status")}</th>
                <th className="px-4 py-2 font-medium">{tx("supportTicketsManager.updated")}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    <Loader2 className="w-4 h-4 inline animate-spin" />{" "}
                    {tx("supportTicketsManager.loading")}
                  </td>
                </tr>
              ) : (tickets as Ticket[]).length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted-foreground">
                    {tx("supportTicketsManager.noTicketsMatchYourFilters")}
                  </td>
                </tr>
              ) : (
                (tickets as Ticket[]).map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-[var(--hairline)] last:border-0 transition-colors hover:bg-[var(--bg-row-hover)] cursor-pointer"
                    onClick={() => setSelectedId(t.id)}
                  >
                    <td className="px-4 py-3 font-mono text-xs">{t.id.slice(0, 8)}</td>
                    <td className="px-4 py-3 flex items-center gap-2">
                      <LifeBuoy className="w-3.5 h-3.5 text-muted-foreground" />
                      {t.subject}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground capitalize">{t.category}</td>
                    <td className="px-4 py-3">
                      <span className={`status-badge capitalize ${priorityStyles[t.priority]}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`status-badge capitalize ${statusStyles[t.status]}`}>
                        {t.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(t.updated_at), { addSuffix: true })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TicketDetailDrawer id={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}

function TicketDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t: tx } = useTranslation("admin");
  const qc = useQueryClient();
  const fetchDetail = useServerFn(getTicketDetail);
  const reply = useServerFn(replyTicket);
  const update = useServerFn(updateTicket);

  const { data, isLoading } = useQuery({
    queryKey: ["ticket_detail", id],
    queryFn: () => fetchDetail({ data: { id: id! } }),
    enabled: !!id,
  });

  const [body, setBody] = useState("");
  const [isInternal, setIsInternal] = useState(false);

  const mReply = useMutation({
    mutationFn: async () => reply({ data: { ticket_id: id!, body, is_internal: isInternal } }),
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["ticket_detail", id] });
      qc.invalidateQueries({ queryKey: ["platform_support_tickets"] });
      toast.success(isInternal ? "Internal note added" : "Reply sent");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mUpdate = useMutation({
    mutationFn: async (patch: Record<string, unknown>) =>
      update({ data: { id: id!, ...patch } as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ticket_detail", id] });
      qc.invalidateQueries({ queryKey: ["platform_support_tickets"] });
    },
  });

  const ticket = data?.ticket as Ticket | undefined;
  const messages = useMemo(() => (data?.messages ?? []) as TicketMessage[], [data]);

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="w-4 h-4" />
            {isLoading ? "Loading" : (ticket?.subject ?? "Ticket")}
          </SheetTitle>
        </SheetHeader>
        {ticket && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-muted-foreground mb-1">{tx("ticketDetailDrawer.status")}</div>
                <Select value={ticket.status} onValueChange={(v) => mUpdate.mutate({ status: v })}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["open", "pending", "in_progress", "resolved", "closed"] as Status[]).map(
                      (s) => (
                        <SelectItem key={s} value={s} className="capitalize">
                          {s.replace("_", " ")}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <div className="text-muted-foreground mb-1">
                  {tx("ticketDetailDrawer.priority")}
                </div>
                <Select
                  value={ticket.priority}
                  onValueChange={(v) => mUpdate.mutate({ priority: v })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["low", "normal", "high", "urgent"] as Priority[]).map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <div className="text-muted-foreground mb-1">
                  {tx("ticketDetailDrawer.category")}
                </div>
                <Select
                  value={ticket.category}
                  onValueChange={(v) => mUpdate.mutate({ category: v })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c} className="capitalize">
                        {c.replace("_", " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="p-4 layer-2">
              <div className="text-xs text-muted-foreground mb-1">
                {tx("ticketDetailDrawer.description")}
              </div>
              <div className="text-base whitespace-pre-wrap">{ticket.description ?? "—"}</div>
              <div className="text-xs text-muted-foreground mt-2">
                {tx("ticketDetailDrawer.opened")} {format(new Date(ticket.created_at), "PP p")}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium mb-2">
                {tx("ticketDetailDrawer.conversation")}
              </div>
              <div className="space-y-2">
                {messages.length === 0 && (
                  <div className="text-xs text-muted-foreground italic">
                    {tx("ticketDetailDrawer.noMessagesYet")}
                  </div>
                )}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[12px] p-3 text-base ${
                      m.is_internal ? "bg-amber-500/10" : "bg-[var(--bg-recessed)]"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {m.is_internal && (
                        <Badge variant="warning" className="text-xs">
                          <Lock className="w-3 h-3 " /> {tx("ticketDetailDrawer.internalNote")}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(m.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap">{m.body}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-border pt-4 space-y-2">
              <RichTextarea
                rows={4}
                placeholder={isInternal ? "Internal note (staff only)" : "Reply to customer"}
                value={body}
                onChange={(v) => setBody(v)}
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <Checkbox
                    id="internal-note"
                    checked={isInternal}
                    onCheckedChange={(v) => setIsInternal(v === true)}
                  />
                  <Label
                    htmlFor="internal-note"
                    className="flex items-center gap-1.5 font-normal text-xs cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    {tx("ticketDetailDrawer.internalNote")}
                  </Label>
                </div>
                <Button
                  size="sm"
                  onClick={() => mReply.mutate()}
                  disabled={!body.trim() || mReply.isPending}
                  className="gap-1.5"
                >
                  {mReply.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {isInternal ? "Add note" : "Send reply"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

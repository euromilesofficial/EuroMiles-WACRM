import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Smile,
} from "lucide-react";

import {
  getCommsOpsOverview,
  mutateConversationAdminState,
  toggleCsatSurveyAdmin,
  type ConversationAdminItem,
} from "@/lib/admin/comms-ops.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpInspectDialog,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "@/components/admin/operations/shared-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

export function CommsInboxOpsPanel() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getCommsOpsOverview);
  const mutateConvFn = useServerFn(mutateConversationAdminState);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [inspecting, setInspecting] = React.useState<ConversationAdminItem | null>(null);

  const query = useQuery({
    queryKey: ["admin", "comms-ops"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const mutateConv = useMutation({
    mutationFn: (input: {
      id: string;
      action: "resolve" | "reopen" | "close" | "enable_ai" | "disable_ai";
    }) => mutateConvFn({ data: input }),
    onSuccess: () => {
      toast.success("Conversation updated.");
      void qc.invalidateQueries({ queryKey: ["admin", "comms-ops"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.conversations ?? []).filter((c) => {
      if (statusFilter === "escalated") {
        if (!((c.escalationLevel ?? 0) > 0 || c.priority === "urgent" || c.priority === "high")) {
          return false;
        }
      } else if (statusFilter !== "all" && c.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        c.subject ?? "",
        c.lastMessagePreview ?? "",
        c.workspaceName,
        c.channel,
        c.ticketNumber ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [query.data?.conversations, search, statusFilter]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = React.useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Open / Pending Inbox"
          value={query.isLoading ? null : String(k?.openConversations ?? 0)}
          icon={MessageSquare}
          tone="text-sky-600 dark:text-sky-400"
        />
        <OpKpiCard
          label="Escalated / High Priority"
          value={query.isLoading ? null : String(k?.escalatedCount ?? 0)}
          icon={AlertTriangle}
          tone={
            (k?.escalatedCount ?? 0) > 0
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground"
          }
        />
        <OpKpiCard
          label="AI Auto-Reply Active"
          value={query.isLoading ? null : String(k?.aiActiveConversations ?? 0)}
          icon={Bot}
          tone="text-emerald-600 dark:text-emerald-400"
        />
        <OpKpiCard
          label="Avg CSAT Rating"
          value={query.isLoading ? null : k?.avgCsatRating ? `${k.avgCsatRating} / 5` : "—"}
          icon={Smile}
          hint={`${k?.totalCsatResponses ?? 0} total responses`}
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search conversations by workspace, subject, channel, ticket #..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All conversations</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="escalated">Escalated / Urgent</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh conversations"
        >
          <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {query.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No conversations match your filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {visible.map((c) => {
            const isResolved = c.status === "resolved" || c.status === "closed";
            return (
              <Card key={c.id}>
                <CardContent className="p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-xs uppercase">
                        {c.channel}
                      </Badge>
                      <span className="font-medium truncate">
                        {c.subject || c.lastMessagePreview || `Conversation ${c.id.slice(0, 8)}`}
                      </span>
                      <Badge variant="outline" className={OP_STATUS_TONE[c.status] ?? ""}>
                        {c.status}
                      </Badge>
                      {c.priority && (
                        <Badge variant="outline" className={OP_STATUS_TONE[c.priority] ?? ""}>
                          {c.priority}
                        </Badge>
                      )}
                      {c.aiEnabled && (
                        <Badge variant="outline" className={OP_STATUS_TONE.active}>
                          AI On
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                      <span className="font-medium text-foreground/80">{c.workspaceName}</span>
                      {c.ticketNumber && <span>· Ticket #{c.ticketNumber}</span>}
                      <span>· Updated {fmtWhen(c.lastMessageAt ?? c.createdAt)}</span>
                      {c.handoffState && <span>· Handoff: {c.handoffState}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button variant="outline" size="sm" onClick={() => setInspecting(c)}>
                      <Eye className="w-3.5 h-3.5 mr-1.5" />
                      Inspect
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={mutateConv.isPending}
                      onClick={() =>
                        mutateConv.mutate({
                          id: c.id,
                          action: c.aiEnabled ? "disable_ai" : "enable_ai",
                        })
                      }
                    >
                      <Bot className="w-3.5 h-3.5 mr-1.5" />
                      {c.aiEnabled ? "Pause AI" : "Enable AI"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={mutateConv.isPending}
                      onClick={() =>
                        mutateConv.mutate({
                          id: c.id,
                          action: isResolved ? "reopen" : "resolve",
                        })
                      }
                    >
                      {isResolved ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reopen
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Resolve
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <div className="pt-2 border-t border-[var(--hairline)]">
            <ProPagination
              page={safePage}
              pageSize={pageSize}
              total={filtered.length}
              onPage={setPage}
              onPageSize={(n) => {
                setPageSize(n);
                setPage(1);
              }}
              pageSizes={[10, 25, 50]}
              itemLabel="conversations"
            />
          </div>
        </div>
      )}

      <OpInspectDialog
        open={Boolean(inspecting)}
        onClose={() => setInspecting(null)}
        title={inspecting?.subject || `Conversation ${inspecting?.id.slice(0, 8) ?? ""}`}
        subtitle={inspecting ? `${inspecting.workspaceName} · ${inspecting.channel}` : undefined}
        status={inspecting?.status}
        fields={
          inspecting
            ? [
                { label: "Conversation ID", value: inspecting.id },
                { label: "Workspace ID", value: inspecting.workspaceId },
                { label: "Channel", value: inspecting.channel },
                { label: "Priority", value: inspecting.priority },
                { label: "Ticket #", value: inspecting.ticketNumber },
                { label: "Escalation Level", value: inspecting.escalationLevel },
                { label: "Handoff State", value: inspecting.handoffState },
                { label: "AI Enabled", value: inspecting.aiEnabled },
                { label: "Preview", value: inspecting.lastMessagePreview },
              ]
            : []
        }
      />
    </div>
  );
}

export function CommsCsatGovernancePanel() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getCommsOpsOverview);
  const toggleFn = useServerFn(toggleCsatSurveyAdmin);

  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  const query = useQuery({
    queryKey: ["admin", "comms-ops"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { id: string; isActive: boolean }) => toggleFn({ data: input }),
    onSuccess: () => {
      toast.success("CSAT survey status updated.");
      void qc.invalidateQueries({ queryKey: ["admin", "comms-ops"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = query.data?.surveys ?? [];
    if (!q) return list;
    return list.filter((s) =>
      [s.name, s.workspaceName, s.surveyType, s.channel ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [query.data?.surveys, search]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = React.useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search CSAT & feedback surveys across tenants..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh CSAT surveys"
        >
          <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No CSAT surveys found across workspaces.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {visible.map((s) => (
            <Card key={s.id}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.name}</span>
                    <Badge
                      variant="outline"
                      className={s.isActive ? OP_STATUS_TONE.active : OP_STATUS_TONE.archived}
                    >
                      {s.isActive ? "Active" : "Paused"}
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      {s.surveyType}
                    </Badge>
                    {s.channel && (
                      <Badge variant="outline" className="text-xs">
                        {s.channel}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                    <span className="font-medium text-foreground/80">{s.workspaceName}</span>
                    <span>· {s.responseCount} responses</span>
                    <span>· Avg score {s.avgRating ?? "—"}</span>
                    <span>· Created {fmtWhen(s.createdAt)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                  <span>{s.isActive ? "Enabled" : "Paused"}</span>
                  <Switch
                    checked={s.isActive}
                    disabled={toggleMutation.isPending}
                    onCheckedChange={(checked) =>
                      toggleMutation.mutate({ id: s.id, isActive: checked })
                    }
                    aria-label={`Toggle survey ${s.name}`}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
          <div className="pt-2 border-t border-[var(--hairline)]">
            <ProPagination
              page={safePage}
              pageSize={pageSize}
              total={filtered.length}
              onPage={setPage}
              onPageSize={(n) => {
                setPageSize(n);
                setPage(1);
              }}
              pageSizes={[10, 25, 50]}
              itemLabel="surveys"
            />
          </div>
        </div>
      )}
    </div>
  );
}

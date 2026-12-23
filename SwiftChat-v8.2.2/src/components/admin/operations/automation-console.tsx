import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Eye,
  PauseCircle,
  PlayCircle,
  Power,
  RefreshCw,
  ShieldOff,
  Star,
  Workflow,
} from "lucide-react";

import {
  getAutomationAdminOverview,
  mutateAutomationEntityAdmin,
  type WorkflowRunAdminItem,
} from "@/lib/admin/automation.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpInspectDialog,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "./shared-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ConfirmAuto = {
  entity: "automation" | "chatbot" | "kb_article" | "wf_template" | "bot_template";
  id: string;
  action: string;
  title: string;
  description: string;
  destructive?: boolean;
} | null;

export function AutomationConsole() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getAutomationAdminOverview);
  const mutateFn = useServerFn(mutateAutomationEntityAdmin);

  const [tab, setTab] = React.useState<"workflows" | "runs" | "chatbots" | "kb_templates">(
    "workflows",
  );
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [confirm, setConfirm] = React.useState<ConfirmAuto>(null);
  const [inspectRun, setInspectRun] = React.useState<WorkflowRunAdminItem | null>(null);

  const query = useQuery({
    queryKey: ["admin", "automation-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (input: {
      entity: "automation" | "chatbot" | "kb_article" | "wf_template" | "bot_template";
      id: string;
      action: string;
    }) => mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("Automation or bot setting updated.");
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["admin", "automation-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const q = search.trim().toLowerCase();

  const automations = React.useMemo(
    () =>
      (query.data?.automations ?? []).filter((a) => {
        if (statusFilter !== "all" && a.status !== statusFilter) return false;
        if (!q) return true;
        return [a.name, a.workspaceName, a.triggerType ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.automations, q, statusFilter],
  );

  const runs = React.useMemo(
    () =>
      (query.data?.runs ?? []).filter((r) => {
        if (statusFilter === "failed" && r.status !== "failed" && !r.error) return false;
        if (statusFilter !== "all" && statusFilter !== "failed" && r.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [r.automationName, r.workspaceName, r.error ?? "", r.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.runs, q, statusFilter],
  );

  const chatbots = React.useMemo(
    () =>
      (query.data?.chatbots ?? []).filter((b) => {
        if (statusFilter === "disabled" && !b.disabledAt) return false;
        if (statusFilter !== "all" && statusFilter !== "disabled" && b.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [b.name, b.workspaceName, b.model ?? ""].some((v) => v.toLowerCase().includes(q));
      }),
    [query.data?.chatbots, q, statusFilter],
  );

  const kbArticles = React.useMemo(
    () =>
      (query.data?.kbArticles ?? []).filter((k) => {
        if (!q) return true;
        return [k.title, k.workspaceName].some((v) => v.toLowerCase().includes(q));
      }),
    [query.data?.kbArticles, q],
  );

  const templates = React.useMemo(
    () =>
      (query.data?.templates ?? []).filter((t) => {
        if (!q) return true;
        return [t.name, t.workspaceName, t.category ?? "", t.kind].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.templates, q],
  );

  const activeCount =
    tab === "workflows"
      ? automations.length
      : tab === "runs"
        ? runs.length
        : tab === "chatbots"
          ? chatbots.length
          : kbArticles.length;
  const safePage = clampPage(page, activeCount, pageSize);
  const pagedAutomations = React.useMemo(
    () => pageSlice(automations, safePage, pageSize),
    [automations, safePage, pageSize],
  );
  const pagedRuns = React.useMemo(
    () => pageSlice(runs, safePage, pageSize),
    [runs, safePage, pageSize],
  );
  const pagedBots = React.useMemo(
    () => pageSlice(chatbots, safePage, pageSize),
    [chatbots, safePage, pageSize],
  );
  const pagedKb = React.useMemo(
    () => pageSlice(kbArticles, safePage, pageSize),
    [kbArticles, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  function switchTab(next: typeof tab) {
    setTab(next);
    setStatusFilter("all");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Active Workflows"
          value={
            query.isLoading ? null : `${k?.activeAutomations ?? 0}/${k?.totalAutomations ?? 0}`
          }
          icon={Workflow}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${k?.totalRuns ?? 0} recent runs logged`}
        />
        <OpKpiCard
          label="Failed Workflow Runs"
          value={query.isLoading ? null : String(k?.failedRuns ?? 0)}
          icon={AlertTriangle}
          tone={
            (k?.failedRuns ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
          }
          hint="Execution errors across tenants"
        />
        <OpKpiCard
          label="AI Chatbots"
          value={query.isLoading ? null : String(k?.activeChatbots ?? 0)}
          icon={Bot}
          tone="text-sky-600 dark:text-sky-400"
          hint={`${k?.disabledChatbots ?? 0} disabled · ${(k?.chatbotMessages ?? 0).toLocaleString()} msgs`}
        />
        <OpKpiCard
          label="KB Training & Templates"
          value={query.isLoading ? null : String(k?.kbTrainingArticles ?? 0)}
          icon={BookOpen}
          hint={`${k?.templatesCount ?? 0} workflow & bot templates`}
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <Tabs value={tab} onValueChange={(v) => switchTab(v as typeof tab)}>
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-10 flex-wrap">
            <TabsTrigger value="workflows">Automations ({automations.length})</TabsTrigger>
            <TabsTrigger value="runs">Run Logs ({runs.length})</TabsTrigger>
            <TabsTrigger value="chatbots">AI Chatbots ({chatbots.length})</TabsTrigger>
            <TabsTrigger value="kb_templates">
              KB &amp; Templates ({kbArticles.length + templates.length})
            </TabsTrigger>
          </TabsList>
          <SearchBox
            value={search}
            onValueChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
            placeholder="Search workspace, workflow, bot name, model, or KB title..."
            className="flex-1 min-w-[220px] [&_input]:!h-10"
          />
          {tab !== "kb_templates" && (
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[165px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {tab === "workflows" && (
                  <>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </>
                )}
                {tab === "runs" && (
                  <>
                    <SelectItem value="failed">Failed only</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="running">Running</SelectItem>
                  </>
                )}
                {tab === "chatbots" && (
                  <>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                    <SelectItem value="disabled">Admin Disabled</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          )}
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh automation data"
          >
            <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <TabsContent value="workflows" className="mt-4 space-y-2.5">
          {query.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
          ) : pagedAutomations.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No workflow automations found.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedAutomations.map((a) => (
                <Card key={a.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{a.name}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[a.status] ?? ""}>
                          {a.status}
                        </Badge>
                        {a.triggerType && <Badge variant="secondary">{a.triggerType}</Badge>}
                        {a.lastRunStatus && (
                          <Badge
                            variant="outline"
                            className={OP_STATUS_TONE[a.lastRunStatus] ?? ""}
                          >
                            Last: {a.lastRunStatus}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{a.workspaceName}</span>
                        <span>· {a.runsCount} runs</span>
                        <span>· Last run {fmtWhen(a.lastRunAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfirm({
                            entity: "automation",
                            id: a.id,
                            action: a.status === "active" ? "pause" : "activate",
                            title:
                              a.status === "active"
                                ? `Pause workflow "${a.name}"?`
                                : `Activate workflow "${a.name}"?`,
                            description: "Controls whether triggers execute this tenant workflow.",
                          })
                        }
                      >
                        {a.status === "active" ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 mr-1.5" />
                            Pause
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                            Activate
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={automations.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="automations"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="runs" className="mt-4 space-y-2.5">
          {pagedRuns.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No workflow execution runs logged yet.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedRuns.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Activity className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{r.automationName}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[r.status] ?? ""}>
                          {r.status}
                        </Badge>
                        {r.triggerSource && <Badge variant="secondary">{r.triggerSource}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{r.workspaceName}</span>
                        <span>· Started {fmtWhen(r.startedAt)}</span>
                        {r.durationMs != null && <span>· {r.durationMs}ms</span>}
                      </div>
                      {r.error && (
                        <div className="text-xs text-rose-600 dark:text-rose-400 truncate">
                          {r.error}
                        </div>
                      )}
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setInspectRun(r)}>
                      <Eye className="w-3.5 h-3.5 mr-1.5" />
                      Trace
                    </Button>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={runs.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="runs"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="chatbots" className="mt-4 space-y-2.5">
          {pagedBots.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No chatbots match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedBots.map((b) => {
                const disabled = Boolean(b.disabledAt) || b.status !== "active";
                return (
                  <Card key={b.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Bot className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="font-medium truncate">{b.name}</span>
                          <Badge variant="outline" className={OP_STATUS_TONE[b.status] ?? ""}>
                            {b.disabledAt ? "admin disabled" : b.status}
                          </Badge>
                          {b.model && <Badge variant="secondary">{b.model}</Badge>}
                          {b.ragEnabled && <Badge variant="outline">RAG On</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{b.workspaceName}</span>
                          <span>· {b.totalSessions} sessions</span>
                          <span>· {b.totalMessages} messages</span>
                        </div>
                        {b.disabledReason && (
                          <div className="text-xs text-rose-600 dark:text-rose-400">
                            {b.disabledReason}
                          </div>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        className={
                          !disabled ? "text-destructive hover:text-destructive" : undefined
                        }
                        onClick={() =>
                          setConfirm({
                            entity: "chatbot",
                            id: b.id,
                            action: disabled ? "enable" : "disable",
                            title: disabled
                              ? `Enable chatbot "${b.name}"?`
                              : `Emergency disable chatbot "${b.name}"?`,
                            description: disabled
                              ? "Clears admin kill switch and activates chatbot replies."
                              : "Immediately pauses this chatbot and records an admin kill-switch reason.",
                            destructive: !disabled,
                          })
                        }
                      >
                        {disabled ? (
                          <>
                            <Power className="w-3.5 h-3.5 mr-1.5" />
                            Enable
                          </>
                        ) : (
                          <>
                            <ShieldOff className="w-3.5 h-3.5 mr-1.5" />
                            Kill switch
                          </>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={chatbots.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="chatbots"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="kb_templates" className="mt-4 space-y-6">
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-muted-foreground" />
              Knowledge Base &amp; AI Training Articles ({kbArticles.length})
            </h3>
            {pagedKb.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No Knowledge Base articles found.
                </CardContent>
              </Card>
            ) : (
              <>
                {pagedKb.map((a) => (
                  <Card key={a.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium truncate">{a.title}</span>
                          <Badge variant="outline" className={OP_STATUS_TONE[a.status] ?? ""}>
                            {a.status}
                          </Badge>
                          {a.isTraining && (
                            <Badge variant="outline" className={OP_STATUS_TONE.active}>
                              AI Training
                            </Badge>
                          )}
                          {a.isFaq && <Badge variant="secondary">FAQ</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{a.workspaceName}</span>
                          <span>· {a.aiUseCount} AI hits</span>
                          <span>· {a.viewCount} views</span>
                          <span>· Updated {fmtWhen(a.updatedAt)}</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfirm({
                            entity: "kb_article",
                            id: a.id,
                            action: a.isTraining ? "disable_training" : "enable_training",
                            title: a.isTraining
                              ? `Exclude "${a.title}" from AI training?`
                              : `Include "${a.title}" in AI training?`,
                            description: "Toggles RAG / AI assistant grounding for this article.",
                          })
                        }
                      >
                        {a.isTraining ? "Disable AI Training" : "Enable AI Training"}
                      </Button>
                    </CardContent>
                  </Card>
                ))}
                <div className="pt-2 border-t border-[var(--hairline)]">
                  <ProPagination
                    page={safePage}
                    pageSize={pageSize}
                    total={kbArticles.length}
                    onPage={setPage}
                    onPageSize={(n) => {
                      setPageSize(n);
                      setPage(1);
                    }}
                    pageSizes={[10, 25, 50]}
                    itemLabel="articles"
                  />
                </div>
              </>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Star className="w-4 h-4 text-muted-foreground" />
              Workflow &amp; Chatbot Templates ({templates.length})
            </h3>
            {templates.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No workflow or chatbot templates created yet.
                </CardContent>
              </Card>
            ) : (
              templates.map((t) => (
                <Card key={`${t.kind}:${t.id}`}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="uppercase text-xs">
                          {t.kind}
                        </Badge>
                        <span className="font-medium">{t.name}</span>
                        {t.isFeatured && (
                          <Badge variant="outline" className={OP_STATUS_TONE.active}>
                            Featured
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span>{t.workspaceName}</span>
                        {t.category && <span>· {t.category}</span>}
                        <span>· {t.usageCount} uses</span>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setConfirm({
                          entity: t.kind === "workflow" ? "wf_template" : "bot_template",
                          id: t.id,
                          action: t.isFeatured ? "unfeature" : "feature",
                          title: t.isFeatured ? `Unfeature "${t.name}"?` : `Feature "${t.name}"?`,
                          description: "Controls featured placement in tenant template galleries.",
                        })
                      }
                    >
                      <Star className="w-3.5 h-3.5 mr-1.5" />
                      {t.isFeatured ? "Unfeature" : "Feature"}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </section>
        </TabsContent>
      </Tabs>

      <OpInspectDialog
        open={Boolean(inspectRun)}
        onClose={() => setInspectRun(null)}
        title={`Run: ${inspectRun?.automationName ?? ""}`}
        subtitle={inspectRun?.workspaceName}
        status={inspectRun?.status}
        reason={inspectRun?.error}
        fields={
          inspectRun
            ? [
                { label: "Run ID", value: inspectRun.id },
                { label: "Automation ID", value: inspectRun.automationId },
                { label: "Trigger Source", value: inspectRun.triggerSource },
                {
                  label: "Duration",
                  value: inspectRun.durationMs ? `${inspectRun.durationMs}ms` : null,
                },
                { label: "Started", value: inspectRun.startedAt },
              ]
            : []
        }
      />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirm?.destructive
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              disabled={mutation.isPending}
              onClick={() => {
                if (!confirm) return;
                mutation.mutate({
                  entity: confirm.entity,
                  id: confirm.id,
                  action: confirm.action,
                });
              }}
            >
              {mutation.isPending ? "Saving..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

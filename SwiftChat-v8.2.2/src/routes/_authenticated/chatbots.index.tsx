import { useMemo, useState } from "react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listChatbots,
  deleteChatbot,
  restoreChatbot,
  purgeChatbot,
  duplicateChatbot,
  bulkUpdateChatbotStatus,
  upsertChatbot,
  disableInstalledChatbot,
  reEnableInstalledChatbot,
  uninstallInstalledChatbot,
  type Chatbot,
  type ChatbotListItem,
  type ChatbotStatus,
} from "@/lib/chatbots/chatbots.functions";
import {
  Bot,
  Plus,
  Trash2,
  Loader2,
  Sparkles,
  MessageSquare,
  MoreHorizontal,
  Copy,
  Pause,
  Play,
  Undo2,
  Power,
  Pencil,
  PowerOff,
  PackageX,
  PackageCheck,
  CheckCircle2,
  BookOpen,
  Headphones,
  Globe,
  Workflow,
  ArrowUpRight,
  Radio,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectMenu } from "@/components/ui/select-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchBox } from "@/shared/components/search-box";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { toast } from "sonner";
import { NewChatbotDialog } from "@/components/chatbots/new-chatbot-dialog";
import {
  UninstallTemplateDialog,
  type TemplateAction,
} from "@/components/chatbots/uninstall-template-dialog";
import { useChatbotPermissions } from "@/hooks/use-chatbot-permissions";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/chatbots/")({
  head: () => ({
    meta: [
      { title: "AI Chatbots" },
      {
        name: "description",
        content:
          "Build no-code AI chatbots with RAG, visual flows, and human handoff across every channel.",
      },
    ],
  }),
  component: ChatbotsListPage,
});

type Tab = "active" | "trash";

const STATUS_BADGE_VARIANT: Record<ChatbotStatus, "success" | "warning" | "neutral"> = {
  active: "success",
  paused: "warning",
  draft: "neutral",
  archived: "neutral",
};

function countFlowNodes(flow: Chatbot["flow"]): number {
  if (!flow || typeof flow !== "object" || Array.isArray(flow)) return 0;
  const nodes = (flow as { nodes?: unknown }).nodes;
  return Array.isArray(nodes) ? nodes.length : 0;
}

function ChatbotsListPage() {
  const { t } = useTranslation("chatbots");
  const tx = (key: string, defaultValue: string, opts?: Record<string, unknown>) =>
    (t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, {
      defaultValue,
      ...opts,
    });
  const fmtZoned = useZonedDateFormatter();
  const ws = useCurrentWorkspace();
  const workspaceId = ws.data?.id;
  const qc = useQueryClient();
  const perms = useChatbotPermissions(workspaceId);
  const readOnly = !perms.canManage;

  const [newOpen, setNewOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("active");
  const [statusFilter, setStatusFilter] = useState<"all" | ChatbotStatus>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{
    kind: "delete" | "restore" | "purge";
    ids: string[];
    name?: string;
  } | null>(null);
  const [renaming, setRenaming] = useState<Chatbot | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [templateAction, setTemplateAction] = useState<{
    kind: TemplateAction;
    bot: Chatbot;
  } | null>(null);

  const trashed = tab === "trash";

  const bots = useQuery({
    queryKey: ["chatbots", workspaceId, trashed, trashed ? "all" : statusFilter, search],
    enabled: !!workspaceId,
    queryFn: () =>
      listChatbots({
        data: {
          workspaceId: workspaceId!,
          trashed,
          status: trashed || statusFilter === "all" ? undefined : statusFilter,
          search,
        },
      }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["chatbots", workspaceId] });
  const clearSelection = () => setSelected(new Set());

  const remove = useMutation({
    mutationFn: (ids: string[]) => deleteChatbot({ data: { ids } }),
    onSuccess: (r) => {
      toast.success(`${r.count} chatbot(s) moved to trash`);
      invalidate();
      clearSelection();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const restore = useMutation({
    mutationFn: (ids: string[]) => restoreChatbot({ data: { ids } }),
    onSuccess: (r) => {
      toast.success(`${r.count} chatbot(s) restored`);
      invalidate();
      clearSelection();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const purge = useMutation({
    mutationFn: (ids: string[]) => purgeChatbot({ data: { ids } }),
    onSuccess: (r) => {
      toast.success(`${r.count} chatbot(s) permanently deleted`);
      invalidate();
      clearSelection();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const duplicate = useMutation({
    mutationFn: (id: string) => duplicateChatbot({ data: { id } }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastChatbotDuplicated"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const setStatus = useMutation({
    mutationFn: (v: { ids: string[]; status: "active" | "paused" | "draft" | "archived" }) =>
      bulkUpdateChatbotStatus({ data: v }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastStatusUpdated"));
      invalidate();
      clearSelection();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const rename = useMutation({
    mutationFn: (v: { bot: Chatbot; name: string }) =>
      upsertChatbot({ data: { id: v.bot.id, workspaceId: v.bot.workspace_id, name: v.name } }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastRenamed"));
      invalidate();
      setRenaming(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const disableInstalled = useMutation({
    mutationFn: (v: { id: string; reason: string }) => disableInstalledChatbot({ data: v }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastTemplateBotDisabled"));
      invalidate();
      setTemplateAction(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const uninstallInstalled = useMutation({
    mutationFn: (v: { id: string; reason: string }) => uninstallInstalledChatbot({ data: v }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastTemplateBotUninstalled"));
      invalidate();
      setTemplateAction(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reEnableInstalled = useMutation({
    mutationFn: (id: string) => reEnableInstalledChatbot({ data: { id } }),
    onSuccess: () => {
      toast.success(t("chatbotsListPage.toastTemplateBotReEnabled"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = bots.data ?? [];
  const allSelected = rows.length > 0 && rows.every((b) => selected.has(b.id));
  const selectedIds = useMemo(
    () => rows.filter((b) => selected.has(b.id)).map((b) => b.id),
    [rows, selected],
  );
  const toggleAll = (v: boolean) => setSelected(v ? new Set(rows.map((b) => b.id)) : new Set());
  const toggleOne = (id: string, v: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (v) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <>
      <AppTopbar
        title={t("chatbotsListPage.aiChatbots")}
        subtitle={t("chatbotsListPage.buildNoCodeAiChatbots")}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/chatbots/channels">
              <Button size="sm" variant="outline">
                <Radio className="h-4 w-4 " />{" "}
                {tx("chatbotsListPage.channelRouting", "Channel Routing")}
              </Button>
            </Link>
            <Link to="/chatbots/marketplace" search={{ share: undefined, preview: undefined }}>
              <Button size="sm" variant="outline">
                <Sparkles className="h-4 w-4 " /> {t("chatbotsListPage.marketplace")}
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={() => setNewOpen(true)}
              disabled={!workspaceId || readOnly}
              title={
                readOnly ? "You need manager, admin, or owner role to create chatbots" : undefined
              }
            >
              <Plus className="h-4 w-4 " /> {t("chatbotsListPage.newChatbot")}
            </Button>
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="layer-2 bg-gradient-to-br from-primary/10 via-surface to-surface p-6">
          <div className="flex items-center gap-2 uppercase text-[11px] text-primary">
            <Sparkles className="h-3.5 w-3.5" /> {t("chatbotsListPage.chatbotBuilder")}
          </div>
          <h2 className="mt-2 font-bold text-xl">
            {t("chatbotsListPage.deployAiPoweredChatbotsAcross")}
          </h2>
          <p className="text-base text-muted-foreground mt-1 max-w-2xl">
            {t("chatbotsListPage.groundedInYourKnowledgeBase")}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as Tab);
              clearSelection();
            }}
          >
            <TabsList>
              <TabsTrigger value="active">
                <CheckCircle2 className="h-4 w-4" />
                {t("chatbotsListPage.active")}
              </TabsTrigger>
              <TabsTrigger value="trash">
                <Trash2 className="h-4 w-4" />
                {t("chatbotsListPage.trash")}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {!trashed && (
              <SelectMenu
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | ChatbotStatus)}
                className="h-11 w-40"
                aria-label={tx("chatbotsListPage.statusFilter", "Status filter")}
              >
                <option value="all">{tx("chatbotsListPage.allStatuses", "All statuses")}</option>
                <option value="active">{t("chatbotsListPage.active")}</option>
                <option value="paused">{tx("chatbotsListPage.paused", "Paused")}</option>
                <option value="draft">{tx("chatbotsListPage.draft", "Draft")}</option>
                <option value="archived">{tx("chatbotsListPage.archived", "Archived")}</option>
              </SelectMenu>
            )}
            <SearchBox
              size="md"
              value={search}
              onValueChange={setSearch}
              placeholder={t("chatbotsListPage.searchChatbots")}
              className="flex-1 sm:w-64 sm:flex-initial"
            />
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-[12px] bg-card border px-3 py-2">
            <span className="text-base font-semibold">
              {t("chatbotsListPage.selected", { length: selectedIds.length })}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {!trashed && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={!perms.canChangeStatus}
                    onClick={() => setStatus.mutate({ ids: selectedIds, status: "active" })}
                  >
                    <Play className="h-3.5 w-3.5 " /> {t("chatbotsListPage.activate")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={!perms.canChangeStatus}
                    onClick={() => setStatus.mutate({ ids: selectedIds, status: "paused" })}
                  >
                    <Pause className="h-3.5 w-3.5 " /> {t("chatbotsListPage.pause")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="rounded-full"
                    disabled={!perms.canDelete}
                    onClick={() => setConfirm({ kind: "delete", ids: selectedIds })}
                  >
                    <Trash2 className="h-3.5 w-3.5 " /> {t("chatbotsListPage.delete")}
                  </Button>
                </>
              )}
              {trashed && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={!perms.canManage}
                    onClick={() => setConfirm({ kind: "restore", ids: selectedIds })}
                  >
                    <Undo2 className="h-3.5 w-3.5 " /> {t("chatbotsListPage.restore")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="rounded-full"
                    disabled={!perms.canPurge}
                    onClick={() => setConfirm({ kind: "purge", ids: selectedIds })}
                  >
                    <Trash2 className="h-3.5 w-3.5 " /> {t("chatbotsListPage.deletePermanently")}
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" className="rounded-full" onClick={clearSelection}>
                {t("chatbotsListPage.clear")}
              </Button>
            </div>
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(v) => toggleAll(!!v)}
              aria-label={t("chatbotsListPage.selectAll")}
            />
            <span>{t("chatbotsListPage.selectAllOnThisPage")}</span>
          </div>
        )}

        {bots.isLoading && (
          <div className="flex items-center gap-2 text-muted-foreground text-base p-8">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("chatbotsListPage.loadingChatbots")}
          </div>
        )}

        {bots.data && rows.length === 0 && (
          <div className="layer-2 p-12 text-center">
            <Bot className="h-10 w-10 mx-auto text-muted-foreground" />
            <p className="mt-3 text-base text-muted-foreground">
              {trashed
                ? "Trash is empty."
                : search
                  ? "No chatbots match your search."
                  : "No chatbots yet."}
            </p>
            {!trashed && !search && (
              <Button
                className="mt-4"
                onClick={() => setNewOpen(true)}
                disabled={!workspaceId || readOnly}
              >
                <Plus className="h-4 w-4 " /> {t("chatbotsListPage.createYourFirstChatbot")}
              </Button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.map((b: ChatbotListItem) => {
            const isSel = selected.has(b.id);
            const flowNodes = countFlowNodes(b.flow);
            const deployed = b.deployed_channels ?? [];
            const modelText =
              b.model?.trim() || tx("chatbotsListPage.workspaceDefaultModel", "Workspace model");
            const metaLine = b.tone?.trim() ? `${modelText} · ${b.tone.trim()}` : modelText;

            return (
              <div
                key={b.id}
                className={`layer-2 pro-control p-5 flex flex-col justify-between gap-4 ${
                  isSel ? "ring-2 ring-[var(--brand-primary)]" : ""
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <Checkbox
                        className="mt-2.5 shrink-0"
                        checked={isSel}
                        onCheckedChange={(v) => toggleOne(b.id, !!v)}
                        aria-label={`Select ${b.name}`}
                      />
                      <div className="w-10 h-10 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
                        <Bot className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {trashed ? (
                          <h3 className="font-semibold text-[15px] leading-snug text-foreground truncate">
                            {b.name}
                          </h3>
                        ) : (
                          <Link
                            to="/chatbots/$botId"
                            params={{ botId: b.id }}
                            className="font-semibold text-[15px] leading-snug text-foreground hover:text-brand transition-colors truncate block"
                          >
                            {b.name}
                          </Link>
                        )}
                        <div
                          className="text-xs text-muted-foreground truncate mt-0.5 capitalize"
                          title={metaLine}
                        >
                          {metaLine}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Badge
                        variant={STATUS_BADGE_VARIANT[b.status] ?? "neutral"}
                        dot
                        size="xs"
                        className="capitalize shrink-0"
                      >
                        {b.status}
                      </Badge>
                      {readOnly ? (
                        <TooltipProvider delayDuration={200}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-grid h-8 w-8 place-items-center rounded-full text-muted-foreground/50 cursor-not-allowed">
                                <MoreHorizontal className="h-4 w-4" />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t("chatbotsListPage.readOnlyManagerAdminOr")}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="iconSM"
                              className="h-8 w-8 text-muted-foreground"
                              aria-label={t("chatbotsListPage.actions")}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {!trashed && (
                              <>
                                <DropdownMenuItem asChild>
                                  <Link to="/chatbots/$botId" params={{ botId: b.id }}>
                                    <Bot className="h-4 w-4 mr-2" />{" "}
                                    {tx("chatbotsListPage.openStudioMenu", "Open studio")}
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link to="/chatbots/$botId/builder" params={{ botId: b.id }}>
                                    <Workflow className="h-4 w-4 mr-2" />{" "}
                                    {tx("chatbotsListPage.editFlow", "Edit flow")}
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  disabled={!perms.canRename}
                                  onClick={() => {
                                    setRenaming(b);
                                    setRenameValue(b.name);
                                  }}
                                >
                                  <Pencil className="h-4 w-4 mr-2" /> {t("chatbotsListPage.rename")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={!perms.canDuplicate}
                                  onClick={() => duplicate.mutate(b.id)}
                                >
                                  <Copy className="h-4 w-4 mr-2" />{" "}
                                  {t("chatbotsListPage.duplicate")}
                                </DropdownMenuItem>
                                {b.status === "active" ? (
                                  <DropdownMenuItem
                                    disabled={!perms.canChangeStatus}
                                    onClick={() =>
                                      setStatus.mutate({ ids: [b.id], status: "paused" })
                                    }
                                  >
                                    <Pause className="h-4 w-4 mr-2" /> {t("chatbotsListPage.pause")}
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem
                                    disabled={!perms.canChangeStatus}
                                    onClick={() =>
                                      setStatus.mutate({ ids: [b.id], status: "active" })
                                    }
                                  >
                                    <Play className="h-4 w-4 mr-2" />{" "}
                                    {t("chatbotsListPage.activate")}
                                  </DropdownMenuItem>
                                )}
                                {b.installed_from_template_id && (
                                  <>
                                    <DropdownMenuSeparator />
                                    {!b.disabled_at ? (
                                      <DropdownMenuItem
                                        disabled={!perms.canManage}
                                        onClick={() =>
                                          setTemplateAction({ kind: "disable", bot: b })
                                        }
                                      >
                                        <PowerOff className="h-4 w-4 mr-2" />{" "}
                                        {t("chatbotsListPage.disableTemplateBot")}
                                      </DropdownMenuItem>
                                    ) : (
                                      <DropdownMenuItem
                                        disabled={!perms.canManage || reEnableInstalled.isPending}
                                        onClick={() => reEnableInstalled.mutate(b.id)}
                                      >
                                        <Power className="h-4 w-4 mr-2" />{" "}
                                        {t("chatbotsListPage.reEnableTemplateBot")}
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                      disabled={!perms.canUninstallTemplate}
                                      className="text-destructive focus:text-destructive"
                                      onClick={() =>
                                        setTemplateAction({ kind: "uninstall", bot: b })
                                      }
                                    >
                                      <PackageX className="h-4 w-4 mr-2" />{" "}
                                      {t("chatbotsListPage.uninstallTemplateBot")}
                                    </DropdownMenuItem>
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  disabled={!perms.canDelete}
                                  className="text-destructive focus:text-destructive"
                                  onClick={() =>
                                    setConfirm({ kind: "delete", ids: [b.id], name: b.name })
                                  }
                                >
                                  <Trash2 className="h-4 w-4 mr-2" /> {t("chatbotsListPage.delete")}
                                </DropdownMenuItem>
                              </>
                            )}
                            {trashed && (
                              <>
                                <DropdownMenuItem
                                  disabled={!perms.canManage}
                                  onClick={() =>
                                    setConfirm({ kind: "restore", ids: [b.id], name: b.name })
                                  }
                                >
                                  <Undo2 className="h-4 w-4 mr-2" /> {t("chatbotsListPage.restore")}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  disabled={!perms.canPurge}
                                  className="text-destructive focus:text-destructive"
                                  onClick={() =>
                                    setConfirm({ kind: "purge", ids: [b.id], name: b.name })
                                  }
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />{" "}
                                  {t("chatbotsListPage.deletePermanently")}
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-muted-foreground line-clamp-2 min-h-[2.5em]">
                    {b.description?.trim() || (
                      <span className="italic text-muted-foreground/70">
                        {tx("chatbotsListPage.noDescription", "No description added yet.")}
                      </span>
                    )}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {b.rag_enabled && (
                      <Badge variant="info" size="xs" className="gap-1">
                        <BookOpen className="h-3 w-3" />
                        {tx("chatbotsListPage.kbGrounded", "Knowledge Base")}
                      </Badge>
                    )}
                    {b.handoff_enabled && (
                      <Badge variant="purple" size="xs" className="gap-1">
                        <Headphones className="h-3 w-3" />
                        {tx("chatbotsListPage.humanHandoff", "Human handoff")}
                      </Badge>
                    )}
                    {flowNodes > 0 && (
                      <Badge variant="outline" size="xs" className="gap-1">
                        <Workflow className="h-3 w-3" />
                        {tx("chatbotsListPage.flowSteps", "{{count}} steps", { count: flowNodes })}
                      </Badge>
                    )}
                    {b.language && (
                      <Badge variant="outline" size="xs" className="gap-1">
                        <Globe className="h-3 w-3" />
                        {b.language}
                      </Badge>
                    )}
                    {b.installed_from_template_id && (
                      <Badge variant="outline" size="xs" className="gap-1">
                        <PackageCheck className="h-3 w-3" /> {t("botCardHeader.template")}
                      </Badge>
                    )}
                    {b.disabled_at && (
                      <Badge variant="warning" size="xs" className="gap-1">
                        <PowerOff className="h-3 w-3" /> {t("botCardHeader.disabled")}
                      </Badge>
                    )}
                  </div>

                  {!trashed && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Radio className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                      {deployed.length > 0 ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {deployed.map((ch) => (
                            <span
                              key={ch}
                              title={ch}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] bg-card border px-2 py-0.5 text-[11px] font-medium text-foreground capitalize"
                            >
                              <ChannelIcon channel={ch} className="w-3.5 h-3.5 shrink-0" />
                              {ch}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/75">
                          {tx("chatbotsListPage.noChannelsDeployed", "No channels deployed yet")}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--hairline)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums min-w-0">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />{" "}
                      {t("chatbotsListPage.sessions", { total_sessions: b.total_sessions })}
                    </span>
                    <span>{t("chatbotsListPage.msgs", { total_messages: b.total_messages })}</span>
                    {trashed && b.deleted_at && (
                      <span className="truncate">
                        {t("chatbotsListPage.deleted")}{" "}
                        {fmtZoned(new Date(b.deleted_at), { dateStyle: "medium" })}
                      </span>
                    )}
                  </div>

                  {!trashed && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        asChild
                        variant="outline"
                        size="xs"
                        className="rounded-full h-7 px-2.5 text-xs gap-1"
                      >
                        <Link to="/chatbots/$botId/builder" params={{ botId: b.id }}>
                          <Workflow className="h-3 w-3" />
                          {tx("chatbotsListPage.flow", "Flow")}
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        size="xs"
                        className="rounded-full h-7 px-2.5 text-xs text-brand hover:bg-[var(--brand-soft)] hover:text-brand gap-1"
                      >
                        <Link to="/chatbots/$botId" params={{ botId: b.id }}>
                          {tx("chatbotsListPage.openStudio", "Open")}
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <NewChatbotDialog open={newOpen} onOpenChange={setNewOpen} workspaceId={workspaceId} />

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          confirm?.kind === "delete"
            ? "Move to trash?"
            : confirm?.kind === "restore"
              ? "Restore chatbot(s)?"
              : "Delete permanently?"
        }
        description={
          confirm?.kind === "delete"
            ? `${confirm.ids.length} chatbot(s) will be moved to Trash. You can restore them later.`
            : confirm?.kind === "restore"
              ? `${confirm?.ids.length} chatbot(s) will be moved back to Active.`
              : `${confirm?.ids.length} chatbot(s) and their configuration will be permanently removed. This cannot be undone.`
        }
        destructive={confirm?.kind !== "restore"}
        confirmLabel={
          confirm?.kind === "delete"
            ? "Move to trash"
            : confirm?.kind === "restore"
              ? "Restore"
              : "Delete forever"
        }
        onConfirm={async () => {
          if (!confirm) return;
          if (confirm.kind === "delete") await remove.mutateAsync(confirm.ids);
          if (confirm.kind === "restore") await restore.mutateAsync(confirm.ids);
          if (confirm.kind === "purge") await purge.mutateAsync(confirm.ids);
          setConfirm(null);
        }}
      />

      <Dialog open={!!renaming} onOpenChange={(v) => !v && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chatbotsListPage.renameChatbot")}</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder={t("chatbotsListPage.chatbotName")}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenaming(null)}>
              {t("chatbotsListPage.cancel")}
            </Button>
            <Button
              disabled={!renameValue.trim() || rename.isPending}
              onClick={() => renaming && rename.mutate({ bot: renaming, name: renameValue.trim() })}
            >
              {rename.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              {t("chatbotsListPage.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UninstallTemplateDialog
        open={templateAction !== null}
        onOpenChange={(v) => !v && setTemplateAction(null)}
        action={templateAction?.kind ?? "disable"}
        botName={templateAction?.bot.name ?? ""}
        pending={disableInstalled.isPending || uninstallInstalled.isPending}
        onConfirm={async (reason) => {
          if (!templateAction) return;
          if (templateAction.kind === "disable") {
            await disableInstalled.mutateAsync({ id: templateAction.bot.id, reason });
          } else {
            await uninstallInstalled.mutateAsync({ id: templateAction.bot.id, reason });
          }
        }}
      />
    </>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getChatbot,
  upsertChatbot,
  listDeployments,
  upsertDeployment,
  removeDeployment,
  chatbotChat,
  listChatbotSessionsPage,
  deleteChatbot,
  duplicateChatbot,
  bulkUpdateChatbotStatus,
  disableInstalledChatbot,
  uninstallInstalledChatbot,
  reEnableInstalledChatbot,
  listWorkspaceChannelOverview,
  type Chatbot,
  type ChatbotChannel,
  type ChatbotReply,
} from "@/lib/chatbots/chatbots.functions";
import { CHATBOT_CHANNELS } from "@/lib/chatbots/channels";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import {
  ChannelSetupLink,
  ChannelStatusSubline,
} from "@/components/app/chatbots/channel-setup-link";
import { ProPagination } from "@/components/ui/pro-pagination";
import { ChatbotAnalyticsTab } from "@/components/app/chatbots/analytics-tab";
import { useState } from "react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModelSelect } from "@/components/app/ai/model-select";
import { Textarea } from "@/components/ui/textarea";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import {
  Bot,
  Send,
  Save,
  Trash2,
  ArrowLeft,
  Sparkles,
  Loader2,
  User,
  Workflow,
  GraduationCap,
  MoreHorizontal,
  Copy,
  Pause,
  Play,
  Check,
  X,
  PowerOff,
  Power,
  PackageX,
  PackageCheck,
  Pencil,
  Radio,
  ExternalLink,
  ArrowUpRight,
  Clock,
  BookOpen,
  Headphones,
  RotateCcw,
  MessageSquare,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { ChatbotTrainingTab } from "@/components/app/chatbots/training-tab";
import {
  UninstallTemplateDialog,
  type TemplateAction,
} from "@/components/chatbots/uninstall-template-dialog";
import { useChatbotPermissions } from "@/hooks/use-chatbot-permissions";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/chatbots/$botId")({
  head: () => ({ meta: [{ title: "Chatbot Editor" }] }),
  component: ChatbotEditorPage,
});

const STATUS_BADGE_VARIANT: Record<Chatbot["status"], "success" | "warning" | "neutral"> = {
  active: "success",
  paused: "warning",
  draft: "neutral",
  archived: "neutral",
};

function ChatbotEditorPage() {
  const { t } = useTranslation("chatbots");
  const { botId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const bot = useQuery({
    queryKey: ["chatbot", botId],
    queryFn: () => getChatbot({ data: { id: botId } }),
  });

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [templateAction, setTemplateAction] = useState<TemplateAction | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["chatbot", botId] });
    qc.invalidateQueries({ queryKey: ["chatbots"] });
  };

  const renameMut = useMutation({
    mutationFn: (name: string) =>
      upsertChatbot({ data: { id: botId, workspaceId: bot.data!.workspace_id, name } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastRenamed"));
      setEditingName(false);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const statusMut = useMutation({
    mutationFn: (status: Chatbot["status"]) =>
      bulkUpdateChatbotStatus({ data: { ids: [botId], status } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastStatusUpdated"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const duplicateMut = useMutation({
    mutationFn: () => duplicateChatbot({ data: { id: botId } }),
    onSuccess: (row) => {
      toast.success(t("chatbotEditorPage.toastDuplicated"));
      invalidate();
      navigate({ to: "/chatbots/$botId", params: { botId: row.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteMut = useMutation({
    mutationFn: () => deleteChatbot({ data: { ids: [botId] } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastChatbotMovedToTrash"));
      invalidate();
      navigate({ to: "/chatbots" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const disableInstalledMut = useMutation({
    mutationFn: (reason: string) => disableInstalledChatbot({ data: { id: botId, reason } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastTemplateBotDisabled"));
      setTemplateAction(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const uninstallInstalledMut = useMutation({
    mutationFn: (reason: string) => uninstallInstalledChatbot({ data: { id: botId, reason } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastTemplateBotUninstalled"));
      setTemplateAction(null);
      invalidate();
      navigate({ to: "/chatbots" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reEnableInstalledMut = useMutation({
    mutationFn: () => reEnableInstalledChatbot({ data: { id: botId } }),
    onSuccess: () => {
      toast.success(t("chatbotEditorPage.toastTemplateBotReEnabled"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const perms = useChatbotPermissions(bot.data?.workspace_id);

  if (bot.isLoading)
    return (
      <div className="p-12 text-center text-muted-foreground">
        <Loader2 className="animate-spin inline mr-2 h-4 w-4" />
        {t("chatbotEditorPage.loading")}
      </div>
    );
  if (!bot.data)
    return (
      <div className="p-12 text-center text-muted-foreground">
        {t("chatbotEditorPage.chatbotNotFound")}{" "}
        <Link to="/chatbots" className="text-primary underline">
          {t("chatbotEditorPage.back")}
        </Link>
      </div>
    );

  const b = bot.data;
  const readOnly = !perms.canManage;
  const startRename = () => {
    if (!perms.canRename) return;
    setNameDraft(b.name);
    setEditingName(true);
  };
  const submitRename = () => {
    const v = nameDraft.trim();
    if (!v || v === b.name) {
      setEditingName(false);
      return;
    }
    renameMut.mutate(v);
  };

  return (
    <>
      <AppTopbar
        title={
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/chatbots"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 -ml-1.5 rounded-full text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t("chatbotEditorPage.back")}</span>
            </Link>
            <span className="h-4 w-px bg-[var(--hairline)] shrink-0" aria-hidden="true" />
            {editingName ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <Input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitRename();
                    if (e.key === "Escape") setEditingName(false);
                  }}
                  className="h-8 w-52 px-2.5 text-[13px] font-medium rounded-[6px]"
                />
                <Button
                  type="button"
                  size="iconXS"
                  variant="ghost"
                  onClick={submitRename}
                  disabled={renameMut.isPending}
                  className="h-7 w-7 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 shrink-0"
                  aria-label={t("chatbotEditorPage.saveName")}
                  title={t("chatbotEditorPage.saveName")}
                >
                  {renameMut.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="iconXS"
                  variant="ghost"
                  onClick={() => setEditingName(false)}
                  className="h-7 w-7 text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
                  aria-label={t("chatbotEditorPage.cancel")}
                  title={t("chatbotEditorPage.cancel")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  onDoubleClick={startRename}
                  className="font-display text-base font-semibold truncate max-w-[240px]"
                  title={
                    perms.canRename
                      ? t("chatbotEditorPage.rename", { defaultValue: "Rename chatbot" })
                      : undefined
                  }
                >
                  {b.name}
                </span>
                {perms.canRename && (
                  <Button
                    type="button"
                    size="iconXS"
                    variant="ghost"
                    onClick={startRename}
                    className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                    aria-label={t("chatbotEditorPage.rename", {
                      defaultValue: "Rename chatbot",
                    })}
                    title={t("chatbotEditorPage.rename", {
                      defaultValue: "Rename chatbot",
                    })}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            )}
            <Badge
              variant={STATUS_BADGE_VARIANT[b.status]}
              dot
              size="xs"
              className="capitalize shrink-0"
            >
              {b.status}
            </Badge>
            {readOnly && (
              <Badge variant="outline" size="xs" className="shrink-0">
                {t("chatbotEditorPage.readOnly")}
              </Badge>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => navigate({ to: "/chatbots/$botId/builder", params: { botId } })}
              disabled={!perms.canManage}
              title={perms.canManage ? undefined : "Read-only role"}
            >
              <Workflow className="h-4 w-4 " /> {t("chatbotEditorPage.chatbotBuilder")}
            </Button>
            {perms.canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t("chatbotEditorPage.moreActions")}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {b.status === "active" ? (
                    <DropdownMenuItem
                      disabled={!perms.canChangeStatus}
                      onClick={() => statusMut.mutate("paused")}
                    >
                      <Pause className="h-4 w-4 mr-2" /> {t("chatbotEditorPage.pause")}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      disabled={!perms.canChangeStatus}
                      onClick={() => statusMut.mutate("active")}
                    >
                      <Play className="h-4 w-4 mr-2" /> {t("chatbotEditorPage.activate")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    disabled={!perms.canDuplicate || duplicateMut.isPending}
                    onClick={() => duplicateMut.mutate()}
                  >
                    <Copy className="h-4 w-4 mr-2" /> {t("chatbotEditorPage.duplicate")}
                  </DropdownMenuItem>
                  {b.installed_from_template_id && (
                    <>
                      <DropdownMenuSeparator />
                      <div className="px-2 py-1 text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                        <PackageCheck className="h-3 w-3" />{" "}
                        {t("chatbotEditorPage.installedFromTemplate")}
                      </div>
                      {!b.disabled_at ? (
                        <DropdownMenuItem
                          disabled={!perms.canManage}
                          onClick={() => setTemplateAction("disable")}
                        >
                          <PowerOff className="h-4 w-4 mr-2" />{" "}
                          {t("chatbotEditorPage.disableTemplateBot")}
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          disabled={!perms.canManage || reEnableInstalledMut.isPending}
                          onClick={() => reEnableInstalledMut.mutate()}
                        >
                          <Power className="h-4 w-4 mr-2" />{" "}
                          {t("chatbotEditorPage.reEnableTemplateBot")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        disabled={!perms.canUninstallTemplate}
                        className="text-destructive focus:text-destructive"
                        onClick={() => setTemplateAction("uninstall")}
                      >
                        <PackageX className="h-4 w-4 mr-2" />{" "}
                        {t("chatbotEditorPage.uninstallTemplateBot")}
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={!perms.canDelete}
                    className="text-destructive focus:text-destructive"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> {t("chatbotEditorPage.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("chatbotEditorPage.moveChatbotToTrash")}
        description={
          <>
            {t("chatbotEditorPage.chatbot")} <strong>{b.name}</strong>{" "}
            {t("chatbotEditorPage.willBeMovedToTrash")}
          </>
        }
        destructive
        confirmLabel={t("chatbotEditorPage.moveToTrash")}
        onConfirm={async () => {
          await deleteMut.mutateAsync();
        }}
      />
      <UninstallTemplateDialog
        open={templateAction !== null}
        onOpenChange={(v) => !v && setTemplateAction(null)}
        action={templateAction ?? "disable"}
        botName={b.name}
        pending={disableInstalledMut.isPending || uninstallInstalledMut.isPending}
        onConfirm={async (reason) => {
          if (templateAction === "disable") await disableInstalledMut.mutateAsync(reason);
          else if (templateAction === "uninstall") await uninstallInstalledMut.mutateAsync(reason);
        }}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs defaultValue="general" className="space-y-4">
          <TabsList>
            <TabsTrigger value="general">{t("chatbotEditorPage.general")}</TabsTrigger>
            <TabsTrigger value="training">
              <GraduationCap className="h-3.5 w-3.5 " />
              {t("chatbotEditorPage.training")}
            </TabsTrigger>
            <TabsTrigger value="ai">{t("chatbotEditorPage.aiRag")}</TabsTrigger>
            <TabsTrigger value="deploy">{t("chatbotEditorPage.channels")}</TabsTrigger>
            <TabsTrigger value="playground">
              {t("chatbotEditorPage.testAndPreview", { defaultValue: "Test & Preview" })}
            </TabsTrigger>
            <TabsTrigger value="sessions">{t("chatbotEditorPage.sessions")}</TabsTrigger>
            <TabsTrigger value="analytics">{t("chatbotEditorPage.analytics")}</TabsTrigger>
          </TabsList>

          <TabsContent value="general">
            <GeneralTab
              bot={bot.data}
              onSaved={() => qc.invalidateQueries({ queryKey: ["chatbot", botId] })}
            />
          </TabsContent>
          <TabsContent value="training">
            <ChatbotTrainingTab
              bot={bot.data}
              onSaved={() => qc.invalidateQueries({ queryKey: ["chatbot", botId] })}
            />
          </TabsContent>
          <TabsContent value="ai">
            <AITab
              bot={bot.data}
              onSaved={() => qc.invalidateQueries({ queryKey: ["chatbot", botId] })}
            />
          </TabsContent>
          <TabsContent value="deploy">
            <DeployTab bot={bot.data} />
          </TabsContent>
          <TabsContent value="playground">
            <TestPreviewTab bot={bot.data} />
          </TabsContent>
          <TabsContent value="sessions">
            <SessionsTab bot={bot.data} />
          </TabsContent>
          <TabsContent value="analytics">
            <ChatbotAnalyticsTab bot={bot.data} />
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

// ---------- Tabs ----------

function GeneralTab({ bot, onSaved }: { bot: Chatbot; onSaved: () => void }) {
  const { t } = useTranslation("chatbots");
  const [name, setName] = useState(bot.name);
  const [description, setDescription] = useState(bot.description ?? "");
  const [status, setStatus] = useState(bot.status);
  const [welcome, setWelcome] = useState(bot.welcome_message ?? "");
  const [fallback, setFallback] = useState(bot.fallback_message ?? "");
  const save = useMutation({
    mutationFn: () =>
      upsertChatbot({
        data: {
          id: bot.id,
          workspaceId: bot.workspace_id,
          name,
          description,
          status,
          welcome_message: welcome,
          fallback_message: fallback,
        },
      }),
    onSuccess: () => {
      toast.success(t("generalTab.toastSaved"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="layer-2 p-6 space-y-4 max-w-3xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label>{t("generalTab.name")}</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label>{t("generalTab.status")}</Label>
          <SelectMenu
            className="w-full"
            value={status}
            onChange={(e) => setStatus(e.target.value as Chatbot["status"])}
          >
            <option value="draft">{t("generalTab.draft")}</option>
            <option value="active">{t("generalTab.active")}</option>
            <option value="paused">{t("generalTab.paused")}</option>
            <option value="archived">{t("generalTab.archived")}</option>
          </SelectMenu>
        </div>
      </div>
      <div>
        <Label>{t("generalTab.description")}</Label>
        <RichTextarea rows={2} value={description} onChange={(v) => setDescription(v)} />
      </div>
      <div>
        <Label>{t("generalTab.welcomeMessage")}</Label>
        <RichTextarea rows={2} value={welcome} onChange={(v) => setWelcome(v)} />
      </div>
      <div>
        <Label>{t("generalTab.fallbackMessage")}</Label>
        <RichTextarea rows={2} value={fallback} onChange={(v) => setFallback(v)} />
      </div>
      <Button onClick={() => save.mutate()} disabled={save.isPending}>
        <Save className="h-4 w-4 " /> {t("generalTab.save")}
      </Button>
    </div>
  );
}

function AITab({ bot, onSaved }: { bot: Chatbot; onSaved: () => void }) {
  const { t } = useTranslation("chatbots");
  const [systemPrompt, setSystemPrompt] = useState(bot.system_prompt ?? "");
  const [model, setModel] = useState(bot.model ?? "google/gemini-3.8-flash");
  const [temperature, setTemperature] = useState(Number(bot.temperature));
  const [maxTokens, setMaxTokens] = useState(bot.max_tokens);
  const [ragEnabled, setRagEnabled] = useState(bot.rag_enabled);
  const [ragSim, setRagSim] = useState(Number(bot.rag_min_similarity));
  const [ragCount, setRagCount] = useState(bot.rag_match_count);
  const [handoffEnabled, setHandoffEnabled] = useState(bot.handoff_enabled);
  const [keywords, setKeywords] = useState((bot.handoff_keywords ?? []).join(", "));

  const save = useMutation({
    mutationFn: () =>
      upsertChatbot({
        data: {
          id: bot.id,
          workspaceId: bot.workspace_id,
          name: bot.name,
          system_prompt: systemPrompt,
          model,
          temperature,
          max_tokens: maxTokens,
          rag_enabled: ragEnabled,
          rag_min_similarity: ragSim,
          rag_match_count: ragCount,
          handoff_enabled: handoffEnabled,
          handoff_keywords: keywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
        },
      }),
    onSuccess: () => {
      toast.success(t("aITab.toastAiSettingsSaved"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="layer-2 p-6 space-y-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" /> {t("aITab.aiModel")}
        </h3>
        <div>
          <Label>{t("aITab.systemPrompt")}</Label>
          <Textarea
            rows={6}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
          />
        </div>
        <div>
          <Label>{t("aITab.model")}</Label>
          <ModelSelect
            workspaceId={bot.workspace_id}
            providerId={bot.provider_id}
            value={model}
            onChange={setModel}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("aITab.modelsEnabledOnYourWorkspace")}
          </p>
        </div>
        <div>
          <Label>Temperature: {temperature.toFixed(2)}</Label>
          <Slider
            min={0}
            max={2}
            step={0.1}
            value={[temperature]}
            onValueChange={(v) => setTemperature(v[0])}
          />
        </div>
        <div>
          <Label>{t("aITab.maxTokens")}</Label>
          <Input
            type="number"
            value={maxTokens}
            onChange={(e) => setMaxTokens(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="layer-2 p-6 space-y-4">
        <h3 className="text-md font-semibold">{t("aITab.knowledgeBaseRag")}</h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-base font-semibold">
              {t("aITab.enableRetrievalAugmentedGeneration")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("aITab.pullContextFromYourKnowledge")}
            </p>
          </div>
          <Switch checked={ragEnabled} onCheckedChange={setRagEnabled} />
        </div>
        <div>
          <Label>
            {t("aITab.minimumSimilarity")} {ragSim.toFixed(2)}
          </Label>
          <Slider
            min={0}
            max={1}
            step={0.05}
            value={[ragSim]}
            onValueChange={(v) => setRagSim(v[0])}
          />
        </div>
        <div>
          <Label>{t("aITab.chunksToRetrieve")}</Label>
          <Input
            type="number"
            min={1}
            max={20}
            value={ragCount}
            onChange={(e) => setRagCount(Number(e.target.value))}
          />
        </div>

        <div className="pt-4 border-t border-border">
          <h4 className="font-semibold mb-2">{t("aITab.humanHandoff")}</h4>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{t("aITab.escalateToAnAgentOn")}</p>
            <Switch checked={handoffEnabled} onCheckedChange={setHandoffEnabled} />
          </div>
          <div className="mt-3">
            <Label>{t("aITab.triggerKeywordsCommaSeparated")}</Label>
            <Input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder={t("aITab.agentHumanSupport")}
            />
          </div>
        </div>

        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          <Save className="h-4 w-4 " /> {t("aITab.saveAiSettings")}
        </Button>
      </div>
    </div>
  );
}

function DeployTab({ bot }: { bot: Chatbot }) {
  const { t } = useTranslation("chatbots");
  const tx = (key: string, fallback: string, opts?: Record<string, unknown>) =>
    t(key, { defaultValue: fallback, ...opts }) as string;
  const qc = useQueryClient();
  const [busyChannel, setBusyChannel] = useState<ChatbotChannel | null>(null);

  const deps = useQuery({
    queryKey: ["chatbot-deploys", bot.id],
    queryFn: () => listDeployments({ data: { chatbotId: bot.id } }),
  });

  const overview = useQuery({
    queryKey: ["workspace-channel-overview", bot.workspace_id],
    queryFn: () => listWorkspaceChannelOverview({ data: { workspaceId: bot.workspace_id } }),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["chatbot-deploys", bot.id] });
    qc.invalidateQueries({ queryKey: ["workspace-channel-overview", bot.workspace_id] });
    qc.invalidateQueries({ queryKey: ["chatbots"] });
  };

  const upsertMut = useMutation({
    mutationFn: (vars: { channel: ChatbotChannel; businessHoursOnly?: boolean }) => {
      setBusyChannel(vars.channel);
      return upsertDeployment({
        data: {
          workspaceId: bot.workspace_id,
          chatbotId: bot.id,
          channel: vars.channel,
          enabled: true,
          business_hours_only: vars.businessHoursOnly,
        },
      });
    },
    onSuccess: invalidateAll,
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setBusyChannel(null),
  });

  const disable = useMutation({
    mutationFn: (vars: { id: string; channel: ChatbotChannel }) => {
      setBusyChannel(vars.channel);
      return removeDeployment({ data: { id: vars.id } });
    },
    onSuccess: invalidateAll,
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setBusyChannel(null),
  });

  const accountCounts = overview.data?.accountCounts;
  const activeCount = CHATBOT_CHANNELS.filter((c) =>
    deps.data?.some((d) => d.channel === c.id && d.enabled),
  ).length;

  return (
    <div className="space-y-4">
      <div className="layer-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-base">{t("deployTab.webWidget")}</span>
            <Badge variant="neutral" size="xs">
              {activeCount} / {CHATBOT_CHANNELS.length}
            </Badge>
          </div>
          <p className="text-muted-foreground text-xs">{t("deployTab.websiteChatWidgets")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/chatbots/channels">
              <Radio className="h-3.5 w-3.5" />
              {tx("deployTab.workspaceRouting", "Channel Routing")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/widgets">
              {t("deployTab.chatWidgets")}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CHATBOT_CHANNELS.map((c) => {
          const active = deps.data?.find((d) => d.channel === c.id && d.enabled);
          const acctCount = accountCounts?.[c.id] ?? 0;
          const isBusy = busyChannel === c.id && (upsertMut.isPending || disable.isPending);

          return (
            <div
              key={c.id}
              className={`layer-2 pro-control p-5 flex flex-col justify-between gap-4 transition-colors ${
                active ? "ring-1 ring-emerald-500/25" : ""
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ChannelIcon channel={c.id} boxed className="w-9 h-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] leading-tight truncate">
                        {c.label}
                      </div>
                      <ChannelStatusSubline channel={c.id} accountCount={acctCount} />
                    </div>
                  </div>

                  {active && (
                    <Badge variant="success" dot size="xs" className="shrink-0">
                      {t("deployTab.live")}
                    </Badge>
                  )}
                </div>

                <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-2">
                  {c.description}
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--hairline)] flex items-center justify-between gap-2">
                {active ? (
                  <label
                    className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none"
                    title={tx(
                      "channelRoutingPage.businessHoursHint",
                      "Only auto-reply during workspace business hours",
                    )}
                  >
                    <Switch
                      checked={active.business_hours_only}
                      disabled={isBusy}
                      onCheckedChange={(checked) =>
                        upsertMut.mutate({ channel: c.id, businessHoursOnly: checked })
                      }
                    />
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>{tx("deployTab.businessHoursOnly", "Business hours")}</span>
                  </label>
                ) : (
                  <ChannelSetupLink
                    target={c.setupTarget}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-brand transition-colors truncate"
                  >
                    <span className="truncate">{c.setupLabel}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0" />
                  </ChannelSetupLink>
                )}

                {active ? (
                  <Button
                    variant="outline"
                    size="xs"
                    className="rounded-full h-7 px-3 text-xs shrink-0"
                    disabled={isBusy}
                    onClick={() => disable.mutate({ id: active.id, channel: c.id })}
                  >
                    {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    {t("deployTab.disconnect")}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="xs"
                    className="rounded-full h-7 px-3.5 text-xs hover:border-brand/40 hover:text-brand shrink-0"
                    disabled={isBusy}
                    onClick={() => upsertMut.mutate({ channel: c.id })}
                  >
                    {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    {t("deployTab.connect")}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TestPreviewTab({ bot }: { bot: Chatbot }) {
  const { t } = useTranslation("chatbots");
  const tx = (key: string, fallback: string, opts?: Record<string, unknown>) =>
    t(key, { defaultValue: fallback, ...opts }) as string;

  const [mode, setMode] = useState<"debug" | "widget">("debug");
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [widgetReloadKey, setWidgetReloadKey] = useState(0);
  const [lastHandoff, setLastHandoff] = useState<{ triggered: boolean; reason?: string } | null>(
    null,
  );
  const [messages, setMessages] = useState<
    Array<{ role: "user" | "assistant"; content: string; citations?: ChatbotReply["citations"] }>
  >([{ role: "assistant", content: bot.welcome_message ?? "" }]);

  const embedSrc = `/embed/chatbots/${encodeURIComponent(bot.id)}?pos=br`;

  const send = useMutation({
    // Text is passed as a variable: the input is cleared right after submit, so
    // reading it from state here would send an empty message.
    mutationFn: (text: string) =>
      chatbotChat({
        data: { chatbotId: bot.id, sessionId, channel: "web", message: text },
      }),
    onSuccess: (res) => {
      setSessionId(res.sessionId);
      if (res.handoff) {
        setLastHandoff({ triggered: true, reason: res.handoffReason });
      }
      setMessages((m) => [
        ...m,
        { role: "assistant", content: res.reply, citations: res.citations },
      ]);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleSubmit = (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || send.isPending) return;
    setMessages((m) => [...m, { role: "user", content: text }]);
    if (!overrideText) setInput("");
    send.mutate(text);
  };

  const startNewConversation = () => {
    setSessionId(undefined);
    setLastHandoff(null);
    setMessages([{ role: "assistant", content: bot.welcome_message ?? "" }]);
    setInput("");
  };

  const quickStarters = [
    tx("playgroundTab.starterCapabilities", "What can you help me with?"),
    tx("playgroundTab.starterPricing", "Tell me about pricing and plans"),
    ...(bot.handoff_enabled
      ? [tx("playgroundTab.starterHuman", "I'd like to talk to a human agent")]
      : []),
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px] items-start">
      <div className="layer-2 flex flex-col min-h-[600px] h-[70vh] overflow-hidden">
        <div className="p-4 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
              <Bot className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-base truncate">{bot.name}</span>
                <Badge
                  variant={STATUS_BADGE_VARIANT[bot.status]}
                  dot
                  size="xs"
                  className="capitalize shrink-0"
                >
                  {bot.status}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {mode === "debug"
                  ? tx("playgroundTab.debugSubtitle", "AI & RAG response preview with citations")
                  : tx("playgroundTab.widgetSubtitle", "Live embeddable visitor widget")}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "debug" | "widget")}>
              <TabsList>
                <TabsTrigger value="debug">
                  <Sparkles className="h-4 w-4" />
                  {tx("playgroundTab.modeAiDebug", "AI Debug")}
                </TabsTrigger>
                <TabsTrigger value="widget">
                  <MessageSquare className="h-4 w-4" />
                  {tx("playgroundTab.modeVisitorWidget", "Visitor Widget")}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {mode === "debug" ? (
              <Button
                variant="outline"
                size="default"
                className="rounded-full h-11 text-xs gap-1.5"
                onClick={startNewConversation}
                disabled={send.isPending}
              >
                <RotateCcw className="h-4 w-4" />
                {t("playgroundTab.newConversation")}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full h-9 text-xs gap-1.5"
                onClick={() => setWidgetReloadKey((k) => k + 1)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {tx("playgroundTab.reloadWidget", "Reload")}
              </Button>
            )}
          </div>
        </div>

        {mode === "debug" ? (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : ""}`}
                >
                  <div
                    className={`w-8 h-8 rounded-full grid place-items-center shrink-0 ${
                      m.role === "user" ? "bg-primary/10 text-primary" : "bg-muted"
                    }`}
                  >
                    {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div
                    className={`rounded-control px-4 py-2.5 max-w-[78%] text-base ${
                      m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    {m.citations && Array.isArray(m.citations) && m.citations.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-border/50 text-xs opacity-85 space-y-1">
                        <div className="font-semibold">{t("playgroundTab.sources")}</div>
                        {m.citations.map((c, ci) => (
                          <div key={ci} className="truncate">
                            [{ci + 1}] {c.title} · {(c.similarity * 100).toFixed(0)}%
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {messages.length === 1 && !send.isPending && (
                <div className="pt-2 flex flex-wrap gap-1.5 pl-10">
                  {quickStarters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSubmit(prompt)}
                      className="rounded-full border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border hover:bg-[var(--bg-row-hover)] px-3 py-1.5 text-xs text-foreground transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {send.isPending && (
                <div className="flex gap-2.5">
                  <div className="w-8 h-8 rounded-full grid place-items-center bg-muted shrink-0">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="rounded-control px-4 py-2.5 bg-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-[var(--hairline)] flex items-center gap-2">
              <Input
                placeholder={t("playgroundTab.typeAMessage")}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSubmit())
                }
                disabled={send.isPending}
              />
              <Button
                size="icon"
                className="shrink-0"
                onClick={() => handleSubmit()}
                disabled={send.isPending || !input.trim()}
                aria-label={tx("playgroundTab.sendMessage", "Send message")}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto bg-[var(--bg-recessed)] bg-card border/60 p-4 sm:p-6 flex flex-col items-center justify-center">
            <div className="layer-2 overflow-hidden w-full max-w-[390px] h-[540px] shadow-sm">
              <iframe
                key={widgetReloadKey}
                title={t("testChatTab.testChat")}
                src={embedSrc}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="layer-2 p-4 space-y-3 text-base">
          <div className="font-semibold">{t("testChatTab.test", { name: bot.name })}</div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {mode === "debug"
              ? tx(
                  "playgroundTab.debugNote",
                  "AI Debug talks directly to your bot runtime and displays matched knowledge base citations alongside each reply.",
                )
              : t("testChatTab.thisIsTheSameChat")}
          </p>
          {bot.status !== "active" && (
            <div className="rounded-[8px] border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
              {t("testChatTab.thisChatbotIsNotActive")}
            </div>
          )}
          {lastHandoff?.triggered && mode === "debug" && (
            <div className="rounded-[8px] border border-amber-500/30 bg-amber-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                {tx("playgroundTab.handoffAlertTitle", "Human Handoff Triggered")}
              </div>
              <p className="text-amber-700 leading-relaxed">
                {tx(
                  "playgroundTab.handoffAlertDesc",
                  "Active workspace agents were alerted in the Notification Center.",
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Link
                  to="/inbox"
                  className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                >
                  {tx("playgroundTab.openInboxQueue", "Open Inbox Queue")}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="text-muted-foreground hover:text-foreground underline"
                >
                  {tx("playgroundTab.resetAiTest", "Reset AI test")}
                </button>
              </div>
            </div>
          )}
          {mode === "widget" && (
            <a
              href={embedSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              {tx("playgroundTab.openStandaloneWidget", "Open standalone widget")}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <div className="layer-2 p-4 space-y-3 text-xs">
          <div className="font-semibold uppercase text-[11px] text-muted-foreground">
            {tx("playgroundTab.activeConfig", "Runtime Configuration")}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {tx("playgroundTab.modelLabel", "Model")}
              </span>
              <span className="font-medium truncate max-w-[180px]">
                {bot.model || tx("chatbotsListPage.workspaceDefaultModel", "Workspace default")}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{tx("playgroundTab.toneLabel", "Tone")}</span>
              <span className="font-medium capitalize">{bot.tone || "professional"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <BookOpen className="h-3.5 w-3.5" />
                {tx("playgroundTab.ragLabel", "Knowledge Base")}
              </span>
              <Badge variant={bot.rag_enabled ? "info" : "neutral"} size="xs">
                {bot.rag_enabled
                  ? tx("playgroundTab.enabled", "Enabled")
                  : tx("playgroundTab.disabled", "Off")}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Headphones className="h-3.5 w-3.5" />
                {tx("playgroundTab.handoffLabel", "Human handoff")}
              </span>
              <Badge variant={bot.handoff_enabled ? "purple" : "neutral"} size="xs">
                {bot.handoff_enabled
                  ? tx("playgroundTab.enabled", "Enabled")
                  : tx("playgroundTab.disabled", "Off")}
              </Badge>
            </div>
          </div>

          {bot.handoff_enabled && (bot.handoff_keywords ?? []).length > 0 && (
            <div className="pt-2 border-t border-[var(--hairline)] space-y-1.5">
              <div className="text-[11px] text-muted-foreground">
                {tx("playgroundTab.handoffKeywordsHint", "Keywords that escalate to an agent:")}
              </div>
              <div className="flex flex-wrap gap-1">
                {(bot.handoff_keywords ?? []).map((kw) => (
                  <Badge key={kw} variant="outline" size="xs">
                    {kw}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SessionsTab({ bot }: { bot: Chatbot }) {
  const { t } = useTranslation("chatbots");
  const fmtZoned = useZonedDateFormatter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const sess = useQuery({
    queryKey: ["chatbot-sessions", bot.id, page, pageSize],
    queryFn: () => listChatbotSessionsPage({ data: { chatbotId: bot.id, page, pageSize } }),
    placeholderData: (prev) => prev,
  });

  const rows = sess.data?.rows ?? [];
  const total = sess.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  return (
    <div className="space-y-4">
      <div className="layer-2 overflow-hidden">
        <table className="w-full text-base">
          <thead className="bg-muted/40 uppercase text-[11px] text-muted-foreground">
            <tr>
              <th className="text-left p-3">{t("sessionsTab.started")}</th>
              <th className="text-left p-3">{t("sessionsTab.channel")}</th>
              <th className="text-left p-3">{t("sessionsTab.status")}</th>
              <th className="text-right p-3">{t("sessionsTab.messages")}</th>
              <th className="text-left p-3">{t("sessionsTab.lastActivity")}</th>
            </tr>
          </thead>
          <tbody>
            {sess.isLoading && (
              <tr>
                <td colSpan={5} className="p-10 text-center text-muted-foreground">
                  <Loader2 className="animate-spin inline h-4 w-4 mr-2" />
                  {t("chatbotEditorPage.loading")}
                </td>
              </tr>
            )}
            {rows.map((s) => (
              <tr
                key={s.id}
                className="border-t border-[var(--hairline)] hover:bg-[var(--bg-row-hover)]/40 transition-colors"
              >
                <td className="p-3 tabular-nums">
                  {fmtZoned(new Date(s.created_at), { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="p-3">
                  <span className="inline-flex items-center gap-2 capitalize">
                    <ChannelIcon channel={s.channel} className="w-3.5 h-3.5 shrink-0" />
                    {s.channel}
                  </span>
                </td>
                <td className="p-3">
                  <Badge
                    variant={
                      s.status === "handed_off"
                        ? "warning"
                        : s.status === "closed"
                          ? "neutral"
                          : "success"
                    }
                    dot
                    size="xs"
                    className="capitalize"
                  >
                    {s.status.replace("_", " ")}
                  </Badge>
                </td>
                <td className="p-3 text-right tabular-nums">{s.message_count}</td>
                <td className="p-3 text-muted-foreground tabular-nums">
                  {s.last_message_at
                    ? fmtZoned(new Date(s.last_message_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "—"}
                </td>
              </tr>
            ))}
            {!sess.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-12 text-center text-muted-foreground">
                  {t("sessionsTab.noSessionsYetTryThe")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ProPagination
        page={safePage}
        pageSize={pageSize}
        total={total}
        pageSizes={[10, 25, 50, 100]}
        itemLabel={t("sessionsTab.itemLabel", { defaultValue: "sessions" })}
        onPage={setPage}
        onPageSize={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
      />
    </div>
  );
}

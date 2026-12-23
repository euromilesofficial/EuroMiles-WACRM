import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useChatbotPermissions } from "@/hooks/use-chatbot-permissions";
import {
  assignChannelChatbot,
  listWorkspaceChannelOverview,
  type ChatbotDeployment,
} from "@/lib/chatbots/chatbots.functions";
import {
  CHATBOT_CHANNELS,
  type ChatbotChannel,
  type ChatbotChannelCategory,
  type ChatbotChannelMeta,
} from "@/lib/chatbots/channels";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import {
  ChannelSetupLink,
  ChannelStatusSubline,
} from "@/components/app/chatbots/channel-setup-link";
import { NewChatbotDialog } from "@/components/chatbots/new-chatbot-dialog";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SelectMenu } from "@/components/ui/select-menu";
import { SearchBox } from "@/shared/components/search-box";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/chatbots/channels")({
  head: () => ({
    meta: [
      { title: "Channel Routing · AI Chatbots" },
      {
        name: "description",
        content:
          "Connect AI chatbots across WhatsApp, Instagram, Messenger, Telegram, TikTok, Viber, LINE, WeChat, Live Chat, Web Chat, SMS, and Email.",
      },
    ],
  }),
  component: ChatbotChannelsPage,
});

type CategoryFilter = "all" | ChatbotChannelCategory;

function resolveChannelDeployment(
  deployments: ChatbotDeployment[],
  channel: ChatbotChannel,
): ChatbotDeployment | undefined {
  const matches = deployments.filter((d) => d.channel === channel);
  if (matches.length === 0) return undefined;
  return matches.find((d) => d.enabled) ?? matches[0];
}

function ChatbotChannelsPage() {
  const { t } = useTranslation("chatbots");
  const tx = (key: string, fallback: string, opts?: Record<string, unknown>) =>
    t(key, { defaultValue: fallback, ...opts }) as string;

  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;
  const qc = useQueryClient();
  const perms = useChatbotPermissions(workspaceId);
  const readOnly = !perms.canManage;

  const [category, setCategory] = useState<CategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [pendingChannel, setPendingChannel] = useState<ChatbotChannel | null>(null);

  const overview = useQuery({
    queryKey: ["workspace-channel-overview", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listWorkspaceChannelOverview({ data: { workspaceId: workspaceId! } }),
  });

  const assignMut = useMutation({
    mutationFn: (vars: {
      channel: ChatbotChannel;
      chatbotId: string | null;
      enabled?: boolean;
      business_hours_only?: boolean;
    }) => {
      setPendingChannel(vars.channel);
      return assignChannelChatbot({
        data: {
          workspaceId: workspaceId!,
          channel: vars.channel,
          chatbotId: vars.chatbotId,
          enabled: vars.enabled,
          business_hours_only: vars.business_hours_only,
        },
      });
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.chatbotId
          ? tx("channelRoutingPage.toastUpdated", "Channel routing updated")
          : tx("channelRoutingPage.toastDisconnected", "Chatbot disconnected from channel"),
      );
      qc.invalidateQueries({ queryKey: ["workspace-channel-overview", workspaceId] });
      qc.invalidateQueries({ queryKey: ["chatbots"] });
      if (vars.chatbotId) {
        qc.invalidateQueries({ queryKey: ["chatbot-deploys", vars.chatbotId] });
      }
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setPendingChannel(null),
  });

  const chatbots = useMemo(() => overview.data?.chatbots ?? [], [overview.data?.chatbots]);
  const deployments = useMemo(() => overview.data?.deployments ?? [], [overview.data?.deployments]);
  const accountCounts = overview.data?.accountCounts;

  const botById = useMemo(() => {
    const map = new Map<string, (typeof chatbots)[number]>();
    for (const b of chatbots) map.set(b.id, b);
    return map;
  }, [chatbots]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CHATBOT_CHANNELS.filter((c) => {
      if (category !== "all" && c.category !== category) return false;
      if (!q) return true;
      const locDesc = tx(`channelRoutingPage.channels.${c.id}.desc`, c.description).toLowerCase();
      const locSetup = tx(`channelRoutingPage.channels.${c.id}.setup`, c.setupLabel).toLowerCase();
      return (
        c.label.toLowerCase().includes(q) ||
        locDesc.includes(q) ||
        locSetup.includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, search, t]);

  const activeChannelsCount = useMemo(
    () =>
      CHATBOT_CHANNELS.filter((c) => resolveChannelDeployment(deployments, c.id)?.enabled).length,
    [deployments],
  );

  const readyChannelsCount = useMemo(() => {
    if (!accountCounts) return 0;
    return CHATBOT_CHANNELS.filter((c) => (accountCounts[c.id] ?? 0) > 0).length;
  }, [accountCounts]);

  return (
    <>
      <AppTopbar
        title={tx("channelRoutingPage.title", "Channel Routing")}
        subtitle={tx(
          "channelRoutingPage.subtitle",
          "Connect every messaging, social, web, SMS, and email channel to an AI chatbot",
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/chatbots">
                <Bot className="h-4 w-4" />
                {tx("channelRoutingPage.allChatbots", "All Chatbots")}
              </Link>
            </Button>
            {!readOnly && (
              <Button size="sm" onClick={() => setNewOpen(true)}>
                <Plus className="h-4 w-4" />
                {tx("channelRoutingPage.newChatbot", "New Chatbot")}
              </Button>
            )}
          </div>
        }
      />

      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="layer-2 bg-gradient-to-br from-primary/10 via-surface to-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 uppercase text-[11px] text-primary font-medium">
              <Sparkles className="h-3.5 w-3.5" />
              {tx("channelRoutingPage.howItWorksBadge", "2-Step Channel Connection")}
            </div>
            <h2 className="font-bold text-lg">
              {tx(
                "channelRoutingPage.bannerHeading",
                "Route inbound customer conversations to your AI Chatbots",
              )}
            </h2>
            <p className="text-xs sm:text-base text-muted-foreground max-w-3xl">
              {tx(
                "channelRoutingPage.bannerBody",
                "1) Connect your channel account (WhatsApp, Instagram, Messenger, Telegram, TikTok, Viber, LINE, WeChat, SMS, Email, or Chat Widget). 2) Choose which AI Chatbot handles each channel below.",
              )}
            </p>
          </div>
          {chatbots.length === 0 && !overview.isLoading && !overview.isError && !readOnly && (
            <Button size="sm" onClick={() => setNewOpen(true)} className="shrink-0">
              <Plus className="h-4 w-4" />
              {tx("channelRoutingPage.createChatbotCta", "Create AI Chatbot")}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiTile
            label={tx("channelRoutingPage.kpiSupported", "Supported Channels")}
            value={CHATBOT_CHANNELS.length}
            icon={<Radio />}
            loading={overview.isLoading}
          />
          <KpiTile
            label={tx("channelRoutingPage.kpiLiveBots", "Live AI Channels")}
            value={activeChannelsCount}
            icon={<CheckCircle2 />}
            tone="emerald"
            loading={overview.isLoading}
          />
          <KpiTile
            label={tx("channelRoutingPage.kpiAccountsReady", "Accounts Configured")}
            value={readyChannelsCount}
            icon={<ExternalLink />}
            tone="blue"
            loading={overview.isLoading}
          />
          <KpiTile
            label={tx("channelRoutingPage.kpiChatbots", "AI Chatbots")}
            value={chatbots.length}
            icon={<Bot />}
            tone="purple"
            loading={overview.isLoading}
          />
        </div>

        {overview.isError && (
          <div
            role="alert"
            className="rounded-[12px] border border-rose-500/30 bg-rose-500/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-base text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {tx("channelRoutingPage.loadErrorTitle", "Could not load channel routing data")}:{" "}
                {(overview.error as Error)?.message}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void overview.refetch()}
              disabled={overview.isFetching}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tx("channelRoutingPage.loadErrorRetry", "Retry")}
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={category} onValueChange={(v) => setCategory(v as CategoryFilter)}>
            <TabsList>
              <TabsTrigger value="all">{tx("channelRoutingPage.tabAll", "All (12)")}</TabsTrigger>
              <TabsTrigger value="messaging">
                {tx("channelRoutingPage.tabMessaging", "Messaging")}
              </TabsTrigger>
              <TabsTrigger value="social">
                {tx("channelRoutingPage.tabSocial", "Social DMs")}
              </TabsTrigger>
              <TabsTrigger value="web">
                {tx("channelRoutingPage.tabWeb", "Web & Live Chat")}
              </TabsTrigger>
              <TabsTrigger value="direct">
                {tx("channelRoutingPage.tabDirect", "SMS & Email")}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <SearchBox
            value={search}
            onValueChange={setSearch}
            placeholder={tx("channelRoutingPage.searchPlaceholder", "Search channels...")}
            size="md"
            className="w-full sm:w-64"
          />
        </div>

        {overview.isLoading ? (
          <div className="layer-2 p-12 text-center text-muted-foreground">
            <Loader2 className="inline h-5 w-5 animate-spin mr-2" />
            {tx("channelRoutingPage.loading", "Loading channel routing...")}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredChannels.map((c: ChatbotChannelMeta) => {
              const dep = resolveChannelDeployment(deployments, c.id);
              const assignedBot = dep ? botById.get(dep.chatbot_id) : undefined;
              const isLive = !!(dep?.enabled && assignedBot);
              const isPaused = !!(dep && !dep.enabled && assignedBot);
              const acctCount = accountCounts?.[c.id] ?? 0;
              const isUpdating = assignMut.isPending && pendingChannel === c.id;
              const localizedDesc = tx(`channelRoutingPage.channels.${c.id}.desc`, c.description);
              const localizedSetup = tx(`channelRoutingPage.channels.${c.id}.setup`, c.setupLabel);
              const isReady = c.id === "livechat" || acctCount > 0;

              return (
                <div
                  key={c.id}
                  className={`layer-2 pro-control p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isLive ? "ring-1 ring-emerald-500/25" : ""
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

                      {(isLive || isPaused) && (
                        <Badge
                          variant={isLive ? "success" : "warning"}
                          dot
                          size="xs"
                          className="shrink-0"
                        >
                          {isLive
                            ? tx("channelRoutingPage.statusLive", "Live")
                            : tx("channelRoutingPage.statusPaused", "Paused")}
                        </Badge>
                      )}
                    </div>

                    <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-2 min-h-[2.65rem]">
                      {localizedDesc}
                    </p>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium uppercase text-muted-foreground">
                        {tx("channelRoutingPage.assignedChatbotLabel", "Assigned AI Chatbot")}
                      </div>
                      <SelectMenu
                        value={assignedBot ? assignedBot.id : "__none__"}
                        disabled={readOnly || isUpdating || overview.isError}
                        onChange={(e) => {
                          const nextBotId = e.target.value;
                          const resolvedId = nextBotId === "__none__" ? null : nextBotId;
                          assignMut.mutate({
                            channel: c.id,
                            chatbotId: resolvedId,
                            enabled: resolvedId !== null,
                            business_hours_only: dep?.business_hours_only ?? false,
                          });
                        }}
                        className="w-full h-9"
                      >
                        <option value="__none__">
                          {tx("channelRoutingPage.unassignedOption", "Manual / Human inbox")}
                        </option>
                        {chatbots.map((b) => (
                          <option key={b.id} value={b.id}>
                            {`${b.name} (${b.status})`}
                          </option>
                        ))}
                      </SelectMenu>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--hairline)] flex items-center justify-between gap-2 min-h-[36px]">
                    {assignedBot ? (
                      <>
                        <div className="flex items-center gap-3.5 min-w-0">
                          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none whitespace-nowrap">
                            <Switch
                              checked={isLive}
                              disabled={readOnly || isUpdating}
                              onCheckedChange={(checked) => {
                                assignMut.mutate({
                                  channel: c.id,
                                  chatbotId: assignedBot.id,
                                  enabled: checked,
                                  business_hours_only: dep?.business_hours_only ?? false,
                                });
                              }}
                            />
                            <span>{tx("channelRoutingPage.activeToggle", "Active")}</span>
                          </label>

                          <label
                            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none whitespace-nowrap"
                            title={tx(
                              "channelRoutingPage.businessHoursHint",
                              "Only auto-reply during workspace business hours",
                            )}
                          >
                            <Switch
                              checked={!!dep?.business_hours_only}
                              disabled={readOnly || isUpdating}
                              onCheckedChange={(checked) => {
                                assignMut.mutate({
                                  channel: c.id,
                                  chatbotId: assignedBot.id,
                                  enabled: dep?.enabled ?? true,
                                  business_hours_only: checked,
                                });
                              }}
                            />
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>{tx("channelRoutingPage.hoursShort", "Hours")}</span>
                          </label>
                        </div>

                        <Button
                          asChild
                          variant="ghost"
                          size="xs"
                          className="rounded-full h-7 px-2.5 text-xs text-brand hover:bg-[var(--brand-soft)] hover:text-brand gap-1 shrink-0"
                        >
                          <Link to="/chatbots/$botId" params={{ botId: assignedBot.id }}>
                            {tx("channelRoutingPage.editBot", "Open Bot")}
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <>
                        <span className="text-xs text-muted-foreground truncate">
                          {isReady
                            ? tx("channelRoutingPage.readyToAssign", "Ready to assign a bot")
                            : tx("channelRoutingPage.setupStepLabel", "Step 1 · Setup account")}
                        </span>

                        <ChannelSetupLink
                          target={c.setupTarget}
                          className="text-xs font-medium text-brand hover:underline shrink-0 inline-flex items-center gap-1"
                        >
                          <span>{localizedSetup}</span>
                          <ArrowRight className="h-3 w-3 shrink-0" />
                        </ChannelSetupLink>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <NewChatbotDialog
        open={newOpen}
        onOpenChange={(open) => {
          setNewOpen(open);
          if (!open && workspaceId) {
            qc.invalidateQueries({ queryKey: ["workspace-channel-overview", workspaceId] });
          }
        }}
        workspaceId={workspaceId}
      />
    </>
  );
}

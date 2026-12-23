import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Loader2,
  Plus,
  Trash2,
  Power,
  PowerOff,
  MessageCircle,
  Sparkles,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { QuickPickTemplates } from "@/components/app/chatbots/quick-pick-templates";
import { DEFAULT_TEMPLATES } from "@/lib/chatbots/message-templates";
import {
  useChatbotAnalytics,
  formatReplyRate,
  formatRelativeTime,
} from "@/hooks/use-chatbot-analytics";
import { MessengerChatbotTestDialog } from "./messenger-chatbot-test-dialog";
import { sbAny } from "@/lib/supabase/untyped";
import { useTranslation } from "react-i18next";

type ChatbotRow = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  greeting: string | null;
  welcome_message: string | null;
  fallback_message: string | null;
  total_messages: number;
  total_sessions: number;
  handoff_enabled: boolean;
  widget_config: Record<string, unknown> | null;
  updated_at: string;
};

type MessengerAccountLite = {
  id: string;
  page_id: string;
  page_name: string | null;
  status: string;
};

export function MessengerChatbotsPanel() {
  const { t } = useTranslation("channels");
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id;
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [testBot, setTestBot] = useState<ChatbotRow | null>(null);
  const [editBot, setEditBot] = useState<ChatbotRow | null>(null);

  const bots = useQuery({
    queryKey: ["messenger-chatbots", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chatbots")
        .select(
          "id,name,description,status,greeting,welcome_message,fallback_message,total_messages,total_sessions,handoff_enabled,widget_config,updated_at",
        )
        .eq("workspace_id", workspaceId!)
        .contains("widget_config", { channel: "messenger" })
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ChatbotRow[];
    },
  });

  const botIds = (bots.data ?? []).map((b) => b.id);
  const analytics = useChatbotAnalytics(botIds);

  const accounts = useQuery({
    queryKey: ["messenger-accounts-lite", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messenger_accounts")
        .select("id,page_id,page_name,status")
        .eq("workspace_id", workspaceId!)
        .order("connected_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MessengerAccountLite[];
    },
  });

  const toggleStatus = useMutation({
    mutationFn: async (bot: ChatbotRow) => {
      const next = bot.status === "active" ? "paused" : "active";
      const { error } = await sbAny(supabase)
        .from("chatbots")
        .update({ status: next })
        .eq("id", bot.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["messenger-chatbots", workspaceId] });
      toast.success(t("messengerChatbotsPanel.toastChatbotUpdated"));
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to update"),
  });

  const removeBot = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbAny(supabase).from("chatbots").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["messenger-chatbots", workspaceId] });
      toast.success(t("messengerChatbotsPanel.toastChatbotDeleted"));
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to delete"),
  });

  const connectedAccounts = (accounts.data ?? []).filter((a) => a.status === "connected");

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <Bot className="w-5 h-5 text-primary" />
            {t("messengerChatbotsPanel.messengerChatbot")}
          </h2>
          <p className="text-base text-muted-foreground mt-1">
            {t("messengerChatbotsPanel.setupAutoRepliesForFacebook")}
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setDialogOpen(true)}
          disabled={!workspaceId || connectedAccounts.length === 0}
          className="gap-1.5 rounded-full"
        >
          <Plus className="w-4 h-4" />
          {t("messengerChatbotsPanel.addChatbot")}
        </Button>
      </div>

      {connectedAccounts.length === 0 && !accounts.isLoading && (
        <div className="rounded-control border border-dashed border-border p-4 text-base text-muted-foreground flex items-center gap-3">
          <MessageCircle className="w-4 h-4 shrink-0" />
          {t("messengerChatbotsPanel.connectAFacebookPageFirst")}
        </div>
      )}

      {bots.isLoading ? (
        <div className="flex items-center gap-2 text-base text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("messengerChatbotsPanel.loadingChatbots")}
        </div>
      ) : (bots.data ?? []).length === 0 ? (
        <div className="rounded-control border border-dashed border-border p-10 text-center">
          <Bot className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
          <div className="font-semibold text-base">
            {t("messengerChatbotsPanel.noMessengerChatbotsYet")}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            {t("messengerChatbotsPanel.click")}{" "}
            <span className="font-medium text-foreground">
              {t("messengerChatbotsPanel.addChatbot")}
            </span>{" "}
            {t("messengerChatbotsPanel.toCreateYourFirstOne")}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {(bots.data ?? []).map((bot) => {
            const cfg = (bot.widget_config ?? {}) as { messenger_account_id?: string };
            const acct = (accounts.data ?? []).find((a) => a.id === cfg.messenger_account_id);
            const isActive = bot.status === "active";
            return (
              <div key={bot.id} className="layer-2 p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="font-medium text-base truncate">{bot.name}</div>
                    <Badge variant={isActive ? "default" : "secondary"} className="text-xs">
                      {isActive ? "Active" : bot.status}
                    </Badge>
                    {acct && (
                      <Badge variant="outline" className="text-xs gap-1">
                        <MessageCircle className="w-3 h-3" />
                        {acct.page_name ?? acct.page_id}
                      </Badge>
                    )}
                  </div>
                  {bot.description && (
                    <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                      {bot.description}
                    </div>
                  )}
                  {(() => {
                    const a = analytics.data?.[bot.id];
                    const sessions = a?.sessions ?? bot.total_sessions ?? 0;
                    const messages = a?.messages ?? bot.total_messages ?? 0;
                    return (
                      <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <KpiCell
                          label={t("messengerChatbotsPanel.sessions")}
                          value={String(sessions)}
                        />
                        <KpiCell
                          label={t("messengerChatbotsPanel.messages")}
                          value={String(messages)}
                        />
                        <KpiCell
                          label={t("messengerChatbotsPanel.replyRate")}
                          value={formatReplyRate(a?.replyRate ?? null)}
                        />
                        <KpiCell
                          label={t("messengerChatbotsPanel.handoffs")}
                          value={String(a?.handoffCount ?? 0)}
                        />
                        <KpiCell
                          label={t("messengerChatbotsPanel.lastActive")}
                          value={formatRelativeTime(a?.lastActiveAt ?? null)}
                        />
                      </div>
                    );
                  })()}
                  {bot.handoff_enabled && (
                    <div className="text-xs text-muted-foreground mt-2">
                      {t("messengerChatbotsPanel.humanHandoffOn")}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setTestBot(bot)}
                    className="gap-1.5 rounded-full"
                    title={t("messengerChatbotsPanel.sendATestMessageAnd")}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {t("messengerChatbotsPanel.test")}
                  </Button>
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setEditBot(bot)}
                    title={t("messengerChatbotsPanel.editTemplates")}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => toggleStatus.mutate(bot)}
                    title={isActive ? "Pause" : "Activate"}
                  >
                    {isActive ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                  </Button>
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full"
                    onClick={async () => {
                      if (await confirmDialog(`Delete "${bot.name}"?`)) removeBot.mutate(bot.id);
                    }}
                    title={t("messengerChatbotsPanel.delete")}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AddChatbotDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        accounts={connectedAccounts}
        workspaceId={workspaceId}
        onCreated={() => {
          qc.invalidateQueries({ queryKey: ["messenger-chatbots", workspaceId] });
          setDialogOpen(false);
        }}
      />

      <MessengerChatbotTestDialog
        open={!!testBot}
        onOpenChange={(v) => !v && setTestBot(null)}
        bot={testBot}
        messengerAccountId={(() => {
          if (!testBot) return undefined;
          const cfg = (testBot.widget_config ?? {}) as { messenger_account_id?: string };
          return cfg.messenger_account_id;
        })()}
        pageName={(() => {
          if (!testBot) return undefined;
          const cfg = (testBot.widget_config ?? {}) as { messenger_account_id?: string };
          const acct = (accounts.data ?? []).find((a) => a.id === cfg.messenger_account_id);
          return acct?.page_name ?? acct?.page_id ?? undefined;
        })()}
      />

      <EditChatbotDialog
        bot={editBot}
        onOpenChange={(v) => !v && setEditBot(null)}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["messenger-chatbots", workspaceId] });
          setEditBot(null);
        }}
      />
    </div>
  );
}

function AddChatbotDialog({
  open,
  onOpenChange,
  accounts,
  workspaceId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accounts: MessengerAccountLite[];
  workspaceId: string | undefined;
  onCreated: () => void;
}) {
  const { t } = useTranslation("channels");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [greeting, setGreeting] = useState(DEFAULT_TEMPLATES.greeting);
  const [fallback, setFallback] = useState(DEFAULT_TEMPLATES.fallback);
  const [handoffMessage, setHandoffMessage] = useState(DEFAULT_TEMPLATES.handoff);
  const [handoff, setHandoff] = useState(true);
  const [accountId, setAccountId] = useState<string>("");

  const create = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error("No workspace");
      if (!name.trim()) throw new Error("Name is required");
      if (!accountId) throw new Error("Select a Facebook Page");
      const { error } = await sbAny(supabase)
        .from("chatbots")
        .insert({
          workspace_id: workspaceId,
          name: name.trim(),
          description: description.trim() || null,
          greeting: greeting.trim() || null,
          welcome_message: greeting.trim() || null,
          fallback_message: fallback.trim() || null,
          handoff_enabled: handoff,
          status: "active",
          widget_config: {
            channel: "messenger",
            messenger_account_id: accountId,
            handoff_message: handoffMessage.trim() || null,
          },
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("addChatbotDialog.toastChatbotCreated"));
      setName("");
      setDescription("");
      setAccountId("");
      onCreated();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to create"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("addChatbotDialog.newMessengerChatbot")}</DialogTitle>
          <DialogDescription>
            {t("addChatbotDialog.autoReplyToFacebookMessenger")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("addChatbotDialog.facebookPage")}</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue placeholder={t("addChatbotDialog.chooseAConnectedPage")} />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.page_name ?? a.page_id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("addChatbotDialog.name")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("addChatbotDialog.supportBot")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("addChatbotDialog.description")}</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("addChatbotDialog.handlesMessagesAfterHours")}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("addChatbotDialog.greeting")}</Label>
              <QuickPickTemplates kind="greeting" onPick={setGreeting} />
            </div>
            <Textarea rows={2} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("addChatbotDialog.fallbackReply")}</Label>
              <QuickPickTemplates kind="fallback" onPick={setFallback} />
            </div>
            <Textarea rows={2} value={fallback} onChange={(e) => setFallback(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("addChatbotDialog.humanHandoffMessage")}</Label>
              <QuickPickTemplates kind="handoff" onPick={setHandoffMessage} />
            </div>
            <Textarea
              rows={2}
              value={handoffMessage}
              onChange={(e) => setHandoffMessage(e.target.value)}
              disabled={!handoff}
            />
          </div>
          <label className="flex items-center justify-between layer-2 p-3">
            <div>
              <div className="text-base font-semibold">{t("addChatbotDialog.humanHandoff")}</div>
              <div className="text-xs text-muted-foreground">
                {t("addChatbotDialog.escalateToAnAgentWhen")}
              </div>
            </div>
            <Switch checked={handoff} onCheckedChange={setHandoff} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("addChatbotDialog.cancel")}
          </Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t("addChatbotDialog.createChatbot")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KpiCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control bg-[var(--bg-recessed)] bg-card border px-2 py-1.5 min-w-0">
      <div className="uppercase text-[11px] text-muted-foreground truncate">{label}</div>
      <div className="text-xs font-medium text-foreground truncate">{value}</div>
    </div>
  );
}

function EditChatbotDialog({
  bot,
  onOpenChange,
  onSaved,
}: {
  bot: ChatbotRow | null;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation("channels");
  const [greeting, setGreeting] = useState(DEFAULT_TEMPLATES.greeting);
  const [fallback, setFallback] = useState(DEFAULT_TEMPLATES.fallback);
  const [handoffMessage, setHandoffMessage] = useState(DEFAULT_TEMPLATES.handoff);
  const [handoff, setHandoff] = useState(true);

  useEffect(() => {
    if (!bot) return;
    const cfg = (bot.widget_config ?? {}) as { handoff_message?: string };
    setGreeting(bot.greeting ?? bot.welcome_message ?? DEFAULT_TEMPLATES.greeting);
    setFallback(bot.fallback_message ?? DEFAULT_TEMPLATES.fallback);
    setHandoffMessage(cfg.handoff_message ?? DEFAULT_TEMPLATES.handoff);
    setHandoff(!!bot.handoff_enabled);
  }, [bot]);

  const save = useMutation({
    mutationFn: async () => {
      if (!bot) throw new Error("No bot");
      const cfg = { ...(bot.widget_config ?? {}), handoff_message: handoffMessage.trim() || null };
      const { error } = await supabase
        .from("chatbots")
        .update({
          greeting: greeting.trim() || null,
          welcome_message: greeting.trim() || null,
          fallback_message: fallback.trim() || null,
          handoff_enabled: handoff,
          widget_config: cfg,
        })
        .eq("id", bot.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("editChatbotDialog.toastTemplatesUpdated"));
      onSaved();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to update"),
  });

  return (
    <Dialog open={!!bot} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("editChatbotDialog.editTemplates")}</DialogTitle>
          <DialogDescription>
            {t("editChatbotDialog.updateTheGreetingFallbackAnd")} {bot?.name ?? "this bot"}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("editChatbotDialog.greeting")}</Label>
              <QuickPickTemplates kind="greeting" onPick={setGreeting} />
            </div>
            <Textarea rows={2} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("editChatbotDialog.fallbackReply")}</Label>
              <QuickPickTemplates kind="fallback" onPick={setFallback} />
            </div>
            <Textarea rows={2} value={fallback} onChange={(e) => setFallback(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{t("editChatbotDialog.humanHandoffMessage")}</Label>
              <QuickPickTemplates kind="handoff" onPick={setHandoffMessage} />
            </div>
            <Textarea
              rows={2}
              value={handoffMessage}
              onChange={(e) => setHandoffMessage(e.target.value)}
              disabled={!handoff}
            />
          </div>
          <label className="flex items-center justify-between layer-2 p-3">
            <div>
              <div className="text-base font-semibold">{t("editChatbotDialog.humanHandoff")}</div>
              <div className="text-xs text-muted-foreground">
                {t("editChatbotDialog.escalateToAnAgentWhen")}
              </div>
            </div>
            <Switch checked={handoff} onCheckedChange={setHandoff} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("editChatbotDialog.cancel")}
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !bot}>
            {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t("editChatbotDialog.saveChanges")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

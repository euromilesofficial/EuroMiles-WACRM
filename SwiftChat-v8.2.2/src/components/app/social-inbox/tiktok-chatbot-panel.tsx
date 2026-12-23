import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2, Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { sbAny } from "@/lib/supabase/untyped";
import { DEFAULT_TEMPLATES } from "@/lib/chatbots/message-templates";
import { getTikTokDmSetup } from "@/lib/tiktok-dm/accounts.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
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
import { useTranslation } from "react-i18next";

type TikTokBot = {
  id: string;
  name: string;
  status: string;
  system_prompt: string | null;
  fallback_message: string | null;
  handoff_enabled: boolean | null;
  handoff_keywords: string[] | null;
  total_sessions: number | null;
  total_messages: number | null;
  widget_config: { tiktok_account_id?: string | null } | null;
  updated_at: string;
};

const ALL_ACCOUNTS = "__all__";
const DEFAULT_INSTRUCTIONS =
  "You are the customer support assistant for our TikTok shop. Answer questions about products, prices, orders and delivery briefly and politely. If you do not know the answer, say a team member will reply soon.";

export function TikTokChatbotPanel() {
  const { t } = useTranslation("channels");
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id;
  const qc = useQueryClient();
  const fetchSetup = useServerFn(getTikTokDmSetup);
  const [editing, setEditing] = useState<TikTokBot | "new" | null>(null);

  const setup = useQuery({
    queryKey: ["tiktok-dm-setup", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fetchSetup({ data: { workspaceId: workspaceId! } }),
  });
  const accounts = setup.data?.accounts ?? [];

  const bots = useQuery({
    queryKey: ["tiktok-chatbots", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await sbAny(supabase)
        .from("chatbots")
        .select(
          "id,name,status,system_prompt,fallback_message,handoff_enabled,handoff_keywords,total_sessions,total_messages,widget_config,updated_at",
        )
        .eq("workspace_id", workspaceId!)
        .contains("widget_config", { channel: "tiktok" })
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as TikTokBot[];
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["tiktok-chatbots", workspaceId] });

  const toggle = useMutation({
    mutationFn: async (bot: TikTokBot) => {
      const { error } = await sbAny(supabase)
        .from("chatbots")
        .update({ status: bot.status === "active" ? "paused" : "active" })
        .eq("id", bot.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to update"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbAny(supabase).from("chatbots").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("tikTokChatbotPanel.toastChatbotDeleted"));
      refresh();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to delete"),
  });

  const accountLabel = (id?: string | null) => {
    if (!id) return "All TikTok accounts";
    const a = accounts.find((x) => x.id === id);
    return a
      ? a.displayName || (a.username ? `@${a.username}` : "TikTok account")
      : "Disconnected account";
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ChannelIcon channel="tiktok" boxed className="h-9 w-9" />
          <div>
            <h2 className="font-bold text-xl">{t("tikTokChatbotPanel.tiktokChatbot")}</h2>
            <p className="text-base text-muted-foreground max-w-2xl">
              {t("tikTokChatbotPanel.anAiAssistantThatAnswers")}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          className="rounded-full"
          onClick={() => setEditing("new")}
          disabled={!workspaceId}
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" /> {t("tikTokChatbotPanel.addChatbot")}
        </Button>
      </header>

      {!setup.isLoading && accounts.length === 0 && (
        <div className="rounded-control border border-dashed border-border p-4 text-base text-muted-foreground">
          {t("tikTokChatbotPanel.noTiktokBusinessAccountIs")}{" "}
          <Link
            to="/api-config/$section"
            params={{ section: "tiktok-dm" }}
            className="font-medium text-primary hover:underline"
          >
            {t("tikTokChatbotPanel.connectOneInTiktokMessages")}
          </Link>
          .
        </div>
      )}

      {bots.isLoading ? (
        <div className="flex items-center gap-2 text-base text-muted-foreground py-4">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("tikTokChatbotPanel.loadingChatbots")}
        </div>
      ) : !bots.data?.length ? (
        <div className="rounded-control border border-dashed border-border p-10 text-center">
          <Bot className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
          <div className="font-semibold text-base">
            {t("tikTokChatbotPanel.noTiktokChatbotYet")}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            {t("tikTokChatbotPanel.clickAddChatbotToCreate")}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {bots.data.map((bot) => {
            const active = bot.status === "active";
            return (
              <div
                key={bot.id}
                className="layer-2 p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-base">{bot.name}</span>
                    <Badge variant={active ? "default" : "secondary"} className="text-xs">
                      {active ? "Active" : bot.status}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {accountLabel(bot.widget_config?.tiktok_account_id)}
                    </Badge>
                  </div>
                  {bot.system_prompt && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {bot.system_prompt}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {bot.total_sessions ?? 0} {t("tikTokChatbotPanel.conversations")}{" "}
                    {bot.total_messages ?? 0} {t("tikTokChatbotPanel.messages")}
                    {bot.handoff_enabled && bot.handoff_keywords?.length
                      ? ` · Handoff on: ${bot.handoff_keywords.join(", ")}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="iconSM"
                    className="rounded-full"
                    onClick={() => setEditing(bot)}
                    aria-label={t("tikTokChatbotPanel.editChatbot")}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="iconSM"
                    className="rounded-full"
                    onClick={() => toggle.mutate(bot)}
                    aria-label={active ? "Pause chatbot" : "Activate chatbot"}
                  >
                    {active ? (
                      <PowerOff className="h-3.5 w-3.5" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="iconSM"
                    className="rounded-full"
                    onClick={async () => {
                      if (await confirmDialog(`Delete "${bot.name}"?`)) remove.mutate(bot.id);
                    }}
                    aria-label={t("tikTokChatbotPanel.deleteChatbot")}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section className="layer-2 p-4 space-y-2">
        <h3 className="text-md font-semibold">{t("tikTokChatbotPanel.howItWorks")}</h3>
        <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
          <li>{t("tikTokChatbotPanel.everyNewTextDmIs")}</li>
          <li>{t("tikTokChatbotPanel.repliesAreWrittenByThe")}</li>
          <li>{t("tikTokChatbotPanel.whenACustomerWritesA")}</li>
          <li>{t("tikTokChatbotPanel.ifTheAiIsUnavailable")}</li>
        </ul>
      </section>

      {editing && (
        <TikTokBotDialog
          bot={editing === "new" ? null : editing}
          workspaceId={workspaceId}
          accounts={accounts.map((a) => ({ id: a.id, label: accountLabel(a.id) }))}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function TikTokBotDialog({
  bot,
  workspaceId,
  accounts,
  onClose,
  onSaved,
}: {
  bot: TikTokBot | null;
  workspaceId: string | undefined;
  accounts: { id: string; label: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation("channels");
  const [name, setName] = useState(bot?.name ?? "TikTok assistant");
  const [accountId, setAccountId] = useState(bot?.widget_config?.tiktok_account_id ?? ALL_ACCOUNTS);
  const [instructions, setInstructions] = useState(bot?.system_prompt ?? DEFAULT_INSTRUCTIONS);
  const [fallback, setFallback] = useState(bot?.fallback_message ?? DEFAULT_TEMPLATES.fallback);
  const [handoff, setHandoff] = useState(bot?.handoff_enabled ?? true);
  const [keywords, setKeywords] = useState(
    (bot?.handoff_keywords ?? ["human", "agent"]).join(", "),
  );

  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error("No workspace");
      if (!name.trim()) throw new Error("Name is required");
      const payload = {
        name: name.trim(),
        system_prompt: instructions.trim() || null,
        fallback_message: fallback.trim() || null,
        handoff_enabled: handoff,
        handoff_keywords: keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
        widget_config: {
          channel: "tiktok",
          tiktok_account_id: accountId === ALL_ACCOUNTS ? null : accountId,
        },
      };
      const { error } = bot
        ? await sbAny(supabase).from("chatbots").update(payload).eq("id", bot.id)
        : await sbAny(supabase)
            .from("chatbots")
            .insert({ ...payload, workspace_id: workspaceId, status: "active" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(bot ? "Chatbot updated" : "Chatbot created");
      onSaved();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to save"),
  });

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{bot ? "Edit TikTok chatbot" : "New TikTok chatbot"}</DialogTitle>
          <DialogDescription>
            {t("tikTokBotDialog.answersTiktokDirectMessagesWith")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="tt-bot-name">{t("tikTokBotDialog.name")}</Label>
            <Input id="tt-bot-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("tikTokBotDialog.tiktokAccount")}</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ACCOUNTS}>
                  {t("tikTokBotDialog.allTiktokAccounts")}
                </SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tt-bot-instructions">{t("tikTokBotDialog.instructions")}</Label>
            <Textarea
              id="tt-bot-instructions"
              rows={5}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("tikTokBotDialog.tellTheBotAboutYour")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tt-bot-fallback">{t("tikTokBotDialog.fallbackMessage")}</Label>
            <Input
              id="tt-bot-fallback"
              value={fallback}
              onChange={(e) => setFallback(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between layer-2 p-3">
            <div>
              <div className="text-base font-semibold">{t("tikTokBotDialog.humanHandoff")}</div>
              <div className="text-xs text-muted-foreground">
                {t("tikTokBotDialog.stopTheBotWhenA")}
              </div>
            </div>
            <Switch checked={handoff} onCheckedChange={setHandoff} />
          </div>
          {handoff && (
            <div className="space-y-1.5">
              <Label htmlFor="tt-bot-keywords">
                {t("tikTokBotDialog.handoffKeywordsCommaSeparated")}
              </Label>
              <Input
                id="tt-bot-keywords"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("tikTokBotDialog.cancel")}
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
            {bot ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Send,
  CalendarClock,
  Paperclip,
  X,
  Trash2,
  Loader2,
  RefreshCw,
  MessageCircle,
  Settings,
} from "lucide-react";

import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { listMessengerAccounts } from "@/lib/messenger/accounts.functions";
import { syncMessengerConversations } from "@/lib/messenger/sync.functions";
import {
  sendMessengerNow,
  scheduleMessengerSend,
  listMessengerScheduled,
  cancelMessengerScheduled,
  listMessengerConversationsForSend,
} from "@/lib/messenger/send.functions";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/messenger/send")({
  head: () => ({
    meta: [
      { title: "Messenger — Send & Schedule" },
      {
        name: "description",
        content:
          "Send and schedule Facebook Messenger messages from your CRM using connected Page tokens.",
      },
    ],
  }),
  component: MessengerSendPage,
});

type AttachmentType = "image" | "video" | "audio" | "file";

function MessengerSendPage() {
  const { t } = useTranslation("channels");
  const qc = useQueryClient();
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id;

  const listAccounts = useServerFn(listMessengerAccounts);
  const listConvs = useServerFn(listMessengerConversationsForSend);
  const listSched = useServerFn(listMessengerScheduled);
  const cancelSched = useServerFn(cancelMessengerScheduled);
  const sendNow = useServerFn(sendMessengerNow);
  const schedule = useServerFn(scheduleMessengerSend);
  const syncConvs = useServerFn(syncMessengerConversations);

  const accountsQ = useQuery({
    queryKey: ["messenger", "accounts", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listAccounts({ data: { workspaceId: workspaceId! } }),
  });

  const [accountId, setAccountId] = useState<string>("");
  const activeAccountId = accountId || (accountsQ.data?.accounts?.[0]?.id ?? "");

  const [recipientMode, setRecipientMode] = useState<"conversation" | "psid">("conversation");
  const [conversationId, setConversationId] = useState<string>("");
  const [recipientPsid, setRecipientPsid] = useState<string>("");
  const [text, setText] = useState<string>("");
  const [attachmentType, setAttachmentType] = useState<AttachmentType | "none">("none");
  const [attachmentUrl, setAttachmentUrl] = useState<string>("");
  const [messagingType, setMessagingType] = useState<"RESPONSE" | "UPDATE" | "MESSAGE_TAG">(
    "RESPONSE",
  );
  const [tag, setTag] = useState<string>("");
  const [scheduledFor, setScheduledFor] = useState<string>("");

  const convsQ = useQuery({
    queryKey: ["messenger", "conversations", workspaceId, activeAccountId],
    enabled: !!workspaceId && !!activeAccountId && recipientMode === "conversation",
    queryFn: () =>
      listConvs({ data: { workspaceId: workspaceId!, messengerAccountId: activeAccountId } }),
  });

  const schedQ = useQuery({
    queryKey: ["messenger", "scheduled", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listSched({ data: { workspaceId: workspaceId! } }),
    refetchInterval: 15_000,
  });

  const attachment = useMemo(() => {
    if (attachmentType === "none" || !attachmentUrl.trim()) return null;
    return { type: attachmentType, url: attachmentUrl.trim() };
  }, [attachmentType, attachmentUrl]);

  const canSubmit = useMemo(() => {
    if (!workspaceId || !activeAccountId) return false;
    if (recipientMode === "conversation" && !conversationId) return false;
    if (recipientMode === "psid" && !recipientPsid.trim()) return false;
    if (!text.trim() && !attachment) return false;
    if (messagingType === "MESSAGE_TAG" && !tag.trim()) return false;
    return true;
  }, [
    workspaceId,
    activeAccountId,
    recipientMode,
    conversationId,
    recipientPsid,
    text,
    attachment,
    messagingType,
    tag,
  ]);

  function resetForm() {
    setText("");
    setAttachmentType("none");
    setAttachmentUrl("");
    setScheduledFor("");
  }

  const sendMut = useMutation({
    mutationFn: async () => {
      return sendNow({
        data: {
          workspaceId: workspaceId!,
          messengerAccountId: activeAccountId,
          conversationId: recipientMode === "conversation" ? conversationId : undefined,
          recipientPsid: recipientMode === "psid" ? recipientPsid.trim() : undefined,
          text: text.trim() ? text : null,
          attachment,
          messagingType,
          tag: messagingType === "MESSAGE_TAG" ? tag.trim() : null,
        },
      });
    },
    onSuccess: (r) => {
      toast.success(`Sent • message ${r.messageId || "delivered"}`);
      resetForm();
      qc.invalidateQueries({ queryKey: ["messenger"] });
      qc.invalidateQueries({ queryKey: ["messages"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["conversation"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const scheduleMut = useMutation({
    mutationFn: async () => {
      if (!scheduledFor) throw new Error("Pick a date & time");
      return schedule({
        data: {
          workspaceId: workspaceId!,
          messengerAccountId: activeAccountId,
          conversationId: recipientMode === "conversation" ? conversationId : undefined,
          recipientPsid: recipientMode === "psid" ? recipientPsid.trim() : undefined,
          text: text.trim() ? text : null,
          attachment,
          messagingType,
          tag: messagingType === "MESSAGE_TAG" ? tag.trim() : null,
          scheduledFor: new Date(scheduledFor).toISOString(),
        },
      });
    },
    onSuccess: (r) => {
      toast.success(`Scheduled for ${new Date(r.scheduledFor).toLocaleString()}`);
      resetForm();
      qc.invalidateQueries({ queryKey: ["messenger", "scheduled"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const syncMut = useMutation({
    mutationFn: async () => syncConvs({ data: { accountId: activeAccountId } }),
    onSuccess: () => {
      toast.success(t("messengerSendPage.toastMessengerConversationsSynced"));
      qc.invalidateQueries({ queryKey: ["messenger", "conversations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelMut = useMutation({
    mutationFn: async (id: string) => cancelSched({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      toast.success(t("messengerSendPage.toastScheduledMessageCancelled"));
      qc.invalidateQueries({ queryKey: ["messenger", "scheduled"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const accounts = accountsQ.data?.accounts ?? [];
  const convs = convsQ.data?.conversations ?? [];
  const scheduled = schedQ.data?.rows ?? [];

  const minLocal = new Date(Date.now() + 60_000).toISOString().slice(0, 16);

  return (
    <>
      <AppTopbar
        title={t("messengerSendPage.sendMessengerMessage")}
        subtitle={t("messengerSendPage.sendOrScheduleMessagesFrom")}
      />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {accounts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                <MessageCircle className="w-6 h-6 text-muted-foreground" />
              </div>
              <h3 className="font-bold text-lg mb-1">
                {t("messengerSendPage.noConnectedFacebookPages")}
              </h3>
              <p className="text-base text-muted-foreground max-w-sm mx-auto mb-5">
                {t("messengerSendPage.connectAFacebookPageTo")}
              </p>
              <Button asChild>
                <Link to="/settings">
                  <Settings className="w-4 h-4 mr-2" />{" "}
                  {t("messengerSendPage.goToSettingsMessenger")}
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("messengerSendPage.compose")}</CardTitle>
                <CardDescription>
                  {t("messengerSendPage.messageACustomerDirectlyOn")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>{t("messengerSendPage.fromPage")}</Label>
                    <Select value={activeAccountId} onValueChange={setAccountId}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("messengerSendPage.selectPage")} />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.page_name ?? a.page_id}{" "}
                            {a.status !== "connected" ? `(${a.status})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("messengerSendPage.messagingType")}</Label>
                    <Select
                      value={messagingType}
                      onValueChange={(v) => setMessagingType(v as typeof messagingType)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RESPONSE">
                          {t("messengerSendPage.response24HourWindow")}
                        </SelectItem>
                        <SelectItem value="UPDATE">{t("messengerSendPage.update")}</SelectItem>
                        <SelectItem value="MESSAGE_TAG">MESSAGE_TAG</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {messagingType === "MESSAGE_TAG" && (
                  <div className="space-y-1.5">
                    <Label>{t("messengerSendPage.messageTag")}</Label>
                    <Select value={tag} onValueChange={setTag}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("messengerSendPage.selectTag")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CONFIRMED_EVENT_UPDATE">
                          CONFIRMED_EVENT_UPDATE
                        </SelectItem>
                        <SelectItem value="POST_PURCHASE_UPDATE">POST_PURCHASE_UPDATE</SelectItem>
                        <SelectItem value="ACCOUNT_UPDATE">ACCOUNT_UPDATE</SelectItem>
                        <SelectItem value="HUMAN_AGENT">HUMAN_AGENT</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-2">
                  <Label>{t("messengerSendPage.recipient")}</Label>
                  <RadioGroup
                    value={recipientMode}
                    onValueChange={(v) => setRecipientMode(v as "conversation" | "psid")}
                    className="flex gap-6"
                  >
                    <label className="flex items-center gap-2 text-base">
                      <RadioGroupItem value="conversation" />{" "}
                      {t("messengerSendPage.existingConversation")}
                    </label>
                    <label className="flex items-center gap-2 text-base">
                      <RadioGroupItem value="psid" /> {t("messengerSendPage.psid")}
                    </label>
                  </RadioGroup>

                  {recipientMode === "conversation" ? (
                    <div className="space-y-2">
                      <Select value={conversationId} onValueChange={setConversationId}>
                        <SelectTrigger>
                          <SelectValue
                            placeholder={convsQ.isLoading ? "Loading" : "Select conversation"}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {convs.length === 0 && (
                            <div className="px-3 py-2 text-xs text-muted-foreground">
                              {t("messengerSendPage.noMessengerConversationsYetFor")}
                            </div>
                          )}
                          {convs.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.contact?.name || c.contact?.phone || "Unknown"}{" "}
                              {c.last_message_preview
                                ? `— ${c.last_message_preview.slice(0, 40)}`
                                : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {convs.length === 0 && !convsQ.isLoading && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!activeAccountId || syncMut.isPending}
                            onClick={() => syncMut.mutate()}
                          >
                            {syncMut.isPending ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <RefreshCw className="h-4 w-4 mr-2" />
                            )}
                            {t("messengerSendPage.syncConversations")}
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            {t("messengerSendPage.pullsRecentMessengerThreadsFor")}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Input
                        placeholder={t("messengerSendPage.pageScopedIdPsidE")}
                        value={recipientPsid}
                        onChange={(e) => setRecipientPsid(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("messengerSendPage.aPsidIsPageScoped")}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>{t("messengerSendPage.message")}</Label>
                  <Textarea
                    className="min-h-[120px]"
                    placeholder={t("messengerSendPage.writeYourMessage")}
                    maxLength={2000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <div className="text-xs text-muted-foreground text-right">{text.length}/2000</div>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4" /> {t("messengerSendPage.attachmentOptional")}
                  </Label>
                  <div className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)_auto]">
                    <Select
                      value={attachmentType}
                      onValueChange={(v) => setAttachmentType(v as AttachmentType | "none")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t("messengerSendPage.none")}</SelectItem>
                        <SelectItem value="image">{t("messengerSendPage.image")}</SelectItem>
                        <SelectItem value="video">{t("messengerSendPage.video")}</SelectItem>
                        <SelectItem value="audio">{t("messengerSendPage.audio")}</SelectItem>
                        <SelectItem value="file">{t("messengerSendPage.file")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder={t("messengerSendPage.publicUrlHttps")}
                      disabled={attachmentType === "none"}
                      value={attachmentUrl}
                      onChange={(e) => setAttachmentUrl(e.target.value)}
                    />
                    {attachmentUrl && (
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setAttachmentUrl("");
                          setAttachmentType("none");
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("messengerSendPage.metaFetchesAttachmentsFromThe")}
                  </p>
                </div>

                <Separator />

                <Tabs defaultValue="now">
                  <TabsList>
                    <TabsTrigger value="now">
                      <Send className="h-4 w-4 mr-2" />
                      {t("messengerSendPage.sendNow")}
                    </TabsTrigger>
                    <TabsTrigger value="later">
                      <CalendarClock className="h-4 w-4 mr-2" />
                      {t("messengerSendPage.schedule")}
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="now" className="pt-3">
                    <Button
                      className=""
                      disabled={!canSubmit || sendMut.isPending}
                      onClick={() => sendMut.mutate()}
                    >
                      {sendMut.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      {t("messengerSendPage.sendMessage")}
                    </Button>
                  </TabsContent>
                  <TabsContent value="later" className="pt-3 space-y-3">
                    <div className="space-y-1.5">
                      <Label>{t("messengerSendPage.scheduledTime")}</Label>
                      <DateTimePicker
                        className="max-w-xs"
                        fromDate={minLocal ? fromLocalDateTimeString(minLocal) : new Date()}
                        value={fromLocalDateTimeString(scheduledFor)}
                        onChange={(d) => setScheduledFor(toLocalDateTimeString(d))}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("messengerSendPage.onlyConversationsAlreadyKnownTo")}
                      </p>
                    </div>
                    <Button
                      className=""
                      disabled={
                        !canSubmit ||
                        !scheduledFor ||
                        recipientMode !== "conversation" ||
                        scheduleMut.isPending
                      }
                      onClick={() => scheduleMut.mutate()}
                    >
                      {scheduleMut.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <CalendarClock className="h-4 w-4 mr-2" />
                      )}
                      {t("messengerSendPage.schedule")}
                    </Button>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            <Card className="h-fit">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">{t("messengerSendPage.upcoming")}</CardTitle>
                  <CardDescription>
                    {t("messengerSendPage.scheduledMessengerSends")}
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => qc.invalidateQueries({ queryKey: ["messenger", "scheduled"] })}
                  aria-label={t("messengerSendPage.refresh")}
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {scheduled.length === 0 && (
                  <p className="text-base text-muted-foreground py-6 text-center">
                    {t("messengerSendPage.noScheduledMessages")}
                  </p>
                )}
                {scheduled.map((row) => {
                  const r = row as {
                    id: string;
                    body: string;
                    scheduled_for: string;
                    status: string;
                    error?: string | null;
                    message_type?: string;
                  };
                  return (
                    <div
                      key={r.id}
                      className="flex items-start justify-between gap-2 border rounded-control p-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <Badge
                            variant={
                              r.status === "pending"
                                ? "secondary"
                                : r.status === "sent"
                                  ? "default"
                                  : "destructive"
                            }
                          >
                            {r.status}
                          </Badge>
                          <span className="text-muted-foreground">
                            {new Date(r.scheduled_for).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-base truncate">
                          {r.body || `[${r.message_type ?? "attachment"}]`}
                        </p>
                        {r.error && <p className="text-xs text-destructive">{r.error}</p>}
                      </div>
                      {r.status === "pending" && (
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => cancelMut.mutate(r.id)}
                          aria-label={t("messengerSendPage.cancelScheduledMessage")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

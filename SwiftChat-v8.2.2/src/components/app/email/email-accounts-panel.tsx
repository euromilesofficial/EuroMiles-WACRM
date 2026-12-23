/**
 * Email sender accounts — connect the identity the workspace sends from and
 * (optionally) the inbound address replies arrive on. Connected accounts show
 * up in the Inbox account selector and conversations link to them.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Trash2, Power, PowerOff, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  connectEmailAccount,
  deleteEmailAccount,
  getEmailWebhookInfo,
  listEmailAccounts,
  startGmailChannelOAuth,
  updateEmailAccount,
  type EmailAccountSummary,
} from "@/lib/email/accounts.functions";
import { useTranslation } from "react-i18next";

function timeAgo(iso: string | null): string {
  if (!iso) return "never";
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.round(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation("channels");
  if (status === "connected")
    return <Badge variant="secondary">{t("statusBadge.connected")}</Badge>;
  if (status === "error") return <Badge variant="destructive">{t("statusBadge.error")}</Badge>;
  return <Badge variant="outline">{status === "disconnected" ? "Disabled" : "Pending"}</Badge>;
}

export function EmailAccountsPanel() {
  const { t } = useTranslation("channels");
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id ?? undefined;
  const qc = useQueryClient();

  const [displayName, setDisplayName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [inboundAddress, setInboundAddress] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [webhook, setWebhook] = useState<{ id: string; url: string } | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["email-accounts", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () =>
      (await listEmailAccounts({ data: { workspaceId: workspaceId! } })).accounts,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["email-accounts", workspaceId] });
    void qc.invalidateQueries({ queryKey: ["external-channel-accounts", workspaceId] });
  };

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if ((event.data as { type?: string } | null)?.type !== "swiftchat:gmail-channel-oauth") return;
      if ((event.data as { success?: boolean }).success) {
        toast.success(t("emailAccountsPanel.toastGmailAccountConnected"));
        invalidate();
      } else {
        toast.error(t("emailAccountsPanel.toastGmailConnectionFailed"));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  const connectGmail = useMutation({
    mutationFn: async () =>
      startGmailChannelOAuth({
        data: { workspaceId: workspaceId!, targetOrigin: window.location.origin },
      }),
    onSuccess: (res) => {
      window.open(res.authorizationUrl, "swiftchat-gmail-oauth", "width=480,height=640");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const connect = useMutation({
    mutationFn: async () =>
      connectEmailAccount({
        data: {
          workspaceId: workspaceId!,
          displayName: displayName.trim(),
          fromEmail: fromEmail.trim(),
          fromName: fromName.trim() || null,
          replyTo: replyTo.trim() || null,
          inboundAddress: inboundAddress.trim() || null,
          provider: "resend",
          apiKey: apiKey.trim(),
        },
      }),
    onSuccess: (res) => {
      toast.success(t("emailAccountsPanel.toastEmailAccountConnected"));
      if (res.webhookUrlPath) {
        setWebhook({ id: res.account.id, url: `${window.location.origin}${res.webhookUrlPath}` });
      }
      setApiKey("");
      setDisplayName("");
      setFromEmail("");
      setFromName("");
      setReplyTo("");
      setInboundAddress("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async (a: EmailAccountSummary) =>
      updateEmailAccount({
        data: { id: a.id, status: a.status === "connected" ? "disconnected" : "connected" },
      }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  const showWebhook = useMutation({
    mutationFn: async (id: string) => ({ id, ...(await getEmailWebhookInfo({ data: { id } })) }),
    onSuccess: (r) => setWebhook({ id: r.id, url: `${window.location.origin}${r.webhookUrlPath}` }),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => deleteEmailAccount({ data: { id } }),
    onSuccess: () => {
      toast.success(t("emailAccountsPanel.toastEmailAccountRemoved"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit =
    !!workspaceId &&
    displayName.trim().length > 0 &&
    /\S+@\S+\.\S+/.test(fromEmail) &&
    apiKey.trim().length > 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4" /> {t("emailAccountsPanel.connectAnEmailAccount")}
          </CardTitle>
          <CardDescription>{t("emailAccountsPanel.outgoingMailIsSentThrough")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={!workspaceId || connectGmail.isPending}
              onClick={() => connectGmail.mutate()}
            >
              {connectGmail.isPending ? "Opening Google sign-in" : "Connect Gmail"}
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("emailAccountsPanel.grantsReadSendAccessOnly")}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ea-name">{t("emailAccountsPanel.accountName")}</Label>
            <Input
              id="ea-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("emailAccountsPanel.supportMailbox")}
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ea-from">{t("emailAccountsPanel.fromAddress")}</Label>
            <Input
              id="ea-from"
              type="email"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              placeholder="support@yourdomain.com"
              maxLength={255}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ea-fromname">{t("emailAccountsPanel.fromNameOptional")}</Label>
            <Input
              id="ea-fromname"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder={t("emailAccountsPanel.support")}
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ea-reply">{t("emailAccountsPanel.replyToOptional")}</Label>
            <Input
              id="ea-reply"
              type="email"
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
              placeholder="team@yourdomain.com"
              maxLength={255}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="ea-inbound">{t("emailAccountsPanel.inboundAddressOptional")}</Label>
            <Input
              id="ea-inbound"
              type="email"
              value={inboundAddress}
              onChange={(e) => setInboundAddress(e.target.value)}
              placeholder="inbox@yourdomain.com"
              maxLength={255}
            />
            <p className="text-xs text-muted-foreground">
              {t("emailAccountsPanel.repliesArrivingOnThisAddress")}
            </p>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="ea-apikey">{t("emailAccountsPanel.resendApiKey")}</Label>
            <Input
              id="ea-apikey"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="re_..."
              maxLength={400}
            />
            <p className="text-xs text-muted-foreground">
              {t("emailAccountsPanel.storedEncryptedItIsFirst")}
            </p>
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">
            {t("emailAccountsPanel.domainVerificationHappensInResend")} <code>@</code>{" "}
            {t("emailAccountsPanel.forARootRecordUse")}
          </p>
          <div className="md:col-span-2">
            <Button
              size="sm"
              className="rounded-full"
              disabled={!canSubmit || connect.isPending}
              onClick={() => connect.mutate()}
            >
              {connect.isPending ? "Connecting" : "Connect account"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("emailAccountsPanel.connectedEmailAccounts")}</CardTitle>
          <CardDescription>
            {t("emailAccountsPanel.accountsAvailableToTheOmnichannel")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {accountsQuery.isLoading && (
            <p className="text-base text-muted-foreground">
              {t("emailAccountsPanel.loadingAccounts")}
            </p>
          )}
          {!accountsQuery.isLoading && (accountsQuery.data ?? []).length === 0 && (
            <p className="text-base text-muted-foreground">
              {t("emailAccountsPanel.noEmailAccountsConnectedYet")}
            </p>
          )}
          {(accountsQuery.data ?? []).length > 0 && (
            <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
              {(accountsQuery.data ?? []).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{a.display_name}</span>
                      <StatusBadge status={a.status} />
                      {a.provider === "gmail" && <Badge variant="outline">Gmail</Badge>}
                    </div>
                    <p className="truncate text-base text-muted-foreground">
                      {a.from_email}
                      {a.inbound_address ? ` · inbound: ${a.inbound_address}` : ""}
                      {a.provider === "gmail" ? ` · last synced: ${timeAgo(a.last_synced_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {a.provider === "resend" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        disabled={showWebhook.isPending}
                        onClick={() => showWebhook.mutate(a.id)}
                      >
                        <Link2 className="mr-1 h-4 w-4" /> {t("emailAccountsPanel.webhookUrl")}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate(a)}
                    >
                      {a.status === "connected" ? (
                        <>
                          <PowerOff className="mr-1 h-4 w-4" /> {t("emailAccountsPanel.disable")}
                        </>
                      ) : (
                        <>
                          <Power className="mr-1 h-4 w-4" /> {t("emailAccountsPanel.enable")}
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="rounded-full text-destructive hover:text-destructive"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(a.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {webhook?.id === a.id && (
                    <div className="w-full space-y-1 rounded bg-muted p-2">
                      <p className="text-xs text-muted-foreground">
                        {t("emailAccountsPanel.inboundWebhookKeepItSecret")}
                      </p>
                      <code className="block break-all text-xs">{webhook.url}</code>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

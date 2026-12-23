/**
 * SMS numbers — connect a real sending/receiving number (Twilio by default)
 * so inbound texts land on a real account in the Inbox instead of an
 * unattached placeholder.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Trash2, Power, PowerOff, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  connectSmsAccount,
  deleteSmsAccount,
  listSmsAccounts,
  updateSmsAccount,
  type SmsAccountSummary,
} from "@/lib/sms/accounts.functions";
import { useTranslation } from "react-i18next";

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation("campaigns");
  if (status === "connected")
    return <Badge variant="secondary">{t("statusBadge.connected")}</Badge>;
  if (status === "error") return <Badge variant="destructive">{t("statusBadge.error")}</Badge>;
  return <Badge variant="outline">{status === "disconnected" ? "Disabled" : "Pending"}</Badge>;
}

export function SmsAccountsPanel() {
  const { t } = useTranslation("campaigns");
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id ?? undefined;
  const qc = useQueryClient();

  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/webhooks/sms/twilio`
      : "/api/public/webhooks/sms/twilio";

  const accountsQuery = useQuery({
    queryKey: ["sms-accounts", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => (await listSmsAccounts({ data: { workspaceId: workspaceId! } })).accounts,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["sms-accounts", workspaceId] });
    void qc.invalidateQueries({ queryKey: ["external-channel-accounts", workspaceId] });
  };

  const connect = useMutation({
    mutationFn: async () =>
      connectSmsAccount({
        data: {
          workspaceId: workspaceId!,
          displayName: displayName.trim(),
          phoneNumber: phoneNumber.trim(),
          provider: "twilio",
          accountSid: accountSid.trim() || null,
          authToken: authToken.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success(t("smsAccountsPanel.toastSmsNumberConnected"));
      setDisplayName("");
      setPhoneNumber("");
      setAccountSid("");
      setAuthToken("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async (a: SmsAccountSummary) =>
      updateSmsAccount({
        data: { id: a.id, status: a.status === "connected" ? "disconnected" : "connected" },
      }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => deleteSmsAccount({ data: { id } }),
    onSuccess: () => {
      toast.success(t("smsAccountsPanel.toastSmsNumberRemoved"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit =
    !!workspaceId &&
    displayName.trim().length > 0 &&
    /^\+?[0-9 ()\-.]{6,24}$/.test(phoneNumber.trim());

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" /> {t("smsAccountsPanel.connectAnSmsNumber")}
          </CardTitle>
          <CardDescription>{t("smsAccountsPanel.pointYourProviderSInbound")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>{t("smsAccountsPanel.inboundWebhookUrl")}</Label>
            <div className="flex items-center gap-2">
              <Input readOnly value={webhookUrl} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="iconSM"
                className="rounded-full shrink-0"
                onClick={() => {
                  void navigator.clipboard.writeText(webhookUrl);
                  toast.success(t("smsAccountsPanel.toastWebhookUrlCopied"));
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sa-name">{t("smsAccountsPanel.accountName")}</Label>
            <Input
              id="sa-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("smsAccountsPanel.supportLine")}
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sa-phone">{t("smsAccountsPanel.phoneNumber")}</Label>
            <Input
              id="sa-phone"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+14155550123"
              maxLength={24}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sa-sid">{t("smsAccountsPanel.accountSidOptional")}</Label>
            <Input
              id="sa-sid"
              value={accountSid}
              onChange={(e) => setAccountSid(e.target.value)}
              placeholder={t("smsAccountsPanel.ac")}
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sa-token">{t("smsAccountsPanel.authTokenOptional")}</Label>
            <Input
              id="sa-token"
              type="password"
              value={authToken}
              onChange={(e) => setAuthToken(e.target.value)}
              placeholder={t("smsAccountsPanel.storedEncrypted")}
              maxLength={400}
            />
          </div>
          <div className="md:col-span-2">
            <Button
              size="sm"
              className="rounded-full"
              disabled={!canSubmit || connect.isPending}
              onClick={() => connect.mutate()}
            >
              {connect.isPending ? "Connecting" : "Connect number"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("smsAccountsPanel.connectedSmsNumbers")}</CardTitle>
          <CardDescription>
            {t("smsAccountsPanel.numbersAvailableToTheOmnichannel")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {accountsQuery.isLoading && (
            <p className="text-base text-muted-foreground">{t("smsAccountsPanel.loadingNumbers")}</p>
          )}
          {!accountsQuery.isLoading && (accountsQuery.data ?? []).length === 0 && (
            <p className="text-base text-muted-foreground">
              {t("smsAccountsPanel.noSmsNumbersConnectedYet")}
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
                    </div>
                    <p className="truncate text-base text-muted-foreground">
                      {a.phone_number} · {a.provider}
                      {a.has_auth_token ? " · token stored" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate(a)}
                    >
                      {a.status === "connected" ? (
                        <>
                          <PowerOff className="mr-1 h-4 w-4" /> {t("smsAccountsPanel.disable")}
                        </>
                      ) : (
                        <>
                          <Power className="mr-1 h-4 w-4" /> {t("smsAccountsPanel.enable")}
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
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

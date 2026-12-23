import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getGoogleConnectorSetup,
  saveGoogleConnectorSetup,
  deleteGoogleConnectorSetup,
} from "@/lib/integrations/connector-settings.functions";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export function GoogleConnectorSettings() {
  const { t } = useTranslation("features");
  const getSetup = useServerFn(getGoogleConnectorSetup);
  const saveSetup = useServerFn(saveGoogleConnectorSetup);
  const deleteSetup = useServerFn(deleteGoogleConnectorSetup);
  const qc = useQueryClient();
  const [clientAPIKey, setClientAPIKey] = useState("");
  const [backendAPIKey, setBackendAPIKey] = useState("");
  const query = useQuery({ queryKey: ["google-connector-setup"], queryFn: () => getSetup() });
  const save = useMutation({
    mutationFn: () => saveSetup({ data: { clientAPIKey, backendAPIKey } }),
    onSuccess: () => {
      setClientAPIKey("");
      setBackendAPIKey("");
      void qc.invalidateQueries({ queryKey: ["google-connector-setup"] });
      toast.success(t("googleConnectorSettings.toastGoogleWorkspaceSetupSaved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const del = useMutation({
    mutationFn: () => deleteSetup(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["google-connector-setup"] });
      toast.success(t("googleConnectorSettings.toastGoogleWorkspaceCredentialsRemov"));
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const isConfigured = !!query.data?.clientConfigured && !!query.data?.gatewayConfigured;
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t("googleConnectorSettings.googleWorkspaceOauthSetup")}</CardTitle>
          {query.data && (
            <Badge variant={isConfigured ? "success" : "warning"} dot>
              {isConfigured ? "Configured" : "Not configured"}
            </Badge>
          )}
        </div>
        <CardDescription>{t("googleConnectorSettings.inGoogleCloudConsoleCreate")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isLoading && (
          <p className="text-base text-muted-foreground">
            {t("googleConnectorSettings.checkingSetup")}
          </p>
        )}
        {query.error && (
          <p role="alert" className="text-base text-destructive">
            {query.error.message}
          </p>
        )}
        {query.data && (
          <p className="text-base">
            {t("googleConnectorSettings.clientId")}{" "}
            {query.data.clientConfigured ? "Configured" : "Required"}{" "}
            {t("googleConnectorSettings.clientSecret")}{" "}
            {query.data.gatewayConfigured ? "Configured" : "Required"}
          </p>
        )}
        {query.data && !query.data.encryptionConfigured && (
          <p role="alert" className="text-base text-destructive">
            {t("googleConnectorSettings.anAdministratorMustSetApp")}
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="google-client-key">
            {t("googleConnectorSettings.googleOauthClientId")}
          </Label>
          <Input
            id="google-client-key"
            type="password"
            autoComplete="new-password"
            value={clientAPIKey}
            onChange={(e) => setClientAPIKey(e.target.value)}
            placeholder={
              query.data?.clientConfigured
                ? "Leave blank to keep saved key"
                : "Enter Google client ID"
            }
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="google-gateway-key">
            {t("googleConnectorSettings.googleOauthClientSecret")}
          </Label>
          <Input
            id="google-gateway-key"
            type="password"
            autoComplete="new-password"
            value={backendAPIKey}
            onChange={(e) => setBackendAPIKey(e.target.value)}
            placeholder={
              query.data?.gatewayConfigured
                ? "Leave blank to keep saved key"
                : "Enter Google client secret"
            }
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {t("googleConnectorSettings.addTheseExactAuthorizedRedirect")}{" "}
          <code>
            {typeof window === "undefined"
              ? "https://your-domain/api/public/integrations/google-workspace/callback"
              : `${window.location.origin}/api/public/integrations/google-workspace/callback`}
          </code>{" "}
          ,{" "}
          <code>
            {typeof window === "undefined"
              ? "https://your-domain/api/public/booking/google-calendar/callback"
              : `${window.location.origin}/api/public/booking/google-calendar/callback`}
          </code>
          {t("googleConnectorSettings.and")}{" "}
          <code>
            {typeof window === "undefined"
              ? "https://your-domain/api/public/integrations/gmail-channel/callback"
              : `${window.location.origin}/api/public/integrations/gmail-channel/callback`}
          </code>{" "}
          {t("googleConnectorSettings.theGmailInboxChannelIn")}
        </p>
      </CardContent>
      <CardFooter className="justify-start gap-2.5 border-t border-[var(--hairline)] pt-4">
        <Button
          disabled={
            save.isPending || !query.data?.encryptionConfigured || (!clientAPIKey && !backendAPIKey)
          }
          onClick={() => save.mutate()}
        >
          {save.isPending
            ? "Saving"
            : isConfigured
              ? "Update integration setup"
              : "Save integration setup"}
        </Button>
        {isConfigured && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive hover:text-destructive">
                <Trash2 width={14} height={14} className="h-3.5 w-3.5" />{" "}
                {t("googleConnectorSettings.remove")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t("googleConnectorSettings.removeGoogleWorkspaceCredentials")}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t("googleConnectorSettings.thisDeletesTheSavedOauth")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("googleConnectorSettings.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  className={buttonVariants({ variant: "destructive", size: "sm" })}
                  disabled={del.isPending}
                  onClick={() => del.mutate()}
                >
                  {del.isPending ? "Removing" : "Remove"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardFooter>
    </Card>
  );
}

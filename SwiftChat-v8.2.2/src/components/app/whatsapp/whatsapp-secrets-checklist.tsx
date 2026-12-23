/**
 * Cloud → Secrets checklist for WhatsApp.
 *
 * Verifies that every secret referenced by the connected WhatsApp accounts
 * actually exists on the server, and gives a concrete fix for anything missing.
 */

import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  checkWhatsAppSecrets,
  type SecretsChecklist,
} from "@/lib/messaging/secrets-checklist.functions";
import { useTranslation } from "react-i18next";

export function WhatsAppSecretsChecklist({
  channelAccountId,
  secretNames,
  autoRun = true,
}: {
  channelAccountId?: string;
  /** Extra secret names to verify, e.g. the ones typed into the setup wizard. */
  secretNames?: Array<{ name: string; severity?: "required" | "recommended" }>;
  autoRun?: boolean;
}) {
  const { t } = useTranslation("whatsapp");
  const { data: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;
  const checkFn = useServerFn(checkWhatsAppSecrets);
  const startedRef = useRef(false);

  const run = useMutation<SecretsChecklist, Error, void>({
    mutationFn: () =>
      checkFn({
        data: {
          workspaceId: workspaceId!,
          channelAccountId,
          secretNames: (secretNames ?? [])
            .filter((s) => s.name.trim().length > 0)
            .map((s) => ({ name: s.name.trim(), severity: s.severity ?? "required" })),
        },
      }),
    onError: (err) => toast.error(err.message || "Secrets checklist could not run."),
  });

  const { mutate } = run;
  useEffect(() => {
    if (!autoRun || !workspaceId || startedRef.current) return;
    startedRef.current = true;
    mutate();
  }, [autoRun, workspaceId, mutate]);

  const report = run.data;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-medium">
            <KeyRound className="h-4 w-4" />
            {t("whatsAppSecretsChecklist.requiredSecrets")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("whatsAppSecretsChecklist.checksThatEverySecretYour")}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-9 gap-1.5"
          onClick={() => mutate()}
          disabled={!workspaceId || run.isPending}
        >
          {run.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {t("whatsAppSecretsChecklist.reCheck")}
        </Button>
      </div>

      {run.isPending && !report ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded" />
          <Skeleton className="h-16 w-full rounded" />
        </div>
      ) : null}

      {report ? (
        <>
          {report.missingRequired > 0 ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>
                {t("whatsAppSecretsChecklist.requiredSecret", {
                  missingRequired: report.missingRequired,
                })}
                {report.missingRequired === 1 ? "" : "s"} {t("whatsAppSecretsChecklist.missing")}
              </AlertTitle>
              <AlertDescription>
                {t("whatsAppSecretsChecklist.whatsappSendingWillFailUntil")}{" "}
                <strong>{t("whatsAppSecretsChecklist.cloudSecrets")}</strong>{" "}
                {t("whatsAppSecretsChecklist.andAddEachSecretBelow")}
              </AlertDescription>
            </Alert>
          ) : (
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>
                {t("whatsAppSecretsChecklist.allRequiredSecretsAreConfigured")}
              </AlertTitle>
              <AlertDescription>
                {report.missingRecommended > 0
                  ? `${report.missingRecommended} recommended secret${report.missingRecommended === 1 ? " is" : "s are"} still missing — see below.`
                  : "Nothing to fix here."}
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {t("whatsAppSecretsChecklist.secret", { length: report.secrets.length })}
                {report.secrets.length === 1 ? "" : "s"} {t("whatsAppSecretsChecklist.checked")}
                {report.accountsChecked > 0
                  ? ` across ${report.accountsChecked} account${report.accountsChecked === 1 ? "" : "s"}`
                  : ""}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {report.secrets.map((secret) => {
                const Icon = secret.present
                  ? CheckCircle2
                  : secret.severity === "required"
                    ? XCircle
                    : AlertTriangle;
                const tone = secret.present
                  ? "text-emerald-600 dark:text-emerald-400"
                  : secret.severity === "required"
                    ? "text-destructive"
                    : "text-amber-600 dark:text-amber-400";
                return (
                  <div
                    key={secret.name}
                    className="flex items-start gap-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-recessed)] bg-card border/50 p-3"
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                          {secret.name}
                        </code>
                        <Badge variant={secret.severity === "required" ? "default" : "secondary"}>
                          {secret.severity === "required" ? "Required" : "Recommended"}
                        </Badge>
                        {secret.present ? (
                          <span className="text-xs text-muted-foreground">
                            {t("whatsAppSecretsChecklist.configured")}
                            {secret.valueLength ? ` · ${secret.valueLength} chars` : ""}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-destructive">
                            {t("whatsAppSecretsChecklist.missing2")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{secret.purpose}</p>
                      {secret.usedBy.length > 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t("whatsAppSecretsChecklist.usedBy")} {secret.usedBy.join(", ")}
                        </p>
                      ) : null}
                      {!secret.present && secret.remedy ? (
                        <p className="text-xs">
                          <span className="font-medium">Fix: </span>
                          {secret.remedy}
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              {report.secrets.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  {t("whatsAppSecretsChecklist.noSecretsToVerifyYet")}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}
    </section>
  );
}

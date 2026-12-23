import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  getWhiteLabel,
  upsertWhiteLabel,
  verifyCustomDomain,
} from "@/lib/white-label/white-label.functions";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Globe, ShieldCheck, CheckCircle2 } from "lucide-react";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { Field } from "@/components/settings/white-label-fields";

export const Route = createFileRoute("/_authenticated/settings/domain")({
  staticData: { breadcrumb: "Custom Domain" },
  head: () => ({ meta: [{ title: "Custom Domain — Settings" }] }),
  // PARKED FEATURE. A verified domain is stored, but the app is not yet served on
  // it: there is no SSL provisioning (Cloudflare for SaaS custom hostnames) and no
  // Host→workspace lookup to apply tenant branding. Until both exist the page is
  // hidden from the nav and this redirect keeps old links out. To bring it back,
  // delete this beforeLoad and uncomment the entry in nav-config.ts.
  beforeLoad: () => {
    throw redirect({ to: "/settings/brand" });
  },
  component: CustomDomainSettings,
});

function CustomDomainSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const currentWorkspace = useCurrentWorkspace();
  const workspaceId = currentWorkspace.active?.id ?? null;
  const workspaceRole = useWorkspaceRole(workspaceId ?? undefined);
  const title = t("settings:whiteLabel.domain.title");

  let body: ReactNode;
  if (currentWorkspace.isLoading || (workspaceId && workspaceRole.isPending)) {
    body = <p className="text-muted-foreground">{t("common:actions.loading")}</p>;
  } else if (!workspaceId) {
    body = <p className="text-muted-foreground">{t("settings:whiteLabel.noWorkspace")}</p>;
  } else if (workspaceRole.data !== "owner" && workspaceRole.data !== "admin") {
    body = <p className="text-muted-foreground">{t("settings:whiteLabel.adminOnly")}</p>;
  } else {
    body = <DomainSection workspaceId={workspaceId} />;
  }

  return (
    <>
      <AppTopbar title={title} subtitle={t("settings:whiteLabel.domain.description")} />
      <main className="mx-auto max-w-4xl w-full p-6 space-y-6">{body}</main>
    </>
  );
}

/** Domain is deliberately not theme-scoped — a custom domain is a verified
 * DNS-level identity for the workspace, not a "look" a theme should swap. */
function DomainSection({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["white-label", workspaceId],
    queryFn: () => getWhiteLabel({ data: { workspaceId } }),
    enabled: Boolean(workspaceId),
  });
  const savedDomain = (data?.config as any)?.custom_domain ?? "";
  const [domain, setDomain] = useState(savedDomain);
  useEffect(() => setDomain(savedDomain), [savedDomain]);
  const verified = savedDomain === domain && (data?.config as any)?.custom_domain_verified;

  const save = useMutation({
    mutationFn: () => upsertWhiteLabel({ data: { workspaceId, custom_domain: domain || null } }),
    onSuccess: () => {
      toast.success(t("settings:whiteLabel.domain.savedToast"));
      qc.invalidateQueries({ queryKey: ["white-label"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:whiteLabel.domain.saveError")),
  });

  const verify = useMutation({
    mutationFn: () => verifyCustomDomain({ data: { workspaceId } }),
    onSuccess: () => {
      toast.success(t("settings:whiteLabel.domain.verifiedToast"));
      qc.invalidateQueries({ queryKey: ["white-label"] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("settings:whiteLabel.domain.verifyError")),
  });

  if (isLoading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="size-4" />
          {t("settings:whiteLabel.domain.title")}
        </CardTitle>
        <CardDescription>{t("settings:whiteLabel.domain.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field label={t("settings:whiteLabel.domain.fieldLabel")}>
          <Input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="app.acme.com"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => save.mutate()}
            disabled={save.isPending || domain === savedDomain}
          >
            {save.isPending
              ? t("common:actions.saving")
              : t("settings:whiteLabel.domain.saveButton")}
          </Button>
        </div>
        {domain ? (
          <div className="layer-2 p-4 text-base space-y-2">
            <p className="font-medium flex items-center gap-2">
              {t("settings:whiteLabel.domain.dnsSetupTitle")}{" "}
              {verified ? (
                <Badge className="gap-1">
                  <CheckCircle2 className="size-3" />
                  {t("settings:whiteLabel.domain.verifiedBadge")}
                </Badge>
              ) : (
                <Badge variant="secondary">{t("settings:whiteLabel.domain.pendingBadge")}</Badge>
              )}
            </p>
            <ul className="list-disc pl-5 text-muted-foreground space-y-1">
              <li>
                <Trans
                  t={t}
                  i18nKey="settings:whiteLabel.domain.dnsPoint"
                  values={{ domain }}
                  components={{ code: <code className="font-mono" /> }}
                />
              </li>
              <li>
                <Trans
                  t={t}
                  i18nKey="settings:whiteLabel.domain.dnsTxt"
                  values={{ domain, workspaceId }}
                  components={{
                    prefix: <code className="font-mono" />,
                    token: <code className="font-mono" />,
                  }}
                />
              </li>
            </ul>
            {savedDomain !== domain && (
              <p className="text-muted-foreground">
                {t("settings:whiteLabel.domain.saveBeforeVerify")}
              </p>
            )}
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => verify.mutate()}
              disabled={verify.isPending || savedDomain !== domain}
            >
              <ShieldCheck className="size-4 mr-2" />
              {verify.isPending
                ? t("settings:whiteLabel.domain.verifying")
                : t("settings:whiteLabel.domain.verifyButton")}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

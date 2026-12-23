import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCurrentWorkspace, useUpdateWorkspace } from "@/hooks/use-workspace";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/integrations/settings")({
  component: IntegrationsSettingsPage,
  staticData: { breadcrumb: "Settings" },
  head: () => ({
    meta: [
      { title: "Integration Settings" },
      {
        name: "description",
        content: "Configure global preferences for the integrations platform.",
      },
    ],
  }),
});

type IntegrationPrefs = { autoSync: boolean; notifyFailures: boolean; sandbox: boolean };
const DEFAULT_PREFS: IntegrationPrefs = { autoSync: true, notifyFailures: true, sandbox: false };

function IntegrationsSettingsPage() {
  const { t } = useTranslation("features");
  const { active } = useCurrentWorkspace();
  const update = useUpdateWorkspace(active?.id);
  const saved = (active?.preferences?.integrations ?? {}) as Partial<IntegrationPrefs>;
  const savedKey = JSON.stringify(saved);
  const [prefs, setPrefs] = useState<IntegrationPrefs>({ ...DEFAULT_PREFS, ...saved });

  useEffect(() => {
    setPrefs({ ...DEFAULT_PREFS, ...(JSON.parse(savedKey) as Partial<IntegrationPrefs>) });
  }, [active?.id, savedKey]);

  async function toggle(key: keyof IntegrationPrefs, value: boolean) {
    if (!active) return;
    const prev = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      await update.mutateAsync({
        preferences: { ...(active.preferences ?? {}), integrations: next },
      });
      toast.success(t("integrationsSettingsPage.saved", { defaultValue: "Saved" }));
    } catch (err) {
      setPrefs(prev);
      toast.error(err instanceof Error ? err.message : "Couldn't save");
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("integrationsSettingsPage.globalPreferences")}
          </CardTitle>
          <CardDescription>
            {t("integrationsSettingsPage.defaultsAppliedToEveryConnected")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="auto-sync">{t("integrationsSettingsPage.autoSyncOnInstall")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("integrationsSettingsPage.triggerAnInitialSyncAs")}
              </p>
            </div>
            <Switch
              id="auto-sync"
              checked={prefs.autoSync}
              disabled={!active || update.isPending}
              onCheckedChange={(v) => toggle("autoSync", v)}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="notify-failures">
                {t("integrationsSettingsPage.notifyOnFailures")}
              </Label>
              <p className="text-xs text-muted-foreground">
                {t("integrationsSettingsPage.emailWorkspaceAdminsWhenA")}
              </p>
            </div>
            <Switch
              id="notify-failures"
              checked={prefs.notifyFailures}
              disabled={!active || update.isPending}
              onCheckedChange={(v) => toggle("notifyFailures", v)}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="sandbox">{t("integrationsSettingsPage.sandboxMode")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("integrationsSettingsPage.routeProviderCallsToSandbox")}
              </p>
            </div>
            <Switch
              id="sandbox"
              checked={prefs.sandbox}
              disabled={!active || update.isPending}
              onCheckedChange={(v) => toggle("sandbox", v)}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

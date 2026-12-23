import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImageIcon, Loader2, Mail } from "lucide-react";
import { CustomizationPage } from "@/components/settings/customization-page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getWhiteLabel, upsertWhiteLabel } from "@/lib/white-label/white-label.functions";
import { pickBrandConfig, type ThemeConfig } from "@/lib/themes/theme-config-fields";
import { readActiveWorkspaceId, subscribeActiveTenant } from "@/lib/tenant/active-tenant";
import type { BrandingScope } from "@/lib/branding/upload";
import { EmailSection, IdentitySection, errorText } from "./settings.themes";

export const Route = createFileRoute("/_authenticated/settings/brand")({
  staticData: { breadcrumb: "Brand" },
  head: () => ({
    meta: [
      { title: "Brand — Settings" },
      {
        name: "description",
        content: "Workspace name, logos, support details, social links, and email branding.",
      },
    ],
  }),
  component: BrandPage,
});

function BrandPage() {
  const { t } = useTranslation("settings");
  return (
    <CustomizationPage
      title={t("settings:themes.brandPage.title")}
      subtitle={t("settings:themes.brandPage.subtitle")}
    >
      <BrandSettings />
    </CustomizationPage>
  );
}

type BrandSection = "identity" | "email";

/**
 * The workspace brand lives on its white-label row, apart from themes: it
 * stays the same whichever theme is live, and resetting the look keeps it.
 */
function BrandSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const workspaceId = useSyncExternalStore(
    subscribeActiveTenant,
    readActiveWorkspaceId,
    () => null,
  );
  const brandScope: BrandingScope = workspaceId
    ? { kind: "workspace", workspaceId }
    : { kind: "platform" };

  const wl = useQuery({
    queryKey: ["white-label", workspaceId],
    queryFn: () => getWhiteLabel({ data: { workspaceId } }),
    enabled: Boolean(workspaceId),
  });
  const saved = useMemo(
    () => pickBrandConfig((wl.data?.config ?? null) as ThemeConfig | null),
    [wl.data],
  );

  const [section, setSection] = useState<BrandSection>("identity");
  const [form, setForm] = useState<ThemeConfig>({});
  useEffect(() => setForm(saved), [saved]);
  const set = (k: keyof ThemeConfig, v: string | number | null) =>
    setForm((f) => ({ ...f, [k]: v }));
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const publish = useMutation({
    mutationFn: () =>
      upsertWhiteLabel({
        data: { workspaceId, ...(form as Record<string, never>), is_active: true },
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["white-label"] });
      toast.success(t("settings:themes.brandPage.published"));
    },
    onError: (e: unknown) => toast.error(errorText(e, t("settings:themes.toasts.saveFailed"))),
  });

  const sections: { key: BrandSection; icon: typeof ImageIcon; label: string }[] = [
    { key: "identity", icon: ImageIcon, label: t("settings:themes.sections.identity") },
    // The Login page section is parked with Custom Domain (see settings.themes.tsx).
    { key: "email", icon: Mail, label: t("settings:themes.sections.email") },
  ];

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <aside className="w-full shrink-0 lg:w-64">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {t("settings:themes.groups.brandTouchpoints")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 pt-0">
            {sections.map(({ key, icon: Icon, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-base transition ${
                  section === key ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted/60"
                }`}
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </button>
            ))}
          </CardContent>
        </Card>
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <p className="min-w-[220px] flex-1 text-sm text-muted-foreground">
              {t("settings:themes.brandPage.appliesTo")}
            </p>
            {dirty && <Badge variant="secondary">{t("settings:themes.badges.unsaved")}</Badge>}
            <Button
              size="default"
              onClick={() => publish.mutate()}
              disabled={!workspaceId || !dirty || publish.isPending || wl.isLoading}
            >
              {publish.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("settings:themes.brandPage.publish")}
            </Button>
          </CardContent>
        </Card>

        {section === "identity" && (
          <IdentitySection form={form} set={set} brandScope={brandScope} />
        )}
        {section === "email" && <EmailSection form={form} set={set} brandScope={brandScope} />}
      </div>
    </div>
  );
}

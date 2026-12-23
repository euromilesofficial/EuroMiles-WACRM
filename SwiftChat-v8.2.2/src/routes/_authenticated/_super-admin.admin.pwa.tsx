import { BRAND_NAME } from "@/lib/branding/brand";
import { useBrandName } from "@/hooks/use-brand-name";
import { ImageDropUpload } from "@/components/branding/image-drop-upload";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ColorPicker } from "@/components/ui/color-picker";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Save, Smartphone, Image as ImageIcon, ExternalLink } from "lucide-react";
import {
  getPlatformSettings,
  updatePlatformSetting,
} from "@/lib/admin/platform-settings.functions";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/pwa")({
  staticData: { breadcrumb: "PWA" },
  head: () => ({
    meta: [{ title: "Super Admin — PWA Settings" }, { name: "robots", content: "noindex" }],
  }),
  component: PwaSettingsPage,
});

type PwaCfg = {
  name?: string;
  short_name?: string;
  description?: string;
  theme_color?: string;
  background_color?: string;
  start_url?: string;
  scope?: string;
  display?: "standalone" | "fullscreen" | "minimal-ui" | "browser";
  orientation?: "any" | "portrait" | "landscape";
  icon_url?: string;
  icon_512_url?: string;
  splash_icon_url?: string;
  shortcut_icon_url?: string;
};

const DEFAULTS: PwaCfg = {
  name: `${BRAND_NAME}`,
  short_name: `${BRAND_NAME}`,
  description: "The AI-Powered WhatsApp CRM Platform",
  theme_color: "#0dbf84",
  background_color: "#ffffff",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "any",
  icon_url: "/icon-192.png",
  icon_512_url: "/icon-512.png",
  splash_icon_url: "/icon-maskable-512.png",
  shortcut_icon_url: "/icon-192.png",
};

function PwaSettingsPage() {
  const { t } = useTranslation("admin");
  const brandName = useBrandName();
  const qc = useQueryClient();
  const getFn = useServerFn(getPlatformSettings);
  const setFn = useServerFn(updatePlatformSetting);

  const q = useQuery({ queryKey: ["admin", "platform-settings"], queryFn: () => getFn() });
  const saved = ((q.data?.pwa?.value as PwaCfg | undefined) ?? {}) as PwaCfg;
  const dynamicDefaults = useMemo(
    () => ({ ...DEFAULTS, name: brandName, short_name: brandName }),
    [brandName],
  );
  const [d, setD] = useState<PwaCfg>({ ...dynamicDefaults, ...saved });

  useEffect(() => {
    setD({ ...dynamicDefaults, ...saved });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, dynamicDefaults]);

  const save = useMutation({
    mutationFn: () => setFn({ data: { key: "pwa", value: d as Record<string, unknown> } }),
    onSuccess: () => {
      toast.success(t("pwaSettingsPage.toastPwaSettingsSavedManifestWill"));
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const patch = (p: Partial<PwaCfg>) => setD((prev) => ({ ...prev, ...p }));

  return (
    <AdminPageShell
      title={t("pwaSettingsPage.progressiveWebApp")}
      description={`Control how ${brandName} installs on phones, tablets, and desktops. Uploaded icons feed the manifest, install prompts, splash screens, and shortcuts.`}
    >
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="h-4 w-4" />
              {t("pwaSettingsPage.identity")}
            </CardTitle>
            <CardDescription>{t("pwaSettingsPage.namesShownOnTheHome")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("pwaSettingsPage.appName")}>
              <Input
                value={d.name ?? ""}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder={brandName}
              />
            </Field>
            <Field label={t("pwaSettingsPage.shortName")}>
              <Input
                value={d.short_name ?? ""}
                onChange={(e) => patch({ short_name: e.target.value })}
                placeholder={brandName}
              />
            </Field>
            <Field label={t("pwaSettingsPage.description")} className="sm:col-span-2">
              <Textarea
                value={d.description ?? ""}
                onChange={(e) => patch({ description: e.target.value })}
                rows={2}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ImageIcon className="h-4 w-4" />
              {t("pwaSettingsPage.iconsSplash")}
            </CardTitle>
            <CardDescription>{t("pwaSettingsPage.pasteAbsoluteUrlsEG")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <IconField
              label={t("pwaSettingsPage.appIcon192192")}
              url={d.icon_url ?? ""}
              onChange={(v) => patch({ icon_url: v })}
            />
            <IconField
              label={t("pwaSettingsPage.largeIcon512512")}
              url={d.icon_512_url ?? ""}
              onChange={(v) => patch({ icon_512_url: v })}
            />
            <IconField
              label={t("pwaSettingsPage.splashIconMaskable512512")}
              url={d.splash_icon_url ?? ""}
              onChange={(v) => patch({ splash_icon_url: v })}
            />
            <IconField
              label={t("pwaSettingsPage.shortcutIcon192192")}
              url={d.shortcut_icon_url ?? ""}
              onChange={(v) => patch({ shortcut_icon_url: v })}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("pwaSettingsPage.appearance")}</CardTitle>
            <CardDescription>{t("pwaSettingsPage.colorsSurfaceTheAppOn")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("pwaSettingsPage.themeColor")}>
              <ColorPicker
                value={d.theme_color ?? ""}
                onChange={(theme_color) => patch({ theme_color })}
                placeholder="#0dbf84"
                allowOpacity={false}
                ariaLabel={t("pwaSettingsPage.themeColor")}
              />
            </Field>
            <Field label={t("pwaSettingsPage.backgroundColor")}>
              <ColorPicker
                value={d.background_color ?? ""}
                onChange={(background_color) => patch({ background_color })}
                placeholder="#ffffff"
                allowOpacity={false}
                ariaLabel={t("pwaSettingsPage.backgroundColor")}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("pwaSettingsPage.behavior")}</CardTitle>
            <CardDescription>{t("pwaSettingsPage.whereTheAppOpensAnd")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("pwaSettingsPage.startUrl")}>
              <Input
                value={d.start_url ?? "/"}
                onChange={(e) => patch({ start_url: e.target.value })}
                placeholder="/"
              />
            </Field>
            <Field label={t("pwaSettingsPage.scope")}>
              <Input
                value={d.scope ?? "/"}
                onChange={(e) => patch({ scope: e.target.value })}
                placeholder="/"
              />
            </Field>
            <Field label={t("pwaSettingsPage.displayMode")}>
              <Select
                value={d.display ?? "standalone"}
                onValueChange={(v) => patch({ display: v as PwaCfg["display"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standalone">
                    {t("pwaSettingsPage.standaloneRecommended")}
                  </SelectItem>
                  <SelectItem value="fullscreen">{t("pwaSettingsPage.fullscreen")}</SelectItem>
                  <SelectItem value="minimal-ui">{t("pwaSettingsPage.minimalUi")}</SelectItem>
                  <SelectItem value="browser">{t("pwaSettingsPage.browser")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("pwaSettingsPage.orientation")}>
              <Select
                value={d.orientation ?? "any"}
                onValueChange={(v) => patch({ orientation: v as PwaCfg["orientation"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t("pwaSettingsPage.any")}</SelectItem>
                  <SelectItem value="portrait">{t("pwaSettingsPage.portrait")}</SelectItem>
                  <SelectItem value="landscape">{t("pwaSettingsPage.landscape")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <a
            href="/api/public/manifest.webmanifest"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-base text-muted-foreground hover:text-foreground"
          >
            {t("pwaSettingsPage.viewLiveManifest")} <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="gap-2">
            <Save className="h-4 w-4" />
            {save.isPending ? "Saving" : "Save PWA settings"}
          </Button>
        </div>
      </div>
    </AdminPageShell>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-xs font-medium">{label}</Label>
      {children}
    </div>
  );
}

function IconField({
  label,
  url,
  onChange,
}: {
  label: string;
  url: string;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation("admin");
  return (
    <ImageDropUpload
      label={label}
      value={url}
      onChange={onChange}
      scope={{ kind: "platform" }}
      slot={
        label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "pwa-icon"
      }
      hint={t("iconField.pngRecommendedTransparentBackground")}
    />
  );
}

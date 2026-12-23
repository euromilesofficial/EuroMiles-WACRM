import { Brand } from "@/components/brand";
import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getWidgetConfig, saveWidgetConfig } from "@/lib/widget/widget-builder.functions";
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@/lib/widget/widget-config";
import { LiveChatWidgetPreview } from "@/components/app/widget/live-chat-widget-preview";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Save,
  RotateCcw,
  ArrowLeft,
  Paintbrush,
  Layout,
  MessageSquare,
  Type,
  Sparkles,
  Code,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/chatbots/$botId/widget-builder")({
  head: () => ({
    meta: [
      { title: "Widget Builder" },
      {
        name: "description",
        content: "Design your live chat widget visually with a real-time preview.",
      },
    ],
  }),
  component: WidgetBuilderPage,
});

function WidgetBuilderPage() {
  const { t } = useTranslation("chatbots");
  const { botId } = useParams({ from: "/_authenticated/chatbots/$botId/widget-builder" });
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["widget-config", botId],
    queryFn: () => getWidgetConfig({ data: { chatbotId: botId } }),
  });

  const [config, setConfig] = useState<WidgetConfig | null>(null);
  useEffect(() => {
    if (q.data && !config) setConfig(q.data.config);
  }, [q.data, config]);

  const save = useMutation({
    mutationFn: (c: WidgetConfig) => saveWidgetConfig({ data: { chatbotId: botId, config: c } }),
    onSuccess: () => {
      toast.success(t("widgetBuilderPage.toastWidgetSaved"));
      qc.invalidateQueries({ queryKey: ["widget-config", botId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading || !config) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const update = <K extends keyof WidgetConfig>(k: K, v: WidgetConfig[K]) =>
    setConfig((c) => (c ? { ...c, [k]: v } : c));

  return (
    <div className="flex flex-col h-full">
      <AppTopbar
        title={t("widgetBuilderPage.widgetBuilder")}
        subtitle={q.data?.chatbotName ?? ""}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/chatbots/$botId" params={{ botId }}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("widgetBuilderPage.back")}
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfig({ ...DEFAULT_WIDGET_CONFIG })}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              {t("widgetBuilderPage.reset")}
            </Button>
            <Button size="sm" onClick={() => save.mutate(config)} disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {t("widgetBuilderPage.save")}
            </Button>
          </div>
        }
      />
      <div className="border-b border-border bg-amber-500/10 px-4 py-2 text-xs text-muted-foreground flex items-center justify-between gap-4">
        <span>{t("widgetBuilderPage.appearanceChatWidgetsManage")}</span>
        <Button asChild variant="link" size="sm">
          <Link to="/widgets">{t("widgetBuilderPage.chatWidgets")}</Link>
        </Button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 min-h-0">
        {/* Controls */}
        <div className="lg:col-span-2 border-r border-border overflow-y-auto p-4">
          <Tabs defaultValue="brand">
            <TabsList className="grid grid-cols-5 w-full">
              <TabsTrigger value="brand">
                <Paintbrush className="h-4 w-4" />
              </TabsTrigger>
              <TabsTrigger value="layout">
                <Layout className="h-4 w-4" />
              </TabsTrigger>
              <TabsTrigger value="content">
                <MessageSquare className="h-4 w-4" />
              </TabsTrigger>
              <TabsTrigger value="typography">
                <Type className="h-4 w-4" />
              </TabsTrigger>
              <TabsTrigger value="advanced">
                <Code className="h-4 w-4" />
              </TabsTrigger>
            </TabsList>

            <TabsContent value="brand" className="space-y-4 mt-4">
              <Field label={t("widgetBuilderPage.logoUrl")}>
                <Input
                  value={config.logoUrl ?? ""}
                  onChange={(e) => update("logoUrl", e.target.value || null)}
                  placeholder="https:///logo.png"
                />
              </Field>
              <Field label={t("widgetBuilderPage.agentAvatarUrl")}>
                <Input
                  value={config.agentAvatarUrl ?? ""}
                  onChange={(e) => update("agentAvatarUrl", e.target.value || null)}
                  placeholder="https:///avatar.png"
                />
              </Field>
              <Field label={t("widgetBuilderPage.agentName")}>
                <Input
                  value={config.agentName}
                  onChange={(e) => update("agentName", e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("widgetBuilderPage.brandColor")}>
                  <ColorInput
                    value={config.brandColor}
                    onChange={(v) => update("brandColor", v)}
                    ariaLabel={t("widgetBuilderPage.brandColor")}
                  />
                </Field>
                <Field label={t("widgetBuilderPage.brandTextColor")}>
                  <ColorInput
                    value={config.brandTextColor}
                    onChange={(v) => update("brandTextColor", v)}
                    ariaLabel={t("widgetBuilderPage.brandTextColor")}
                  />
                </Field>
              </div>
              <Field label={t("widgetBuilderPage.theme")}>
                <Select
                  value={config.theme}
                  onValueChange={(v) => update("theme", v as WidgetConfig["theme"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">{t("widgetBuilderPage.light")}</SelectItem>
                    <SelectItem value="dark">{t("widgetBuilderPage.dark")}</SelectItem>
                    <SelectItem value="system">{t("widgetBuilderPage.system")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </TabsContent>

            <TabsContent value="layout" className="space-y-4 mt-4">
              <Field label={`Rounded corners: ${config.radius}px`}>
                <Slider
                  min={0}
                  max={32}
                  step={1}
                  value={[config.radius]}
                  onValueChange={([v]) => update("radius", v)}
                />
              </Field>
              <Field label={t("widgetBuilderPage.chatBubbleStyle")}>
                <Select
                  value={config.bubbleStyle}
                  onValueChange={(v) => update("bubbleStyle", v as WidgetConfig["bubbleStyle"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rounded">{t("widgetBuilderPage.rounded")}</SelectItem>
                    <SelectItem value="sharp">{t("widgetBuilderPage.sharp")}</SelectItem>
                    <SelectItem value="tail">{t("widgetBuilderPage.tail")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("widgetBuilderPage.launcherPosition")}>
                <Select
                  value={config.launcherPosition}
                  onValueChange={(v) =>
                    update("launcherPosition", v as WidgetConfig["launcherPosition"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bottom-right">
                      {t("widgetBuilderPage.bottomRight")}
                    </SelectItem>
                    <SelectItem value="bottom-left">{t("widgetBuilderPage.bottomLeft")}</SelectItem>
                    <SelectItem value="top-right">{t("widgetBuilderPage.topRight")}</SelectItem>
                    <SelectItem value="top-left">{t("widgetBuilderPage.topLeft")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("widgetBuilderPage.launcherIcon")}>
                <Select
                  value={config.launcherIcon}
                  onValueChange={(v) => update("launcherIcon", v as WidgetConfig["launcherIcon"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="chat">{t("widgetBuilderPage.chat")}</SelectItem>
                    <SelectItem value="message">{t("widgetBuilderPage.message")}</SelectItem>
                    <SelectItem value="sparkles">{t("widgetBuilderPage.sparkles")}</SelectItem>
                    <SelectItem value="help">{t("widgetBuilderPage.help")}</SelectItem>
                    <SelectItem value="life">{t("widgetBuilderPage.lifeRing")}</SelectItem>
                    <SelectItem value="custom">{t("widgetBuilderPage.customImage")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {config.launcherIcon === "custom" && (
                <Field label={t("widgetBuilderPage.customIconUrl")}>
                  <Input
                    value={config.launcherIconUrl ?? ""}
                    onChange={(e) => update("launcherIconUrl", e.target.value || null)}
                  />
                </Field>
              )}
              <Field label={t("widgetBuilderPage.launcherLabelOptional")}>
                <Input
                  value={config.launcherLabel ?? ""}
                  onChange={(e) => update("launcherLabel", e.target.value || null)}
                  placeholder={t("widgetBuilderPage.chatWithUs")}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Width: ${config.width}px`}>
                  <Slider
                    min={280}
                    max={560}
                    step={10}
                    value={[config.width]}
                    onValueChange={([v]) => update("width", v)}
                  />
                </Field>
                <Field label={`Height: ${config.height}px`}>
                  <Slider
                    min={360}
                    max={900}
                    step={10}
                    value={[config.height]}
                    onValueChange={([v]) => update("height", v)}
                  />
                </Field>
              </div>
              <Field label={t("widgetBuilderPage.animation")}>
                <Select
                  value={config.animation}
                  onValueChange={(v) => update("animation", v as WidgetConfig["animation"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="slide">{t("widgetBuilderPage.slideUp")}</SelectItem>
                    <SelectItem value="fade">{t("widgetBuilderPage.fade")}</SelectItem>
                    <SelectItem value="scale">{t("widgetBuilderPage.scale")}</SelectItem>
                    <SelectItem value="none">{t("widgetBuilderPage.none")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </TabsContent>

            <TabsContent value="content" className="space-y-4 mt-4">
              <Field label={t("widgetBuilderPage.welcomeTitle")}>
                <Input
                  value={config.welcomeTitle}
                  onChange={(e) => update("welcomeTitle", e.target.value)}
                />
              </Field>
              <Field label={t("widgetBuilderPage.welcomeSubtitle")}>
                <Input
                  value={config.welcomeSubtitle}
                  onChange={(e) => update("welcomeSubtitle", e.target.value)}
                />
              </Field>
              <Field label={t("widgetBuilderPage.welcomeMessage")}>
                <RichTextarea
                  rows={3}
                  value={config.welcomeMessage}
                  onChange={(v) => update("welcomeMessage", v)}
                />
              </Field>
              <Field label={t("widgetBuilderPage.inputPlaceholder")}>
                <Input
                  value={config.inputPlaceholder}
                  onChange={(e) => update("inputPlaceholder", e.target.value)}
                />
              </Field>
              <div className="flex items-center justify-between  rounded-[12px] border border-[var(--control-border)] p-3">
                <div>
                  <div className="text-base font-semibold">
                    {t("widgetBuilderPage.showBrandingFooter")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("widgetBuilderPage.poweredBy")} <Brand />"
                  </div>
                </div>
                <Switch
                  checked={config.showBrandingFooter}
                  onCheckedChange={(v) => update("showBrandingFooter", v)}
                />
              </div>
              <div className="flex items-center justify-between  rounded-[12px] border border-[var(--control-border)] p-3">
                <div>
                  <div className="text-base font-semibold">
                    {t("widgetBuilderPage.soundOnNewMessage")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("widgetBuilderPage.pingVisitorsWhenAReply")}
                  </div>
                </div>
                <Switch
                  checked={config.soundEnabled}
                  onCheckedChange={(v) => update("soundEnabled", v)}
                />
              </div>
            </TabsContent>

            <TabsContent value="typography" className="space-y-4 mt-4">
              <Field label={t("widgetBuilderPage.fontFamilyCssStack")}>
                <Input
                  value={config.fontFamily}
                  onChange={(e) => update("fontFamily", e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                {["Inter", "Poppins", "Roboto", "System UI", "Georgia", "Space Grotesk"].map(
                  (name) => (
                    <Button
                      key={name}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => update("fontFamily", `${name}, system-ui, sans-serif`)}
                    >
                      {name}
                    </Button>
                  ),
                )}
              </div>
              <Field label={`Base font size: ${config.fontSizeBase}px`}>
                <Slider
                  min={10}
                  max={20}
                  step={1}
                  value={[config.fontSizeBase]}
                  onValueChange={([v]) => update("fontSizeBase", v)}
                />
              </Field>
            </TabsContent>

            <TabsContent value="advanced" className="space-y-4 mt-4">
              <div className=" layer-2 text-xs text-muted-foreground flex gap-2">
                <Sparkles className="h-4 w-4 flex-shrink-0" />
                {t("widgetBuilderPage.customCssJsRunsInside")}
              </div>
              <Field label={t("widgetBuilderPage.customCss")}>
                <Textarea
                  rows={6}
                  className="font-mono text-xs"
                  value={config.customCss}
                  onChange={(e) => update("customCss", e.target.value)}
                  placeholder={t("widgetBuilderPage.widgetHeaderBackgroundNavy")}
                />
              </Field>
              <Field label={t("widgetBuilderPage.customJavascript")}>
                <Textarea
                  rows={6}
                  className="font-mono text-xs"
                  value={config.customJs}
                  onChange={(e) => update("customJs", e.target.value)}
                  placeholder={t("widgetBuilderPage.widgetOnopenConsoleLogOpened")}
                />
              </Field>
            </TabsContent>
          </Tabs>
        </div>

        {/* Preview */}
        <div className="lg:col-span-3 relative bg-muted/30 overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, hsl(var(--border)) 1px, transparent 0)",
              backgroundSize: "24px 24px",
            }}
          />
          <div className="relative h-full flex items-center justify-center p-6">
            <div className="relative w-full max-w-4xl h-[720px] layer-2 overflow-hidden">
              <div className="h-9 border-b border-border bg-muted/50 flex items-center gap-1.5 px-3">
                <div className="h-3 w-3 rounded-full bg-red-400" />
                <div className="h-3 w-3 rounded-full bg-yellow-400" />
                <div className="h-3 w-3 rounded-full bg-green-400" />
                <div className="ml-3 text-xs text-muted-foreground">yourwebsite.com</div>
              </div>
              <div className="relative h-[calc(100%-2rem)] p-8 overflow-hidden">
                <div className="text-3xl font-bold mb-4">{t("widgetBuilderPage.yourWebsite")}</div>
                <div className="text-muted-foreground max-w-md">
                  {t("widgetBuilderPage.thisIsAPreviewOf")}
                </div>
                <LiveChatWidgetPreview config={config} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
    </div>
  );
}

function ColorInput({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel?: string;
}) {
  return (
    <ColorPicker
      value={value}
      onChange={onChange}
      allowOpacity={false}
      clearable={false}
      ariaLabel={ariaLabel}
    />
  );
}

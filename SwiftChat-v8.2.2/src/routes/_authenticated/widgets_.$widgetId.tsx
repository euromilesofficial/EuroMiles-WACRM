import { useState, useEffect, useMemo, useCallback } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ColorPicker } from "@/components/ui/color-picker";
import { TimePicker } from "@/shared/components/time-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  Plus,
  X,
  ArrowLeft,
  Code2,
  Palette,
  Route as RouteIcon,
  BarChart3,
  CalendarClock,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { getChatWidget, updateChatWidget, type RoutingRule } from "@/lib/widgets/widgets.functions";
import { listChatbots, bulkUpdateChatbotStatus } from "@/lib/chatbots/chatbots.functions";
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@/lib/widget/widget-config";
import { DEFAULT_SCHEDULE, evaluateSchedule, type WidgetSchedule } from "@/lib/widgets/schedule";
import { InstallSnippetGenerator } from "@/components/widgets/install-snippet-generator";
import { WidgetAnalyticsDashboard } from "@/components/widgets/analytics-dashboard";
import { WidgetAppearancePreview } from "@/components/widgets/appearance-preview";
import { RoutingRuleTester } from "@/components/widgets/routing-rule-tester";
import { WidgetScheduleEditor } from "@/components/widgets/schedule-editor";
import { TimezoneSelect } from "@/components/widgets/timezone-select";
import { useTranslation } from "react-i18next";

const BRAND_COLOR_PRESETS = [
  "#075E54",
  "#2563EB",
  "#7C3AED",
  "#E11D48",
  "#EA580C",
  "#0F766E",
  "#141417",
] as const;

export const Route = createFileRoute("/_authenticated/widgets_/$widgetId")({
  head: () => ({
    meta: [
      { title: "Widget — Chat Widgets" },
      {
        name: "description",
        content:
          "Configure appearance, routing, install snippet, and analytics for this chat widget.",
      },
    ],
  }),
  loader: ({ params }) => ({
    breadcrumbs: [
      { label: "Extensions" },
      { label: "Chat Widgets", to: "/widgets" },
      { label: params.widgetId.slice(0, 8) },
    ],
  }),
  component: WidgetDetailPage,
});

function WidgetDetailPage() {
  const { t: tx } = useTranslation("helpdesk");
  const { widgetId } = Route.useParams();
  const qc = useQueryClient();
  const widgetQ = useQuery({
    queryKey: ["chat-widget", widgetId],
    queryFn: () => getChatWidget({ data: { widgetId } }),
  });

  const w = widgetQ.data;
  const [name, setName] = useState("");
  const [chatbotId, setChatbotId] = useState<string>("");
  const [config, setConfig] = useState<WidgetConfig>(DEFAULT_WIDGET_CONFIG);
  const [schedule, setSchedule] = useState<WidgetSchedule>(DEFAULT_SCHEDULE);
  const [domains, setDomains] = useState<string[]>([]);
  const [domainInput, setDomainInput] = useState("");
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [hydratedSnapshot, setHydratedSnapshot] = useState<string | null>(null);

  const serializeState = useCallback(
    (s: {
      name: string;
      chatbotId: string;
      config: WidgetConfig;
      schedule: WidgetSchedule;
      domains: string[];
      rules: RoutingRule[];
    }) => JSON.stringify(s),
    [],
  );

  useEffect(() => {
    if (!w) return;
    const nextChatbotId = w.chatbotId ?? "";
    setName(w.name);
    setChatbotId(nextChatbotId);
    setConfig(w.config);
    setSchedule(w.schedule);
    setDomains(w.allowedDomains);
    setRules(w.routingRules);
    setHydratedSnapshot(
      serializeState({
        name: w.name,
        chatbotId: nextChatbotId,
        config: w.config,
        schedule: w.schedule,
        domains: w.allowedDomains,
        rules: w.routingRules,
      }),
    );
  }, [w?.id, w?.updatedAt, serializeState]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentSnapshot = useMemo(
    () => serializeState({ name, chatbotId, config, schedule, domains, rules }),
    [name, chatbotId, config, schedule, domains, rules, serializeState],
  );
  const isDirty = hydratedSnapshot !== null && currentSnapshot !== hydratedSnapshot;

  const discardChanges = useCallback(() => {
    if (!w) return;
    const nextChatbotId = w.chatbotId ?? "";
    setName(w.name);
    setChatbotId(nextChatbotId);
    setConfig(w.config);
    setSchedule(w.schedule);
    setDomains(w.allowedDomains);
    setRules(w.routingRules);
  }, [w]);

  const botsQ = useQuery({
    queryKey: ["chatbots-min", w?.workspaceId],
    queryFn: () => listChatbots({ data: { workspaceId: w!.workspaceId } }),
    enabled: !!w?.workspaceId,
  });

  const saveMut = useMutation({
    mutationFn: () =>
      updateChatWidget({
        data: {
          widgetId,
          patch: {
            name,
            chatbotId: chatbotId || null,
            config,
            schedule,
            allowedDomains: domains,
            routingRules: rules,
          },
        },
      }),
    onSuccess: () => {
      setHydratedSnapshot(currentSnapshot);
      toast.success(tx("widgetDetailPage.toastSaved"));
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (!isDirty) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!saveMut.isPending) saveMut.mutate();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDirty, saveMut]);

  const activeToggleMut = useMutation({
    mutationFn: (next: boolean) =>
      updateChatWidget({ data: { widgetId, patch: { isActive: next } } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
      qc.invalidateQueries({ queryKey: ["chat-widgets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** One-click publish: a paused bot makes the public embed refuse sessions. */
  const activateBot = useMutation({
    mutationFn: (botId: string) =>
      bulkUpdateChatbotStatus({ data: { ids: [botId], status: "active" } }),
    onSuccess: () => {
      toast.success(tx("widgetDetailPage.toastChatbotActivatedTheWidgetCan"));
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
      qc.invalidateQueries({ queryKey: ["chatbots"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const scheduleEval = w ? evaluateSchedule(schedule) : null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const topbarTitle = (
    <div className="flex items-center gap-2 min-w-0">
      <Link
        to="/widgets"
        className="inline-flex items-center gap-1.5 h-7 px-2.5 -ml-1.5 rounded-full text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{tx("widgetDetailPage.back")}</span>
      </Link>
      <span className="h-4 w-px bg-[var(--hairline)] shrink-0" aria-hidden="true" />
      <span className="truncate">{name || tx("widgetDetailPage.widget")}</span>
    </div>
  );

  if (widgetQ.isLoading || !w) {
    return (
      <div className="flex flex-col">
        <AppTopbar title={topbarTitle} />
        <div className="grid h-40 place-items-center">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <AppTopbar
        title={topbarTitle}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={isDirty ? "warning" : "success"} dot>
              {isDirty ? tx("widgetDetailPage.unsavedChanges") : tx("widgetDetailPage.allSaved")}
            </Badge>
            {isDirty && (
              <Button
                size="sm"
                variant="outline"
                onClick={discardChanges}
                disabled={saveMut.isPending}
              >
                <RotateCcw className="size-3.5" />
                {tx("widgetDetailPage.discard")}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => saveMut.mutate()}
              disabled={!isDirty || saveMut.isPending}
            >
              {saveMut.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              {tx("widgetDetailPage.saveChanges")}
            </Button>
          </div>
        }
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 pb-24 md:px-6">
        <Tabs defaultValue="install" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="install">
              <Code2 className="size-4" /> {tx("widgetDetailPage.install")}
            </TabsTrigger>
            <TabsTrigger value="appearance">
              <Palette className="size-4" /> {tx("widgetDetailPage.appearance")}
            </TabsTrigger>
            <TabsTrigger value="schedule">
              <CalendarClock className="size-4" /> {tx("widgetDetailPage.schedule")}
            </TabsTrigger>
            <TabsTrigger value="routing">
              <RouteIcon className="size-4" /> {tx("widgetDetailPage.routing")}
            </TabsTrigger>
            <TabsTrigger value="analytics">
              <BarChart3 className="size-4" /> {tx("widgetDetailPage.analytics")}
            </TabsTrigger>
          </TabsList>

          {/* INSTALL */}
          <TabsContent value="install" className="grid gap-6">
            <InstallSnippetGenerator widgetId={widgetId} origin={origin} widgetName={name} />
            <Card className="p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-lg">{tx("widgetDetailPage.status")}</h3>
                  <p className="mt-1 text-muted-foreground text-base">
                    {w.isActive
                      ? schedule.enabled
                        ? scheduleEval?.active
                          ? "Enabled and inside the scheduled window — serving on installed sites."
                          : `Enabled but currently outside the scheduled window (${scheduleEval?.reason.replace(/_/g, " ")}).`
                        : "Enabled — serving 24/7 on installed sites."
                      : "Master switch off — the snippet will not render, regardless of schedule."}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      w.isActive
                        ? schedule.enabled && scheduleEval && !scheduleEval.active
                          ? "outline"
                          : "default"
                        : "secondary"
                    }
                  >
                    {!w.isActive
                      ? "Off"
                      : schedule.enabled
                        ? scheduleEval?.active
                          ? "Live"
                          : "Scheduled off"
                        : "Live"}
                  </Badge>
                  <Switch
                    checked={w.isActive}
                    disabled={activeToggleMut.isPending}
                    onCheckedChange={(v) => activeToggleMut.mutate(v)}
                    aria-label={tx("widgetDetailPage.masterSwitch")}
                  />
                  <a href={`/embed/w/${widgetId}`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline">
                      {tx("widgetDetailPage.preview")}
                    </Button>
                  </a>
                </div>
              </div>
            </Card>

            {w && (!w.chatbotId || (w.chatbotStatus && w.chatbotStatus !== "active")) && (
              <Card className="flex flex-col gap-3 border-amber-500/40 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex gap-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div className="text-base">
                    <p className="font-medium">{tx("widgetDetailPage.visitorsCanTStartA")}</p>
                    <p className="text-muted-foreground">
                      {!w.chatbotId
                        ? "This widget has no chatbot linked. Pick a default chatbot below and save."
                        : `“${w.chatbotName ?? "The linked chatbot"}” is ${w.chatbotStatus}. Activate it so the embed can open sessions.`}
                    </p>
                  </div>
                </div>
                {w.chatbotId && (
                  <Button
                    size="sm"
                    disabled={activateBot.isPending}
                    onClick={() => activateBot.mutate(w.chatbotId!)}
                  >
                    {activateBot.isPending ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : null}
                    {tx("widgetDetailPage.activateChatbot")}
                  </Button>
                )}
              </Card>
            )}

            <Card className="p-6">
              <h3 className="font-bold text-lg">{tx("widgetDetailPage.general")}</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <Label>{tx("widgetDetailPage.widgetName")}</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <Label>{tx("widgetDetailPage.defaultChatbot")}</Label>
                  <Select value={chatbotId} onValueChange={setChatbotId}>
                    <SelectTrigger>
                      <SelectValue placeholder={tx("widgetDetailPage.noChatbot")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(botsQ.data ?? []).map((b) => (
                        <SelectItem key={(b as { id: string }).id} value={(b as { id: string }).id}>
                          {(b as { name: string }).name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="mt-6">
                <Label>{tx("widgetDetailPage.allowedDomains")}</Label>
                <p className="text-muted-foreground text-xs">
                  {tx("widgetDetailPage.leaveEmptyToAllowEmbedding")} <code>acme.com</code>
                </p>
                <div className="mt-2 flex gap-2">
                  <Input
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="example.com"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && domainInput.trim()) {
                        setDomains([...domains, domainInput.trim().toLowerCase()]);
                        setDomainInput("");
                      }
                    }}
                  />
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (domainInput.trim()) {
                        setDomains([...domains, domainInput.trim().toLowerCase()]);
                        setDomainInput("");
                      }
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {domains.map((d, i) => (
                    <Badge key={`${d}-${i}`} variant="secondary" className="gap-1">
                      {d}
                      <button
                        aria-label={tx("widgetDetailPage.remove")}
                        onClick={() => setDomains(domains.filter((_, j) => j !== i))}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          </TabsContent>

          {/* APPEARANCE */}
          <TabsContent value="appearance" className="grid gap-6 lg:grid-cols-[1fr_420px]">
            <div className="grid gap-6">
              <Card className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-lg">{tx("widgetDetailPage.branding")}</h3>
                </div>
                <div className="mt-4 grid gap-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.agentName")}</Label>
                      <Input
                        value={config.agentName}
                        onChange={(e) => setConfig({ ...config, agentName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.agentAvatarOptional")}</Label>
                      <Input
                        type="url"
                        placeholder="https://..."
                        value={config.agentAvatarUrl ?? ""}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            agentAvatarUrl: e.target.value.trim() || undefined,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>{tx("widgetDetailPage.brandColor")}</Label>
                      <ColorPicker
                        value={config.brandColor}
                        onChange={(brandColor) => setConfig({ ...config, brandColor })}
                        allowOpacity={false}
                        clearable={false}
                        presets={BRAND_COLOR_PRESETS}
                        ariaLabel={tx("widgetDetailPage.brandColor")}
                      />
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] text-muted-foreground mr-0.5">
                          {tx("widgetDetailPage.brandPresets")}:
                        </span>
                        {BRAND_COLOR_PRESETS.map((preset) => {
                          const active = config.brandColor.toLowerCase() === preset.toLowerCase();
                          return (
                            <button
                              key={preset}
                              type="button"
                              aria-label={`Use color ${preset}`}
                              onClick={() => setConfig({ ...config, brandColor: preset })}
                              className={`size-5 rounded-full cursor-pointer border transition-transform hover:scale-110 ${
                                active
                                  ? "ring-2 ring-offset-2 ring-foreground border-transparent"
                                  : "border-black/15 dark:border-white/20"
                              }`}
                              style={{ backgroundColor: preset }}
                            />
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>{tx("widgetDetailPage.textOnBrand")}</Label>
                      <ColorPicker
                        value={config.brandTextColor}
                        onChange={(brandTextColor) => setConfig({ ...config, brandTextColor })}
                        allowOpacity={false}
                        clearable={false}
                        ariaLabel={tx("widgetDetailPage.textOnBrand")}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.position")}</Label>
                      <Select
                        value={config.launcherPosition}
                        onValueChange={(v) =>
                          setConfig({
                            ...config,
                            launcherPosition: v as WidgetConfig["launcherPosition"],
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="bottom-right">
                            {tx("widgetDetailPage.bottomRight")}
                          </SelectItem>
                          <SelectItem value="bottom-left">
                            {tx("widgetDetailPage.bottomLeft")}
                          </SelectItem>
                          <SelectItem value="top-right">
                            {tx("widgetDetailPage.topRight")}
                          </SelectItem>
                          <SelectItem value="top-left">{tx("widgetDetailPage.topLeft")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.theme")}</Label>
                      <Select
                        value={config.theme}
                        onValueChange={(v) =>
                          setConfig({ ...config, theme: v as WidgetConfig["theme"] })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="light">{tx("widgetDetailPage.light")}</SelectItem>
                          <SelectItem value="dark">{tx("widgetDetailPage.dark")}</SelectItem>
                          <SelectItem value="system">
                            {tx("widgetDetailPage.matchVisitor")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.launcherIcon")}</Label>
                      <Select
                        value={config.launcherIcon}
                        onValueChange={(v) =>
                          setConfig({
                            ...config,
                            launcherIcon: v as WidgetConfig["launcherIcon"],
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="chat">{tx("widgetDetailPage.iconChat")}</SelectItem>
                          <SelectItem value="message">
                            {tx("widgetDetailPage.iconMessage")}
                          </SelectItem>
                          <SelectItem value="sparkles">
                            {tx("widgetDetailPage.iconSparkles")}
                          </SelectItem>
                          <SelectItem value="help">{tx("widgetDetailPage.iconHelp")}</SelectItem>
                          <SelectItem value="life">{tx("widgetDetailPage.iconLife")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.bubbleStyle")}</Label>
                      <Select
                        value={config.bubbleStyle}
                        onValueChange={(v) =>
                          setConfig({
                            ...config,
                            bubbleStyle: v as WidgetConfig["bubbleStyle"],
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="rounded">
                            {tx("widgetDetailPage.bubbleRounded")}
                          </SelectItem>
                          <SelectItem value="sharp">
                            {tx("widgetDetailPage.bubbleSharp")}
                          </SelectItem>
                          <SelectItem value="tail">{tx("widgetDetailPage.bubbleTail")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.launcherLabelOptional")}</Label>
                      <Input
                        placeholder={tx("widgetDetailPage.launcherLabelPlaceholder")}
                        value={config.launcherLabel ?? ""}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            launcherLabel: e.target.value || undefined,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{tx("widgetDetailPage.showAfterMs")}</Label>
                      <Input
                        type="number"
                        min={0}
                        step={500}
                        value={config.showDelayMs}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            showDelayMs: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid gap-5 border-t border-[var(--hairline)] pt-4 sm:grid-cols-2">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium text-muted-foreground">
                          {tx("widgetDetailPage.cornerRadiusPx", { radius: config.radius })}
                        </Label>
                        <span className="rounded-full bg-[var(--bg-layer-1)] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                          {tx("widgetDetailPage.pxValue", { value: config.radius })}
                        </span>
                      </div>
                      <Slider
                        min={0}
                        max={24}
                        step={1}
                        value={[config.radius]}
                        onValueChange={([v]) => setConfig({ ...config, radius: v })}
                      />
                    </div>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium text-muted-foreground">
                          {tx("widgetDetailPage.baseFontSizePx", {
                            fontSizeBase: config.fontSizeBase,
                          })}
                        </Label>
                        <span className="rounded-full bg-[var(--bg-layer-1)] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                          {tx("widgetDetailPage.pxValue", { value: config.fontSizeBase })}
                        </span>
                      </div>
                      <Slider
                        min={12}
                        max={18}
                        step={1}
                        value={[config.fontSizeBase]}
                        onValueChange={([v]) => setConfig({ ...config, fontSizeBase: v })}
                      />
                    </div>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium text-muted-foreground">
                          {tx("widgetDetailPage.widthPx", { width: config.width })}
                        </Label>
                        <span className="rounded-full bg-[var(--bg-layer-1)] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                          {tx("widgetDetailPage.pxValue", { value: config.width })}
                        </span>
                      </div>
                      <Slider
                        min={280}
                        max={480}
                        step={4}
                        value={[config.width]}
                        onValueChange={([v]) => setConfig({ ...config, width: v })}
                      />
                    </div>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium text-muted-foreground">
                          {tx("widgetDetailPage.heightPx", { height: config.height })}
                        </Label>
                        <span className="rounded-full bg-[var(--bg-layer-1)] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                          {tx("widgetDetailPage.pxValue", { value: config.height })}
                        </span>
                      </div>
                      <Slider
                        min={400}
                        max={800}
                        step={10}
                        value={[config.height]}
                        onValueChange={([v]) => setConfig({ ...config, height: v })}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-1)] px-3.5 py-2.5">
                    <span className="text-base font-medium">
                      {tx("widgetDetailPage.showBrandingFooter")}
                    </span>
                    <Switch
                      checked={config.showBrandingFooter}
                      onCheckedChange={(v) => setConfig({ ...config, showBrandingFooter: v })}
                    />
                  </div>
                </div>
              </Card>
              <Card className="p-6">
                <h3 className="font-bold text-lg">{tx("widgetDetailPage.copy")}</h3>
                <div className="mt-4 grid gap-4">
                  <div className="space-y-1.5">
                    <Label>{tx("widgetDetailPage.welcomeTitle")}</Label>
                    <Input
                      value={config.welcomeTitle}
                      onChange={(e) => setConfig({ ...config, welcomeTitle: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{tx("widgetDetailPage.welcomeSubtitle")}</Label>
                    <Input
                      value={config.welcomeSubtitle}
                      onChange={(e) => setConfig({ ...config, welcomeSubtitle: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{tx("widgetDetailPage.welcomeMessage")}</Label>
                    <Textarea
                      rows={3}
                      value={config.welcomeMessage}
                      onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{tx("widgetDetailPage.inputPlaceholder")}</Label>
                    <Input
                      value={config.inputPlaceholder}
                      onChange={(e) => setConfig({ ...config, inputPlaceholder: e.target.value })}
                    />
                  </div>
                </div>
              </Card>
            </div>
            <div className="lg:sticky lg:top-4 lg:self-start">
              <WidgetAppearancePreview config={config} widgetName={name} dirty={isDirty} />
            </div>
          </TabsContent>

          {/* SCHEDULE */}
          <TabsContent value="schedule">
            <WidgetScheduleEditor schedule={schedule} onChange={setSchedule} />
          </TabsContent>

          {/* ROUTING */}
          <TabsContent value="routing" className="grid gap-4">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-lg">{tx("widgetDetailPage.routingRules")}</h3>
                  <p className="text-muted-foreground text-base">
                    {tx("widgetDetailPage.sendVisitorsToDifferentChatbots")}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    setRules([
                      ...rules,
                      {
                        id: crypto.randomUUID(),
                        name: "New rule",
                        when: [],
                        chatbotId: null,
                        team: null,
                      },
                    ])
                  }
                >
                  <Plus className="mr-2 size-4" /> {tx("widgetDetailPage.addRule")}
                </Button>
              </div>
              <div className="mt-4 grid gap-3">
                {rules.length === 0 && (
                  <p className="text-muted-foreground text-base">
                    {tx("widgetDetailPage.noRoutingRulesAllVisitors")}
                  </p>
                )}
                {rules.map((r, ri) => (
                  <Card key={r.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-1.5">
                            <Label>{tx("widgetDetailPage.ruleName")}</Label>
                            <Input
                              value={r.name}
                              onChange={(e) =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri ? { ...x, name: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>{tx("widgetDetailPage.routeToChatbot")}</Label>
                            <Select
                              value={r.chatbotId ?? "__default__"}
                              onValueChange={(v) =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri
                                      ? { ...x, chatbotId: v === "__default__" ? null : v }
                                      : x,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={tx("widgetDetailPage.default")} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__default__">
                                  {tx("widgetDetailPage.default")}
                                </SelectItem>
                                {(botsQ.data ?? []).map((b) => (
                                  <SelectItem
                                    key={(b as { id: string }).id}
                                    value={(b as { id: string }).id}
                                  >
                                    {(b as { name: string }).name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="flex items-end gap-2">
                            <label className="flex items-center gap-2 text-base">
                              <Switch
                                checked={!!r.hideWidget}
                                onCheckedChange={(v) =>
                                  setRules(
                                    rules.map((x, i) => (i === ri ? { ...x, hideWidget: v } : x)),
                                  )
                                }
                              />
                              {tx("widgetDetailPage.hideWidget")}
                            </label>
                          </div>
                        </div>

                        <div>
                          <Label className="uppercase text-[11px]">
                            {tx("widgetDetailPage.whenAllConditionsMatch")}
                          </Label>
                          <div className="mt-2 grid gap-2">
                            {r.when.map((c, ci) => (
                              <div
                                key={ci}
                                className="flex flex-wrap items-center gap-2 rounded-control border p-2"
                              >
                                <Select
                                  value={c.type}
                                  onValueChange={(v) =>
                                    setRules(
                                      rules.map((x, i) =>
                                        i === ri
                                          ? {
                                              ...x,
                                              when: x.when.map((cc, cj) =>
                                                cj === ci
                                                  ? ({
                                                      type: v,
                                                      value: (cc as { value?: string }).value ?? "",
                                                    } as typeof cc)
                                                  : cc,
                                              ),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                >
                                  <SelectTrigger className="w-56">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="url_contains">
                                      {tx("widgetDetailPage.urlContains")}
                                    </SelectItem>
                                    <SelectItem value="url_equals">
                                      {tx("widgetDetailPage.urlEquals")}
                                    </SelectItem>
                                    <SelectItem value="path_starts_with">
                                      {tx("widgetDetailPage.pathStartsWith")}
                                    </SelectItem>
                                    <SelectItem value="language">
                                      {tx("widgetDetailPage.languageIs")}
                                    </SelectItem>
                                    <SelectItem value="business_hours">
                                      {tx("widgetDetailPage.businessHours")}
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                                {c.type === "business_hours" ? (
                                  <>
                                    <TimePicker
                                      className="w-28"
                                      clearable={false}
                                      value={(c as { from?: string }).from ?? "09:00"}
                                      onChange={(t) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci ? { ...cc, from: t ?? "09:00" } : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                    <span className="text-muted-foreground text-xs">
                                      {tx("widgetDetailPage.to")}
                                    </span>
                                    <TimePicker
                                      className="w-28"
                                      clearable={false}
                                      value={(c as { to?: string }).to ?? "17:00"}
                                      onChange={(t) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci ? { ...cc, to: t ?? "17:00" } : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                    <TimezoneSelect
                                      className="w-56"
                                      allowEmpty
                                      emptyLabel={tx("widgetDetailPage.timezoneEGUtc")}
                                      value={(c as { timezone?: string }).timezone ?? ""}
                                      onChange={(tz) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci ? { ...cc, timezone: tz } : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                  </>
                                ) : (
                                  <Input
                                    className="flex-1"
                                    value={(c as { value?: string }).value ?? ""}
                                    onChange={(e) =>
                                      setRules(
                                        rules.map((x, i) =>
                                          i === ri
                                            ? {
                                                ...x,
                                                when: x.when.map((cc, cj) =>
                                                  cj === ci ? { ...cc, value: e.target.value } : cc,
                                                ),
                                              }
                                            : x,
                                        ),
                                      )
                                    }
                                  />
                                )}
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label={tx("widgetDetailPage.remove")}
                                  onClick={() =>
                                    setRules(
                                      rules.map((x, i) =>
                                        i === ri
                                          ? { ...x, when: x.when.filter((_, cj) => cj !== ci) }
                                          : x,
                                      ),
                                    )
                                  }
                                >
                                  <X className="size-4" />
                                </Button>
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri
                                      ? {
                                          ...x,
                                          when: [...x.when, { type: "url_contains", value: "" }],
                                        }
                                      : x,
                                  ),
                                )
                              }
                            >
                              <Plus className="mr-2 size-4" /> {tx("widgetDetailPage.addCondition")}
                            </Button>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={tx("widgetDetailPage.deleteRule")}
                        onClick={() => setRules(rules.filter((_, i) => i !== ri))}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </Card>
            <RoutingRuleTester
              rules={rules}
              chatbots={(botsQ.data ?? []) as { id: string; name: string }[]}
            />
          </TabsContent>

          {/* ANALYTICS */}
          <TabsContent value="analytics">
            <WidgetAnalyticsDashboard widgetId={widgetId} />
          </TabsContent>
        </Tabs>
      </main>

      {isDirty && (
        <div
          role="region"
          aria-label={tx("widgetDetailPage.unsavedChanges")}
          className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4"
        >
          <div className="elevated-float pointer-events-auto flex items-center gap-3 rounded-full border border-[var(--control-border)] px-4 py-2">
            <span className="flex items-center gap-2 text-xs font-medium text-foreground">
              <span className="size-2 rounded-full bg-amber-500" />
              {tx("widgetDetailPage.unsavedWidgetChanges")}
            </span>
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              {tx("widgetDetailPage.saveShortcutHint")}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={discardChanges}
                disabled={saveMut.isPending}
              >
                <RotateCcw className="size-3.5" />
                {tx("widgetDetailPage.discard")}
              </Button>
              <Button size="sm" onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
                {saveMut.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                {tx("widgetDetailPage.saveChanges")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

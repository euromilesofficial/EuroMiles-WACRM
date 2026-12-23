import { useBrandName } from "@/hooks/use-brand-name";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Copy, Code2, Package, FileJson, Radio } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

type Props = {
  widgetId: string;
  origin: string;
  widgetName?: string;
};

type LoadStrategy = "async" | "defer" | "sync";

export function InstallSnippetGenerator({ widgetId, origin, widgetName }: Props) {
  const { t } = useTranslation("helpdesk");
  const brandName = useBrandName();
  const [strategy, setStrategy] = useState<LoadStrategy>("async");
  const [pageSelector, setPageSelector] = useState<string>("");
  const [delayMs, setDelayMs] = useState<number>(0);
  const [identify, setIdentify] = useState<boolean>(false);
  const [locale, setLocale] = useState<string>("");

  const embedUrl = `${origin}/api/public/widget/embed?w=${widgetId}`;
  const configUrl = `${origin}/api/public/widget/config?w=${widgetId}`;
  const beaconUrl = `${origin}/api/public/widget/beacon?w=${widgetId}`;

  const loadAttr = strategy === "async" ? " async" : strategy === "defer" ? " defer" : "";

  const cleanLocale = locale.trim();
  const cleanSelector = pageSelector.trim();

  const bootOptions = useMemo(() => {
    const opts: Record<string, unknown> = { widgetId };
    if (cleanLocale) opts.locale = cleanLocale;
    if (cleanSelector) opts.mountSelector = cleanSelector;
    if (delayMs > 0) opts.delayMs = delayMs;
    if (identify)
      opts.identify = {
        userId: "REPLACE_WITH_USER_ID",
        email: "REPLACE_WITH_EMAIL",
        name: "REPLACE_WITH_NAME",
      };
    return opts;
  }, [widgetId, cleanLocale, cleanSelector, delayMs, identify]);

  const hasCustomBoot = !!(cleanLocale || cleanSelector || delayMs > 0 || identify);

  const htmlSnippet = useMemo(() => {
    const bootLine = hasCustomBoot
      ? `\n<script>window.SwiftChatChatConfig = ${JSON.stringify(bootOptions, null, 2)};</script>`
      : "";
    return `<!-- ${brandName} Chat Widget${widgetName ? ` — ${widgetName}` : ""} -->${bootLine}
<script${loadAttr} src="${embedUrl}"></script>`;
  }, [brandName, embedUrl, loadAttr, bootOptions, hasCustomBoot, widgetName]);

  const npmSnippet = useMemo(
    () =>
      `import { initSwiftChatWidget } from "@swiftchat/chat-widget";

initSwiftChatWidget(${JSON.stringify({ widgetId, ...(cleanLocale ? { locale: cleanLocale } : {}), ...(cleanSelector ? { mountSelector: cleanSelector } : {}), ...(delayMs > 0 ? { delayMs } : {}) }, null, 2)});`,
    [widgetId, cleanLocale, cleanSelector, delayMs],
  );

  const reactSnippet = useMemo(
    () =>
      `import { useEffect } from "react";

export function SwiftChat() {
  useEffect(() => {
    const s = document.createElement("script");
    s.src = "${embedUrl}";
    s.async = true;
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, []);
  return null;
}`,
    [embedUrl],
  );

  const configJson = useMemo(() => JSON.stringify(bootOptions, null, 2), [bootOptions]);

  const beaconCurl = useMemo(
    () =>
      `curl -X POST "${beaconUrl}" \\
  -H "Content-Type: application/json" \\
  -d '{"event":"page_view","url":"https://example.com/pricing","sessionId":"SESSION_ID"}'`,
    [beaconUrl],
  );

  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">
            {t("installSnippetGenerator.installSnippetGenerator")}
          </h2>
          <p className="mt-1 text-muted-foreground text-base">
            {t("installSnippetGenerator.customizeHowTheWidgetLoads")}
          </p>
        </div>
      </div>

      {/* Options */}
      <div className="mt-5 grid gap-4 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-1)] p-4 sm:p-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("installSnippetGenerator.loadStrategy")}
          </Label>
          <Select value={strategy} onValueChange={(v) => setStrategy(v as LoadStrategy)}>
            <SelectTrigger className="h-9 bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="async">{t("installSnippetGenerator.asyncRecommended")}</SelectItem>
              <SelectItem value="defer">{t("installSnippetGenerator.defer")}</SelectItem>
              <SelectItem value="sync">{t("installSnippetGenerator.blocking")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("installSnippetGenerator.localeOverrideOptional")}
          </Label>
          <Input
            className="h-9 bg-background"
            placeholder={t("installSnippetGenerator.enEsNo")}
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("installSnippetGenerator.mountSelectorOptional")}
          </Label>
          <Input
            className="h-9 bg-background"
            placeholder={t("installSnippetGenerator.chatRoot")}
            value={pageSelector}
            onChange={(e) => setPageSelector(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("installSnippetGenerator.delayBeforeShowingMs")}
          </Label>
          <Input
            className="h-9 bg-background"
            type="number"
            min={0}
            step={500}
            value={delayMs}
            onChange={(e) => setDelayMs(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <label className="flex items-center justify-between gap-4 rounded-[10px] border border-[var(--hairline)] bg-background px-4 py-3 md:col-span-2 cursor-pointer">
          <div className="min-w-0">
            <div className="text-base font-medium text-foreground">
              {t("installSnippetGenerator.identifySignedInUsers")}
            </div>
            <p className="text-muted-foreground text-xs mt-0.5">
              {t("installSnippetGenerator.attachAUserObjectSo")}
            </p>
          </div>
          <Switch checked={identify} onCheckedChange={setIdentify} />
        </label>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="html" className="mt-6">
        <TabsList>
          <TabsTrigger value="html">
            <Code2 className="size-4" /> HTML
          </TabsTrigger>
          <TabsTrigger value="npm">
            <Package className="size-4" /> {t("installSnippetGenerator.npm")}
          </TabsTrigger>
          <TabsTrigger value="react">
            <Code2 className="size-4" /> {t("installSnippetGenerator.react")}
          </TabsTrigger>
          <TabsTrigger value="config">
            <FileJson className="size-4" /> {t("installSnippetGenerator.config")}
          </TabsTrigger>
          <TabsTrigger value="beacon">
            <Radio className="size-4" /> {t("installSnippetGenerator.beacon")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="html" className="mt-4">
          <p className="text-muted-foreground text-base">
            {t("installSnippetGenerator.pasteThisBefore")}{" "}
            <code>{t("installSnippetGenerator.body")}</code>.
          </p>
          <SnippetBlock code={htmlSnippet} onCopy={() => copy(htmlSnippet, "HTML snippet")} />
        </TabsContent>

        <TabsContent value="npm" className="mt-4">
          <p className="text-muted-foreground text-base">
            {t("installSnippetGenerator.forBundledAppsThatShip")}
          </p>
          <SnippetBlock code={npmSnippet} onCopy={() => copy(npmSnippet, "NPM snippet")} />
        </TabsContent>

        <TabsContent value="react" className="mt-4">
          <p className="text-muted-foreground text-base">
            {t("installSnippetGenerator.dropInComponentForReact")}
          </p>
          <SnippetBlock code={reactSnippet} onCopy={() => copy(reactSnippet, "React snippet")} />
        </TabsContent>

        <TabsContent value="config" className="mt-4">
          <p className="text-muted-foreground text-base">
            {t("installSnippetGenerator.staticConfigJsonReturnedBy")}{" "}
            <code className="rounded bg-muted px-1">{configUrl}</code>.
          </p>
          <SnippetBlock code={configJson} onCopy={() => copy(configJson, "Config JSON")} />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(configUrl, "Config URL")}>
              <Copy className="mr-2 size-4" /> {t("installSnippetGenerator.copyConfigUrl")}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="beacon" className="mt-4">
          <p className="text-muted-foreground text-base">
            {t("installSnippetGenerator.serverSideAnalyticsEndpointPost")}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Input readOnly value={beaconUrl} className="font-mono text-xs" />
            <Button size="sm" variant="outline" onClick={() => copy(beaconUrl, "Beacon URL")}>
              <Copy className="mr-2 size-4" /> {t("installSnippetGenerator.copy")}
            </Button>
          </div>
          <div className="mt-3">
            <Label className="text-xs">{t("installSnippetGenerator.exampleCurl")}</Label>
            <SnippetBlock code={beaconCurl} onCopy={() => copy(beaconCurl, "Beacon example")} />
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

function SnippetBlock({ code, onCopy }: { code: string; onCopy: () => void }) {
  const { t } = useTranslation("helpdesk");
  return (
    <div className="relative mt-2.5">
      <pre className="overflow-x-auto rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-1)] p-4 pr-24 font-mono text-xs leading-relaxed">
        {code}
      </pre>
      <Button size="xs" variant="white" className="absolute right-2.5 top-2.5" onClick={onCopy}>
        <Copy className="size-3.5" /> {t("snippetBlock.copy")}
      </Button>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import {
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Send,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import type { IntegrationProvider } from "@/lib/integrations/core";
import { useInstalledIntegrations, type WebhookDelivery } from "@/lib/integrations/installed-store";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

const STANDARD_EVENTS = [
  "connection.created",
  "connection.updated",
  "connection.disabled",
  "connection.reconnected",
  "connection.disconnected",
  "sync.completed",
  "sync.failed",
] as const;

export function WebhookConfigDialog({
  provider,
  open,
  onOpenChange,
}: {
  provider: IntegrationProvider | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useTranslation("features");
  const { items, configureWebhook, rotateWebhookSecret, testWebhook } = useInstalledIntegrations();
  const installed = provider ? items.find((i) => i.providerId === provider.id) : null;
  const existing = installed?.webhook;
  const formatZoned = useZonedDateFormatter();

  const availableEvents = useMemo(() => {
    const triggers = (provider?.capabilities ?? [])
      .filter((c) => c.kind === "trigger")
      .map((c) => `${provider!.id}.${c.id}`);
    return Array.from(new Set([...STANDARD_EVENTS, ...triggers]));
  }, [provider]);

  const [url, setUrl] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [events, setEvents] = useState<string[]>([]);
  const [showSecret, setShowSecret] = useState(false);
  const [testEvent, setTestEvent] = useState<string>(STANDARD_EVENTS[0]);
  const [testing, setTesting] = useState(false);
  const [lastResult, setLastResult] = useState<WebhookDelivery | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrl(existing?.url ?? "");
    setEnabled(existing?.enabled ?? true);
    setEvents(existing?.events ?? [STANDARD_EVENTS[0]]);
    setTestEvent(existing?.events?.[0] ?? STANDARD_EVENTS[0]);
    setShowSecret(false);
    setLastResult(null);
  }, [open, existing]);

  if (!provider) return null;

  const dirty =
    url !== (existing?.url ?? "") ||
    enabled !== (existing?.enabled ?? true) ||
    JSON.stringify([...events].sort()) !== JSON.stringify([...(existing?.events ?? [])].sort());

  const urlValid = !url || /^https:\/\/.+/.test(url);

  const save = () => {
    if (!urlValid) return;
    configureWebhook(provider.id, { url, events, enabled });
    toast.success(t("webhookConfigDialog.toastWebhookConfigurationSaved"));
  };

  const rotate = () => {
    const next = rotateWebhookSecret(provider.id);
    if (next) {
      toast.success(t("webhookConfigDialog.toastSigningSecretRotated"), {
        description: t("webhookConfigDialog.toastUpdateYourEndpointBeforeThe"),
      });
      setShowSecret(true);
    }
  };

  const test = async () => {
    if (!existing?.url) {
      toast.error(t("webhookConfigDialog.toastSaveTheWebhookUrlFirst"));
      return;
    }
    setTesting(true);
    setLastResult(null);
    try {
      const res = await testWebhook(provider.id, testEvent);
      setLastResult(res);
      if (res.ok) toast.success(`Test delivery ${res.status} · ${res.latencyMs}ms`);
      else toast.error(`Test failed: ${res.error ?? res.status}`);
    } finally {
      setTesting(false);
    }
  };

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  const toggleEvent = (ev: string, on: boolean) => {
    setEvents((prev) => (on ? Array.from(new Set([...prev, ev])) : prev.filter((e) => e !== ev)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            {t("webhookConfigDialog.configureWebhook", { name: provider.name })}
          </DialogTitle>
          <DialogDescription>
            {t("webhookConfigDialog.receiveSignedHttpCallbacksFor")}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[65vh] pr-3">
          <div className="space-y-6 py-1">
            {/* Endpoint */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="wh-url">{t("webhookConfigDialog.endpointUrl")}</Label>
                <div className="flex items-center gap-2">
                  <Label htmlFor="wh-enabled" className="text-xs text-muted-foreground">
                    {enabled ? "Enabled" : "Disabled"}
                  </Label>
                  <Switch id="wh-enabled" checked={enabled} onCheckedChange={setEnabled} />
                </div>
              </div>
              <Input
                id="wh-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-app.example.com/hooks/swiftchat"
              />
              {!urlValid && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />{" "}
                  {t("webhookConfigDialog.urlMustStartWithHttps")}
                </p>
              )}
            </div>

            <Separator />

            {/* Secret */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t("webhookConfigDialog.signingSecret")}</Label>
                <Button size="sm" variant="outline" className="rounded-full" onClick={rotate}>
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> {t("webhookConfigDialog.rotate")}
                </Button>
              </div>
              {existing?.secret ? (
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-[12px] bg-card border px-3 py-2 text-xs font-mono truncate">
                    {showSecret ? existing.secret : `whsec_••••••••••••${existing.secretLast4}`}
                  </code>
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full shrink-0"
                    onClick={() => setShowSecret((s) => !s)}
                  >
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Button
                    size="iconSM"
                    variant="outline"
                    className="rounded-full shrink-0"
                    onClick={() => copy(existing.secret, "Secret")}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t("webhookConfigDialog.aSecretWillBeGenerated")}
                </p>
              )}
              {existing?.rotatedAt && (
                <p className="text-xs text-muted-foreground">
                  {t("webhookConfigDialog.lastRotated")}{" "}
                  {formatZoned(new Date(existing.rotatedAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {t("webhookConfigDialog.verifyEachRequestWithAn")}
                <code className="mx-1 rounded bg-muted px-1">
                  {t("webhookConfigDialog.xWacrmSignature")}
                </code>{" "}
                header.
              </p>
            </div>

            <Separator />

            {/* Events */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t("webhookConfigDialog.subscribedEvents")}</Label>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEvents([...availableEvents])}>
                    {t("webhookConfigDialog.selectAll")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEvents([])}>
                    {t("webhookConfigDialog.clear")}
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2  layer-2">
                {availableEvents.map((ev) => (
                  <label key={ev} className="flex items-start gap-2 cursor-pointer text-base">
                    <Checkbox
                      checked={events.includes(ev)}
                      onCheckedChange={(v) => toggleEvent(ev, v === true)}
                      className="mt-0.5"
                    />
                    <span className="font-mono text-xs leading-5 break-all">{ev}</span>
                  </label>
                ))}
              </div>
            </div>

            <Separator />

            {/* Test */}
            <div className="space-y-2">
              <Label>{t("webhookConfigDialog.testDelivery")}</Label>
              <div className="flex gap-2">
                <SelectMenu
                  value={testEvent}
                  onChange={(e) => setTestEvent(e.target.value)}
                  className="flex-1"
                >
                  {(existing?.events?.length ? existing.events : availableEvents).map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </SelectMenu>
                <Button onClick={test} disabled={testing || !existing?.url}>
                  {testing ? (
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 mr-2" />
                  )}
                  {t("webhookConfigDialog.sendTest")}
                </Button>
              </div>
              {lastResult && (
                <div
                  className={
                    "rounded-control border p-3 text-xs flex items-start gap-2 " +
                    (lastResult.ok
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-destructive/30 bg-destructive/5")
                  }
                >
                  {lastResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-destructive mt-0.5" />
                  )}
                  <div className="flex-1">
                    <div className="font-medium">
                      {lastResult.ok ? "Delivered" : "Failed"}{" "}
                      {t("webhookConfigDialog.httpMs", {
                        status: lastResult.status,
                        latencyMs: lastResult.latencyMs,
                      })}
                    </div>
                    {lastResult.error && (
                      <div className="text-muted-foreground">{lastResult.error}</div>
                    )}
                  </div>
                </div>
              )}

              {existing?.deliveries && existing.deliveries.length > 0 && (
                <div className="space-y-1 pt-2">
                  <p className="text-xs text-muted-foreground">
                    {t("webhookConfigDialog.recentDeliveries")}
                  </p>
                  <div className="space-y-1">
                    {existing.deliveries.slice(0, 5).map((d, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-xs rounded-[10px] bg-[var(--bg-recessed)] bg-card border px-2 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge
                            variant="secondary"
                            className={
                              d.ok
                                ? "bg-(--brand-soft) text-emerald-700 dark:text-emerald-400"
                                : "bg-destructive/15 text-destructive"
                            }
                          >
                            {d.status || "ERR"}
                          </Badge>
                          <span className="font-mono truncate">{d.event}</span>
                        </div>
                        <span className="text-muted-foreground shrink-0">
                          {t("webhookConfigDialog.ms", { latencyMs: d.latencyMs })}{" "}
                          {formatZoned(new Date(d.at), { timeStyle: "short" })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("webhookConfigDialog.close")}
          </Button>
          <Button onClick={save} disabled={!dirty || !urlValid || !url}>
            {t("webhookConfigDialog.saveConfiguration")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

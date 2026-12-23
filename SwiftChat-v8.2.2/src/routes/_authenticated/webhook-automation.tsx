import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  Webhook,
  Plus,
  Copy,
  Check,
  Trash2,
  Play,
  Pause,
  Activity,
  Code2,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { KpiTile } from "@/components/ui/pro-patterns";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { SearchBox } from "@/shared/components/search-box";
import { EmptyState } from "@/shared/components/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/webhook-automation")({
  component: WebhookAutomationPage,
});

type WebhookAutomation = {
  id: string; // internal uuid
  code: string; // short public code (e.g. X6TgmQ)
  name: string;
  description: string;
  method: "POST" | "GET" | "PUT" | "PATCH" | "DELETE";
  status: "active" | "paused";
  createdAt: string;
};

const STORAGE_PREFIX = "swiftchat:webhook-automations:";
const PUBLIC_BASE = "https://crm.oneoftheprojects.com/api/v1/webhook";

function generateCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function formatDate(
  iso: string,
  formatZoned: (date: Date | string | number, options: Intl.DateTimeFormatOptions) => string,
) {
  return formatZoned(new Date(iso), {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function WebhookAutomationPage() {
  const { t } = useTranslation("automations");
  const { data: ws } = useCurrentWorkspace();
  const wsId = ws?.id ?? "workspace";
  const key = STORAGE_PREFIX + wsId;
  const formatZoned = useZonedDateFormatter();

  const [items, setItems] = useState<WebhookAutomation[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<WebhookAutomation | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [method, setMethod] = useState<WebhookAutomation["method"]>("POST");

  useEffect(() => {
    if (!ws?.id) return;
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        setItems(JSON.parse(raw));
        return;
      } catch {
        /* ignore */
      }
    }
    // Seed with example rows on first visit
    const seeded: WebhookAutomation[] = [
      {
        id: crypto.randomUUID(),
        code: "X6TgmQ",
        name: "Shopify webhook",
        description: "this is for shopify webhook",
        method: "POST",
        status: "active",
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        code: "IGaUVF",
        name: "woocommerce",
        description: "this is for woo order update",
        method: "POST",
        status: "active",
        createdAt: new Date().toISOString(),
      },
    ];
    setItems(seeded);
    localStorage.setItem(key, JSON.stringify(seeded));
  }, [ws?.id, key]);

  const persist = (next: WebhookAutomation[]) => {
    setItems(next);
    localStorage.setItem(key, JSON.stringify(next));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((w) => {
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.code.toLowerCase().includes(q)
      );
    });
  }, [items, query, statusFilter]);

  const create = () => {
    if (!name.trim()) {
      toast.error(t("webhookAutomationPage.toastNameIsRequired"));
      return;
    }
    const w: WebhookAutomation = {
      id: crypto.randomUUID(),
      code: generateCode(),
      name: name.trim(),
      description: description.trim(),
      method,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    persist([w, ...items]);
    setCreateOpen(false);
    setName("");
    setDescription("");
    setMethod("POST");
    toast.success(t("webhookAutomationPage.toastWebhookAutomationCreated"));
    setDetail(w);
  };

  const toggle = (w: WebhookAutomation) => {
    const next = items.map((x) =>
      x.id === w.id
        ? { ...x, status: x.status === "active" ? ("paused" as const) : ("active" as const) }
        : x,
    );
    persist(next);
    toast.success(w.status === "active" ? "Paused" : "Activated");
  };

  const remove = async (w: WebhookAutomation) => {
    if (!(await confirmDialog(`Delete webhook "${w.name}"?`))) return;
    persist(items.filter((x) => x.id !== w.id));
    if (detail?.id === w.id) setDetail(null);
    toast.success(t("webhookAutomationPage.toastWebhookDeleted"));
  };

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1200);
    toast.success(`${label} copied`);
  };

  const urlFor = (w: WebhookAutomation) => `${PUBLIC_BASE}/${w.code}`;

  return (
    <>
      <AppTopbar
        title={t("webhookAutomationPage.webhookAutomation")}
        subtitle={t("webhookAutomationPage.automateFlowsTriggeredByWebhooks")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" /> {t("webhookAutomationPage.newWebhook")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi label={t("webhookAutomationPage.total")} value={items.length} />
          <Kpi
            label={t("webhookAutomationPage.active")}
            value={items.filter((w) => w.status === "active").length}
            tone="text-emerald-600"
          />
          <Kpi
            label={t("webhookAutomationPage.paused")}
            value={items.filter((w) => w.status === "paused").length}
            tone="text-amber-600"
          />
          <Kpi
            label={t("webhookAutomationPage.endpoints")}
            value={items.length}
            tone="text-primary"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 items-center">
          <SearchBox
            size="sm"
            value={query}
            onValueChange={setQuery}
            placeholder={t("webhookAutomationPage.searchByNameDescriptionOr")}
            className="flex-1 min-w-[220px]"
          />
          <SelectMenu
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-9"
          >
            <option value="all">{t("webhookAutomationPage.allStatuses")}</option>
            <option value="active">{t("webhookAutomationPage.active")}</option>
            <option value="paused">{t("webhookAutomationPage.paused")}</option>
          </SelectMenu>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="layer-2">
            <EmptyState
              icon={Webhook}
              title={t("webhookAutomationPage.noWebhookAutomations")}
              description={t("webhookAutomationPage.createYourFirstWebhookTo")}
              action={
                <Button size="sm" className="rounded-full" onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4" /> {t("webhookAutomationPage.newWebhook")}
                </Button>
              }
              variant="compact"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((w) => (
              <Card key={w.id} className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-[12px] bg-[var(--brand-soft)] text-brand flex items-center justify-center shrink-0">
                      <Webhook className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{w.name}</p>
                      <p className="text-xs text-muted-foreground font-mono">{w.code}</p>
                    </div>
                  </div>
                  <Badge
                    variant={w.status === "active" ? "success" : "warning"}
                    dot
                    className="capitalize"
                  >
                    {w.status}
                  </Badge>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="info" className="font-mono font-semibold">
                    {w.method}
                  </Badge>
                  <span className="text-muted-foreground truncate">
                    Created: {formatDate(w.createdAt, formatZoned)}
                  </span>
                </div>

                <p className="text-base text-muted-foreground line-clamp-2 min-h-[2.5rem]">
                  {w.description || (
                    <span className="italic opacity-60">
                      {t("webhookAutomationPage.noDescription")}
                    </span>
                  )}
                </p>

                <div className="flex items-center gap-1 rounded-[12px] bg-card border px-2 py-1.5">
                  <Code2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <code className="text-xs font-mono truncate flex-1" title={urlFor(w)}>
                    {urlFor(w)}
                  </code>
                  <Button
                    variant="ghost"
                    size="iconXS"
                    onClick={() => copy(urlFor(w), "URL")}
                    className="shrink-0"
                    title={t("webhookAutomationPage.copyUrl")}
                  >
                    {copied === "URL" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                  </Button>
                </div>

                <div className="flex items-center gap-1.5 pt-3 border-t border-[var(--hairline)]">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDetail(w)}
                    className="flex-1 rounded-full"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> {t("webhookAutomationPage.details")}
                  </Button>
                  <Button
                    variant="tactile"
                    size="iconSM"
                    onClick={() => toggle(w)}
                    title={w.status === "active" ? "Pause" : "Activate"}
                  >
                    {w.status === "active" ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </Button>
                  <Button
                    variant="tactile"
                    size="iconSM"
                    onClick={() => remove(w)}
                    className="text-destructive"
                    title={t("webhookAutomationPage.delete")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Create dialog */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("webhookAutomationPage.newWebhookAutomation")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("webhookAutomationPage.name")}
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("webhookAutomationPage.eGShopifyOrderWebhook")}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("webhookAutomationPage.description")}
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("webhookAutomationPage.whatDoesThisWebhookDo")}
                  rows={3}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("webhookAutomationPage.method")}
                </label>
                <SegmentedControl
                  ariaLabel="HTTP method"
                  size="sm"
                  value={method}
                  onChange={setMethod}
                  options={(["POST", "GET", "PUT", "PATCH", "DELETE"] as const).map((m) => ({
                    value: m,
                    label: <span className="font-mono font-semibold">{m}</span>,
                  }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                {t("webhookAutomationPage.cancel")}
              </Button>
              <Button onClick={create}>{t("webhookAutomationPage.createWebhook")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Detail modal */}
        <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
          {detail && (
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-brand" />
                  {detail.name}
                </DialogTitle>
                <DialogDescription className="font-mono">{detail.code}</DialogDescription>
              </DialogHeader>
              <div className="overflow-y-auto space-y-4 text-base">
                <div className="grid grid-cols-2 gap-4">
                  <Info
                    label={t("webhookAutomationPage.method")}
                    value={<span className="font-mono font-semibold">{detail.method}</span>}
                  />
                  <Info
                    label={t("webhookAutomationPage.status")}
                    value={
                      <Badge variant={detail.status === "active" ? "success" : "warning"}>
                        <Activity className="w-3 h-3" /> {detail.status}
                      </Badge>
                    }
                  />
                  <Info
                    label={t("webhookAutomationPage.created")}
                    value={formatDate(detail.createdAt, formatZoned)}
                  />
                  <Info
                    label={t("webhookAutomationPage.description")}
                    value={detail.description || "—"}
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1.5">
                    {t("webhookAutomationPage.webhookUrl")}
                  </p>
                  <div className="flex items-center gap-2 rounded-[12px] bg-card border px-3 py-2">
                    <code className="text-xs font-mono flex-1 break-all">{urlFor(detail)}</code>
                    <Button
                      variant="tactile"
                      size="icon"
                      onClick={() => copy(urlFor(detail), "URL")}
                    >
                      {copied === "URL" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </Button>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1.5">
                    {t("webhookAutomationPage.exampleRequest")}
                  </p>
                  <pre className="p-3 rounded-[12px] bg-card border text-xs overflow-x-auto">
                    {`curl -X ${detail.method} '${urlFor(detail)}' \\
  -H 'Content-Type: application/json' \\
  -d '{ "event": "order.created", "data": { "id": 1001 } }'`}
                  </pre>
                </div>

                <div className="rounded-[12px] bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-400/10 dark:text-blue-200">
                  <p className="font-semibold mb-1">{t("webhookAutomationPage.howItWorks")}</p>
                  <p>{t("webhookAutomationPage.pointYourExternalServiceShopify")}</p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => toggle(detail)}>
                  {detail.status === "active" ? "Pause" : "Activate"}
                </Button>
                <Button onClick={() => setDetail(null)}>{t("webhookAutomationPage.close")}</Button>
              </DialogFooter>
            </DialogContent>
          )}
        </Dialog>
      </main>
    </>
  );
}

function Kpi({
  label,
  value,
  tone = "text-foreground",
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return <KpiTile label={label} value={<span className={tone}>{value}</span>} />;
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
      <div className="mt-0.5">{value}</div>
    </div>
  );
}

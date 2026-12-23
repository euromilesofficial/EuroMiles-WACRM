import { useBrandName } from "@/hooks/use-brand-name";
import * as React from "react";
import * as Icons from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  NODE_REGISTRY,
  NODE_REGISTRY_BY_TYPE,
  type NodeDefinition,
} from "@/lib/workflows/node-registry";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import { nodeChannel } from "./node-channel";
import {
  Send,
  FileText,
  Timer,
  Tag,
  GitBranch,
  Headphones,
  Zap,
  Globe,
  MessageSquare,
  Search,
  Share2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";

const KIND_TINT: Record<string, string> = {
  trigger: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/12",
  action: "text-sky-600 dark:text-sky-400 bg-sky-500/12",
  logic: "text-amber-600 dark:text-amber-400 bg-amber-500/12",
  ai: "text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/12",
};

export type QuickPreset = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tint: string;
  nodeType: string;
  config: Record<string, unknown>;
};

const PRESETS: QuickPreset[] = [
  {
    id: "send-wa",
    title: "Send WhatsApp message",
    description: "Send a session or template message to the contact.",
    icon: Send,
    tint: "text-emerald-600 bg-(--brand-soft)",
    nodeType: "action.whatsapp.send_message",
    config: { contact_id: "{{contact.id}}", body: "" },
  },
  {
    id: "send-template",
    title: "Send WA template",
    description: "Send an approved template with variables.",
    icon: FileText,
    tint: "text-emerald-600 bg-(--brand-soft)",
    nodeType: "action.whatsapp.send_template",
    config: { contact_id: "{{contact.id}}", variables: {} },
  },
  {
    id: "rest-send",
    title: "Send via REST API",
    description: "Call the WhatsApp Cloud API directly with a custom payload.",
    icon: Globe,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.http.request",
    config: {
      method: "POST",
      url: "https://graph.facebook.com/v20.0/{{channel.phone_number_id}}/messages",
      headers: {
        Authorization: "Bearer {{channel.access_token}}",
        "Content-Type": "application/json",
      },
      body: {
        messaging_product: "whatsapp",
        to: "{{contact.phone}}",
        type: "text",
        text: { body: "Hello from {{brand.name}}" },
      },
    },
  },
  {
    id: "delay",
    title: "Wait / delay",
    description: "Pause the flow for a duration before continuing.",
    icon: Timer,
    tint: "text-amber-600 bg-amber-500/10",
    nodeType: "logic.delay",
    config: { duration: 5, unit: "minutes" },
  },
  {
    id: "add-tag",
    title: "Add tag to contact",
    description: "Tag the contact for segmentation and reporting.",
    icon: Tag,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.contact.add_tag",
    config: { contact_id: "{{contact.id}}", tag: "" },
  },
  {
    id: "condition",
    title: "If / Else condition",
    description: "Branch the flow based on a variable or expression.",
    icon: GitBranch,
    tint: "text-amber-600 bg-amber-500/10",
    nodeType: "logic.if",
    config: { expression: "{{contact.tags}} contains 'vip'" },
  },
  {
    id: "handoff",
    title: "Handoff to human",
    description: "Pause the bot and route the chat to an agent or team.",
    icon: Headphones,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.crm.handoff",
    config: { conversation_id: "{{conversation.id}}", priority: "normal", pause_bot: true },
  },
  {
    id: "assign",
    title: "Assign conversation",
    description: "Route the conversation to an agent or team.",
    icon: MessageSquare,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.whatsapp.assign_conversation",
    config: { conversation_id: "{{conversation.id}}" },
  },
  {
    id: "social-post",
    title: "Create / schedule social post",
    description: "Create, schedule, or submit a post to Social Studio Approval Queue.",
    icon: Share2,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.social.create_post",
    config: { content_type: "post", media_kind: "none", status: "draft" },
  },
  {
    id: "enroll-drip",
    title: "Enroll in drip sequence",
    description: "Enroll the contact into a multi-step Marketing drip sequence.",
    icon: Zap,
    tint: "text-emerald-600 bg-(--brand-soft)",
    nodeType: "action.marketing.enroll_drip",
    config: { contact_id: "{{contact.id}}" },
  },
  {
    id: "create-payment-link",
    title: "Create payment link",
    description: "Generate a hosted checkout link for a contact or order.",
    icon: Globe,
    tint: "text-emerald-600 bg-(--brand-soft)",
    nodeType: "action.commerce.create_payment_link",
    config: { amount: 99, currency: "USD", contact_id: "{{contact.id}}" },
  },
  {
    id: "send-csat",
    title: "Send CSAT survey",
    description: "Send a Helpdesk satisfaction survey link in the ticket thread.",
    icon: Headphones,
    tint: "text-sky-600 bg-sky-500/10",
    nodeType: "action.helpdesk.send_csat_survey",
    config: { conversation_id: "{{conversation.id}}" },
  },
];

export function QuickAddPicker({
  open,
  onClose,
  onPick,
  contextLabel,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (nodeType: string, label: string, config: Record<string, unknown>) => void;
  contextLabel?: string | null;
}) {
  const { t } = useTranslation("automations");
  const brandName = useBrandName();
  const presets = React.useMemo(
    () =>
      PRESETS.map((preset) =>
        preset.id === "rest-send"
          ? {
              ...preset,
              config: {
                ...preset.config,
                body: {
                  ...(preset.config.body as Record<string, unknown>),
                  text: { body: `Hello from ${brandName}` },
                },
              },
            }
          : preset,
      ),
    [brandName],
  );
  const [q, setQ] = React.useState("");

  React.useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const filteredPresets = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return presets.filter((p) => {
      if (contextLabel && NODE_REGISTRY_BY_TYPE[p.nodeType]?.kind === "trigger") return false;
      if (!needle) return true;
      return (
        p.title.toLowerCase().includes(needle) ||
        p.description.toLowerCase().includes(needle) ||
        p.nodeType.toLowerCase().includes(needle)
      );
    });
  }, [presets, q, contextLabel]);

  const catalogNodes = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    const shownPresetTypes = new Set(filteredPresets.map((p) => p.nodeType));
    return NODE_REGISTRY.filter((n) => {
      if (contextLabel && n.kind === "trigger") return false;
      if (!needle && shownPresetTypes.has(n.type)) return false;
      if (needle && shownPresetTypes.has(n.type)) return false;
      if (!needle) return n.kind !== "trigger";
      return (
        n.label.toLowerCase().includes(needle) ||
        n.description.toLowerCase().includes(needle) ||
        n.category.toLowerCase().includes(needle) ||
        n.type.toLowerCase().includes(needle)
      );
    });
  }, [filteredPresets, q, contextLabel]);

  const pickPreset = (preset: QuickPreset) => {
    const def = NODE_REGISTRY_BY_TYPE[preset.nodeType];
    onPick(preset.nodeType, def?.label ?? preset.title, preset.config);
    onClose();
  };

  const pickCatalog = (def: NodeDefinition) => {
    onPick(def.type, def.label, {});
    onClose();
  };

  const renderNodeIcon = (nodeType: string, fallbackIcon: LucideIcon, tint: string) => {
    const ch = nodeChannel(nodeType);
    if (ch) {
      return <ChannelIcon channel={ch} boxed className="w-9 h-9 shrink-0" />;
    }
    const Icon = fallbackIcon;
    return (
      <div className={`w-9 h-9 rounded-[10px] grid place-items-center shrink-0 ${tint}`}>
        <Icon className="w-4 h-4" />
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Zap className="w-4 h-4 text-brand" /> {t("quickAddPicker.quickAddWhatsappCrm")}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t("quickAddPicker.commonTriggersActionsPreconfiguredFo")}
          </DialogDescription>
          {contextLabel ? (
            <div className="inline-flex items-center gap-1.5 w-fit rounded-full bg-[var(--brand-soft)] text-brand px-2.5 py-0.5 text-[11px] font-semibold mt-1">
              <GitBranch className="w-3 h-3" />
              {t("quickAddPicker.contextTitle", { target: contextLabel })}
            </div>
          ) : null}
        </DialogHeader>
        <div className="relative pt-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-[54%] -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("quickAddPicker.searchPresetsSendDelayTag")}
            className="w-full pl-8 pr-8"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("testRunDrawer.close")}
              className="absolute right-2.5 top-[54%] -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
        <ScrollArea type="hover" viewportClassName="max-h-[440px] [&>div]:!block">
          <div className="space-y-4 pt-1 pr-1">
            {filteredPresets.length > 0 && (
              <section>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground mb-2 px-0.5">
                  {t("quickAddPicker.curatedSection")}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredPresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => pickPreset(p)}
                      className="layer-2 text-left p-3 hover:bg-[var(--bg-row-hover)] transition-colors group"
                    >
                      <div className="flex items-start gap-3">
                        {renderNodeIcon(p.nodeType, p.icon, p.tint)}
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold truncate">{p.title}</div>
                          <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                            {p.description}
                          </div>
                          <div className="text-[11px] font-mono text-muted-foreground/75 mt-1 truncate">
                            {p.nodeType}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {catalogNodes.length > 0 && (
              <section>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground mb-2 px-0.5">
                  {t("quickAddPicker.allNodesSection")} ({catalogNodes.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {catalogNodes.map((n) => {
                    const FallbackIcon =
                      (
                        Icons as unknown as Record<
                          string,
                          React.ComponentType<{ className?: string }>
                        >
                      )[n.icon] || Icons.Box;
                    return (
                      <button
                        key={`${n.type}:${n.category}:${n.label}`}
                        type="button"
                        onClick={() => pickCatalog(n)}
                        className="layer-2 text-left p-2.5 hover:bg-[var(--bg-row-hover)] transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          {renderNodeIcon(
                            n.type,
                            FallbackIcon as LucideIcon,
                            KIND_TINT[n.kind] ?? KIND_TINT.action,
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold truncate">{n.label}</div>
                            <div className="text-[11.5px] text-muted-foreground line-clamp-1 mt-0.5">
                              {n.description}
                            </div>
                            <div className="text-[10.5px] font-mono text-muted-foreground/70 mt-0.5 truncate">
                              {n.category}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {filteredPresets.length === 0 && catalogNodes.length === 0 && (
              <div className="text-center text-xs text-muted-foreground py-10">
                {t("quickAddPicker.noPresetsMatch", { q })}
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

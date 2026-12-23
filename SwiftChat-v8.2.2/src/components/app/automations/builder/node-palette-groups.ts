import type { NodeDefinition, NodeKind } from "@/lib/workflows/node-registry";

export type PaletteDomainId =
  | "whatsapp"
  | "crm"
  | "channels"
  | "calling"
  | "social_studio"
  | "marketing"
  | "sales"
  | "commerce"
  | "helpdesk"
  | "ai"
  | "logic"
  | "livechat"
  | "booking"
  | "notifications"
  | "system";

export type PaletteDomainMeta = {
  id: PaletteDomainId;
  labelKey: string;
  icon: string;
  iconClass: string;
  /** Default kind hint used for dot color when no sub-group is shown */
  accentKind: NodeKind;
  keywords: string;
};

export type PaletteSubGroupMeta = {
  id: string;
  labelKey: string;
  accentKind?: NodeKind;
  keywords: string;
};

export type PaletteSubGroup = {
  meta: PaletteSubGroupMeta;
  items: NodeDefinition[];
};

export type PaletteGroup = {
  meta: PaletteDomainMeta;
  items: NodeDefinition[];
  subGroups: PaletteSubGroup[];
};

export const PALETTE_DOMAINS: Record<PaletteDomainId, PaletteDomainMeta> = {
  whatsapp: {
    id: "whatsapp",
    labelKey: "nodePalette.domains.whatsapp",
    icon: "whatsapp",
    iconClass: "text-emerald-600 dark:text-emerald-400",
    accentKind: "trigger",
    keywords: "whatsapp template conversation message handoff label",
  },
  crm: {
    id: "crm",
    labelKey: "nodePalette.domains.crm",
    icon: "Users",
    iconClass: "text-sky-600 dark:text-sky-400",
    accentKind: "action",
    keywords: "crm contact contacts lead tag note task",
  },
  channels: {
    id: "channels",
    labelKey: "nodePalette.domains.channels",
    icon: "MessagesSquare",
    iconClass: "text-indigo-600 dark:text-indigo-400",
    accentKind: "action",
    keywords: "social media instagram messenger facebook telegram sms email omnichannel dm cascade",
  },
  calling: {
    id: "calling",
    labelKey: "nodePalette.domains.calling",
    icon: "PhoneCall",
    iconClass: "text-teal-600 dark:text-teal-400",
    accentKind: "trigger",
    keywords: "calling voice call phone initiate completed",
  },
  social_studio: {
    id: "social_studio",
    labelKey: "nodePalette.domains.socialStudio",
    icon: "Share2",
    iconClass: "text-violet-600 dark:text-violet-400",
    accentKind: "action",
    keywords: "social studio post publish schedule approval content library channel health",
  },
  marketing: {
    id: "marketing",
    labelKey: "nodePalette.domains.marketing",
    icon: "Megaphone",
    iconClass: "text-rose-600 dark:text-rose-400",
    accentKind: "action",
    keywords: "marketing campaign drip sequence tag list consent opt-in opt-out",
  },
  sales: {
    id: "sales",
    labelKey: "nodePalette.domains.sales",
    icon: "Briefcase",
    iconClass: "text-amber-600 dark:text-amber-400",
    accentKind: "action",
    keywords: "sales deal stage won lost task pipeline",
  },
  commerce: {
    id: "commerce",
    labelKey: "nodePalette.domains.commerce",
    icon: "ShoppingBag",
    iconClass: "text-emerald-600 dark:text-emerald-400",
    accentKind: "trigger",
    keywords: "commerce order cart payment link invoice quote billing checkout",
  },
  helpdesk: {
    id: "helpdesk",
    labelKey: "nodePalette.domains.helpdesk",
    icon: "LifeBuoy",
    iconClass: "text-sky-600 dark:text-sky-400",
    accentKind: "trigger",
    keywords: "helpdesk ticket sla escalate priority resolve csat survey support",
  },
  ai: {
    id: "ai",
    labelKey: "nodePalette.domains.ai",
    icon: "Sparkles",
    iconClass: "text-fuchsia-600 dark:text-fuchsia-400",
    accentKind: "ai",
    keywords: "ai llm gemini gpt classify reply summarize sentiment intent extract translate",
  },
  logic: {
    id: "logic",
    labelKey: "nodePalette.domains.logic",
    icon: "GitBranch",
    iconClass: "text-amber-600 dark:text-amber-400",
    accentKind: "logic",
    keywords: "logic if else switch delay loop condition compare regex boolean variable",
  },
  livechat: {
    id: "livechat",
    labelKey: "nodePalette.domains.livechat",
    icon: "MessageSquare",
    iconClass: "text-cyan-600 dark:text-cyan-400",
    accentKind: "trigger",
    keywords: "live chat widget visitor page exit intent scroll cart country device",
  },
  booking: {
    id: "booking",
    labelKey: "nodePalette.domains.booking",
    icon: "Calendar",
    iconClass: "text-orange-600 dark:text-orange-400",
    accentKind: "trigger",
    keywords: "booking appointment calendar schedule reminder cancel reschedule no-show",
  },
  notifications: {
    id: "notifications",
    labelKey: "nodePalette.domains.notifications",
    icon: "Bell",
    iconClass: "text-slate-600 dark:text-slate-400",
    accentKind: "action",
    keywords: "notifications alert team email slack helpdesk sla escalated",
  },
  system: {
    id: "system",
    labelKey: "nodePalette.domains.system",
    icon: "Plug",
    iconClass: "text-slate-600 dark:text-slate-400",
    accentKind: "action",
    keywords: "schedule cron webhook api http request database manual trigger integration",
  },
};

export const DOMAIN_ORDER: PaletteDomainId[] = [
  "whatsapp",
  "crm",
  "channels",
  "calling",
  "social_studio",
  "marketing",
  "sales",
  "commerce",
  "helpdesk",
  "ai",
  "logic",
  "livechat",
  "booking",
  "notifications",
  "system",
];

const SUB_GROUPS: Record<string, PaletteSubGroupMeta> = {
  whatsapp_triggers: {
    id: "whatsapp_triggers",
    labelKey: "nodePalette.subGroups.triggers",
    accentKind: "trigger",
    keywords: "trigger event inbound read delivered conversation",
  },
  whatsapp_actions: {
    id: "whatsapp_actions",
    labelKey: "nodePalette.subGroups.actions",
    accentKind: "action",
    keywords: "send template assign label archive handoff",
  },
  crm_triggers: {
    id: "crm_triggers",
    labelKey: "nodePalette.subGroups.triggers",
    accentKind: "trigger",
    keywords: "new contact lead converted task created",
  },
  crm_actions: {
    id: "crm_actions",
    labelKey: "nodePalette.subGroups.actions",
    accentKind: "action",
    keywords: "create update contact lead tag note",
  },
  crm_projects: {
    id: "crm_projects",
    labelKey: "nodePalette.subGroups.crmProjects",
    accentKind: "action",
    keywords: "task project board todo overdue complete",
  },
  channels_social_dm: {
    id: "channels_social_dm",
    labelKey: "nodePalette.subGroups.socialDms",
    accentKind: "action",
    keywords: "instagram messenger facebook tiktok dm message",
  },
  channels_chat_apps: {
    id: "channels_chat_apps",
    labelKey: "nodePalette.subGroups.channelsChatApps",
    accentKind: "action",
    keywords: "telegram viber line wechat chat app message",
  },
  channels_messaging_routing: {
    id: "channels_messaging_routing",
    labelKey: "nodePalette.subGroups.smsEmailRouting",
    accentKind: "action",
    keywords: "sms email omnichannel smart cascade wait reply",
  },
  calling_all: {
    id: "calling_all",
    labelKey: "nodePalette.domains.calling",
    accentKind: "trigger",
    keywords: "call calling voice phone",
  },
  social_triggers: {
    id: "social_triggers",
    labelKey: "nodePalette.subGroups.postTriggers",
    accentKind: "trigger",
    keywords: "published failed approval health alert",
  },
  social_publishing: {
    id: "social_publishing",
    labelKey: "nodePalette.subGroups.publishingLibrary",
    accentKind: "action",
    keywords: "create publish reschedule approve library",
  },
  marketing_triggers: {
    id: "marketing_triggers",
    labelKey: "nodePalette.subGroups.triggers",
    accentKind: "trigger",
    keywords: "campaign drip consent list added",
  },
  marketing_campaigns: {
    id: "marketing_campaigns",
    labelKey: "nodePalette.subGroups.campaignsDrip",
    accentKind: "action",
    keywords: "campaign drip sequence start stop enroll exit",
  },
  marketing_lists: {
    id: "marketing_lists",
    labelKey: "nodePalette.subGroups.tagsLists",
    accentKind: "action",
    keywords: "tag list audience segment add remove",
  },
  marketing_consent: {
    id: "marketing_consent",
    labelKey: "nodePalette.subGroups.consentCompliance",
    accentKind: "logic",
    keywords: "consent compliance opt-in check update",
  },
  sales_triggers: {
    id: "sales_triggers",
    labelKey: "nodePalette.subGroups.dealTriggers",
    accentKind: "trigger",
    keywords: "deal created stage won lost",
  },
  sales_actions: {
    id: "sales_actions",
    labelKey: "nodePalette.subGroups.dealActions",
    accentKind: "action",
    keywords: "create update deal task",
  },
  commerce_triggers: {
    id: "commerce_triggers",
    labelKey: "nodePalette.subGroups.commerceTriggers",
    accentKind: "trigger",
    keywords: "order placed paid cart abandoned invoice overdue quote accepted",
  },
  commerce_actions: {
    id: "commerce_actions",
    labelKey: "nodePalette.subGroups.commerceActions",
    accentKind: "action",
    keywords: "update order payment link invoice reminder status",
  },
  helpdesk_triggers: {
    id: "helpdesk_triggers",
    labelKey: "nodePalette.subGroups.helpdeskTriggers",
    accentKind: "trigger",
    keywords: "sla escalated ticket created resolved csat survey",
  },
  helpdesk_actions: {
    id: "helpdesk_actions",
    labelKey: "nodePalette.subGroups.helpdeskActions",
    accentKind: "action",
    keywords: "create ticket priority escalation resolve csat",
  },
  ai_replies: {
    id: "ai_replies",
    labelKey: "nodePalette.subGroups.aiRepliesContent",
    accentKind: "ai",
    keywords: "draft reply email social caption rewrite translate followup",
  },
  ai_routing: {
    id: "ai_routing",
    labelKey: "nodePalette.subGroups.aiAnalysisRouting",
    accentKind: "ai",
    keywords: "classify intent sentiment categorize lead decision",
  },
  ai_data: {
    id: "ai_data",
    labelKey: "nodePalette.subGroups.aiSummariesData",
    accentKind: "ai",
    keywords: "summarize note extract data",
  },
  logic_flow: {
    id: "logic_flow",
    labelKey: "nodePalette.subGroups.logicFlowTiming",
    accentKind: "logic",
    keywords: "if else switch delay loop decision tree",
  },
  logic_conditions: {
    id: "logic_conditions",
    labelKey: "nodePalette.subGroups.logicConditionsMatch",
    accentKind: "logic",
    keywords: "boolean compare text number date contains starts ends regex",
  },
  logic_variables: {
    id: "logic_variables",
    labelKey: "nodePalette.subGroups.logicGatesVariables",
    accentKind: "logic",
    keywords: "and or not expression set variable",
  },
  livechat_behavior: {
    id: "livechat_behavior",
    labelKey: "nodePalette.subGroups.visitorBehavior",
    accentKind: "trigger",
    keywords: "time on page exit intent scroll url returning visitor cart custom",
  },
  livechat_audience: {
    id: "livechat_audience",
    labelKey: "nodePalette.subGroups.audienceChannel",
    accentKind: "trigger",
    keywords: "message campaign source country device language business hours",
  },
  livechat_actions: {
    id: "livechat_actions",
    labelKey: "nodePalette.subGroups.widgetChatActions",
    accentKind: "action",
    keywords: "open widget send message ai chat assign agent lead task workflow",
  },
  booking_triggers: {
    id: "booking_triggers",
    labelKey: "nodePalette.subGroups.triggers",
    accentKind: "trigger",
    keywords: "booked created cancelled rescheduled no-show",
  },
  booking_actions: {
    id: "booking_actions",
    labelKey: "nodePalette.subGroups.actions",
    accentKind: "action",
    keywords: "create cancel link notify reminders",
  },
  notifications_all: {
    id: "notifications_all",
    labelKey: "nodePalette.domains.notifications",
    accentKind: "action",
    keywords: "notify team email slack sla escalated",
  },
  system_schedules: {
    id: "system_schedules",
    labelKey: "nodePalette.subGroups.schedules",
    accentKind: "trigger",
    keywords: "schedule once cron recurring delay",
  },
  system_integrations: {
    id: "system_integrations",
    labelKey: "nodePalette.subGroups.webhooksApiData",
    accentKind: "action",
    keywords: "webhook api manual http request database update",
  },
};

const NODE_SUBGROUP_OVERRIDES: Record<string, { domain: PaletteDomainId; subGroup: string }> = {
  // Calling & Voice (split out from Omnichannel so it is immediately discoverable)
  "trigger.call.completed": { domain: "calling", subGroup: "calling_all" },
  "action.call.initiate": { domain: "calling", subGroup: "calling_all" },

  // Live Chat channel message nodes unified with Live Chat domain
  "trigger.livechat.message.received": { domain: "livechat", subGroup: "livechat_audience" },
  "action.omnichannel.send_livechat": { domain: "livechat", subGroup: "livechat_actions" },

  // Social DMs
  "trigger.instagram.message.received": { domain: "channels", subGroup: "channels_social_dm" },
  "action.instagram.send_message": { domain: "channels", subGroup: "channels_social_dm" },
  "trigger.messenger.message.received": { domain: "channels", subGroup: "channels_social_dm" },
  "action.messenger.send_message": { domain: "channels", subGroup: "channels_social_dm" },
  "trigger.tiktok.message.received": { domain: "channels", subGroup: "channels_social_dm" },
  "action.tiktok.send_message": { domain: "channels", subGroup: "channels_social_dm" },

  // Messaging Apps (Telegram, Viber, LINE, WeChat)
  "trigger.telegram.message.received": { domain: "channels", subGroup: "channels_chat_apps" },
  "action.telegram.send_message": { domain: "channels", subGroup: "channels_chat_apps" },
  "trigger.viber.message.received": { domain: "channels", subGroup: "channels_chat_apps" },
  "action.viber.send_message": { domain: "channels", subGroup: "channels_chat_apps" },
  "trigger.line.message.received": { domain: "channels", subGroup: "channels_chat_apps" },
  "action.line.send_message": { domain: "channels", subGroup: "channels_chat_apps" },
  "trigger.wechat.message.received": { domain: "channels", subGroup: "channels_chat_apps" },
  "action.wechat.send_message": { domain: "channels", subGroup: "channels_chat_apps" },

  // Tasks & Projects
  "trigger.task.created": { domain: "crm", subGroup: "crm_projects" },
  "trigger.task.completed": { domain: "crm", subGroup: "crm_projects" },
  "trigger.task.overdue": { domain: "crm", subGroup: "crm_projects" },
  "action.task.create": { domain: "crm", subGroup: "crm_projects" },
  "action.task.complete": { domain: "crm", subGroup: "crm_projects" },
  "action.project.create_task": { domain: "crm", subGroup: "crm_projects" },

  // Email, SMS & Multi-channel routing
  "trigger.email.received": { domain: "channels", subGroup: "channels_messaging_routing" },
  "trigger.sms.received": { domain: "channels", subGroup: "channels_messaging_routing" },
  "action.sms.send": { domain: "channels", subGroup: "channels_messaging_routing" },
  "trigger.omnichannel.message.received": {
    domain: "channels",
    subGroup: "channels_messaging_routing",
  },
  "action.omnichannel.send": { domain: "channels", subGroup: "channels_messaging_routing" },
  "action.omnichannel.cascade": { domain: "channels", subGroup: "channels_messaging_routing" },
  "logic.wait_for_reply": { domain: "channels", subGroup: "channels_messaging_routing" },

  // Marketing Campaigns & Drip
  "action.marketing.start_campaign": { domain: "marketing", subGroup: "marketing_campaigns" },
  "action.marketing.stop_campaign": { domain: "marketing", subGroup: "marketing_campaigns" },
  "action.marketing.enroll_drip": { domain: "marketing", subGroup: "marketing_campaigns" },
  "action.marketing.exit_drip": { domain: "marketing", subGroup: "marketing_campaigns" },

  // Marketing Tags & Lists
  "action.marketing.add_tag": { domain: "marketing", subGroup: "marketing_lists" },
  "action.marketing.remove_tag": { domain: "marketing", subGroup: "marketing_lists" },
  "action.marketing.add_to_list": { domain: "marketing", subGroup: "marketing_lists" },
  "action.marketing.remove_from_list": { domain: "marketing", subGroup: "marketing_lists" },

  // Marketing Consent
  "action.marketing.record_consent": { domain: "marketing", subGroup: "marketing_consent" },
  "logic.marketing.check_consent": { domain: "marketing", subGroup: "marketing_consent" },

  // AI sub-groups
  "ai.generate_reply": { domain: "ai", subGroup: "ai_replies" },
  "ai.reply.generate": { domain: "ai", subGroup: "ai_replies" },
  "ai.email": { domain: "ai", subGroup: "ai_replies" },
  "ai.social_caption": { domain: "ai", subGroup: "ai_replies" },
  "ai.rewrite": { domain: "ai", subGroup: "ai_replies" },
  "ai.translate": { domain: "ai", subGroup: "ai_replies" },
  "ai.followup": { domain: "ai", subGroup: "ai_replies" },
  "ai.classify": { domain: "ai", subGroup: "ai_routing" },
  "ai.intent": { domain: "ai", subGroup: "ai_routing" },
  "ai.sentiment": { domain: "ai", subGroup: "ai_routing" },
  "ai.categorize": { domain: "ai", subGroup: "ai_routing" },
  "ai.classify_lead": { domain: "ai", subGroup: "ai_routing" },
  "ai.decision": { domain: "ai", subGroup: "ai_routing" },
  "ai.summarize": { domain: "ai", subGroup: "ai_data" },
  "ai.crm_note": { domain: "ai", subGroup: "ai_data" },
  "ai.extract": { domain: "ai", subGroup: "ai_data" },

  // Logic sub-groups
  "logic.if": { domain: "logic", subGroup: "logic_flow" },
  "logic.switch": { domain: "logic", subGroup: "logic_flow" },
  "logic.delay": { domain: "logic", subGroup: "logic_flow" },
  "logic.loop": { domain: "logic", subGroup: "logic_flow" },
  "logic.decision_tree": { domain: "logic", subGroup: "logic_flow" },
  "logic.boolean": { domain: "logic", subGroup: "logic_conditions" },
  "logic.compare_text": { domain: "logic", subGroup: "logic_conditions" },
  "logic.compare_number": { domain: "logic", subGroup: "logic_conditions" },
  "logic.compare_date": { domain: "logic", subGroup: "logic_conditions" },
  "logic.contains": { domain: "logic", subGroup: "logic_conditions" },
  "logic.starts_with": { domain: "logic", subGroup: "logic_conditions" },
  "logic.ends_with": { domain: "logic", subGroup: "logic_conditions" },
  "logic.regex": { domain: "logic", subGroup: "logic_conditions" },
  "logic.and": { domain: "logic", subGroup: "logic_variables" },
  "logic.or": { domain: "logic", subGroup: "logic_variables" },
  "logic.not": { domain: "logic", subGroup: "logic_variables" },
  "logic.expression": { domain: "logic", subGroup: "logic_variables" },
  "logic.set_variable": { domain: "logic", subGroup: "logic_variables" },

  // Live Chat triggers split into Visitor Behavior vs Audience & Channel
  "trigger.livechat.time_on_page": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.exit_intent": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.scroll_percent": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.visited_url": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.returning_visitor": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.cart_value": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.custom_event": { domain: "livechat", subGroup: "livechat_behavior" },
  "trigger.livechat.campaign_source": { domain: "livechat", subGroup: "livechat_audience" },
  "trigger.livechat.country": { domain: "livechat", subGroup: "livechat_audience" },
  "trigger.livechat.device": { domain: "livechat", subGroup: "livechat_audience" },
  "trigger.livechat.language": { domain: "livechat", subGroup: "livechat_audience" },
  "trigger.livechat.business_hours": { domain: "livechat", subGroup: "livechat_audience" },
};

export function classifyNodeForPalette(node: NodeDefinition): {
  domain: PaletteDomainId;
  subGroup: string;
} {
  const override = NODE_SUBGROUP_OVERRIDES[node.type];
  if (override) return override;

  switch (node.category) {
    case "WhatsApp":
      return {
        domain: "whatsapp",
        subGroup: node.kind === "trigger" ? "whatsapp_triggers" : "whatsapp_actions",
      };
    case "CRM":
      return {
        domain: "crm",
        subGroup: node.kind === "trigger" ? "crm_triggers" : "crm_actions",
      };
    case "Social Studio":
      return {
        domain: "social_studio",
        subGroup: node.kind === "trigger" ? "social_triggers" : "social_publishing",
      };
    case "Marketing":
      return {
        domain: "marketing",
        subGroup: node.kind === "trigger" ? "marketing_triggers" : "marketing_campaigns",
      };
    case "Sales":
      return {
        domain: "sales",
        subGroup: node.kind === "trigger" ? "sales_triggers" : "sales_actions",
      };
    case "Commerce & Billing":
      return {
        domain: "commerce",
        subGroup: node.kind === "trigger" ? "commerce_triggers" : "commerce_actions",
      };
    case "Helpdesk":
      return {
        domain: "helpdesk",
        subGroup: node.kind === "trigger" ? "helpdesk_triggers" : "helpdesk_actions",
      };
    case "Projects & Tasks":
      return { domain: "crm", subGroup: "crm_projects" };
    case "AI":
      return { domain: "ai", subGroup: "ai_replies" };
    case "Logic":
      return { domain: "logic", subGroup: "logic_flow" };
    case "Live Chat":
      return { domain: "livechat", subGroup: "livechat_actions" };
    case "Booking":
      return {
        domain: "booking",
        subGroup: node.kind === "trigger" ? "booking_triggers" : "booking_actions",
      };
    case "Notifications":
      return { domain: "notifications", subGroup: "notifications_all" };
    case "Schedule":
      return { domain: "system", subGroup: "system_schedules" };
    case "Integrations":
      return { domain: "system", subGroup: "system_integrations" };
    case "Omnichannel":
      return { domain: "channels", subGroup: "channels_messaging_routing" };
    default:
      return { domain: "system", subGroup: "system_integrations" };
  }
}

export function getPaletteSubGroupMeta(subGroupId: string): PaletteSubGroupMeta {
  return SUB_GROUPS[subGroupId] ?? SUB_GROUPS.system_integrations;
}

export function groupNodesForPalette(nodes: NodeDefinition[]): PaletteGroup[] {
  const domainBuckets = new Map<PaletteDomainId, Map<string, NodeDefinition[]>>();

  for (const node of nodes) {
    const { domain, subGroup } = classifyNodeForPalette(node);
    let subMap = domainBuckets.get(domain);
    if (!subMap) {
      subMap = new Map<string, NodeDefinition[]>();
      domainBuckets.set(domain, subMap);
    }
    const list = subMap.get(subGroup) ?? [];
    list.push(node);
    subMap.set(subGroup, list);
  }

  const result: PaletteGroup[] = [];
  for (const domainId of DOMAIN_ORDER) {
    const subMap = domainBuckets.get(domainId);
    if (!subMap || subMap.size === 0) continue;

    const subGroups: PaletteSubGroup[] = [];
    const flatItems: NodeDefinition[] = [];
    for (const [subId, items] of subMap.entries()) {
      subGroups.push({
        meta: getPaletteSubGroupMeta(subId),
        items,
      });
      flatItems.push(...items);
    }

    result.push({
      meta: PALETTE_DOMAINS[domainId],
      items: flatItems,
      subGroups,
    });
  }

  return result;
}

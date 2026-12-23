import type { WorkflowGraph } from "./types";

export type WorkflowTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  graph: WorkflowGraph;
};

const t = (x: number, y: number) => ({ x, y });

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: "welcome-new-contact",
    name: "Welcome new contact",
    description: "Send a WhatsApp greeting when a new contact is created.",
    category: "Onboarding",
    icon: "UserPlus",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.contact.created", position: t(60, 120), config: {} },
        {
          id: "n2",
          type: "logic.delay",
          position: t(360, 120),
          config: { duration: 1, unit: "minutes" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(660, 120),
          config: { body: "Hi {{contact.name}}, welcome aboard!" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "keyword-autoreply",
    name: "Keyword auto-reply",
    description: "Reply automatically when a customer sends a keyword.",
    category: "WhatsApp",
    icon: "MessageCircle",
    graph: {
      nodes: [
        {
          id: "n1",
          type: "trigger.message.received",
          position: t(60, 120),
          config: { keyword: "HELP" },
        },
        {
          id: "n2",
          type: "ai.generate_reply",
          position: t(360, 120),
          config: { tone: "friendly" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(660, 120),
          config: { body: "{{n2.draft}}" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "deal-won-notify",
    name: "Deal won → notify team",
    description: "Ping the sales channel when a deal reaches Won.",
    category: "Sales",
    icon: "TrendingUp",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.deal.stage_changed", position: t(60, 120), config: {} },
        {
          id: "n2",
          type: "logic.if",
          position: t(360, 120),
          config: { expression: "{{to_stage.name}} == 'Won'" },
        },
        {
          id: "n3",
          type: "action.notify.internal",
          position: t(680, 40),
          config: { title: "🎉 Deal won" },
        },
        {
          id: "n4",
          type: "action.task.create",
          position: t(680, 220),
          config: { title: "Follow up" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "true" },
        { id: "e3", source: "n2", target: "n4", branch: "false" },
      ],
    },
  },
  {
    id: "scheduled-digest",
    name: "Daily scheduled digest",
    description: "Email a summary every morning at 9am.",
    category: "Schedule",
    icon: "Clock",
    graph: {
      nodes: [
        {
          id: "n1",
          type: "trigger.schedule.cron",
          position: t(60, 120),
          config: { cron: "0 9 * * 1-5" },
        },
        {
          id: "n2",
          type: "ai.summarize",
          position: t(360, 120),
          config: { conversation: "{{trigger}}", max_words: 120 },
        },
        {
          id: "n3",
          type: "action.email.send",
          position: t(660, 120),
          config: { subject: "Daily digest" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "omnichannel-no-reply-cascade",
    name: "Omnichannel no-reply cascade",
    description:
      "Instagram → wait 24h → WhatsApp → wait 24h → Email → wait 48h → create CRM task, notify sales, schedule follow-up.",
    category: "Omnichannel",
    icon: "Waypoints",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.instagram.message.received", position: t(60, 160), config: {} },
        {
          id: "n2",
          type: "logic.wait_for_reply",
          position: t(320, 160),
          config: { channels: "any", timeout: 24, unit: "hours" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(580, 260),
          config: { body: "Hi {{contact.name}}, following up from Instagram — any thoughts?" },
        },
        {
          id: "n4",
          type: "logic.wait_for_reply",
          position: t(840, 260),
          config: { channels: "any", timeout: 24, unit: "hours" },
        },
        {
          id: "n5",
          type: "action.email.send",
          position: t(1100, 360),
          config: {
            subject: "Following up",
            html: "Hi {{contact.name}}, just checking in one more time.",
          },
        },
        {
          id: "n6",
          type: "logic.wait_for_reply",
          position: t(1360, 360),
          config: { channels: "any", timeout: 48, unit: "hours" },
        },
        {
          id: "n7",
          type: "action.task.create",
          position: t(1620, 460),
          config: {
            title: "Follow up with {{contact.name}} — 3-channel no-reply",
            priority: "high",
          },
        },
        {
          id: "n8",
          type: "action.notify.internal",
          position: t(1620, 580),
          config: {
            title: "Lead cold across 3 channels",
            body: "{{contact.name}} did not reply on Instagram, WhatsApp, or Email.",
          },
        },
        { id: "n9", type: "action.marketing.start_campaign", position: t(1620, 700), config: {} },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "false" },
        { id: "e3", source: "n3", target: "n4" },
        { id: "e4", source: "n4", target: "n5", branch: "false" },
        { id: "e5", source: "n5", target: "n6" },
        { id: "e6", source: "n6", target: "n7", branch: "false" },
        { id: "e7", source: "n7", target: "n8" },
        { id: "e8", source: "n8", target: "n9" },
      ],
    },
  },
  {
    id: "social-studio-campaign-recap",
    name: "Social post → Content Library + team alert",
    description:
      "Save published Social Studio posts to Content Library and notify marketing leads.",
    category: "Social Studio",
    icon: "Share2",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.social.post_published", position: t(60, 120), config: {} },
        {
          id: "n2",
          type: "action.social.save_to_library",
          position: t(360, 120),
          config: { name: "Published: {{n1.post_id}}", caption: "{{post.caption}}" },
        },
        {
          id: "n3",
          type: "action.notify.internal",
          position: t(680, 120),
          config: {
            title: "Social post published & archived",
            body: "Post {{n1.post_id}} was published and saved to Content Library.",
          },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "lead-consent-drip-nurture",
    name: "Lead consent check → List & Drip",
    description:
      "Check Marketing consent before adding a captured lead to a list and drip sequence.",
    category: "Marketing",
    icon: "ShieldCheck",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.lead.created", position: t(60, 140), config: {} },
        {
          id: "n2",
          type: "logic.marketing.check_consent",
          position: t(360, 140),
          config: {
            contact_id: "{{contact.id}}",
            channel: "whatsapp",
            purpose: "marketing",
            policy: "opt_in_required",
          },
        },
        {
          id: "n3",
          type: "action.marketing.add_to_list",
          position: t(680, 60),
          config: { contact_id: "{{contact.id}}" },
        },
        {
          id: "n4",
          type: "action.marketing.enroll_drip",
          position: t(1000, 60),
          config: { contact_id: "{{contact.id}}" },
        },
        {
          id: "n5",
          type: "action.notify.internal",
          position: t(680, 220),
          config: {
            title: "Lead lacks marketing opt-in",
            body: "Skipped drip enrollment for {{contact.id}}.",
          },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "true" },
        { id: "e3", source: "n3", target: "n4" },
        { id: "e4", source: "n2", target: "n5", branch: "false" },
      ],
    },
  },
  {
    id: "order-paid-confirmation",
    name: "Order paid → Confirm & notify",
    description: "Update order fulfillment status and notify the customer on WhatsApp when paid.",
    category: "Commerce & Billing",
    icon: "ShoppingBag",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.commerce.order_paid", position: t(60, 140), config: {} },
        {
          id: "n2",
          type: "action.commerce.update_order_status",
          position: t(380, 140),
          config: { order_id: "{{order.id}}", status: "processing" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(700, 140),
          config: {
            contact_id: "{{contact.id}}",
            body: "Hi {{contact.name | firstName}}, we received your payment for order #{{order.number}}!",
          },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "helpdesk-csat-followup",
    name: "Ticket resolved → Send CSAT survey",
    description: "Wait briefly after ticket resolution and send a CSAT satisfaction survey.",
    category: "Helpdesk",
    icon: "Smile",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.helpdesk.ticket_resolved", position: t(60, 140), config: {} },
        {
          id: "n2",
          type: "logic.delay",
          position: t(360, 140),
          config: { duration: 15, unit: "minutes" },
        },
        {
          id: "n3",
          type: "action.helpdesk.send_csat_survey",
          position: t(680, 140),
          config: { conversation_id: "{{conversation.id}}" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "invoice-overdue-reminder",
    name: "Invoice overdue → Reminder & task",
    description: "Email an overdue invoice reminder and assign a finance follow-up task.",
    category: "Commerce & Billing",
    icon: "Receipt",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.billing.invoice_overdue", position: t(60, 140), config: {} },
        {
          id: "n2",
          type: "action.billing.send_invoice_reminder",
          position: t(380, 140),
          config: { invoice_id: "{{invoice.id}}" },
        },
        {
          id: "n3",
          type: "action.task.create",
          position: t(700, 140),
          config: {
            title: "Follow up on overdue invoice {{invoice.number}}",
            priority: "high",
            due_days: 1,
          },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "blank",
    name: "Blank workflow",
    description: "Start from scratch.",
    category: "Starter",
    icon: "Plus",
    graph: { nodes: [], edges: [] },
  },
];

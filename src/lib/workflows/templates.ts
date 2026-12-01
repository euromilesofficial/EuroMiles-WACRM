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
        { id: "n2", type: "logic.delay", position: t(360, 120), config: { duration: 1, unit: "minutes" } },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(660, 120),
          config: { contact_id: "{{contact.id}}", body: "Hi {{contact.name}}, welcome aboard!" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "vip-handoff-to-human",
    name: "VIP message → human handoff",
    description:
      "When a VIP customer messages, stop the bot, route the chat to whoever is free, and tell them a person is coming. If nobody is available, say they are in the queue.",
    category: "WhatsApp",
    icon: "Headphones",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.message.received", position: t(60, 160), config: {} },
        {
          id: "n2",
          type: "logic.if",
          position: t(360, 160),
          config: { expression: "{{contact.is_vip}}" },
        },
        {
          id: "n3",
          type: "action.crm.handoff",
          position: t(660, 160),
          config: {
            conversation_id: "{{trigger.conversation_id}}",
            mode: "auto",
            reason: "VIP customer asked to speak to a person",
          },
        },
        {
          id: "n4",
          type: "action.whatsapp.send_message",
          position: t(960, 60),
          config: { contact_id: "{{contact.id}}", body: "Hi {{contact.name}}, a teammate is joining this chat now." },
        },
        {
          id: "n5",
          type: "action.whatsapp.send_message",
          position: t(960, 260),
          config: { contact_id: "{{contact.id}}", body: "Hi {{contact.name}}, you are in the queue — someone will reply shortly." },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "true" },
        { id: "e3", source: "n3", target: "n4", branch: "assigned" },
        { id: "e4", source: "n3", target: "n5", branch: "queued" },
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
        { id: "n1", type: "trigger.message.received", position: t(60, 120), config: { keyword: "HELP" } },
        {
          id: "n2",
          type: "ai.generate_reply",
          position: t(360, 120),
          config: { tone: "friendly", conversation_id: "{{trigger.conversation_id}}" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(660, 120),
          config: { contact_id: "{{contact.id}}", body: "{{n2.draft}}" },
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
        { id: "n2", type: "logic.if", position: t(360, 120), config: { expression: "{{to_stage.name}} == 'Won'" } },
        { id: "n3", type: "action.notify.internal", position: t(680, 40), config: { title: "🎉 Deal won" } },
        { id: "n4", type: "action.task.create", position: t(680, 220), config: { title: "Follow up" } },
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
    // A cron trigger has no conversation and no recipient, so this posts into the
    // team's notification feed rather than claiming to summarise a conversation
    // and email it to an address nobody supplied.
    description: "Post a digest into the team's notifications every weekday at 9am.",
    category: "Schedule",
    icon: "Clock",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.schedule.cron", position: t(60, 120), config: { cron: "0 9 * * 1-5" } },
        {
          id: "n2",
          type: "action.notify.internal",
          position: t(360, 120),
          config: {
            title: "Daily digest",
            body: "Morning: review new conversations and open leads before the first call block.",
          },
        },
      ],
      edges: [{ id: "e1", source: "n1", target: "n2" }],
    },
  },
  {
    id: "omnichannel-no-reply-cascade",
    name: "Omnichannel no-reply cascade",
    description: "Instagram → wait 24h → WhatsApp → wait 24h → Email → wait 48h → create CRM task, notify sales, schedule follow-up.",
    category: "Omnichannel",
    icon: "Waypoints",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.instagram.message.received", position: t(60, 160), config: {} },
        {
          id: "n2",
          type: "logic.wait_for_reply",
          position: t(320, 160),
          config: { contact_id: "{{contact.id}}", channels: "any", timeout: 24, unit: "hours" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(580, 260),
          config: {
            contact_id: "{{contact.id}}",
            body: "Hi {{contact.name}}, following up from Instagram — any thoughts?",
          },
        },
        {
          id: "n4",
          type: "logic.wait_for_reply",
          position: t(840, 260),
          config: { contact_id: "{{contact.id}}", channels: "any", timeout: 24, unit: "hours" },
        },
        {
          id: "n5",
          type: "action.email.send",
          position: t(1100, 360),
          config: {
            to: "{{contact.email}}",
            subject: "Following up",
            html: "Hi {{contact.name}}, just checking in one more time.",
          },
        },
        {
          id: "n6",
          type: "logic.wait_for_reply",
          position: t(1360, 360),
          config: { contact_id: "{{contact.id}}", channels: "any", timeout: 48, unit: "hours" },
        },
        {
          id: "n7",
          type: "action.task.create",
          position: t(1620, 460),
          config: { title: "Follow up with {{contact.name}} — 3-channel no-reply", priority: "high" },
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
      ],
      // `wait_for_reply` emits "replied" or "timeout" — the follow-ups hang off
      // the timeout side, and a reply simply ends the run.
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "timeout" },
        { id: "e3", source: "n3", target: "n4" },
        { id: "e4", source: "n4", target: "n5", branch: "timeout" },
        { id: "e5", source: "n5", target: "n6" },
        { id: "e6", source: "n6", target: "n7", branch: "timeout" },
        { id: "e7", source: "n7", target: "n8" },
      ],
    },
  },
  {
    id: "answer-only-when-silent",
    name: "Answer only if nobody already did",
    description:
      "Reply to an inbound message only when no parked run has answered it yet. The inbound payload carries replied_already for exactly this: a message can reach a resumed run, the chatbot and this automation, and this graph opts out of being the second reply.",
    category: "WhatsApp",
    icon: "PauseCircle",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.message.received", position: t(60, 160), config: {} },
        {
          id: "n2",
          type: "logic.not",
          position: t(360, 160),
          config: { expression: "{{trigger.replied_already}}" },
        },
        {
          id: "n3",
          type: "action.whatsapp.send_message",
          position: t(660, 80),
          config: {
            contact_id: "{{trigger.contact_id}}",
            body: "Thanks for getting in touch, {{contact.name}}. A teammate will pick this up shortly.",
          },
        },
      ],
      // logic.not is a plain pass/fail gate: a false result ends the run, so a
      // message somebody already answered simply stays quiet.
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
  {
    id: "template-delivered-followup",
    name: "Follow up when a template lands",
    description:
      "When an approved template is delivered but the contact stays quiet, create a task for the owning agent. Uses trigger.template.delivered, which fires only for template messages — not for every delivery.",
    category: "Follow-up",
    icon: "PackageCheck",
    graph: {
      nodes: [
        { id: "n1", type: "trigger.template.delivered", position: t(60, 160), config: {} },
        {
          id: "n2",
          type: "logic.wait_for_reply",
          position: t(360, 160),
          config: { contact_id: "{{trigger.contact_id}}", timeout: 24, unit: "hours" },
        },
        {
          id: "n3",
          type: "action.task.create",
          position: t(660, 260),
          config: {
            title: "{{contact.name}} was sent {{trigger.template_name}} and has not replied",
            priority: "normal",
          },
        },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", branch: "timeout" },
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

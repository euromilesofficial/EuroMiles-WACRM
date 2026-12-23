/**
 * Canonical catalog of channels an AI chatbot can be deployed on (`chatbot_deployments`).
 * Matches the database CHECK constraint (`20261106235500_inbox_channel_viber_line_wechat.sql`)
 * and `channel-dispatch.server.ts`.
 */
export const CHATBOT_CHANNEL_TUPLE = [
  "whatsapp",
  "instagram",
  "messenger",
  "telegram",
  "tiktok",
  "viber",
  "line",
  "wechat",
  "livechat",
  "web",
  "sms",
  "email",
] as const;

export type ChatbotChannel = (typeof CHATBOT_CHANNEL_TUPLE)[number];

export type ChatbotChannelCategory = "messaging" | "social" | "web" | "direct";

export type ChatbotChannelSetupTarget =
  | { to: "/api-config/$section"; params: { section: string } }
  | { to: "/widgets" }
  | { to: "/livechat" };

export interface ChatbotChannelMeta {
  id: ChatbotChannel;
  label: string;
  category: ChatbotChannelCategory;
  description: string;
  setupLabel: string;
  setupTarget: ChatbotChannelSetupTarget;
}

export const CHATBOT_CHANNELS: readonly ChatbotChannelMeta[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    category: "messaging",
    description: "Auto-reply to inbound WhatsApp Cloud API & linked QR messages.",
    setupLabel: "WhatsApp Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "whatsapp" } },
  },
  {
    id: "instagram",
    label: "Instagram",
    category: "social",
    description: "Respond automatically to Instagram DMs and story replies.",
    setupLabel: "Instagram Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "instagram" } },
  },
  {
    id: "messenger",
    label: "Messenger",
    category: "social",
    description: "Answer incoming Facebook Page Messenger conversations.",
    setupLabel: "Messenger Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "messenger" } },
  },
  {
    id: "telegram",
    label: "Telegram",
    category: "messaging",
    description: "Connect your Telegram bot token to handle customer chats.",
    setupLabel: "Telegram Bots",
    setupTarget: { to: "/api-config/$section", params: { section: "telegram" } },
  },
  {
    id: "livechat",
    label: "Live Chat",
    category: "web",
    description: "Greet website visitors and triage inquiries inside Live Chat.",
    setupLabel: "Live Chat",
    setupTarget: { to: "/livechat" },
  },
  {
    id: "web",
    label: "Web Chat",
    category: "web",
    description: "Power embedded website Chat Widgets and public support portals.",
    setupLabel: "Chat Widgets",
    setupTarget: { to: "/widgets" },
  },
  {
    id: "tiktok",
    label: "TikTok",
    category: "social",
    description: "Reply to TikTok Business direct messages automatically.",
    setupLabel: "TikTok Messages",
    setupTarget: { to: "/api-config/$section", params: { section: "tiktok-dm" } },
  },
  {
    id: "viber",
    label: "Viber",
    category: "messaging",
    description: "Route incoming Viber Bot conversations to this AI chatbot.",
    setupLabel: "Viber Bots",
    setupTarget: { to: "/api-config/$section", params: { section: "viber" } },
  },
  {
    id: "line",
    label: "LINE",
    category: "messaging",
    description: "Respond to LINE Official Account customer messages.",
    setupLabel: "LINE Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "line" } },
  },
  {
    id: "wechat",
    label: "WeChat",
    category: "messaging",
    description: "Handle inbound WeChat Official Account customer chats.",
    setupLabel: "WeChat Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "wechat" } },
  },
  {
    id: "sms",
    label: "SMS",
    category: "direct",
    description: "Auto-reply to incoming customer SMS text messages.",
    setupLabel: "SMS Numbers",
    setupTarget: { to: "/api-config/$section", params: { section: "sms" } },
  },
  {
    id: "email",
    label: "Email",
    category: "direct",
    description: "Send AI replies on inbound support email threads.",
    setupLabel: "Email Accounts",
    setupTarget: { to: "/api-config/$section", params: { section: "email" } },
  },
] as const;

export function getChatbotChannelMeta(channel: ChatbotChannel): ChatbotChannelMeta {
  return CHATBOT_CHANNELS.find((c) => c.id === channel) ?? CHATBOT_CHANNELS[0];
}

import featureAiStudioImg from "@/assets/marketing/feature-ai-studio.png";
import featureAutomationsImg from "@/assets/marketing/feature-automations-new.png";
import featureBroadcastImg from "@/assets/marketing/feature-broadcast-new.png";
import featureHelpdeskImg from "@/assets/marketing/feature-helpdesk-new.png";
import featureSharedInboxImg from "@/assets/marketing/feature-shared-inbox.png";
import platformPreviewImg from "@/assets/marketing/platform-preview.jpg";
import stepperEcommerceImg from "@/assets/marketing/stepper-ecommerce.jpg";
import stepperFlowImg from "@/assets/marketing/stepper-flow.jpg";
import { BRAND_NAME } from "@/lib/branding/brand";
import type { MarketingIconKey, MarketingPageDefinition } from "./types";

export const FEATURES_PAGES: MarketingPageDefinition[] = [
  {
    slug: "unified-inbox",
    category: "features",
    navLabel: "Unified Inbox",
    navDescription: "Shared team inbox across 16+ channels.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Unified Inbox — ${BRAND_NAME}`,
    metaDescription:
      "Handle WhatsApp Cloud API, WhatsApp QR, Instagram DM, Messenger, Telegram, Viber, LINE, WeChat, TikTok DM, SMS, Email, and Web Chat in one shared queue.",
    eyebrow: "Omnichannel Inbox",
    title: "Every customer thread in one shared team queue",
    subtitle: `${BRAND_NAME} routes incoming messages from 16+ messaging, email, and live-chat channels into a single workspace so support agents and account reps reply from one customer timeline.`,
    heroImage: featureSharedInboxImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Book a demo",
    secondaryCtaHref: "/#demo",
    metrics: [
      {
        value: "16+",
        label: "Connected channels",
        note: "WhatsApp Cloud API, QR worker, social DMs, SMS, Email, and Web Chat",
      },
      {
        value: "4,096",
        label: "Auto-split character limit",
        note: "Long replies split cleanly across WhatsApp message boundaries",
      },
      {
        value: "2",
        label: "WhatsApp connection modes",
        note: "Official Meta Cloud API or multi-device QR session worker",
      },
      {
        value: "1",
        label: "Shared contact timeline",
        note: "Chats, tickets, deals, and notes stay attached to the same contact",
      },
    ],
    capabilitiesTitle: "Built for high-volume support and sales queues",
    capabilitiesSubtitle:
      "Agents read full thread history, coordinate privately with teammates, and switch channels without losing context.",
    capabilities: [
      {
        icon: "messages-square",
        title: "WhatsApp Cloud API and QR support",
        description:
          "Connect official Meta Business numbers for template broadcasts or pair existing numbers via QR scan without Meta approval delays.",
        bullets: [
          "Automatic WhatsApp Markdown and 4,096-character splitting",
          "Coexistence status detection and Business Profile diagnostics",
          "Multi-number routing inside one workspace",
        ],
      },
      {
        icon: "globe",
        title: "Social DMs, email, SMS, and web chat",
        description:
          "Bring Instagram DM, Messenger, Telegram, Viber, LINE, WeChat, TikTok DM, SMS, IMAP/SMTP Email, and embeddable live chat into the same list.",
        bullets: [
          "Instagram story replies and comment-to-DM capture",
          "CC/BCC email threading with attachments",
          "Embeddable Web Widget with offline capture",
        ],
      },
      {
        icon: "users",
        title: "Assignment, snooze, and private notes",
        description:
          "Assign threads to specific agents or departments, leave @mention internal notes, and snooze waiting conversations until follow-up time.",
        bullets: [
          "Agent and team ownership filters",
          "Internal-only notes hidden from the customer",
          "Collision indicators when two reps view the same thread",
        ],
      },
      {
        icon: "zap",
        title: "Quick replies, voice notes, and dictation",
        description:
          "Insert saved responses with slash shortcuts, record audio clips, or dictate replies directly into the composer.",
        bullets: [
          "Shared quick-reply library with variable substitution",
          "In-browser voice note recording and playback",
          "Live speech-to-text dictation in the composer",
        ],
      },
      {
        icon: "clock",
        title: "Live translated voice and video calls",
        description:
          "Launch browser-based audio or video calls from a conversation with real-time speech translation and post-call summaries.",
        bullets: [
          "Shareable call room links for customers",
          "Real-time transcript and translation overlay",
          "Automatic post-call tasks and notes extraction",
        ],
      },
      {
        icon: "lock",
        title: "Role-scoped queue visibility",
        description:
          "Control which departments, channels, and customer records each team member can open or export.",
        bullets: [
          "20 module permissions enforced at the database layer",
          "16 granular sub-permissions per role",
          "Workspace-isolated contact and message history",
        ],
      },
    ],
    workflowTitle: "How an incoming message moves to resolution",
    workflowSubtitle: "Every step keeps customer replies, internal context, and ownership aligned.",
    workflowSteps: [
      {
        step: "01",
        title: "Channel message arrives",
        description:
          "Webhooks from Meta Cloud API, the QR worker, social apps, SMS, or IMAP land in the shared queue and match the contact record.",
      },
      {
        step: "02",
        title: "Queue routes and tags",
        description:
          "Routing rules assign the conversation to an agent or department, apply SLA timers, and surface CRM deals in the right sidebar.",
      },
      {
        step: "03",
        title: "Team collaborates in thread",
        description:
          "Agents draft replies with quick replies or AI suggestions, tag specialists with internal notes, or start a translated call.",
      },
      {
        step: "04",
        title: "Thread resolves and logs",
        description:
          "Closing the conversation updates SLA metrics, triggers optional CSAT surveys, and keeps the transcript attached to the CRM profile.",
      },
    ],
    outcomesTitle: "What operations teams gain in daily queue work",
    outcomes: [
      "Support agents handle WhatsApp, Instagram, email, and live chat without switching browser tabs.",
      "Supervisors spot breached SLA timers and unassigned queues from live inbox filters.",
      "Sales reps see open deals, quotes, and past orders next to every incoming customer message.",
      "New hires answer faster using shared quick replies and internal handoff notes.",
      "Multi-brand teams separate client numbers across isolated workspaces under one login.",
      "Mobile users respond on Android and iOS with synchronized unread counts and quick actions.",
    ],
    faqs: [
      {
        question: "Can we run both WhatsApp Cloud API and WhatsApp QR in the same workspace?",
        answer:
          "Yes. You can connect official Meta Cloud API numbers alongside QR-paired numbers and filter or route each channel separately inside the shared inbox.",
      },
      {
        question: "How does message splitting work for long WhatsApp replies?",
        answer:
          "When an agent sends a reply longer than WhatsApp's 4,096-character limit, both the composer and server automatically split the text into ordered parts without cutting words mid-token.",
      },
      {
        question: "Are internal notes ever visible to customers?",
        answer:
          "No. Internal notes are stored and rendered as private team entries inside the workspace and are never dispatched through outbound channel webhooks.",
      },
      {
        question: "Can agents restrict which team members see sensitive VIP threads?",
        answer:
          "Yes. Workspace roles and Row Level Security rules scope inbox visibility by assigned agent, department, and module permission.",
      },
    ],
    relatedSlugs: ["ai-chatbots", "helpdesk-ticketing", "crm-sales"],
    ctaTitle: "Put every customer channel into one queue",
    ctaSubtitle:
      "Connect your first WhatsApp number, email inbox, or web widget and start assigning conversations in minutes.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "ai-chatbots",
    category: "features",
    navLabel: "AI Chatbots & Agents",
    navDescription: "Instant AI replies, knowledge grounding, and smart routing.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `AI Chatbots & Agents — ${BRAND_NAME}`,
    metaDescription:
      "Deploy AI agents backed by Gemini, OpenAI, Anthropic, or Groq with knowledge-base embeddings, reply drafting, translation, and human handoff.",
    eyebrow: "AI Studio & Assistants",
    title: "AI agents grounded in your docs and CRM data",
    subtitle: `${BRAND_NAME} connects Gemini, OpenAI, Anthropic, and Groq to your knowledge base and live conversations so bots answer routine questions, draft agent replies, and hand off to humans cleanly.`,
    heroImage: featureAiStudioImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "See pricing",
    secondaryCtaHref: "/pricing",
    metrics: [
      {
        value: "4",
        label: "Supported AI providers",
        note: "Gemini, OpenAI, Anthropic, and Groq with workspace model switching",
      },
      {
        value: "20",
        label: "AI automation triggers",
        note: "Classify intent, draft replies, extract tasks, and route threads",
      },
      {
        value: "RAG",
        label: "Knowledge base embeddings",
        note: "Answers cite uploaded PDFs, help docs, and product specs",
      },
      {
        value: "1-click",
        label: "Human handoff",
        note: "Escalate mid-thread with an AI summary and full transcript",
      },
    ],
    capabilitiesTitle: "Practical AI tools built into the conversation",
    capabilitiesSubtitle:
      "Use autonomous bots for tier-one questions and keep human agents in control of tone, translation, and escalation.",
    capabilities: [
      {
        icon: "bot",
        title: "Multi-provider model routing",
        description:
          "Choose Gemini, OpenAI, Anthropic, or Groq per chatbot or workspace using platform-managed keys or your own API credentials.",
        bullets: [
          "Provider fallback and explicit quota error reporting",
          "Separate model choices for bots vs. agent reply drafts",
          "Prompt templates scoped by channel and language",
        ],
      },
      {
        icon: "database",
        title: "Knowledge Base vector search",
        description:
          "Index product catalogs, return policies, and support articles so bots answer from verified company facts instead of guessing.",
        bullets: [
          "Upload documents, FAQs, and website URLs",
          "Automatic chunking and embedding generation",
          "Confidence thresholds that trigger human fallback",
        ],
      },
      {
        icon: "sparkles",
        title: "AI Reply Assistant in the composer",
        description:
          "Agents generate, rewrite, shorten, or translate reply drafts directly inside the inbox with selectable tone and style presets.",
        bullets: [
          "Tone and style controls (concise, formal, friendly)",
          "Voice instruction prompts for hands-free drafting",
          "Inline translation before sending to the customer",
        ],
      },
      {
        icon: "file-text",
        title: "Audio, video, and call understanding",
        description:
          "Transcribe customer voice notes, inspect short video clips, and turn live or translated calls into structured notes and follow-up tasks.",
        bullets: [
          "Automatic task and note creation from threads",
          "AI Intelligence panel showing recent extracted items",
          "One-click task approval directly into CRM or Projects",
        ],
      },
      {
        icon: "git-branch",
        title: "Controlled human handoff",
        description:
          "Pause bot responses automatically when a human agent replies or when a customer asks for billing, refunds, or a specialist.",
        bullets: [
          "Keyword, sentiment, and intent escalation triggers",
          "Thread summary written into an internal note on handoff",
          "Business-hours vs. after-hours bot schedules",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Bot analytics and QA",
        description:
          "Review deflection rates, fallback frequency, token usage, and conversation transcripts from AI Analytics.",
        bullets: [
          "Per-provider latency and usage breakdown",
          "Unanswered question log to expand your Knowledge Base",
          "CSAT comparison between bot-handled and agent threads",
        ],
      },
    ],
    workflowTitle: "How AI handles a thread before handing off",
    workflowSubtitle: "Configure guardrails once so bots stay accurate across every channel.",
    workflowSteps: [
      {
        step: "01",
        title: "Index approved knowledge",
        description:
          "Upload help docs, pricing sheets, or SOPs into the workspace Knowledge Base and pick your Gemini, OpenAI, Anthropic, or Groq model.",
      },
      {
        step: "02",
        title: "Customer asks a question",
        description:
          "The bot retrieves matching Knowledge Base chunks and customer CRM fields to assemble an accurate, localized response.",
      },
      {
        step: "03",
        title: "Extract tasks or escalate",
        description:
          "If the inquiry requires human review, the bot logs a summary note, assigns the right team, and pauses automated replies.",
      },
      {
        step: "04",
        title: "Agent finishes with drafts",
        description:
          "The assigned rep uses AI Reply Assistant to adjust tone or translate the final answer and closes the conversation.",
      },
    ],
    outcomesTitle: "Why support and ops teams keep humans in the loop",
    outcomes: [
      "Agents review and edit AI-drafted replies instead of writing repetitive answers from scratch.",
      "Customers receive answers in their own language with tone presets controlled by the workspace.",
      "Voice messages and translated calls turn into concrete CRM tasks and notes automatically.",
      "Switching between Gemini, OpenAI, Anthropic, and Groq takes seconds without rebuilding flows.",
      "Clear fallback rules prevent bots from improvising on pricing, refunds, or legal terms.",
    ],
    faqs: [
      {
        question: "Which AI providers can we connect?",
        answer:
          "SwiftChat supports Gemini, OpenAI, Anthropic, and Groq out of the box, either through platform-configured models or workspace-level BYOK credentials.",
      },
      {
        question: "How do we stop the AI bot from replying once an agent takes over?",
        answer:
          "Bot rules automatically pause when a human sends a message, when an agent toggles bot pause in the thread header, or when an escalation node fires.",
      },
      {
        question: "Can the AI assistant understand customer voice notes?",
        answer:
          "Yes. Incoming audio and supported media attachments can be transcribed and analyzed so agents and bots act on the contents without replaying long clips.",
      },
      {
        question: "Does the AI read across separate tenant workspaces?",
        answer:
          "No. Knowledge Base documents, embeddings, and conversation memory are strictly isolated per workspace.",
      },
    ],
    relatedSlugs: ["flow-builder", "unified-inbox", "helpdesk-ticketing"],
    ctaTitle: "Deploy an AI assistant your agents can trust",
    ctaSubtitle:
      "Connect your Knowledge Base and pick your preferred AI model to test live replies in minutes.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "flow-builder",
    category: "features",
    navLabel: "Visual Flow Builder",
    navDescription: "Drag-and-drop journeys across 176 automation nodes.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Visual Flow Builder — ${BRAND_NAME}`,
    metaDescription:
      "Build multi-step automations using 176 nodes across messaging, CRM, Helpdesk & CSAT, Commerce & Billing, Bookings, Marketing, Projects, and signed webhooks.",
    eyebrow: "Workflow Automation",
    title: "Visual workflows across 176 connected nodes",
    subtitle: `Design branching journeys in ${BRAND_NAME} that trigger from incoming messages, bookings, or CRM updates and act directly on tickets, orders, projects, and external APIs.`,
    heroImage: stepperFlowImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Book a demo",
    secondaryCtaHref: "/#demo",
    metrics: [
      {
        value: "176",
        label: "Flow Builder nodes",
        note: "Covers messaging, CRM, Helpdesk, Commerce, Bookings, Marketing, and Projects",
      },
      {
        value: "3",
        label: "Booking actions",
        note: "Create appointments, cancel bookings, or send live scheduling links in-flow",
      },
      {
        value: "Live",
        label: "Execution trace logs",
        note: "Inspect every node input, branch decision, and error per run",
      },
      {
        value: "HMAC",
        label: "Signed webhook requests",
        note: "Trigger external services or verify inbound payloads safely",
      },
    ],
    capabilitiesTitle: "Every module wired into one canvas",
    capabilitiesSubtitle:
      "Build workflows without glue scripts—every node reads and writes directly to your workspace database.",
    capabilities: [
      {
        icon: "workflow",
        title: "Messaging and interactive menus",
        description:
          "Send WhatsApp templates, quick-reply buttons, list pickers, media files, and wait-for-reply prompts across supported channels.",
        bullets: [
          "Keyword, channel, and first-contact triggers",
          "Input validation for emails, phone numbers, and dates",
          "Variable storage directly onto contact custom fields",
        ],
      },
      {
        icon: "git-branch",
        title: "Conditionals, delays, and A/B splits",
        description:
          "Route contacts by tag, deal stage, business hours, language, or custom field values with timed follow-up waits.",
        bullets: [
          "Time-window checks and business-hours branching",
          "Timeout paths when a customer stops replying",
          "Loop guards to prevent runaway executions",
        ],
      },
      {
        icon: "calendar-clock",
        title: "Native Booking and Commerce nodes",
        description:
          "Trigger create, cancel, and send_link booking actions, generate Stripe payment links, or look up order statuses mid-chat.",
        bullets: [
          "Send personalized scheduling links in chat",
          "Create or cancel appointments from bot answers",
          "Create invoices, quotes, and payment links automatically",
        ],
      },
      {
        icon: "life-buoy",
        title: "CRM, Helpdesk, and Project actions",
        description:
          "Create leads, advance deal stages, open helpdesk tickets, send CSAT surveys, or spawn project tasks when a flow completes.",
        bullets: [
          "Upsert contacts, companies, leads, and deals",
          "Assign tickets with priority and SLA tags",
          "Create `pm_tasks` items for back-office fulfillment",
        ],
      },
      {
        icon: "webhook",
        title: "HTTP requests and signed webhooks",
        description:
          "Call external REST endpoints, parse JSON responses into flow variables, and launch flows from external system events.",
        bullets: [
          "Inbound webhook triggers with HMAC signature checks",
          "Custom headers, bearer auth, and JSON path mapping",
          "Retry and error-branch handling on HTTP failures",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Step-by-step run inspector",
        description:
          "Debug live or test runs with node-level status, payload snapshots, and completion timing.",
        bullets: [
          "Filter runs by flow, contact, or failed status",
          "Inspect evaluated condition values",
          "Draft vs. published flow versions",
        ],
      },
    ],
    workflowTitle: "From canvas draft to live execution",
    workflowSubtitle: "Test flows against real schema fields before publishing to customers.",
    workflowSteps: [
      {
        step: "01",
        title: "Pick an entry trigger",
        description:
          "Start on an inbound message, keyword match, Meta ad click, form submission, booking event, or inbound webhook.",
      },
      {
        step: "02",
        title: "Wire branches and actions",
        description:
          "Connect message prompts, AI classification nodes, CRM updates, and booking or billing actions on the visual canvas.",
      },
      {
        step: "03",
        title: "Verify paths and variables",
        description:
          "Check fallback branches for timeouts, invalid inputs, and API errors before activating the flow.",
      },
      {
        step: "04",
        title: "Monitor live run logs",
        description:
          "Track completion counts and inspect individual execution traces whenever a downstream webhook or step needs adjustment.",
      },
    ],
    outcomesTitle: "Operational tasks you can hand to Flow Builder",
    outcomes: [
      "Qualify inbound WhatsApp leads and create CRM deals before an agent opens the thread.",
      "Send an instant appointment link, collect Stripe payment, and confirm the slot in one flow.",
      "Create a helpdesk ticket and project task automatically when an order issue is reported.",
      "Dispatch post-resolution CSAT prompts and escalate low scores to a team lead.",
      "Sync lead attributes with your ERP or billing backend using signed outbound HTTP nodes.",
    ],
    faqs: [
      {
        question: "What can the 176 Flow Builder nodes connect to?",
        answer:
          "Nodes span messaging channels, AI classification, CRM records, Helpdesk & CSAT, Commerce & Billing, Booking actions (create, cancel, send_link), Marketing triggers, Projects, and HTTP webhooks.",
      },
      {
        question: "Can we update a flow without breaking conversations currently in progress?",
        answer:
          "Yes. You can edit drafts on the canvas and publish updated versions cleanly while inspecting live run traces.",
      },
      {
        question: "Can an external app trigger a SwiftChat flow?",
        answer:
          "Yes. Every flow can expose an inbound webhook trigger so orders, signups, or form submissions from external tools start a WhatsApp or multi-channel sequence.",
      },
      {
        question: "What happens if an external HTTP node returns an error?",
        answer:
          "HTTP nodes support error branches so your flow can notify an agent, log an internal note, or fall back to a backup step instead of dropping the customer.",
      },
    ],
    relatedSlugs: ["ai-chatbots", "marketing-broadcasts", "commerce-appointments"],
    ctaTitle: "Automate repetitive intake and follow-ups",
    ctaSubtitle:
      "Open the visual canvas, connect your channels, and ship your first branching workflow without external glue code.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "marketing-broadcasts",
    category: "features",
    navLabel: "Marketing & Broadcasts",
    navDescription: "Targeted campaigns, templates, and delivery tracking.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Marketing & Broadcasts — ${BRAND_NAME}`,
    metaDescription:
      "Run segmented WhatsApp template broadcasts, multi-step drip campaigns, queue-paced delivery, and social publishing from one marketing workspace.",
    eyebrow: "Campaigns & Broadcasts",
    title: "Segmented campaigns built on live CRM data",
    subtitle: `${BRAND_NAME} separates scheduled Campaigns from direct Broadcasts, pairs Meta-approved templates with dynamic CRM segments, and tracks delivery through a dedicated dispatch queue.`,
    heroImage: featureBroadcastImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore pricing",
    secondaryCtaHref: "/pricing",
    metrics: [
      {
        value: "Queue",
        label: "Paced dispatch worker",
        note: "Backed by campaign_dispatch_queue for controlled send throughput",
      },
      {
        value: "Live",
        label: "CRM segment filters",
        note: "Target contacts by deal stage, tags, channel, or custom fields",
      },
      {
        value: "Meta",
        label: "Template approval sync",
        note: "Manage headers, media, variables, and quick-reply buttons",
      },
      {
        value: "Multi",
        label: "Channel reach",
        note: "WhatsApp templates, SMS, Email, plus Reels and social scheduling",
      },
    ],
    capabilitiesTitle: "Campaign planning without CSV exports",
    capabilitiesSubtitle:
      "Build audiences straight from your contact database and track replies in the same inbox your team already watches.",
    capabilities: [
      {
        icon: "megaphone",
        title: "Separate Campaigns and Broadcasts",
        description:
          "Run multi-step marketing campaigns with drip timing alongside one-off broadcast announcements without mixing reporting.",
        bullets: [
          "Dedicated Campaigns and Broadcasts workspaces",
          "Scheduled send windows and timezone awareness",
          "Pause, resume, or cancel queued dispatches",
        ],
      },
      {
        icon: "users",
        title: "Dynamic segments and contact lists",
        description:
          "Combine static import lists with live CRM segments filtered by tags, deal value, last activity, or opt-in consent.",
        bullets: [
          "Automatic opt-out and unsubscribe enforcement",
          "Deduplicated phone numbers before queueing",
          "Preview exact recipient count prior to launch",
        ],
      },
      {
        icon: "file-text",
        title: "Meta WhatsApp template manager",
        description:
          "Author, submit, and sync approved WhatsApp templates supporting image, video, and document headers plus variable fallbacks.",
        bullets: [
          "Real-time template approval status from Meta",
          "Map {{1}}, {{2}} placeholders to CRM fields",
          "Interactive CTA and quick-reply button tracking",
        ],
      },
      {
        icon: "zap",
        title: "Drip sequences and social publishing",
        description:
          "Enroll contacts into multi-day follow-up drips and schedule Facebook Reels, LinkedIn, YouTube, and X posts from one calendar.",
        bullets: [
          "Automated drip enrollment on tag or form trigger",
          "Stop sequence automatically when the contact replies",
          "Facebook Reels upload and multi-network OAuth scheduling",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Delivery, read, and reply attribution",
        description:
          "Monitor queued, sent, delivered, read, failed, and replied metrics with per-recipient error codes from Meta.",
        bullets: [
          "Exact failure reasons for undelivered numbers",
          "Reply conversion tied back to deals and revenue",
          "Exportable campaign performance summaries",
        ],
      },
      {
        icon: "shield-check",
        title: "Consent and compliance controls",
        description:
          "Respect customer opt-out keywords, public unsubscribe links, and GDPR/consent records before every send.",
        bullets: [
          "Hosted `/unsubscribe` preference handling",
          "Consent audit trail per contact",
          "Per-workspace sending rate limits",
        ],
      },
    ],
    workflowTitle: "How a broadcast moves from segment to reply",
    workflowSubtitle: "Every send runs through validation, queue pacing, and inbox attribution.",
    workflowSteps: [
      {
        step: "01",
        title: "Select segment or list",
        description:
          "Choose a saved contact list or build a dynamic CRM filter excluding opted-out contacts.",
      },
      {
        step: "02",
        title: "Bind template and media",
        description:
          "Pick an approved Meta WhatsApp template, attach header media, and map contact variables with default fallbacks.",
      },
      {
        step: "03",
        title: "Dispatch via queue worker",
        description:
          "Schedule or launch now. The dispatch queue paces outbound calls to protect number quality ratings.",
      },
      {
        step: "04",
        title: "Route replies to sales or bots",
        description:
          "Customer responses open in the Unified Inbox tagged with campaign attribution or enter a Flow Builder follow-up.",
      },
    ],
    outcomesTitle: "Measurable gains for growth and lifecycle teams",
    outcomes: [
      "Marketing teams stop exporting spreadsheets between their CRM and broadcast tool.",
      "Sales reps see which campaign triggered an inbound WhatsApp reply right in the thread.",
      "Queue-backed dispatch prevents API burst failures during large product launches.",
      "Drip sequences halt automatically once a lead books a call or replies to a rep.",
      "Consent and unsubscribe records stay synchronized across broadcasts, SMS, and email.",
    ],
    faqs: [
      {
        question: "What is the difference between Campaigns and Broadcasts in SwiftChat?",
        answer:
          "Broadcasts handle direct one-time announcements to a list or segment, while Campaigns support structured multi-step outreach, drip sequences, and conversion tracking.",
      },
      {
        question: "Do we need Meta-approved templates for outbound WhatsApp broadcasts?",
        answer:
          "Yes, when sending via the official WhatsApp Cloud API outside the 24-hour customer service window, Meta requires an approved template—which you can create and sync inside SwiftChat.",
      },
      {
        question: "How does the platform protect against rate limits during big sends?",
        answer:
          "Outbound messages enter `campaign_dispatch_queue` and are processed in paced batches with delivery status callbacks and per-message error logging.",
      },
      {
        question: "Can we schedule social posts alongside messaging campaigns?",
        answer:
          "Yes. You can connect Facebook Reels, LinkedIn, YouTube, and X accounts to plan social posts on the same marketing calendar.",
      },
    ],
    relatedSlugs: ["flow-builder", "crm-sales", "commerce-appointments"],
    ctaTitle: "Send targeted campaigns without leaving your CRM",
    ctaSubtitle:
      "Sync your WhatsApp templates, build a live contact segment, and track every reply in one workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "crm-sales",
    category: "features",
    navLabel: "CRM & Sales",
    navDescription: "Contacts, companies, leads, and deal pipelines in sync.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `CRM & Sales — ${BRAND_NAME}`,
    metaDescription:
      "Link every customer chat to Contacts, Companies, Leads, Kanban Deal pipelines, itemized Quotes, Invoices, and digital vCards inside SwiftChat.",
    eyebrow: "Revenue & Contact Graph",
    title: "A CRM where every deal lives beside the chat",
    subtitle: `${BRAND_NAME} stores Contacts, Companies, Leads, Deals, Quotes, and Invoices in the same database as your inbox so sales reps close deals without copying notes between apps.`,
    heroImage: platformPreviewImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Book a demo",
    secondaryCtaHref: "/#demo",
    metrics: [
      {
        value: "1",
        label: "Shared contact graph",
        note: "Contacts, Companies, Leads, Deals, Quotes, and Invoices stay linked",
      },
      {
        value: "Kanban",
        label: "Custom deal pipelines",
        note: "Drag deals across stages with weighted revenue and probability",
      },
      {
        value: "Web + App",
        label: "Mobile CRM sync",
        note: "View and update contacts, leads, and deals on iOS and Android",
      },
      {
        value: "vCards",
        label: "Digital business cards",
        note: "Shareable /v/$slug profiles that capture leads back into CRM",
      },
    ],
    capabilitiesTitle: "Full pipeline management without a separate CRM license",
    capabilitiesSubtitle:
      "Every conversation opens next to the customer's deal stage, company profile, custom fields, and open quotes.",
    capabilities: [
      {
        icon: "users",
        title: "Unified Contacts, Companies, and Leads",
        description:
          "Deduplicate customers across WhatsApp phone numbers, Instagram handles, and email addresses under one master profile.",
        bullets: [
          "Merge duplicate records without losing chat history",
          "Workspace-custom fields for industry, budget, or SKU",
          "Company hierarchies linking multiple buyers to one account",
        ],
      },
      {
        icon: "trending-up",
        title: "Drag-and-drop Kanban deal pipelines",
        description:
          "Create multiple sales pipelines with custom stages, expected close dates, deal values, and win/loss reason tracking.",
        bullets: [
          "Move deals straight from the inbox side panel",
          "Stage-entry triggers in Flow Builder",
          "Pipeline value and stage conversion breakdown",
        ],
      },
      {
        icon: "file-text",
        title: "Quotes, invoices, and payment links",
        description:
          "Build itemized quotes (`/q/$token`) and invoices linked to deals, send them in WhatsApp or email, and track acceptance.",
        bullets: [
          "Customer-facing quote approval pages",
          "One-click conversion from accepted quote to invoice",
          "Payment collection via Stripe, PayPal, or manual links",
        ],
      },
      {
        icon: "globe",
        title: "Digital vCards for field and sales reps",
        description:
          "Give every team member a branded `/v/$slug` digital business card with WhatsApp direct-chat buttons and VCF download.",
        bullets: [
          "Dynamic tenant accent theming on public cards",
          "Scan counts and click analytics per rep",
          "Direct WhatsApp and booking links embedded",
        ],
      },
      {
        icon: "check-circle",
        title: "Tasks, follow-ups, and activity timeline",
        description:
          "Schedule follow-up tasks on deals or contacts, assign owners, and review every call, note, quote, and message chronologically.",
        bullets: [
          "Overdue task counters on web and mobile dashboards",
          "Auto-created tasks from AI call and thread extraction",
          "Filter activities by rep, team, or outcome",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Sales and revenue reporting",
        description:
          "Measure lead-to-win velocity, rep quota attainment, and pipeline revenue by source channel or campaign.",
        bullets: [
          "Attribution from Meta ads and broadcast campaigns",
          "Won vs. lost deal breakdown by period",
          "Exportable pipeline and contact reports",
        ],
      },
    ],
    workflowTitle: "From first WhatsApp ping to paid invoice",
    workflowSubtitle: "Keep prospecting, quoting, and closing inside a single record.",
    workflowSteps: [
      {
        step: "01",
        title: "Capture lead automatically",
        description:
          "An incoming WhatsApp, Instagram DM, or web widget message creates a Contact and Lead with channel attribution.",
      },
      {
        step: "02",
        title: "Qualify and open a Deal",
        description:
          "Flow Builder or an agent updates custom fields, links the Company, and places the Deal on the Kanban pipeline.",
      },
      {
        step: "03",
        title: "Send quote in chat",
        description:
          "Generate an itemized quote link and send it right in the active thread so the buyer reviews and approves from their phone.",
      },
      {
        step: "04",
        title: "Invoice and mark won",
        description:
          "Convert the approved quote into an invoice, collect payment via Stripe or PayPal, and log closed-won revenue.",
      },
    ],
    outcomesTitle: "Why sales teams consolidate CRM and messaging",
    outcomes: [
      "Sales reps never lose deal context because chat transcripts live on the Deal record.",
      "Managers forecast pipeline revenue accurately with real-time stage updates from web and mobile.",
      "Buyers approve itemized quotes and pay invoices in two taps from WhatsApp.",
      "Duplicate contacts from multiple channels merge into one clean customer timeline.",
      "AI call summaries automatically log next-step tasks after discovery calls.",
    ],
    faqs: [
      {
        question: "Can we import existing contacts and deals into SwiftChat CRM?",
        answer:
          "Yes. You can import contacts via CSV, connect Google Contacts, or sync existing CRM records through the REST API and webhooks.",
      },
      {
        question: "Are Quotes and Invoices viewable without customer login?",
        answer:
          "Yes. Shared quote (`/q/$token`) and payment (`/pay/$token`) pages use scoped secure tokens so buyers can inspect line items, approve, and pay without creating an account.",
      },
      {
        question: "Can sales reps use the CRM from their phones?",
        answer:
          "Yes. The SwiftChat native mobile app syncs workspace-scoped Contacts, Companies, Leads, Deals, Quotes, Invoices, and Tasks with the web app.",
      },
      {
        question: "Can we restrict reps to viewing only their own leads and deals?",
        answer:
          "Yes. Role-based permissions let admins scope CRM read, create, update, and export rights by role and record ownership.",
      },
    ],
    relatedSlugs: ["unified-inbox", "commerce-appointments", "marketing-broadcasts"],
    ctaTitle: "Connect your sales pipeline directly to customer chats",
    ctaSubtitle:
      "Replace disconnected spreadsheets and third-party CRMs with one workspace for messaging, deals, and invoices.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "helpdesk-ticketing",
    category: "features",
    navLabel: "Helpdesk & Ticketing",
    navDescription: "SLAs, priority queues, escalations, and CSAT tracking.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Helpdesk & Ticketing — ${BRAND_NAME}`,
    metaDescription:
      "Run structured support queues with conversation-linked tickets, SLA breach timers, escalation rules, macros, and CSAT scorecards in SwiftChat.",
    eyebrow: "Support Operations",
    title: "Structured SLAs on top of fast messaging",
    subtitle: `${BRAND_NAME} turns chat and email threads into trackable tickets with priority queues, SLA deadlines, escalation paths, and automated CSAT collection.`,
    heroImage: featureHelpdeskImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Book a demo",
    secondaryCtaHref: "/#demo",
    metrics: [
      {
        value: "SLA",
        label: "First-response & resolution timers",
        note: "Track countdowns and breach alerts by priority tier",
      },
      {
        value: "CSAT",
        label: "Automated post-close surveys",
        note: "Measure customer satisfaction per agent and department",
      },
      {
        value: "1-click",
        label: "Macros and quick replies",
        note: "Standardize replies, tags, status changes, and reassignments",
      },
      {
        value: "24/7",
        label: "Escalation workflows",
        note: "Route urgent or breached tickets automatically in Flow Builder",
      },
    ],
    capabilitiesTitle: "Built for support leads who measure response quality",
    capabilitiesSubtitle:
      "Keep the speed of WhatsApp and live chat while enforcing ticket accountability and SLA reporting.",
    capabilities: [
      {
        icon: "life-buoy",
        title: "Tickets linked to live threads",
        description:
          "Open one or multiple tracked tickets from any conversation without splitting the customer's chat history.",
        bullets: [
          "Priority levels (Low, Normal, High, Urgent)",
          "Ticket status transitions (Open, Pending, Escalated, Resolved)",
          "Parent-conversation visibility for every support rep",
        ],
      },
      {
        icon: "clock",
        title: "SLA policies and breach warnings",
        description:
          "Define first-response and resolution targets by priority or channel and highlight tickets approaching breach.",
        bullets: [
          "Business-hours calendar support for SLA clocks",
          "Visual breach badges inside queue views",
          "Automated supervisor alerts before a target expires",
        ],
      },
      {
        icon: "zap",
        title: "Escalation rules and macros",
        description:
          "Reassign stalled tickets to tier-two specialists automatically or apply multi-action macros with one click.",
        bullets: [
          "Macros combine reply text, status, priority, and tags",
          "Flow Builder triggers for ticket creation and escalation",
          "Internal audit trail of every status and owner change",
        ],
      },
      {
        icon: "check-circle",
        title: "CSAT surveys and ratings",
        description:
          "Send automated satisfaction prompts after ticket resolution and tie ratings back to the handling agent and category.",
        bullets: [
          "In-chat rating buttons on WhatsApp, Web Chat, and Email",
          "Follow-up workflows triggered automatically on low scores",
          "Agent and department CSAT trends over time",
        ],
      },
      {
        icon: "layers",
        title: "Department queues and skill routing",
        description:
          "Separate billing, onboarding, and technical support into distinct queues with dedicated agents and canned answers.",
        bullets: [
          "Round-robin or manual queue claiming",
          "Workload visibility across online agents",
          "Cross-department handoffs with private context",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Helpdesk and agent scorecards",
        description:
          "Track ticket backlog, median first-response time, resolution time, SLA compliance rate, and agent throughput.",
        bullets: [
          "Filter metrics by channel, department, and priority",
          "Spot peak ticket hours for shift planning",
          "Export reports for leadership reviews",
        ],
      },
    ],
    workflowTitle: "How support tickets stay inside SLA targets",
    workflowSubtitle: "Combine real-time messaging speed with predictable escalation paths.",
    workflowSteps: [
      {
        step: "01",
        title: "Ticket opens with SLA clock",
        description:
          "An incoming support issue creates a ticket with priority, department queue, and first-response deadline attached.",
      },
      {
        step: "02",
        title: "Agent works with macros and notes",
        description:
          "The assigned rep applies a macro, checks customer orders or CRM notes, and loops in tier-two via internal mentions.",
      },
      {
        step: "03",
        title: "Breach rules escalate if stalled",
        description:
          "If a ticket nears its SLA limit without reply, automation notifies the team lead and reassigns priority.",
      },
      {
        step: "04",
        title: "Resolve and capture CSAT",
        description:
          "Closing the ticket stops the resolution timer, sends a short CSAT check to the customer, and updates agent scorecards.",
      },
    ],
    outcomesTitle: "What support managers see after consolidating helpdesk",
    outcomes: [
      "Zero lost customer issues across WhatsApp, email, and social channels.",
      "Consistent first-response and resolution times enforced by live SLA countdowns.",
      "Faster onboarding for support hires using shared macros and KB-backed AI drafts.",
      "Clear visibility into recurring product bugs via ticket tags and CSAT breakdowns.",
      "Direct escalation between frontline chat agents and engineering or billing teams.",
    ],
    faqs: [
      {
        question: "Do customers receive confusing ticket numbers in WhatsApp?",
        answer:
          "Only if you choose to include them. Customers experience a normal chat conversation while your team tracks ticket IDs, priorities, and SLAs internally.",
      },
      {
        question: "Can SLA timers pause while waiting on a customer reply?",
        answer:
          "Yes. Moving a ticket to Pending pauses active agent-response clocks and resumes tracking as soon as the customer responds.",
      },
      {
        question: "How are CSAT scores collected?",
        answer:
          "When a ticket or conversation resolves, Flow Builder or helpdesk rules send a quick rating prompt directly in the channel the customer used.",
      },
      {
        question: "Can we auto-create tickets from specific WhatsApp keywords or forms?",
        answer:
          "Yes. Flow Builder includes Helpdesk & CSAT nodes that open, tag, prioritize, and assign tickets automatically.",
      },
    ],
    relatedSlugs: ["unified-inbox", "flow-builder", "ai-chatbots"],
    ctaTitle: "Bring SLA discipline to every messaging channel",
    ctaSubtitle: "Configure your queues, priority rules, and CSAT surveys inside one workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "commerce-appointments",
    category: "features",
    navLabel: "Commerce & Appointments",
    navDescription: "In-chat catalogs, bookings, Stripe checkout, and calendar sync.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Commerce & Appointments — ${BRAND_NAME}`,
    metaDescription:
      "Sell through in-chat WhatsApp catalogs, accept paid appointment bookings with Stripe checkout, sync Google Calendar, and send localized confirmations.",
    eyebrow: "Commerce & Scheduling",
    title: "Sell products and book paid appointments in chat",
    subtitle: `${BRAND_NAME} combines WhatsApp product catalogs, order management, public booking pages, pre- or post-booking Stripe checkout, and Google Calendar sync in one workflow.`,
    heroImage: stepperEcommerceImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "See pricing",
    secondaryCtaHref: "/pricing",
    metrics: [
      {
        value: "Stripe",
        label: "Paid appointment checkout",
        note: "Collect booking fees before or after slot confirmation",
      },
      {
        value: "2-way",
        label: "Google Calendar sync",
        note: "Prevent double-bookings across staff calendars",
      },
      {
        value: "Locale",
        label: "Translated notifications",
        note: "Booking confirmations send in the recipient's language",
      },
      {
        value: "Catalog",
        label: "In-chat order flows",
        note: "Browse items, capture carts, and confirm orders inside WhatsApp",
      },
    ],
    capabilitiesTitle: "Turn conversations into confirmed orders and slots",
    capabilitiesSubtitle:
      "Customers browse products, pick open appointment times, and pay without leaving mobile.",
    capabilities: [
      {
        icon: "shopping-cart",
        title: "WhatsApp product catalogs and orders",
        description:
          "Sync store items into WhatsApp Commerce flows so customers browse SKUs, ask questions, and place orders inside chat.",
        bullets: [
          "Catalog item previews inside active conversations",
          "Abandoned-cart reminders via Flow Builder",
          "Order records tied to Contacts and Invoices",
        ],
      },
      {
        icon: "calendar-clock",
        title: "Self-serve booking pages and slot rules",
        description:
          "Publish hosted `/book/$slug` and multi-service `/book/p/$pageSlug` scheduling pages with staff availability and buffer times.",
        bullets: [
          "Timezone detection and custom slot durations",
          "Customer self-service reschedule/cancel via `/book/manage/$token`",
          "Direct booking links sent from Flow Builder (`send_link`)",
        ],
      },
      {
        icon: "lock",
        title: "Pre- and post-booking Stripe checkout",
        description:
          "Require payment upfront to lock a slot or trigger a Stripe checkout link after consultation approval.",
        bullets: [
          "Hosted Stripe checkout and `/pay/$token` links",
          "Automatic booking confirmation on payment webhook",
          "Payment status visible inside the appointment drawer",
        ],
      },
      {
        icon: "globe",
        title: "Google Calendar sync and meeting links",
        description:
          "Read busy slots from Google Calendar, write confirmed appointments back, and attach video call links automatically.",
        bullets: [
          "Real-time conflict checks across connected staff",
          "Instant video room links included in calendar invites",
          "Automatic updates when an appointment is rescheduled",
        ],
      },
      {
        icon: "messages-square",
        title: "Localized confirmations and reminders",
        description:
          "Deliver booking confirmations, reschedule updates, and timed reminders in each customer's preferred language.",
        bullets: [
          "WhatsApp template and email reminder schedules",
          "Per-recipient locale resolution on booking emails and messages",
          "One-click confirm or reschedule actions",
        ],
      },
      {
        icon: "workflow",
        title: "Automated booking actions in flows",
        description:
          "Let chatbots create bookings, cancel appointments, or send scheduling links mid-conversation based on customer replies.",
        bullets: [
          "Flow Builder `create`, `cancel`, and `send_link` booking nodes",
          "Sync booked leads straight into CRM pipeline stages",
          "Post-visit feedback and repeat-booking nudges",
        ],
      },
    ],
    workflowTitle: "How a customer books or orders without friction",
    workflowSubtitle: "Connect availability, checkout, and follow-up reminders automatically.",
    workflowSteps: [
      {
        step: "01",
        title: "Customer browses or picks a slot",
        description:
          "A buyer opens a WhatsApp catalog message or taps a booking link sent by an agent or Flow Builder.",
      },
      {
        step: "02",
        title: "Complete checkout if required",
        description:
          "For paid consultations or orders, Stripe checkout confirms payment and updates the record automatically.",
      },
      {
        step: "03",
        title: "Sync calendars and meeting link",
        description:
          "The confirmed slot writes to Google Calendar, attaches a meeting URL, and logs on the customer's CRM timeline.",
      },
      {
        step: "04",
        title: "Send localized reminders",
        description:
          "Automated reminders arrive in the customer's language before the appointment, cutting no-shows.",
      },
    ],
    outcomesTitle: "Operational results for service and retail teams",
    outcomes: [
      "Clinics, salons, and consultants eliminate back-and-forth scheduling chats.",
      "Pre-booking Stripe payment reduces last-minute no-shows on high-demand time slots.",
      "Sales and support reps create or cancel appointments without opening a separate calendar app.",
      "International customers receive confirmations and reminders in their own language.",
      "Every order and appointment ties back to the customer's CRM profile and lifetime spend.",
    ],
    faqs: [
      {
        question: "Can we require payment before a booking is confirmed?",
        answer:
          "Yes. Appointments support both free reservations and paid Stripe checkout (pre-booking or post-booking) before locking the calendar slot.",
      },
      {
        question: "How do customers reschedule or cancel an appointment?",
        answer:
          "Every confirmation includes a secure `/book/manage/$token` link so customers can reschedule within your policy window or cancel without calling support.",
      },
      {
        question: "Does it prevent double-bookings with personal Google Calendar events?",
        answer:
          "Yes. When Google Calendar is connected, SwiftChat reads busy intervals before displaying available time slots and writes confirmed bookings back.",
      },
      {
        question: "Can chatbots book appointments inside WhatsApp?",
        answer:
          "Yes. Flow Builder includes native Booking action nodes (`create`, `cancel`, and `send_link`) for automated scheduling in chat.",
      },
    ],
    relatedSlugs: ["crm-sales", "flow-builder", "marketplace-apis"],
    ctaTitle: "Connect catalogs, calendars, and payments in one flow",
    ctaSubtitle:
      "Launch your booking page or WhatsApp product catalog and confirm paid sessions automatically.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "marketplace-apis",
    category: "features",
    navLabel: "Marketplace & APIs",
    navDescription: "Plugins, webhooks, OAuth apps, and custom integrations.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Marketplace & APIs — ${BRAND_NAME}`,
    metaDescription:
      "Extend SwiftChat with the Plugin Marketplace, Stripe/PayPal/Manual payment plugins, Google Workspace connectors, scoped API keys, OAuth apps, and signed webhooks.",
    eyebrow: "Extensibility & Developer Platform",
    title: "Plugins, Google connectors, and APIs under your control",
    subtitle: `${BRAND_NAME} ships a built-in Plugin Marketplace, public /store catalog, Google Calendar/Drive/Contacts integrations, scoped API keys, OAuth apps, and signed webhooks.`,
    heroImage: featureAutomationsImg,
    primaryCtaLabel: "Browse plugin store",
    primaryCtaHref: "/store",
    secondaryCtaLabel: "Start free trial",
    secondaryCtaHref: "/auth?mode=sign-up",
    metrics: [
      {
        value: "10",
        label: "Built-in v1.0.0 plugins",
        note: "Ready to install from the Marketplace with plan-aware gating",
      },
      {
        value: "4",
        label: "Payment checkout modes",
        note: "Stripe, PayPal, Manual approval, and custom payment links",
      },
      {
        value: "20 / 16",
        label: "RBAC modules & permissions",
        note: "Enforced via database Row Level Security across workspaces",
      },
      {
        value: "HMAC",
        label: "Signed webhooks & OAuth",
        note: "Scoped API keys, OAuth clients, and verified event payloads",
      },
    ],
    capabilitiesTitle: "Extend the platform without modifying core code",
    capabilitiesSubtitle:
      "Install verified plugins from the store, connect Google services, or build custom ERP syncs via API.",
    capabilities: [
      {
        icon: "plug",
        title: "Public /store and Plugin Marketplace",
        description:
          "Browse, install, and manage workspace plugins from the in-app Marketplace or public `/store` directory with versioned releases.",
        bullets: [
          "10 built-in v1.0.0 plugins out of the box",
          "Stripe, PayPal, Manual, and custom plugin checkout",
          "Optional plan-based module and plugin gating",
        ],
      },
      {
        icon: "globe",
        title: "Google Calendar, Drive, and Contacts",
        description:
          "Connect Google Workspace accounts per workspace to sync contacts, attach Drive files, and coordinate booking availability.",
        bullets: [
          "Two-way Google Calendar slot syncing",
          "Google Contacts import and synchronization",
          "Google Drive asset picking and backup support",
        ],
      },
      {
        icon: "webhook",
        title: "Signed outbound and inbound webhooks",
        description:
          "Subscribe external backends to message, lead, deal, ticket, and booking events with verifiable signatures and delivery logs.",
        bullets: [
          "Compatible with SwiftChat and legacy X-WACRM headers",
          "Per-event subscription filtering",
          "Manual test runner and failure inspection",
        ],
      },
      {
        icon: "lock",
        title: "Scoped API keys and OAuth 2.0 apps",
        description:
          "Issue workspace-scoped API tokens or register OAuth applications for partner tools and internal portals.",
        bullets: [
          "Fine-grained read/write scopes per key",
          "Instant key rotation and revocation",
          "Workspace isolation verified on every request",
        ],
      },
      {
        icon: "shield-check",
        title: "Data Protection, backups, and self-hosting",
        description:
          "Run automated workspace backups, audit logs, and role-based permissions on managed cloud or your own infrastructure.",
        bullets: [
          "Backup and restore console under Data Protection",
          "Trusted device checks and full audit history",
          "Custom domain and per-tenant white-label branding",
        ],
      },
      {
        icon: "database",
        title: "Developer Portal and Run Console",
        description:
          "Test integration actions, inspect webhook payloads, and review endpoint schemas from the built-in Developer Portal.",
        bullets: [
          "Interactive Run dialog for installed integrations",
          "Live request/response logging",
          "SDK-friendly REST endpoints for external automation",
        ],
      },
    ],
    workflowTitle: "How teams extend SwiftChat in production",
    workflowSubtitle: "Start with built-in plugins and add custom API syncs as systems grow.",
    workflowSteps: [
      {
        step: "01",
        title: "Install plugins from Marketplace",
        description:
          "Enable built-in connectors or purchase verified plugins through Stripe, PayPal, or Manual checkout in `/store`.",
      },
      {
        step: "02",
        title: "Connect OAuth and payment gateways",
        description:
          "Authorize Google Calendar/Drive/Contacts and configure workspace API credentials from API Configurations.",
      },
      {
        step: "03",
        title: "Issue scoped keys and webhooks",
        description:
          "Generate API keys and subscribe ERP, billing, or warehouse endpoints to signed workspace events.",
      },
      {
        step: "04",
        title: "Monitor logs and permissions",
        description:
          "Audit webhook deliveries, review Data Protection backups, and enforce RBAC across every team member.",
      },
    ],
    outcomesTitle: "Why technical teams ship faster on SwiftChat",
    outcomes: [
      "Agencies and SaaS operators monetize or bundle plugins with built-in Stripe/PayPal/Manual billing.",
      "Developers integrate internal ERPs using documented REST endpoints and signed webhooks.",
      "Security teams enforce 20-module RBAC and database Row Level Security without custom middleware.",
      "Ops teams back up and restore workspace data cleanly from the Data Protection console.",
      "Google Calendar, Drive, and Contacts work out of the box without third-party automation fees.",
    ],
    faqs: [
      {
        question: "Can workspace admins install plugins directly without developer help?",
        answer:
          "Yes. Built-in and marketplace plugins install in a few clicks inside Marketplace → Plugins, with automatic license issuance after checkout.",
      },
      {
        question: "Which payment methods does the Plugin Marketplace support?",
        answer:
          "Marketplace listings support free installs, Stripe, PayPal, manual invoice approval, and custom payment link flows.",
      },
      {
        question: "How are outbound webhooks secured?",
        answer:
          "Outbound webhooks include HMAC signatures so receiving servers can verify authenticity before processing customer or order events.",
      },
      {
        question: "Can we self-host SwiftChat and keep full API and webhook access?",
        answer:
          "Yes. Self-hosted deployments include the full Developer Portal, scoped API keys, OAuth apps, Marketplace engine, and Data Protection tools.",
      },
    ],
    relatedSlugs: ["flow-builder", "commerce-appointments", "crm-sales"],
    ctaTitle: "Connect your stack or build your own extensions",
    ctaSubtitle:
      "Explore ready-to-install plugins in the store or create a workspace to generate API keys and webhooks.",
    ctaButtonLabel: "Browse plugin store",
    ctaButtonHref: "/store",
  },
];

export const FEATURES_PAGES_BY_SLUG: Record<string, MarketingPageDefinition> = Object.fromEntries(
  FEATURES_PAGES.map((page) => [page.slug, page]),
);

export const FEATURE_ICON_BY_SLUG: Record<string, MarketingIconKey> = Object.fromEntries(
  FEATURES_PAGES.map((page) => [page.slug, page.capabilities[0]?.icon ?? "sparkles"]),
);

import featureAnalyticsImg from "@/assets/marketing/feature-analytics-new.png";
import featureAutomationsImg from "@/assets/marketing/feature-automations-new.png";
import featureSharedInboxImg from "@/assets/marketing/feature-shared-inbox.png";
import platformPreviewImg from "@/assets/marketing/platform-preview.jpg";
import platformStackImg from "@/assets/marketing/platform-stack-illustration.png";
import stepperFlowImg from "@/assets/marketing/stepper-flow.jpg";
import { BRAND_NAME } from "@/lib/branding/brand";
import type { MarketingIconKey, MarketingPageDefinition } from "./types";

export const PRODUCT_PAGES: MarketingPageDefinition[] = [
  {
    slug: "omnichannel-inbox",
    category: "product",
    navLabel: "Omnichannel Inbox",
    navDescription: "16+ messaging and social channels in sync.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Omnichannel Inbox — ${BRAND_NAME}`,
    metaDescription:
      "Route WhatsApp Cloud API, WhatsApp QR, Instagram DM, Messenger, Telegram, Viber, LINE, WeChat, TikTok DM, SMS, Email, and Web Chat into one team queue.",
    eyebrow: "Product — Omnichannel Inbox",
    title: "Sixteen messaging channels on one contact timeline",
    subtitle: `${BRAND_NAME} ingests conversations from WhatsApp Cloud API, the QR session worker, social DMs, SMS, IMAP/SMTP Email, and Web Chat into a single shared queue with agent assignment and collision guards.`,
    heroImage: featureSharedInboxImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Inbox features",
    secondaryCtaHref: "/features/unified-inbox",
    metrics: [
      {
        value: "16+",
        label: "Supported channels",
        note: "WhatsApp Cloud API, QR worker, social apps, SMS, Email, and Web Chat",
      },
      {
        value: "4,096",
        label: "WhatsApp split limit",
        note: "Outbound messages over 4,096 chars split cleanly on word boundaries",
      },
      {
        value: "2 modes",
        label: "WhatsApp transport",
        note: "Official Meta Cloud API alongside multi-device QR sessions",
      },
      {
        value: "Real-time",
        label: "Web and mobile sync",
        note: "Unread counts and assignments stay synchronized across desktop and mobile",
      },
    ],
    capabilitiesTitle: "How the shared inbox handles multi-channel traffic",
    capabilitiesSubtitle:
      "Every incoming message resolves to a unified contact record, applies workspace routing, and keeps private team context separated from customer replies.",
    capabilities: [
      {
        icon: "messages-square",
        title: "WhatsApp Cloud API and QR worker",
        description:
          "Run official Meta Business numbers for template dispatches alongside QR-paired numbers inside the same queue.",
        bullets: [
          "Automatic WhatsApp formatting and 4,096-character message splitting",
          "Coexistence status detection and Business Profile diagnostics",
          "Per-number routing and agent assignment rules",
        ],
      },
      {
        icon: "globe",
        title: "Social DMs, email, SMS, and web chat",
        description:
          "Capture Instagram story replies, Messenger threads, Telegram, Viber, LINE, WeChat, TikTok DM, SMS, Email, and live web chat in one list.",
        bullets: [
          "Instagram comment-to-DM and story mention triggers",
          "IMAP/SMTP email threading with CC, BCC, and attachments",
          "Embeddable Web Widget with pre-chat capture",
        ],
      },
      {
        icon: "users",
        title: "Collision checks, snooze, and private notes",
        description:
          "Prevent duplicate agent replies with active-viewer indicators, schedule follow-ups via snooze, and coordinate via internal-only notes.",
        bullets: [
          "Live presence markers when teammates view a thread",
          "Internal @mention notes never transmitted to external channels",
          "Filter queues by unassigned, mine, snoozed, or SLA status",
        ],
      },
      {
        icon: "zap",
        title: "Composer shortcuts and voice tools",
        description:
          "Reply faster using slash quick replies with contact variables, in-browser voice notes, and live speech-to-text dictation.",
        bullets: [
          "Shared quick-reply library with dynamic variable fill",
          "Audio clip recording and inline playback",
          "Live speech dictation directly into the message box",
        ],
      },
      {
        icon: "clock",
        title: "Browser audio and video calls with translation",
        description:
          "Start shareable audio or video call rooms from a chat thread with live speech translation and post-call summary extraction.",
        bullets: [
          "One-click call room links sent in the active chat",
          "Live translated transcript overlay during calls",
          "Automatic follow-up tasks and notes after hangup",
        ],
      },
      {
        icon: "lock",
        title: "Department and role queue boundaries",
        description:
          "Restrict inbox visibility by department, assigned owner, and workspace role permissions enforced at the database layer.",
        bullets: [
          "Separate queues for support, billing, and sales teams",
          "Export and delete controls gated by RBAC permissions",
          "Isolated channel credentials per workspace",
        ],
      },
    ],
    workflowTitle: "How an inbound thread moves from webhook to close",
    workflowSubtitle:
      "Each stage keeps channel metadata, CRM records, and SLA clocks synchronized.",
    workflowSteps: [
      {
        step: "01",
        title: "Inbound payload hits channel webhook",
        description:
          "Messages from Meta Cloud API, the QR worker, social APIs, SMS, or IMAP normalize into one conversation schema.",
      },
      {
        step: "02",
        title: "Contact matching and queue assignment",
        description:
          "The platform matches phone numbers, handles, or emails to the CRM contact graph and routes the thread to an agent or bot.",
      },
      {
        step: "03",
        title: "Agent or AI drafts the response",
        description:
          "Responders use quick replies, AI Reply Assistant tone presets, internal notes, or translated calls without leaving the thread.",
      },
      {
        step: "04",
        title: "Resolution updates SLA and mobile state",
        description:
          "Closing the thread stops active SLA timers, triggers optional CSAT prompts, and clears unread badges on web and mobile.",
      },
    ],
    outcomesTitle: "Operational results across support and sales queues",
    outcomes: [
      "Agents work one queue instead of polling WhatsApp Web, Gmail, and Meta Business Suite separately.",
      "Two reps never send conflicting replies to the same customer thanks to live thread presence.",
      "Supervisors filter breached SLAs and unassigned threads without exporting spreadsheets.",
      "Field reps reply from Android or iOS with workspace-scoped unread counts and quick actions.",
      "Every chat stays attached to the contact's deals, tickets, orders, and quotes.",
    ],
    faqs: [
      {
        question: "Can one workspace connect multiple WhatsApp numbers?",
        answer:
          "Yes. You can connect multiple Meta Cloud API numbers and QR-paired sessions in the same workspace and route or filter each channel independently.",
      },
      {
        question: "How are mobile inbox unread badges calculated?",
        answer:
          "Both web and mobile apps count active conversations with unread customer messages in the active workspace and update via realtime subscriptions.",
      },
      {
        question: "Do internal notes ever leave the workspace?",
        answer:
          "No. Internal notes are stored as workspace-only thread entries and are filtered out of every outbound channel adapter.",
      },
      {
        question: "What happens if an agent enters a message longer than WhatsApp allows?",
        answer:
          "SwiftChat splits outbound text over 4,096 characters into ordered chunks on word boundaries so long answers deliver intact.",
      },
    ],
    relatedSlugs: ["workflow-automation", "crm-pipeline", "multi-tenant-workspaces"],
    ctaTitle: "Consolidate 16+ channels into one team inbox",
    ctaSubtitle:
      "Connect your WhatsApp number, social DMs, or web chat widget and manage every thread from one workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "workflow-automation",
    category: "product",
    navLabel: "Workflow Automation",
    navDescription: "Visual bots, smart triggers, and handoffs.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Workflow Automation — ${BRAND_NAME}`,
    metaDescription:
      "Build multi-channel journeys with 176 Flow Builder nodes, Knowledge Base AI chatbots, mid-thread human handoffs, booking/CRM actions, and run trace logs.",
    eyebrow: "Product — Workflow Automation",
    title: "Visual flows, AI routing, and clean human handoffs",
    subtitle: `${BRAND_NAME} pairs a 176-node Flow Builder with Knowledge Base AI chatbots so routine intake, qualification, bookings, and ticket creation run automatically before escalating to an agent.`,
    heroImage: stepperFlowImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Flow Builder",
    secondaryCtaHref: "/features/flow-builder",
    metrics: [
      {
        value: "176",
        label: "Flow Builder nodes",
        note: "Covers messaging, CRM, Helpdesk, Commerce, Booking, Projects, and HTTP",
      },
      {
        value: "4",
        label: "AI providers for bots",
        note: "Route chatbot turns through Gemini, OpenAI, Anthropic, or Groq",
      },
      {
        value: "3",
        label: "Native booking actions",
        note: "Create, cancel, or send scheduling links mid-conversation",
      },
      {
        value: "Trace",
        label: "Per-node execution logs",
        note: "Inspect payload snapshots, branch decisions, and HTTP errors",
      },
    ],
    capabilitiesTitle: "Automation wired directly to your database modules",
    capabilitiesSubtitle:
      "Flows read and write contacts, deals, tickets, appointments, and outbound webhooks without external glue middleware.",
    capabilities: [
      {
        icon: "git-branch",
        title: "176-node visual Flow Builder",
        description:
          "Connect inbound triggers, message prompts, delays, business-hours branches, and module actions on one drag-and-drop canvas.",
        bullets: [
          "Triggers for keywords, first contact, forms, bookings, and webhooks",
          "Input validators for phone, email, numbers, and dates",
          "Loop limits and timeout fallback paths",
        ],
      },
      {
        icon: "bot",
        title: "Knowledge-grounded AI chatbots",
        description:
          "Answer customer questions from uploaded PDFs, help articles, and product docs using vector embeddings before falling back to staff.",
        bullets: [
          "Selectable Gemini, OpenAI, Anthropic, or Groq models",
          "Confidence and intent thresholds for safe escalation",
          "Automatic audio and voice-note transcription",
        ],
      },
      {
        icon: "users",
        title: "Mid-thread human handoff",
        description:
          "Pause bot execution the moment a customer requests a specialist, an agent replies, or sentiment rules fire.",
        bullets: [
          "Auto-written internal summary note for the receiving agent",
          "Department and skill-queue assignment on escalation",
          "Business-hours vs. after-hours bot scheduling",
        ],
      },
      {
        icon: "calendar-clock",
        title: "Booking, Commerce, and Helpdesk actions",
        description:
          "Execute native actions inside the thread: send booking links, create appointments, generate payment links, or open SLA tickets.",
        bullets: [
          "Booking nodes: create, cancel, and send_link",
          "Upsert Contacts, Leads, Deals, and `pm_tasks` items",
          "Open prioritized tickets and dispatch CSAT surveys",
        ],
      },
      {
        icon: "megaphone",
        title: "Scheduled drip sequences",
        description:
          "Enroll leads into timed multi-step follow-up sequences that automatically halt as soon as the recipient replies or converts.",
        bullets: [
          "Tag, segment, and deal-stage enrollment triggers",
          "Queue-paced WhatsApp template dispatches",
          "Automatic exit on customer reply or booking confirmation",
        ],
      },
      {
        icon: "webhook",
        title: "Signed HTTP requests and execution inspector",
        description:
          "Exchange JSON data with external ERPs or billing services and debug every live or test run step by step.",
        bullets: [
          "Inbound HMAC-verified webhook entrypoints",
          "Custom headers and error branches on outbound HTTP calls",
          "Node-by-node payload and timing logs",
        ],
      },
    ],
    workflowTitle: "How an automated conversation escalates cleanly",
    workflowSubtitle:
      "Bots handle predictable intake while agents keep full control over exceptions.",
    workflowSteps: [
      {
        step: "01",
        title: "Trigger fires on inbound event",
        description:
          "A new WhatsApp message, Meta ad click, web form, or signed webhook starts the matching published flow.",
      },
      {
        step: "02",
        title: "Flow qualifies and updates CRM",
        description:
          "Interactive prompts or Knowledge Base AI nodes gather requirements and write custom fields onto the Contact or Deal.",
      },
      {
        step: "03",
        title: "Automated action executes",
        description:
          "The flow sends a booking link, confirms an appointment, opens a support ticket, or calls an external REST endpoint.",
      },
      {
        step: "04",
        title: "Handoff transfers full context",
        description:
          "When human judgment is needed, the bot pauses, posts an internal summary note, and routes the thread to the right queue.",
      },
    ],
    outcomesTitle: "What teams automate first in production",
    outcomes: [
      "After-hours WhatsApp inquiries receive grounded answers and scheduling links in seconds.",
      "Inbound sales leads are tagged, scored, and added to Kanban deal stages before an agent opens the chat.",
      "Support requests gather order IDs and screenshots upfront, then open a prioritized ticket.",
      "Post-resolution CSAT prompts collect ratings without manual follow-up from agents.",
      "Engineers inspect exact node payloads in the run log when an external webhook changes.",
    ],
    faqs: [
      {
        question: "Can Flow Builder and AI chatbots work in the same conversation?",
        answer:
          "Yes. Flows can invoke AI classification or Knowledge Base answer nodes at specific steps and fall back to structured buttons or human agents when needed.",
      },
      {
        question: "What happens when a human agent replies during an active bot flow?",
        answer:
          "Human takeover rules pause the bot automatically so the customer never receives overlapping automated and agent replies.",
      },
      {
        question: "Do we need Zapier or Make to create CRM deals or tickets from a bot?",
        answer:
          "No. Flow Builder includes native nodes for Contacts, Leads, Deals, Tickets, CSAT, Bookings, Commerce, and Projects directly inside SwiftChat.",
      },
      {
        question: "How do we troubleshoot a flow step that calls an external API?",
        answer:
          "Every run records node-level status, evaluated branch conditions, request/response payloads, and error branches in the step-by-step run inspector.",
      },
    ],
    relatedSlugs: ["omnichannel-inbox", "platform-ecosystem", "crm-pipeline"],
    ctaTitle: "Automate intake, bookings, and routing in one canvas",
    ctaSubtitle:
      "Draft your first workflow with native CRM, booking, and AI nodes and test every branch in the run inspector.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "crm-pipeline",
    category: "product",
    navLabel: "CRM & Pipeline",
    navDescription: "Contacts, deals, and revenue visibility.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `CRM & Pipeline — ${BRAND_NAME}`,
    metaDescription:
      "Manage Contacts, Companies, Leads, Kanban Deal pipelines, itemized Quotes, Invoices, digital vCards, and revenue reporting beside every chat thread.",
    eyebrow: "Product — CRM & Pipeline",
    title: "Contacts, deals, quotes, and invoices in the chat database",
    subtitle: `${BRAND_NAME} links every incoming conversation to Contacts, Companies, Leads, Deals, Quotes, and Invoices so reps update pipelines and collect payments without switching tools.`,
    heroImage: platformPreviewImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore CRM & Sales",
    secondaryCtaHref: "/features/crm-sales",
    metrics: [
      {
        value: "6",
        label: "Linked CRM objects",
        note: "Contacts, Companies, Leads, Deals, Quotes, and Invoices in one graph",
      },
      {
        value: "Kanban",
        label: "Multi-stage deal boards",
        note: "Drag deals between stages with value and close-date tracking",
      },
      {
        value: "Web + App",
        label: "Mobile CRM access",
        note: "Workspace-scoped CRM lists and quick actions on iOS and Android",
      },
      {
        value: "Public URLs",
        label: "Tokenized quotes & vCards",
        note: "Shareable /q/$token quotes, /pay/$token links, and /v/$slug vCards",
      },
    ],
    capabilitiesTitle: "Pipeline visibility built directly beside the inbox",
    capabilitiesSubtitle:
      "Sales teams move deals forward from the conversation sidebar while managers track forecast revenue in real time.",
    capabilities: [
      {
        icon: "users",
        title: "Contact graph across channels",
        description:
          "Merge phone numbers, Instagram handles, and email addresses under one Contact linked to its parent Company and active Leads.",
        bullets: [
          "Deduplication and profile merge without losing messages",
          "Workspace-custom fields for budget, territory, or SKU",
          "Account-level views showing every buyer at a Company",
        ],
      },
      {
        icon: "trending-up",
        title: "Drag-and-drop Kanban pipelines",
        description:
          "Track deals across custom pipeline stages with weighted revenue totals, expected close dates, and win/loss reasons.",
        bullets: [
          "Create and update deals straight from the inbox side panel",
          "Trigger Flow Builder follow-ups on stage changes",
          "Filter boards by owner, source channel, or close window",
        ],
      },
      {
        icon: "file-text",
        title: "Itemized Quotes and Invoices",
        description:
          "Generate quotes and invoices from deal records, send secure `/q/$token` and `/pay/$token` links in chat, and track approval.",
        bullets: [
          "Line-item tax, discount, and currency totals",
          "One-click conversion from approved quote to invoice",
          "Payment collection via Stripe, PayPal, or manual approval",
        ],
      },
      {
        icon: "globe",
        title: "Digital vCards for sales teams",
        description:
          "Publish branded `/v/$slug` digital business cards for reps with direct WhatsApp links, booking buttons, and VCF downloads.",
        bullets: [
          "Tenant accent colors applied to public card pages",
          "View counts and link click tracking per rep",
          "Captured inquiries route straight into Leads",
        ],
      },
      {
        icon: "check-circle",
        title: "Tasks, reminders, and call extraction",
        description:
          "Assign follow-up tasks on deals or contacts, monitor overdue counters on web and mobile, and accept AI-extracted action items.",
        bullets: [
          "Shared activity timeline for messages, calls, notes, and quotes",
          "Overdue task counters synced to the mobile dashboard",
          "One-click approval of AI-extracted tasks from calls",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Pipeline and campaign revenue attribution",
        description:
          "Connect won deals back to the WhatsApp campaign, Meta ad, or channel that started the thread.",
        bullets: [
          "Stage conversion velocity and rep scorecards",
          "Won vs. lost value breakdown by date range",
          "Exportable contact, deal, and invoice reports",
        ],
      },
    ],
    workflowTitle: "How a conversation turns into closed-won revenue",
    workflowSubtitle: "Every stage updates the shared record without manual copy-paste.",
    workflowSteps: [
      {
        step: "01",
        title: "Message creates or matches Lead",
        description:
          "An inbound message or vCard scan attaches channel attribution to a Contact and Lead record.",
      },
      {
        step: "02",
        title: "Rep opens Deal on the Kanban board",
        description:
          "Qualifying details collected by Flow Builder or the rep populate custom fields and set estimated deal value.",
      },
      {
        step: "03",
        title: "Quote link goes out in WhatsApp",
        description:
          "The rep generates an itemized quote and shares `/q/$token` in the thread so the customer reviews and accepts on mobile.",
      },
      {
        step: "04",
        title: "Invoice settles and reports update",
        description:
          "Converting the quote to an invoice triggers payment via `/pay/$token`, marks the deal won, and updates pipeline totals.",
      },
    ],
    outcomesTitle: "Practical gains for revenue and account teams",
    outcomes: [
      "Account executives read full WhatsApp and email history directly on the Deal screen.",
      "Sales managers inspect real pipeline totals without chasing reps to update an external CRM.",
      "Buyers approve quotes and pay invoices in two taps without creating a portal login.",
      "Field reps carry the same workspace-scoped leads, deals, and tasks in the native mobile app.",
      "Marketing and sales share attribution from first broadcast reply to paid invoice.",
    ],
    faqs: [
      {
        question: "Do customers need an account to view a Quote or pay an Invoice?",
        answer:
          "No. Quotes (`/q/$token`) and payment pages (`/pay/$token`) use secure scoped tokens so buyers can review items, accept, and pay immediately.",
      },
      {
        question: "Can we customize pipeline stages and contact fields?",
        answer:
          "Yes. Workspace admins can configure custom deal pipelines, stage probabilities, and custom contact/deal fields per workspace.",
      },
      {
        question: "Is the CRM available in the mobile app?",
        answer:
          "Yes. The native mobile app syncs Contacts, Companies, Leads, Deals, Quotes, Invoices, and Tasks scoped to your active workspace.",
      },
      {
        question: "How do we migrate contacts from an existing CRM?",
        answer:
          "Import records via CSV, connect Google Contacts, or sync programmatically using the REST API and webhooks.",
      },
    ],
    relatedSlugs: ["omnichannel-inbox", "workflow-automation", "enterprise-security"],
    ctaTitle: "Keep every deal tied to the live conversation",
    ctaSubtitle:
      "Manage contacts, Kanban deals, itemized quotes, and invoices inside one workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "platform-ecosystem",
    category: "product",
    navLabel: "Platform Ecosystem",
    navDescription: "APIs, webhooks, and 4 AI providers.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Platform Ecosystem — ${BRAND_NAME}`,
    metaDescription:
      "Connect Gemini, OpenAI, Anthropic, and Groq, install 10 built-in plugins from /store, sync Google Calendar/Drive/Contacts, and integrate via APIs, OAuth, and signed webhooks.",
    eyebrow: "Product — Platform Ecosystem",
    title: "Four AI providers, plugin marketplace, and developer APIs",
    subtitle: `${BRAND_NAME} brings Gemini, OpenAI, Anthropic, and Groq model routing together with 10 built-in Marketplace plugins, Google Workspace connectors, scoped API keys, OAuth 2.0 apps, and signed webhooks.`,
    heroImage: featureAutomationsImg,
    primaryCtaLabel: "Browse plugin store",
    primaryCtaHref: "/store",
    secondaryCtaLabel: "Explore Marketplace & APIs",
    secondaryCtaHref: "/features/marketplace-apis",
    metrics: [
      {
        value: "4",
        label: "AI model providers",
        note: "Gemini, OpenAI, Anthropic, and Groq with platform or workspace keys",
      },
      {
        value: "10",
        label: "Built-in v1.0.0 plugins",
        note: "Ready to install from Marketplace or /store with license tracking",
      },
      {
        value: "4",
        label: "Checkout payment modes",
        note: "Stripe, PayPal, Manual approval, and custom payment links",
      },
      {
        value: "HMAC",
        label: "Signed event webhooks",
        note: "Scoped API keys, OAuth clients, and verified webhook deliveries",
      },
    ],
    capabilitiesTitle: "Built to connect cleanly with your existing stack",
    capabilitiesSubtitle:
      "Configure AI providers, install marketplace extensions, and subscribe internal services without patching core source code.",
    capabilities: [
      {
        icon: "sparkles",
        title: "4 AI providers with BYOK or platform keys",
        description:
          "Run Gemini, OpenAI, Anthropic, or Groq across chatbots, Reply Assistant, voice transcription, and AI localization.",
        bullets: [
          "Platform-level defaults or per-workspace API credentials",
          "Explicit quota and rate-limit error reporting in the inbox",
          "Separate model selection by use case and workspace",
        ],
      },
      {
        icon: "plug",
        title: "Public /store and Plugin Marketplace",
        description:
          "Browse, install, and license plugins from the in-app Marketplace or public `/store` catalog with plan-aware module gating.",
        bullets: [
          "10 built-in v1.0.0 plugins ready for one-click install",
          "Free installs plus Stripe, PayPal, Manual, and custom checkouts",
          "License key issuance and update tracking in Marketplace Ops",
        ],
      },
      {
        icon: "globe",
        title: "Google Calendar, Drive, and Contacts",
        description:
          "Authorize Google accounts per workspace for two-way booking availability, contact sync, and Drive file access.",
        bullets: [
          "Busy-slot checks and write-back for Appointments",
          "Two-way Google Contacts import and synchronization",
          "Google Drive file selection and backup integration",
        ],
      },
      {
        icon: "webhook",
        title: "Signed outbound and inbound webhooks",
        description:
          "Dispatch verified event payloads on messages, leads, deals, tickets, and bookings, and inspect delivery logs.",
        bullets: [
          "HMAC signatures with SwiftChat and legacy X-WACRM headers",
          "Per-event subscription filters and test runner",
          "Retry visibility and payload inspection",
        ],
      },
      {
        icon: "lock",
        title: "Scoped API keys and OAuth 2.0 clients",
        description:
          "Issue workspace-scoped API tokens or register OAuth applications for ERPs, data warehouses, and internal portals.",
        bullets: [
          "Granular read/write scopes per API key",
          "Instant key rotation and revocation",
          "Strict tenant isolation enforced on every endpoint",
        ],
      },
      {
        icon: "database",
        title: "Developer Portal and Run Console",
        description:
          "Test installed plugin actions, inspect webhook schemas, and execute integration runs directly from the Developer Portal.",
        bullets: [
          "Interactive Run dialog for connector actions",
          "Live request and response trace inspection",
          "Self-hosted deployments retain full API and OAuth access",
        ],
      },
    ],
    workflowTitle: "How technical teams connect SwiftChat to their stack",
    workflowSubtitle: "Combine no-code connectors with verifiable APIs and webhooks.",
    workflowSteps: [
      {
        step: "01",
        title: "Pick AI providers and connectors",
        description:
          "Configure Gemini, OpenAI, Anthropic, or Groq keys and authorize Google Calendar, Drive, or Contacts.",
      },
      {
        step: "02",
        title: "Install plugins from Marketplace",
        description:
          "Enable any of the 10 built-in v1.0.0 plugins or install paid extensions via Stripe, PayPal, or Manual checkout.",
      },
      {
        step: "03",
        title: "Issue scoped keys and webhooks",
        description:
          "Create API keys or OAuth clients in the Developer Portal and subscribe external endpoints to signed workspace events.",
      },
      {
        step: "04",
        title: "Verify payloads in the Run Console",
        description:
          "Trigger test events, inspect HMAC headers and response codes, and monitor live delivery logs.",
      },
    ],
    outcomesTitle: "Why developers and ops teams build on the ecosystem",
    outcomes: [
      "Switch or combine AI providers without rewriting chatbot flows or agent reply tools.",
      "Bundle or monetize add-ons across plans using built-in Stripe, PayPal, and Manual billing.",
      "Sync appointments and contacts with Google Workspace without third-party connector fees.",
      "Connect custom ERPs and billing backends using HMAC-signed webhooks and scoped API keys.",
      "Run identical APIs, OAuth apps, and plugins on both hosted cloud and self-hosted servers.",
    ],
    faqs: [
      {
        question: "Can workspaces bring their own OpenAI, Gemini, Anthropic, or Groq API keys?",
        answer:
          "Yes. Super Admins can configure platform defaults, and workspaces can supply or override credentials depending on plan settings.",
      },
      {
        question: "How are outbound webhooks verified on our receiving server?",
        answer:
          "Every outbound webhook carries an HMAC signature header (supporting both SwiftChat and legacy X-WACRM headers) computed with your webhook secret.",
      },
      {
        question: "Which payment gateways are supported for Marketplace plugins?",
        answer:
          "The Marketplace supports free installations alongside Stripe, PayPal, Manual approval workflows, and custom payment link checkouts.",
      },
      {
        question: "Does self-hosting limit access to plugins or APIs?",
        answer:
          "No. Self-hosted deployments include the full Plugin Marketplace, Developer Portal, OAuth apps, scoped API keys, and Google integrations.",
      },
    ],
    relatedSlugs: ["workflow-automation", "multi-tenant-workspaces", "enterprise-security"],
    ctaTitle: "Extend your workspace with plugins, AI, and APIs",
    ctaSubtitle:
      "Browse the public plugin store or launch a workspace to configure AI providers, webhooks, and OAuth apps.",
    ctaButtonLabel: "Browse plugin store",
    ctaButtonHref: "/store",
  },
  {
    slug: "multi-tenant-workspaces",
    category: "product",
    navLabel: "Multi-Tenant Workspaces",
    navDescription: "Teams, role scopes, and white-label control.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Multi-Tenant Workspaces — ${BRAND_NAME}`,
    metaDescription:
      "Operate isolated organizations and workspaces with white-label domains, Visual Design v2 themes, localized UI languages, and synchronized web-to-mobile workspace state.",
    eyebrow: "Product — Multi-Tenant Workspaces",
    title: "Isolated workspaces with white-label branding and themes",
    subtitle: `${BRAND_NAME} isolates every brand, client account, or business unit into its own workspace with custom domains, Visual Design v2 theming, localized UI languages, and synced web-and-mobile state.`,
    heroImage: platformStackImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "See plans & pricing",
    secondaryCtaHref: "/pricing",
    metrics: [
      {
        value: "1 login",
        label: "Multi-workspace switcher",
        note: "Switch organizations and client workspaces without re-authenticating",
      },
      {
        value: "v2",
        label: "Visual Design themes",
        note: "Per-workspace surfaces, components, accent colors, and versioned changelogs",
      },
      {
        value: "Web + App",
        label: "Synced active workspace",
        note: "Workspace selection syncs across browser and native mobile app",
      },
      {
        value: "AI i18n",
        label: "Localized UI & tenants",
        note: "Shipped and AI-translated interface languages per workspace and user",
      },
    ],
    capabilitiesTitle: "Built for agencies, multi-brand groups, and SaaS operators",
    capabilitiesSubtitle:
      "Keep customer data, channel credentials, branding, and team roles cleanly separated while managing everything from one account.",
    capabilities: [
      {
        icon: "building-2",
        title: "Isolated organizations and workspaces",
        description:
          "Separate contacts, conversations, pipelines, tickets, and channel tokens per workspace while allowing authorized users to switch instantly.",
        bullets: [
          "Instant header workspace switcher across authorized accounts",
          "Per-workspace plan quotas and module feature gating",
          "Workspace-scoped queries across web and native mobile",
        ],
      },
      {
        icon: "layers",
        title: "White-label branding and custom domains",
        description:
          "Serve each workspace or platform deployment with custom light/dark logos, favicons, brand names, and verified custom domains.",
        bullets: [
          "Dedicated light and dark header logo slots",
          "White-label configuration (`white_label_configs`) per workspace",
          "Branded public booking, quote, and vCard pages",
        ],
      },
      {
        icon: "sparkles",
        title: "Visual Design v2 theme editor",
        description:
          "Customize sidebar, header, content, and footer surfaces, component styles, accent tokens, and sidebar width with release versioning.",
        bullets: [
          "Light, Dark, and System mode configuration per workspace",
          "Versioned theme releases (`x.y.z`) with changelog history",
          "Zero-flash theme bootstrap across page reloads",
        ],
      },
      {
        icon: "globe",
        title: "Workspace and user localization",
        description:
          "Run multilingual teams with shipped locales, Super Admin AI language translation, and per-recipient localized notifications.",
        bullets: [
          "Admin-enabled interface languages with AI bundle generation",
          "Separate default workspace language and personal user language",
          "Localized booking and broadcast notification templates",
        ],
      },
      {
        icon: "users",
        title: "Granular workspace member management",
        description:
          "Invite team members into specific workspaces with tailored roles, department queues, and seat limits.",
        bullets: [
          "Independent role assignments per workspace",
          "Department grouping for support and sales routing",
          "Super Admin console for cross-tenant oversight and billing",
        ],
      },
      {
        icon: "messages-square",
        title: "Web-to-mobile workspace sync",
        description:
          "Store active workspace selection and live white-label theme overrides so the Android and iOS app mirrors your desktop setup.",
        bullets: [
          "Automatic sync of active workspace between web and mobile",
          "Live header logo and accent token mirroring on mobile",
          "Isolated query caches cleared cleanly on workspace switch",
        ],
      },
    ],
    workflowTitle: "How multi-brand teams onboard a new workspace",
    workflowSubtitle:
      "Provision an isolated environment with its own brand, team, and channels in minutes.",
    workflowSteps: [
      {
        step: "01",
        title: "Create or switch workspace",
        description:
          "Spin up a new workspace under your organization and assign its subscription plan and active modules.",
      },
      {
        step: "02",
        title: "Apply white-label brand and theme",
        description:
          "Upload light/dark logos, connect a custom domain if needed, and select or publish a Visual Design v2 theme.",
      },
      {
        step: "03",
        title: "Invite team with role scopes",
        description:
          "Add workspace admins, managers, and agents with exact module and section permissions.",
      },
      {
        step: "04",
        title: "Connect channels and operate",
        description:
          "Attach dedicated WhatsApp, social, and email channels and work across web and mobile with isolated tenant data.",
      },
    ],
    outcomesTitle: "Operational benefits for agencies and multi-brand teams",
    outcomes: [
      "Agencies manage dozens of client brands under one login without leaking contacts or numbers.",
      "Each client workspace displays its own logo, accent colors, and custom domain on web and mobile.",
      "Super Admins toggle plan modules and interface languages centrally without code deploys.",
      "Regional teams read the UI in their enabled language while global admins keep English.",
      "Switching workspaces clears cached data and reloads the exact metrics and inbox for that tenant.",
    ],
    faqs: [
      {
        question: "Can one user belong to multiple workspaces with different roles?",
        answer:
          "Yes. A user can hold an Admin role in one workspace and an Agent or Member role in another, switching between them from the sidebar or mobile app.",
      },
      {
        question: "Does white-label theming carry over to the mobile app?",
        answer:
          "Yes. When a workspace has an active white-label configuration or theme, the native mobile app mirrors its live brand logo and color tokens.",
      },
      {
        question: "Can we roll back a Visual Design theme update?",
        answer:
          "Yes. Visual Design v2 stores version numbers and changelogs on themes so teams track releases and restore prior configurations cleanly.",
      },
      {
        question: "How do new interface languages get added?",
        answer:
          "Super Admins can enable languages in Localization and run built-in AI translation to generate and publish complete UI namespace bundles without redeploying.",
      },
    ],
    relatedSlugs: ["enterprise-security", "platform-ecosystem", "omnichannel-inbox"],
    ctaTitle: "Run every brand and client team in its own workspace",
    ctaSubtitle:
      "Provision isolated workspaces with custom branding, role scopes, and synchronized mobile access.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "enterprise-security",
    category: "product",
    navLabel: "Enterprise Security",
    navDescription: "Row-level isolation, RBAC, and audit trails.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Enterprise Security — ${BRAND_NAME}`,
    metaDescription:
      "Protect multi-tenant customer data with PostgreSQL Row Level Security, 20-module / 16-section RBAC, 2FA, trusted devices, encrypted backups, and audit logs.",
    eyebrow: "Product — Enterprise Security",
    title: "Database-enforced isolation, RBAC, and audit trails",
    subtitle: `${BRAND_NAME} enforces tenant boundaries at the PostgreSQL Row Level Security layer, pairs 20-module / 16-section RBAC with 2FA and trusted devices, and ships encrypted backups under Data Protection.`,
    heroImage: featureAnalyticsImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Contact security team",
    secondaryCtaHref: "/contact",
    metrics: [
      {
        value: "RLS",
        label: "PostgreSQL row isolation",
        note: "Tenant policies enforced inside the database on every query",
      },
      {
        value: "20 / 16",
        label: "RBAC modules & sections",
        note: "Fine-grained role controls across features and settings tabs",
      },
      {
        value: "2FA",
        label: "Auth & trusted devices",
        note: "Two-factor verification, device recognition, and PIN/biometric lock",
      },
      {
        value: "Backup",
        label: "Data Protection console",
        note: "Encrypted workspace exports, restores, and retention policies",
      },
    ],
    capabilitiesTitle: "Controls built into the data, auth, and audit layers",
    capabilitiesSubtitle:
      "Security boundaries live in database policies, signed tokens, and immutable logs rather than UI-only hides.",
    capabilities: [
      {
        icon: "database",
        title: "PostgreSQL Row Level Security (RLS)",
        description:
          "Every tenant-owned table evaluates workspace membership and role policies directly inside PostgreSQL before returning rows.",
        bullets: [
          "Hard tenant boundaries across chats, CRM, tickets, and files",
          "Prevents cross-workspace leakage on API and client queries",
          "Scoped server-function guards for admin-only operations",
        ],
      },
      {
        icon: "lock",
        title: "20-module and 16-section RBAC",
        description:
          "Grant or restrict access across 20 application modules and 16 settings/API sections per workspace role.",
        bullets: [
          "Separate read, create, edit, delete, and export capabilities",
          "Department and record-ownership visibility options",
          "Plan-level module gating enforced server-side",
        ],
      },
      {
        icon: "shield-check",
        title: "2FA, trusted devices, and app lock",
        description:
          "Require two-factor authentication on user accounts, verify new login devices, and lock mobile sessions with PIN or biometrics.",
        bullets: [
          "TOTP two-factor enrollment and recovery checks",
          "Trusted device management and session revocation",
          "Native mobile LockGate for unattended phones",
        ],
      },
      {
        icon: "file-text",
        title: "Immutable security audit trails",
        description:
          "Inspect login events, role changes, API key creations, data exports, and workspace setting updates in the Audit Logs explorer.",
        bullets: [
          "Filter logs by actor, workspace, action type, and date",
          "Super Admin Security Center for platform-wide review",
          "Webhook delivery and integration execution logs",
        ],
      },
      {
        icon: "check-circle",
        title: "Data Protection backup and restore",
        description:
          "Create workspace backups, download archives, or restore records cleanly from the built-in Data Protection console.",
        bullets: [
          "Scheduled and on-demand workspace backups",
          "Optional Google Drive backup destination",
          "Consent, GDPR export, and `/unsubscribe` compliance tools",
        ],
      },
      {
        icon: "webhook",
        title: "Signed webhooks, API scopes, and self-hosting",
        description:
          "Verify external traffic with HMAC webhook signatures, restrict API key scopes, or deploy on your own cloud and database.",
        bullets: [
          "HMAC-signed outbound webhooks and verified inbound triggers",
          "Sanitized URL and HTML guards across public CMS inputs",
          "Full self-hosted deployment option for strict data residency",
        ],
      },
    ],
    workflowTitle: "How security checks apply on every request",
    workflowSubtitle:
      "Defense across authentication, role policy, database queries, and audit logs.",
    workflowSteps: [
      {
        step: "01",
        title: "Verify identity and device",
        description:
          "Sessions validate JWT claims, 2FA verification, and trusted device status before issuing workspace access.",
      },
      {
        step: "02",
        title: "Evaluate RBAC and plan gates",
        description:
          "Server functions and UI routes check the user's 20-module / 16-section role permissions and active plan modules.",
      },
      {
        step: "03",
        title: "Enforce PostgreSQL RLS policies",
        description:
          "Database queries filter strictly by authorized workspace IDs and ownership scopes at the SQL engine layer.",
      },
      {
        step: "04",
        title: "Record changes and back up state",
        description:
          "Sensitive mutations log to the audit trail while Data Protection schedules preserve restorable snapshots.",
      },
    ],
    outcomesTitle: "What security and compliance teams verify immediately",
    outcomes: [
      "Cross-tenant queries cannot return another workspace's records because PostgreSQL RLS enforces the filter.",
      "Admins revoke a departing employee's sessions, API keys, and workspace roles in seconds.",
      "Compliance reviewers trace permission changes, exports, and logins in one audit explorer.",
      "Operations teams maintain recoverable workspace snapshots inside Data Protection.",
      "Organizations with strict residency requirements can self-host the entire stack.",
    ],
    faqs: [
      {
        question: "Is tenant isolation handled only in the frontend?",
        answer:
          "No. Isolation is enforced at the PostgreSQL database layer via Row Level Security (RLS) policies on tenant tables, backed by server-side validation.",
      },
      {
        question: "How granular are workspace role permissions?",
        answer:
          "SwiftChat provides 20 module-level permissions and 16 section-level sub-permissions so admins control exact access across inbox, CRM, billing, APIs, and settings.",
      },
      {
        question: "Can workspace admins back up and restore their own data?",
        answer:
          "Yes. Authorized admins can run backups and restores directly from the Data Protection console under Settings.",
      },
      {
        question: "Can we deploy SwiftChat inside our own infrastructure?",
        answer:
          "Yes. SwiftChat supports self-hosted deployments so regulated teams keep database records, file storage, and webhook traffic within their own cloud.",
      },
    ],
    relatedSlugs: ["multi-tenant-workspaces", "platform-ecosystem", "crm-pipeline"],
    ctaTitle: "Deploy customer operations on verified tenant isolation",
    ctaSubtitle:
      "Start with PostgreSQL RLS, 20-module RBAC, 2FA, and Data Protection backups built in from day one.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
];

export const PRODUCT_PAGES_BY_SLUG: Record<string, MarketingPageDefinition> = Object.fromEntries(
  PRODUCT_PAGES.map((page) => [page.slug, page]),
);

export const PRODUCT_ICON_BY_SLUG: Record<string, MarketingIconKey> = Object.fromEntries(
  PRODUCT_PAGES.map((page) => [page.slug, page.capabilities[0]?.icon ?? "sparkles"]),
);

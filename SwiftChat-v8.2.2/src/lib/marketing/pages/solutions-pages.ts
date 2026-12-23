import featureAiStudioImg from "@/assets/marketing/feature-ai-studio.png";
import featureAnalyticsImg from "@/assets/marketing/feature-analytics-new.png";
import featureBroadcastImg from "@/assets/marketing/feature-broadcast-new.png";
import featureSharedInboxImg from "@/assets/marketing/feature-shared-inbox.png";
import platformPreviewImg from "@/assets/marketing/platform-preview.jpg";
import platformStackImg from "@/assets/marketing/platform-stack-illustration.png";
import stepperEcommerceImg from "@/assets/marketing/stepper-ecommerce.jpg";
import stepperFlowImg from "@/assets/marketing/stepper-flow.jpg";
import { BRAND_NAME } from "@/lib/branding/brand";
import type { MarketingIconKey, MarketingPageDefinition } from "./types";

export const SOLUTIONS_ROLE_SLUGS = [
  "team-roles",
  "sales-revenue",
  "marketing-growth",
  "multi-workspace-ops",
] as const;

export const SOLUTIONS_INDUSTRY_SLUGS = [
  "ecommerce-retail",
  "healthcare-clinics",
  "real-estate-education",
  "travel-hospitality",
] as const;

export const SOLUTIONS_PAGES: MarketingPageDefinition[] = [
  {
    slug: "team-roles",
    category: "solutions",
    navLabel: "Team Roles & Access",
    navDescription: "Admin, Manager, Agent, and Provider scopes.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Team Roles & Access — ${BRAND_NAME}`,
    metaDescription:
      "Control workspace access with 20 module permissions, 16 section permissions, PostgreSQL Row Level Security, department queues, 2FA, and audit logs.",
    eyebrow: "Solutions — By Team & Role",
    title: "Role scopes from frontline agents to workspace admins",
    subtitle: `${BRAND_NAME} enforces permissions across 20 application modules and 16 settings sections using PostgreSQL Row Level Security so Admins, Managers, Agents, and Service Providers only see the queues, contacts, and controls their role allows.`,
    heroImage: featureAnalyticsImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Enterprise Security",
    secondaryCtaHref: "/product/enterprise-security",
    metrics: [
      {
        value: "20 / 16",
        label: "Module & section gates",
        note: "20 module permissions and 16 settings/API section permissions per role",
      },
      {
        value: "RLS",
        label: "Database-level isolation",
        note: "PostgreSQL Row Level Security filters every query by workspace and scope",
      },
      {
        value: "2FA",
        label: "Device & PIN protection",
        note: "TOTP two-factor auth, trusted devices, and mobile PIN/biometric lock",
      },
      {
        value: "Audit",
        label: "Change & export history",
        note: "Track role edits, logins, API key updates, and CSV exports",
      },
    ],
    capabilitiesTitle: "Separate visibility for admins, managers, agents, and providers",
    capabilitiesSubtitle:
      "Define custom roles or assign default workspace templates without duplicating accounts or hiding fields only in the UI.",
    capabilities: [
      {
        icon: "users",
        title: "Owner, Admin, Manager, Agent, and Provider roles",
        description:
          "Assign operational scopes matching each person's job across inbox replies, CRM edits, broadcast sends, and booking calendars.",
        bullets: [
          "Admins configure channels, billing, themes, and team seats",
          "Managers monitor SLA queues, deal boards, and team scorecards",
          "Agents and Providers work assigned threads, tickets, and slots",
        ],
      },
      {
        icon: "lock",
        title: "20-module and 16-section RBAC matrix",
        description:
          "Toggle read, create, update, delete, and export access across 20 modules and 16 settings/API tabs per role.",
        bullets: [
          "Hide billing, API keys, or Data Protection backups from frontline staff",
          "Restrict bulk contact exports to senior managers and admins",
          "Enforce role checks in both server functions and client routes",
        ],
      },
      {
        icon: "database",
        title: "PostgreSQL Row Level Security enforcement",
        description:
          "Database queries evaluate workspace membership and ownership policies inside PostgreSQL before returning rows to web or mobile.",
        bullets: [
          "Zero cross-workspace leakage on contacts, deals, or tickets",
          "Ownership-scoped filters for agents restricted to their own records",
          "Consistent isolation across REST APIs and native mobile endpoints",
        ],
      },
      {
        icon: "inbox",
        title: "Department-scoped inbox queues",
        description:
          "Route conversations to Sales, Support, Billing, or Regional departments so teams focus on their own queue without noise.",
        bullets: [
          "Assign channels or Flow Builder escalations to specific departments",
          "Internal @mention notes stay inside the workspace",
          "Live viewer indicators stop two agents from replying together",
        ],
      },
      {
        icon: "shield-check",
        title: "2FA, trusted devices, and mobile LockGate",
        description:
          "Protect accounts used on shared office desktops and field smartphones with two-factor authentication and app lock.",
        bullets: [
          "TOTP two-factor verification with recovery codes",
          "Trusted device list and instant session revocation on offboarding",
          "Biometric or PIN LockGate on iOS and Android before opening chats",
        ],
      },
      {
        icon: "file-text",
        title: "Immutable Audit Logs explorer",
        description:
          "Review who changed permissions, exported records, issued API keys, or updated workspace settings with filterable timestamps.",
        bullets: [
          "Filter by actor, workspace, action category, or date window",
          "Super Admin Security Center for cross-workspace compliance review",
          "Track webhook credential and OAuth app changes",
        ],
      },
    ],
    workflowTitle: "How teams configure and enforce role access",
    workflowSubtitle: "Set boundaries once and apply them across web, mobile, and API traffic.",
    workflowSteps: [
      {
        step: "01",
        title: "Define workspace roles",
        description:
          "Start from Admin, Manager, Agent, or Provider templates and adjust the 20 module and 16 section permissions.",
      },
      {
        step: "02",
        title: "Map departments and queues",
        description:
          "Attach channels, Flow Builder handoffs, and Helpdesk SLA rules to the matching team departments.",
      },
      {
        step: "03",
        title: "Invite members with 2FA",
        description:
          "Send workspace invites, require two-factor verification, and bind mobile app access to the active workspace.",
      },
      {
        step: "04",
        title: "Review logs and offboard cleanly",
        description:
          "Inspect the Audit Logs explorer anytime and revoke sessions or API tokens immediately when staff leave.",
      },
    ],
    outcomesTitle: "Operational results for security-conscious teams",
    outcomes: [
      "Support agents handle live chats and tickets without seeing company invoices or API secrets.",
      "Service providers view their own appointment schedule and client notes without browsing other calendars.",
      "Managers export weekly reports while preventing unauthorized contact list downloads.",
      "Departing team members lose web, mobile, and API access from one revocation screen.",
      "PostgreSQL RLS guarantees database-level tenant boundaries across every workspace.",
    ],
    faqs: [
      {
        question: "Can one person hold different roles in different workspaces?",
        answer:
          "Yes. Role assignments are scoped per workspace, so a user can act as an Admin in one workspace and an Agent or Manager in another.",
      },
      {
        question: "Are permissions enforced if someone calls the backend directly?",
        answer:
          "Yes. Both server functions and PostgreSQL Row Level Security policies validate workspace membership and role permissions on every request.",
      },
      {
        question: "Can we prevent agents from exporting contact lists?",
        answer:
          "Yes. Export permissions are separated from read and reply permissions inside the 20-module RBAC matrix.",
      },
      {
        question: "Does mobile app access follow the same workspace permissions?",
        answer:
          "Yes. The native mobile app reads the active workspace's RBAC and RLS policies and adds PIN/biometric LockGate protection on the device.",
      },
    ],
    relatedSlugs: ["multi-workspace-ops", "sales-revenue", "marketing-growth"],
    ctaTitle: "Give every role the exact workspace access it needs",
    ctaSubtitle:
      "Configure 20-module RBAC, department queues, and 2FA across your web and mobile teams.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "sales-revenue",
    category: "solutions",
    navLabel: "Sales & Revenue",
    navDescription: "Qualify leads and close deals in chat.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Sales & Revenue — ${BRAND_NAME}`,
    metaDescription:
      "Capture WhatsApp, Instagram, and Web Chat leads, qualify with Flow Builder, track Kanban deals, send /q/$token quotes, and collect payments via Stripe or PayPal.",
    eyebrow: "Solutions — By Team & Role",
    title: "Turn messaging threads into qualified deals and paid invoices",
    subtitle: `${BRAND_NAME} connects inbound chats directly to Leads, Companies, Kanban Deals, itemized Quotes, and Invoices so reps qualify prospects, send payment links in WhatsApp, and track won revenue without switching tools.`,
    heroImage: platformPreviewImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore CRM & Pipeline",
    secondaryCtaHref: "/product/crm-pipeline",
    metrics: [
      {
        value: "Kanban",
        label: "Visual deal pipeline",
        note: "Drag deals across custom stages with value and close-date totals",
      },
      {
        value: "/q/ + /pay/",
        label: "Tokenized quotes & pay",
        note: "Send secure quote approval and payment links inside any chat",
      },
      {
        value: "4",
        label: "Checkout options",
        note: "Collect invoice payments via Stripe, PayPal, Manual, or custom links",
      },
      {
        value: "Web + App",
        label: "Synced sales CRM",
        note: "Workspace-scoped leads, deals, quotes, and overdue tasks on mobile",
      },
    ],
    capabilitiesTitle: "Every step of the sales cycle beside the conversation",
    capabilitiesSubtitle:
      "Capture lead details automatically, move opportunities across Kanban stages, and close billing inside the same thread.",
    capabilities: [
      {
        icon: "bot",
        title: "Automated lead capture and qualification",
        description:
          "Use Flow Builder forms, Instagram comment-to-DM triggers, and Web Chat intake to collect budget, timeline, and contact fields upfront.",
        bullets: [
          "Auto-create Contacts, Companies, and Leads from inbound messages",
          "Validate email, phone, and custom fields before assigning a rep",
          "Route high-intent inquiries straight to senior closers",
        ],
      },
      {
        icon: "trending-up",
        title: "Drag-and-drop Kanban deal boards",
        description:
          "Inspect deal value, expected close date, owner, and full chat history from one pipeline view or the inbox side panel.",
        bullets: [
          "Custom pipeline stages and win/loss tracking per workspace",
          "Trigger automated WhatsApp follow-ups when a deal changes stage",
          "Filter pipeline value by rep, channel source, or date range",
        ],
      },
      {
        icon: "file-text",
        title: "Itemized Quotes and one-click Invoices",
        description:
          "Build quotes with line items, taxes, and discounts, share `/q/$token` links in chat, and convert approved quotes to payable invoices.",
        bullets: [
          "Customers review and approve `/q/$token` quotes without a login",
          "Collect payment over `/pay/$token` using Stripe, PayPal, or Manual",
          "Track pending, paid, and overdue invoices per account",
        ],
      },
      {
        icon: "sparkles",
        title: "AI Reply Assistant and call task extraction",
        description:
          "Draft clear follow-ups with tone presets, translate prospect replies, and turn browser sales calls into follow-up CRM tasks.",
        bullets: [
          "Tone presets and grammar cleanup inside the chat composer",
          "Shareable audio/video call rooms with live translated transcripts",
          "One-click approval of AI-extracted next steps onto the deal",
        ],
      },
      {
        icon: "globe",
        title: "Digital vCards for field and inbound reps",
        description:
          "Give each rep a branded `/v/$slug` business card with WhatsApp launch, booking links, and VCF download.",
        bullets: [
          "Scans and form submissions land directly in Leads",
          "Track card views and link taps per salesperson",
          "Styled automatically with workspace brand colors",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Sales dashboard on web and mobile",
        description:
          "Monitor deal pipeline totals, conversion rates, overdue `pm_tasks`, and campaign attribution from desktop or mobile.",
        bullets: [
          "Real-time sales metrics scoped to the active workspace",
          "Overdue follow-up task alerts on web and mobile dashboards",
          "Attribution linking won invoices back to ad or broadcast campaigns",
        ],
      },
    ],
    workflowTitle: "How a prospect moves from first message to paid invoice",
    workflowSubtitle:
      "Every handoff updates the CRM automatically instead of waiting on manual entry.",
    workflowSteps: [
      {
        step: "01",
        title: "Lead enters from chat or vCard",
        description:
          "A WhatsApp message, Instagram DM, Web Chat widget, or `/v/$slug` vCard creates a Contact and Lead with channel source.",
      },
      {
        step: "02",
        title: "Bot or rep qualifies and opens Deal",
        description:
          "Flow Builder captures requirement fields or a rep opens a Deal directly in the inbox sidebar and assigns a Kanban stage.",
      },
      {
        step: "03",
        title: "Quote and booking link go out in chat",
        description:
          "The rep sends an appointment slot link for a discovery call or drops an itemized `/q/$token` quote in the thread.",
      },
      {
        step: "04",
        title: "Invoice settles and deal closes won",
        description:
          "The buyer pays via Stripe, PayPal, or Manual transfer on `/pay/$token`, updating pipeline revenue and rep scorecards.",
      },
    ],
    outcomesTitle: "What revenue teams gain in daily execution",
    outcomes: [
      "Sales reps respond in seconds from one inbox instead of losing Instagram or WhatsApp inquiries.",
      "Managers view accurate stage totals and overdue tasks without nagging reps to update a separate CRM.",
      "Prospects approve quotes and pay deposits on mobile without creating portal passwords.",
      "Follow-up drip sequences stop automatically the moment a prospect replies or books a call.",
      "Account executives review every email, chat, call note, and quote on one Company timeline.",
    ],
    faqs: [
      {
        question: "Do buyers need an account to approve a quote or pay an invoice?",
        answer:
          "No. Tokenized `/q/$token` quotes and `/pay/$token` payment links open directly in the customer's browser for review and checkout.",
      },
      {
        question: "Can Flow Builder update deal stages or create leads automatically?",
        answer:
          "Yes. Flow Builder includes native CRM nodes that create or update Contacts, Leads, and Deals when conditions or tags match.",
      },
      {
        question: "Can reps manage deals and quotes from their phones?",
        answer:
          "Yes. The native mobile app includes workspace-scoped Leads, Deals, Contacts, Quotes, Invoices, Tasks, and the Sales dashboard.",
      },
      {
        question: "Which payment methods can we attach to invoices?",
        answer:
          "Workspaces can collect invoice payments using Stripe, PayPal, Manual payment verification, or configured custom payment links.",
      },
    ],
    relatedSlugs: ["marketing-growth", "ecommerce-retail", "team-roles"],
    ctaTitle: "Keep pipeline, quotes, and chat in one sales workspace",
    ctaSubtitle:
      "Connect your sales WhatsApp or social channels and manage deals through paid invoices in SwiftChat.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "marketing-growth",
    category: "solutions",
    navLabel: "Marketing & Growth",
    navDescription: "Run segmented broadcasts and journeys.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Marketing & Growth — ${BRAND_NAME}`,
    metaDescription:
      "Run segmented WhatsApp broadcasts and Campaigns, build multi-step drip sequences, trigger Instagram comment-to-DM flows, and track delivery and attribution.",
    eyebrow: "Solutions — By Team & Role",
    title: "Segmented broadcasts, drip sequences, and ad-to-chat capture",
    subtitle: `${BRAND_NAME} keeps Campaigns, Broadcasts, contact Segments, Meta WhatsApp templates, timed Drip Sequences, and Social Publishing in one workspace so marketing teams convert replies directly into CRM leads.`,
    heroImage: featureBroadcastImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Marketing & Broadcasts",
    secondaryCtaHref: "/features/marketing-broadcasts",
    metrics: [
      {
        value: "Queue",
        label: "Paced dispatch engine",
        note: "Queue-backed `campaign_dispatch_queue` prevents burst rate-limit drops",
      },
      {
        value: "Meta",
        label: "Template & media sync",
        note: "Submit, sync, and send variable + media-header WhatsApp templates",
      },
      {
        value: "Auto-exit",
        label: "Reply-aware drips",
        note: "Multi-step drip sequences halt immediately when a contact replies",
      },
      {
        value: "/unsubscribe",
        label: "Opt-out compliance",
        note: "Dedicated opt-out handling and suppression across campaigns",
      },
    ],
    capabilitiesTitle: "Campaign execution connected directly to the CRM and inbox",
    capabilitiesSubtitle:
      "Build audiences from live CRM filters, schedule queue-backed dispatches, and route campaign replies straight to sales or bots.",
    capabilities: [
      {
        icon: "megaphone",
        title: "Separate Campaigns and Broadcasts",
        description:
          "Run structured multi-channel Campaigns with goal tracking alongside quick one-off Broadcasts for announcements and launches.",
        bullets: [
          "Schedule future send windows by workspace timezone",
          "Track queued, sent, delivered, read, and failed counts",
          "Attribute replies and won deals back to the originating campaign",
        ],
      },
      {
        icon: "users",
        title: "Static lists and dynamic CRM segments",
        description:
          "Target contacts by tags, lead status, deal stage, custom fields, channel source, or recent booking activity.",
        bullets: [
          "Dynamic segments refresh automatically as CRM records update",
          "Exclude opted-out contacts and suppressed numbers automatically",
          "Reuse segment definitions across broadcasts and drip enrollments",
        ],
      },
      {
        icon: "file-text",
        title: "Meta WhatsApp template manager",
        description:
          "Create, sync, and preview approved Meta templates with image, video, or PDF headers, body variables, and quick-reply buttons.",
        bullets: [
          "Map contact custom fields and fallback values to template variables",
          "Monitor Meta template approval status inside SwiftChat",
          "Attach button click triggers directly to Flow Builder journeys",
        ],
      },
      {
        icon: "workflow",
        title: "Timed Drip Sequences with reply exit",
        description:
          "Nurture new leads over days or weeks via automated follow-up steps that pause as soon as the prospect answers or books.",
        bullets: [
          "Enroll on form fill, tag addition, or deal stage entry",
          "Mix template messages, wait delays, and CRM field checks",
          "Prevent awkward follow-ups with automatic reply-detection exit",
        ],
      },
      {
        icon: "messages-square",
        title: "Instagram comment-to-DM and social publishing",
        description:
          "Publish scheduled social posts and turn Instagram post comments or story mentions into immediate DM lead-capture flows.",
        bullets: [
          "Keyword-matched comment auto-replies and DM delivery",
          "Schedule posts across connected social pages from one calendar",
          "Route DM replies straight into the shared inbox and CRM",
        ],
      },
      {
        icon: "bar-chart-3",
        title: "Delivery logs and opt-out controls",
        description:
          "Inspect per-recipient dispatch errors in `campaign_dispatch_queue` and honor `/unsubscribe` opt-out preferences everywhere.",
        bullets: [
          "Diagnose failed Meta template variables or expired windows",
          "Automatic suppression list checks before every batch send",
          "Export campaign performance and conversion metrics",
        ],
      },
    ],
    workflowTitle: "How growth teams run a segmented WhatsApp campaign",
    workflowSubtitle:
      "Target real CRM segments and hand warm replies straight to closers or flows.",
    workflowSteps: [
      {
        step: "01",
        title: "Build a dynamic CRM segment",
        description:
          "Filter contacts by deal stage, purchase history, tags, or channel source while automatically excluding opt-outs.",
      },
      {
        step: "02",
        title: "Select an approved template",
        description:
          "Pick a Meta-approved WhatsApp template, attach header media, and map contact variables with fallbacks.",
      },
      {
        step: "03",
        title: "Dispatch via paced queue",
        description:
          "Launch immediately or schedule delivery through `campaign_dispatch_queue` with live sent, delivered, and read tracking.",
      },
      {
        step: "04",
        title: "Route button clicks and replies",
        description:
          "Interactive replies trigger Flow Builder qualification or open in the sales inbox with full campaign attribution.",
      },
    ],
    outcomesTitle: "Why marketing teams run broadcasts inside the CRM",
    outcomes: [
      "Audience segments stay accurate without exporting and re-uploading CSV spreadsheets every week.",
      "Drip sequences never message a lead after they have already replied or booked a meeting.",
      "Every reply from a WhatsApp broadcast or Instagram post opens with the originating campaign tag attached.",
      "Opt-out links and `/unsubscribe` states automatically protect sender reputation.",
      "Sales and marketing measure real paid-invoice attribution instead of vanity click counts.",
    ],
    faqs: [
      {
        question: "What is the difference between Campaigns and Broadcasts in SwiftChat?",
        answer:
          "Broadcasts are fast targeted sends to a list or segment, while Campaigns organize structured multi-message outreach with dedicated tracking, attribution, and schedules.",
      },
      {
        question: "Do drip sequences stop when a customer replies?",
        answer:
          "Yes. Drip steps check customer response and conversion conditions so engaged contacts exit the automated sequence and move to an agent or booking flow.",
      },
      {
        question: "Can we trigger DMs when someone comments on an Instagram post?",
        answer:
          "Yes. Instagram comment-to-DM and story mention triggers launch Flow Builder journeys or send follow-up messages automatically.",
      },
      {
        question: "How are Meta WhatsApp template rejections or delivery errors shown?",
        answer:
          "Template approval status syncs directly from Meta, and `campaign_dispatch_queue` logs exact per-recipient delivery or parameter errors.",
      },
    ],
    relatedSlugs: ["sales-revenue", "ecommerce-retail", "multi-workspace-ops"],
    ctaTitle: "Send segmented broadcasts tied directly to CRM revenue",
    ctaSubtitle:
      "Connect your Meta WhatsApp Business account, build segments, and automate follow-up journeys.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "multi-workspace-ops",
    category: "solutions",
    navLabel: "Multi-Workspace Ops",
    navDescription: "Manage multiple brands from one platform.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Multi-Workspace Ops — ${BRAND_NAME}`,
    metaDescription:
      "Operate agencies, franchises, and multi-brand groups with isolated client workspaces, white-label custom domains, Visual Design v2 themes, AI localization, and Super Admin controls.",
    eyebrow: "Solutions — By Team & Role",
    title: "Run multiple brands or client accounts from one platform",
    subtitle: `${BRAND_NAME} isolates every brand, franchise, or agency client in its own workspace with dedicated channel tokens, white-label domains, Visual Design v2 themes, AI-localized UI languages, and web-to-mobile workspace sync.`,
    heroImage: platformStackImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Multi-Tenant Workspaces",
    secondaryCtaHref: "/product/multi-tenant-workspaces",
    metrics: [
      {
        value: "1 login",
        label: "Workspace switcher",
        note: "Switch between organizations and client accounts in one click",
      },
      {
        value: "v2",
        label: "Versioned themes",
        note: "Custom surfaces, components, accent tokens, and x.y.z changelogs",
      },
      {
        value: "Web + App",
        label: "Active workspace sync",
        note: "Active workspace and white-label logos stay synced on desktop and mobile",
      },
      {
        value: "AI i18n",
        label: "Platform localization",
        note: "Enable languages and generate AI namespace translations in Super Admin",
      },
    ],
    capabilitiesTitle: "Central governance with strict per-tenant separation",
    capabilitiesSubtitle:
      "Provision new brands in minutes while keeping customer databases, Meta credentials, and billing plans isolated.",
    capabilities: [
      {
        icon: "building-2",
        title: "Isolated organizations and client workspaces",
        description:
          "Separate contacts, conversations, deals, tickets, flows, and API credentials per workspace while authorized staff switch from the header.",
        bullets: [
          "PostgreSQL RLS enforces isolation across every tenant table",
          "Switching workspaces clears cached mobile and web data cleanly",
          "Assign distinct roles per user in each workspace",
        ],
      },
      {
        icon: "layers",
        title: "White-label branding and custom domains",
        description:
          "Configure `white_label_configs` per workspace with custom light and dark logos, brand names, and verified custom domains.",
        bullets: [
          "Dedicated light and dark header logo slots for crisp contrast",
          "White-label branding flows onto quotes, booking links, and mobile headers",
          "Optional platform-level announcements for scheduled notices or banners",
        ],
      },
      {
        icon: "sparkles",
        title: "Visual Design v2 theme editor and releases",
        description:
          "Tailor sidebar width (`200px`–`480px`), header/footer surfaces, buttons, cards, and accent tokens with zero-flash reload bootstrap.",
        bullets: [
          "Versioned theme releases (`x.y.z`) with built-in changelog history",
          "Export and import theme JSON files with tags across environments",
          "Live workspace theme tokens mirror automatically into the mobile app",
        ],
      },
      {
        icon: "globe",
        title: "Multi-language UI and Super Admin AI translation",
        description:
          "Serve regional teams in their enabled language using built-in locales or AI-generated namespace bundles from Super Admin.",
        bullets: [
          "Enable specific interface languages per deployment",
          "Generate and update AI translations directly in Localization settings",
          "Deliver broadcast and system notifications in each recipient's locale",
        ],
      },
      {
        icon: "plug",
        title: "Plan module gating and Marketplace Ops",
        description:
          "Control which modules each plan tier accesses and distribute free or paid extensions across workspaces via Marketplace Ops.",
        bullets: [
          "Per-plan module toggles enforced across UI and server endpoints",
          "Marketplace plugin licensing with Stripe, PayPal, and Manual checkout",
          "Super Admin Release Center and System Health monitoring",
        ],
      },
      {
        icon: "messages-square",
        title: "Synchronized web and native mobile workspace",
        description:
          "Selecting a workspace on the web updates the mobile app automatically on foreground so field and support teams stay aligned.",
        bullets: [
          "User-scoped `active_workspace` sync between browser and phone",
          "Workspace-scoped inbox unread badges and dashboard counters",
          "Mobile header mirrors active workspace white-label logos",
        ],
      },
    ],
    workflowTitle: "How agencies and holding groups scale to 10+ workspaces",
    workflowSubtitle: "Standardize setup once and isolate daily operations per brand.",
    workflowSteps: [
      {
        step: "01",
        title: "Create the workspace and plan",
        description:
          "Provision a new client or brand workspace, set tier limits, and choose enabled modules.",
      },
      {
        step: "02",
        title: "Apply white-label brand and theme",
        description:
          "Attach a custom domain, upload light/dark logos, and import or customize a Visual Design v2 theme.",
      },
      {
        step: "03",
        title: "Connect dedicated channels and AI",
        description:
          "Link the brand's WhatsApp Business number, social accounts, email inbox, and optional BYOK AI keys.",
      },
      {
        step: "04",
        title: "Invite local teams and monitor",
        description:
          "Assign workspace admins and agents with scoped roles and oversee cross-tenant health from Super Admin.",
      },
    ],
    outcomesTitle: "Practical advantages for agencies and multi-brand operators",
    outcomes: [
      "Account managers move between client workspaces from one account without juggling browser profiles.",
      "Each brand runs its own WhatsApp numbers, Meta templates, and CRM without risking cross-client leaks.",
      "Client stakeholders log into their own white-labeled domain and Visual Design theme.",
      "Super Admins roll out new interface languages or module gates across all workspaces without redeploying.",
      "Mobile users always view the exact workspace, branding, and counts matching their desktop session.",
    ],
    faqs: [
      {
        question: "Can each workspace use its own custom domain and logo?",
        answer:
          "Yes. Workspaces support `white_label_configs` with custom domains, brand names, and separate light and dark header logos.",
      },
      {
        question: "When an agency staff member switches workspaces, does mobile follow?",
        answer:
          "Yes. SwiftChat stores the user's active workspace selection and synchronizes it between the web app and the native mobile app.",
      },
      {
        question: "Can we restrict specific features by subscription plan?",
        answer:
          "Yes. Super Admins manage per-plan module flags in Plan Features, and `applyPlanGates` enforces those gates across both UI and backend calls.",
      },
      {
        question: "Can workspaces run different UI languages simultaneously?",
        answer:
          "Yes. Users and workspaces can select from any admin-enabled built-in or AI-translated language pack.",
      },
    ],
    relatedSlugs: ["team-roles", "sales-revenue", "ecommerce-retail"],
    ctaTitle: "Manage every brand or client workspace from one control plane",
    ctaSubtitle:
      "Provision isolated workspaces with white-label branding, custom themes, and strict database isolation.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "ecommerce-retail",
    category: "solutions",
    navLabel: "E-commerce & Retail",
    navDescription: "Order updates, catalogs, and recovery.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `E-commerce & Retail — ${BRAND_NAME}`,
    metaDescription:
      "Sell through in-chat product catalogs, automate WhatsApp order and shipping alerts, run abandoned-cart recovery drips, and resolve returns with SLA tickets.",
    eyebrow: "Solutions — By Industry",
    title: "In-chat catalogs, order updates, and fast return resolution",
    subtitle: `${BRAND_NAME} combines WhatsApp product catalogs, /pay/$token checkout links, webhook-triggered order alerts, abandoned-cart drip nudges, and Helpdesk return queues in one commerce workspace.`,
    heroImage: stepperEcommerceImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Commerce & Appointments",
    secondaryCtaHref: "/features/commerce-appointments",
    metrics: [
      {
        value: "In-chat",
        label: "Catalog & order flows",
        note: "Share products, build orders, and collect payments inside messaging",
      },
      {
        value: "Webhook",
        label: "Storefront triggers",
        note: "Trigger WhatsApp order, shipping, and cart recovery flows via HMAC HTTP",
      },
      {
        value: "SLA",
        label: "Returns & refund queues",
        note: "Route damaged-item or exchange chats to prioritized Helpdesk tickets",
      },
      {
        value: "CSAT",
        label: "Post-resolution scoring",
        note: "Measure delivery and support ratings per agent and department",
      },
    ],
    capabilitiesTitle: "Connect pre-sale discovery, checkout, and post-purchase care",
    capabilitiesSubtitle:
      "Handle sizing questions, send payment links, dispatch shipping alerts, and manage returns without bouncing shoppers across channels.",
    capabilities: [
      {
        icon: "shopping-cart",
        title: "Product catalogs and in-chat orders",
        description:
          "Present workspace product catalogs inside WhatsApp and Web Chat so buyers pick SKUs and quantities directly in conversation.",
        bullets: [
          "Sync item pricing, descriptions, and availability inside Commerce",
          "Create orders tied directly to the shopper's CRM contact",
          "Answer sizing and stock questions via Knowledge Base AI",
        ],
      },
      {
        icon: "zap",
        title: "Abandoned-cart and restock recovery",
        description:
          "Catch storefront cart-abandon webhooks in Flow Builder and send timed WhatsApp nudges with direct checkout links.",
        bullets: [
          "Inbound HMAC-verified webhook triggers from external stores",
          "Drip sequences exit automatically once checkout completes",
          "Track recovered order value back to each recovery flow",
        ],
      },
      {
        icon: "file-text",
        title: "Payment links and invoice collection",
        description:
          "Drop `/pay/$token` checkout links for custom orders, COD confirmations, or wholesale quotes using Stripe, PayPal, or Manual proof.",
        bullets: [
          "Zero buyer login required to complete `/pay/$token` checkout",
          "Confirm bank transfers or manual receipts inside the workspace",
          "Generate itemized invoices for B2B or bulk retail orders",
        ],
      },
      {
        icon: "megaphone",
        title: "Order, shipping, and Instagram triggers",
        description:
          "Send Meta WhatsApp template updates on order confirmation and dispatch, plus convert Instagram post comments into product DMs.",
        bullets: [
          "Dynamic tracking numbers and carrier links in WhatsApp templates",
          "Instagram comment-to-DM product links from launch reels",
          "Segmented restock and seasonal VIP broadcast lists",
        ],
      },
      {
        icon: "life-buoy",
        title: "Returns, exchanges, and SLA Helpdesk",
        description:
          "Convert refund or warranty chats into tracked Helpdesk tickets with priority SLA timers, reusable macros, and supervisor escalations.",
        bullets: [
          "Collect order IDs and defect photos upfront via Flow Builder",
          "Track first-response and resolution SLAs during peak sales",
          "Keep internal warehouse notes hidden from the customer thread",
        ],
      },
      {
        icon: "check-circle",
        title: "Automated CSAT and repeat-buyer segments",
        description:
          "Send post-delivery or post-ticket CSAT surveys and build dynamic segments of high-LTV buyers for VIP offers.",
        bullets: [
          "Automatic CSAT rating prompt when a return ticket closes",
          "Filter CRM contacts by order count, spend, or product tag",
          "Export clean feedback scores by agent and issue category",
        ],
      },
    ],
    workflowTitle: "How an online order runs from Instagram comment to post-delivery CSAT",
    workflowSubtitle:
      "Automate routine storefront updates while keeping support teams ready for exceptions.",
    workflowSteps: [
      {
        step: "01",
        title: "Shopper comments or asks in chat",
        description:
          "An Instagram comment-to-DM trigger or WhatsApp inquiry launches a product lookup and shares catalog items.",
      },
      {
        step: "02",
        title: "Order creates and `/pay/$token` settles",
        description:
          "The buyer selects items or receives a `/pay/$token` payment link via Stripe, PayPal, or Manual verification.",
      },
      {
        step: "03",
        title: "Webhook sends shipping template",
        description:
          "Your fulfillment webhook hits Flow Builder and dispatches a Meta WhatsApp template with tracking details.",
      },
      {
        step: "04",
        title: "Returns escalate and trigger CSAT",
        description:
          "If a shopper needs an exchange, a Helpdesk ticket tracks the SLA to closure and collects a CSAT rating.",
      },
    ],
    outcomesTitle: "What retail and D2C teams achieve",
    outcomes: [
      "Shoppers complete custom and assisted orders inside WhatsApp instead of abandoning multi-step forms.",
      "Support agents see order history, payment status, and past tickets beside every incoming message.",
      "Webhook-driven shipping notifications cut 'Where is my order?' inbox volume.",
      "Peak holiday return queues stay under SLA with Flow Builder photo/order intake and ticket macros.",
      "VIP buyer segments receive targeted restock alerts with `/unsubscribe` compliance.",
    ],
    faqs: [
      {
        question: "Can our external storefront trigger WhatsApp order updates in SwiftChat?",
        answer:
          "Yes. Send order or cart events to a Flow Builder inbound HMAC webhook to dispatch Meta WhatsApp templates with order variables.",
      },
      {
        question: "Which payment gateways work for in-chat checkout?",
        answer:
          "SwiftChat supports Stripe, PayPal, Manual payment confirmation, and custom payment link redirects on `/pay/$token` pages.",
      },
      {
        question: "How does Instagram comment-to-DM help product launches?",
        answer:
          "When followers comment a keyword on a reel or post, SwiftChat automatically sends them a DM with the product link or starts a catalog flow.",
      },
      {
        question: "Can support agents separate return issues from pre-sale questions?",
        answer:
          "Yes. Returns open prioritized Helpdesk tickets with SLA tracking while pre-sale inquiries stay in the sales queue or deal pipeline.",
      },
    ],
    relatedSlugs: ["marketing-growth", "sales-revenue", "travel-hospitality"],
    ctaTitle: "Connect catalogs, recovery drips, and order support in one inbox",
    ctaSubtitle:
      "Run WhatsApp commerce, storefront webhooks, and Helpdesk SLAs from a single SwiftChat workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "healthcare-clinics",
    category: "solutions",
    navLabel: "Healthcare & Clinics",
    navDescription: "Patient reminders and slot booking.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Healthcare & Clinics — ${BRAND_NAME}`,
    metaDescription:
      "Schedule patient appointments in WhatsApp and Web Chat, sync Google Calendar availability, send localized pre-visit reminders, and protect records with RBAC and RLS.",
    eyebrow: "Solutions — By Industry",
    title: "Slot booking, localized reminders, and private patient threads",
    subtitle: `${BRAND_NAME} lets clinics and practices book patient appointments directly in WhatsApp or Web Chat, check live Google Calendar availability, send localized reminders, and protect intake records with PostgreSQL RLS and RBAC.`,
    heroImage: featureSharedInboxImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Enterprise Security",
    secondaryCtaHref: "/product/enterprise-security",
    metrics: [
      {
        value: "3",
        label: "Booking flow actions",
        note: "Create, cancel, or send scheduling links mid-conversation",
      },
      {
        value: "2-way",
        label: "Google Calendar sync",
        note: "Check practitioner busy slots and write confirmed visits cleanly",
      },
      {
        value: "Localized",
        label: "Pre-visit reminders",
        note: "Automated booking confirmations and reminders in patient languages",
      },
      {
        value: "RLS + 2FA",
        label: "Strict role boundaries",
        note: "Separate reception, billing, and provider access inside PostgreSQL",
      },
    ],
    capabilitiesTitle: "Built for front-desk scheduling and multi-practitioner clinics",
    capabilitiesSubtitle:
      "Reduce missed visits and phone hold times while keeping clinical notes and payment links cleanly organized.",
    capabilities: [
      {
        icon: "calendar-clock",
        title: "In-chat appointment booking and rescheduling",
        description:
          "Let patients pick open practitioner slots via public booking pages or Flow Builder `create`, `cancel`, and `send_link` nodes.",
        bullets: [
          "Configure practitioner availability windows, buffers, and durations",
          "Send one-tap reschedule or cancellation links in WhatsApp",
          "Prevent double-booking against live clinic schedules",
        ],
      },
      {
        icon: "globe",
        title: "Two-way Google Calendar synchronization",
        description:
          "Read busy blocks from connected practitioner Google Calendars and write confirmed clinic appointments back automatically.",
        bullets: [
          "Per-practitioner Google Calendar OAuth connection",
          "Immediate slot release when a patient cancels in chat",
          "Consistent view across reception desks and practitioner mobile apps",
        ],
      },
      {
        icon: "clock",
        title: "Localized confirmations and visit reminders",
        description:
          "Dispatch automated WhatsApp, SMS, or email reminders ahead of scheduled visits in the patient's preferred language.",
        bullets: [
          "Localized booking notification templates per language",
          "Pre-visit preparation instructions attached to reminders",
          "Include meeting links automatically for telehealth consultations",
        ],
      },
      {
        icon: "file-text",
        title: "Consultation fees and browser video calls",
        description:
          "Collect pre-booking or post-booking Stripe consultation deposits and launch browser video rooms right from the chat thread.",
        bullets: [
          "Optional pre-visit or post-visit Stripe checkout on bookings",
          "Shareable browser audio/video room links with optional translation",
          "Invoice and receipt tracking tied to the patient contact",
        ],
      },
      {
        icon: "lock",
        title: "Private internal notes and provider RBAC",
        description:
          "Keep internal triage notes separate from patient replies and restrict records using 20-module RBAC and Service Provider scopes.",
        bullets: [
          "Internal notes are never transmitted to WhatsApp or SMS",
          "Restrict billing, exports, and admin panels from reception roles",
          "Enforce workspace isolation at the PostgreSQL RLS layer",
        ],
      },
      {
        icon: "shield-check",
        title: "2FA, backups, and self-hosting option",
        description:
          "Require 2FA for clinic staff, run encrypted exports in Data Protection, or deploy SwiftChat on your own infrastructure.",
        bullets: [
          "TOTP 2FA and mobile biometric/PIN LockGate for staff phones",
          "Scheduled and on-demand Data Protection backups",
          "Self-hosted deployment path for strict local data residency",
        ],
      },
    ],
    workflowTitle: "How a patient moves from WhatsApp inquiry to completed visit",
    workflowSubtitle: "Front-desk staff and automated booking nodes share one live schedule.",
    workflowSteps: [
      {
        step: "01",
        title: "Patient messages WhatsApp or Web Chat",
        description:
          "Flow Builder greets the patient, answers clinic hours or preparation FAQs, and collects preferred department.",
      },
      {
        step: "02",
        title: "Slot books against Google Calendar",
        description:
          "The patient picks an open slot via `send_link` or interactive flow, checking Google Calendar availability in real time.",
      },
      {
        step: "03",
        title: "Localized reminders and telehealth link send",
        description:
          "SwiftChat sends confirmation, optional Stripe deposit link, and pre-visit reminders in the patient's language.",
      },
      {
        step: "04",
        title: "Staff coordinate via private notes",
        description:
          "Reception and providers log internal notes, complete the in-person or video visit, and schedule follow-up recalls.",
      },
    ],
    outcomesTitle: "Measurable improvements for clinics and diagnostic centers",
    outcomes: [
      "Patients book and reschedule visits over WhatsApp without waiting on phone queues.",
      "Automated pre-visit reminders reduce no-shows and unfilled practitioner slots.",
      "Front-desk teams see every past message, booking, and invoice on one patient profile.",
      "Receptionists cannot leak internal triage notes because internal entries never leave the workspace.",
      "Multi-branch clinics operate separate workspaces or department queues under strict RLS isolation.",
    ],
    faqs: [
      {
        question: "Can patients cancel or reschedule an appointment inside WhatsApp?",
        answer:
          "Yes. Flow Builder supports native `create`, `cancel`, and `send_link` booking nodes, and confirmation messages can include rescheduling links.",
      },
      {
        question: "Does SwiftChat sync with doctors' existing Google Calendars?",
        answer:
          "Yes. Two-way Google Calendar sync checks busy slots before showing availability and updates calendars when appointments are booked or canceled.",
      },
      {
        question: "Can clinics collect consultation fees before confirming a slot?",
        answer:
          "Yes. Appointment configurations support pre-booking and post-booking Stripe checkout alongside telehealth video room links.",
      },
      {
        question: "Can we self-host SwiftChat to meet regional data residency rules?",
        answer:
          "Yes. Clinics can deploy SwiftChat on their own cloud infrastructure while keeping all PostgreSQL RLS, RBAC, 2FA, and Data Protection backup tools.",
      },
    ],
    relatedSlugs: ["team-roles", "travel-hospitality", "real-estate-education"],
    ctaTitle: "Simplify patient scheduling and reminders on WhatsApp",
    ctaSubtitle:
      "Connect practitioner calendars, booking flows, and localized patient reminders in one secure workspace.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "real-estate-education",
    category: "solutions",
    navLabel: "Real Estate & Education",
    navDescription: "Lead capture and enrollment workflows.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Real Estate & Education — ${BRAND_NAME}`,
    metaDescription:
      "Route property and course inquiries from WhatsApp, Instagram, and vCards, answer brochure FAQs with AI, schedule tours, and track applicants in Kanban pipelines.",
    eyebrow: "Solutions — By Industry",
    title: "Capture inquiries, book tours, and manage long-cycle pipelines",
    subtitle: `${BRAND_NAME} helps brokerages, universities, and training institutes capture leads from Meta ads, Instagram, and /v/$slug vCards, answer brochure questions from Knowledge Base PDFs, schedule campus or property tours, and track deals to signed enrollment or lease.`,
    heroImage: stepperFlowImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Workflow Automation",
    secondaryCtaHref: "/product/workflow-automation",
    metrics: [
      {
        value: "KB AI",
        label: "PDF & brochure answers",
        note: "Answer fee, syllabus, or floor-plan questions from uploaded docs",
      },
      {
        value: "/v/$slug",
        label: "Advisor digital vCards",
        note: "Shareable agent and counselor cards that feed straight into Leads",
      },
      {
        value: "Drips",
        label: "Multi-week follow-ups",
        note: "Scheduled nurturing sequences that stop when applicants reply",
      },
      {
        value: "Kanban",
        label: "Stage-by-stage tracking",
        note: "Track inquiries from tour booked to application or lease signed",
      },
    ],
    capabilitiesTitle: "Built for consultative sales and admissions teams",
    capabilitiesSubtitle:
      "Keep every brochure request, tour slot, application document, and advisor follow-up attached to one contact record.",
    capabilities: [
      {
        icon: "graduation-cap",
        title: "Multi-channel inquiry and vCard capture",
        description:
          "Collect leads from WhatsApp, Instagram DM, Facebook Messenger, Web Chat pre-chat forms, and advisor `/v/$slug` digital cards.",
        bullets: [
          "Tag incoming prospects by property listing, campus, or program",
          "Capture custom fields for budget, intake term, or bedroom count",
          "Route inquiries automatically by territory or program counselor",
        ],
      },
      {
        icon: "bot",
        title: "Knowledge Base AI for brochures and FAQs",
        description:
          "Upload course catalogs, fee tables, eligibility rules, or property fact sheets so AI chatbots answer common questions 24/7.",
        bullets: [
          "Powered by Gemini, OpenAI, Anthropic, or Groq vector embeddings",
          "Send PDF brochures or floor plans directly inside WhatsApp",
          "Escalate complex scholarship or financing questions to advisors",
        ],
      },
      {
        icon: "calendar-clock",
        title: "Property viewing and campus tour booking",
        description:
          "Send live booking slots inside chat so prospects schedule site visits, model-home tours, or admissions interviews.",
        bullets: [
          "Two-way Google Calendar sync for agents and admissions staff",
          "Automated WhatsApp location and reminder messages before tours",
          "Optional telehealth-style video walkthrough links for remote buyers",
        ],
      },
      {
        icon: "workflow",
        title: "Reply-aware follow-up drip sequences",
        description:
          "Stay in touch across weeks of consideration with scheduled check-ins that automatically exit when the prospect replies or books.",
        bullets: [
          "Trigger drips on brochure download or unscheduled inquiry",
          "Send Meta WhatsApp templates when the 24-hour window closes",
          "Halt sequences immediately upon tour booking or agent reply",
        ],
      },
      {
        icon: "trending-up",
        title: "Kanban pipeline and itemized Quotes",
        description:
          "Track every buyer or applicant through custom Kanban stages and share `/q/$token` fee quotes or reservation invoices in chat.",
        bullets: [
          "Custom stages from New Inquiry through Tour, Application, and Won",
          "Collect application or booking deposits via `/pay/$token`",
          "Assign overdue follow-up tasks on web and mobile apps",
        ],
      },
      {
        icon: "users",
        title: "Team visibility and branch workspaces",
        description:
          "Run separate regional branches or campuses with isolated workspaces, or restrict agents to their own assigned leads via RBAC.",
        bullets: [
          "Ownership-scoped CRM permissions for independent agents",
          "Manager scorecards comparing response times and tour conversions",
          "Full mobile CRM access for brokers and counselors on site",
        ],
      },
    ],
    workflowTitle: "How an inquiry turns into a booked tour and signed commitment",
    workflowSubtitle: "Combine instant brochure answers with structured human follow-up.",
    workflowSteps: [
      {
        step: "01",
        title: "Prospect messages from ad or vCard",
        description:
          "An ad click-to-WhatsApp, Instagram DM, or `/v/$slug` card creates a Lead tagged with the exact listing or program.",
      },
      {
        step: "02",
        title: "AI shares facts and qualifies fit",
        description:
          "Knowledge Base AI answers fee or floor-plan questions while Flow Builder captures intake date, budget, or location.",
      },
      {
        step: "03",
        title: "Tour slot books on Google Calendar",
        description:
          "The prospect selects an open viewing or counseling slot and receives localized WhatsApp reminders.",
      },
      {
        step: "04",
        title: "Advisor closes on Kanban and collects fee",
        description:
          "The counselor advances the Deal stage, sends a `/q/$token` fee quote or `/pay/$token` deposit link, and marks the deal won.",
      },
    ],
    outcomesTitle: "Operational results for brokerages and admissions offices",
    outcomes: [
      "Prospective buyers and students get accurate answers from uploaded PDFs at night instead of waiting until Monday.",
      "Field agents carry their active leads, tasks, and tour schedules in the mobile app between site visits.",
      "Long admissions or home-buying cycles stay warm via drip sequences without manual spreadsheet reminders.",
      "Managers see which campaigns and advisor vCards generate booked tours and paid deposits.",
      "Multi-campus or multi-city franchises keep local leads isolated in dedicated workspaces.",
    ],
    faqs: [
      {
        question:
          "Can the AI chatbot answer questions directly from our course catalogs or property PDFs?",
        answer:
          "Yes. Upload documents to the Knowledge Base and SwiftChat generates embeddings so bots answer prospect questions from your verified material.",
      },
      {
        question: "How do brokers or admissions counselors share their contact details offline?",
        answer:
          "Each team member can publish a `/v/$slug` digital vCard with QR sharing, direct WhatsApp launch, and booking links that feed straight into Leads.",
      },
      {
        question: "Can field agents see only their own leads while managers see the whole branch?",
        answer:
          "Yes. Role permissions in the 20-module RBAC system support ownership-scoped lead and deal visibility enforced by PostgreSQL RLS.",
      },
      {
        question: "What happens if an applicant stops replying after downloading a brochure?",
        answer:
          "You can enroll them in a timed drip sequence that sends helpful follow-up templates and exits automatically once they reply or book a tour.",
      },
    ],
    relatedSlugs: ["sales-revenue", "healthcare-clinics", "marketing-growth"],
    ctaTitle: "Convert more property and admissions inquiries without manual chasing",
    ctaSubtitle:
      "Combine Knowledge Base AI, tour booking, drip follow-ups, and Kanban pipelines in SwiftChat.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
  {
    slug: "travel-hospitality",
    category: "solutions",
    navLabel: "Travel & Hospitality",
    navDescription: "24/7 concierge and itinerary support.",
    status: "published",
    showInMegaNav: true,
    metaTitle: `Travel & Hospitality — ${BRAND_NAME}`,
    metaDescription:
      "Support international guests across WhatsApp, LINE, WeChat, Viber, and Telegram with 24/7 AI chatbots, live translated calls, booking alerts, and SLA escalation.",
    eyebrow: "Solutions — By Industry",
    title: "Multilingual concierge and 24/7 guest support across borders",
    subtitle: `${BRAND_NAME} equips hotels, tour operators, and travel agencies with regional messaging channels (WhatsApp, LINE, WeChat, Viber, Telegram), 24/7 Knowledge Base AI bots, translated voice/video calls, and priority concierge escalations.`,
    heroImage: featureAiStudioImg,
    primaryCtaLabel: "Start free trial",
    primaryCtaHref: "/auth?mode=sign-up",
    secondaryCtaLabel: "Explore Omnichannel Inbox",
    secondaryCtaHref: "/product/omnichannel-inbox",
    metrics: [
      {
        value: "16+",
        label: "Global guest channels",
        note: "WhatsApp, LINE, WeChat, Viber, Telegram, Instagram, SMS, and Email",
      },
      {
        value: "Live",
        label: "Translated voice & video",
        note: "Browser call rooms with live speech translation for global guests",
      },
      {
        value: "24/7",
        label: "Off-hours AI coverage",
        note: "Knowledge Base bots answer check-in, transfer, and policy questions",
      },
      {
        value: "SLA",
        label: "Urgent concierge routing",
        note: "Escalate delayed flights or room issues to duty staff with timers",
      },
    ],
    capabilitiesTitle: "Built for cross-timezone guest and traveler communication",
    capabilitiesSubtitle:
      "Meet travelers on the messaging app installed on their phone and bridge language gaps without hiring separate regional desks.",
    capabilities: [
      {
        icon: "plane",
        title: "Regional messaging channels in one desk",
        description:
          "Reply to WhatsApp, LINE, WeChat, Viber, Telegram, Instagram DM, SMS, and Email threads from one shared hospitality inbox.",
        bullets: [
          "Route guests on their preferred regional app into one queue",
          "Keep flight, booking, and room metadata attached to the contact",
          "Sync unread badges and quick actions to duty-manager mobile apps",
        ],
      },
      {
        icon: "sparkles",
        title: "Multi-language AI Reply Assistant and bots",
        description:
          "Translate inbound guest messages, draft polite replies across languages, and run 24/7 chatbots backed by property policies.",
        bullets: [
          "Support Gemini, OpenAI, Anthropic, or Groq models per workspace",
          "Upload check-in, baggage, visa, and local transfer guides to Knowledge Base",
          "Transcribe guest voice notes automatically before replying",
        ],
      },
      {
        icon: "messages-square",
        title: "Live translated audio and video calls",
        description:
          "Launch a browser audio or video call room directly in chat with live translated transcripts when guests need immediate verbal help.",
        bullets: [
          "No guest app install needed—opens via a shared chat link",
          "Live translated captioning between guest and concierge",
          "Automatic post-call summary and follow-up task creation",
        ],
      },
      {
        icon: "calendar-clock",
        title: "Transfers, excursions, and check-in scheduling",
        description:
          "Confirm airport pickups, spa slots, and guided tour times with two-way Google Calendar sync and localized reminders.",
        bullets: [
          "Book or cancel concierge slots inside Flow Builder",
          "Collect excursion deposits via `/pay/$token` Stripe or PayPal links",
          "Send automated check-in instructions ahead of arrival",
        ],
      },
      {
        icon: "life-buoy",
        title: "Urgent SLA escalation for on-trip issues",
        description:
          "Detect urgent keywords like flight delays, lockouts, or cancellations and escalate immediately to high-priority Helpdesk queues.",
        bullets: [
          "Separate VIP or urgent SLA timers from routine pre-trip questions",
          "Internal @mention notes to coordinate housekeeping or drivers",
          "Automated CSAT surveys triggered after checkout or trip end",
        ],
      },
      {
        icon: "building-2",
        title: "Multi-property and partner workspaces",
        description:
          "Manage multiple resorts, branch offices, or destination DMCs in isolated workspaces with local branding and regional staff access.",
        bullets: [
          "Each property keeps its own WhatsApp numbers, templates, and themes",
          "Supervisors switch across properties with one login",
          "Localized UI so local staff work in their enabled language",
        ],
      },
    ],
    workflowTitle: "How guest communication runs from booking to post-trip review",
    workflowSubtitle: "Keep pre-arrival prep automated and urgent on-trip help immediate.",
    workflowSteps: [
      {
        step: "01",
        title: "Booking triggers pre-arrival flow",
        description:
          "A reservation webhook or agent triggers a localized WhatsApp/LINE template with check-in details and transfer options.",
      },
      {
        step: "02",
        title: "24/7 bot handles routine questions",
        description:
          "Knowledge Base AI answers Wi-Fi, breakfast, or luggage storage questions across timezones and guest languages.",
      },
      {
        step: "03",
        title: "Urgent requests escalate to duty staff",
        description:
          "Flight changes or room issues open a priority Helpdesk ticket and alert the on-duty team on desktop and mobile.",
      },
      {
        step: "04",
        title: "Post-stay CSAT closes the loop",
        description:
          "Closing the thread or completing checkout sends a quick rating prompt and tags feedback by property and staff member.",
      },
    ],
    outcomesTitle: "Why hospitality and travel desks consolidate on SwiftChat",
    outcomes: [
      "International travelers message on WhatsApp, LINE, WeChat, or Telegram while staff answer from one inbox.",
      "Front-desk teams handle foreign-language inquiries accurately with AI translation and live translated calls.",
      "Automated pre-arrival reminders cut repetitive check-in and transfer direction questions.",
      "On-trip emergencies stand out immediately with priority SLA timers and mobile notifications.",
      "Hotel groups isolate each property's channels, bookings, and staff permissions cleanly.",
    ],
    faqs: [
      {
        question: "Which messaging apps common with international travelers are supported?",
        answer:
          "SwiftChat supports WhatsApp (Cloud API and QR), LINE, WeChat, Viber, Telegram, Instagram DM, Messenger, SMS, Email, and Web Chat.",
      },
      {
        question: "How do staff communicate verbally when a guest speaks another language?",
        answer:
          "Agents can share a one-click browser audio or video call room link inside the chat with live translated transcript overlays during the call.",
      },
      {
        question: "Can the chatbot handle questions overnight when the concierge desk is closed?",
        answer:
          "Yes. Business-hours routing lets Knowledge Base AI bots answer routine questions overnight and hand urgent tickets to morning or duty staff.",
      },
      {
        question: "Can a hotel chain separate data for each property?",
        answer:
          "Yes. Multi-tenant workspaces isolate channels, guest lists, bookings, and staff roles per property while allowing managers to switch between them.",
      },
    ],
    relatedSlugs: ["healthcare-clinics", "ecommerce-retail", "multi-workspace-ops"],
    ctaTitle: "Deliver 24/7 multilingual guest care from one concierge inbox",
    ctaSubtitle:
      "Connect global channels, Knowledge Base AI, booking reminders, and priority SLAs in SwiftChat.",
    ctaButtonLabel: "Start free trial",
    ctaButtonHref: "/auth?mode=sign-up",
  },
];

export const SOLUTIONS_PAGES_BY_SLUG: Record<string, MarketingPageDefinition> = Object.fromEntries(
  SOLUTIONS_PAGES.map((page) => [page.slug, page]),
);

export const SOLUTIONS_ICON_BY_SLUG: Record<string, MarketingIconKey> = Object.fromEntries(
  SOLUTIONS_PAGES.map((page) => [page.slug, page.capabilities[0]?.icon ?? "sparkles"]),
);

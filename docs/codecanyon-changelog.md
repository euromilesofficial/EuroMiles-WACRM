<!-- Extracted from the documentation portal: index.html#doc-codecanyon-changelog -->

# EuroMilesCRM — Versioned Changelog

> Canonical changelog for the CodeCanyon listing and in-app update feed. Version format: `MAJOR.MINOR.PATCH` with semver-style milestones.

---

## v1.0.0 — Initial CodeCanyon Release

**Release date:** 2026-07-22 **Status:** Stable / Production-ready

### Core platform

- Multi-tenant workspace architecture with isolated PostgreSQL data per workspace
- Row-Level Security (RLS) enabled on every `public` table
- Role-based access control via `user_roles` + `has_role()` security-definer function
- 7 built-in roles: Owner, Admin, Manager, Agent, Sales, Marketer, Developer
- Audit logging and immutable security events
- Session pinning, account lockouts, and TOTP 2FA support
- HMAC-signed webhooks with SHA-256 verification
- Rate limiting (per-key and per-IP token buckets)
- IP allowlists and CORS whitelist per tenant
- Encrypted secrets at rest; no secrets in the repo
- White-label branding: logo, colors, domain, and email sender per workspace
- Progressive Web App (PWA) with installable experience and push notifications
- Super Admin dashboard for tenant, plan, and platform health management
- Docker + docker-compose bundle for self-hosting
- Health check endpoint at `/api/public/health`

### WhatsApp Cloud API

- Official Meta WhatsApp Cloud API integration with WABA management
- Message templates library (CRUD, drafts, categories, approval status)
- 6-step template wizard with header, body, footer, buttons, and variables
- Secure webhook processing with HMAC-SHA256 signature verification
- Auto-reply engine for inbound WhatsApp messages
- E.164 phone normalization and contact matching rules
- Bulk contact re-matching job
- WhatsApp commerce catalog sync and product collections
- Media upload, download, and CDN-ready re-hosting
- Async delivery outbox and status tracking

### Omnichannel inbox

- Unified inbox supporting WhatsApp, Instagram, Messenger, Telegram, Email, SMS, and Live Chat
- Conversation list with search, filters, date range, and unread toggle
- Real-time updates via Supabase Realtime with workspace-scoped channels
- Star, pin, resolve, archive, and assign with keyboard shortcuts
- Message sending states: sending, delivered, read, failed with retry
- Attachments, media previews, thumbnails, and upload progress
- Optimistic UI updates and persistent conversation read state
- Bulk re-link conversations action

### CRM & sales

- Contact and company management with custom fields, tags, notes, and tasks
- Customer activity timeline and engagement metrics
- AI-generated customer insights using Gemini 1.5 Flash
- Sales pipelines with Kanban board, deal stages, and forecasting
- Quotes, invoices, and order management
- Duplicate action and restore-from-trash flow
- Lead scoring and AI sales assistant
- Birthday reminders and task due-date notifications

### Marketing

- Campaign wizard with segmentation, templates, and scheduling
- Broadcast campaigns with enqueue, pause, resume, and cancel
- A/B testing framework and drip sequences
- Append recipients to running or scheduled campaigns without duplicates
- Campaign analytics dashboard

### Automation & workflows

- Visual no-code workflow builder (React Flow)
- Omnichannel trigger and action nodes
- Async validation for duplicate workflow names
- Execution ceilings and reliability dashboard
- Chatbot lifecycle webhooks with delivery logs
- Routing rule tester with sample contact simulation

### AI & chatbots

- AI provider engine supporting multiple providers
- AI reply assistant and conversation intelligence
- RAG-powered Knowledge Base with pgvector
- Visual chatbot builder and marketplace
- Chatbot install flow with permissions and workspace selection
- Template diff preview and compatibility signals
- Test chat flow immediately after creation
- Soft-delete + trash with restore and bulk actions
- Role-based chatbot permissions

### Client portal & widgets

- Embeddable live chat widget (420×600px) with minimize/maximize
- Appearance customizer with live preview
- Widget analytics dashboard with Recharts KPIs
- Install snippet generator (HTML, NPM, React, JSON)
- Widget scheduling with timezone-aware active hours
- Client Portal with inbox, tickets, bookings, and documents
- Unread indicators and notification sounds
- File and image attachments in chat
- Real-time unread counts via Supabase Realtime
- Persistent conversation read state across devices

### Helpdesk & bookings

- Ticket management with SLA tracking and priority queues
- Helpdesk routing and automated assignment
- Appointment booking and scheduling assistant
- Knowledge base articles for self-service

### Commerce

- Products, inventory, brands, promotions, and shipping
- Orders, payment links, and checkout
- CSV import for products
- WhatsApp Catalog integration

### Business intelligence

- Analytics dashboards for conversations, campaigns, and widgets
- KPI grids and conversion funnels
- Platform health and API analytics

### Settings & billing

- Settings pages: General, Members, Security, Billing, Data
- Profile photo upload with cropping and Supabase Storage persistence
- Invitation flow with role-based workspace invites
- Billing integration ready for Paddle (Merchant of Record)
- Data export, retention policies, and workspace deletion controls

### Documentation

- Complete developer documentation portal at `/docs/index.html`
- 12 sections: Introduction, Installation, Build & Deployment, Structure, Configuration, Features, Demo Mode, Setup Wizard, Changelog, Troubleshooting, FAQ, and API Reference
- Full-text search, copy-to-clipboard code blocks, and responsive mobile menu
- CodeCanyon preview image and listing asset pack

---

## v1.0.1 — Inbox & UI Polish

**Release date:** 2026-07-29 (planned)

### Fixed

- Real-time listeners now strictly tenant-scoped to prevent cross-workspace updates
- Optimistic updates for conversation read state zero out unread dots immediately
- UI layout fixes for `/inbox` badge counts and header quick-actions
- Standardized `max-w-7xl` page wrappers across settings and commerce modules
- Fixed blank pages in Settings caused by DB column mismatches

### Improved

- Keyboard shortcuts now active across inbox, global search, and command palette
- Attachment dialogs converted to modal dialogs for better UX
- Delete message confirmation modal added
- Date/time pickers migrated to shadcn/ui components across 20+ files
- Icon/avatar sizes standardized to `w-9 h-9`

---

## v1.1.0 — Commerce & Campaign Hardening

**Release date:** 2026-08-12 (planned)

### Added

- Full commerce order lifecycle with status transitions
- Inventory adjustment history and low-stock alerts
- Promotion math engine with discount stacking rules
- Shipping provider integration hooks
- Brand management with logo upload
- CSV export for products and orders
- Campaign recipient segmentation by tags and custom fields

### Fixed

- Commerce and campaign sub-pages no longer render blank due to route conflicts
- WhatsApp Templates drafts page now fetches real data with loading/error states
- Campaign enqueue logic allows appending to running/scheduled campaigns safely

---

## v1.2.0 — Chatbot Marketplace & Permissions

**Release date:** 2026-08-26 (planned)

### Added

- Chatbot marketplace hero stats and real-time counts
- Compatibility panel showing WhatsApp plans, languages, and data policies
- Install template dialog with 3-step flow (permissions → workspace → install)
- Diff panel comparing new installation to existing chatbots with the same name
- Re-enable action for disabled template bots
- Role-based chatbot permissions enforced in UI and API
- Webhook lifecycle events for chatbot created/updated/paused/restored/deleted

---

## v1.3.0 — Integrations & Settings

**Release date:** 2026-09-09 (planned)

### Added

- Integrations marketplace with top-level tabs and category counts
- Provider detail and install pages with back navigation
- Connect/disconnect flow for OAuth and API key integrations
- Per-integration webhook configuration, event selection, and secret rotation
- Audit logging for install, connect, disconnect, and webhook events
- Settings parent menu with General, Members, Security, Billing, and Data
- Profile photo upload with cropping and header avatar sync

---

## v1.4.0 — Client Portal & Helpdesk

**Release date:** 2026-09-23 (planned)

### Added

- Full client portal chat inbox with search, filters, and date range
- Message sending states and retry for failed sends in portal and widget
- Image and file attachments with upload progress and previews
- Unread message indicators and notification sounds in widget
- Persistent conversation read state across devices
- Helpdesk SLA management and routing rules tester
- Knowledge Base articles for client self-service

---

## v1.5.0 — Documentation & Onboarding

**Release date:** 2026-10-07 (planned)

### Added

- Complete documentation portal (`/docs/index.html`)
- API reference section with endpoints, examples, and webhook verification
- Copy-to-clipboard buttons on all code blocks with toast feedback
- Full-text search across all documentation sections
- Documentation link added to sidebar and app header
- Setup wizard with validation, security locks, and recovery SQL
- CodeCanyon preview image and listing asset pack

---

## Roadmap

- Native mobile apps (Expo project scaffold already included in `/mobile/`)
- Plugin SDK and marketplace extension submission flow
- Advanced BI with custom reports and scheduled exports
- Two-way email sync (Gmail / Microsoft 365)
- Voice / call channel integration
- Advanced AI agents with tool use
- Marketplace add-on store for chatbot templates

---

## Versioning policy

- **MAJOR** — breaking architectural changes, new major channel rewrites, or migration-required schema updates
- **MINOR** — new feature modules, new integrations, or significant UX redesigns
- **PATCH** — bug fixes, security patches, and small UI/UX improvements
- Deprecations are announced at least one minor version in advance
- Public API versions are maintained for at least 12 months after deprecation

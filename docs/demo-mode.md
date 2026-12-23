<!-- Extracted from the documentation portal: index.html#doc-demo-mode -->

# Environment Mode System — Demo vs Production

EuroMilesCRM ships with a single, centralized mode system that flips the entire application between **Demo** and **Production** behavior from one env var. No code changes are needed to switch.

## 1. Configuration

Set in `.env` (or your hosting platform's env store):

```
# preferred
      APP_MODE=demo            # or "production"
      VITE_APP_MODE=demo       # client bundle needs the VITE_ variant

      # legacy aliases (still honored)
      DEMO_MODE=true
      VITE_DEMO_MODE=true
```

Rules:

- If `APP_MODE` (or `VITE_APP_MODE`) is set, it wins.
- Otherwise, truthy `DEMO_MODE` / `VITE_DEMO_MODE` selects demo.
- Otherwise, mode is **production**.

## 2. Central APIs

Client (`src/lib/demo/mode.ts`):

| API | Purpose |
| --- | --- |
| `isDemoMode()` / `isProductionMode()` | boolean predicates |
| `APP_MODE` / `DEMO_MODE_ENABLED` | constants resolved at load |
| `canCreate/Update/Delete/Restore/Duplicate/Import/Bulk/Execute/ChangeSettings/Read/Export` | fine-grained capability checks |
| `demoGuard("Delete customer")` | imperative early-return; toasts + logs when blocked |
| `productionGuard(label)` | symmetric helper for prod-only features |
| `useDemoGuard()` | React hook; returns `{ enabled, isDemoSession, guard, canCreate, canUpdate, canDelete }` |
| `getBlockedLog()` | in-memory client log (last 100 blocked attempts) |

Server (`src/lib/demo/mode.server.ts`):

| API | Purpose |
| --- | --- |
| `serverAppMode()` / `isServerDemoMode()` / `isServerProductionMode()` | request-time env resolution |
| `demoWriteGuard(label)` | TanStack **function middleware** — attach to any write server fn |
| `assertNotDemo(label)` | throw-guard for raw server routes and edge handlers |
| `DemoModeBlockedError` | user-safe error (`status=423`, `code="DEMO_MODE_BLOCKED"`) |

## 3. Applying the guard

### 3a. Client destructive handler

```tsx
import { useDemoGuard } from "@/lib/demo/mode";

      function DeleteBtn({ id }: { id: string }) {
        const { guard } = useDemoGuard();
        async function onClick() {
          if (!guard("Delete customer")) return;   // toasts + logs, no-ops in prod
          await api.customers.delete(id);
        }
        return <button onClick={onClick}>Delete</button>;
      }
```

Or gate rendering:

```tsx
import { canDelete } from "@/lib/demo/mode";
      {canDelete() && <DeleteBtn id={id} />}
```

### 3b. Server function (recommended pattern)

```ts
import { createServerFn } from "@tanstack/react-start";
      import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
      import { demoWriteGuard } from "@/lib/demo/mode.server";

      export const deleteCustomer = createServerFn({ method: "POST" })
        .middleware([requireSupabaseAuth, demoWriteGuard("Delete customer")])
        .inputValidator(schema)
        .handler(async ({ data, context }) => { /* ... */ });
```

Order matters: `requireSupabaseAuth` first (so the log carries `userId`), then `demoWriteGuard`.

### 3c. Server route (`src/routes/api/**`)

```ts
import { assertNotDemo } from "@/lib/demo/mode.server";

      export const Route = createFileRoute("/api/plugins/install")({
        server: {
          handlers: {
            POST: async ({ request }) => {
              assertNotDemo("Install plugin");
              // ...normal handler
            },
          },
        },
      });
```

### 3d. Webhooks, cron, background jobs

Same pattern — call `assertNotDemo("...")` at the top of any handler that mutates state. Read-only webhooks (delivery receipts, analytics ingest) should not be blocked; call the guard only for state-changing branches.

## 4. Server error contract

`DemoModeBlockedError` produces:

```
status: 423
      code:   "DEMO_MODE_BLOCKED"
      message: "Demo Mode is enabled. <Action> is disabled in the live demonstration."
```

The message is user-safe and matches the client toast, so surfacing `err.message` from generic error handlers gives a consistent UX. No stack traces are exposed.

## 5. Logging

Blocked attempts are logged **only in demo mode**:

- Client: `console.info("[demo] blocked", { action, source, at, path })` plus in-memory ring buffer via `getBlockedLog()`.
- Server: single-line JSON `[demo.blocked] { action, endpoint, method, userId, ip, ua, at }` — pick up in your log aggregator by the prefix.

In production, both paths are inert (guards short-circuit before any log call).

## 6. UI surfaces automatically driven by APP_MODE

| Surface | Behavior |
| --- | --- |
| `/auth` demo-credentials picker | mounted only when `DEMO_MODE_ENABLED` |
| `/demo-login` route | `beforeLoad` redirects to `/auth` in production |
| Global "Demo Mode" banner (`__root.tsx`) | only mounts in demo mode; visible for demo sessions |
| `useDemoGuard()` toasts | inert in production |

## 7. Coverage report (what to wrap)

The primitives above are drop-in. Below is the audit of write surfaces that should get `demoWriteGuard(...)` (server) and/or `useDemoGuard()` (client). Each row lists the module and the label to use so toasts + logs read well.

### CRM

- `contacts` create/update/delete/import — "Save contact", "Delete contact", "Import contacts"
- `companies` — "Save company", "Delete company"
- `leads` — "Save lead", "Delete lead", "Convert lead"
- `deals` — "Save deal", "Delete deal", "Move deal stage"
- `activities`, `notes` — "Save note", "Delete note"
- `crm_tags`, `crm_segments` — "Save tag/segment", "Delete tag/segment"
- `custom_field_definitions` — "Save custom field", "Delete custom field"

### Inbox / Messaging

- `conversations` bulk update / assign / delete — "Update conversation", "Delete conversation"
- `messages` send / delete — "Send message", "Delete message"
- `message_templates`, `wa_templates` — "Save template", "Delete template"
- `channel_accounts`, `inboxes` — "Connect channel", "Delete inbox"
- WhatsApp media upload (`src/routes/api/whatsapp/**`) — `assertNotDemo("Upload media")`
- Webhook receivers (Meta/Instagram/Messenger) — leave receive path enabled; block state-changing branches (e.g. auto-reply send-back) with `assertNotDemo`.

### Commerce

- `commerce_orders`, `commerce_carts`, `commerce_promotions`, `commerce_inventory*` — all create/update/delete
- Payment link create/refund — "Create payment link", "Refund payment"

### Billing

- `billing_invoices`, `billing_documents`, `billing_customers`, `billing_automation_config` — all writes
- Stripe/Paddle webhook handlers — block plan mutation branches only

### Marketing / Automation

- `campaigns`, `drip_sequences`, `automations`, `assignment_rules` — save/delete/enable
- Campaign dispatch queue enqueue — "Send campaign"
- Workflow builder save/publish/delete — "Save workflow", "Delete workflow"

### Chatbots

- `chatbots`, `chatbot_prompts`, `chatbot_flow_versions`, `chatbot_templates` — all writes
- Chatbot deploy / webhook create — "Deploy chatbot", "Save webhook"

### Booking / Calendar

- `booking_event_types`, `booking_pages`, `booking_appointments` — save/cancel/delete
- Calendar sync connect/disconnect

### Helpdesk / KB

- Ticket create/assign/close (via conversation surfaces above)
- `kb_articles`, `kb_categories`, `kb_collections` — publish/update/delete

### Files & Storage

- `files` upload/delete, avatar upload, portal attachments — "Upload file", "Delete file"

### Admin / Super Admin

- `organizations`, `workspaces`, membership changes — "Save workspace", "Delete workspace"
- `user_roles` add/remove — "Change role"
- `api_keys`, `ip_allowlists`, `data_retention_policies` — save/delete
- Plugin install/update/remove — `assertNotDemo("Install plugin")` etc.
- Theme install/update/remove — same pattern
- License activate/deactivate — same pattern
- SMTP / Storage / Webhook settings — "Update SMTP settings", etc.
- Backup schedule create / restore / DB reset — **always block in demo**
- Migrations run from the install wizard — `/install` should be inert in demo (redirect to `/auth`).

### Background jobs / cron / queues

- Any pg_cron endpoint under `/api/public/cron/*` — call `assertNotDemo` for write branches.
- Outbox dispatcher (`message_outbox`), campaign dispatcher — same.
- Export jobs are allowed (read-only side effect); imports are blocked.

### Allowed in demo (never gate)

- Login / logout, view pages, search, filter, sort, pagination
- Analytics dashboards, BI reports, KPI snapshots
- Theme / language / dark-mode switching
- Navigation, documentation, previews
- Read APIs (`GET` handlers, `SELECT` server fns)
- Exports (CSV/PDF of data the user can already see)

## 8. Switching modes

Change `.env`:

```
APP_MODE=production
      VITE_APP_MODE=production
```

Restart the app. Every guard becomes a no-op; the banner, demo-credentials UI, and `/demo-login` route disappear automatically. No code edits needed. The provisioner server function and the sample-data seeder also refuse to run outside demo mode, so nothing can re-create demo accounts or demo contacts in a production deployment.

**Switching a database that already contains demo data.** Flipping `APP_MODE` hides the demo UI but does not delete rows. To remove the three demo accounts (`user@`, `agent@`, `admin@demo.com`) and every organization, workspace, contact, conversation and message they own, run `scripts/purge-demo-data.sql` once (Supabase SQL editor or `psql`). It defaults to a dry run that rolls back and reports what it would remove; set `dry_run := false` to commit. It refuses to run if the demo admin is the only superadmin, because the public `/install` wizard re-opens for whoever arrives first while no superadmin exists.

## 9. Security notes

- Frontend guards are UX only. **Server middleware is authoritative** — a user with DevTools cannot bypass `demoWriteGuard` / `assertNotDemo` because they run inside the server function/route handler before any database call.
- Env vars are the only switch. There is no runtime toggle, no admin UI flip, no DB flag — this eliminates the "someone flipped demo off in the DB" class of incident.
- `DemoModeBlockedError.message` is deliberately generic and safe to surface directly to end users.

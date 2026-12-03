# Workflow trigger wiring audit

**Audited at:** `a173080` (`workflow-builder-ui`), 2026-11-28
**Question:** of the trigger node types the builder offers, which ones can actually
start a run today?

The answer is now **44 of 52**. The other **8** can be selected, published and
listed, and will never fire.

Both passes after the first audit are recorded below: Group B (the ten CRM
lifecycle triggers, wired by database trigger) and Group A (inbound messages and
delivery receipts, wired in the channel webhooks).

---

## How a run actually starts

There is no single emit path. Four mechanisms exist, and a trigger is only wired
if one of them names it:

| # | Mechanism | Entry point | Who uses it |
|---|---|---|---|
| 1 | Event fan-out | `enqueueEventRuns(supabase, { workspaceId, eventType, payload })` — `src/lib/workflows/fanout.server.ts:35` | Booking, link clicks, failed messages, inbound messages, delivery receipts |
| 2 | Direct queue insert | `workflow_queue` row with `status='queued'` and a real `automation_id` — `wf_queue_lease` leases nothing else | Live chat automations, helpdesk SLA |
| 3 | Direct event row | `workflow_events` insert with `event_type` | Annual date fields |
| 4 | Database trigger | `public.wf_crm_lifecycle_enqueue()` on the CRM tables — `supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql` | The ten CRM lifecycle triggers |
| — | Signed-in server fn | `emitWorkflowEvent` — `src/lib/workflows/workflows.functions.ts:184` | Nothing in the app. Its own docstring says "called from realtime hooks (message received, deal stage changed, contact created, etc.)" — those call sites were never written |

A grep for `"trigger.` outside `node-registry.ts` finds 28 types, but that counts
the builder palette (`new-flow-dialog.tsx`), the shipped graph templates
(`templates.ts`) and a default fallback. Those mention a type; none of them start
a run.

---

## Wired (44)

### By application code (23)

| Trigger type | Mechanism | Evidence |
|---|---|---|
| `trigger.appointment.created` | 1 | `src/lib/booking/booking.functions.ts:47` (`emitAppointmentTriggers`) |
| `trigger.appointment.cancelled` | 1 | same |
| `trigger.appointment.rescheduled` | 1 | same |
| `trigger.booking.created` | 1 | same (registry duplicate of `appointment.*`) |
| `trigger.booking.cancelled` | 1 | same |
| `trigger.booking.rescheduled` | 1 | same |
| `trigger.booking.no_show` | 1 | `src/lib/booking/booking.functions.ts:46` — only exists under the `booking.*` name |
| `trigger.link.clicked` | 1 | `src/lib/tracking/links.server.ts:310` (constant at `:37`) |
| `trigger.message.failed` | 1 | `src/lib/messaging/webhook.server.ts:978` |
| `trigger.contact.date_field` | 3 | `src/lib/workflows/date-triggers.server.ts:174` |
| `trigger.helpdesk.sla_escalated` | 2 | `enqueueSlaWorkflowEvent` — `src/lib/helpdesk/sla-engine.functions.ts:316`, called at `:542` |
| `trigger.livechat.business_hours` | 2 | `src/lib/livechat/livechat-automation.server.ts` (insert at `:211`) |
| `trigger.livechat.campaign_source` | 2 | same |
| `trigger.livechat.cart_value` | 2 | same |
| `trigger.livechat.country` | 2 | same |
| `trigger.livechat.custom_event` | 2 | same |
| `trigger.livechat.device` | 2 | same |
| `trigger.livechat.exit_intent` | 2 | same |
| `trigger.livechat.language` | 2 | same |
| `trigger.livechat.returning_visitor` | 2 | same |
| `trigger.livechat.scroll_percent` | 2 | same |
| `trigger.livechat.time_on_page` | 2 | same |
| `trigger.livechat.visited_url` | 2 | same |

Note the asymmetry inside Live Chat: the twelve page/visitor conditions fire, but
`trigger.livechat.message.received` — the one a support team actually wants —
does not.

### Wired by database trigger (10)

One function, five tables, `supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql`:

| Trigger type | Fires on |
|---|---|
| `trigger.contact.created` | `contacts` INSERT |
| `trigger.lead.created` | `leads` INSERT |
| `trigger.lead.converted` | `leads.status` → `converted` (transition only) |
| `trigger.deal.created` | `deals` INSERT |
| `trigger.deal.stage_changed` | `deals.stage_id` change (transition only) |
| `trigger.deal.won` | `deals.status` → `won` (transition only) |
| `trigger.deal.lost` | `deals.status` → `lost` or `abandoned` (transition only) |
| `trigger.task.created` | `tasks` INSERT |
| `trigger.conversation.created` | `conversations` INSERT |
| `trigger.conversation.closed` | `conversations.status` → `resolved` (transition only) |

Why a trigger and not an `emitAppointmentTriggers`-style helper: these rows are
written from nineteen `contacts` insert sites, the public API
(`src/routes/api/public/v1/contacts.ts`), every channel bridge (WhatsApp,
Messenger, Instagram, Telegram, Viber, LINE, WeChat, email, SMS, live chat, social
inbox), imports, the install seeder, the builder's own client-side writes, and the
workflow engine's `lead.create` / `action.task.create` / `database.update` nodes.
An application hook would have to be added to all of them and would miss the next
one somebody writes.

Three decisions worth knowing, all recorded in the migration header:

* `conversation.closed` means `status = 'resolved'` — the `conversation_status`
  enum is `('open','pending','resolved','snoozed')`, there is no `closed` value,
  and resolving is what the Inbox does when an agent closes a thread.
* `deal.lost` covers `abandoned` too, with the real status in the payload.
* A workflow problem never fails the CRM write: the whole body is in an exception
  block that raises a warning and returns `NEW`.

Two operational levers: `euromiles.crm_trigger_rate_limit` (default 300 runs per
automation per event type per minute — a brake on an automation that creates the
record it listens to, e.g. `deal.created` → `database.update` → `deal.created`),
and `euromiles.skip_crm_triggers = 'on'` to suppress fan-out on a session.

**Known limitation:** the engine does not set the skip switch — supabase-js does
not pin the connection a mutation runs on, so there is no per-transaction marker
to set. A self-feeding graph is therefore braked, not prevented. Wiring the switch
belongs with whatever gives the engine a pinned connection.

---

### Wired in the channel webhooks (11)

`src/lib/workflows/inbound-triggers.server.ts` fans an inbound message out to
`trigger.message.received`, `trigger.omnichannel.message.received` and the
channel-specific node, and a delivery receipt out to
`trigger.message.delivered` / `trigger.message.read` / `trigger.template.delivered`.

| Channel | Node | Inbound `*.message.received` | Receipts |
|---|---|---|---|
| WhatsApp | `src/lib/messaging/webhook.server.ts` (`processInboundMessage`, `processStatusEvent`) | ✅ + omnichannel | ✅ delivered / read / template |
| Messenger | `src/lib/messenger/webhook.server.ts` | ✅ + channel node | ✅ delivered / read |
| Instagram | `src/lib/instagram/inbox-bridge.server.ts` | ✅ + channel node | — |
| Telegram | `src/lib/telegram/webhook.server.ts` | ✅ + channel node | — |
| Email | `src/lib/email/webhook.server.ts` | ✅ + channel node | — |
| SMS | `src/lib/sms/webhook.server.ts` | ✅ + channel node | — |
| Live chat | `src/lib/livechat/inbox-bridge.server.ts` | ✅ + channel node | — |

Two rules hold everywhere: an echo of the agent's own reply is never an inbound
message, and **`replied_already` is always in the payload**. WhatsApp is the only
channel with a parked-run resume path, so it is the only one where the flag can be
`true`; a redelivered provider webhook cannot start the same automation twice
(the fan-out is idempotency-keyed per message, and per message + status for
receipts).

Receipts are wired where the codebase has a per-message receipt path: WhatsApp
status events and Messenger delivery/read receipts. Telegram, Instagram, email and
SMS have no per-message receipt handler in this codebase to hang them on yet.

## Not wired (8)

### C. Time-based (3)

`trigger.schedule.cron`, `trigger.schedule.once`, `trigger.schedule.delay`.

Nothing sweeps them. `trigger.contact.date_field` has a scanner
(`date-triggers.server.ts`) that could be the model: a pg_cron-driven sweep that
finds due rows and fans out. `schedule.delay` is arguably the odd one out — inside
a graph, waiting is the `wait` node's job, and a *trigger* that fires N hours after
the graph is published has no anchor event.

### D. Entry points with no inbound surface (4)

`trigger.webhook`, `trigger.api` — no public route exists (the only workflow route
is `src/routes/api/public/workflows/resume.$waitToken.ts`). Deliberate or not, a
graph wired to either can only be started by calling
`emitWorkflowEvent`/`enqueueEventRuns` from other code.

`trigger.call.completed` — needs telephony (same blocker as
`action.call.initiate`).

`trigger.campaign.completed` — the campaign engine never emits on completion.

### E. Not a gap (1)

`trigger.manual` — manual runs enter through the builder's run path, not the queue,
so there is no event to emit. It is listed here only so the count reconciles.

---

## Why the earlier count was low

`DECISIONS.md` recorded 18 trigger types unwired. Two things made that number
smaller than the truth: a scan that greps for a quoted `"trigger.x"` counts palette
and template mentions as wiring, and a scan that looks only at `enqueueEventRuns`
misses the mechanisms that do not use it (live chat and helpdesk insert queue rows
directly; date fields write event rows; the CRM lifecycle set is a database
trigger). Neither view alone is right, which is why this audit names the mechanism
in its tables.

## The "one message, two engines" question — decided

Wiring `trigger.message.received` puts a third consumer on the same inbound text:
a parked run may resume and answer, the chatbot may answer (suppressed when the
parked run did, via `workspaces.preferences.automation_resume_suppresses_chatbot`),
and now an automation may answer too.

**Decision: fire, and let the graph decide.** The payload always carries
`replied_already`, so an automation can branch on whether a parked run already
consumed the turn instead of this code silently dropping a run the workspace
author built on purpose. No new preference, no global policy: the graph is the
place where "answer anyway / stay quiet" belongs, because only the graph knows
what its reply would say.

---

## Suggested order

1. **Group C** (schedules) — needs a sweep and a decision about `schedule.delay`.
2. **Group D** — only alongside the provider or route they belong to.
3. **Receipts for Telegram / Instagram / email / SMS** — no per-message receipt
   handler exists on those channels yet, so this is a feature, not wiring.

Until then, the builder should probably stop offering triggers that cannot fire in
its palette — a hidden node is annoying, a node that silently does nothing is
worse.

## Verification

`tests/integration/inbound-triggers.postgres.test.ts` (6 tests, real Postgres)
covers the inbound and receipt fan-out: the generic pair plus the channel node
once per message, `replied_already` and the resolved `contact_id` in the payload,
idempotency for a redelivered message, paused automations left alone,
`template.delivered` only when the message was a template, and read as its own
receipt. `tests/unit/inbound-trigger-events.test.ts` (13 tests) pins the channel →
event-type mapping and that the fan-out never throws.

`tests/integration/crm-lifecycle-triggers.postgres.test.ts` (9 tests, real
Postgres) covers the ten lifecycle triggers: the right event per table and
transition, no duplicate on a re-save, no cross-workspace leak, the rate-limit
brake, the skip switch, and that a broken fan-out leaves the CRM write committed.

It runs against stub tables created by the test, not against the production
schema, so it proves the trigger logic and not that the migration applies cleanly
to a real database. The columns it reads (`workspace_id`, `status`, `stage_id`)
were checked against the `CREATE TABLE` statements in
`supabase/migrations/`.

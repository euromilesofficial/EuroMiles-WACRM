# Workflow trigger wiring audit

**Audited at:** `a173080` (`workflow-builder-ui`), 2026-11-28
**Question:** of the trigger node types the builder offers, which ones can actually
start a run today?

The answer is now **33 of 52**. The other **19** can be selected, published and
listed, and will never fire.

Group B (the ten CRM lifecycle triggers) was wired after the first pass of this
audit; see [Wired by database trigger](#wired-by-database-trigger-10).

---

## How a run actually starts

There is no single emit path. Four mechanisms exist, and a trigger is only wired
if one of them names it:

| # | Mechanism | Entry point | Who uses it |
|---|---|---|---|
| 1 | Event fan-out | `enqueueEventRuns(supabase, { workspaceId, eventType, payload })` — `src/lib/workflows/fanout.server.ts:35` | Booking, link clicks, failed messages |
| 2 | Direct queue insert | `workflow_queue` row with `status='queued'` and a real `automation_id` — `wf_queue_lease` leases nothing else | Live chat automations, helpdesk SLA |
| 3 | Direct event row | `workflow_events` insert with `event_type` | Annual date fields |
| 4 | Database trigger | `public.wf_crm_lifecycle_enqueue()` on the CRM tables — `supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql` | The ten CRM lifecycle triggers |
| — | Signed-in server fn | `emitWorkflowEvent` — `src/lib/workflows/workflows.functions.ts:184` | Nothing in the app. Its own docstring says "called from realtime hooks (message received, deal stage changed, contact created, etc.)" — those call sites were never written |

A grep for `"trigger.` outside `node-registry.ts` finds 28 types, but that counts
the builder palette (`new-flow-dialog.tsx`), the shipped graph templates
(`templates.ts`) and a default fallback. Those mention a type; none of them start
a run.

---

## Wired (33)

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

## Not wired (19)

### A. Inbound channel messages — the webhook already exists, it just never fans out (11)

`trigger.message.received`, `trigger.omnichannel.message.received`,
`trigger.livechat.message.received`, `trigger.email.received`,
`trigger.sms.received`, `trigger.instagram.message.received`,
`trigger.messenger.message.received`, `trigger.telegram.message.received`,
`trigger.message.delivered`, `trigger.message.read`, `trigger.template.delivered`.

Every one of these has a live ingest handler that stores the message and stops:

* WhatsApp: `processInboundMessage` — `src/lib/messaging/webhook.server.ts:578`.
  It resumes a **parked** run (`:735`) and can dispatch the **chatbot** (`:781`),
  but never starts a new automation. This is the sharpest gap in the file: the
  keyword template (`templates.ts:93`, "keyword HELP") is buildable today and
  inert.
* Messenger: `src/lib/messenger/webhook.server.ts:470` stores the row with
  `metadata.event_type` and returns.
* Delivery receipts: `processStatusEvent` — `webhook.server.ts:871` updates
  status monotonically and stops there.

**Insertion point:** after the resume block in `processInboundMessage` and after
the status update in `processStatusEvent`, both wrapped the way
`emitAppointmentTriggers` is — never throw, log on failure, never fail ingestion
for a workflow problem.

**Decision needed before this is written** (see
[Open question](#open-question-one-message-two-engines)).

### B. ~~CRM lifecycle mutations~~ — done, see above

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

## Open question: one message, two engines

Wiring `trigger.message.received` in `processInboundMessage` puts a third consumer
on the same inbound text. Today the file already arbitrates between two:

1. a parked run may resume and answer; and
2. the chatbot may answer — suppressed when (1) happened, controlled by
   `workspaces.preferences.automation_resume_suppresses_chatbot`
   (`src/lib/workflows/resume-settings.server.ts`).

Adding a keyword automation that replies turns two possible replies into three.
The existing setting is chatbot-specific, so it does not express this case. The
honest options:

* **Fire and accept the risk** — the workspace author is responsible for not wiring
  a replying automation next to a replying chatbot.
* **Extend the existing suppression** — one preference, "at most one automatic
  reply per inbound message", applied to resumed runs, chatbot, and
  `message.received` automations alike. Predictable, but it silently drops
  automations a user built on purpose.
* **Fire, and mark the run** — enqueue with a payload field
  (`replied_already: true/false`) so a graph can branch on it, leaving the policy to
  the graph author.

This is a product decision, not an implementation detail, so it is left open rather
than guessed at.

---

## Suggested order

1. **`trigger.message.received`** once the open question above is answered — it is
   the trigger every shipped messaging template uses.
2. **Delivery receipts** (`message.delivered` / `read` / `template.delivered`) —
   same file, same wrapper, no reply risk at all.
3. **Group C** (schedules) — needs a sweep and a decision about `schedule.delay`.
4. **Group D** — only alongside the provider or route they belong to.

Until then, the builder should probably stop offering triggers that cannot fire in
its palette — a hidden node is annoying, a node that silently does nothing is
worse.

## Verification

`tests/integration/crm-lifecycle-triggers.postgres.test.ts` (9 tests, real
Postgres) covers the ten lifecycle triggers: the right event per table and
transition, no duplicate on a re-save, no cross-workspace leak, the rate-limit
brake, the skip switch, and that a broken fan-out leaves the CRM write committed.

It runs against stub tables created by the test, not against the production
schema, so it proves the trigger logic and not that the migration applies cleanly
to a real database. The columns it reads (`workspace_id`, `status`, `stage_id`)
were checked against the `CREATE TABLE` statements in
`supabase/migrations/`.

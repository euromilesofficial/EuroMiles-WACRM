# Workflow trigger wiring audit

**Audited at:** `9eb419e` (`workflow-builder-ui`), 2026-11-28
**Question:** of the trigger node types the builder offers, which ones can actually
start a run today?

The short answer: **23 of 52**. A user can build an automation on any of the other
**29** triggers, publish it, see it in the Automations list — and it will never fire.

This document replaces the "18 trigger types with no emit call site" note in
`DECISIONS.md`. The number is 29, and the extra 11 are not cosmetic: they include
`trigger.message.received`, the trigger every shipped messaging template starts
with. See [Why the earlier count was low](#why-the-earlier-count-was-low).

---

## How a run actually starts

There is no single emit path. Three mechanisms exist, and a trigger is only wired
if one of them names it:

| # | Mechanism | Entry point | Who uses it |
|---|---|---|---|
| 1 | Event fan-out | `enqueueEventRuns(supabase, { workspaceId, eventType, payload })` — `src/lib/workflows/fanout.server.ts:35` | Booking, link clicks, failed messages |
| 2 | Direct queue insert | `workflow_queue` row with `status='queued'` and a real `automation_id` — `wf_queue_lease` leases nothing else | Live chat automations, helpdesk SLA |
| 3 | Direct event row | `workflow_events` insert with `event_type` | Annual date fields |
| — | Signed-in server fn | `emitWorkflowEvent` — `src/lib/workflows/workflows.functions.ts:184` | Nothing in the app. Its own docstring says "called from realtime hooks (message received, deal stage changed, contact created, etc.)" — those call sites were never written |

A grep for `"trigger.` outside `node-registry.ts` finds 28 types, but that counts
the builder palette (`new-flow-dialog.tsx`), the shipped graph templates
(`templates.ts`), and a default fallback. Those mention a type; none of them start
a run.

---

## Wired (23)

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

---

## Not wired (29)

Grouped by what it would take, not by severity.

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

**Insertion point:** immediately after the resume block in
`processInboundMessage` and after the status update in `processStatusEvent`, both
wrapped the way `emitAppointmentTriggers` is — never throw, log on failure, never
fail ingestion for a workflow problem.

**Decision needed before this is written** (see
[Open question](#open-question-one-message-two-engines)).

### B. CRM lifecycle mutations (10)

`trigger.contact.created`, `trigger.lead.created`, `trigger.lead.converted`,
`trigger.deal.created`, `trigger.deal.won`, `trigger.deal.lost`,
`trigger.deal.stage_changed`, `trigger.task.created`,
`trigger.conversation.created`, `trigger.conversation.closed`.

Each is a row insert/update inside an authenticated server function
(`src/lib/crm/*.functions.ts`, `src/lib/conversations/*`). The pattern would match
booking: a small `emit*Trigger(supabase, workspaceId, phase, payload)` helper
exported next to the mutation, called best-effort after commit, driven directly by
an integration test so it does not need the TanStack request pipeline.

Lowest risk of the three groups — no customer-visible duplicate replies, and the
payload already exists at the call site. `deal.stage_changed` should carry the
`from`/`to` stage so the node's config can filter.

### C. Time-based (3)

`trigger.schedule.cron`, `trigger.schedule.once`, `trigger.schedule.delay`.

Nothing sweeps them. `trigger.contact.date_field` has a scanner
(`date-triggers.server.ts`) that could be the model: a pg_cron-driven sweep that
finds due rows and fans out. `schedule.delay` is arguably the odd one out — inside
a graph, waiting is the `wait` node's job, and a *trigger* that fires N hours after
the graph is published has no anchor event.

### D. Entry points with no inbound surface (4)

`trigger.webhook`, `trigger.api` — no public route exists (the only workflow route
is `src/routes/api/public/workflows/resume.$waitToken.ts`). Deliberate or not,
a graph wired to either can only be started by calling
`emitWorkflowEvent`/`enqueueEventRuns` from other code.

`trigger.call.completed` — needs telephony (same blocker as
`action.call.initiate`).

`trigger.campaign.completed` — the campaign engine never emits on completion.

### E. Not a gap (1)

`trigger.manual` — manual runs enter through the builder's run path, not the queue,
so there is no event to emit. It is listed here only so the count reconciles.

---

## Why the earlier count was low

`DECISIONS.md` recorded 18. The 11 difference is mostly group A plus the
`appointment.*`/`booking.*` duplicates being counted once: a scan that greps for a
quoted `"trigger.x"` counts the palette and template mentions as wiring, and a scan
that looks only at `enqueueEventRuns` misses the two other mechanisms (live chat,
helpdesk) that are wired by direct queue insert. Neither view alone is right, which
is why this audit names the mechanism in its table.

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
than guessed at. Group B has no such question and can be written first.

---

## Suggested order

1. **Group B (CRM lifecycle)** — 10 types, no ambiguity, mirrors an existing
   pattern (booking), testable against a real Postgres.
2. **`trigger.message.received`** once the open question above is answered.
3. **Delivery receipts** (`message.delivered` / `read` / `template.delivered`) —
   same file, same wrapper, no reply risk at all.
4. **Group C** (schedules) — needs a sweep and a decision about `schedule.delay`.
5. **Group D** — only alongside the provider or route they belong to.

Until then, the builder should probably stop offering the 29 in the palette for
nodes that cannot fire — a hidden node is annoying, a node that silently does
nothing is worse.

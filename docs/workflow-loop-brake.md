# Decision: the loop brake is per record, not per depth

Status: **decided and built** (migration `20261128160000_workflow_loop_brake.sql`,
8 tests in `tests/integration/workflow-loop-brake.postgres.test.ts`).
Review item 5.

## The failure it addresses

The CRM lifecycle triggers can feed themselves. The obvious example is an
automation on `trigger.deal.stage_changed` that moves the deal's stage: it writes
the row it listens to, which enqueues another run, which moves the stage again.

Before this change the only brake was a volume cap —
`euromiles.crm_trigger_rate_limit`, 300 runs per automation per event type per
minute. That is a cap, not a brake. It lets 300 self-triggered runs through
first (300 engine executions, potentially 300 outbound messages billed to the
customer), then goes quiet, so the automation looks *broken* rather than
*looping*, and it says nothing about which record looped.

## The options, and the decision

**Option A — accept braked.** Leave the volume cap as the answer, document it.
Rejected: the cap fires after the damage, and "the automation stopped working"
is a support ticket no one can diagnose.

**Option B — depth in the payload.** Carry a `depth` counter in the queue input
and refuse at `depth > N`. Rejected on evidence: depth has to be *known by the
writer*. The workflow engine writes CRM rows through PostgREST (supabase-js),
one HTTP request per statement, so there is no session to pin a GUC on and the
trigger cannot be told "this write came from run X, one hop down". Threading it
through the payload works only for writes where the engine composes the SQL
itself — which `database.update`, `action.task.create` and `lead.create` do not.
A depth counter covering half the write paths would give false confidence.

**Option C — brake per record (chosen).** An automation may not enqueue a second
run for the same event type **and the same record** inside
`euromiles.crm_trigger_suppress_ms` (default 5000 ms). The realistic loop is
always the same automation writing the same row again, so keying on the record
catches the loop directly and needs nothing from the writer.

Implemented in `public.wf_loop_brake_allow(automation_id, event_type, record_id)`,
called per candidate automation inside the redefined
`wf_crm_lifecycle_enqueue()`, with a partial expression index
(`workflow_queue_crm_record_idx`) so the check does not scan the queue.

## What is preserved

- **Different record** — enqueues normally. The brake is per record, not global.
- **Different event on the same record** — enqueues normally, because the window
  is keyed by event type. A deal that changes stage and is then won emits
  `deal.stage_changed` then `deal.won`, and a graph built for `deal.won` still
  fires.
- **The volume cap** — kept, as the outer bound for what the brake cannot see:
  events spread across many records.
- **Diagnosability** — every payload now carries
  `__meta: { record_id, source: "db" }`, and a suppressed enqueue raises
  `WARNING 'wf_loop_brake: suppressed <event> for automation <id> on record <id>
  (window <ms> ms)'`, so `pg_stat`/logs name the loop instead of hiding it.

## Cost, stated plainly

Two legitimate state changes of the same kind on the same record within five
seconds collapse into one run. In practice that is a double click, a bulk import
touching a row twice, or a retry — one run is the better answer in each case.

Escape hatch, per session, as documented in the migration:

```sql
select set_config('euromiles.crm_trigger_suppress_ms', '0', false);
```

## What this does not cover

- **Cross-automation loops**: automation A writes, automation B reacts, B's write
  feeds A. Each hop is a different automation, so the per-record window does not
  see the cycle; the volume cap still applies. Covering it properly needs a
  cycle detector across `workflow_queue` (same record, alternating automations),
  which is a follow-up, not a five-line change.
- **Webhook-sourced re-entry** (`trigger.message.received` emitted by our own
  outbound send). That path already has its own guard — an echo is never treated
  as an inbound message — but it is a different mechanism and is not unified with
  this brake.

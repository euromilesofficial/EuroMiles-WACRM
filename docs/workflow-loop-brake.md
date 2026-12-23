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

---

# Follow-up: cycles that hop between automations (A → B → A)

Status: **built** in `20261128220000_workflow_loop_cycles.sql`, 7 tests in
`tests/integration/workflow-loop-cycles.postgres.test.ts`.

## The shape the per-record brake cannot see

```
A: on deal.stage_changed → creates a task
B: on task.created       → moves the deal's stage
```

Every hop is a *different automation*, and the branch A drives creates a *new
record* each time, so the per-record window never matches it. The test above proves
the hole rather than describing it: after four simulated hops the stage-change
branch is held at exactly one run by the per-record brake, while the
task-created branch keeps firing — the cycle simply runs at half speed forever.

## Decision: a workspace burst circuit, not cycle detection

Cycle *attribution* would need each run's writes to be traceable back to that run.
The engine writes CRM rows through PostgREST, one request per statement, so there is
nowhere to stamp a chain id the trigger could read — the same constraint that ruled
out depth-in-payload for the per-record brake. Anything built on timing alone would
be a guess dressed as a diagnosis.

So the brake bounds the blast radius instead:

- `wf_crm_burst_allow(workspace)` refuses fan-out once a workspace has enqueued
  `euromiles.crm_burst_max` (default **120**) db-triggered runs inside
  `euromiles.crm_burst_window_ms` (default **60000**). 120/minute is far above
  honest CRM traffic in one workspace and far below a runaway cycle.
- When it trips it raises a `WARNING` naming the workspace, the count, and the
  **participating automations and event types** — so the next cycle is a log line,
  not a mystery.
- `0` disables it, as with every other brake here.

## Diagnosis shipped alongside

`public.workflow_loop_suspects` was the first attempt and was wrong: it grouped by
record, and a cycle's whole trick is that one branch keeps making new records, so it
found nothing. What shipped instead is `public.workflow_trigger_bursts` — per
workspace, table and event, over the last hour: event count, distinct automations,
distinct records. A cycle shows up as a table with a high count and *many distinct
records*, which is exactly the signature the per-record brake cannot stop. The test
asserts that signature on the runaway branch.

## Remaining gap, stated plainly

The burst circuit is a blast-radius limit, not a proof of termination: below 120
events/minute a slow cycle is still allowed to run, and the per-automation 300/min
cap remains the only bound on that. Closing it needed write provenance in the CRM
rows themselves (an `automation_run_id` column the engine stamps), which is a
schema change across five tables.

**Built** in `20261128230000_workflow_run_attribution.sql`, 6 tests in
`tests/integration/workflow-run-attribution.postgres.test.ts`, 13 in
`tests/unit/engine-run-provenance.test.ts`.

How it works, in three links:

1. A run stamps its own id (`automation_run_id`) on every row it writes to the five
   tables whose triggers can start another run — `contacts`, `leads`, `deals`,
   `tasks`, `conversations`.
2. `wf_crm_lifecycle_enqueue` copies `NEW.automation_run_id` onto the queue row it
   enqueues (`workflow_queue.parent_run_id`), and into the payload's `__meta`.
3. The next run records that as its own `workflow_runs.parent_run_id`. A guard
   trigger drops a parent from another workspace, so a forged payload id cannot
   link two tenants.

Then `public.workflow_run_chains` gives each run its full ancestry (depth ≤ 25) and
`public.workflow_cycles` returns the runs whose ancestry revisits an automation —
an A → B → A cycle named by run id, with the automation path that proves it. The
integration test builds exactly that chain with four events, i.e. *below* the
circuit's threshold, which is the case the circuit could never have reported.

The burst circuit stays as it was: attribution says what a cycle did, the circuit
bounds what it can do. Neither replaces the other.

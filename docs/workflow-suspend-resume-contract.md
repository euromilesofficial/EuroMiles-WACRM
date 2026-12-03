# Workflow Suspend/Resume & Branch Routing Contract

This is the frozen contract for how an automation run pauses, resumes, and
chooses a path. It covers `src/lib/workflows/wait.server.ts`,
`resume.server.ts`, `branch-plan.ts`, `branches.ts`, and the
`workflow_runs` columns added in
`20261128120000_workflow_suspend_resume_and_date_triggers.sql`.

---

## 1. Parking a run

A run moves from `running` to `waiting` when a node suspends it. Five
columns on `workflow_runs` carry the parked state:

| Column | Meaning |
| --- | --- |
| `waiting_node_id` | The node id the run is parked at |
| `wait_kind` | `reply` \| `question` \| `api_call` |
| `wait_expires_at` | When the sweeper should time this wait out |
| `wait_meta` | `{ stepId, fromIndex, ... }` — opaque to callers, read only by the resume path |
| `contact_id` / `conversation_id` | Set for `reply`/`question` waits, so an inbound message can be matched back to the run |

A run is never parked silently: `wait_kind` plus `waiting_node_id` are
always set together, and clearing one clears all four wait columns (see
`claimRun` in `resume.server.ts`).

## 2. Three ways a run resumes

| Wait kind | Resume path | Token? |
| --- | --- | --- |
| `reply` / `question` | Inbound WhatsApp message, matched on `(workspace_id, contact_id, status=waiting)`, oldest `wait_expires_at` first, filtered to a matching `conversation_id` when one is set | **No** — the webhook already authenticates who sent the message |
| `api_call` | `POST /api/public/workflows/resume/{token}` | **Yes** — stateless HMAC, `v1.<claims>.<hmac>`, `WORKFLOW_RESUME_HMAC_SECRET` (≥32 chars, no fallback — missing secret fails closed) |
| any | Timeout sweeper, `POST /api/public/hooks/workflow-waits` (pg_cron) | No token; resumes every run past `wait_expires_at` with `timed_out: true` |

Every path **claims** the run first — an atomic `UPDATE ... WHERE status =
'waiting'` — and only executes if the claim won. A replayed token, a
double webhook delivery, or a race between a reply and the sweeper cannot
execute a run twice; the loser gets `already_resumed` / `raced` / a skipped
sweep entry, not a second execution.

## 3. Operator intervention

An admin can act on a parked run from the monitoring UI
(`resumeWorkflowRun` / `cancelWorkflowRun` server functions, run through
**the caller's own Supabase client** — RLS decides which runs they may
touch, not an admin override):

- **Resume now** (`resumeRunAsOperator`, `mode: "expire"`, the only mode
  the UI exposes) ends the wait down the **timeout branch**. An operator
  cannot invent the customer's answer, and forwarding an empty body
  through `control.ask_question` would re-prompt the customer — "stop
  waiting and continue" is the only honest action available here.
  `mode: "continue"` exists in the function signature for an internal
  caller with a real payload; it is not wired into any UI control.
- **Cancel run** (`cancelParkedRun`) clears the wait and sets
  `cancelled` + `finished_at`. Refuses a run that isn't `waiting` — you
  cannot cancel a finished run and rewrite history.

## 4. Chatbot suppression on resume

`workspaces.preferences.automation_resume_suppresses_chatbot` (boolean,
default `true`) controls whether a message that resumed a parked run also
gets a chatbot reply. Read by the inbound webhook **only when a message
actually resumed a run** — one extra query on that path, none otherwise.
Any failure or malformed value falls back to the default (suppress),
never to "respond anyway".

## 5. Branch routing

A node's output can carry a `branch` string (`{ branch: "true" }`,
`{ branch: "timeout" }`, …). `branches.ts` is the single source of truth
for which branches a node type can emit — the canvas palette, the
validator, and the engine all call it, so they cannot disagree:

- `logic.if` → `true` / `false` (static)
- `logic.switch` / `logic.decision_tree` → one per configured case, plus
  `else` (dynamic — read from the node's own config)
- `logic.wait_for_reply` / `control.wait_for_reply` → `replied` / `timeout`
- `control.wait_for_api_call` / `control.resume_from_api` → `received` /
  `timeout`
- everything else → `[]` (a single, unlabelled output)

**Routing rule** (`branch-plan.ts`, `edgeIsLive`):

> A source only routes by branch when it has at least one labelled
> outgoing edge **and** its output actually carries a `branch` string.
> Otherwise every outgoing edge is live — that is the pre-branch-routing
> behavior, so a graph built before this feature existed, or a node whose
> output never carries a branch, runs unchanged.

A node runs when it is the trigger, or when at least one incoming edge is
live (its source ran and the branch matched). A node with no live
incoming edge is recorded as a `skipped` step with
`{ reason: "branch", taken_branch, decided_by }`, not silently omitted.

**Breaking behavior change, 2026-11-29:** before this fix, the engine
walked every outgoing edge regardless of its label — a `logic.if` wired
`true` → A, `false` → B ran **both** A and B. Any graph saved before this
fix with labelled branch edges will now run only the matched branch. No
known production graphs exist yet, so no migration is needed, but check
any graph saved during development against this change.

## 6. Validation (`validateGraph`)

Blocks save/publish on: a trigger with no outgoing edge, a node no trigger
can reach, an edge whose `branch` the source cannot emit, a branch label
on a node that never branches, the same branch connected twice. Warns
(does not block) on: a declared branch with no connected edge, and an
unlabelled edge out of a branching node (it can never be chosen, since a
branching source only follows labelled edges).

Draft autosave is **not** gated by validation — the builder autosaves
continuously, and blocking that write would silently discard a half-built
graph. Publish and "Run test" are gated; a draft with errors can always be
reopened and fixed.

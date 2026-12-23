# Automation canvas: competitive gap analysis + AI agent node design

Written 2026-12-01. Covers three things the user asked for as product manager: (1)
what MailPurse (the newsletter/email-automation script already licensed) and
ElmapiCMS show about visual module design, (2) where EuroMilesCRM's workflow
canvas stands against enterprise automation tools, (3) a concrete design for an
"AI agent" node — one that can reason and call tools mid-run, not a fixed single
AI action.

Research basis: MailPurse's real `automation-builder.jsx` (2731 lines, read in
full) and ElmapiCMS's real shadcn/OKLCH token system (already the subject of
`WORKFLOW_CANVAS_VISUAL_REVIEW.md`); deep web research across n8n, Zapier, Make,
HubSpot, Braze, Customer.io, Salesforce Flow, ActiveCampaign, LangGraph, Langdock,
Gumloop, Oracle, Kore.ai.

---

## 1. What EuroMilesCRM already has (confirmed by reading the real code, not assumed)

- React Flow canvas, 4 semantic node kinds (trigger/action/logic/ai), branch
  routing via `branches.ts` (static true/false, dynamic switch/decision-tree
  cases up to 12), run-status badge on the node itself, minimap, zoom controls —
  see `WORKFLOW_CANVAS_VISUAL_REVIEW.md` for the color-duplication fix already
  handed to Arena.
- A real condition/logic library (`logic-eval.ts`): compare text/number/date,
  contains/starts_with/ends_with, regex, and/or/not, decision tree, switch,
  expression, set_variable — broader than MailPurse's condition node already.
- `workflow-monitoring.tsx`: run-level dashboard (running/retry/scheduled/
  dead-letter/paused counts, a runs-over-time bar chart).
- AI node types already registered: classify, generate_reply, summarize,
  sentiment, intent, crm_note, email, rewrite, translate, categorize,
  classify_lead, extract, followup, decision — each a **single fixed AI call**,
  not an agent that can loop and call tools.

## 2. Confirmed gaps, in priority order

1. **No AI Agent node** (tool-calling, multi-step reasoning). Every existing
   `ai.*` node is one fixed call. This is the headline gap — see §3 below.
2. **No per-node funnel/drop-off analytics.** `workflow-monitoring.tsx` has
   run-level stats but nothing keyed by `node_id` the way MailPurse's Analytics
   tab does (`funnel` array, drop-off at each step). This is real, user-visible
   value and MailPurse — a CodeCanyon script — already has it. Cheap to be
   behind on this.
3. **No re-entry policy / frequency cap.** HubSpot defaults re-enrollment to
   *off* specifically to stop runaway repeat-sends; MailPurse has the same plus
   an explicit days-based frequency cap. Nothing in `automations` table or UI
   does this today — a workspace could flood one contact if a trigger fires
   repeatedly. Worth checking against the CRM-lifecycle trigger rate-limit
   brake already shipped (`euromiles.crm_trigger_rate_limit`), which guards a
   different failure mode (self-feeding graphs), not repeat-enrollment of the
   same person.
4. **No goal/exit condition decoupled from the branch tree.** HubSpot and
   ActiveCampaign both let you define "if this becomes true, pull the record
   out of the automation entirely, whatever branch it's in." Nothing in
   `node-registry.ts` does this — `logic.if`/`logic.switch` only route, they
   don't exit.
5. **No A/B/n split node.** Every product surveyed has one (HubSpot "Random
   distribution by percentage," Make/Braze/Customer.io/ActiveCampaign variants).
   Two real design choices to make deliberately, not default into:
   - **Auto-pick-winner or not** — Braze/Customer.io auto-pick; ActiveCampaign
     deliberately never does, treating that as a separate feature. Worth
     choosing on purpose.
   - **Hide interim per-path stats until the test concludes** — Braze's
     "Winning Path" does this specifically to stop people from peeking and
     stopping early on a biased partial result. Worth copying regardless of
     which default above is picked.
6. **No pinned/sample test data per node.** n8n lets you pin a node's output so
   downstream nodes use fixed sample data during manual test runs instead of
   re-triggering real side effects. For a CRM this matters more than most
   products surveyed — a test run that actually sends a WhatsApp message or
   emails a real contact is a real support complaint waiting to happen.
7. **No workflow versioning UI**, despite `workflow_versions` already existing
   as a table (`src/lib/workflows/workflows.functions.ts` writes to it) — found
   no canvas-level version history/restore UI reading it back. n8n's
   canvas-preview-per-version is the bar; even a plain list-and-restore would
   close most of the gap.
8. **No sticky notes / canvas documentation.** n8n and Zapier Canvas both treat
   this as baseline. Cheap to add: a text annotation node type that doesn't
   participate in execution.
9. **No workflow-portfolio health view.** HubSpot's Health tab (flagged
   "needs review," "unused 90+ days") is a fleet-level view once a workspace
   has dozens of automations — lower priority than 1–7, note for later.

## 3. The AI Agent node — design, for Arena to build

### Why this is different from every existing `ai.*` node

Every current AI node type is one deterministic call: input in, one output out,
same shape as `logic.compare_text`. An **agent** node is a bounded, local loop:
it can call tools (any of the engine's own action nodes, or a whole sub-
automation) more than once, decide what to do next based on each tool's result,
and only then hand a structured result back to the rest of the graph. The outer
canvas stays a deterministic workflow; the agent node is a self-contained pocket
of agentic dynamism with a hard ceiling on how far it can run.

This is exactly the LangGraph "workflows vs. agents" distinction — n8n's own
AI Agent node is a small LangGraph-style loop embedded as one node. Matches the
engine's existing suspend/resume contract: an agent node's tool-call loop is
just several `executeNode` calls chained server-side within one node
execution, same transactional shape as the cascade node already shipped.

### Visual idiom: cluster node, not a config panel (confirmed against real n8n screenshots)

The user supplied real n8n screenshots of its AI Agent node. The pattern: the
Agent is a normal-width root node on the canvas, with **dashed connectors
hanging below it to separate, connectable sub-nodes** — Chat Model (required,
marked with a red asterisk), Memory, one or more Tool nodes (each its own
circle, fanning out from a single "Tool" port), and an Output Parser. Clicking
the Agent itself shows only what's genuinely the agent's own setting (system
prompt / instructions, max iterations); clicking a sub-node shows that
sub-node's own settings (which model, which tool's config, the output schema).

This is a real architectural choice, not cosmetic: model/tools/output-shape
become visible, swappable canvas objects instead of hidden form fields, and an
empty, unwired port (e.g. Memory in the mockup, left as an empty dashed "+"
since memory is explicitly deferred to v2) is itself informative — it shows
what's *not* configured without anyone having to open a panel to find out.

**Build it this way**: the Agent node type registers 4 port kinds (`model`,
`memory`, `tool` [repeatable], `output_parser`), each resolved to a connected
sub-node id at save time, not inlined into the Agent node's own `config`. The
canvas mockup (`project/Main.dc.html` in the published artifact) shows the
exact layout: port labels directly under the Agent's bottom edge, straight
dashed drop-lines to each sub-node, sub-node circles below that. The field set
in the numbered list below (1–9) still holds — it's just split between "lives
on the Agent node" (prompt, max steps, error policy, cost ceiling, structured-
output *toggle*) and "lives on a sub-node" (which model + fallback, which
tools + their approval flags, the output schema's actual field list).

### Field set to build (priority order, synthesized from n8n, Make, Langdock, Gumloop — not invented)

1. **Model + fallback model.** Model picker (whatever AI provider gateway
   `BUILD_SPEC.md` already names); a fallback model/provider that engages
   automatically on timeout/rate-limit/error, one retry, then fail — Make's
   "fallback connection" pattern.
2. **System prompt / instructions**, with the same `{{upstream.output}}`-style
   variable interpolation the rest of the builder's text fields already use.
3. **Tool allow-list — explicit, scoped, not blanket access.** The agent may
   only call action nodes the workflow author has explicitly connected to it
   (same idiom as n8n's Tool sub-nodes): don't expose every registered action
   to every agent by default. Include the ability to name a whole sub-
   automation as a callable tool (reuses whatever sub-workflow/"execute
   workflow" primitive gets built, if it doesn't exist yet — check with Arena).
4. **Max steps.** Hard numeric ceiling on the tool-call loop, default ~25
   (Langdock's exact default), min 1, max 100. This is a safety ceiling against
   runaway cost/infinite loops, not a quality knob — frame it that way in the
   UI copy.
5. **Structured output schema.** Named, typed fields (string/number/boolean/
   array + description) the agent's final answer must conform to, so a
   downstream `logic.if`/`logic.switch` can branch on it reliably. This is the
   field that makes an agent interoperate safely with the rest of a
   deterministic graph — without it, nothing downstream has anything solid to
   key off. Auto-retry once on malformed output before failing (n8n's
   "auto-fixing output parser" pattern).
6. **Per-tool human-approval flag.** Not a single global "ask permission"
   toggle on the agent — a flag on each individual tool the agent is allowed
   to call, so e.g. "look up CRM record" runs free while "send WhatsApp
   message" or "update deal stage" pauses for a human. Routes through whatever
   the existing handoff/approval primitive is (`wa-handoff-routing.server.ts`
   territory, or a new lightweight approval queue if that doesn't fit).
7. **Error-handling policy**, reusing the same four-way vocabulary worth
   standardizing across the whole engine, not just this node: **Stop** the run
   / **Continue via a dedicated error branch** / **Continue silently** /
   **Retry** (n attempts, backoff). n8n and Langdock both converge on this
   exact four-way split independently — treat it as the de facto standard.
8. **Cost ceiling.** Per-run token/spend cap, with alert thresholds (Langdock:
   50/75/90%) — AI inference is metered spend in a way the rest of the engine's
   deterministic nodes never had to account for; this should probably plug into
   whatever billing/credits model the product already has for AI nodes
   generally, not just this one.
9. **Execution trace specific to the agent** — a readable step-by-step log of
   what the agent called and why, separate from the generic node run-status
   badge (Make's "Reasoning" tab is the clearest example of this done well).

### What NOT to build yet (explicitly deferred, not forgotten)

Memory/context persistence across runs, knowledge-base/RAG attachment, and
multi-agent delegation (agent-calls-agent) are all real patterns in the
research but are v2 territory — the field set above (1–9) is what makes a
single agent node safe and useful inside a deterministic canvas; those three
make agents more capable but aren't required to ship a first version safely.

---

## 4. Prompt-to-flow AI generator (added after the mockup, per the user's direct ask)

Not in the codebase at all today — confirmed by grep across `workflow-builder-ui`
for any prompt/generate-workflow path; `ai-automations-panel.tsx` only
*suggests* automations from activity, it doesn't build a graph from free text.
Full mockup is the third artboard in the published canvas mockup
(`AIGenerate.dc.html`, linked from a new "Generate with AI" toolbar button on
the main canvas).

Design, matching the industry pattern (HubSpot Breeze, Zapier/Make AI builders):

1. **Prompt box**, not a modal — shown either as the canvas's empty state or
   via the toolbar button on an existing graph. Free text + a couple of
   example-prompt chips to seed first-time use.
2. **AI proposes, never commits directly.** The result renders as dashed,
   clearly-marked "AI suggested" ghost nodes on the canvas — same node cards,
   visually distinct border/label — with three actions: **Use this flow**
   (commits the nodes as normal, fully editable ones), **Regenerate** (new
   attempt from the same prompt), **Edit prompt** (revise and retry). Nothing
   touches `automations`/`workflow_queue` until "Use this flow" is clicked.
3. Reuses the same structured-output idea as the AI Agent node (§3): the
   generation call should return a typed graph shape (node list + edges) the
   builder already knows how to render — not raw prose the UI has to parse
   per response.
4. Scope for v1: generate trigger + up to ~5 downstream nodes from one prompt.
   Don't try to one-shot a whole multi-branch, multi-AB-split automation —
   match the mockup's example (trigger → condition → action → wait-and-check),
   which is the realistic ceiling for a first version.

## 5. n8n's own features page — what applies to our canvas, what doesn't

Fetched https://n8n.io/features/ directly and filtered its claimed feature
list down to what's actually in-scope for *our* automation module/canvas
(excluding n8n's self-hosting, RBAC/SSO/audit-log, secrets-vault, and
compliance claims — those are platform/infra decisions, not canvas features,
and out of scope for this doc).

**Already covered by items 1–9 above or the mockup** — create-with-AI (§4),
visual canvas with per-step I/O, agents standalone-or-embedded (§3), human
approvals (§3 item 6), workflow versioning (item 7).

**New, not yet in this doc:**

10. **Template gallery for whole automations.** n8n leads with "choose from
    thousands of templates." Distinct from the per-field AI assist in §4 —
    this is pre-built, complete automations (a real onboarding sequence, a
    real abandoned-something follow-up) a user picks and customizes, not
    generates from a prompt. Cheap relative to its value; worth an explicit
    item of its own rather than folding into §4.
11. **Per-node execution inspector — actual input/output values, not just a
    status badge.** The run-status check/cross on a node (already built) says
    *whether* a step succeeded; it doesn't show *what data* went in or out.
    n8n's "trace what happened" is a click-through to the real payload at
    each node for a given run. This is the single biggest debugging-UX gap
    between what we have and what n8n has — worth prioritizing above the
    A/B split and sticky-note items in the original list.
12. **Replay a past run.** Pick a historical execution and step through it
    node-by-node (n8n: "turn back time") — distinct from #11 (inspecting one
    run's data) in that it's about navigating *which* past run you're
    looking at, with the same per-node detail. Needs #11 built first.
13. **Live-updating run visualization.** Watching a run's node badges update
    in real time while it's still executing, not just seeing the final
    success/fail state after the fact. Natural pairing with #11/#12 once the
    run-event stream exists on the client.
14. **Cross-automation analytics dashboard.** "Success rates and impact
    across all workflows in one place" — this is the same gap as item 9 in
    the original list (HubSpot's Health tab), confirmed independently by a
    second product; not a new item, just corroboration it's worth doing.
15. **Environment promotion (dev → staging → production) with validate-
    before-promote.** Bigger scope than anything else here — implies
    multiple environments per workspace, not just draft/published on one.
    Flagging as real but likely v2: EuroMilesCRM's current model (one
    workspace, draft/live) would need an explicit decision before this is
    worth building, not something to default into.

Revised priority given this audit: **#11 (per-node I/O inspector) now ranks
above A/B split and sticky notes** — it's cheaper than versioning UI and
closes the single largest visible gap against the product people will
compare this to first.

## 6. n8n's key-concept glossary — what's worth integrating

Fetched docs.n8n.io's glossary (40 terms, 5 sections) plus a deep follow-up on
its Model Context Protocol pages. Filtered to what's genuinely new versus
what §1–5 already cover, and to what applies to *our* product (skipped
edition/entitlement/license/queue-mode — that's n8n's own packaging and
self-host scaling, not a canvas or automation concept).

**Status check, corrected 2026-12-01**: "already covered" below means *designed
to match* — none of it is built in real engine code yet, same as every other
item in this doc. Only the base primitives (canvas, node, trigger node,
workflow, credential, editor, expression/variable, execution, project/
workspace, draft/publish via `automation_status`) predate this research and
are genuinely implemented. Tool approval, the cluster/root/sub-node idiom, AI
memory, and everything else here are spec'd or mocked up only.

**Design matches confirmed against the glossary's wording, not yet built:**
tool approval (n8n's own term for exactly our per-tool approval design);
cluster/root/sub-node (matches the idiom already drawn in the mockup);
draft/publish semantics (matches our real `automation_status` enum).

**Two more gaps, missed on the first pass through this glossary — not in §1–5
or the "new" list below, going back through all 40 terms a second time:**

21. **Standalone "agent," separate from the in-workflow AI Agent node.** n8n
    treats these as two different things: the AI Agent node (§3) lives
    inside one workflow's graph. A n8n "agent" is a project-level entity in
    its own right — reachable via chat, a channel integration, or a
    schedule, not just as a step inside an automation someone else
    triggers. We have no equivalent concept at all, not even designed: every
    AI capability in this doc so far assumes it's a node inside a graph.
    Worth a real decision: does EuroMilesCRM want "an agent you can just
    chat with directly" as its own first-class object (e.g. a sales agent a
    rep opens and talks to, that happens to also share the same tool/
    approval/memory machinery as the in-workflow node), or is every agent
    always triggered by a workflow in this product? Different scope, not a
    detail of §3.
22. **Sub-agent delegation.** One published agent hands part of a task to
    another published agent (n8n: "sub-agent"). Only matters once item 21
    exists — an in-workflow Agent node calling a sub-automation as a tool
    (§3 item 3) already covers the workflow-graph equivalent of this.

**New, genuinely worth building:**

16. **MCP (Model Context Protocol) support — both directions.** This is the
    biggest new idea here, bigger in scope than anything in §3.
    - *As a client*: let the AI Agent node's tool allow-list (§3 item 3)
      include not just our own action nodes, but tools exposed by an
      **external MCP server** — e.g. a customer's own internal system, or a
      third-party MCP registry entry. n8n does this via a "Tool +" panel on
      the Agent node with two paths: pick from a registry (search by
      service name), or paste a connection URL + credentials manually for
      anything not in the registry. Each attached server gets an
      include/exclude filter so the agent doesn't see every tool the server
      has, only the ones the workflow author picked.
    - *As a server*: expose EuroMilesCRM's own automations (and CRM data) to
      an external MCP client — meaning a customer could point Claude Desktop
      or Claude Code at their own EuroMilesCRM workspace and have it search,
      build, and run automations, or read/write CRM records, through a
      conversational AI client instead of only the canvas UI. n8n's version
      is opt-in **per workflow** ("Available in MCP" toggle, plus a
      bulk/auto-expose option at the project level) — a workflow not
      flagged stays invisible to MCP clients except for its name/description
      showing up in search. Two server modes exist in n8n and are worth the
      same split here: one **instance-wide server** (broad access to every
      MCP-enabled automation, OAuth-authenticated per user, revocable per
      client) and a narrower **per-automation trigger node** that exposes
      only that one automation's own actions as its own small MCP server —
      useful when a customer wants to hand one specific capability to an
      external agent without exposing the whole workspace.
    - Security pattern worth copying exactly: OAuth with scoped,
      granted-at-connect-time permissions (read-only is a real option, not
      all-or-nothing), per-client revoke from a settings page, and a
      documented **gap in n8n's own model worth avoiding** — their
      search tool leaks every accessible workflow's name/description
      regardless of the MCP-enabled flag. Ours should scope search results
      to only MCP-enabled automations, not just block the detail/write
      calls.
17. **Skills — reusable, named instruction bundles, separate from a one-off
    system prompt.** n8n lets an agent attach a "skill": stored instructions
    plus optional reference files, shareable across agents, importable from
    a public GitHub repo. Maps cleanly onto our AI Agent node's system
    prompt (§3 item 2): instead of writing the prompt fresh per automation,
    a workspace could maintain a small library of named skills ("Sales
    qualification," "Refund triage") and attach one to any Agent node,
    edited in one place instead of copy-pasted across automations that need
    the same behavior.
18. **Data table — lightweight structured storage scoped to a workspace,
    with no migration.** A simple tabular store (typed columns: string/
    number/boolean/date) read and written from a dedicated node, without
    needing a new Supabase table or a developer. Real value for this
    product specifically: a workspace could track something automation-
    specific (a dedupe list, a small lookup table, counters) without
    filing a request for a schema change. Worth scoping as genuinely
    lightweight — n8n's own docs call it suited to "light-to-moderate"
    storage, not a database replacement.
19. **Evaluation — dataset-based testing for AI nodes, distinct from a
    single test run.** Run a saved set of test cases (input → expected
    output) through an AI node or Agent and get pass/fail or a scored
    metric, so a prompt or model change can be checked for regressions
    before publishing. Different from the existing pinned-test-data item
    (§2 item 6, one sample run) — this is many cases at once, checked
    against expectations, specifically for AI nodes where "did it still
    work" isn't just success/failure but "did it still decide correctly."
20. **AI Chain as a cheaper, simpler tier below the full Agent node.** The
    glossary draws a sharp line: an **agent** chooses its own steps and can
    have memory; a **chain** is a fixed sequence of AI calls with no
    autonomy and no persistent memory. Worth offering both: not every
    automation that needs AI reasoning needs the full tool-calling,
    multi-step Agent node from §3 — a chain (call model A, feed its output
    to model B, done) is simpler to build, cheaper to run, and easier for a
    workspace to audit, for the cases that don't need branching autonomy.

Not pursued: binary-data/expression-syntax internals (our own `{{...}}`
interpolation already exists, this would just be verifying our data model
against n8n's `json`/`binary` split — worth a quick check but not a feature
gap); hosting/licensing/queue-mode (packaging and infra, not canvas scope).

## 7. "Seamless App Connections" — not a real named feature, checked anyway

The user asked whether we're building n8n's "Seamless App Connections"
feature. Searched directly (web search plus n8n's features and integrations
pages, Zapier's features page): no product uses this exact phrase. It isn't
a real, copyable feature name.

Checked the closest real thing — n8n's actual claim ("connect 500+/2,900
apps out of the box") — against what we actually have in the real codebase:

- **Already real, not mocked**: ~15 deep channel integrations (WhatsApp,
  Instagram, Messenger, Telegram, Viber, LINE, WeChat, Email, SMS, etc. —
  `src/components/app/settings/api-config-sections.ts`), real OAuth for
  Google/Microsoft Calendar (`src/lib/booking/providers/*.server.ts`), and
  the generic fallback node n8n itself relies on for anything outside its
  native catalog: `action.http.request` / `action.webhook.send`
  (`node-registry.ts`).
- **Real gap**: the generic HTTP node has no credential abstraction. Auth
  goes into a raw JSON headers field, retyped per node, per automation —
  nothing named, saved, reusable, or rotatable, unlike n8n's "credential"
  concept (glossary §6) which is exactly this: a stored, reusable
  authentication object a node references instead of re-entering secrets.
- **Not the same system**: `src/lib/oauth/` (`oauth_clients`, "Connected
  applications") is EuroMilesCRM acting as an OAuth *provider* — third
  parties authenticating into us — the opposite direction from a user
  connecting an automation *out* to some third-party API.

23. **Saved connections for the generic HTTP/webhook node.** Name a
    connection once (base URL + auth — API key, Bearer token, or Basic),
    store it, and reference it from any `action.http.request` node across
    any automation instead of pasting raw headers each time. This is the
    actual buildable piece of what "seamless connections" is getting at —
    not a 2,900-app marketplace, which is the wrong scope for a vertical
    CRM and a different product-category decision, not a canvas gap.

## 8. n8n use-cases blog audit — mapped against our real node set

Source (marketing content, no actual workflow definitions, figures
unsourced — treated as a list of use-case categories only, not evidence):
kuchoriyatechsoft.com's "n8n Workflow Automation Use Cases." Ten generic use
cases, mapped against what's actually in `node-registry.ts` and the engine
today, not assumed:

**Already implemented for real, confirmed against the code:**
- *CRM workflow automation* (sync contacts/orders/payments) — this is
  exactly `wf_crm_lifecycle_enqueue` (the ten CRM lifecycle triggers already
  shipped) plus `action.database.update`.
- *Lead management* (enrich, score, route) — `lead.create`,
  `ai.classify_lead`, and the real skill-based handoff router
  (`wa-handoff-routing.server.ts`) already cover scoring and routing; field
  enrichment is possible today via `action.http.request` against any
  enrichment API (subject to the saved-credential gap, item 23).
- *Embedded workflow automation* (a SaaS product's own customers build
  automations inside it, multi-tenant) — this is not a gap, it's the core
  product: EuroMilesCRM's whole workspace-scoped builder already *is* this.
- *Business app & data connectivity* (move data between systems) — the
  generic `action.http.request`/`action.webhook.send` fallback already
  covers anything with an HTTP API, same caveat as item 23.

**Already a known, documented gap — not new, cross-referencing:**
- *SaaS backend prototyping* (build an endpoint fast, respond to callers) —
  this needs `trigger.webhook`/`trigger.api` to actually work as a public,
  synchronous-response route. The pre-existing `docs/workflow-trigger-
  wiring-audit.md` already flags exactly this (Group D: "no public route
  exists"). Same gap, independently surfaced by a second source.

**Designed, not yet built:**
- *AI Agent workflows* (bot answers routine questions, routes complex ones
  to a human) — this is §3's AI Agent node plus the real handoff router for
  the human-escalation half.
- *Cross-department workflows* (handoff between teams, escalation) — the
  error-branch pattern (§ mockup) and the real handoff router cover the
  mechanism; nothing new here beyond what's already in this doc.

24. **RAG (retrieval-augmented generation) — search internal docs/files to
    answer questions, with embeddings kept current automatically.** The
    page lists this as a top-5 use case. We have nothing here: no vector
    store, no embeddings pipeline, no document-search node. Related to but
    bigger than the "knowledge base" item already noted as agent-feature
    deferred-to-v2 (§3's "what not to build yet," and the glossary's
    knowledge-base term in §6) — a knowledge base is the agent *consuming*
    a small set of uploaded files; RAG as described here implies an
    ongoing pipeline that keeps embeddings in sync as source documents
    change. Flagging as its own item since it's bigger scope than a single
    agent's attached files: worth a real decision (build a managed
    embeddings/vector-search service, or defer entirely) before promising
    it, not something to fold into the Agent node by default.

**Explicitly out of scope, not gaps to chase:** IT operations automation
(server health, provisioning, backup verification) and security operations
automation (threat detection, access reviews, audit-log analysis) are both
listed as top use cases on the page, but neither is this product's vertical
— EuroMilesCRM is a sales/marketing/support CRM, not an IT-ops or
secops platform. Not recommending these; noting only so it's a deliberate
skip, not an oversight.

## 9. Google Workspace (Sheets/Docs/Drive) — real marketplace, disconnected from the canvas

The user asked specifically about Google Sheets/Docs/Drive. Traced it
through the real code rather than guessing:

- **A real, separate "Integrations marketplace" exists**
  (`src/lib/integrations/providers.ts`,
  `src/routes/_authenticated/integrations.*`) with genuine OAuth2 for
  Google Workspace. Calendar, Drive, and Contacts each have working
  server-side runtime (`google-api-runtime.server.ts`): Drive can list and
  upload files, Calendar lists/creates events, Contacts lists/upserts.
- **Google Sheets is declared but not implemented — a real bug.** The
  marketplace entry claims `hasServerRuntime: true` and lists read_range /
  append_rows / update_range actions plus a "new or updated row" trigger,
  with a tagline promising "automate row-based workflows." The runtime
  dispatcher (`runGoogleApiAction`) only branches on `google-calendar`,
  `google-drive`, `google-contacts` — there is no `google-sheets` branch at
  all. Calling any Sheets action today hits the unsupported-action throw.
  This is advertised as working in the UI and isn't; worth fixing
  independent of anything else in this doc.
- **Google Docs doesn't exist anywhere** — not a marketplace listing, not a
  runtime function, nothing.
- **The real problem: this marketplace and the automation canvas are two
  disconnected systems.** `node-registry.ts` has zero Google-anything node
  types. A workspace can connect Google Sheets/Drive/Calendar/Contacts in
  Settings, but none of them can be dragged onto the workflow canvas as a
  trigger or action — connecting an app in the marketplace does nothing for
  automations. Even if Sheets' runtime existed, its "new row" trigger has
  no emit call site anywhere in the codebase — the same dead-trigger
  pattern already catalogued for 19 other types in
  `docs/workflow-trigger-wiring-audit.md`, just not previously counted
  because it lives in a different registry than the one that audit covered.

25. **Wire the existing Google Workspace marketplace into the automation
    engine.** Not a from-scratch integration — the OAuth, credentials, and
    (for Calendar/Drive/Contacts) working API calls already exist. What's
    missing is the bridge: register `action.google_sheets.append_row` /
    `.read_range` / `.update_range`, `action.google_drive.upload_file` /
    `.list_files`, `action.google_calendar.create_event`,
    `action.google_contacts.upsert` as real node types in
    `node-registry.ts` that call into `google-api-runtime.server.ts`
    (after fixing the missing Sheets branch), and wire `watch_rows` to a
    real poll/emit path the way `trigger.contact.date_field`'s sweep works.
    This is cheap relative to its value — the hard part (OAuth, API client,
    credential storage) is already built and working for three of the four
    apps; only the canvas-facing node layer and the Sheets runtime gap are
    missing.

## 10. App connector priority list (Gmail, Outlook, Notion, Zoom, Teams, Meet + the rest)

User asked for Gmail, Drive, Outlook, Notion, plus Zoom/Teams/Google Meet
meeting links. Traced every one through the real code rather than guessing.
Same pattern as §9 repeats across the whole marketplace: `runtime.server.ts`
(the generic dispatcher all OAuth2 marketplace providers are supposed to go
through) has **zero per-provider branches at all** — only Google
Calendar/Drive/Contacts get real API calls, via a separate file
(`google-api-runtime.server.ts`) that isn't part of the generic dispatcher.
Every other OAuth2 marketplace entry is declared with a full capability
list and `hasServerRuntime: true` and has no implementation behind it.

**Tier 1 — real, working code exists today; wire into `node-registry.ts`, don't rebuild:**
- **Gmail** — `src/lib/email/gmail.server.ts` has a real, working
  `sendGmailEmail`, message/attachment fetch, token refresh/revoke. Used
  today for the email channel, not exposed as an automation node.
- **Google Calendar** — real create/list/update/cancel event calls.
- **Google Drive** — real list/upload file calls.
- **Google Contacts** — real list/upsert calls.
- **Zoom** — `src/lib/booking/providers/meeting/zoom.server.ts` has a
  real, working `createMeeting` call with a genuine access token exchange
  — but it's scoped inside the booking module's meeting-link generator,
  not callable as a general automation action. Needs generalizing, not
  building from scratch.
- **Microsoft Teams (meeting link)** and **Google Meet (meeting link)** —
  same situation as Zoom: real code in
  `src/lib/booking/providers/meeting/{teams,google-meet}.server.ts`,
  booking-scoped only. The user's "get Zoom/Teams/Meet meetings" ask is
  **already solved for the booking flow**; what's missing is the same
  capability as a standalone action node any automation can call, not
  only one triggered by a booking.
- **Slack (incoming webhook)** — `action.slack.notify` already works today
  as a real automation node. This fully covers "post a message to Slack"
  already; no new work needed for that specific capability.

**Tier 2 — advertised in the Integrations marketplace, `hasServerRuntime:
true`, but no actual implementation exists — same bug class as the Google
Sheets finding in §9, confirmed across the rest of the marketplace:**
- **Google Sheets** (read/append/update rows, new-row trigger) — bug
  already documented in §9.
- **Microsoft Teams — channel messaging** (`post_message`) — distinct from
  the meeting-link generator above; this is "post an alert to a Teams
  channel," and it's declared but not implemented.
- **Microsoft 365 / Outlook** (`send_mail`, `list_files`) — declared, not
  implemented. This is the user's "Outlook" ask specifically — currently
  not real anywhere.
- **Slack (OAuth, `post_message`/`slash_command`)** — declared, not
  implemented, but lower priority: the existing real webhook-based
  `action.slack.notify` already covers the common case (post a message).
  Only worth fixing if slash-command *triggers* or richer OAuth scopes
  (reading channel history) become a real need.
- **Discord** — same pattern, declared and not implemented.

**Tier 3 — not present anywhere in the codebase, genuinely net-new:**
- **Notion** — zero references anywhere. Real demand across verticals
  (shared docs, lightweight CRM-adjacent databases, team wikis) — worth
  adding: page create/update, database row create/query as actions, plus
  a Notion-as-knowledge-base angle that ties into the RAG item (§8 item 24)
  if that gets built.
- **Google Docs** — zero references anywhere, not even a marketplace
  listing. Create/append/export as actions.
- **Google Meet as a standalone connector** — today it only exists buried
  in the booking meeting-link generator (Tier 1); promoting it to its own
  marketplace entry + node, independent of booking, is lower effort than
  it looks since the OAuth and API call already exist, just needs the same
  generalization as Zoom/Teams above.

**Recommended build order for this section specifically**: fix the Tier 2
bugs first (Sheets, Teams channel messaging, Outlook) since they're
advertised as working and aren't — that's a trust problem, not just a
missing feature. Then wire all of Tier 1 into the canvas (cheapest, real
code already exists). Notion and Google Docs (Tier 3) are the only
genuinely new integration work in this list.

## 11. "The Ultimate n8n Starter Kit" (PDF, 36 pages) — audited against real code

User-supplied PDF, extracted and read in full (not a technical spec — a
beginner course covering triggers/nodes/expressions/error-handling/AI
agents at a conceptual level). Checked every concrete node/feature it names
against `node-registry.ts` and the engine directly, not assumed.

**Already covered, confirmed:** triggers/actions/conditions (core engine
model), Edit Fields/Set-equivalent (`logic.set_variable`), HTTP Request
(`action.http.request`), manual vs. production execution modes, OAuth2/API
key/Basic auth as credential types (API key and Bearer already supported on
the generic HTTP node per item 23; Basic Auth works the same way — header
value, not a distinct mechanism), the AI node family (summarization/Q&A/
basic-LLM-chain map to our existing single-call `ai.*` nodes and the AI
Chain tier already recommended as item 20), sub-workflow-as-tool (already
an open question in §3 item 3, re-confirmed here as a real n8n primitive
— still unresolved, not newly found).

**New gaps, found by checking the actual node registry, not assumed:**

26. **No free-form code/script node.** `logic.expression` is a single
    safe-expression evaluator ("evaluate a safe expression and expose the
    result as a variable") — not n8n's Code node, which runs multi-line
    custom JavaScript (loops, array filtering, arbitrary transforms) and
    returns a full item array. Real gap for anyone whose transform needs
    more than one expression. Needs a sandboxing decision before building
    (n8n's Code node runs in a restricted JS vm) — this is a security
    surface, not just a feature to add.
27. **No Merge node** (icon reference confirmed against a real n8n screenshot: a converging-funnel symbol in a plain gray circle, same neutral style as every other generic node — no special treatment needed beyond §14's icon spec) (combine two branches' data by index or key — e.g.
    join a CRM lookup result with the original trigger payload into one
    item). Nothing in `node-registry.ts` does this; a graph can branch but
    has no way to rejoin two branches' data into one item afterward.
28. **No Split Out / Aggregate / Limit.** Split Out turns one item's array
    field into N separate items (fan-out for per-item processing — e.g. a
    deal with 5 line items becomes 5 items); Aggregate is the reverse
    (group many items back into one); Limit caps how many items pass
    through. `logic.loop` iterates but doesn't produce fanned-out items
    downstream the way Split Out does. All three are basic, frequently-used
    n8n primitives with no equivalent here.
29. **No workflow-level Error Workflow.** Distinct from the per-node
    four-way error policy already designed for the AI Agent node (§3 item
    7): n8n lets you assign a *different whole workflow* to run whenever
    *any* unhandled error occurs in a given workflow (via Workflow
    Settings), not just route to an error branch within the same graph.
    Worth deciding whether the four-way per-node policy should generalize
    to every node type (not just the Agent node) before or alongside this.
30. **No `$workflow` / `$env` equivalent in expressions.** Our
    `{{upstream.output}}` style interpolation (confirmed real, used
    throughout) only reaches node output data. n8n also exposes the
    workflow's own metadata (name, id) and instance environment variables
    inside any expression. Minor compared to 26–29, but cheap once the
    expression engine is being touched for other reasons.

**Not pursued, correctly out of scope:** the PDF's AI-agent theory (reactive
vs. goal-based vs. utility-based vs. learning agents), prompting technique
advice (few-shot, temperature, role assignment), and n8n-vs-Zapier-vs-Make
business comparisons are course content for a human learner, not product
features — nothing to build from that material.

## 12. "Master n8n with 17 Nodes" (PDF, user-supplied, full text) — confirms and refines, three real additions

Second PDF, 39 pages, exhaustively named: Schedule Trigger, Event Trigger,
Sub-workflows, Split Out, Aggregate, Edit Fields, If, Switch, Code, HTTP
Request, Loop, Webhook + Respond to Webhook, AI Agent, Tools, Structured
Output Parser, Google Sheets. 14 of 17 just confirm items already in this
doc (Schedule/Event triggers → trigger-wiring-audit's Groups A/C; Edit
Fields → `logic.set_variable`; If/Switch → `logic.if`/`logic.switch`; Code
→ item 26; Split Out/Aggregate → item 28; HTTP Request → real;
AI Agent/Tools/Structured Output Parser → §3, confirms the design closely,
including the "parse final output only, not intermediate tool calls" nuance
worth keeping in mind when Arena builds the output-parser sub-node; Google
Sheets → §9's bug finding). Three items need more than a checkmark:

- **Sub-workflow mechanics, now concrete enough to resolve the open
  question in §3 item 3.** The child workflow gets an explicit
  "callable by" access-control setting (don't expose every automation as a
  callable tool by default — opt-in per automation, same instinct as the
  MCP opt-in in item 16); the caller can reference the child four ways
  (by ID, a saved parameter set, a local file, or a URL); inputs map
  automatically when the child declares structured fields; and execution
  history should link parent-and-child runs for debugging. Worth building
  to this shape rather than inventing a thinner version.
- **Respond to Webhook is a distinct, separate piece from the webhook
  trigger itself** — refines the existing `trigger.webhook`/`trigger.api`
  gap (trigger-wiring-audit Group D, also item in §8). It's not enough to
  make the trigger fire; a synchronous caller (a form, another system
  expecting a reply) needs the workflow to send back a *shaped* response
  — custom JSON/text/redirect/status code — not just an empty 200. Model
  this as a distinct node (same split n8n uses), not a config flag on the
  trigger.
- **Our `logic.loop` doesn't actually do what n8n's Loop does — bigger gap
  than item 28 implied.** Checked `node-registry.ts` directly: the node's
  own description says it "materializes the array only... per-item
  sub-graph re-execution is not implied." n8n's Loop Over Items batches N
  items and re-runs the *downstream nodes* once per batch until a "done"
  exit, which is how rate-limited API calls, paginated fetches, and
  "message 500 contacts without getting banned" patterns actually work.
  Split Out (fan one item's array into N separate items, each walking the
  rest of the graph independently) has the same real requirement
  underneath it. This is likely an engine-level change (the runner needs
  to support re-entering a sub-portion of the graph per item/batch), not
  just a new node type — flag to Arena as a bigger lift than items 27/28
  read at first.

## 13. "200 Ready to Deploy n8n AI Agents" (PDF, 103 pages, read in full) — verdict and 4 real new items

User-supplied catalog of ~200 template descriptions across Sales/IT-Ops/
Marketing/Support categories. Read every entry rather than sampling.
Enumerating feasibility per-template would be noise, not useful — nearly
all 200 are combinations of the same ~15 primitives (AI Agent + tools,
RAG, webhook triggers, Telegram/WhatsApp/Slack, Google Workspace, specific
SaaS CRUD) already tracked in §1–12. Once the AI Agent node, Sub-workflows,
Google Workspace wiring, Notion, RAG, Code node, Split Out/Aggregate,
Merge, and Webhook+Respond are built, the large majority of these 200
become buildable in spirit — not literal clones, since many lean on
scraping/voice/video vendors (Apify, Bright Data, VAPI, ElevenLabs,
Klap, Leonardo.ai, Veo3) this product has no reason to integrate with
directly.

**Four genuinely new items, not covered by anything already in this doc:**

31. **AI media generation (image/video/voice) as its own action-node
    category.** Every `ai.*` node we have is text-in, text-out. A
    meaningful slice of this catalog (viral video generation, AI image
    generation, voice synthesis for voice-based booking/support agents)
    needs image/video/voice *generation*, not just text reasoning — a
    different provider class (DALL-E/image models, text-to-speech) from
    what `ai.generate_reply`/`ai.summarize`/etc. call today. Worth a
    decision on which 1-2 providers to support first rather than chasing
    the whole catalog's vendor list.
32. **Browser-control as an agent tool type.** Several templates give the
    AI Agent control of a remote browser (navigate, click, fill forms) to
    complete a task no API covers — a different tool category from the
    HTTP/action-node tools already in the §3 tool allow-list design.
    Lower priority than the others here; flag for later, not v1.
33. **True parallel fan-out/fan-in, distinct from Split Out.** One
    template pattern runs several independent, long-running branches
    *simultaneously* and waits for all to finish before continuing
    (`Promise.all`, not per-item iteration). Our engine currently walks
    edges one at a time; this needs the runner itself to support starting
    multiple branches concurrently and joining on completion — a different
    engine capability from both Split Out (item 28, per-item fan-out) and
    Merge (item 27, combine two branches' *data*). Worth noting as
    related to but distinct from both.
34. **Meta-automation: workflows that manage the platform's own
    automations.** A real recurring pattern here: back up all workflows to
    Git/Drive on a schedule, alert on any workflow's error centrally, get
    a dashboard of all workflows via the platform's own API, even query
    workflow metadata with an AI agent. This needs an internal
    read/write API surface over `automations`/`workflow_versions` that an
    automation itself can call — the self-referential counterpart to
    exposing automations to *external* MCP clients (item 16): here the
    *consumer* is another automation inside the same product, not an
    outside AI client. Worth deciding whether to build this as part of
    item 16's MCP-server work (reuse the same API) or as a separate,
    simpler internal tool — likely the former, since the capability is
    the same, only the caller differs.

## 14. Visual redesign: match n8n's canvas style — supersedes the earlier 4-kind-color recommendation

User asked explicitly: nodes, branches, trees, links, and icons should
look like n8n's own canvas. This is a real direction change, not an
addition — it **replaces** the 4-color semantic-kind-token recommendation
in `WORKFLOW_CANVAS_VISUAL_REVIEW.md` (trigger=emerald/action=sky/
logic=amber/ai=fuchsia on every node). Arena should build to the spec
below instead of that earlier one. The published mockup
(`project/Main.dc.html` in the artifact) now reflects this throughout —
every node type restyled, not just the AI Agent.

**What changed, concretely:**

- **No colored top-strip bar, no kind-tinted icon chip.** n8n nodes are a
  flat white card; the node's own identity comes from its real, full-color
  brand icon (WhatsApp's green bubble, Slack's four-color mark, Gmail's
  red envelope) sitting directly in the card — not a 4-way category color
  system. Generic/non-branded nodes (If, HTTP Request, Code) use a plain
  gray-stroke icon with no background tint at all.
- **Card shape**: white `#fff`, border `1.5px solid #dcdfe4`, radius
  `10px`, faint shadow `0 1px 2px rgba(20,20,30,0.04)`. Compact — roughly
  200×68px for a simple one-line node, taller only when the node genuinely
  needs more (If's 3 outputs, the Goal node's extra line).
- **Connectors**: left input is a small gray triangle/chevron notch
  against the node's edge (not a circle); right output is a small white
  circle with a gray ring, sitting half outside the edge. Branch-specific
  outputs (If's true/false/error) keep their own dot, colored only when
  the branch itself is semantically different (error stays
  `#e8573f`/red-orange; true/false stay neutral gray, following n8n's own
  choice to leave ordinary branches uncolored and reserve color for
  something that actually needs to stand out).
- **Edges**: flat gray `#b9bcc5`, elbow-joined (routed at right angles with
  small rounded corners) rather than a single straight diagonal, matching
  n8n's orthogonal-routing look. A small square "+" affordance sits on a
  connection to show where a node can be inserted inline — shown statically
  in the mockup on one edge as a reference; Arena should make it a
  real hover affordance, not a permanent fixture.
- **Cluster sub-node ports** (the AI Agent idiom from §3): dashed
  connector, a small rotated-square ("diamond") joint where the dashed
  line leaves the root node, label above the line, circular sub-node
  below — this was already right in the previous mockup version, kept
  as-is, just re-skinned to the new neutral palette.
- **Run-status and pinned-test-data badges, the dashed Goal node, the
  sticky note, minimap, and zoom controls** all kept their existing
  behavior, re-skinned to the new neutral gray/white palette instead of
  the old 4-color one.

**What Arena should do with `custom-node.tsx` / `workflow-builder.tsx` /
`node-palette.tsx`**: replace `KIND_STYLES`'s 4-color lookup (and its
mirror in the minimap's `nodeColor` and in `node-palette.tsx`/
`quick-add-picker.tsx`) with a per-node-type icon registry — each node
type in `node-registry.ts` gets its own icon (a real brand SVG where one
exists — WhatsApp, Slack, Gmail — and a plain gray-stroke generic icon
otherwise), not a 4-way kind color. This is a bigger change than the
color-token consolidation `WORKFLOW_CANVAS_VISUAL_REVIEW.md` asked for;
treat that doc as superseded by this section for anything about node
color, and still valid for anything it said that isn't about color (none
of its other points conflict with this).

## Suggested build order for Arena

1. Per-node funnel analytics (item 2) and re-entry/frequency-cap (item 3) — both
   cheap, both real production gaps, neither blocked on a design decision.
2. Goal/exit node (item 4) — needs one decision: does an exit remove the run
   from `workflow_queue` outright or mark it completed-early? Small, answerable
   quickly.
3. AI Agent node (§3) — the big one. Needs the tool-allow-list and sub-workflow-
   as-tool question settled first (does a "call another automation" primitive
   already exist anywhere in the engine? If not, that's a prerequisite, not
   part of the agent node itself).
4. Per-node execution inspector (§5 item 11) — bumped up after the n8n
   features audit; cheap, and closes the biggest debugging-UX gap.
5. A/B split node, sticky notes, pinned test data, versioning UI, health
   dashboard, template gallery (§5 item 10) — roughly in that order, none
   blocking the others.
6. Replay past runs (§5 item 12) and live-updating run view (§5 item 13) —
   both build on #4, do them after.
7. Environment promotion (§5 item 15) — defer; needs a product decision on
   whether EuroMilesCRM gets multiple environments per workspace at all.

## 15. Exact visual idiom corrections (verified against the n8n reference mockup fix)

Re-checked the four n8n reference screenshots against our own canvas mockup and
found the mockup itself was still missing the idiom in several concrete,
implementable ways. These are exact, not stylistic suggestions — build to these
values.

1. **Trigger node shape**: `border-radius: 45px 10px 10px 45px` (fully rounded
   left edge, normal right edge) — not the same rounded-rect as other nodes.

2. **AI Agent cluster ports** (the thing still not rendered anywhere in real
   code): below the AI Agent node, one port per sub-connection —
   Chat Model (required, label gets a literal red `*`), Memory, Tool
   (repeatable — multiple sub-nodes fan out from the same port, side by side),
   Output Parser. Each port: a small rotated-square "diamond" connector dot at
   the node's bottom edge, a dashed vertical line (`border-left: 1.6px dashed`)
   dropping ~26-30px, then a small circular sub-node (36-40px diameter, white
   fill, 1.5px border) with a brand/concept icon inside, label below. An
   unfilled port shows a small square "+" instead of a circle. Sub-nodes get
   their own green checkmark badge when executed, independent of the parent
   node's badge.

3. **Execution state is a border color, not a floating badge.** Executed node
   = `border-color: #16a34a` (green) on the whole node, plus a small checkmark
   circle at **bottom-right**, overlapping the border (`right: -7px; bottom:
   -7px`) — not top-right. Error state is the same pattern in red, with the
   word "Error" next to the failing output port and a red-outlined add-button
   on that branch.

4. **Connector handles**: every edge gets a small filled grey circle
   (`6px`, `#9aa0ad`) at its start and a small triangle arrowhead
   (`border-left: 6px solid #b9bcc5`, transparent top/bottom) at its end,
   flush against the next node's input edge. Plain lines with no handles is
   not the idiom.

5. **Branch nodes get literal inline "true"/"false" chips** right at the
   node's output edge (small grey pill, `#f1f2f5` bg, `#596273` text,
   ~9.5px font) — in addition to, not instead of, any domain-specific branch
   label pill further down the canvas (e.g. "High-Intent Lead").

6. **Every open branch end gets a trailing "+" add-node tile**
   (20x20px, 1.3px border, 5px radius) — a chain that just stops with no
   add-affordance is not the idiom.

7. **Node subtitle convention**: `<verb>: <object>` lowercase, taken from the
   node's actual configured operation — e.g. `append: nurture list`,
   `sendMessage: team`, `create: event` — not a generic category description.

8. **Still open, not yet fixed even in the mockup**: edge routing is straight
   orthogonal line segments (absolutely-positioned divs), not the real
   elbow/bezier SVG path routing n8n uses. Fixing this means switching the
   canvas's edge-rendering to SVG `<path>` with rounded corners — a real
   rendering change, not a CSS tweak. Flagged here so it isn't silently
   skipped when this section is implemented.

None of this needs design judgment — it's copy-exact from the reference
screenshots and the corrected mockup. Build it to these values, not to taste.

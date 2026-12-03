# AI Agent node — design, and what is actually built

Status: **decision layer built and tested; the provider loop is not.** That split
is deliberate — see "Why in this order" below.

- Built: `src/lib/workflows/ai-agent-plan.ts` (pure), 24 tests in
  `tests/unit/ai-agent-plan.test.ts`, registry entry `ai.agent` with
  `implemented: false` so it renders for a saved graph and is **not offered in
  the palette**.
- Not built: prompt assembly, provider call, turn loop, approval UI, per-run cost
  accounting, resume-after-approval.

## The problem this node solves

Every existing `ai.*` node answers a question: classify this, summarise this,
draft a reply. They are single-shot and predictable — the model cannot *do*
anything, so the worst case is bad text.

An agent node is different in exactly one way: the model chooses actions and the
engine runs them. That converts a text-quality problem into an
authorisation problem, which is why the first thing built is the authorisation
question and not the prompt.

## Shape of the node

Inputs (already in the registry, so the inspector renders them):

| Input | Meaning |
|---|---|
| `system` | Instructions for the agent |
| `allowed_tools` | Comma-separated node types the model may choose. Empty = any known tool that is not forbidden |
| `approval_required_tools` | Tool calls that stop the run and wait for a human |
| `max_steps` | Model turns before the agent must stop and report |
| `max_tool_calls` | Tool calls per turn |
| `budget_tokens` | Hard token ceiling for the whole run |
| `provider_id`, `model` | Same provider resolution as the other AI nodes (`runChat`) |

Outputs: `text`, `steps`, `tool_calls`, `stopped_reason`.

## The rules, as implemented

`planAgentStep(config, state, proposal, knownTools)` returns one of five
decisions. Order is the design:

1. `final` → **finish**.
2. **Step limit** → stop. Reaching `max_steps` ends the run before a tool is even
   considered.
3. **Token budget** → stop. Checked *before* the tool, so a denied tool cannot be
   used to keep a run alive past its ceiling.
4. **Forbidden tool** → refuse. A fixed policy list (`database.delete`,
   `billing.*`, `integration.secret.*`, `action.bulk_send`) that cannot be enabled
   from the builder. Justification: an agent is a non-deterministic actor; the
   irreversible operations should not be one hallucination away.
5. **Not in the allow-list** → refuse. An empty allow-list means "any known tool
   that is not forbidden", so an agent configured loosely still cannot reach the
   policy list.
6. **Unknown to the registry** → refuse. Never call what the engine cannot run.
7. **Identical repeat** (same tool + same arguments, third time) → stop. Identical
   arguments cannot produce a different result; further turns only cost tokens and
   duplicate side effects.
8. **Approval required** → `needs_approval`, which parks the run.
9. Otherwise → **call**.

Config is clamped rather than trusted: `max_steps: 0`, a negative budget or a
blank field becomes the minimum safe value, because a guard that can be disabled
by leaving a field empty is not a guard.

`advanceAgentState` applies a decision to the run state so callers cannot forget
to count a step or push history — a loop guard that depends on the caller
remembering is a loop guard that will be forgotten.

## Why in this order

The alternative — build the loop first, add limits later — is the usual order and
the wrong one here. Once an agent can send a WhatsApp message, "add the allow-list
later" means shipping a window in which the model's choice of tool is unmediated.
The pure layer costs a day, is testable without a provider, and is what the loop
will consult, so nothing built later replaces it.

## What the build still needs (in order)

1. **Prompt assembly + turn loop** in `ai-eval.server.ts` as `evalAiAgent`, behind
   `implemented: true` only when it can run. Uses `runChat` like the other nodes,
   with a tool schema generated from the allow-list. Rough size: 2–3 days.
2. **Parking for approvals** — reuse the existing suspend/resume machinery
   (`logic.wait_for_reply` already parks a run mid-graph). An approval is a park
   whose resume input is `{approved: boolean}`. Rough size: 1 day, mostly UI.
3. **Approval surface** — inbox-style card: who asked, which tool, which
   arguments, approve/reject, and what happens on reject. Without this, an
   approval gate is a run that silently never finishes.
4. **Cost and budget accounting** — every AI call already logs cost
   (`logAIRequest`); the agent must sum per run and stop at the ceiling using the
   *provider's* usage, not an estimate.
5. **Eval harness** — a set of transcript fixtures ("customer asks for a refund",
   "customer asks to delete their data") asserting the decisions the policy layer
   makes. This is where prompt quality gets measured instead of admired.
6. **Per-run trace** — one row per turn in `workflow_run_steps`, so the funnel
   (see `20261128200000_workflow_node_funnel.sql`) shows where an agent run died.

## Open questions that need a product answer, not a code answer

- **Whose voice?** If the agent sends messages, the customer is talking to the
  brand. Does the agent disclose that it is automated? Recommended: yes, in the
  first message of any thread it starts.
- **Refund-shaped tools.** `billing.*` is forbidden by policy. If the product
  wants an agent to issue refunds, that is a decision to change the policy list
  with an approval gate in front of it — not a change to this module's defaults.
- **Escalation.** An agent that refuses three times in a row should hand off to a
  human rather than keep refusing. That needs the handoff queue
  (`crm.handoff`) and a rule the customer can see.

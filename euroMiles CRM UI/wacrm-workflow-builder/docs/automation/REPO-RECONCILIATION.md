# M0 Repository Reconciliation: Workflow Builder (v2.2 addendum)

Status: **M0 gate NOT PASSED.** Read-only inventory with two safe prototype fixes. No production code on `main` was changed.
Repository: `euromilesofficial/EuroMiles-WACRM`
`origin/main` at audit time: `3aea611` (commit date 2026-12-03). Note: some branch commit dates run to 2026-12-14, which is later than the session date (2026-11-13). Treat repo timestamps as reported.

---

## 1. What was done in this pass

| Action | Result |
|---|---|
| Clone `main` with the supplied token (token used in memory only, not written to disk) | OK, 2,325 tracked files |
| Inventory automation, AI, BYOK, queue, SSRF, tests, branches | Done (section 3–4) |
| Compare with the prototype and the `workflow-builder-ui` branch | Done (section 4, 6) |
| Fix A01 (legacy agent auto-bound to `ai1`) in the prototype | Fixed; `npm run test:unit` 9/9 |
| Fix A05 (tool risk normalisation) in the prototype | Hardened; fail-closed; tests INT-002a–d |
| Prototype build, type check and browser suites | Green (section 7) |
| Write this report on branch `integration/workflow-builder-m0` (from `origin/main`) | Docs only |
| Build of `main` and its existing test suite | **NOT RUN.** Dependencies not installed; see section 9 |

---

## 2. Branch state

| Branch | vs `main` | Last commit | Notes |
|---|---|---|---|
| `main` | base `3aea611` | 2026-12-03 | Real CRM + workflow engine. 1 test file in the tree. |
| `workflow-builder-ui` | 53 ahead, 2 behind | 2026-12-01 | Canvas §14/§15, AI Agent decision layer, loop circuit breaker, funnel analytics, cross-tenant RLS tests. **Diverged tree**: diff vs `main` is 3,027 files (+97,225 / −608,252) and contains a nested copy `Whatsapp-Automation-crm-wacrm-734/`. |
| `cms-email-module` | 42 ahead, 0 behind | 2026-12-14 | Not reviewed in this pass. |
| `workflow-node-gaps` | 12 ahead, 2 behind | 2026-11-29 | Not reviewed in this pass. |
| `euromiles-crm-ui-upload` | 1 ahead, 2 behind | Upload commit | Prototype copy under `euroMiles CRM UI/`. |
| `integration/workflow-builder-m0` | created from `3aea611` | this commit | Holds this report only. |

---

## 3. Inventory on `main` (`3aea611`)

Evidence is by grep and file reads. The build, the test suite and runtime behaviour were not executed.

### 3.1 Workflow engine and registry (real code)
- `src/lib/workflows/engine.server.ts` (1,236 lines): `executeAutomation` (L51), `executeNode` (L299). Node dispatch: `trigger.*` passthrough (L305), `ai.*` via `AI_NODE_HANDLERS` (L307–308), then a `switch` (L314) with 51 `case` labels.
- `src/lib/workflows/node-registry.ts` (1,965 lines): **124 unique declared node types** by prefix count: `action.` 42, `ai.` 15, `logic.` 19, `trigger.` 48.
  - The audit's "91 nodes" does **not** match. Use 124 as the M0 figure, and re-count with the same method after any change.
- Declared types with **no matching string literal** in the engine files scanned: `action.call.initiate`, `action.crm.handoff`, `action.database.update`, `action.lead.create`, `action.omnichannel.cascade`, `action.omnichannel.send`, `action.slack.notify`, `action.whatsapp.archive_conversation`, `logic.loop`, `logic.wait_for_reply`. These are probably definition-only or dispatched another way. **Verify at runtime (not tested).**
- Other files: `validation.ts` (81), `logic-eval.ts`, `variables.ts`, `ai-eval.server.ts` (15 `ai.*` handlers), `marketing-actions.server.ts`, `templates.ts`, `marketplace.functions.ts`, `workflows.functions.ts`.

### 3.2 Queue, retries and dead-letter (real code)
- `src/routes/api/public/hooks/workflow-queue.ts` (131 lines): cron-driven processor. Leases jobs with `wf_queue_lease` (migrations `20260731171854_b43cfdc2…` and `20260731160143_56b04a1c…`). Batch 10, 60 s lease, exponential backoff, `max_attempts`, then `dead`. Guarded by `x-cron-token`.
- Delivery is at-least-once. **No effect ledger or idempotency record for external side effects was found** in this pass.

### 3.3 Persistence referenced by the engine
`workflow_runs`, `workflow_run_steps`, `workflow_queue`, `workflow_versions` (migrations `20260720102100_…` and `20260717160252_…`), `workflow_templates`, `workflow_variables`, `automations`. Immutability and pinning of `workflow_versions` are **unverified**.

### 3.4 SSRF and outbound calls
- `engine.server.ts` ~L248–259, `assertSafeWebhookUrl`: checks the **literal hostname only**. It does no DNS resolution, no IPv6 mapped-address check, no redirect check and no response-size limit. It does **not** meet INT-022.
- The engine imports `createHmac` (`node:crypto`), so webhook signing exists.

### 3.5 Visual builder and screens (real code)
- `src/components/app/automations/builder/workflow-builder.tsx` (1,110 lines), built on `reactflow ^11.11.4`. Also `node-palette.tsx`, `node-inspector.tsx`, `custom-node.tsx`, `quick-add-picker.tsx`, `simulate-run-dialog.tsx`, `template-gallery.tsx`.
- `src/components/app/automations/workflows-list.tsx` (799), `workflow-monitoring.tsx`, `ai-automations-panel.tsx`, `variable-manager.tsx`, `template-marketplace.tsx`.
- Routes: `automations.tsx`, `automations.index.tsx`, `automations.$workflowId.tsx` (267), `automation-flows.tsx`, `webhook-automation.tsx`.

### 3.6 AI runtime and BYOK (real code)
- `src/lib/ai/`: `complete.functions.ts` (`runChat` L225, `aiChat` server function L370), `registry.server.ts`, `rate-limiter.server.ts`, `cost.ts`, `errors.ts`, `config.functions.ts`, `settings.functions.ts`.
- Providers: `src/lib/ai/providers/anthropic.server.ts`, `gemini.server.ts`, `openai-compat.server.ts`.
- **A tool-call contract already exists** in `src/lib/ai/types.ts` (L18–73: `tools`, `tool_choice`, `tool_calls`, `finish_reason`).
- Tables: `ai_providers`, `ai_models`, `ai_prompts`, `ai_provider_health`, `ai_request_logs`, `ai_usage_daily`, `ai_feature_config`.
- **BYOK is already built on the Supabase Vault** (`20261025190000_tenant_ai_provider_byok.sql`): `ai_providers.credential_source` (`platform` | `workspace`), `vault_secret_id`, `api_key_last4`; RPCs `set_workspace_ai_provider_byok`, `get_ai_provider_vault_key`, `delete_workspace_ai_provider_byok`; follow-ups `20261025224500` (role check) and `20261026003000` (orphan secret reuse). RLS and role behaviour were **not tested**.

### 3.7 Chatbots (partly inventoried)
- Tables `chatbot_webhooks`, `chatbot_webhook_deliveries`. Builder UI under `src/components/app/chatbots/builder/` and `wa-chatbot/`. The chatbot runtime was **not inventoried**.

### 3.8 Tests, tooling and stack
- **1 test file** in the tree on `main` (`*.test.*` / `*.spec.*`). Configs exist: `vitest.config.ts`, `vitest.rls.config.ts`, `vitest.inbox-focused.config.ts`, `playwright.config.ts`.
- Stack: React `^19.2.0`, Vite `^8.0.16`, TypeScript `^5.8.3`, TanStack Start `^1.168`, TanStack Router `^1.170`, `@supabase/supabase-js ^2.110.5`, vitest `^4.1.10`.
- Two lockfiles on `main`: `package-lock.json` and `bun.lock`. This needs a policy decision.
- Existing handover: `docs/workflow-builder/HANDOVER.md` and `WORKSPACE-STRUCTURE.md`. **Not fully read in this pass.**

### 3.9 CMS
- No `grapesjs` in `package.json` or `src/` on `main`, `cms-email-module` or `workflow-builder-ui`. Pages are in `src/routes/` (`landing-redesign.tsx`, `book.p.$pageSlug.tsx`, `sitemap[.]xml.ts`).
- **The audit's "existing GrapesJS CMS" premise is not supported by the repository.** The CMS owner must confirm which CMS is the real one before any CMS work (A16).

---

## 4. The `workflow-builder-ui` branch (must be reconciled, not merged blindly)

- 53 commits ahead of `main`, last commit 2026-12-01.
- Contains the **AI Agent decision layer**: `src/lib/workflows/ai-agent-plan.ts` (248 lines), `tests/unit/ai-agent-plan.test.ts` (252 lines), `docs/ai-agent-node-design.md`. The commit message says the node is kept unshipped. The module is pure: no network, no database.
- Also: canvas §14/§15 with AI Agent ports (`2f3983e`), a cross-automation loop burst circuit (`0f038bd`, `3dd9058`), a re-entry cap with per-node funnel analytics (`4684f08`, `9df033f`), and a cross-tenant RLS matrix run against real PostgREST (`06a3d1e`, `1623a59`).
- Node registry on that branch: **129 unique types** (action 42, ai 16, logic 19, trigger 52), versus 124 on `main`.
- Test files on that branch: **51**, versus 1 on `main`.
- Its tree differs from `main` (nested folder). A file-level diff is required before any port.

**This is the largest finding.** The AI Agent work the prototype was building in parallel may already exist here, and the audit's "91 nodes" may come from a different count.

---

## 5. Finding verdicts (M0 scope)

| ID | Verdict | Evidence | Action in this pass |
|---|---|---|---|
| A01 | **Confirmed in prototype; fixed** | `model.ts` `loadState` assigned `ai1` to legacy agents. On `main`, no connection-bound agent node exists, so this is an adoption risk, not a live defect. | `migrateAgent()` leaves `connectionId` empty. `validateAgent` blocks publish. Tests INT-001a–e. |
| A02 | **Confirmed as risk** | Main already has engine, registry, queue, AI, BYOK. The prototype duplicates the builder and agent config. Branch `workflow-builder-ui` has parallel work. Node count differs from the audit (124 / 129, not 91). | Decision: reuse main; prototype is design reference only. |
| A03 | **Confirmed** | Prototype `aiProviders.ts` is simulated. Main has `ai_providers` with Vault. | Adapt the UI to `ai_providers`; drop the prototype store. |
| A04 | **Confirmed in prototype** | Prototype validation is client-only. Main has `validation.ts` (81 lines); server coverage **not verified**. | Keep as open. |
| A05 | **Not reproduced as a bypass** | Prototype runtime (`agent.ts` ~L185–189) and preflight (L142) already treat any risk other than `"Read"`, including missing or unknown, as needing approval. | Added load-time normalisation so this is explicit. Tests INT-002a–d. |
| A06 | **Partly confirmed** | Main has leases, retries, dead-letter and run steps. No effect ledger identified. | Open for M2. |
| A07 | **Confirmed on main** | `assertSafeWebhookUrl` checks the literal hostname only. | Open for M2. Main not changed. |
| A08 | **Partly confirmed** | `workflow_versions` exists; immutability and pinning unverified. | Open for M2. |
| A09 | **Unverified** | Prototype only; `NodeConfig` to `nodeSchema.ts` wiring not re-checked here. | Open. |
| A10 | **Open** | Prototype canvas gaps; main builder not yet compared with branch §14/§15. | Depends on section 6 decision. |
| A11 | **Open** | Prototype agent tabs and runtime verified only by existing harness. | Depends on section 6 decision. |
| A12 | **Open** | Prototype `dirty.ts` is module-level. Main not inspected. | Open. |
| A13 | **Confirmed in prototype** | Static catalog. Main has `ai_models` table. | Adapt to DB. |
| A14 | **Open** | Not re-checked. | Open. |
| A15 | **Confirmed** | `main` has 1 test file; prototype harness (Python Playwright) is not in main CI. | Open; port to vitest in M1. |
| A16 | **Not supported by repo** | No GrapesJS in any reviewed branch. | CMS owner must confirm. |
| A17 | Unverified | Tenant model not inspected in this pass. | Open. |
| A18 | Unverified | Simulation vs live boundary not inspected. | Open. |
| A19 | Unverified | Loop brake exists on `workflow-builder-ui` (not `main`). | Open. |
| A20 | Unverified | Log redaction not inspected. | Open. |

---

## 6. Reuse / adapt / replace / defer matrix

| Area | Prototype | `main` | Decision |
|---|---|---|---|
| Visual builder | `Canvas.tsx` | `workflow-builder.tsx` (reactflow) | **Defer.** Decide after gap analysis vs branch §14/§15. Port features, not a second canvas. |
| Graph model | `model.ts` | `types.ts`, `WorkflowGraph` | **Adapt** to `main` types. No second schema. |
| Node registry | `nodeSchema.ts` | `node-registry.ts` (124) | **Reuse** `main`. |
| Engine | `simulateAgent` (`agent.ts`) | `engine.server.ts` | **Reuse** `main`. Candidate agent logic: branch `ai-agent-plan.ts`. |
| AI connections | `aiProviders.ts`, `AiModels.tsx` | `ai_providers` + Vault | **Reuse** `main`. Delete prototype store. |
| Key masking | `maskKey` | `api_key_last4` | **Reuse** `main`. |
| Unsaved-changes guard | `dirty.ts`, `App.tsx` | none found | **Adapt** into the `main` router. |
| Agent modal | `AgentModal.tsx` | none | **Defer** until branch `ai-agent-plan` is reconciled. |
| Queue and runtime | none | `workflow-queue.ts`, `wf_queue_lease` | **Reuse.** Add effect ledger (M2 design). |
| SSRF guard | none | literal-host check | **Replace** with DNS/IP-validated egress (M2). |
| CMS | none | not present | **Defer** to CMS owner ADR. |
| Tests | Python Playwright + `migrate.test.ts` | vitest / playwright configs | **Adapt** to canonical runner in M1. |

---

## 7. Prototype verification (this pass)

Run in `/home/user/wacrm-workflow-builder` after the fixes:

| Command | Exit | Result |
|---|---|---|
| `npm run test:unit` | 0 | 9 of 9 PASS (INT-001a–e, INT-002a–d) |
| `npm run build` (`tsc --noEmit` + vite singlefile) | 0 | `dist/index.html` 422.64 kB |
| `tests/guard.py` (unsaved-changes guard) | 0 | 6 of 6 |
| `tests/ai.py` (BYOAI) | 0 | all true, no page errors |
| `tests/interact.py` | 0 | 19 of 19 |
| `tests/bughunt.py` | 0 | no page errors, no dead links |
| `tests/acceptance.py` | 0 | PASS 10, NOT-TESTED 14, BLOCKED-BACKEND 16 (unchanged) |

Browser suites needed system libraries (`libnspr4`) installed with `apt` after a sandbox reset.

---

## 8. Compatibility

- Prototype: Vite `^7.3`, TypeScript `^5.9`, plain React SPA, single-file output.
- `main`: Vite `^8.0.16`, TypeScript `^5.8.3`, TanStack Start/Router, Supabase, reactflow.
- The prototype cannot be dropped into `main`. It must be ported by feature, against `main`'s router, build and data layer.
- `main` has two lockfiles (`package-lock.json`, `bun.lock`). Choose one before any change lands.

---

## 9. Not verified (explicit)

- `main` build, typecheck and existing test suite: **NOT RUN.**
- Runtime coverage of the 10 declared action and logic types with no engine literal (section 3.1).
- RLS, role checks and Vault behaviour for BYOK.
- Chatbot runtime, CMS, integrations, notification links.
- The v2.1 addendum, the original four mockups and spec v2.0 are not in the workspace.
- The 24 recovered v2.1 tests and the 44 INT tests were not mapped to the repo.

---

## 10. Decisions needed (escalations)

1. **Base branch:** `main` (`3aea611`), or `workflow-builder-ui`? Recommendation: `main` as base. Port from `workflow-builder-ui` by file after a reviewed diff.
2. **Canonical repo:** `EuroMiles-WACRM` or `Arena-Agent--WACRM`? Still open.
3. **Lockfile policy:** `package-lock.json` or `bun.lock`?
4. **CMS:** which CMS is authoritative? No GrapesJS on any reviewed branch.
5. **Credential:** the GitHub token was pasted into this chat several times. Revoke it and issue a new one with minimal scope.
6. **OpenNode:** still unidentified. Left unregistered.
7. **Dates:** repo timestamps run to 2026-12-14; the session date is 2026-11-13. Confirm the reference date for the addendum.

---

## 11. Next smallest safe steps (after owner decisions 1–4)

1. Run `main`'s build and test suite on a clean install. Record commands, exit codes and SHA.
2. Read `docs/workflow-builder/HANDOVER.md` and branch `docs/ai-agent-node-design.md` in full.
3. Produce a file-level diff of `workflow-builder-ui` against `main`, excluding the nested folder.
4. Port prototype A01/A05 tests into `main`'s vitest runner, as a test-only change.
5. Only then start M1 work on the integration branch, behind a feature flag.

Nothing was merged into `main`. No deployment, no live sends, no production data changes.

# WACRM Workflow Builder: Audit Report and Handover

Date: 2026-11-13. Audience: the next agent taking over this module.
Project folder: `/home/user/wacrm-workflow-builder/` (zip: `/home/user/wacrm-workflow-builder.zip`, rebuilt after the last code change).
Also uploaded: `euroMiles CRM UI/` on branch `euromiles-crm-ui-upload` in `euromilesofficial/EuroMiles-WACRM` (commit `3aad187`, open PR from that branch; `main` unchanged).

---

## 1. What this is

A React 19 + TypeScript + Vite 7 single-file front end for the WACRM Workflow Builder, built from the four mockups and spec v2.0. It runs fully in the browser with no backend. It is not integrated with the CRM, CMS or marketing modules.

Stack: React 19, TypeScript, Vite 7, `@vitejs/plugin-react`, `vite-plugin-singlefile`. Output is a single HTML file.

Everything that depends on a server is simulated and labelled as simulated in the UI: the execution engine, AI generation, OAuth connections and live sends.

---

## 2. What has been built

### 2.1 Screens and navigation
- Hub, Workflows list, Canvas (graph editor), NodeConfig, AgentModal (AI Agent), Executions, Templates, Analytics, Connections, Account, Settings, and state screens (empty, loading, error, offline, no results).
- Hash routing (`src/routes.ts`), a sidebar, and Automation → Workflow Builder as the entry point.
- Unsaved-changes guard: a dirty canvas asks "Leave without saving?" when navigating away, and shows a browser prompt on reload or tab close. Stay keeps the edits; Leave discards them; Save Draft clears the flag. Save Draft never publishes.

### 2.2 Canvas and graph model
- Graph model and operations in `src/model.ts` and `src/graphOps.ts`.
- `preflight(g, conns)` checks the graph before publish, including AI Agent configuration.
- Node schema in `src/nodeSchema.ts`. Its wiring into `NodeConfig` has not been confirmed (see §4).

### 2.3 AI Agent node
- `src/agent.ts`: agent config, `validateAgent(a, conns)`. It blocks on a missing or disconnected connection, a model not enabled on that connection, or missing capabilities.
- `src/screens/AgentModal.tsx`: the Model tab picks a connection, then a model enabled on it, with capability chips and an empty state linking to Connections. Fallback lists only usable models.
- Not yet verified in the browser: that all seven tabs open, that Memory shows as a locked connected card, and the approval gate, safe mode, budget alerts and schema-error behaviour (see §4).

### 2.4 BYOAI: Bring Your Own AI model connections
- `src/aiProviders.ts`: provider catalog (OpenAI, Anthropic, Google, OpenRouter, Ollama, OpenAI-compatible endpoint), model capability registry, `AiConnection` type, seed connection `ai1` (OpenAI · Sales team), `usableModels`, `modelSupports`, and `maskKey`.
- `src/screens/AiModels.tsx`, mounted above the grid in Connections: connection list, connect/configure drawer (provider, scope, key or endpoint, enabled models, default and fallback, timeout, Test, Save, Rotate, Disconnect, Remove). Custom endpoints must be https; localhost and private hosts are blocked (`validateCustomUrl`).
- Keys are never persisted: only the last 4 characters are kept. A workflow stores `connectionId` and `model`, never a key.
- `model.ts` has `aiConnections` in state, `aiUpsert`/`aiRemove` actions, and a migration for older saves (missing connections get the seed; agents without `connectionId` get `ai1`).
- Everything is simulated. No provider is called.

### 2.5 Other supporting files
- `src/dirty.ts`: module-level dirty flag for the unsaved-changes guard.
- `src/styles.css`: all styles, including the AI list, capability pills, fieldset and empty state.
- `src/components/`, `src/icons.tsx`, `src/ctx.ts`.

---

## 3. Verification status (last run)

| Check | Result |
|---|---|
| `tsc --noEmit` | Passes (after fixing 3 errors: missing `Modal` import in `App.tsx`; `draftDirty` read before `name` in `Canvas.tsx`) |
| `npm run build` | Passes (single-file output) |
| `tests/acceptance.py` (WB-001 to WB-040) | 10 PASS, 14 NOT-TESTED, 16 BLOCKED-BACKEND, 0 FAIL |
| `tests/interact.py` | 19/19 |
| `tests/bughunt.py` | No page errors, no dead links |
| `tests/guard.py` (unsaved-changes guard) | 6/6 |
| `tests/ai.py` (BYOAI) | All pass: disconnected provider blocks agent save; http and localhost endpoints rejected; https accepted |

Caveats:
- The sandbox resets between turns. `node_modules` and Python Playwright must be reinstalled before running tests.
- `tests/guard.py` and `tests/ai.py` are not yet part of the acceptance harness. WB-005 is marked NOT-TESTED with a note pointing to `guard.py`.
- A test counts as PASS only when the browser check runs. Many "pass" items were checked by static review and are not a substitute for behaviour tests.

---

## 4. Known gaps (what is missing or unverified)

Ordered by what I'd do first.

1. **Canvas tools (spec §5–7): not started.** Node library, drag and connect, edge insertion, groups, sticky notes, auto layout, undo determinism. This is the next planned item.
2. **Agent tabs and Memory card:** not yet confirmed in the browser (all seven tabs, Memory locked card).
3. **NodeConfig and `nodeSchema.ts`:** wiring not confirmed. Need to check that fields render, Test output works, and required-field checks block.
4. **Agent runtime (Test flow):** approval gate, safe mode, budget alerts and schema errors are not verified.
5. **Legacy tools without a `risk` field:** should be treated as non-read and forced to approval. Not confirmed; a fix is needed if the code treats them as read.
6. **Workflows list rename:** must show the new name. Not re-checked.
7. **Remaining gaps from the mockups:** notifications popover links; integrations tiles (should reflect verified-operation status, not OAuth status); portfolio health; empty, loading, error, no-results and offline states checked against all four mockups.
8. **`docs/MOCKUP-COVERAGE.md`:** exists, but its status is unknown. Re-check before overwriting.
9. **Zip:** must be rebuilt after the next change.
10. **Final:** confirm commit and build status; report what is simulated.

Open items for the user:
- "OpenNode" in the BYOAI proposal is unclear (possibly OpenRouter or OpenAI). Not included.
- Google AI consumer plans and API access: not verified. Treat the note as unverified.

---

## 5. Backend and production work that the front end cannot do

Blocking for a real launch (detailed in `docs/AI-PROVIDERS.md` §5):
- Server-side key vault (encrypted) and a server proxy. The browser must never call a provider directly.
- Real provider adapters with error, rate-limit and contract tests.
- Data policy per connection (what workflow data may leave WACRM), DPA check, training opt-out evidence, data residency. Fallback must not cross residency boundaries.
- Per-connection budgets, quota warnings, usage metering. Current costs are estimates only.
- Model deprecation source of truth; a workflow pinned to a retired model must be flagged.
- Audit log of connection and model used per step, without content.
- Publish: immutable versions, in-flight runs pinned to their version, audited rollback (per spec).
- Execution history with real per-node input and output, masking and RBAC.
- Test defaults to simulated; live tests need a confirmation listing side effects.

---

## 6. Claims that must not be made yet

- Any connector or integration "works" (integrations show verified-operation status only once verified).
- Any provider subscription can be used for API calls. ChatGPT plan use is partner-only; Claude subscription credits are Console API credits with conditions; these are not connectable in this build.
- That the execution engine, AI generation, OAuth or live sends are real. They are simulated.

---

## 7. Decisions already made

- Save Draft never publishes. Publish creates an immutable version.
- Keys are never persisted in the browser, even in the prototype.
- Workflows store connection references, never secrets.
- Subscription sign-in is not offered. Claude plan credits are shown as a Console-organisation balance.
- Simulated behaviour is labelled in the UI.

---

## 8. Recommended next steps, in order

1. Confirm the seven agent tabs and the Memory locked card in the browser.
2. Confirm NodeConfig is wired to `nodeSchema.ts`; fix field rendering, Test output and required-field checks.
3. Test the agent runtime: approval gate, safe mode, budget alerts, schema errors.
4. Fix legacy tools with no `risk` field (force approval).
5. Build the canvas tools (spec §5–7), then add them to the acceptance harness.
6. Fix the Workflows list rename if still wrong.
7. Close the mockup gaps in §4 item 7.
8. Add `guard.py` and `ai.py` to the acceptance harness and update WB-005.
9. Re-check `docs/MOCKUP-COVERAGE.md` and update it.
10. Rebuild the zip, confirm `tsc` and build, then report what is simulated.

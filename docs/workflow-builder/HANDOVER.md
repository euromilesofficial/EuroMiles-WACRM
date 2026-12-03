# Handover Note — Workflow Builder Module Audit & Integration Questions

**To:** Cloudopus
**From:** EuroMiles
**Date:** 2026-12-03
**Subject:** Audit of the standalone Workflow Builder UI, duplication/interconnection risks with the existing CRM, and the information we need from you before integration

---

## 0. What we need from you

Please review this note and respond to the three question sets in §6:

1. **Missing features/functionality** — what the standalone module and/or the CRM still lacks.
2. **UI/UX improvements** — what to change, drop, or align before this is customer-facing.
3. **Enterprise readiness** — what must be added to make it robust, secure, and production-grade.

For each item, please indicate: **already covered in CRM (where) / needs build / not required**, plus an estimate and owner. We will not merge the standalone module wholesale; your answers will become the integration action plan.

---

## 1. Scope audited

| Item | Location | What it is |
|---|---|---|
| Standalone Workflow Builder (UI prototype) | `/home/user/EuroMiles Workflow Builder` — extracted from branch `euromiles-crm-ui-upload`, path `euroMiles CRM UI/wacrm-workflow-builder` | Self-contained React app, **front-end simulation only** |
| Existing CRM (production codebase) | `/home/user/EuroMiles CRM`, branch `main` | Full WACRM app with a **working** workflow builder, engine, and Supabase persistence |
| CRM upgrade branches | `origin/workflow-builder-ui`, `origin/workflow-node-gaps` | In-progress upgrades to the CRM's existing builder/engine |

---

## 1A. Repository and workspace access (for Cloudopus, Claude Opus, and other agents)

**The Arena workspace is a private sandbox. External agents cannot open it directly. GitHub is the handoff point.** All code referenced in this note is in:

- **Repository:** https://github.com/euromilesofficial/EuroMiles-WACRM
- **`main`** — the existing CRM (system of record).
- **`euromiles-crm-ui-upload`** — contains the standalone Visual Builder at `euroMiles CRM UI/wacrm-workflow-builder/` (this is the UI being built). The sibling `euroMiles CRM UI/wacrm-app/` is a separate CMS UI and is **not** part of this module.
- **`workflow-builder-ui`** and **`workflow-node-gaps`** — in-progress upgrades to the CRM's existing builder/engine.
- **This handover note** — to be committed under `docs/workflow-builder/` in the repository (until then, request the file from EuroMiles directly).

**Arena workspace map (EuroMiles team only):**

```
/home/user/
├── EuroMiles CRM/                     # full clone; main checked out; all branches fetched
├── EuroMiles Workflow Builder/        # standalone Visual Builder (extracted source)
│   ├── src/                           # React UI: Canvas, screens, AI providers, agent config
│   ├── docs/                          # REQUIREMENTS, SPEC-V2-GAP, AI-PROVIDERS, ACCEPTANCE, etc.
│   ├── tests/                         # acceptance scripts (run against the simulated UI)
│   └── CLOUDOPUS-HANDOVER.md          # copy of this note
├── Cloudopus-Handover-Note.md         # this note
└── README.md                          # workspace pointer
```

**How an external agent gets the code:**

```bash
git clone https://github.com/euromilesofficial/EuroMiles-WACRM.git
cd EuroMiles-WACRM

# Existing CRM
git checkout main

# Standalone Visual Builder UI
git checkout euromiles-crm-ui-upload
cd "euroMiles CRM UI/wacrm-workflow-builder"
npm install
npm run dev        # http://localhost:5180
```

If an agent needs the exact extracted workspace copy or the audit evidence, share this note plus the branch/path above; the branch is the authoritative source.

---

## 2. Executive summary

- The standalone module is a **UI/UX prototype**, not a functional automation engine. Its own `model.ts` states: *"Everything here is local demo data. There is no execution engine, no OAuth and no server."* All runs, AI calls, connections, publishing, and analytics are simulated in the browser.
- The existing CRM **already has a workflow builder** with a real execution engine, a node registry, Supabase tables (`automations`, `workflow_versions`, `workflow_runs`, `workflow_run_steps`, `workflow_queue`, `workflow_variables`, `workflow_templates`), RLS/tenant isolation, and permissions.
- **Verdict:** the standalone module must **not** be integrated as a second workflow product. Under the clarified direction in §2A, it becomes the **new visual UI layer** over the CRM's existing engine and features. The CRM's current builder UI is replaced by this design after parity is reached; the two UIs must never run side by side against the same features.
- The two CRM upgrade branches already contain several features the standalone module lacks (durable suspend/resume, date triggers, loop caps, funnel analytics, AI-agent decision layer). These must be checked before anything is rebuilt.

---

## 2A. Clarified product direction — a new visual UI over the existing CRM

EuroMiles is building a **visual UI builder**: a design-time surface that defines how workflows will look and behave visually. It is not a new automation backend.

The **existing CRM remains the system of record** for:

- workflow storage, versioning, and templates (`automations`, `workflow_versions`, `workflow_templates`);
- the execution engine, queue, triggers, runs, and run steps;
- the node registry and all real integrations (WhatsApp, Instagram, CRM, AI);
- authentication, workspaces, RLS, permissions, variables, and connections.

The **standalone Visual Builder becomes the replacement front-end**:

1. The CRM's current workflow-builder canvas/UI will be **replaced by the new visual design**. The old CRM builder UI is retired once the new UI reaches feature parity — it is not kept as a parallel module.
2. A distinct **"Workflow Builder" module/entry will be visible in the CRM**, but it is a new visual UI over existing CRM functionality, not a second engine, database, or node catalog.
3. Features prototyped in the Visual Builder are **incorporated into the CRM with the new UI**, wired to existing CRM server functions and the existing node registry.
4. **No duplication rule:** if the CRM already provides a capability, the new UI calls it; if the prototype only offers a better UX, only the UI pattern is adopted; if it is genuinely net-new, it goes through the approved action plan before any build.
5. **Upgrade-in-place rule:** when the CRM already performs a live action and the Visual Builder contains an upgraded action, option set, or functionality for that same capability, we **upgrade the existing CRM function itself** based on those findings. The prototype is treated as an upgrade specification for the CRM function — not ignored, and not added as a parallel feature. The upgraded function keeps one canonical implementation, remains backward compatible with existing workflows, and is then surfaced through the new visual UI.

**Decision table for every capability found in the Visual Builder:**

| Situation | Action |
|---|---|
| CRM has the live function; prototype is equivalent or weaker | Reuse the CRM function as-is; the new UI calls it. No backend change. |
| CRM has the live function; prototype has richer actions/options/behavior | **Upgrade the existing CRM function in place** (extend its registry definition, config schema, validation, and engine handler), keep it backward compatible, then expose the upgraded options in the new UI. |
| CRM lacks the capability; prototype has it | Add it **once** in the CRM backend after approval in the action plan, then surface it in the new UI. Never implement it only in the UI. |
| Prototype behavior is simulated only | Do not ship it as live. Implement and test the real CRM backend behavior first; until then, label it clearly as simulated. |

Every upgrade to a live function must preserve existing automations: versioned config, safe defaults for new fields, migration where needed, feature-flagged rollout, and regression tests on the existing behavior.

This changes the integration question from *"which prototype features do we merge?"* to *"how do we re-skin the existing CRM workflow functionality with the new visual UI, screen by screen, upgrading the underlying CRM functions wherever the prototype is better — without ever running two implementations of the same feature?"*

---

## 3. Audit of the standalone Workflow Builder folder

### 3.1 Contents

- **Size:** ~4,121 lines of TypeScript/React across 24 source files, plus 586 lines of custom CSS.
- **Stack:** React 19, Vite 7, TypeScript. No backend, no database, no auth library.
- **Screens:** Welcome/onboarding, Hub, Workflows list, Canvas, Node config, Executions, Analytics, Templates, Connections, Settings, Account, UI-states gallery, AI Agent modal.
- **Node kinds (15, hard-coded):** trigger, ai, cond, crm, email, slack, task, end, wait, split, sheets, calendar, text, classify, summarize.
- **State/persistence:** `localStorage` only (`loadState`/`saveState`); seed workflows, runs, versions, and templates are hard-coded in `model.ts`.
- **AI layer:** provider registry for OpenAI, Anthropic, Google, OpenRouter, Ollama, and custom OpenAI-compatible endpoints; capability-based model filtering; fallback model; per-call cost estimates. **All connections are simulated** (`simulated: true`); only the last four key characters are displayed.
- **AI Agent:** bounded tool-caller configuration (instructions, tools, risk labels, per-tool approval, max steps, token/cost budgets, output schema, fallback). Execution is simulated by `simulateAgent`/`simulateNode`.
- **Roles:** Admin/Editor/Viewer stored in `localStorage` — not real authorization.
- **Routing:** custom hash router (`routes.ts`), separate from the CRM's TanStack file-based routes.
- **Tests/docs:** Python acceptance scripts (`tests/acceptance.py`, `ai.py`, `bughunt.py`, `guard.py`, `interact.py`) and 10 docs (`REQUIREMENTS.md`, `SPEC-V2-GAP.md`, `NODE-FEATURES.md`, `AI-PROVIDERS.md`, `ACCEPTANCE.md`, `DECISIONS.md`, etc.).

### 3.2 Self-declared maturity (from its own `docs/SPEC-V2-GAP.md`)

Most requirement areas are **Partial**. Explicitly not met or not built include: real per-node execution I/O, re-entry/recursion guards, verified integration status, pinned-run restore, CAS publish conflicts, durable waits, merge/loop/subworkflow nodes, HTTP credentials + SSRF allow-list, schedules with DST, A/B statistics, keyboard-only graph operation, and notification-center actions.

---

## 4. Duplication check against the existing CRM

**How to read this matrix under the clarified direction (§2A):** the standalone screens are candidates to become the *new visual UI* for the corresponding CRM capability. "Duplicate" means the CRM already provides the underlying functionality, so the new UI must call it rather than re-implement it, and the old CRM screen is retired after parity. It does **not** mean the prototype findings are discarded: where the prototype's action/option set is better, the existing CRM function is **upgraded in place** (§2A, rule 5). "Candidate" means a genuinely better UX pattern or net-new capability that needs Cloudopus validation before adoption.

Legend: **Duplicate** = CRM already has the functionality; reuse it behind the new UI, do not re-implement. **Partial** = overlap; adopt only the UX/functional delta. **Candidate** = potentially useful upgrade, subject to Cloudopus validation. **Do not port** = prototype-only concept that would weaken the CRM.

| Capability | Standalone module | CRM `main` | CRM upgrade branches | Verdict |
|---|---|---|---|---|
| Visual canvas (pan/zoom/fit) | Custom canvas (`Canvas.tsx`, 687 LOC) | `workflow-builder.tsx` on ReactFlow | Elbow routing, flat cards, AI-agent ports | **Duplicate** — keep CRM/ReactFlow |
| Node palette / quick-add | `nodeSchema.ts`, hard-coded | `node-palette.tsx`, `quick-add-picker.tsx`, registry-driven | Registry dedupe, availability | **Duplicate** |
| Node inspector / config forms | Hard-coded `SCHEMA` | `node-inspector.tsx` + `FieldSchema` with references (contact/template/agent/pipeline/channel) | Node outputs, availability | **Duplicate** — CRM is stronger |
| Workflow list / hub / filters | `Hub.tsx`, `Workflows.tsx` | `workflows-list.tsx` (799 LOC) | — | **Duplicate** |
| Templates | `Templates.tsx` + seed templates | `template-marketplace.tsx` + DB tables, favorites, usage | — | **Duplicate** |
| Executions / run detail | Simulated `Run`/`Step` | `workflow_runs`, `workflow_run_steps`, `workflow-monitoring.tsx` (919 LOC) | Parked runs, operator controls, per-node funnel | **Duplicate** — CRM has real data |
| Analytics / funnel | Simulated charts | Basic analytics + `ai-automation-analytics` | `funnel-panel.tsx`, `funnel.server.ts`, real CTR | **Partial** — standalone is behind |
| Versions / publish | Simulated versions, no immutable publish | `workflow_versions`, version snapshots | Publish preflight, CAS conflict design | **Partial** |
| Settings (re-entry, goals, errors) | UI only | Partial in `main` | `resume-settings`, `reentry.server.ts`, loop caps | **Partial** |
| Variables / expressions | Free-text `{{ }}` only | `variable-manager.tsx`, `variables.ts`, output schemas | `node-outputs.ts`, `builder-graph.ts` | **Duplicate** — CRM is ahead |
| AI text / classify / summarize nodes | `text`, `classify`, `summarize` | `ai.*` registry nodes + `ai-eval.server.ts` | — | **Duplicate** |
| AI Agent node | Rich config UI (tools, approvals, budgets, output schema) | `ai-automations-panel.tsx`, `ai-eval.server.ts` | `ai-agent-plan.ts` decision layer (forbid/approve/stop/finish) | **Partial** — standalone UX may be ahead; CRM branch backend is ahead |
| AI model connections (BYOAI) | 6 providers, capability matrix, fallback, cost display | Only Gemini model options in registry | — | **Candidate** — UI is useful, but needs a real server-side credential layer |
| Connections / integrations | Simulated tiles | Real WhatsApp/Instagram/etc. integrations | — | **Do not port** |
| Roles / permissions | `localStorage` role switch | RLS, `use-workflow-permissions.ts`, tenant guards | Access watch | **Do not port** |
| Onboarding / empty / error states | Polished `Welcome`, `States` gallery | Partial | — | **Candidate** — UX reference only |
| Dirty-state guard / offline banner | Implemented | Partial (degraded/offline handling exists in route) | — | **Candidate** — small UX uplift |
| Node catalog | 15 generic kinds | Large registry of real WhatsApp/CRM/AI/logic nodes | More triggers/actions | **Do not merge blindly** — incompatible catalogs |

---

## 5. Interconnection issues to resolve before any merge

1. **Incompatible graph schemas.** Standalone: `GNode {id, kind, title, sub, x, y, config}` / `GEdge {from, to, label}`. CRM: `WorkflowNode {id, type, position{x,y}, config, label}` / `WorkflowEdge {source, target, branch}`. A versioned adapter/migration is required; otherwise saved workflows will not load in the CRM engine.
2. **Two sources of truth for nodes.** Standalone hard-codes 15 kinds in `nodeSchema.ts`; CRM uses the 1,965-line `node-registry.ts` with typed inputs, output schemas, and references. Running both will cause drift and broken validation.
3. **Simulated execution presented as real.** Standalone `simulateNode`/`simulateAgent` return fake successes (`delivered: false`, `posted: false`, "No CRM write happened"). If this UI is connected to the CRM without replacing the simulation layer, users could believe live actions occurred. This is the highest-risk integration defect.
4. **Persistence and tenancy.** Standalone uses browser storage and has no `workspace_id`. CRM data is workspace-scoped under RLS. Every read/write must go through CRM server functions; no direct browser writes.
5. **Auth and permissions.** Standalone roles are cosmetic. CRM requires authenticated, workspace-scoped permissions (`use-workflow-permissions`, `use-workflow-access-watch`, tenant guards) for view/edit/publish/execute/approve.
6. **Routing and information architecture.** Standalone hash routes (`#/canvas/...`, `#/executions`, etc.) must be mapped to CRM routes (`/automations`, `/automations/$workflowId`, tabs). A separate top-level "Workflow Builder" app would duplicate the CRM's Automation section.
7. **AI provider layer.** Standalone BYOAI is UI-only and must never hold provider keys in the browser. CRM AI runs through server functions (currently Gemini-centric). Provider connections, model allowlists, fallback, and budgets need a server-side design before the BYOAI UI is reused.
8. **Design system.** Standalone ships 586 lines of global custom CSS (`wb-*` classes). CRM uses Tailwind 4, shared UI components, lucide icons, and ReactFlow. Importing the standalone CSS globally will cause style collisions; components must be re-skinned, not embedded.
9. **Versioning and running executions.** Standalone versions are display-only. CRM needs immutable published versions, compare-and-swap publish conflicts, and running executions pinned to the version they started on (rollback must not corrupt in-flight runs).
10. **Analytics contracts.** Standalone charts are seeded. CRM has real run/step tables and a funnel implementation on the upgrade branch. Metric definitions (success rate, CTR, funnel stages, attribution) must be agreed before any UI is reused, to avoid double counting.
11. **Test strategy.** Standalone acceptance scripts test a simulated UI. CRM uses Vitest/Playwright against real server functions. Acceptance criteria WB-001…WB-040 must be re-mapped to CRM integration/contract tests.
12. **Node naming and UX copy.** Standalone generic names (Email, Slack, Sheets, Calendar) do not match CRM registry types (e.g. `trigger.message.received`, `action.whatsapp.send_message`). A naming/mapping table is required for templates, docs, and support.

---

## 6. Questions for Cloudopus

### 6.1 Missing features / functionality

Please confirm which of the following are **already covered** in `main`, `workflow-builder-ui`, or `workflow-node-gaps`, and which still need to be built:

1. Trigger families: webhook, error, subworkflow, form, schedule, date-field, message-failed, link-clicked — which exist and are production-ready?
2. Logic/flow nodes: merge, split-out, aggregate, loop/batch with real re-entry, A/B or n-way split with stable assignment, goal/exit, respond-to-webhook, execute-subworkflow.
3. Durable execution: queue-backed waits, retries with backoff, idempotency/deduplication, suspend/resume tokens, HMAC-signed resume, parked-run operator controls, dead-letter handling.
4. Publish lifecycle: immutable published versions, preflight checks, compare-and-swap conflict handling, version compare, rollback warnings, running executions pinned to a version.
5. Connections: real OAuth/credential flows, credential vault, connection vs capability vs operation as separate states, health checks, token refresh, revocation.
6. Re-entry and frequency-cap policy with an eligibility preview; cross-automation cycle/recursion attribution and caps.
7. Schedules with timezone/DST policy; notification center with actionable alerts.
8. HTTP node with named credentials, response validation, and SSRF allow-listing.
9. AI providers required at launch (OpenAI, Claude, OpenRouter, Gemini, local/custom). Confirm server-side key storage, model allowlists, fallback rules, per-workspace budgets, and whether the standalone BYOAI screens should be reused.
10. Analytics definitions: funnel stages, success/failure attribution, A/B statistics method, link-click tracking, and export requirements.
11. Data migration: is any prototype data (localStorage workflows/templates) required in production, or is the standalone module reference-only?
12. Template governance: private/workspace/public templates, secret stripping on save, versioning, and review/approval.

### 6.2 UI/UX improvements

1. Confirm we will **re-skin all reusable UI into the CRM design system** (Tailwind/shared components/ReactFlow) and retire the standalone `wb-*` CSS. Are any standalone screens worth keeping as UX references (onboarding, UI-states gallery, AI Agent tabs)?
2. Canvas: minimap, snap-to-grid, keyboard shortcuts, multi-select, copy/paste, undo/redo, auto-layout, groups, sticky notes, zoom presets, and large-graph performance.
3. Expression/variable editor: upstream-output-aware variable picker, type checking, inline validation, preview with sample data, and clear handling of missing/renamed fields.
4. Node configuration: required-field validation, credential selection, risk labels (Read / Write / External send / Destructive), approval toggles, and "test this node" with safe sample data.
5. Debugging UX: per-node input/output, error highlighting, retry/replay from a step, run funnel, parked-run controls, and clear simulated-vs-live labeling until real execution is wired.
6. Publish UX: preflight checklist, draft-vs-published diff, CAS conflict resolution, rollback warnings, and version history with author/audit metadata.
7. Connection UX: never show "Connected" without a verified capability; show connection, capability, and operation status separately; surface token expiry and re-auth flows.
8. Accessibility: keyboard-only graph alternative, visible focus, ARIA labels, reduced-motion support, and color-contrast compliance.
9. Responsive behavior and complete loading/empty/error/offline states; confirm which standalone patterns (dirty-state guard, offline banner, toasts) should be uplifted.
10. Localization and timezones: date/number formats, translated labels, and unambiguous schedule/DST display.
11. Information architecture: confirm the builder lives only under **Automations** in the CRM, with no separate top-level Workflow Builder app or duplicate navigation.

### 6.3 Extra features/functionality for enterprise readiness

Please confirm scope, priority, and acceptance criteria for:

1. **Tenancy and authorization:** RLS on every new table, workspace scoping, granular permissions (view/edit/publish/execute/approve/manage credentials), and cross-tenant isolation tests.
2. **Auditability:** immutable audit log of workflow, credential, connection, and permission changes (who/what/when/before-after), with export.
3. **Secrets and credentials:** encrypted server-side vault, key rotation, masking, no secrets in browser storage/logs/exports, and template secret-stripping.
4. **Reliability:** idempotency keys, deduplication, retry/backoff policy, dead-letter queues, loop/recursion caps, rate limits, backpressure, and graceful degradation.
5. **Observability:** structured logs, correlation IDs across runs/steps, metrics, tracing, alerting, health dashboards, and agreed SLOs.
6. **Security:** SSRF allow-listing for HTTP/custom endpoints, signed webhooks, input validation, CSP, dependency scanning, and a pre-launch penetration test.
7. **AI governance:** model allowlists, prompt/version registry, PII redaction, cost budgets with hard stops, human approval for external sends/destructive tools, and an evaluation suite for agent behavior.
8. **Performance and scale:** virtualized canvas, large-graph limits, paginated run history, queue throughput targets, and load-test results.
9. **Privacy and compliance:** PII handling in logs, retention/deletion policies, GDPR export/delete, data-residency requirements, and consent/opt-out enforcement for outbound messaging.
10. **Enterprise access:** SSO/SAML, SCIM provisioning, IP allow-listing, and session policies — confirm which are required for launch.
11. **DevOps and release safety:** CI/CD gates, preview environments, backward-compatible migrations, feature flags, rollback plan, and contract tests for the node registry and graph schema.
12. **Backup and disaster recovery:** RPO/RTO, backup verification, restore drills, and queue/state recovery procedures.

---

## 7. Recommended integration approach (for your validation)

The goal is a **UI replacement**, so the plan is organized around screens and contracts, not around merging two backends.

- **Phase 0 — Freeze and baseline.** Keep the standalone module as the visual reference only; do not connect it to production data. Baseline the CRM `main` builder and the two upgrade branches. Confirm which branch is the authoritative base for the replacement UI.
- **Phase 1 — Screen-to-API contract map and upgrade deltas.** For every standalone screen (Hub, Workflows, Canvas, Node config, Executions, Analytics, Templates, Connections, Settings, AI Agent), document the CRM server function, table, hook, and permission that will power it. For each capability, record one of: **reuse as-is / upgrade in place / net-new (approval required) / simulated — backend required**. Where the prototype is richer, attach a short upgrade spec for the existing CRM function (new actions, fields, validation, engine behavior, backward-compatibility and migration notes). Output: a signed-off mapping proving no duplicate feature is introduced. Cloudopus validates §4 and answers §6.
- **Phase 2 — Adapter and shell.** Define the canonical graph schema (CRM `WorkflowNode`/`WorkflowEdge`) and a thin adapter for any prototype graph JSON. Mount the new visual UI inside the CRM under **Automations → Workflow Builder** behind a feature flag, using the CRM design system, auth, workspace context, and router. No standalone CSS, hash router, localStorage persistence, or simulated engine is carried over.
- **Phase 3 — Wire to real functionality and upgrade in place.** Replace every simulated call with the CRM engine, registry, variables, templates, connections, and run tables. Apply the approved upgrade specs to the existing CRM functions themselves — one canonical implementation per capability, with versioned config, safe defaults, migrations, and regression tests so existing automations keep running. Re-skin the new canvas and screens to the CRM design system. Keep the old CRM builder UI available only until feature parity is demonstrated; then retire it so two builders never run in parallel.
- **Phase 4 — Parity, hardening, and acceptance.** Verify each existing CRM workflow feature works in the new UI, implement approved enterprise items from §6.3, re-map WB-001…WB-040 to CRM integration tests, and pass security/performance/UAT gates.
- **Phase 5 — Cutover.** Feature-flagged rollout, migrate approved templates, remove the old builder UI and dead code, archive the standalone prototype, and update docs/support material.

---

## 8. Sign-off requested

Please return:

- [ ] Confirmation of the **UI-replacement direction** in §2A: the new Visual Builder replaces the CRM's current builder UI; the CRM engine, registry, data, and permissions are reused; no parallel modules.
- [ ] Confirmation of the **upgrade-in-place rule** (§2A, rule 5 and decision table): where the prototype is richer, the existing CRM function is upgraded in place with backward compatibility, not duplicated and not ignored.
- [ ] Validated duplication matrix (§4) with corrections, read as a screen-to-CRM-capability mapping, with an upgrade delta recorded for each capability.
- [ ] Answers to §6.1, §6.2, §6.3 with priority (P0/P1/P2), estimate, and owner.
- [ ] Confirmation of the canonical graph schema, the adapter approach, and node-registry ownership.
- [ ] Confirmation of the integration phases in §7 and the first milestone scope.
- [ ] Confirmation that you can access the repository and branches in §1A, and that this note has been committed under `docs/workflow-builder/`.
- [ ] Any additional risks or dependencies we have not listed.

**Prepared from a direct audit of both codebases on 2026-12-03. File references are to the workspace paths in §1 and the GitHub locations in §1A.**
# Spec v2.0 Requirements Register

Source: "WACRM Workflow Builder — Complete Product, UX, Functional & Technical Specification, Version 2.0". This register maps each section to what the front-end build does now.

Status: **Built** = UI exists and an acceptance check exercises it. **Partial** = UI exists, behaviour is simulated or incomplete. **Todo** = not started, and buildable in this front end. **Backend** = needs a server, provider or queue this workspace lacks.

## Step 1 (done this pass): AI Agent, spec §9
| Ref | Requirement | Status |
|---|---|---|
| §9.1 | Bounded tool-caller; publish needs a chat model and at least one tool | Built (validation blocks both) |
| §9.2 | Ports Model, Memory, Tools, Output Parser; Memory locked "Coming later" | Built |
| §9.3 | Tabs: Instructions, Execution, Tools, Output, Tests/Trace, Advanced | Built (plus a Model tab, per §9.4) |
| §9.3 | Steps default 25, configurable 1–100 | Built |
| §9.3 | Input length ceiling and external-content warning | Built |
| §9.3 | Output schema validated; parser parses only the final answer | Built (schema check; repair is simulated) |
| §9.4 | Chat Model: provider, credential, temperature, max tokens, fallback on rate limit/timeout only | Built (rate limit is simulated) |
| §9.5 | Tool risk labels Read / Write / External send / Destructive; per-tool approval; read-only default | Built |
| §9.6 | Output schema field types; one repair attempt then typed failure | Partial (types checked; repair text only) |
| §9.7 | Budget alerts at 50/75/90%; hard stop; per-invocation policy re-check | Built (alerts and stop simulated) |
| §9.8 | Agent states | Partial (run statuses shown; not all listed states) |
| §9.9 | Memory, RAG, autonomous agents, MCP deferred | Built as locked/deferred |

## Remaining sections (next steps)
| Spec | Area | Status |
|---|---|---|
| §1 | Shell, sidebar, top bar, responsive layout, dirty-state guard on workspace switch | Partial (shell built; dirty guard Todo) |
| §2 | Onboarding wizard with four steps and skip rules | Partial |
| §3 | Hub KPIs with links, row overflow menu, filters, empty and error states | Partial (filters and links built; overflow menu Todo) |
| §4 | Create chooser; dropdown; JSON import validation | Partial (import Todo) |
| §5 | Blank canvas: toolbar, Fit, zoom presets, minimap, snap, shortcuts | Partial (pan/zoom/fit built; minimap, snap, shortcuts Todo) |
| §6 | Add-node picker: tabs, categories, operation picker, insert on edge | Partial |
| §7 | Node anatomy, graph rules, groups, sticky notes, auto layout, conflicts | Partial (groups, sticky notes, auto layout, conflict Todo) |
| §8 | Universal inspector, expression editor, credential selector | Partial (expression editor Todo) |
| §10 | AI Flow Builder: seven states, ghost nodes, accept, diff | Partial (proposal and accept exist; diff and states Todo) |
| §11 | Connections: three status fields, tabs, creation drawer, truth table | Partial (labels simulated; matrix Todo) |
| §12 | Node families: triggers, conditions, split, wait, goal, merge, loop, respond, subworkflow, HTTP, CRM | Partial (basic set; most families Todo or Backend) |
| §13 | Test modes, pinned data, live-test confirmation, inspector tabs | Partial (simulated test built; pinned data and live confirm Todo) |
| §14 | Executions table, drawer, row overflow, error policy | Partial (table and drawer built; overflow Todo) |
| §15 | Analytics tabs, funnel rules, A/B | Partial (funnel built; A/B Todo) |
| §16 | Settings: re-entry, goal, errors, permissions, notifications | Partial (some fields built; re-entry policy preview Todo) |
| §17 | Publish preflight, CAS conflict, versions compare, rollback warning | Partial (preflight and versions built; CAS Backend) |
| §18 | Templates: preview, secret stripping on save | Partial |
| §19 | Health score, schedules with DST, notification center | Partial (health built; schedules Todo) |
| §20 | Menus and dropdowns, modal contract | Partial |
| §21 | State matrix | Partial |
| §22 | Motion tokens and reduced motion | Partial (reduced-motion rule added) |
| §23–24 | Architecture and API contracts | Backend |
| §25 | Traceability with repository audit | Backend (repository not in workspace) |
| §26 | Acceptance WB-001 to WB-040 | See docs/ACCEPTANCE.md |
| §27 | Milestones and open decisions | See docs/DECISIONS.md |

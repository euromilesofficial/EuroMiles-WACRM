# Mockup and Feature Coverage (Workflow Builder)

Status key: **Done** = implemented and checked in a headless browser this session. **Partial** = present, with a known gap. **Open** = not built.

## Verification run (this session)
- `tsc --noEmit` (inside the project, local TypeScript): exit 0, 24 source files checked.
- `npm run build`: exit 0, single-file `WORKFLOW-BUILDER.html` (403 kB, 117 kB gzip).
- Headless smoke test over 19 hash routes (`#/`, `#/welcome`, `#/workflows` with query filters, `#/canvas/wf1` and its `/versions` and `/settings` tabs, `#/ai`, `#/executions`, `#/analytics` with `tab` and `wf` query params, `#/templates`, `#/connections`, `#/settings`, `#/account/team`, `#/account/api`, `#/states`, unknown route): no page errors, correct headings.
- Agent node: opened from the canvas with the keyboard; tabs are Configure, Tools (3), Memory, Output, Advanced; all switch without errors.
- Earlier QA scripts (`/tmp/agent_qa.py`, `/tmp/audit2.py`) were no longer present, so their rerun is not claimed. The smoke and agent checks above replace them for this pass.

## Screens and features
| Area | Status | Notes |
|---|---|---|
| Welcome / onboarding | Partial | Steps link to canvas, Connections, AI and Templates. Onboarding state is stored locally. |
| Hub (home) | Done | KPI cards link to filtered workflow lists; quick actions link to AI, Templates, Connections. |
| Workflow list | Done | My / Team scope, status filter, search, grid and list views. All filters are in the URL. Empty-filter state. |
| Canvas editor | Done | Pan and zoom, fit view, keyboard, undo and redo, node palette, branch labels for conditions. |
| Node configuration | Done | Typed fields per node kind (`nodeSchema.ts`), required-field check, Test with simulated output, Settings. |
| AI Agent | Partial | Tabs, tool allow-list with per-tool approval, step, timeout and cost limits. Model and memory are simulated. Deterministic `simulateAgent`; no model call. |
| Versions | Done | Version history, compare and restore. Restore is recorded in the audit text and does not undo external actions. |
| Publish preflight | Done | Blocks triggerless graphs, orphan nodes, AI nodes without model or tools, and invalid agent limits. Warns on approval off. |
| Executions | Done | Per-node input and output with masking. Unmasking is limited to Admin. |
| Analytics | Done | Overview, Node Funnel, Drop-off, Performance, Trends, Portfolio Health. Tab and workflow are in the URL. Daily split is estimated. |
| Templates | Done | Six templates. |
| Connections (Integrations) | Partial | Tiles show simulated status. Connectors are not verified live. |
| Account | Done | Profile, Workspace, Billing & Usage (sample data), Team & Permissions (role table), API Keys (simulated), Help. |
| Settings | Done | Name, description, trigger link. |
| Notifications | Partial | Popover with seeded items; no live feed. |
| Global search | Done | Workflows, templates and pages. |
| Breadcrumbs and sidebar | Done | Built from one route table (`src/routes.ts`); CRM, Marketing and CMS items are disabled placeholders. |
| Key UI states | Partial | `#/states` page. Offline banner. Empty states on lists and analytics. Loading and error states are not shown everywhere. |

## Simulated, and labelled as such in the UI
- Execution engine, AI generation and OAuth connections.
- Live sends are not performed. Test defaults to simulated; a live test needs a confirmation that lists side effects.

## Open items
1. The Marlowe feature document was not available in this session. The AI Agent feature set is built from the mockups and the spec only. Share the document to confirm the list.
2. Loading and error states on every screen.
3. Real connector verification. Integration tiles reflect simulated state, not verified operations.
4. Route, flow and accessibility checks beyond the smoke test (WB-001 to WB-040 acceptance IDs not yet mapped test by test).

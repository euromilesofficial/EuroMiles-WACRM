# EuroMiles Workflow Builder — Workspace & Repository Map

**Date:** 2026-12-03
**Repository (source of truth for all external agents):** https://github.com/euromilesofficial/EuroMiles-WACRM

> The Arena workspace is a private sandbox and cannot be opened by Claude Opus, Cloudopus, or other external agents. Use GitHub. Everything needed is in the repository and branches below.

## Branches and what to open

| Branch | Purpose | Key paths |
|---|---|---|
| `main` | Existing CRM — system of record (engine, registry, DB, auth) | `src/components/app/automations/`, `src/lib/workflows/`, `src/routes/_authenticated/automations*`, `supabase/migrations/` |
| `euromiles-crm-ui-upload` | **Standalone Visual Builder UI** (the new visual design) | `euroMiles CRM UI/wacrm-workflow-builder/` |
| `workflow-builder-ui` | CRM builder/engine upgrades | `src/components/app/automations/builder/`, `src/lib/workflows/`, `docs/` |
| `workflow-node-gaps` | CRM engine upgrades (suspend/resume, triggers, loop caps) | `src/lib/workflows/`, `supabase/migrations/`, `tests/` |

## Standalone Visual Builder (the module being built)

Branch: `euromiles-crm-ui-upload`
Path: `euroMiles CRM UI/wacrm-workflow-builder/`

```
src/
  App.tsx, model.ts, nodeSchema.ts, graphOps.ts, agent.ts, aiProviders.ts, routes.ts
  screens/     Canvas, Hub, Workflows, NodeConfig, Executions, Analytics,
               Templates, Connections, Settings, Account, AiModels, AgentModal, States
  components/  Modal, Dropdown, WorkflowTable
  styles.css
docs/          REQUIREMENTS, SPEC-V2-GAP, NODE-FEATURES, AI-PROVIDERS, ACCEPTANCE, DECISIONS, BUGS
tests/         acceptance.py, ai.py, bughunt.py, guard.py, interact.py
package.json   React 19 + Vite 7 + TypeScript; dev server on port 5180
```

Run it:

```bash
git clone https://github.com/euromilesofficial/EuroMiles-WACRM.git
cd EuroMiles-WACRM
git checkout euromiles-crm-ui-upload
cd "euroMiles CRM UI/wacrm-workflow-builder"
npm install
npm run dev        # http://localhost:5180
```

## Integration direction (summary)

The Visual Builder is a **replacement UI layer** over the existing CRM workflow functionality. The CRM engine, node registry, database, integrations, auth, and permissions are reused. The CRM's current builder UI will be retired after the new UI reaches parity. A distinct "Workflow Builder" entry will be visible in the CRM, but there will be no second engine, database, or node catalog. Where the prototype offers richer actions/options for an existing CRM function, that function is **upgraded in place** (backward compatible, one canonical implementation) — not duplicated, and not ignored.

Full audit, duplication matrix, interconnection risks, and questions: see `Cloudopus-Handover-Note.md` (to be committed under `docs/workflow-builder/`).

## Arena workspace map (EuroMiles team only)

```
/home/user/
├── EuroMiles CRM/                     # full clone, main checked out, all branches fetched
├── EuroMiles Workflow Builder/        # extracted standalone Visual Builder + handover copy
├── Cloudopus-Handover-Note.md         # audit + handover note
├── WORKSPACE-STRUCTURE.md             # this file
└── README.md
```
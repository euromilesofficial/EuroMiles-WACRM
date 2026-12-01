# Workflow Builder: spec notes (working copy)

Source: spec v2.0 as summarised in conversation. The "Marlowe" feature document was NOT
received in this session and is not reflected here. Reconcile against it when provided.

## Key rules (spec v2.0)
- Module under Automation → Workflow Builder, workspace-scoped, separate from CMS.
- CRM, CMS and marketing supply triggers/actions only. They do not own graphs, credentials, runs or agent runtime.
- Save Draft never publishes. Publish creates an immutable version. In-flight runs stay on their pinned version.
- Rollback is audited and does not undo external effects.
- AI Flow Builder produces a non-executable proposal. Nothing reaches production without explicit acceptance.
- AI Agent is a bounded tool-caller: step, timeout and cost limits. Tools need explicit allow-listing; approval is per tool.
- Test defaults to simulated (no real sends/writes). Live tests need a confirmation that lists side effects.
- Integration tiles reflect verified operations, not OAuth status alone.
- Execution history shows actual per-node input and output, with masking and RBAC.
- Acceptance IDs WB-001 to WB-040. Screen IDs WF-01 to WF-20.
- Simulated in this build: execution engine, AI generation, OAuth connections, live sends. Labelled in UI.

## AI Agent node (n8n model)
- Sub-connections: Chat Model (required), Memory (optional), Tools (0..n, allow-listed), Output Parser (optional).
- Agent type: Tools Agent / Conversational / ReAct / Plan and Execute.
- Prompt: system message; user message from chat trigger or defined below.
- Limits: max iterations, timeout, cost limit. Fallback model. Error policy. Return intermediate steps.
- Per-tool approval for sensitive tools.

## Mockup screens (four boards, 17 + 9 + 14 + 14 panels)
See docs/MOCKUP-COVERAGE.md.

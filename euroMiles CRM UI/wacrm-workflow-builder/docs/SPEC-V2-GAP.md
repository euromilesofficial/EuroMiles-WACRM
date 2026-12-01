# WACRM Workflow Builder: Spec v2.0 Gap Check

Source: "WACRM Workflow Builder — Complete Product, UX, Functional & Technical Specification, Version 2.0" (pasted in conversation, 2026-12-01). The full text is in the conversation, not reproduced here.

**Evidence rule:** items marked [AUDIT] come from an uploaded repository review that is not in this workspace, so they are not verified here. This file records status for the simulated front-end build only. "Not verified" means it was not tested in this pass.

## Non-negotiable outcomes (§0.2) vs this build
| # | Outcome | Build status |
|---|---|---|
| 1 | Create, connect, test, save draft, publish immutable version | Partial. Draft, publish and versions exist. Publish is simulated. |
| 2 | AI proposal is non-executable until accepted | Partial. Proposal flow exists; acceptance gate not re-verified this pass. |
| 3 | AI Agent is bounded, allow-listed, per-tool approval | Partial. Limits and approval are enforced in the simulated `simulateAgent`. No real model call. |
| 4 | Executions show actual per-node I/O, errors, retries | Partial. Per-node output is simulated, not from real runs. |
| 5 | Prevent duplicate enrollment, recursion, unintended sends, secret leaks, unlimited AI spend | Partial. Cost and step limits exist. Re-entry policy and recursion guard are not built. |
| 6 | Integration tiles reflect verified operations | Not met. Tiles show simulated connection status only. |
| 7 | Restore previous revision without corrupting running executions | Not met. Restore exists, but there is no pinned-run model. |

## Requirement areas with no build yet (selected)
- §5, §6: trigger families beyond Manual, Form, Schedule (Webhook, Error, Subworkflow triggers).
- §7.4: auto layout, sticky notes, groups, minimap, Ctrl/Cmd+G grouping, screenshot export.
- §7.5: save conflict and CAS (compare-and-swap) on publish. Conflict UI.
- §12.3: A/B and n-way split with stable assignment.
- §12.4: durable wait; §12.5: Goal/Exit.
- §12.6, §12.7: Merge, Split Out, Aggregate, Loop/Batch with real re-entry.
- §12.8: Respond to Webhook. §12.9: Execute Subworkflow.
- §12.10: named HTTP credentials; SSRF (server-side request forgery) allow-list.
- §13.1, §13.3: pinned test data; "Test Live Actions" with a side-effect confirmation list.
- §16.2: re-entry and frequency-cap policy with an eligibility preview.
- §17.3: publish conflict flow (CAS). §17.5: rollback warnings are partly built.
- §18: template preview with secret stripping on save.
- §19: Schedules screen with timezone and DST policy. Notification center actions.
- §11: connections matrix with connection, capability and operation as three separate fields.
- §23.8: keyboard-only graph alternative; reduced-motion handling.

## Acceptance tests WB-001 to WB-040
Not yet mapped to individual checks. Smoke test covers routes and the agent tab switch only. Recommended first mapping: WB-006 (save draft never activates), WB-007 (publish preflight and conflict), WB-011 (AI Agent publish blocked without model or tool), WB-012 (unconnected tool refused), WB-013 (step, timeout, cost limits), WB-014 (approval suspends), WB-020 (test mode sends nothing), WB-022 (live test confirmation), WB-030 (no OAuth-only "Connected").

## Screen IDs WF-01 to WF-20
Mapped in §Appendix B. Covered in build (partially): WF-01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 12, 13, 14, 15, 16, 17, 20. Not built: WF-11 (node families beyond current set), WF-18 (schedules), WF-19 (cross-cutting menus audit).

## Open architecture decisions (§27.2)
Recorded for sign-off. Not decided in this build: resource ownership vs existing schema, event identity for re-entry, which connector operations are production-ready, durable queue support for approvals and loops, sync vs async webhook response, cost unit and policy, A/B statistics method.

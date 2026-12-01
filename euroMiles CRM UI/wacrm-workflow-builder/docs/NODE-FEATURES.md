# Per-node features (from mockups, feature list and spec v2.0)

Every node: title, description, settings, Test (simulated input and output), pin test data, error policy.
Sensitive nodes (send, write): require approval toggle. Publish warns when it is off.
Required fields block publish when empty. Branch nodes show their Yes/No or A/B targets and whether each is connected.

| Node | Fields | Branches | Sensitive | Mockup source |
|---|---|---|---|---|
| Trigger | event, source app, optional filter | — | no | Triggers list (blank canvas, add-node picker) |
| Condition (If/Else) | field, operator, value; Add Condition | Yes, No | no | Canvas (If/Else Yes/No), Settings re-entry conditions |
| A/B Split | variant A share % | A, B | no | Settings A/B Testing, Logic tab |
| CRM | action (Create/Update, Find), object, match field, field mapping | — | yes | Canvas CRM node, Actions |
| Email | template, to, subject, body, from, send mode (send or draft) | — | yes | Canvas Email node |
| Slack | channel, message, mention | — | yes | Canvas Slack node, Apps |
| Create Task | title, assignee, due | — | no | Canvas Create Task, Actions |
| Delay | amount, unit | — | no | Add-node picker "Delay" |
| Google Sheets | spreadsheet, tab, action, columns | — | yes | Apps |
| Google Calendar | calendar, title, start, duration | — | yes | Apps |
| Generate Text | model, prompt, max length | — | no | AI tab |
| Classify | input, categories | — | no | AI tab |
| Summarize | input, length | — | no | AI tab |
| End | outcome tag, reason | — | no | Canvas End node ("Mark as customer") |
| AI Agent | full agent settings (see AgentModal) | — | per tool | Mockup 7 and n8n model |

## Verification (browser, built file)
- 20 seeded non-AI nodes across 4 workflows: each opens with its own fields, Settings and Test tabs; Test step returns simulated output.
- 13 palette node types added to a new workflow: each opens with fields, Settings and Test; Test returns simulated output.
- AI Agent: opens the agent panel (Configure, Tools, Memory, Output, Advanced) with Test Node; verified in the earlier round.
- Publish preflight: required fields block publish; sensitive steps with approval off warn.

## Not yet done
- Real execution (simulated only). Pinned test data is stored but not yet used by the test runner.
- Branch targets are shown per Yes/No or A/B path; drag-to-connect edges is not built (use + on a step).

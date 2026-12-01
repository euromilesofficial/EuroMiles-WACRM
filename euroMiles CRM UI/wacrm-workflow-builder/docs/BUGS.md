# Bug Log (front-end build)

## Found and fixed
| # | Area | Bug | Fix | Verified by |
|---|---|---|---|---|
| 1 | Canvas header | Renaming a workflow in the editor title was local state only. Switching tabs or leaving discarded it, with no warning. | Rename is committed on blur or Enter (a draft change, never a publish). | tests/interact.py "canvas: rename survives tab switch" |
| 2 | Agent node | Default step limit was 10 where the spec sets 25. Memory was editable where the spec locks it. Approval was a global switch instead of per tool. Output schema was not checked. | Rebuilt per spec §9 (see docs/REQUIREMENTS.md). | tests/acceptance.py WB-011 to WB-014 |
| 3 | Agent node | Enabling a write or send tool did not default to approval. | Enabling a non-read tool turns approval on, and it cannot be turned off. | WB-014 |
| 4 | Accessibility | No reduced-motion rule. | Added `prefers-reduced-motion` rule. | WB-037 |
| 5 | Executions | Seeded and simulated runs were not labelled simulated. | Every run shows a Simulated label. | WB-026 |

## Checked and found correct (not bugs)
Undo restores a deleted node and is disabled with no history. Triggers cannot be deleted (by design). Global search finds pages. Use Template opens a new draft in the editor. Settings toggles persist across reloads. Escape closes the publish dialog. Blank workflows block publishing. Layout at 900 px has no horizontal overflow. No internal link lands on the not-found page (29 links). No page errors in any route.

## Harness mistakes (fixed in the tests, not in the product)
Checks that reused a page with an open dialog; a search check that matched the sidebar text; an undo check that clicked a disabled button; a check that read a workflow outside the scope it was shown in; a case-sensitive text match.

## Known and not yet fixed
- Unsaved edits: the editor has no "unsaved changes" warning when leaving the page (spec §1.3, WB-005). Renames are now saved on blur, but graph edits still need Save Draft.
- Settings page has no workflow name field (only the editor header does).
- Several spec features are still missing, listed in docs/REQUIREMENTS.md.
- Backend-only items (16 acceptance tests) are not testable here.

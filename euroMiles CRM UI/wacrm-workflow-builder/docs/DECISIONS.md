# Architecture and Delivery Decisions (PM / Architect)

Date: 2026-12-01. Decided by the module lead, not by a stakeholder vote. Revisit when the backend exists.

## D1. Delivery shape
The spec describes a production platform (backend queue, OAuth, real connectors, LLM gateway, RLS tenancy). This workspace contains only the front-end module. Decision: build the **front end and a simulated engine behind clear adapter interfaces** (`src/engine/*` contracts to be introduced). Every simulated boundary is labelled in the UI. A real backend replaces the adapters later without UI rewrites.

## D2. Order of work
1. Acceptance harness first (`tests/acceptance.py`), so every WB-001..040 status is measured, not claimed.
2. Fix failures that are testable client-side (M1 subset: save/publish safety, test-mode guarantees, per-node I/O, rollback copy, keyboard, reduced motion).
3. Items that need a backend are recorded as **BLOCKED-BACKEND**, not faked.
4. M2 (AI launch) gates and M3/M4 after M1 is green.

## D3. What counts as "built"
A spec item is built only when (a) the UI exists, (b) an acceptance check exercises it, and (c) the simulated label is shown where the real behavior is not yet available. Mockups alone are not completion.

## D4. Not building now (explicit)
Real OAuth, real sends, real LLM calls, multi-tenant RLS, SSRF enforcement, webhook signature verification, durable queues, dev→prod promotion. Reason: no backend, no credentials, no sandbox. These are tracked as BLOCKED-BACKEND.

## D5. Canonical labels (one meaning each)
"Save Draft" never publishes. "Publish version" creates an immutable version. "Test" = simulated by default. "Restore" creates a new version and never undoes external effects. "Apply to canvas" is the only AI accept label.

## D6. Marlowe document
Still needed to confirm the AI Agent feature set. Until then, the Agent is built to the spec only and the gap is listed in docs/SPEC-V2-GAP.md.

## Status after this pass (2026-12-01)
Acceptance harness: 6 PASS, 0 FAIL, 18 NOT-TESTED (client-testable, to automate next), 16 BLOCKED-BACKEND. See docs/ACCEPTANCE.md.
Fixed in this pass: runs now labelled Simulated everywhere; reduced-motion rule added.
Environment note: node_modules was missing at the start of this pass and was reinstalled; the sandbox does not persist it.

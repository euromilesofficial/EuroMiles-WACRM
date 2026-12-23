-- ============================================================================
-- `handoff_events.kind` is the `handoff_event_kind` enum, but the WhatsApp
-- routing engine (`src/lib/messaging/wa-handoff-routing.server.ts`) writes the
-- literals 'requested' (line ~221/400) and 'assigned' (~268/461), which are not
-- members of it. Those inserts went through `sbAny()`, so TypeScript could not
-- catch it; at runtime Postgres rejected every row and the error was dropped on
-- the floor by the best-effort `await`, leaving the handoff timeline empty.
--
-- Found by `tests/integration/workflow-crm-actions.postgres.test.ts`: the
-- workflow "Handoff to human" node asserted a `handoff_events` row existed
-- after a successful assignment and there were none.
--
-- Fix: add the two values the code writes. Append-only, so existing rows and
-- the UI's other kinds are unaffected.
-- ============================================================================
ALTER TYPE public.handoff_event_kind ADD VALUE IF NOT EXISTS 'requested';
ALTER TYPE public.handoff_event_kind ADD VALUE IF NOT EXISTS 'assigned';

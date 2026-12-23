/**
 * Tests for `emitAppointmentTriggers` (booking.functions.ts): the fan-out
 * wiring found missing while auditing which NODE_REGISTRY trigger types have
 * any code path that ever fires them. 25 trigger.* types had zero references
 * outside the registry itself — trigger.appointment.* and trigger.booking.*
 * among them, despite the real `createAppointment`/`cancelAppointment`/
 * `rescheduleAppointment`/`markNoShow` mutations already existing.
 *
 * Deliberately NOT exercised against real Postgres here: the booking tables
 * are created across many migration files (not one self-contained migration
 * like the link-click tables were), so a from-scratch integration test would
 * need the full migration chain applied in order — a much larger, riskier
 * lift than this wiring change, and not something this session could run
 * and verify locally anyway (no Postgres available). What this file DOES
 * prove: emitAppointmentTriggers calls the already-Postgres-tested
 * enqueueEventRuns (see tests/integration/link-clicks.postgres.test.ts) with
 * the right workspaceId/eventType/payload for each phase, including the
 * created/cancelled/rescheduled dual-event-type fan-out and the no_show
 * single-event special case, and that it never throws on failure.
 */
import { describe, expect, it, vi } from "vitest";
import { emitAppointmentTriggers } from "@/lib/booking/booking.functions";

vi.mock("@/lib/workflows/fanout.server", () => ({
  enqueueEventRuns: vi.fn(async () => ({ enqueued: 1, matched: 1, filtered: 0, deduped: 0 })),
}));

import { enqueueEventRuns } from "@/lib/workflows/fanout.server";

const calls = () => (enqueueEventRuns as unknown as ReturnType<typeof vi.fn>).mock.calls;

describe("emitAppointmentTriggers", () => {
  it("fires both trigger.appointment.created and trigger.booking.created with the same payload", async () => {
    vi.clearAllMocks();
    const payload = { appointment: { id: "appt-1" } };
    await emitAppointmentTriggers({} as never, "ws-1", "created", payload);

    expect(calls()).toHaveLength(2);
    const eventTypes = calls().map((c) => c[1].eventType);
    expect(eventTypes.sort()).toEqual(["trigger.appointment.created", "trigger.booking.created"]);
    for (const [, opts] of calls()) {
      expect(opts.workspaceId).toBe("ws-1");
      expect(opts.payload).toBe(payload);
    }
  });

  it("fires both cancelled event types", async () => {
    vi.clearAllMocks();
    await emitAppointmentTriggers({} as never, "ws-1", "cancelled", { appointment: { id: "a" } });
    expect(calls().map((c) => c[1].eventType).sort()).toEqual([
      "trigger.appointment.cancelled",
      "trigger.booking.cancelled",
    ]);
  });

  it("fires both rescheduled event types", async () => {
    vi.clearAllMocks();
    await emitAppointmentTriggers({} as never, "ws-1", "rescheduled", { appointment: { id: "a" } });
    expect(calls().map((c) => c[1].eventType).sort()).toEqual([
      "trigger.appointment.rescheduled",
      "trigger.booking.rescheduled",
    ]);
  });

  it("fires only trigger.booking.no_show — there is no trigger.appointment.no_show", async () => {
    vi.clearAllMocks();
    await emitAppointmentTriggers({} as never, "ws-1", "no_show", { appointment: { id: "a" } });
    expect(calls()).toHaveLength(1);
    expect(calls()[0][1].eventType).toBe("trigger.booking.no_show");
  });

  it("swallows a fan-out failure rather than throwing, so the caller's already-committed mutation is unaffected", async () => {
    vi.clearAllMocks();
    (enqueueEventRuns as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("db down"));
    await expect(
      emitAppointmentTriggers({} as never, "ws-1", "created", { appointment: { id: "a" } }),
    ).resolves.toBeUndefined();
  });
});

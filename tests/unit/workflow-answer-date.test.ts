import { describe, expect, it } from "vitest";
import { resolveAnswerDate, validateAnswer } from "@/lib/workflows/answer-validation";

/**
 * The reported bug: `validateAnswer("August 1, 2026", { validation: "date" })`
 * returned `"2026-07-31"` in IST (UTC+5:30), because the old implementation
 * parsed to local midnight and then rendered the instant in UTC, shifting every
 * date back a day for anyone east of Greenwich.
 *
 * These assertions are written so they hold **in any process timezone**; the
 * suite is additionally run with `TZ=Asia/Kolkata` and `TZ=America/New_York`
 * (see the verification notes) to prove the old failure mode cannot return.
 */
describe("date answer validation", () => {
  describe("the day-shift regression", () => {
    it("keeps a month-name date on the day that was written", () => {
      expect(validateAnswer("August 1, 2026", { validation: "date" })).toEqual({
        valid: true,
        value: "2026-08-01",
        reason: null,
      });
      expect(validateAnswer("1 August 2026", { validation: "date" }).value).toBe("2026-08-01");
      expect(validateAnswer("Aug 1 2026", { validation: "date" }).value).toBe("2026-08-01");
      expect(validateAnswer("Jan 1, 2027", { validation: "date" }).value).toBe("2027-01-01");
      expect(validateAnswer("Dec 31, 2026", { validation: "date" }).value).toBe("2026-12-31");
    });

    it("never returns the previous day for a bare calendar date", () => {
      for (const input of ["March 1, 2026", "1 March 2026", "2026-03-01", "2026/3/1"]) {
        expect(resolveAnswerDate(input)).toBe("2026-03-01");
      }
    });
  });

  describe("accepted formats", () => {
    it("passes ISO dates through unchanged", () => {
      expect(resolveAnswerDate("2026-08-01")).toBe("2026-08-01");
      expect(resolveAnswerDate(" 2026-08-01 ")).toBe("2026-08-01");
    });

    it("pads single-digit numeric components", () => {
      expect(resolveAnswerDate("2026/8/1")).toBe("2026-08-01");
    });

    it("understands ordinal suffixes", () => {
      expect(resolveAnswerDate("August 1st, 2026")).toBe("2026-08-01");
      expect(resolveAnswerDate("1st August 2026")).toBe("2026-08-01");
    });

    it("reads a slash date the way the platform parser does, without shifting it", () => {
      // 08/01/2026 is ambiguous (US: Aug 1); the point of this test is that
      // whatever the parser decides, the day is preserved rather than shifted.
      const parsed = new Date(Date.parse("08/01/2026"));
      const expected = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(
        parsed.getDate(),
      ).padStart(2, "0")}`;
      expect(resolveAnswerDate("08/01/2026")).toBe(expected);
    });
  });

  describe("workspace timezone for explicit instants", () => {
    it("renders an instant in the workspace timezone", () => {
      // 23:30 UTC on Aug 1 is already Aug 2 in Kolkata.
      expect(resolveAnswerDate("2026-08-01T23:30:00Z", "Asia/Kolkata")).toBe("2026-08-02");
      expect(resolveAnswerDate("2026-08-01T23:30:00Z", "UTC")).toBe("2026-08-01");
      expect(resolveAnswerDate("2026-08-01T23:30:00+00:00", "Asia/Kolkata")).toBe("2026-08-02");
    });

    it("falls back to UTC for an unusable timezone instead of the server's zone", () => {
      expect(resolveAnswerDate("2026-08-01T23:30:00Z", "Not/AZone")).toBe("2026-08-01");
    });

    it("does not consult the timezone for a bare calendar date", () => {
      expect(resolveAnswerDate("2026-08-01", "Pacific/Kiritimati")).toBe("2026-08-01");
      expect(resolveAnswerDate("August 1, 2026", "America/New_York")).toBe("2026-08-01");
    });
  });

  describe("rejections", () => {
    it("rejects impossible dates rather than rolling them forward", () => {
      expect(validateAnswer("2026-02-31", { validation: "date" })).toMatchObject({
        valid: false,
        reason: "not_a_date",
      });
      expect(validateAnswer("Feb 30, 2026", { validation: "date" })).toMatchObject({
        valid: false,
        reason: "not_a_date",
      });
    });

    it("rejects nonsense and empty answers", () => {
      expect(validateAnswer("not a date", { validation: "date" })).toMatchObject({
        valid: false,
        reason: "not_a_date",
      });
      expect(validateAnswer("   ", { validation: "date" })).toMatchObject({ valid: false, reason: "empty" });
    });

    it("rejects an unknown month name", () => {
      expect(resolveAnswerDate("Smarch 3, 2026")).toBeNull();
    });
  });

  it("leaves the other validation rules untouched", () => {
    expect(validateAnswer("ORD-123456", { validation: "regex", pattern: "^ORD-\\d{6}$" }).valid).toBe(true);
    expect(validateAnswer("yes", { validation: "one_of", options: "yes, no" }).valid).toBe(true);
    expect(validateAnswer("12,5", { validation: "number" }).value).toBe("12.5");
  });
});

import { describe, expect, it } from "vitest";
import {
  addDays,
  daysInMonth,
  fireDateForToday,
  isDueToday,
  isLeapYear,
  isPastTimeOfDay,
  occurrenceForYear,
  offsetDays,
  parseTimeOfDay,
} from "@/lib/workflows/date-math";

describe("date-math: annual occurrences", () => {
  it("detects leap years with the full Gregorian rule", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
  });

  it("clamps Feb 29 to Feb 28 in non-leap years", () => {
    expect(occurrenceForYear("1996-02-29", 2024)).toBe("2024-02-29");
    expect(occurrenceForYear("1996-02-29", 2026)).toBe("2026-02-28");
  });

  it("clamps impossible month/day pairs to the last day of that month", () => {
    expect(occurrenceForYear("1990-04-31", 2026)).toBe("2026-04-30");
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2024, 2)).toBe(29);
  });

  it("ignores the stored birth year when recurring", () => {
    expect(occurrenceForYear("1985-07-14", 2026)).toBe("2026-07-14");
  });

  it("returns null for unusable values instead of throwing", () => {
    expect(occurrenceForYear("", 2026)).toBeNull();
    expect(occurrenceForYear("not-a-date", 2026)).toBeNull();
    expect(occurrenceForYear("2026-13-01", 2026)).toBeNull();
  });
});

describe("date-math: offsets", () => {
  it("maps when + offset to signed day deltas", () => {
    expect(offsetDays("on_date", 5)).toBe(0);
    expect(offsetDays("days_before", 3)).toBe(-3);
    expect(offsetDays("days_after", 3)).toBe(3);
    expect(offsetDays("days_before", -4)).toBe(-4); // sign comes from `when`
    expect(offsetDays("hours_before", 47)).toBe(-1); // floored to whole days
    expect(offsetDays("hours_after", 48)).toBe(2);
  });

  it("computes the fire date for the current year", () => {
    // 3 days before a 1 March birthday lands on 26 Feb 2026 (not a leap year).
    expect(fireDateForToday("1990-03-01", "days_before", 3, "2026-02-25")).toBe("2026-02-26");
    expect(fireDateForToday("1990-03-01", "on_date", 0, "2026-02-25")).toBe("2026-03-01");
  });

  it("handles the year boundary", () => {
    // 5 days before 2 Jan 2027 is 28 Dec 2026.
    expect(isDueToday("1990-01-02", "days_before", 5, "2026-12-28")).toBe(true);
    // 3 days after 30 Dec 2026 is 2 Jan 2027.
    expect(isDueToday("2020-12-30", "days_after", 3, "2027-01-02")).toBe(true);
  });

  it("matches only the exact day", () => {
    expect(isDueToday("1990-07-14", "on_date", 0, "2026-07-14")).toBe(true);
    expect(isDueToday("1990-07-14", "on_date", 0, "2026-07-15")).toBe(false);
    expect(isDueToday(null, "on_date", 0, "2026-07-14")).toBe(false);
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
  });
});

describe("date-math: time of day", () => {
  it("parses HH:MM and rejects junk", () => {
    expect(parseTimeOfDay("09:30")).toBe(570);
    expect(parseTimeOfDay("9:05")).toBe(545);
    expect(parseTimeOfDay("24:00")).toBeNull();
    expect(parseTimeOfDay("09:60")).toBeNull();
    expect(parseTimeOfDay("")).toBeNull();
  });

  it("fires once the configured minute has passed", () => {
    expect(isPastTimeOfDay("09:00", 540)).toBe(true);
    expect(isPastTimeOfDay("09:00", 539)).toBe(false);
    // No/garbled time configured ⇒ fire on the first scan of the day.
    expect(isPastTimeOfDay("", 0)).toBe(true);
    expect(isPastTimeOfDay(undefined, 0)).toBe(true);
  });
});

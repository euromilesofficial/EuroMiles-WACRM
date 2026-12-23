/**
 * Minimal 5-field cron for backup schedules: `minute hour day-of-month month day-of-week`.
 * Supports `*`, numbers, lists (`1,15`), ranges (`1-5`) and steps (`*\/6`, `0-30/10`).
 * Evaluated in the schedule's IANA time zone. Pure — safe on the client and the server.
 */

type Field = Set<number>;
export type ParsedCron = {
  minute: Field;
  hour: Field;
  dom: Field;
  month: Field;
  dow: Field;
  domAny: boolean;
  dowAny: boolean;
};

function parseField(src: string, min: number, max: number): Field | null {
  const out: Field = new Set();
  for (const raw of src.split(",")) {
    const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(raw.trim());
    if (!m) return null;
    const step = m[2] ? Number(m[2]) : 1;
    if (!Number.isInteger(step) || step < 1) return null;
    let lo = min;
    let hi = max;
    if (m[1] !== "*") {
      const [a, b] = m[1].split("-").map(Number);
      lo = a;
      hi = b ?? (m[2] ? max : a);
    }
    if (lo < min || hi > max || lo > hi) return null;
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

export function parseCron(expr: string): ParsedCron | null {
  const f = (expr ?? "").trim().split(/\s+/);
  if (f.length !== 5) return null;
  const minute = parseField(f[0], 0, 59);
  const hour = parseField(f[1], 0, 23);
  const dom = parseField(f[2], 1, 31);
  const month = parseField(f[3], 1, 12);
  const dowRaw = parseField(f[4], 0, 7);
  if (!minute || !hour || !dom || !month || !dowRaw) return null;
  const dow = new Set([...dowRaw].map((d) => (d === 7 ? 0 : d)));
  return { minute, hour, dom, month, dow, domAny: f[2] === "*", dowAny: f[4] === "*" };
}

export function isValidTimeZone(tz: string | null | undefined): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock parts of `date` in `tz`. */
function wallParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour"), mi: get("minute") };
}

/** Converts a wall-clock time in `tz` to a UTC instant (two passes for DST). */
function wallToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const w = wallParts(new Date(guess), tz);
    const shown = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
    guess += target - shown;
  }
  return new Date(guess);
}

/** Next run strictly after `from`, or null if the expression is invalid / never matches within a year. */
export function nextCronRun(expr: string, timeZone = "UTC", from: Date = new Date()): Date | null {
  const c = parseCron(expr);
  if (!c) return null;
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const now = wallParts(from, tz);
  const startDay = Date.UTC(now.y, now.mo - 1, now.d);
  const hours = [...c.hour].sort((a, b) => a - b);
  const minutes = [...c.minute].sort((a, b) => a - b);

  for (let i = 0; i <= 366; i++) {
    const day = new Date(startDay + i * 86_400_000);
    const y = day.getUTCFullYear();
    const mo = day.getUTCMonth() + 1;
    const d = day.getUTCDate();
    if (!c.month.has(mo)) continue;
    const domOk = c.dom.has(d);
    const dowOk = c.dow.has(day.getUTCDay());
    // Standard cron: when both are restricted, either one matching is enough.
    const dayOk = c.domAny ? dowOk : c.dowAny ? domOk : domOk || dowOk;
    if (!dayOk) continue;
    for (const h of hours) {
      if (i === 0 && h < now.h) continue;
      for (const mi of minutes) {
        if (i === 0 && h === now.h && mi <= now.mi) continue;
        return wallToUtc(y, mo, d, h, mi, tz);
      }
    }
  }
  return null;
}

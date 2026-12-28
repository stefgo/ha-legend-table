import { beforeAll, describe, expect, it } from "vitest";

import {
  calendarRange,
  closeEnd,
  floorToMinutes,
  parseMoment,
  rollingRange,
} from "../src/shared/time-range";
import type { CalendarPeriod, RollingPeriod } from "../src/shared/time-range";

const pad = (value: number, length = 2) => String(value).padStart(length, "0");
const local = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;

beforeAll(() => {
  // Node re-reads the zone when TZ is assigned; the cases below need its rules.
  process.env.TZ = "Europe/Berlin";
  expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120);
});

describe("calendarRange", () => {
  it.each<[string, string, CalendarPeriod, number, number, string, string]>([
    ["month before February", "2026-02-10T10:30", "month", -1, 1, "2026-01-01", "2026-01-31"],
    ["month before April", "2026-04-10T10:30", "month", -1, 1, "2026-03-01", "2026-03-31"],
    ["month before November", "2026-11-10T10:30", "month", -1, 1, "2026-10-01", "2026-10-31"],
    ["on the 31st", "2026-03-31T10:30", "month", -1, 1, "2026-02-01", "2026-02-28"],
    ["leap year", "2028-03-31T10:30", "month", -1, 1, "2028-02-01", "2028-02-29"],
    ["two months", "2026-12-16T10:30", "month", 0, 2, "2026-11-01", "2026-12-31"],
    ["last week", "2026-12-16T10:30", "week", -1, 1, "2026-12-07", "2026-12-13"],
    ["week on a Sunday", "2026-12-20T10:30", "week", 0, 1, "2026-12-14", "2026-12-20"],
    ["week on a Monday", "2026-12-21T00:00", "week", 0, 1, "2026-12-21", "2026-12-27"],
    ["yesterday", "2026-12-16T10:30", "day", -1, 1, "2026-12-15", "2026-12-15"],
    ["last year", "2028-02-29T10:30", "year", -1, 1, "2027-01-01", "2027-12-31"],
    ["day of 25 hours", "2026-10-25T10:30", "day", 0, 1, "2026-10-25", "2026-10-25"],
    ["day of 23 hours", "2026-03-29T10:30", "day", 0, 1, "2026-03-29", "2026-03-29"],
    ["day before it, just after midnight", "2026-10-26T00:30", "day", -1, 1, "2026-10-25", "2026-10-25"],
    ["week of 169 hours", "2026-10-21T10:30", "week", 0, 1, "2026-10-19", "2026-10-25"],
  ])("%s", (_name, now, period, offset, count, start, end) => {
    const range = calendarRange(period, new Date(now), offset, count);
    expect(local(range.start)).toBe(`${start} 00:00:00.000`);
    expect(local(range.end)).toBe(`${end} 23:59:59.999`);
  });

  it("covers a whole hour", () => {
    const range = calendarRange("hour", new Date("2026-12-16T10:30"), -1);
    expect(local(range.start)).toBe("2026-12-16 09:00:00.000");
    expect(local(range.end)).toBe("2026-12-16 09:59:59.999");
  });
});

describe("rollingRange", () => {
  it.each<[RollingPeriod, number, string, string]>([
    ["last_60_minutes", 0, "2026-12-16 09:30", "2026-12-16 10:30"],
    ["last_60_minutes", -1, "2026-12-16 08:30", "2026-12-16 09:30"],
    ["last_24_hours", 0, "2026-12-15 10:30", "2026-12-16 10:30"],
    ["last_7_days", 0, "2026-12-09 10:30", "2026-12-16 10:30"],
    ["last_7_days", -1, "2026-12-08 10:30", "2026-12-15 10:30"],
    ["last_30_days", 0, "2026-11-16 10:30", "2026-12-16 10:30"],
    ["last_12_months", 0, "2025-12-16 10:30", "2026-12-16 10:30"],
    ["last_12_months", -1, "2025-11-16 10:30", "2026-11-16 10:30"],
  ])("%s, offset %i", (period, offset, start, end) => {
    const range = rollingRange(period, new Date("2026-12-16T10:30"), offset);
    expect(local(range.start)).toBe(`${start}:00.000`);
    expect(local(range.end)).toBe(`${end}:00.000`);
  });
});

describe("closeEnd", () => {
  it("excludes the day that begins at the end", () => {
    expect(local(closeEnd(new Date("2024-02-01T00:00:00")))).toBe("2024-01-31 23:59:59.999");
  });
  it("keeps any other end", () => {
    const end = new Date("2024-01-31T23:59:59");
    expect(closeEnd(end)).toBe(end);
  });
});

describe("the hour that comes twice in autumn", () => {
  const second = new Date("2026-10-25T01:37:00Z"); // 2:37 for the second time

  it("is not taken for the first one", () => {
    expect(calendarRange("hour", second).start.toISOString()).toBe("2026-10-25T01:00:00.000Z");
    expect(floorToMinutes(second, 5).toISOString()).toBe("2026-10-25T01:35:00.000Z");
    expect(rollingRange("last_24_hours", second).end).toEqual(second);
  });
});

it.each([
  ["America/Santiago", "2026-09-06T15:00:00Z"],
  ["Africa/Cairo", "2026-04-24T12:00:00Z"],
  ["Atlantic/Azores", "2026-03-29T12:00:00Z"],
])("ends a day without a midnight at its end: %s", (zone, noon) => {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    const range = calendarRange("day", new Date(noon));
    expect(local(range.start).slice(11)).toBe("01:00:00.000");
    expect(local(range.end).slice(11)).toBe("23:59:59.999");
    expect(range.end.getDate()).toBe(range.start.getDate());
    const next = calendarRange("day", new Date(noon), 1);
    expect(next.start.getTime()).toBe(range.end.getTime() + 1);
  } finally {
    process.env.TZ = before;
  }
});

describe("parseMoment", () => {
  it("reads a date without a time as the whole local day", () => {
    expect(local(parseMoment("2026-11-01", "start"))).toBe("2026-11-01 00:00:00.000");
    expect(local(parseMoment("2026-11-30", "end"))).toBe("2026-11-30 23:59:59.999");
  });
  it("keeps a time and a time zone", () => {
    expect(local(parseMoment("2026-12-01T00:00:00", "end"))).toBe("2026-12-01 00:00:00.000");
    expect(parseMoment("2026-11-01T00:00:00Z", "start").toISOString()).toBe(
      "2026-11-01T00:00:00.000Z"
    );
  });
  it.each(["2026-02-30", "2026-13-01", "yesterday"])("rejects %s", (text) => {
    expect(parseMoment(text, "start").getTime()).toBeNaN();
  });
});

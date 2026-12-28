import { beforeAll, describe, expect, it, vi } from "vitest";

import type { AggregationSetting, TimespanConfig } from "../src/config/types";
import { fetchStatistics } from "../src/data/statistics";
import { periodFor, resolveTimespan } from "../src/data/timespan";

beforeAll(() => {
  process.env.TZ = "Europe/Berlin";
});

const NOW = new Date("2026-12-16T09:30:00Z"); // 10:30 in Berlin

const bucket = (config: Partial<TimespanConfig>, setting?: AggregationSetting, now = NOW) =>
  periodFor(setting, resolveTimespan({ mode: "relative", ...config }, now)!, now);

describe("bucket size", () => {
  it.each<[string, Partial<TimespanConfig>, AggregationSetting | undefined, string]>([
    ["running hour", { period: "hour" }, undefined, "5minute"],
    ["last 60 minutes", { period: "last_60_minutes" }, undefined, "5minute"],
    ["hour of the day before", { period: "hour", offset: -24 }, undefined, "hour"],
    ["today", { period: "day" }, undefined, "hour"],
    ["last 24 hours", { period: "last_24_hours" }, undefined, "hour"],
    ["last week", { period: "week", offset: -1 }, undefined, "day"],
    ["last 7 days", { period: "last_7_days" }, undefined, "hour"],
    ["last 30 days", { period: "last_30_days" }, undefined, "hour"],
    ["last 12 months", { period: "last_12_months" }, undefined, "day"],
    ["two whole months", { period: "month", count: 2 }, undefined, "month"],
    ["month over today", { period: "day" }, "month", "day"],
    ["day over yesterday", { period: "day", offset: -1 }, "day", "day"],
    ["a finer setting stays", { period: "month" }, "hour", "hour"],
  ])("%s", (_name, config, setting, expected) => {
    expect(bucket(config, setting)).toBe(expected);
  });

  it("does not depend on the minute", () => {
    for (let minute = 0; minute < 60; minute += 1) {
      const now = new Date(NOW.getTime() + (minute - 30) * 60_000);
      expect(bucket({ period: "last_24_hours" }, undefined, now)).toBe("hour");
      expect(bucket({ period: "last_60_minutes" }, undefined, now)).toBe("5minute");
    }
  });

  it("keeps a day of 23 hours", () => {
    const now = new Date("2026-03-30T08:30:00Z");
    expect(bucket({ period: "day", offset: -1 }, "day", now)).toBe("day");
  });

  it("asks for five minutes when a graph selects them", () => {
    const start = new Date("2026-12-10T08:00:00Z");
    const range = { start, end: new Date(start.getTime() + 5 * 60_000) };
    expect(periodFor("auto", range, NOW)).toBe("5minute");
  });
});

it("does not ask the recorder for the day that begins at the end", async () => {
  const callWS = vi.fn().mockResolvedValue([]);
  const start = new Date("2026-11-01T00:00");
  const end = new Date("2026-12-01T00:00");
  await fetchStatistics({ callWS } as never, ["sensor.x"], start, end, "day", new Set(["change"]));
  expect(callWS.mock.calls[0][0].end_time).toBe("2026-11-30T22:59:59.999Z");
});

describe("a fixed range", () => {
  const range = (start: string, end?: string) =>
    resolveTimespan({ mode: "fixed", start, end }, NOW)!;
  const auto = (start: string, end: string) => periodFor("auto", range(start, end), NOW);

  it("covers whole days when given as dates", () => {
    const november = range("2026-11-01", "2026-11-30");
    expect(november.start).toEqual(new Date("2026-11-01T00:00:00"));
    expect(november.end).toEqual(new Date("2026-11-30T23:59:59.999"));
    expect(auto("2026-11-01", "2026-11-30")).toBe("day");
    expect(range("2026-11-30")).toEqual(range("2026-11-30", "2026-11-30"));
  });

  it("excludes the day that begins at an end with a time", () => {
    expect(range("2026-11-01", "2026-12-01T00:00:00").end).toEqual(
      new Date("2026-11-30T23:59:59.999")
    );
  });

  it.each([
    ["ended at noon", "2026-12-01T00:00:00", "2026-12-10T12:00:00", "hour"],
    ["ended earlier today", "2026-12-10T00:00:00", "2026-12-16T08:00:00", "hour"],
    ["still running", "2026-12-01T00:00:00", "2026-12-20T12:00:00", "day"],
    ["to the last second", "2026-12-01T00:00:00", "2026-12-09T23:59:59", "day"],
    ["more than 35 days", "2026-09-01T00:00:00", "2026-12-10T12:00:00", "day"],
    ["off the hour, recent", "2026-12-16T06:30:00", "2026-12-16T07:30:00", "5minute"],
    ["off the hour, old", "2026-10-01T08:30:00", "2026-10-01T09:30:00", "hour"],
  ])("%s", (_name, start, end, expected) => {
    expect(auto(start, end)).toBe(expected);
  });
});

it("shows exactly the earlier 60 minutes", () => {
  const now = new Date("2026-12-16T10:37:00");
  expect(bucket({ period: "last_60_minutes", offset: -1 }, undefined, now)).toBe("5minute");
});

it("ends rolling windows in the second of two equal hours", () => {
  const now = new Date("2026-10-25T01:37:00Z");
  const end = (period: "last_60_minutes" | "last_24_hours") =>
    resolveTimespan({ mode: "relative", period }, now)!.end.toISOString();
  expect(end("last_60_minutes")).toBe("2026-10-25T01:35:00.000Z");
  expect(end("last_24_hours")).toBe("2026-10-25T01:00:00.000Z");
});

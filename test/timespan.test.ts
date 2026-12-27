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

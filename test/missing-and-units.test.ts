import { afterEach, describe, expect, it, vi } from "vitest";

import { buildRows } from "../src/data/aggregate";
import { buildLiveRows, liveRatioSum } from "../src/data/live";
import { normalizeConfig } from "../src/config/normalize-statistics";
import { normalizeLiveConfig } from "../src/config/normalize-entity";
import { computeTotal, statisticsRatioSum } from "../src/legend-stats";

const HOUR = 3_600_000;
const buckets = (type: string, ...values: number[]) =>
  values.map((value, index) => ({ start: index * HOUR, end: (index + 1) * HOUR, [type]: value }));
const rows = (entities: unknown[], statistics: unknown, metadata: unknown = {}, hass?: unknown) =>
  buildRows(
    normalizeConfig({ type: "x", entities } as never).entities,
    statistics as never,
    metadata as never,
    hass as never
  );
const first = (_key: string, fallback: string) => fallback;
const ratio = (numerator: string[], denominator: string[], stat_type?: string) =>
  ({ total: { mode: "ratio", numerator, denominator, stat_type } }) as never;

afterEach(() => vi.restoreAllMocks());

describe("a running total", () => {
  it("shows its last value in a row and counts it in a ratio", () => {
    const statistics = {
      a: buckets("sum", 1000, 1005, 1010),
      b: buckets("sum", 2000, 2010, 2020),
    };
    expect(rows([{ statistic_id: "a", stat_type: "sum" }], statistics)[0].sum).toBe(1010);
    const total = computeTotal([], ratio(["a"], ["b"], "sum"), statisticsRatioSum(statistics as never, () => "kWh"), first)!;
    expect(total.value).toBeCloseTo(50);
  });
});

describe("missing data", () => {
  it("is a dash in the row and in the total", () => {
    const [row] = rows([{ statistic_id: "gone" }], {});
    expect(row.text).toBe("—");
    expect(computeTotal([row], { total: { mode: "sum" } } as never, () => undefined as never, first)).toMatchObject({ text: "—" });
  });
  it("leaves a real zero alone", () => {
    const [row] = rows([{ statistic_id: "a" }], { a: buckets("change", 0, 0) });
    expect(row).toMatchObject({ text: undefined, sum: 0, count: 2 });
    expect(computeTotal([row], { total: { mode: "sum" } } as never, () => 0, first)!.text).toBeUndefined();
  });
  it("is a dash in a ratio without data, a zero in one without a share", () => {
    const sum = (statistics: unknown) => statisticsRatioSum(statistics as never, () => "kWh");
    expect(computeTotal([], ratio(["a"], ["a", "b"]), sum({}), first)!.text).toBe("—");
    const none = computeTotal([], ratio(["a"], ["a", "b"]), sum({ a: buckets("change", 0), b: buckets("change", 5) }), first)!;
    expect(none).toMatchObject({ value: 0, text: undefined });
  });
});

const live = (states: Record<string, [string, string]>, entities = {}) =>
  ({
    states: Object.fromEntries(
      Object.entries(states).map(([id, [state, unit]]) => [id, { entity_id: id, state, attributes: { unit_of_measurement: unit } }])
    ),
    entities,
  }) as never;

describe("mixed units", () => {
  const hass = live({ "sensor.pv": ["2", "kW"], "sensor.grid": ["1500", "W"] });

  it("are converted in a ratio", () => {
    const total = computeTotal([], ratio(["sensor.pv"], ["sensor.pv", "sensor.grid"]), liveRatioSum(hass), first)!;
    expect(total.value).toBeCloseTo(57.14, 1);
    const statistics = { a: buckets("change", 2), b: buckets("change", 1500) };
    const sum = statisticsRatioSum(statistics as never, (id) => (id === "a" ? "kWh" : "Wh"));
    expect(computeTotal([], ratio(["a"], ["a", "b"]), sum, first)!.value).toBeCloseTo(57.14, 1);
  });
  it("of different quantities are left as they are", () => {
    const statistics = { a: buckets("change", 20), b: buckets("change", 100) };
    const sum = statisticsRatioSum(statistics as never, (id) => (id === "a" ? "kWh" : "km"));
    expect(computeTotal([], ratio(["a"], ["b"]), sum, first)!.value).toBeCloseTo(20);
  });
  it("in a calculation are hinted at once, unless multiply evens them out", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const build = (name: string, multiply?: number) =>
      buildLiveRows(
        normalizeLiveConfig({ type: "x", entities: [{ key: name, name, calculation: { terms: [{ entity: "sensor.grid" }, { entity: "sensor.pv", multiply }] } }] } as never).entities,
        hass
      );
    build("evened", 1000);
    expect(warn).toHaveBeenCalledTimes(0);
    build("mixed");
    build("mixed");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

it("does not apply the precision of the entity to a converted value", () => {
  const hass = live({ "sensor.pv": ["1499", "W"] }, { "sensor.pv": { display_precision: 0 } });
  const build = (extra: object) =>
    buildLiveRows(normalizeLiveConfig({ type: "x", entities: [{ entity: "sensor.pv", ...extra }] } as never).entities, hass)[0];
  expect(build({}).precision).toBe(0);
  expect(build({ multiply: 0.001 }).precision).toBeUndefined();
});

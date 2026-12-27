import { describe, expect, it, vi } from "vitest";

import { StatisticsMetadataCache, statisticUnit } from "../src/data/statistics";

const hassWith = (unit: string | undefined, callWS = vi.fn()) =>
  ({
    states: { "sensor.x": { attributes: { unit_of_measurement: unit } } },
    callWS,
  }) as never;

const metadata = (display: string | null) => ({
  statistic_id: "sensor.x",
  statistics_unit_of_measurement: "kWh",
  display_unit_of_measurement: display,
});

describe("statisticUnit", () => {
  it("names the unit the recorder answers in", () => {
    expect(statisticUnit(hassWith("Wh"), "sensor.x", metadata("Wh"))).toBe("Wh");
  });
  it("does not take an entity unit the recorder cannot convert to", () => {
    expect(statisticUnit(hassWith("km"), "sensor.x", metadata("kWh"))).toBe("kWh");
  });
  it("falls back to the stored unit, then to the entity", () => {
    expect(statisticUnit(hassWith("Wh"), "sensor.x", metadata(null))).toBe("kWh");
    expect(statisticUnit(hassWith("Wh"), "sensor.x")).toBe("Wh");
  });
});

it("loads metadata again when the unit of an entity changes", async () => {
  const callWS = vi.fn().mockResolvedValue([metadata("kWh")]);
  const cache = new StatisticsMetadataCache();
  await cache.get(hassWith("kWh", callWS), ["sensor.x"]);
  await cache.get(hassWith("kWh", callWS), ["sensor.x"]);
  expect(callWS).toHaveBeenCalledTimes(1);

  callWS.mockResolvedValue([metadata("Wh")]);
  const reloaded = await cache.get(hassWith("Wh", callWS), ["sensor.x"]);
  expect(callWS).toHaveBeenCalledTimes(2);
  expect(reloaded["sensor.x"].display_unit_of_measurement).toBe("Wh");
});

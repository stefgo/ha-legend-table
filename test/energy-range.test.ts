import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { subscribeEnergyRange } from "../src/data/energy-collection";
import { periodFor } from "../src/data/timespan";

beforeEach(() => {
  process.env.TZ = "Europe/Berlin";
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-16T10:30:00"));
});
afterEach(() => {
  vi.useRealTimers();
});

it("counts today in full when the picker reports no end", async () => {
  const onRange = vi.fn();
  const collection = {
    subscribe: (callback: (data: unknown) => void) => {
      callback({ start: new Date("2026-12-16T00:00:00") });
      return () => {};
    },
  };
  const hass = { connection: { _energy_energy: collection }, panelUrl: "energy" };
  subscribeEnergyRange(hass as never, undefined, onRange, vi.fn());
  await vi.advanceTimersByTimeAsync(5_000);

  const range = onRange.mock.calls[0][0];
  expect(range.end.getTime()).toBe(new Date("2026-12-16T23:59:59.999").getTime());
  expect(periodFor("day", range)).toBe("day");
});

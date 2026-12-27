import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { findEnergyCollection, subscribeEnergyRange } from "../src/data/energy-collection";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-16T10:30:00"));
});
afterEach(() => vi.useRealTimers());

const picker = (day: string) => ({
  subscribe: (callback: (data: unknown) => void) => {
    callback({ start: new Date(`${day}T00:00:00`), end: new Date(`${day}T23:59:59`) });
    return () => {};
  },
});
const hassWith = (connection: object, version = "2026.12.3") =>
  ({ connection, panelUrl: "solar", config: { version } }) as never;

it("does not follow the picker of another dashboard", async () => {
  const onRange = vi.fn();
  const onMissing = vi.fn();
  const hass = hassWith({ _energy_dashboard: picker("2026-12-01"), _energy: picker("2026-12-01") });
  subscribeEnergyRange(hass, undefined, onRange, onMissing);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(onRange).not.toHaveBeenCalled();
  expect(onMissing).toHaveBeenCalledTimes(1);
});

it("waits for the picker named by collection_key", async () => {
  const onRange = vi.fn();
  const connection: Record<string, unknown> = { _energy_solar: picker("2026-12-01") };
  subscribeEnergyRange(hassWith(connection), "energy_cars", onRange, vi.fn());
  setTimeout(() => (connection._energy_cars = picker("2026-12-05")), 50);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(onRange).toHaveBeenCalledTimes(1);
  expect(onRange.mock.calls[0][0].start.getDate()).toBe(5);
});

it("knows the default key of each Home Assistant version", () => {
  const old = { _energy: picker("2026-12-01") };
  const current = { _energy_solar: picker("2026-12-01") };
  expect(findEnergyCollection(hassWith(old, "2025.2.0"))).toBe(true);
  expect(findEnergyCollection(hassWith(old, "2026.10.1"))).toBe(false);
  expect(findEnergyCollection(hassWith(current, "2026.4.0"))).toBe(true);
});

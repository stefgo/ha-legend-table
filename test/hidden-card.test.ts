import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  [false, 0],
  [true, 11],
])("fetches only while attached: %s", async (connected, expected) => {
  const { StatisticsLegendTableCard } = await import("../src/statistics-legend-table");
  const calls: string[] = [];
  const card: any = Object.create(StatisticsLegendTableCard.prototype);
  Object.defineProperties(card, {
    isConnected: { value: connected },
    hass: { value: { states: {}, callWS: async (m: any) => (calls.push(m.type), []) } },
    _config: {
      value: {
        entities: [],
        raw: { timespan: { mode: "relative", period: "day" }, entities: [] },
      },
    },
    _fetch: { value: async () => void calls.push("fetch") },
  });
  card._restartTimespan();
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  card._stopTimespan();
  expect(calls).toHaveLength(expected);
});

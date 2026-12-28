import { expect, it } from "vitest";

import { evaluateCalculation } from "../src/data/aggregate";

const statistics = {
  "sensor.a": [
    { start: 0, sum: 100, state: 100, change: 1, mean: 1 },
    { start: 1, sum: 110, state: 110, change: 1, mean: 1 },
  ],
  "sensor.b": [{ start: 0, sum: 50, state: 50, change: 1, mean: 1 }],
};
const calculate = (statType: string, ids = ["sensor.a", "sensor.b"]) =>
  evaluateCalculation(
    statistics as never,
    {
      initialValue: 0,
      terms: ids.map((statisticId) => ({ statisticId, operation: "add", multiply: 1, add: 0 })),
    } as never,
    statType as never
  );

it.each(["sum", "state"])("keeps the last reading of a meter: %s", (statType) => {
  expect(calculate(statType)).toEqual([150, 160]);
  expect(calculate(statType, ["sensor.b", "sensor.a"])).toEqual([150, 160]);
});

it.each(["change", "mean"])("counts a missing amount as 0: %s", (statType) => {
  expect(calculate(statType)).toEqual([2, 1]);
});

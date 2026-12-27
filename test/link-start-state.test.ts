import { describe, expect, it, vi } from "vitest";

import { LinkController } from "../src/link/controller";

const chart = () => {
  const base: any = {
    localName: "ha-chart-base",
    isConnected: true,
    data: undefined,
    _hiddenDatasets: new Set<string>(),
    _handleDatasetToggle: (id: string) => {
      if (!base._hiddenDatasets.delete(id)) {
        base._hiddenDatasets.add(id);
      }
    },
  };
  const wrapped: any = {
    querySelector: (selector: string) => (selector === "ha-chart-base" ? base : null),
    querySelectorAll: () => [],
  };
  return { base, wrapped };
};
const host = () => Object.assign(new EventTarget(), { isConnected: true }) as never;

describe("hidden_by_default", () => {
  it("hides the series as soon as the chart has it, and only once", () => {
    const { base, wrapped } = chart();
    const controller = new LinkController(vi.fn());
    const element = host();
    controller.configure([{ mode: "chart" }] as never, ["sensor.a"]);
    controller.attach(element, wrapped, undefined);
    expect(controller.isHidden(["sensor.a"])).toBe(true);

    base.data = [{ id: "sensor.a:change:bar:0" }, { id: "sensor.b:change:bar:1" }];
    controller.sync(element, wrapped, undefined);
    expect([...base._hiddenDatasets]).toEqual(["sensor.a:change:bar:0"]);
    expect(controller.isHidden(["sensor.a"])).toBe(true);

    controller.toggle(["sensor.a"]);
    controller.sync(element, wrapped, undefined);
    expect(base._hiddenDatasets.size).toBe(0);
    expect(controller.isHidden(["sensor.a"])).toBe(false);
  });
});

it("announces the start state once in event mode", () => {
  const target = new EventTarget();
  vi.stubGlobal("window", target);
  const details: unknown[] = [];
  target.addEventListener("legend-table:toggle", (event) => details.push((event as CustomEvent).detail));

  const controller = new LinkController(vi.fn());
  const element = host();
  controller.configure([{ mode: "event", link_id: "x" }] as never, ["sensor.a"]);
  controller.attach(element, undefined, undefined);
  controller.sync(element, undefined, undefined);
  controller.attach(element, undefined, undefined);
  vi.unstubAllGlobals();

  expect(details).toEqual([{ link_id: "x", target: "sensor.a", hidden: true }]);
  expect(controller.isHidden(["sensor.a"])).toBe(true);
});

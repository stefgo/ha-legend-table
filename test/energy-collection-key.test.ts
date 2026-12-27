import { expect, it } from "vitest";

import { energyCollectionKey } from "../src/shared/energy-collection-key";

const hass = (version?: string) => ({ config: { version }, panelUrl: "solar" });

it.each([
  ["2025.2.0", "_energy"],
  ["2026.3.4", "_energy"],
  ["2026.4.0", "_energy_solar"],
  ["2026.10.1", "_energy_solar"],
  [undefined, "_energy_solar"],
])("follows the default picker of Home Assistant %s", (version, key) => {
  expect(energyCollectionKey(hass(version))).toBe(key);
});

it("takes a collection_key with or without the prefix", () => {
  expect(energyCollectionKey(hass(), "energy_cars")).toBe("_energy_cars");
  expect(energyCollectionKey(hass(), "cars")).toBe("_energy_cars");
});

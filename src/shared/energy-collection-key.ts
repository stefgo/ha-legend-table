/**
 * Key of the energy date picker on the connection of Home Assistant.
 *
 * This file is kept identical in ha-legend-table and
 * ha-statistics-extended-graph: a legend and the graph it embeds have to follow
 * the same picker. Change it in both; scripts/check-shared.mjs compares them.
 */

/** Unknown versions count as current. Compared as numbers: 2026.10 > 2026.4. */
const isVersionAtLeast = (
  version: string | undefined,
  major: number,
  minor: number
): boolean => {
  const [a, b] = String(version ?? "")
    .split(".")
    .map((part) => Number.parseInt(part, 10));
  if (!Number.isFinite(a)) {
    return true;
  }
  return a === major ? Number.isFinite(b) && b >= minor : a > major;
};

/**
 * There is exactly one key. A picker that is not there yet is waited for;
 * looking for another one instead would follow the wrong dashboard.
 */
export const energyCollectionKey = (
  hass: { config?: { version?: string }; panelUrl?: string },
  collectionKey?: string
): string => {
  if (collectionKey) {
    // Home Assistant only accepts keys with this prefix.
    return collectionKey.startsWith("energy_") ? `_${collectionKey}` : `_energy_${collectionKey}`;
  }
  // Since 2026.4 the default picker belongs to the dashboard it is on.
  return isVersionAtLeast(hass.config?.version, 2026, 4) ? `_energy_${hass.panelUrl}` : "_energy";
};

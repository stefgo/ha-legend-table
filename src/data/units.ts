/** Factors to a common unit, per quantity */
const UNIT_FACTORS: Record<string, number>[] = [
  { mW: 1e-3, W: 1, kW: 1e3, MW: 1e6, GW: 1e9, TW: 1e12 },
  { mWh: 1e-3, Wh: 1, kWh: 1e3, MWh: 1e6, GWh: 1e9, TWh: 1e12 },
];

/** The factors that fit every one of the units, if they are all one quantity */
export function commonFactors(
  units: (string | undefined)[]
): Record<string, number> | undefined {
  return UNIT_FACTORS.find((known) => units.every((unit) => (unit ?? "") in known));
}

interface CalculationTerm {
  operation: string;
  multiply: number;
}

const hinted = new Set<string>();

/**
 * Hints once at a calculation that adds up W and kW, or Wh and kWh, as they are.
 *
 * It is not converted here: existing configurations even it out with `multiply`
 * or a constant factor, which also silences the hint.
 */
export function hintMixedUnits<T extends CalculationTerm>(
  row: string,
  terms: T[],
  multiply: number,
  unitOf: (term: T) => string | undefined,
  isConstant: (term: T) => boolean
): void {
  const converts =
    multiply !== 1 ||
    terms.some(
      (term) =>
        term.multiply !== 1 ||
        (isConstant(term) && (term.operation === "multiply" || term.operation === "divide"))
    );
  if (converts || hinted.has(row)) {
    return;
  }
  const units = new Set(terms.filter((term) => !isConstant(term)).map(unitOf));
  if (units.size > 1 && commonFactors([...units])) {
    hinted.add(row);
    console.warn(
      `legend-table: the calculation of "${row}" mixes ${[...units].join(" and ")} without converting them. Use "multiply" to bring them to one unit.`
    );
  }
}

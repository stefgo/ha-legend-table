/**
 * Compares the files this repository shares with its sister card.
 *
 * Both cards resolve time ranges with the same module, kept as a copy in each
 * repository. A change reaches one of them first, so a difference is only a
 * notice by default; the weekly run passes `--strict` and fails on it.
 */
import { readFileSync } from "node:fs";

const SISTER = "stefgo/ha-statistics-extended-graph";
const FILES = [
  "src/shared/energy-collection-key.ts",
  "test/energy-collection-key.test.ts",
  "src/shared/time-range.ts",
  "test/time-range.test.ts",
];

const strict = process.argv.includes("--strict");
const problems = [];

for (const file of FILES) {
  try {
    const url = `https://raw.githubusercontent.com/${SISTER}/main/${file}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      problems.push(`${file} could not be read from ${SISTER} (HTTP ${response.status})`);
    } else if ((await response.text()) !== readFileSync(file, "utf8")) {
      problems.push(`${file} differs from ${SISTER}`);
    }
  } catch (error) {
    problems.push(`${file} could not be compared with ${SISTER}: ${error.message}`);
  }
}

for (const problem of problems) {
  console.log(`::${strict ? "error" : "warning"}::${problem}`);
}
if (!problems.length) {
  console.log(`Shared files match ${SISTER}.`);
}
process.exitCode = strict && problems.length ? 1 : 0;

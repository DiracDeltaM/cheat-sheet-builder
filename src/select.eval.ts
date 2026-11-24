/**
 * How close the selection gets to the best possible choice (Madhav's design,
 * 2026-11-23). For each random library of 8–15 blocks: try every subset with the
 * real packer, keep the most valuable one that fits (the oracle), and run greedy
 * and greedy + local search on the same library, so the comparison is paired.
 * Prints the gaps; never fails on them, since the acceptable gap is to be set
 * from these results. Run with `npm run eval`.
 */
import { expect, it } from "vitest";
import { bestSubset, greedySelect, improveByLocalSearch, type Candidate } from "./select";
import { randomInstance, seededRandom } from "./selectionInstances";
import { groupByTag } from "./group";

const INSTANCES = 300;
const SEED = 2026;

interface Result {
  best: number;
  greedy: number;
  local: number;
  /** Greedy + local search with make-room moves. */
  room: number;
  groups: number;
  headingOverhead: number;
  heightSpread: number;
  valueSpread: number;
}

const sum = (candidates: Candidate[]) => candidates.reduce((s, c) => s + c.value, 0);

/** Standard deviation ÷ mean: how uneven the numbers are, whatever their scale. */
function spread(numbers: number[]): number {
  const mean = numbers.reduce((s, x) => s + x, 0) / numbers.length;
  const variance = numbers.reduce((s, x) => s + (x - mean) ** 2, 0) / numbers.length;
  return Math.sqrt(variance) / mean;
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

const percent = (x: number) => `${(100 * x).toFixed(2)}%`;

function summary(results: Result[], value: (r: Result) => number) {
  const gaps = results.map((r) => (r.best - value(r)) / r.best).sort((a, b) => a - b);
  return {
    mean: gaps.reduce((s, x) => s + x, 0) / gaps.length,
    median: percentile(gaps, 0.5),
    p95: percentile(gaps, 0.95),
    worst: gaps[gaps.length - 1],
    exact: gaps.filter((gap) => gap < 1e-9).length / gaps.length,
  };
}

function table(header: string[], rows: string[][]): string {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i].length)));
  const line = (cells: string[]) => cells.map((cell, i) => cell.padEnd(widths[i])).join("  ");
  return [line(header), line(widths.map((w) => "-".repeat(w))), ...rows.map(line)].join("\n");
}

/** Runs `run` and returns its result with how long it took, in milliseconds. */
function timed<T>(run: () => T): [T, number] {
  const start = performance.now();
  const result = run();
  return [result, performance.now() - start];
}

it(`measures the gap to the best choice on ${INSTANCES} random libraries`, () => {
  const random = seededRandom(SEED);
  const results: Result[] = [];
  const time = { greedy: 0, local: 0, room: 0 };
  for (let index = 0; index < INSTANCES; index++) {
    const instance = randomInstance(random, 8 + Math.floor(random() * 8));
    const { candidates, options } = instance;
    const [greedy, greedyMs] = timed(() => greedySelect(candidates, [], options));
    const [local, localMs] = timed(() =>
      improveByLocalSearch(candidates, greedy, [], { ...options, makeRoom: false }),
    );
    const [room, roomMs] = timed(() => improveByLocalSearch(candidates, greedy, [], options));
    time.greedy += greedyMs;
    time.local += greedyMs + localMs;
    time.room += greedyMs + roomMs;
    const groups = groupByTag(instance.library).length;
    const heights = candidates.map((c) => c.height);
    results.push({
      best: sum(bestSubset(candidates, options.fits)),
      greedy: sum(greedy),
      local: sum(local),
      room: sum(room),
      groups,
      headingOverhead: (groups * instance.headingHeight) / heights.reduce((s, h) => s + h, 0),
      heightSpread: spread(heights),
      valueSpread: spread(candidates.map((c) => c.value)),
    });
  }

  const columns = [
    summary(results, (r) => r.greedy),
    summary(results, (r) => r.local),
    summary(results, (r) => r.room),
  ];
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const row = (label: string, cell: (c: (typeof columns)[number]) => string) => [
    label,
    ...columns.map(cell),
  ];
  const describeChange = (changes: number[]) =>
    `mean ${mean(changes).toFixed(3)}, improved ${percent(changes.filter((i) => i > 1e-9).length / INSTANCES)} ` +
    `of libraries, made worse ${changes.filter((i) => i < -1e-9).length} times`;
  console.log(
    `\nRelative gap to the best choice, (V* − V) / V*, ${INSTANCES} libraries of 8–15 blocks (seed ${SEED})\n\n` +
      table(
        ["Metric", "Greedy", "Greedy + LS", "+ make-room"],
        [
          row("Mean relative gap", (c) => percent(c.mean)),
          row("Median relative gap", (c) => percent(c.median)),
          row("95th percentile gap", (c) => percent(c.p95)),
          row("Worst-case gap", (c) => percent(c.worst)),
          row("Exact optimality rate", (c) => percent(c.exact)),
          [
            "Mean absolute gap V* − V",
            ...(["greedy", "local", "room"] as const).map((key) =>
              mean(results.map((r) => r.best - r[key])).toFixed(3),
            ),
          ],
          [
            "Total time (ms)",
            ...(["greedy", "local", "room"] as const).map((key) => time[key].toFixed(0)),
          ],
        ],
      ) +
      `\n\nImprovement from local search, V(greedy + LS) − V(greedy): ${describeChange(results.map((r) => r.local - r.greedy))}` +
      `\nImprovement from make-room, V(+ make-room) − V(greedy + LS): ${describeChange(results.map((r) => r.room - r.local))}\n`,
  );

  const strata: [string, (r: Result) => number][] = [
    ["Number of groups", (r) => r.groups],
    ["Heading overhead", (r) => r.headingOverhead],
    ["Block-height spread", (r) => r.heightSpread],
    ["Value spread", (r) => r.valueSpread],
  ];
  const rows: string[][] = [];
  for (const [name, feature] of strata) {
    const median = percentile(
      results.map(feature).sort((a, b) => a - b),
      0.5,
    );
    for (const [label, part] of [
      [`≤ ${median.toFixed(2)}`, results.filter((r) => feature(r) <= median)],
      [`> ${median.toFixed(2)}`, results.filter((r) => feature(r) > median)],
    ] as const) {
      if (part.length === 0) continue;
      const [g, l, m] = (["greedy", "local", "room"] as const).map((key) =>
        summary(part, (r) => r[key]),
      );
      rows.push([
        name,
        label,
        String(part.length),
        percent(g.p95),
        percent(l.mean),
        percent(l.p95),
        percent(l.worst),
        percent(m.mean),
        percent(m.p95),
        percent(m.worst),
      ]);
    }
  }
  console.log(
    "By library characteristics (split at the median)\n\n" +
      table(
        [
          "Characteristic",
          "Range",
          "n",
          "Greedy p95",
          "LS mean",
          "LS p95",
          "LS worst",
          "+MR mean",
          "+MR p95",
          "+MR worst",
        ],
        rows,
      ) +
      "\n",
  );

  // The only hard rule: each step never makes the previous step's choice worse.
  expect(results.every((r) => r.local >= r.greedy - 1e-9 && r.room >= r.local - 1e-9)).toBe(true);
}, 600_000);

it("times each step on libraries the size of a real course", () => {
  const random = seededRandom(SEED + 1);
  const rows: string[][] = [];
  for (const size of [60, 150, 300]) {
    const instance = randomInstance(random, size);
    const { candidates, options } = instance;
    const [greedy, greedyMs] = timed(() => greedySelect(candidates, [], options));
    const [local, localMs] = timed(() =>
      improveByLocalSearch(candidates, greedy, [], { ...options, makeRoom: false }),
    );
    const [room, roomMs] = timed(() => improveByLocalSearch(candidates, greedy, [], options));
    rows.push([
      String(size),
      greedyMs.toFixed(0),
      (greedyMs + localMs).toFixed(0),
      (greedyMs + roomMs).toFixed(0),
      sum(greedy).toFixed(2),
      sum(local).toFixed(2),
      sum(room).toFixed(2),
    ]);
  }
  console.log(
    "Time (ms) and total value on larger libraries (no oracle: 2^n subsets is too many)\n\n" +
      table(["Blocks", "Greedy ms", "+ LS ms", "+ MR ms", "Greedy V", "+ LS V", "+ MR V"], rows) +
      "\n",
  );
}, 600_000);

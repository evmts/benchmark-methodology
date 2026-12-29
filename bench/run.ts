#!/usr/bin/env bun
/**
 * Reproducible microbenchmark suite for @evmts/benchmark-methodology (src/stats.ts).
 *
 * Follows METHODOLOGY.md: explicit warmup, fixed deterministic PRNG seed,
 * p50/p95/p99 + IQR + MAD + ops/sec disclosure, zero silent outlier removal.
 *
 * Usage:
 *   bun bench/run.ts [--smoke] [--iterations <n>] [--json] [--help]
 */
import assert from "node:assert/strict";
import {
  bootstrapMedianRatioCI,
  compareDistributions,
  createSeededRng,
  detectOutliers,
  geometricMeanSpeedup,
  mannWhitneyU,
  summarizeSamples,
} from "../src/stats.ts";
import { validateControversyLedger } from "../src/schema.ts";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`bench — Reproducible statistical engine benchmarks for evmts/benchmark-methodology

Usage:
  bun bench/run.ts [options]

Options:
  --smoke            Fast CI smoke mode (fewer measured iterations)
  --iterations <n>   Measured iterations per benchmark (default: 40, smoke: 10)
  --json             Emit JSON report
  -h, --help         Show this help message`);
  process.exit(0);
}

const SMOKE = process.argv.includes("--smoke");
const JSON_OUT = process.argv.includes("--json");
const iterIdx = process.argv.indexOf("--iterations");
const ITERATIONS = iterIdx !== -1 ? Number(process.argv[iterIdx + 1]) : SMOKE ? 10 : 40;
const WARMUP = SMOKE ? 3 : 10;

if (!Number.isInteger(ITERATIONS) || ITERATIONS < 3) {
  throw new Error(`Invalid --iterations: ${ITERATIONS}`);
}

const rng = createSeededRng(0xbe4c4001);
const samples1k = Array.from({ length: 1000 }, () => Math.exp(2 + (rng() - 0.5) * 1.2));
const base200 = Array.from({ length: 200 }, () => 10 + rng() * 5);
const cand200 = Array.from({ length: 200 }, () => 8.5 + rng() * 4.5);
const workloadsA = Array.from({ length: 100 }, () => 1 + rng() * 500);
const workloadsB = Array.from({ length: 100 }, () => 1 + rng() * 500);

interface BenchResult {
  name: string;
  firstUs: number;
  iterations: number;
  warmup: number;
  p50Us: number;
  p95Us: number;
  p99Us: number;
  iqrUs: number;
  opsPerSec: number;
}

function summarizeBench(name: string, timesUs: number[], firstUs: number): BenchResult {
  const s = summarizeSamples(timesUs);
  return {
    name,
    firstUs,
    iterations: ITERATIONS,
    warmup: WARMUP,
    p50Us: Number(s.p50.toFixed(2)),
    p95Us: Number(s.p95.toFixed(2)),
    p99Us: Number(s.p99.toFixed(2)),
    iqrUs: Number(s.iqr.toFixed(2)),
    opsPerSec: Number((1_000_000 / Math.max(s.p50, 1e-6)).toFixed(1)),
  };
}

const tied = base200.map(x => Math.round(x));
const spikes = samples1k.map((_, i) => i % 50 === 0 ? 500 : 10);
const ledger = [
  "# Findings", "## Existing suites", "- Reference suite", "## Disputes",
  ...Array.from({ length: 100 }, (_, i) =>
    `- Controversy: Case ${i}\n- Our Harness Countermeasure:\n  - Report both measurements for case ${i}`),
].join("\n");
const incompleteLedger = ledger.slice(0, ledger.lastIndexOf("- Our Harness"));
const comparisonOptions = { seed: 135, resamples: 64 };

const cases: [string, () => unknown][] = [
  ["detectOutliers(zero-IQR,n=1000)", () => detectOutliers(spikes)],
  ["mannWhitneyU(ties,n=200)", () => mannWhitneyU(tied, tied)],
  ["compareDistributions(n=100,r=64)", () => compareDistributions(workloadsA, workloadsB, comparisonOptions)],
  ["validateLedger(100 pairs)", () => validateControversyLedger(ledger)],
  ["validateLedger(missing final rule)", () => validateControversyLedger(incompleteLedger)],
  ["summarizeSamples(n=1000)", () => summarizeSamples(samples1k)],
  ["detectOutliers(n=1000)", () => detectOutliers(samples1k)],
  ["geometricMeanSpeedup(n=100)", () => geometricMeanSpeedup(workloadsA, workloadsB)],
  ["mannWhitneyU(n1=200,n2=200)", () => mannWhitneyU(base200, cand200)],
  ["bootstrapMedianRatioCI(n=100,r=250)", () =>
    bootstrapMedianRatioCI(workloadsA, workloadsB, { resamples: 250, seed: 42 })],
];

// Independently known answers guard against a repeatable but incorrect kernel.
function checkKnownAnswers(): void {
  assert.equal(detectOutliers(spikes).outliers.length, 20);
  assert.equal(mannWhitneyU(tied, tied).u1, 20000);
  assert.equal(compareDistributions(Array(12).fill(4), Array(12).fill(2), comparisonOptions).verdict, "faster");
  assert.equal(validateControversyLedger(ledger).valid, true);
  assert.equal(validateControversyLedger(incompleteLedger).issues.length, 1);
  assert.equal(summarizeSamples([1, 3, 5, 7]).p50, 4);
  assert.deepEqual(detectOutliers([1, 2, 3, 4, 100]).outliers.map(x => x.index), [4]);
  assert.equal(geometricMeanSpeedup([2, 4], [1, 2]), 2);
  assert.equal(mannWhitneyU([1, 2], [2, 3]).u1, 0.5);
  const ci = bootstrapMedianRatioCI([4, 4], [2, 2], { resamples: 10, seed: 42 });
  assert.deepEqual([ci.lower, ci.estimate, ci.upper], [2, 2, 2]);
}

const measurements = cases.map(([name, fn]) => {
  const start = performance.now();
  const first = fn();
  const firstUs = (performance.now() - start) * 1000;
  return { name, fn, firstUs, expected: first, times: [] as number[] };
});
for (let round = 0; round < WARMUP + ITERATIONS; round++) {
  for (let slot = 0; slot < measurements.length; slot++) {
    const entry = measurements[(round + slot) % measurements.length]!;
    const start = performance.now();
    const value = entry.fn();
    const us = (performance.now() - start) * 1000;
    assert.deepEqual(value, entry.expected, entry.name + " parity mismatch");
    if (round >= WARMUP) entry.times.push(us);
  }
}
const results = measurements.map(m => summarizeBench(m.name, m.times, m.firstUs));

checkKnownAnswers();
if (JSON_OUT) {
  console.log(JSON.stringify({ mode: SMOKE ? "smoke" : "full", results }, null, 2));
} else {
  console.log(`benchmark-methodology bench (${SMOKE ? "smoke" : "full"}, warmup=${WARMUP}, iters=${ITERATIONS}):`);
  for (const r of results) {
    console.log(
      `  ${r.name.padEnd(38)} p50=${String(r.p50Us).padStart(8)}us  p95=${String(r.p95Us).padStart(8)}us  p99=${String(r.p99Us).padStart(8)}us  iqr=${r.iqrUs}us  first=${r.firstUs.toFixed(2)}us  ops/s=${r.opsPerSec}`,
    );
  }
}

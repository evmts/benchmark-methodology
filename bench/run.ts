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
import {
  bootstrapMedianRatioCI,
  createSeededRng,
  detectOutliers,
  geometricMeanSpeedup,
  mannWhitneyU,
  summarizeSamples,
} from "../src/stats.ts";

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
  iterations: number;
  warmup: number;
  p50Us: number;
  p95Us: number;
  p99Us: number;
  iqrUs: number;
  opsPerSec: number;
}

function runBench(name: string, fn: () => unknown): BenchResult {
  for (let i = 0; i < WARMUP; i++) fn();
  const timesUs: number[] = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const t0 = performance.now();
    fn();
    timesUs.push((performance.now() - t0) * 1000);
  }
  const s = summarizeSamples(timesUs);
  return {
    name,
    iterations: ITERATIONS,
    warmup: WARMUP,
    p50Us: Number(s.p50.toFixed(2)),
    p95Us: Number(s.p95.toFixed(2)),
    p99Us: Number(s.p99.toFixed(2)),
    iqrUs: Number(s.iqr.toFixed(2)),
    opsPerSec: Number((1_000_000 / Math.max(s.p50, 1e-6)).toFixed(1)),
  };
}

const results: BenchResult[] = [
  runBench("summarizeSamples(n=1000)", () => summarizeSamples(samples1k)),
  runBench("detectOutliers(n=1000)", () => detectOutliers(samples1k)),
  runBench("geometricMeanSpeedup(n=100)", () => geometricMeanSpeedup(workloadsA, workloadsB)),
  runBench("mannWhitneyU(n1=200,n2=200)", () => mannWhitneyU(base200, cand200)),
  runBench("bootstrapMedianRatioCI(n=100,r=250)", () =>
    bootstrapMedianRatioCI(workloadsA, workloadsB, { resamples: 250, seed: 42 }),
  ),
];

if (JSON_OUT) {
  console.log(JSON.stringify({ mode: SMOKE ? "smoke" : "full", results }, null, 2));
} else {
  console.log(`benchmark-methodology bench (${SMOKE ? "smoke" : "full"}, warmup=${WARMUP}, iters=${ITERATIONS}):`);
  for (const r of results) {
    console.log(
      `  ${r.name.padEnd(38)} p50=${String(r.p50Us).padStart(8)}us  p95=${String(r.p95Us).padStart(8)}us  p99=${String(r.p99Us).padStart(8)}us  ops/s=${r.opsPerSec}`,
    );
  }
}

#!/usr/bin/env bun
/**
 * Deterministic adversarial fuzz & property-verification suite for
 * @evmts/benchmark-methodology (src/stats.ts & src/schema.ts).
 *
 * Runs 2,500+ seeded randomized distributions covering heavy tails, zeros,
 * signed values, all-ties, extreme scales (1e-12..1e12), NaN/Inf rejection,
 * and schema tamper injections.
 *
 * Usage:
 *   bun scripts/fuzz.ts [--trials <n>] [--seed <u32>] [--help]
 */
import {
  bootstrapMedianRatioCI,
  cliffsDelta,
  compareDistributions,
  createSeededRng,
  detectOutliers,
  geometricMean,
  geometricMeanSpeedup,
  mannWhitneyU,
  percentile,
  sortedAsc,
  summarizeSamples,
} from "../src/stats.ts";
import { validateBenchmarkResult } from "../src/schema.ts";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`fuzz — Adversarial statistical & schema fuzzer for evmts/benchmark-methodology

Usage:
  bun scripts/fuzz.ts [options]

Options:
  --trials <n>   Number of randomized distribution trials (default: 2500)
  --seed <u32>   Deterministic PRNG seed (default: 0x20261205)
  -h, --help     Show this help message`);
  process.exit(0);
}

function readIntFlag(name: string, fallback: number, min = 1, max = Number.MAX_SAFE_INTEGER): number {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return fallback;
  const raw = process.argv[idx + 1];
  const parsed = Number(raw);
  if (!raw?.trim() || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name} value: ${String(raw)}`);
  }
  return parsed;
}

const TRIALS = readIntFlag("--trials", 2500);
const SEED = readIntFlag("--seed", 0x20261205, 0, 0xffffffff);

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`FUZZ INVARIANT VIOLATION: ${msg}`);
  }
}

function assertClose(actual: number, expected: number, relTol: number, absTol: number, label: string): void {
  assert(Number.isFinite(actual) && Number.isFinite(expected), `${label}: non-finite (${actual}, ${expected})`);
  const diff = Math.abs(actual - expected);
  const bound = absTol + relTol * Math.max(Math.abs(actual), Math.abs(expected));
  if (diff > bound) {
    throw new Error(`${label}: |${actual} - ${expected}| = ${diff} > ${bound}`);
  }
}

function assertThrowsRangeError(fn: () => unknown, label: string): void {
  let threw = false;
  try {
    fn();
  } catch (err) {
    if (err instanceof RangeError) {
      threw = true;
    } else {
      throw new Error(`${label}: expected RangeError, got ${String(err)}`);
    }
  }
  if (!threw) {
    throw new Error(`${label}: expected RangeError, but call succeeded`);
  }
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

type DistKind = "heavy_tail" | "zeros_mixed" | "all_ties" | "sparse_ties" | "tiny_scale" | "huge_scale" | "bimodal" | "lognormal";

const DIST_KINDS: readonly DistKind[] = [
  "heavy_tail",
  "zeros_mixed",
  "all_ties",
  "sparse_ties",
  "tiny_scale",
  "huge_scale",
  "bimodal",
  "lognormal",
];

function genDistribution(rng: () => number, kind: DistKind, size: number, strictlyPositive = false): number[] {
  const out: number[] = [];
  const constVal = strictlyPositive ? 0.5 + rng() * 100 : (rng() - 0.5) * 100;
  for (let i = 0; i < size; i++) {
    switch (kind) {
      case "heavy_tail": {
        // Bounded Pareto heavy tail (alpha = 0.7), extreme spikes without Inf
        const u = Math.max(1e-4, rng());
        out.push(Math.pow(1 / u, 1.4) * 0.5);
        break;
      }
      case "zeros_mixed": {
        if (strictlyPositive) {
          out.push(rng() < 0.3 ? 1e-6 : 1 + rng() * 50);
        } else {
          const r = rng();
          if (r < 0.35) out.push(0);
          else if (r < 0.65) out.push(-(rng() * 100));
          else out.push(rng() * 100);
        }
        break;
      }
      case "all_ties": {
        out.push(constVal);
        break;
      }
      case "sparse_ties": {
        const bucket = Math.floor(rng() * 4);
        out.push(strictlyPositive ? 1 + bucket * 7 : (bucket - 1) * 7);
        break;
      }
      case "tiny_scale": {
        out.push((1 + rng() * 99) * 1e-12);
        break;
      }
      case "huge_scale": {
        out.push((1 + rng() * 99) * 1e10);
        break;
      }
      case "bimodal": {
        out.push(rng() < 0.85 ? 5 + rng() * 3 : 200 + rng() * 300);
        break;
      }
      case "lognormal": {
        const u1 = Math.max(1e-6, rng());
        const u2 = rng();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        out.push(Math.exp(2 + z * 0.8));
        break;
      }
    }
  }
  return out;
}

const rng = createSeededRng(SEED);
const started = performance.now();
let checks = 0;

// 1. Adversarial NaN / Infinity / empty / domain-violation fuzzing (200 cases)
const BAD_VALUES = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
for (let i = 0; i < 200; i++) {
  const n = 1 + Math.floor(rng() * 20);
  const base = genDistribution(rng, DIST_KINDS[i % DIST_KINDS.length]!, n, true);
  const badIdx = Math.floor(rng() * n);
  const badVal = BAD_VALUES[i % BAD_VALUES.length]!;
  const corrupted = [...base];
  corrupted[badIdx] = badVal;

  assertThrowsRangeError(() => sortedAsc(corrupted), `sortedAsc(${badVal})`);
  assertThrowsRangeError(() => summarizeSamples(corrupted), `summarizeSamples(${badVal})`);
  assertThrowsRangeError(() => detectOutliers(corrupted), `detectOutliers(${badVal})`);
  assertThrowsRangeError(() => geometricMean(corrupted), `geometricMean(${badVal})`);
  assertThrowsRangeError(() => cliffsDelta(corrupted, base), `cliffsDelta(${badVal})`);
  assertThrowsRangeError(() => mannWhitneyU(corrupted, base), `mannWhitneyU(${badVal})`);
  assertThrowsRangeError(() => bootstrapMedianRatioCI(corrupted, base, { resamples: 20, seed: i }), `bootstrap(${badVal})`);

  // Zero and negative rejection for strictly-positive APIs
  const nonPos = [...base];
  nonPos[badIdx] = i % 2 === 0 ? 0 : -(1 + rng() * 10);
  assertThrowsRangeError(() => geometricMean(nonPos), "geometricMean(<=0)");
  assertThrowsRangeError(() => geometricMeanSpeedup(nonPos, base), "geometricMeanSpeedup(<=0)");
  assertThrowsRangeError(() => bootstrapMedianRatioCI(nonPos, base, { resamples: 20, seed: i }), "bootstrap(<=0)");

  // Out-of-range quantiles
  const badQ = i % 3 === 0 ? -1e-6 - rng() : i % 3 === 1 ? 1 + 1e-6 + rng() : Number.NaN;
  assertThrowsRangeError(() => percentile(base, badQ), `percentile(q=${badQ})`);
  checks += 11;
}

// Empty-array rejections
assertThrowsRangeError(() => sortedAsc([]), "sortedAsc([])");
assertThrowsRangeError(() => summarizeSamples([]), "summarizeSamples([])");
assertThrowsRangeError(() => geometricMean([]), "geometricMean([])");
assertThrowsRangeError(() => geometricMeanSpeedup([], []), "geometricMeanSpeedup([], [])");
assertThrowsRangeError(() => geometricMeanSpeedup([1, 2], [1]), "geometricMeanSpeedup(mismatch)");
assertThrowsRangeError(() => detectOutliers([1, 2, 3], { tukeyK: 0 }), "detectOutliers(tukeyK=0)");
assertThrowsRangeError(() => detectOutliers([1, 2, 3], { madThreshold: -1 }), "detectOutliers(madThreshold=-1)");
assertThrowsRangeError(() => bootstrapMedianRatioCI([1, 2], [1, 2], { resamples: 5 }), "bootstrap(resamples<10)");
checks += 8;

// 2. Main randomized statistical property fuzzing loop (TRIALS >= 2000)
const kindCounts: Record<string, number> = {};
for (let t = 0; t < TRIALS; t++) {
  const kind = DIST_KINDS[t % DIST_KINDS.length]!;
  kindCounts[kind] = (kindCounts[kind] ?? 0) + 1;
  const n = t % 20 === 0 ? 1 + (t % 3) : 4 + Math.floor(rng() * 96);

  const xs = genDistribution(rng, kind, n, false);
  const s = summarizeSamples(xs);

  // Quantile monotonicity + bounds + non-negativity
  const scaleEps = 1e-9 * Math.max(1, Math.abs(s.min), Math.abs(s.max));
  assert(s.count === n, `trial ${t}: count mismatch`);
  assert(s.min <= s.q1 + scaleEps, `trial ${t}: min <= q1`);
  assert(s.q1 <= s.p50 + scaleEps, `trial ${t}: q1 <= p50`);
  assert(s.p50 <= s.q3 + scaleEps, `trial ${t}: p50 <= q3`);
  assert(s.q3 <= s.max + scaleEps, `trial ${t}: q3 <= max`);
  assert(s.p50 <= s.p95 + scaleEps, `trial ${t}: p50 <= p95`);
  assert(s.p95 <= s.p99 + scaleEps, `trial ${t}: p95 <= p99`);
  assert(s.p99 <= s.max + scaleEps, `trial ${t}: p99 <= max`);
  assert(s.stdDev >= 0 && Number.isFinite(s.stdDev), `trial ${t}: stdDev`);
  assert(s.iqr >= -scaleEps && Number.isFinite(s.iqr), `trial ${t}: iqr`);
  assert(s.mad >= 0 && Number.isFinite(s.mad), `trial ${t}: mad`);
  assert(s.cv >= 0 && Number.isFinite(s.cv), `trial ${t}: cv`);

  // Exact endpoints
  assert(percentile(xs, 0) === s.min, `trial ${t}: q=0 === min`);
  assert(percentile(xs, 1) === s.max, `trial ${t}: q=1 === max`);

  // Random quantile pair monotonicity
  const r1 = rng();
  const r2 = rng();
  const qLo = Math.min(r1, r2);
  const qHi = Math.max(r1, r2);
  assert(percentile(xs, qLo) <= percentile(xs, qHi) + scaleEps, `trial ${t}: quantile(${qLo}) <= quantile(${qHi})`);

  // Permutation invariance
  const perm = shuffle(xs, rng);
  const sp = summarizeSamples(perm);
  assertClose(sp.p50, s.p50, 1e-12, 1e-12, `trial ${t} perm p50`);
  assertClose(sp.p95, s.p95, 1e-12, 1e-12, `trial ${t} perm p95`);
  assertClose(sp.mad, s.mad, 1e-12, 1e-12, `trial ${t} perm mad`);

  // Positive affine equivariance (avoid extreme-scale overflow in addition)
  if (kind !== "huge_scale") {
    const a = 0.1 + rng() * 10;
    const b = (rng() - 0.5) * 100;
    const aff = xs.map((v) => a * v + b);
    const sa = summarizeSamples(aff);
    assertClose(sa.p50, a * s.p50 + b, 1e-7, 1e-8, `trial ${t} affine p50`);
    assertClose(sa.p95, a * s.p95 + b, 1e-7, 1e-8, `trial ${t} affine p95`);
    assertClose(sa.iqr, a * s.iqr, 1e-7, 1e-8, `trial ${t} affine iqr`);
  }

  // Outlier disclosure invariants (never drops samples; rate in [0, 1])
  const out = detectOutliers(xs);
  assert(out.outlierRate >= 0 && out.outlierRate <= 1, `trial ${t}: outlierRate in [0,1]`);
  assert(out.outliers.length <= xs.length, `trial ${t}: outliers <= n`);
  for (const entry of out.outliers) {
    assert(entry.index >= 0 && entry.index < xs.length, `trial ${t}: outlier index`);
    assert(Number.isFinite(entry.score) && entry.score > 0, `trial ${t}: outlier score`);
  }

  // Strictly positive Fleming-Wallace & geometric mean checks
  const m = 2 + (t % 24);
  const aPos = genDistribution(rng, kind, m, true);
  const bPos = genDistribution(rng, DIST_KINDS[(t + 3) % DIST_KINDS.length]!, m, true);
  const cPos = genDistribution(rng, DIST_KINDS[(t + 5) % DIST_KINDS.length]!, m, true);

  const gmA = geometricMean(aPos);
  const minA = Math.min(...aPos);
  const maxA = Math.max(...aPos);
  assert(Number.isFinite(gmA) && gmA > 0, `trial ${t}: finite positive geomean`);
  assert(gmA >= minA * (1 - 1e-11), `trial ${t}: geomean >= min`);
  assert(gmA <= maxA * (1 + 1e-11), `trial ${t}: geomean <= max`);

  // Fleming-Wallace baseline independence: geomean(A/C) / geomean(B/C) === geomean(A/B)
  const ac = geometricMeanSpeedup(cPos, aPos, "higher-is-better");
  const bc = geometricMeanSpeedup(cPos, bPos, "higher-is-better");
  const ab = geometricMeanSpeedup(bPos, aPos, "higher-is-better");
  assertClose(ac / bc, ab, 1e-9, 1e-12, `trial ${t} Fleming-Wallace`);

  // Reciprocal symmetry
  const lo = geometricMeanSpeedup(aPos, bPos, "lower-is-better");
  const hi = geometricMeanSpeedup(aPos, bPos, "higher-is-better");
  assertClose(lo * hi, 1, 1e-10, 1e-12, `trial ${t} reciprocal`);

  // Mann-Whitney U + Cliff's delta (every 4th trial for speed)
  if (t % 4 === 0) {
    const ys = genDistribution(rng, DIST_KINDS[(t + 1) % DIST_KINDS.length]!, 3 + (t % 25), false);
    const xSub = xs.slice(0, Math.min(xs.length, 30));
    const mxy = mannWhitneyU(xSub, ys);
    let pairwiseU = 0;
    for (const x of xSub) {
      for (const y of ys) pairwiseU += x > y ? 1 : x === y ? 0.5 : 0;
    }
    assert(mxy.u1 === pairwiseU, `trial ${t} exact pairwise rank oracle`);
    checks++;
    const myx = mannWhitneyU(ys, xSub);
    assertClose(mxy.u1 + mxy.u2, xSub.length * ys.length, 1e-10, 1e-9, `trial ${t} U sum`);
    assertClose(mxy.u1, myx.u2, 1e-10, 1e-9, `trial ${t} U swap`);
    assertClose(mxy.cliffsDelta, -myx.cliffsDelta, 1e-12, 1e-12, `trial ${t} Cliff antisym`);
    assert(mxy.cliffsDelta >= -1 && mxy.cliffsDelta <= 1, `trial ${t} Cliff bounds`);
    assert(mxy.pValueTwoSided >= 0 && mxy.pValueTwoSided <= 1, `trial ${t} p bounds`);
    checks += 5;
  }

  // Bootstrap CI + compareDistributions (every 25th trial)
  if (t % 25 === 0) {
    const cSeed = (SEED ^ (t * 2654435761)) >>> 0;
    const cmp1 = compareDistributions(aPos, bPos, { resamples: 100, seed: cSeed });
    const cmp2 = compareDistributions(aPos, bPos, { resamples: 100, seed: cSeed });
    assert(cmp1.ratioCi.lower <= cmp1.ratioCi.upper + 1e-12, `trial ${t} CI order`);
    assert(cmp1.ratioCi.lower === cmp2.ratioCi.lower && cmp1.ratioCi.upper === cmp2.ratioCi.upper, `trial ${t} CI determinism`);
    assert(cmp1.verdict === cmp2.verdict, `trial ${t} verdict determinism`);
    checks += 3;
  }

  // Schema validator adversarial null/primitive/malformed rejection
  if (t % 50 === 0) {
    const junk = [null, undefined, 42, "bad", [], { schemaVersion: "2.0" }][Math.floor(t / 50) % 6];
    const r = validateBenchmarkResult(junk);
    assert(r.valid === false && r.issues.length > 0, `trial ${t} schema rejects malformed input`);
    checks += 1;
  }

  checks += 18;
}

const elapsedMs = (performance.now() - started).toFixed(1);
console.log(
  `fuzz OK: ${TRIALS} randomized distribution trials (${checks} assertions across ${DIST_KINDS.length} distribution families + 200 NaN/Inf/domain rejections) passed in ${elapsedMs}ms [seed=0x${SEED.toString(16)}]`,
);

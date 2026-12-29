/**
 * Property-based mathematical & methodology soundness verification suite.
 *
 * Uses deterministic seeded random generators across hundreds of diverse
 * latency distributions (log-normal, heavy-tail, bimodal, tied, constant)
 * to verify universal statistical axioms and fail-closed methodology invariants.
 */
import { describe, expect, test } from "bun:test";
import {
  bootstrapMedianRatioCI,
  cliffsDelta,
  createSeededRng,
  detectOutliers,
  geometricMean,
  geometricMeanSpeedup,
  mannWhitneyU,
  percentile,
  summarizeSamples,
} from "../src/stats.ts";
import { validateBenchmarkResult, type BenchmarkResultFile } from "../src/schema.ts";

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function generatePositiveDistribution(rng: () => number, size: number): number[] {
  const mode = Math.floor(rng() * 4);
  const out: number[] = [];
  for (let i = 0; i < size; i++) {
    if (mode === 0) {
      // Right-skewed log-normal-like latency
      const u = Math.max(1e-6, rng());
      out.push(Math.exp(2 + Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()) * 0.6));
    } else if (mode === 1) {
      // Discrete tied values (e.g., millisecond-quantized clocks)
      out.push(1 + Math.floor(rng() * 8));
    } else if (mode === 2) {
      // Bimodal cold/warm mixture
      out.push(rng() < 0.8 ? 10 + rng() * 5 : 80 + rng() * 40);
    } else {
      // Constant or near-constant
      out.push(50);
    }
  }
  return out;
}

function makeValidResult(): BenchmarkResultFile {
  return {
    schemaVersion: "1.0",
    targetId: "geth",
    targetName: "go-ethereum (Geth)",
    targetRepo: "https://github.com/ethereum/go-ethereum",
    recordedAt: "2026-12-05T12:00:00Z",
    host: {
      cpuModel: "AMD EPYC 9354P",
      ramGiB: 128,
      storage: "4TB NVMe Gen4",
      kernel: "Linux 6.12.0",
      cpuPinned: true,
      externalRssMethod: "cgroup v2 memory.peak",
    },
    configs: [
      {
        id: "geth-default",
        role: "default",
        label: "Official Default (PathDB + Pebble)",
        commitSha: "a1b2c3d4e5f678901234567890abcdef12345678",
        version: "v1.17.11",
        buildFlags: ["go build ./cmd/geth"],
        cliFlags: ["--state.scheme=path", "--db.engine=pebble"],
        justification: "Official production defaults from go-ethereum documentation with full state verification.",
        parity: {
          verified: true,
          mismatches: 0,
          checkedItems: 1000,
          witness: "0x1111111111111111111111111111111111111111111111111111111111111111",
        },
        warm: {
          minMs: 12,
          p50Ms: 28,
          p95Ms: 65,
          p99Ms: 90,
          maxMs: 120,
          peakRssBytes: 12_000_000_000,
          throughput: 180.5,
          samples: 1000,
        },
        cold: {
          minMs: 20,
          p50Ms: 55,
          p95Ms: 140,
          p99Ms: 210,
          maxMs: 310,
          peakRssBytes: 11_500_000_000,
          throughput: 95.2,
          samples: 1000,
        },
      },
      {
        id: "geth-tuned",
        role: "tuned",
        label: "Tuned GC + Expanded Cache",
        commitSha: "a1b2c3d4e5f678901234567890abcdef12345678",
        version: "v1.17.11",
        buildFlags: ["go build ./cmd/geth"],
        cliFlags: ["--state.scheme=path", "--db.engine=pebble", "--cache=16384"],
        justification: "Raises GOGC=400 and cache to 16 GiB to cut STW GC pauses at the cost of higher peak RSS.",
        parity: {
          verified: true,
          mismatches: 0,
          checkedItems: 1000,
          witness: "0x1111111111111111111111111111111111111111111111111111111111111111",
        },
        warm: {
          minMs: 10,
          p50Ms: 22,
          p95Ms: 50,
          p99Ms: 72,
          maxMs: 95,
          peakRssBytes: 21_000_000_000,
          throughput: 230.4,
          samples: 1000,
        },
        cold: {
          minMs: 18,
          p50Ms: 49,
          p95Ms: 125,
          p99Ms: 190,
          maxMs: 280,
          peakRssBytes: 20_500_000_000,
          throughput: 108.9,
          samples: 1000,
        },
      },
    ],
  };
}

describe("Statistical mathematical invariants (property-based)", () => {
  test("quantile monotonicity, bounds, permutation invariance, and affine equivariance hold over 250 trials", () => {
    const rng = createSeededRng(0x20261205);
    for (let t = 0; t < 250; t++) {
      const n = 1 + Math.floor(rng() * 80);
      const xs = generatePositiveDistribution(rng, n);
      const s = summarizeSamples(xs);

      // Monotonicity: min <= q1 <= p50 <= q3 <= max, and p50 <= p95 <= p99 <= max
      expect(s.min).toBeLessThanOrEqual(s.q1 + 1e-12);
      expect(s.q1).toBeLessThanOrEqual(s.p50 + 1e-12);
      expect(s.p50).toBeLessThanOrEqual(s.q3 + 1e-12);
      expect(s.q3).toBeLessThanOrEqual(s.max + 1e-12);
      expect(s.p50).toBeLessThanOrEqual(s.p95 + 1e-12);
      expect(s.p95).toBeLessThanOrEqual(s.p99 + 1e-12);
      expect(s.p99).toBeLessThanOrEqual(s.max + 1e-12);
      expect(s.stdDev).toBeGreaterThanOrEqual(0);
      expect(s.iqr).toBeGreaterThanOrEqual(0);
      expect(s.mad).toBeGreaterThanOrEqual(0);

      // Permutation invariance
      const permuted = shuffle(xs, rng);
      const sp = summarizeSamples(permuted);
      expect(sp.p50).toBeCloseTo(s.p50, 12);
      expect(sp.p95).toBeCloseTo(s.p95, 12);
      expect(sp.p99).toBeCloseTo(s.p99, 12);
      expect(sp.mad).toBeCloseTo(s.mad, 12);
      expect(detectOutliers(permuted).outliers.length).toBe(detectOutliers(xs).outliers.length);

      // Positive affine equivariance: p_q(a*X + b) = a * p_q(X) + b for a > 0
      const a = 0.25 + rng() * 5;
      const b = -50 + rng() * 100;
      const transformed = xs.map((x) => a * x + b);
      const st = summarizeSamples(transformed);
      expect(st.p50).toBeCloseTo(a * s.p50 + b, 8);
      expect(st.p95).toBeCloseTo(a * s.p95 + b, 8);
      expect(st.iqr).toBeCloseTo(a * s.iqr, 8);
      expect(st.mad).toBeCloseTo(a * s.mad, 8);
    }
  });

  test("geometric mean satisfies min <= geomean <= max and multiplicative baseline-independence over 200 trials", () => {
    const rng = createSeededRng(0xbeefcafe);
    for (let t = 0; t < 200; t++) {
      const n = 2 + Math.floor(rng() * 30);
      const a = generatePositiveDistribution(rng, n);
      const b = generatePositiveDistribution(rng, n);
      const c = generatePositiveDistribution(rng, n);

      const gmA = geometricMean(a);
      expect(gmA).toBeGreaterThanOrEqual(Math.min(...a) - 1e-10);
      expect(gmA).toBeLessThanOrEqual(Math.max(...a) + 1e-10);
      expect(geometricMean(shuffle(a, rng))).toBeCloseTo(gmA, 10);

      // Fleming & Wallace theorem: geomean(A/C) / geomean(B/C) === geomean(A/B)
      const ac = geometricMeanSpeedup(c, a, "higher-is-better");
      const bc = geometricMeanSpeedup(c, b, "higher-is-better");
      const ab = geometricMeanSpeedup(b, a, "higher-is-better");
      expect(ac / bc).toBeCloseTo(ab, 9);

      // Reciprocal symmetry between lower-is-better and higher-is-better
      const lower = geometricMeanSpeedup(a, b, "lower-is-better");
      const higher = geometricMeanSpeedup(a, b, "higher-is-better");
      expect(lower * higher).toBeCloseTo(1, 10);
    }
  });

  test("Mann-Whitney U and Cliff's delta satisfy exact symmetry, bounds, and dominance over 150 trials", () => {
    const rng = createSeededRng(0xabcdef01);
    for (let t = 0; t < 150; t++) {
      const n1 = 3 + Math.floor(rng() * 25);
      const n2 = 3 + Math.floor(rng() * 25);
      const x = generatePositiveDistribution(rng, n1);
      const y = generatePositiveDistribution(rng, n2);

      const mxy = mannWhitneyU(x, y);
      const myx = mannWhitneyU(y, x);

      // U1 + U2 = n1 * n2
      expect(mxy.u1 + mxy.u2).toBeCloseTo(n1 * n2, 10);
      // Swap symmetry
      expect(mxy.u1).toBeCloseTo(myx.u2, 10);
      expect(mxy.u2).toBeCloseTo(myx.u1, 10);
      expect(mxy.pValueTwoSided).toBeCloseTo(myx.pValueTwoSided, 10);
      expect(mxy.pValueTwoSided).toBeGreaterThanOrEqual(0);
      expect(mxy.pValueTwoSided).toBeLessThanOrEqual(1);

      // Cliff's delta antisymmetry & bounds
      expect(mxy.cliffsDelta).toBeCloseTo(-myx.cliffsDelta, 12);
      expect(mxy.cliffsDelta).toBeGreaterThanOrEqual(-1);
      expect(mxy.cliffsDelta).toBeLessThanOrEqual(1);

      // Identity: delta(X, X) == 0 and p(X, X) == 1
      const mxx = mannWhitneyU(x, x);
      expect(mxx.cliffsDelta).toBe(0);
      expect(mxx.pValueTwoSided).toBe(1);

      // Strict dominance: shifting Y strictly above max(X) forces Cliff's delta = -1
      const shift = Math.max(...x) + 1;
      const dom = cliffsDelta(x, y.map((v) => v + shift));
      expect(dom.delta).toBe(-1);
      expect(dom.magnitude).toBe("large");
    }
  });

  test("bootstrap CI satisfies ordering, determinism, and constant collapse over 40 trials", () => {
    const rng = createSeededRng(0x12345678);
    let seedSensitiveTrials = 0;
    for (let t = 0; t < 40; t++) {
      const x = generatePositiveDistribution(rng, 12);
      const y = generatePositiveDistribution(rng, 12);
      const seed = Math.floor(rng() * 1_000_000);
      const ci = bootstrapMedianRatioCI(x, y, { resamples: 200, seed });
      // Repeating the seed reproduces the interval exactly.
      expect(bootstrapMedianRatioCI(x, y, { resamples: 200, seed })).toEqual(ci);
      const reseeded = bootstrapMedianRatioCI(x, y, { resamples: 200, seed: seed + 1 });
      if (reseeded.lower !== ci.lower || reseeded.upper !== ci.upper) seedSensitiveTrials++;
      expect(ci.lower).toBeLessThanOrEqual(ci.upper + 1e-12);
      expect(ci.lower).toBeGreaterThan(0);

      // Constant distributions collapse to exact point ratio
      const c1 = 1 + rng() * 100;
      const c2 = 1 + rng() * 100;
      const collapsed = bootstrapMedianRatioCI([c1, c1, c1, c1], [c2, c2, c2, c2], {
        resamples: 50,
        seed,
      });
      expect(collapsed.lower).toBeCloseTo(c1 / c2, 10);
      expect(collapsed.upper).toBeCloseTo(c1 / c2, 10);
    }
    // Guards against a vacuous repeat check on intervals that never depend on the seed.
    expect(seedSensitiveTrials).toBeGreaterThan(0);
  });

  test("methodology validator is fail-closed against any parity or quantile corruption", () => {
    const base = makeValidResult();
    expect(validateBenchmarkResult(base).valid).toBe(true);

    // Non-zero mismatches ALWAYS fail
    for (const mismatches of [1, 2, 10, -1]) {
      const tampered = structuredClone(base);
      (tampered.configs[0]!.parity as { mismatches: number }).mismatches = mismatches;
      const res = validateBenchmarkResult(tampered);
      expect(res.valid).toBe(false);
      expect(res.issues.some((i) => i.rule === "zero_diff_parity")).toBe(true);
    }

    // Any quantile inversion ALWAYS fails
    const inversions: Array<[keyof BenchmarkResultFile["configs"][number]["warm"], number]> = [
      ["minMs", 999],
      ["p50Ms", 1],
      ["p95Ms", 5],
      ["p99Ms", 10],
      ["maxMs", 50],
    ];
    for (const [field, val] of inversions) {
      const tampered = structuredClone(base);
      (tampered.configs[1]!.warm as unknown as Record<string, number>)[field] = val;
      const res = validateBenchmarkResult(tampered);
      expect(res.valid).toBe(false);
      expect(res.issues.some((i) => i.rule === "quantile_monotonicity")).toBe(true);
    }

    // Percentile boundary theorem check on randomized values
    const rng = createSeededRng(777);
    const sample = generatePositiveDistribution(rng, 20);
    expect(percentile(sample, 0)).toBe(Math.min(...sample));
    expect(percentile(sample, 1)).toBe(Math.max(...sample));
  });
});

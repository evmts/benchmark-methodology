import { describe, expect, test } from "bun:test";
import {
  bootstrapMedianRatioCI,
  cliffsDelta,
  compareDistributions,
  detectOutliers,
  geometricMean,
  geometricMeanSpeedup,
  mannWhitneyU,
  percentile,
  summarizeSamples,
} from "../src/stats.ts";

describe("summarizeSamples & percentile", () => {
  test("computes exact R-7 quantiles, IQR, MAD, mean, and stdDev on known samples", () => {
    const samples = [10, 20, 30, 40, 50];
    const s = summarizeSamples(samples);
    expect(s.count).toBe(5);
    expect(s.min).toBe(10);
    expect(s.q1).toBe(20);
    expect(s.p50).toBe(30);
    expect(s.q3).toBe(40);
    expect(s.iqr).toBe(20);
    expect(s.mad).toBe(10);
    expect(s.max).toBe(50);
    expect(s.mean).toBe(30);
    expect(s.stdDev).toBeCloseTo(Math.sqrt(250), 10);
    expect(s.p95).toBeCloseTo(48, 10);
    expect(s.p99).toBeCloseTo(49.6, 10);
  });

  test("keeps representable statistics finite across extreme scales", () => {
    const max = Number.MAX_VALUE;
    for (const value of [max, -max, 1e200, 1e-200]) {
      const constant = summarizeSamples(Array(5).fill(value));
      expect(constant.mean).toBe(value);
      expect(constant.stdDev).toBe(0);
    }
    expect(summarizeSamples([-max, 3e-40, max]).mean).toBe(3e-40 / 3);
    const nearLimit = Array(9).fill(max / 9);
    nearLimit[0] *= 1 - 1e-15;
    const near = summarizeSamples(nearLimit);
    expect(near.mean).toBeGreaterThanOrEqual(near.min);
    expect(near.mean).toBeLessThanOrEqual(near.max);
    expect(Number.isFinite(near.stdDev)).toBe(true);
    const adjacent = summarizeSamples([1, 1 + Number.EPSILON]);
    expect(adjacent.stdDev / Number.EPSILON).toBeCloseTo(Math.SQRT1_2, 14);
    for (const scale of [max, 1e200, 1e-200]) {
      const pair = summarizeSamples([0, scale]);
      expect(pair.mean).toBe(scale / 2);
      expect(pair.stdDev / scale).toBeCloseTo(Math.SQRT1_2, 14);
      expect(pair.cv).toBeCloseTo(Math.SQRT2, 14);
      const symmetric = summarizeSamples([-scale, -scale, 0, scale, scale]);
      expect(symmetric.mean).toBe(0);
      expect(symmetric.stdDev).toBe(scale);
    }
  });

  test("handles single-element and constant distributions cleanly", () => {
    const single = summarizeSamples([42]);
    expect(single.min).toBe(42);
    expect(single.p50).toBe(42);
    expect(single.p99).toBe(42);
    expect(single.max).toBe(42);
    expect(single.stdDev).toBe(0);
    expect(single.iqr).toBe(0);
    expect(single.mad).toBe(0);

    const zero = summarizeSamples([0, 0, 0]);
    expect(zero.cv).toBe(0);
  });

  test("rejects empty arrays, NaN, Infinity, and out-of-range quantiles", () => {
    expect(() => summarizeSamples([])).toThrow(RangeError);
    expect(() => summarizeSamples([1, Number.NaN, 3])).toThrow(RangeError);
    expect(() => summarizeSamples([1, Number.POSITIVE_INFINITY])).toThrow(RangeError);
    expect(() => percentile([1, 2, 3], -0.01)).toThrow(RangeError);
    expect(() => percentile([1, 2, 3], 1.01)).toThrow(RangeError);
  });
});

describe("detectOutliers", () => {
  test("flags extreme right-tail latency spike without dropping it", () => {
    const latenciesMs = [12, 13, 12.5, 11.8, 12.2, 12.9, 13.1, 12.4, 95.0];
    const report = detectOutliers(latenciesMs);
    expect(report.outliers.length).toBe(1);
    expect(report.outliers[0]?.index).toBe(8);
    expect(report.outliers[0]?.value).toBe(95.0);
    expect(report.outliers[0]?.reason).toBe("tukey_high");
    expect(report.outlierRate).toBeCloseTo(1 / 9, 10);
  });

  test("flags low outlier via Tukey fence", () => {
    const samples = [1.0, 100, 101, 102, 103, 104, 102, 101];
    const report = detectOutliers(samples);
    expect(report.outliers.some((o) => o.index === 0 && o.reason === "tukey_low")).toBe(true);
  });

  test("reports zero outliers on tightly clustered samples", () => {
    const samples = [10, 10.1, 9.9, 10.2, 9.8, 10.0, 10.05];
    const report = detectOutliers(samples);
    expect(report.outliers).toEqual([]);
    expect(report.outlierRate).toBe(0);
  });

  test("discloses spikes when most samples tie and IQR and MAD are both zero", () => {
    const tied = [10, 10, 10, 10, 10, 10, 10, 10];
    const high = detectOutliers([...tied, 1000]);
    expect(high.outliers).toEqual([{ index: 8, value: 1000, reason: "tukey_high", score: Number.MAX_VALUE }]);
    expect(high.outlierRate).toBeCloseTo(1 / 9, 10);

    const low = detectOutliers([1, ...tied]);
    expect(low.outliers).toEqual([{ index: 0, value: 1, reason: "tukey_low", score: Number.MAX_VALUE }]);

    const both = detectOutliers([1, ...tied, 1000]);
    expect(both.outliers.map((entry) => entry.index)).toEqual([0, 9]);
    expect(detectOutliers(tied).outliers).toEqual([]);
  });
});

describe("geometricMean & geometricMeanSpeedup", () => {
  test("computes exact geometric mean and avoids overflow on large products", () => {
    expect(geometricMean([1, 4])).toBeCloseTo(2, 12);
    const large = geometricMean([1e150, 1e150, 1e150]);
    expect(Number.isFinite(large)).toBe(true);
    expect(Math.abs(large - 1e150) / 1e150).toBeLessThan(1e-12);
  });

  test("preserves baseline independence across paired workloads", () => {
    const geth = [100, 50, 200];
    const reth = [50, 50, 100];
    const guillotine = [25, 25, 50];

    const rethVsGeth = geometricMeanSpeedup(geth, reth, "lower-is-better");
    const guillotineVsGeth = geometricMeanSpeedup(geth, guillotine, "lower-is-better");
    const guillotineVsReth = geometricMeanSpeedup(reth, guillotine, "lower-is-better");

    expect(guillotineVsGeth / rethVsGeth).toBeCloseTo(guillotineVsReth, 12);
    expect(guillotineVsReth).toBeCloseTo(2.0, 12);
  });

  test("supports higher-is-better throughput (MGas/s)", () => {
    const baselineMgas = [100, 120, 80];
    const candidateMgas = [200, 240, 160];
    expect(geometricMeanSpeedup(baselineMgas, candidateMgas, "higher-is-better")).toBeCloseTo(2.0, 12);
  });

  test("rejects non-positive values and mismatched lengths", () => {
    expect(() => geometricMean([1, 0, 2])).toThrow(RangeError);
    expect(() => geometricMean([-1, 2])).toThrow(RangeError);
    expect(() => geometricMeanSpeedup([1, 2], [1])).toThrow(RangeError);
  });
});

describe("mannWhitneyU, cliffsDelta, and compareDistributions", () => {
  test("detects clear latency speedup with significant p-value and large Cliff's delta", () => {
    const baseline = [100, 102, 98, 105, 101, 99, 103, 104, 97, 106];
    const candidate = [52, 50, 53, 49, 51, 54, 48, 52, 50, 51];

    const res = compareDistributions(baseline, candidate, {
      direction: "lower-is-better",
      seed: 1337,
    });
    expect(res.verdict).toBe("faster");
    expect(res.speedupRatio).toBeCloseTo(101.5 / 51, 3);
    expect(res.mannWhitney.pValueTwoSided).toBeLessThan(0.001);
    expect(res.mannWhitney.cliffsDelta).toBe(1);
    expect(res.mannWhitney.effectMagnitude).toBe("large");
    expect(res.ratioCi.lower).toBeGreaterThan(1.8);
    expect(res.ratioCi.upper).toBeLessThan(2.2);
  });

  test("compareDistributions recognizes a significant higher-is-better throughput gain", () => {
    const baseline = [100, 102, 98, 105, 101, 99, 103, 104, 97, 106];
    const candidate = baseline.map((value) => value * 2);
    const res = compareDistributions(baseline, candidate, {
      direction: "higher-is-better",
      seed: 1337,
      minPracticalPercent: 0,
    });
    expect(res.speedupRatio).toBeCloseTo(2, 12);
    expect(res.verdict).toBe("faster");
    expect(res.ratioCi.lower).toBeGreaterThan(1);
  });

  test("rejects invalid comparison gates before reporting a verdict", () => {
    const a = [1, 2, 3];
    const b = [4, 5, 6];
    for (const alpha of [-0.1, 2, NaN, Infinity, -Infinity]) {
      expect(() => compareDistributions(a, b, { alpha })).toThrow(/alpha/);
    }
    for (const minPracticalPercent of [-1, NaN, Infinity, -Infinity]) {
      expect(() => compareDistributions(a, b, { minPracticalPercent })).toThrow(/minPracticalPercent/);
    }
  });

  test("rejects NaN confidence instead of returning an unusable interval", () => {
    expect(() => bootstrapMedianRatioCI([1, 2], [3, 4], { confidenceLevel: NaN })).toThrow(/confidenceLevel/);
  });

  test("detects clear latency regression as slower", () => {
    const baseline = [40, 41, 39, 42, 40, 41, 39, 40, 42, 41];
    const candidate = [65, 68, 66, 64, 67, 65, 69, 66, 67, 65];
    const res = compareDistributions(baseline, candidate, {
      direction: "lower-is-better",
      seed: 7,
    });
    expect(res.verdict).toBe("slower");
    expect(res.speedupRatio).toBeLessThan(0.7);
    expect(res.ratioCi.upper).toBeLessThan(1.0);
  });

  test("classifies noisy overlapping samples as no_significant_change", () => {
    const a = [100, 102, 99, 101, 100.5, 99.5, 101.5, 98.5, 100.2, 99.8];
    const b = [100.1, 101.8, 99.2, 100.9, 100.4, 99.6, 101.2, 98.9, 100.0, 99.9];
    const res = compareDistributions(a, b, { direction: "lower-is-better", seed: 42 });
    expect(res.verdict).toBe("no_significant_change");
    expect(res.mannWhitney.pValueTwoSided).toBeGreaterThan(0.5);
  });

  test("handles heavy ties in Mann-Whitney U without NaN", () => {
    const x = [10, 10, 10, 10, 10];
    const y = [10, 10, 10, 10, 10];
    const mw = mannWhitneyU(x, y);
    expect(mw.u1).toBe(12.5);
    expect(mw.u2).toBe(12.5);
    expect(mw.pValueTwoSided).toBe(1);
    expect(mw.cliffsDelta).toBe(0);
    expect(mw.effectMagnitude).toBe("negligible");
  });

  test("bootstrapMedianRatioCI is deterministic for identical seeds", () => {
    const a = [10, 11, 12, 13, 14, 15, 25];
    const b = [7, 8, 7.5, 8.2, 7.9, 8.1, 12];
    const ci1 = bootstrapMedianRatioCI(a, b, { seed: 999, resamples: 500 });
    const ci2 = bootstrapMedianRatioCI(a, b, { seed: 999, resamples: 500 });
    expect(ci1).toEqual(ci2);
    expect(ci1.lower).toBeLessThanOrEqual(ci1.upper);
  });

  test("keeps a small positive p-value for fully separated samples and exactly 1 at z = 0", () => {
    const low = Array.from({ length: 50 }, (_, i) => i + 1);
    const high = low.map((value) => value + 100);
    for (const mw of [mannWhitneyU(low, high), mannWhitneyU(high, low)]) {
      expect(Math.abs(mw.zScore)).toBeCloseTo(1249.5 / Math.sqrt((2500 / 12) * 101), 10);
      expect(mw.pValueTwoSided).toBeGreaterThan(0);
      expect(mw.pValueTwoSided).toBeLessThan(1e-15);
      // The exact normal tail is about 7.07e-18; the approximation is within 5% here.
      expect(mw.pValueTwoSided / 7.07e-18).toBeCloseTo(1, 1);
    }

    const same = mannWhitneyU([1, 2, 3], [1, 2, 3]);
    expect(Math.abs(same.zScore)).toBe(0);
    expect(same.pValueTwoSided).toBe(1);
  });

  test("cliffsDelta boundary values", () => {
    expect(cliffsDelta([1, 2, 3], [4, 5, 6]).delta).toBe(-1);
    expect(cliffsDelta([4, 5, 6], [1, 2, 3]).delta).toBe(1);
  });
});

test("interpolates across both finite Number extremes", () => {
  expect(percentile([-Number.MAX_VALUE, Number.MAX_VALUE], 0.5)).toBe(0);
});

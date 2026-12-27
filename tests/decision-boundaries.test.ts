import { describe, expect, test } from "bun:test";
import {
  bootstrapMedianRatioCI, cliffsDelta, compareDistributions, createSeededRng,
  detectOutliers, geometricMean, geometricMeanSpeedup, mannWhitneyU,
  percentileFromSorted, sortedAsc, summarizeSamples,
} from "../src/stats.ts";

const repeated = (n: number, value: number) => Array.from({ length: n }, () => value);
const base = repeated(12, 100);
const candidate = repeated(12, 80);
const options = { seed: 19, resamples: 100 };

describe("sample preparation and summaries", () => {
  test("sorting uses numeric order and returns an independent buffer", () => {
    const input = Object.freeze([10, 2, -1, 2]);
    const output = sortedAsc(input);
    expect(output).toEqual([-1, 2, 2, 10]);
    output.pop();
    expect(input).toEqual([10, 2, -1, 2]);
  });

  test("a missing observation is reported at the original index before sorting", () => {
    const sample = new Array<number>(3);
    sample[0] = 3;
    sample[2] = 1;
    expect(() => sortedAsc(sample)).toThrow(/samples\[1\].*undefined/);
  });

  test("the sorted quantile API validates q before returning a singleton", () => {
    expect(() => percentileFromSorted([42], NaN)).toThrow(/quantile/);
  });

  test("a pre-sorted empty distribution cannot supply a percentile", () => {
    expect(() => percentileFromSorted([], 0.5)).toThrow(/empty/);
  });

  test("uneven gaps interpolate between adjacent observations rather than the extremes", () => {
    expect(percentileFromSorted([1, 2, 10, 100], 0.375)).toBe(3);
  });

  test("an even sample takes the median of absolute deviations from its interpolated center", () => {
    const summary = summarizeSamples([20, 5, 1, 7]);
    expect(summary.p50).toBe(6);
    expect(summary.mad).toBe(3);
  });

  test("zero mean defines a zero coefficient even for nonconstant data", () => {
    const summary = summarizeSamples([-2, 0, 2]);
    expect(summary.stdDev).toBe(2);
    expect(summary.cv).toBe(0);
  });

  test("a negative mean still yields a nonnegative relative dispersion", () => {
    expect(summarizeSamples([-3, -2, -1]).cv).toBe(0.5);
  });

  test("compensated summation preserves a small residual when ordinary addition loses it", () => {
    expect(summarizeSamples([1e16, 1, -1e16]).mean).toBe(1 / 3);
  });
});

describe("outlier disclosure", () => {
  test("a point exactly on the upper fence stays in the sample", () => {
    const report = detectOutliers([0, 1, 2, 3, 6]);
    expect(report.upperFence).toBe(6);
    expect(report.outliers).toEqual([]);
  });

  test("a tightened fence reports distance from the quartile in IQR units", () => {
    const report = detectOutliers([0, 1, 2, 3, 6], { tukeyK: 1 });
    expect(report.outliers).toEqual([{ index: 4, value: 6, reason: "tukey_high", score: 1.5 }]);
  });

  test("both tails are reported in observation order with original sample count as denominator", () => {
    const report = detectOutliers([100, 2, 3, 4, -100, 5, 6, 7, 8]);
    expect(report.outliers.map(({ index, reason }) => [index, reason])).toEqual([[0, "tukey_high"], [4, "tukey_low"]]);
    expect(report.outlierRate).toBe(2 / 9);
  });

  test("a wide Tukey fence can expose a MAD-only finding", () => {
    const report = detectOutliers([1, 2, 3, 4, 10], { tukeyK: 10 });
    expect(report.outliers).toEqual([{ index: 4, value: 10, reason: "mad_extreme", score: 0.67448975 * 7 }]);
  });

  test("equality to the modified Z cutoff is insufficient for a finding", () => {
    const report = detectOutliers([1, 2, 3], { madThreshold: 0.67448975 });
    expect(report.outliers).toEqual([]);
  });

  test("a Tukey finding takes priority over a simultaneous modified Z finding", () => {
    const report = detectOutliers([1, 2, 3, 4, 100], { madThreshold: 2 });
    expect(report.outliers.map(entry => entry.reason)).toEqual(["tukey_high"]);
  });

  test("zero MAD with nonzero IQR does not invent a Z score", () => {
    const report = detectOutliers([0, 0, 1, 1, 1], { madThreshold: 0.01 });
    expect(report.mad).toBe(0);
    expect(report.outliers).toEqual([]);
  });

  test("a zero-width Tukey multiplier is rejected before it can flag quartile tails", () => {
    expect(() => detectOutliers([1, 2], { tukeyK: 0 })).toThrow(/tukeyK/);
  });

  test("a nonfinite modified Z threshold cannot silently disable disclosure", () => {
    expect(() => detectOutliers([1, 2], { madThreshold: Infinity })).toThrow(/madThreshold/);
  });
});

describe("cross-workload and rank comparisons", () => {
  test("geometric aggregation survives an intermediate product that would underflow", () => {
    expect(geometricMean([1e-250, 1e-250, 1e250, 1e250])).toBeCloseTo(1, 12);
  });

  test("opposite workload speedups cancel despite unequal absolute runtimes", () => {
    expect(geometricMeanSpeedup([800, 1], [200, 4])).toBeCloseTo(1, 12);
  });

  test("a malformed pair identifies the offending workload index", () => {
    expect(() => geometricMeanSpeedup([3, 2], [4, Infinity])).toThrow(/index 1/);
  });

  test("ties stay in the denominator of Cliff's delta", () => {
    expect(cliffsDelta([1, 2, 2], [2, 2]).delta).toBe(-1 / 3);
  });

  test("Romano effect cutoffs are inclusive at the lower end of each non-negligible category", () => {
    const magnitude = (wins: number) => cliffsDelta([1], [...repeated(wins, 0), ...repeated(1000 - wins, 1)]).magnitude;
    expect([146, 147, 330, 474].map(magnitude)).toEqual(["negligible", "small", "medium", "large"]);
  });

  test("negative dominance is classified using its absolute magnitude", () => {
    expect(cliffsDelta([0], [0, 0, 0, 0, 1])).toEqual({ delta: -0.2, magnitude: "small" });
  });

  test("a half-unit deviation disappears after continuity correction", () => {
    const result = mannWhitneyU([2], [1]);
    expect(result.u1).toBe(1);
    expect(result.zScore).toBe(0);
    expect(result.pValueTwoSided).toBe(1);
  });

  test("mid-ranks and tie-corrected variance agree for two tied groups", () => {
    const result = mannWhitneyU([1, 1], [2, 2]);
    // U = 0, E(U) = 2, Var(U) = 4/12 * (5 - (6+6)/12).
    expect(result.zScore).toBeCloseTo(-1.5 / Math.sqrt(4 / 3), 12);
    expect(result.pValueTwoSided).toBeCloseTo(0.19393, 4);
  });

  test("unequal group sizes give half credit for a cross-group tie", () => {
    const result = mannWhitneyU([1, 4], [2, 3, 4]);
    expect([result.u1, result.u2, result.uMin]).toEqual([2.5, 3.5, 2.5]);
  });

  test("two independent seeded streams do not advance each other", () => {
    const a = createSeededRng(7);
    const b = createSeededRng(7);
    const expected = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(expected);
    expect(new Set(expected).size).toBe(3);
  });
});

describe("bootstrap and classification gates", () => {
  test("the estimate is a ratio of medians even for samples of unequal lengths", () => {
    const ci = bootstrapMedianRatioCI([1, 9, 11, 100], [1, 2, 100], options);
    expect(ci.estimate).toBe(5);
  });

  test("the minimum resample count and a zero seed survive reporting", () => {
    const ci = bootstrapMedianRatioCI([6], [3], { seed: 0, resamples: 10, confidenceLevel: 0.8 });
    expect(ci).toEqual({ lower: 2, estimate: 2, upper: 2, seed: 0, resamples: 10, confidenceLevel: 0.8 });
  });

  test("fractional resample budgets are rejected instead of being rounded", () => {
    expect(() => bootstrapMedianRatioCI([1], [2], { resamples: 10.5 })).toThrow(/resamples/);
  });

  test("a candidate with a zero observation cannot produce a ratio even if its median is positive", () => {
    expect(() => bootstrapMedianRatioCI([1], [0, 1, 2], options)).toThrow(/positive candidate/);
  });

  test("a nonfinite baseline value identifies its group and original index", () => {
    expect(() => bootstrapMedianRatioCI([1, NaN], [2], options)).toThrow(/baseline\[1\]/);
  });

  test("equality with the observed p-value fails the strict significance gate", () => {
    const alpha = mannWhitneyU(base, candidate).pValueTwoSided;
    expect(compareDistributions(base, candidate, { ...options, alpha }).verdict).toBe("no_significant_change");
  });

  test("the exact practical-change threshold qualifies a significant improvement", () => {
    expect(compareDistributions(base, candidate, { ...options, minPracticalPercent: 25 }).verdict).toBe("faster");
  });

  test("a significant but operationally negligible gain is not promoted", () => {
    const result = compareDistributions(base, repeated(12, 99), options);
    expect(result.mannWhitney.pValueTwoSided).toBeLessThan(0.05);
    expect(result.ratioCi.lower).toBeGreaterThan(1);
    expect(result.verdict).toBe("no_significant_change");
  });

  test("disabling the practical threshold allows a small but reliable change", () => {
    expect(compareDistributions(base, repeated(12, 99), { ...options, minPracticalPercent: 0 }).verdict).toBe("faster");
  });

  test("a confidence interval touching one blocks a verdict despite significant rank separation", () => {
    const mixed = [...repeated(8, 80), ...repeated(4, 100)];
    const result = compareDistributions(base, mixed, { seed: 19, resamples: 500 });
    expect(result.mannWhitney.pValueTwoSided).toBeLessThan(0.05);
    expect(result.ratioCi.lower).toBe(1);
    expect(result.verdict).toBe("no_significant_change");
  });

  test("throughput regression keeps raw ranks in baseline order and reports a signed loss", () => {
    const result = compareDistributions(base, candidate, { ...options, direction: "higher-is-better" });
    expect(result.mannWhitney.cliffsDelta).toBe(1);
    expect(result.percentChange).toBeCloseTo(-20, 12);
    expect(result.ratioCi.estimate).toBe(result.speedupRatio);
    expect(result.verdict).toBe("slower");
  });

  test("changing the decision alpha does not silently redefine interval confidence", () => {
    const result = compareDistributions(base, candidate, { ...options, alpha: 0.01 });
    expect(result.ratioCi.confidenceLevel).toBe(0.95);
    expect(result.ratioCi.seed).toBe(options.seed);
    expect(result.ratioCi.resamples).toBe(options.resamples);
  });
});

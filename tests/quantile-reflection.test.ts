import { expect, test } from "bun:test";
import { detectOutliers, percentile, summarizeSamples } from "../src/stats.ts";

const alphabet = [-4, 0, 3, 11];
const reflect = (x: number) => 7 - 3 * x;

function* samples(length: number): Generator<number[]> {
  if (length === 0) {
    yield [];
    return;
  }
  for (const prefix of samples(length - 1)) {
    for (const value of alphabet) yield [...prefix, value];
  }
}

// Build the entire piecewise-linear curve in eighths of a rank. Reading every
// (n - 1)th point gives q = 0/8, ..., 8/8 without computing floor/ceil ranks.
// Small integer numerators and a power-of-two denominator make every value exact.
function eighths(xs: number[]): number[] {
  const ordered = alphabet.flatMap(value => xs.filter(x => x === value));
  const curve = [ordered[0]!];
  for (let i = 1; i < ordered.length; i++) {
    for (let step = 1; step <= 8; step++) {
      curve.push(((8 - step) * ordered[i - 1]! + step * ordered[i]!) / 8);
    }
  }
  return Array.from({ length: 9 }, (_, k) => curve[k * (xs.length - 1)]!);
}

test("decreasing affine maps exchange Type-7 quantiles and Tukey tails and scale IQR by magnitude", () => {
  let checked = 0;
  for (let length = 1; length <= 6; length++) {
    for (const xs of samples(length)) {
      const expected = eighths(xs);
      const ys = xs.map(reflect);
      const label = JSON.stringify(xs);
      expect(expected.map((_, k) => percentile(xs, k / 8)), label).toEqual(expected);
      expect(expected.map((_, k) => percentile(ys, k / 8)), label).toEqual(expected.map(reflect).reverse());
      const width = expected[6]! - expected[2]!;
      const { q1, p50, q3, iqr } = summarizeSamples(ys);
      expect([q1, p50, q3, iqr], label).toEqual([
        reflect(expected[6]!), reflect(expected[4]!), reflect(expected[2]!), 3 * width,
      ]);

      const lower = expected[2]! - 1.5 * width;
      const upper = expected[6]! + 1.5 * width;
      const report = detectOutliers(ys);
      expect([report.lowerFence, report.upperFence], label).toEqual([reflect(upper), reflect(lower)]);
      const tails: [number, "tukey_low" | "tukey_high"][] = [];
      for (const [index, x] of xs.entries()) {
        if (x < lower) tails.push([index, "tukey_high"]);
        if (x > upper) tails.push([index, "tukey_low"]);
      }
      const tukey = report.outliers.filter(entry => entry.reason !== "mad_extreme");
      expect(tukey.map(({ index, reason }) => [index, reason]), label).toEqual(tails);
      checked++;
    }
  }
  expect(checked).toBe(5460);
});

test("asymmetric quartiles survive a reflection whose endpoint difference overflows", () => {
  const unit = 2 ** 1021;
  const xs = [-3 * unit, 3 * unit];
  const ys = xs.map(x => unit - 2 * x);
  // Both endpoints (-5 and 7 units) are finite, but their 12-unit span is not.
  const { q1, p50, q3, iqr } = summarizeSamples(ys);
  expect([q1, p50, q3, iqr]).toEqual([-2 * unit, unit, 4 * unit, 6 * unit]);
  expect(percentile(ys, 1 / 8)).toBe(unit - 2 * percentile(xs, 7 / 8));
});

test("a reflected minimum stops contributing to p95 after 20 samples and p99 after 100", () => {
  // After reflection the sole maximum is 7 and every other observation is -293.
  for (const [metric, cutoff] of [["p95", 20], ["p99", 100]] as const) {
    for (const n of [cutoff - 1, cutoff, cutoff + 1, cutoff + 2]) {
      const xs = [0, ...Array<number>(n - 1).fill(100)];
      const tail = summarizeSamples(xs.map(reflect))[metric];
      const weight = Math.max(0, cutoff + 1 - n) / cutoff;
      expect(tail).toBeCloseTo(-293 + 300 * weight, 10);
    }
  }
});

test("reflection swaps Tukey tails while a point on the fence remains eligible for MAD", () => {
  const xs = [20, 1, 2, 3, 4, 5, 6, -5, -10];
  const original = detectOutliers(xs, { madThreshold: 2 });
  const reflected = detectOutliers(xs.map(reflect), { madThreshold: 2 });
  expect(original.lowerFence).toBe(xs[7]!);
  expect(reflected.upperFence).toBe(reflect(xs[7]!));
  expect(reflected.lowerFence).toBe(reflect(original.upperFence));
  expect(reflected.mad).toBe(3 * original.mad);
  expect(original.outliers.map(({ index, reason }) => [index, reason])).toEqual([
    [0, "tukey_high"], [7, "mad_extreme"], [8, "tukey_low"],
  ]);
  expect(reflected.outliers.map(({ index, reason }) => [index, reason])).toEqual([
    [0, "tukey_low"], [7, "mad_extreme"], [8, "tukey_high"],
  ]);
  for (const [i, entry] of reflected.outliers.entries()) {
    expect(entry.value).toBe(reflect(original.outliers[i]!.value));
    expect(entry.score).toBeCloseTo(original.outliers[i]!.score, 14);
  }
});

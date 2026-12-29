/**
 * Statistical analysis, outlier detection, and non-parametric significance testing
 * for rigorous systems & Ethereum execution client benchmarking.
 *
 * Design principles (per METHODOLOGY.md & SKILL.md):
 * - Latency distributions are right-skewed and multi-modal; prefer quantiles
 *   (p50/p95/p99), IQR, MAD, Mann-Whitney U, Cliff's delta, and bootstrap CIs
 *   over Gaussian mean/t-test assumptions.
 * - Cross-workload speedup aggregation MUST use the geometric mean (Fleming &
 *   Wallace, 1986) so rankings are invariant to the choice of reference baseline.
 * - Outliers are detected and disclosed (Tukey fences + Iglewicz-Hoaglin MAD
 *   modified Z-score), NEVER silently discarded.
 */

export interface LatencySummary {
  readonly count: number;
  readonly min: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
  readonly mean: number;
  readonly stdDev: number;
  readonly q1: number;
  readonly q3: number;
  readonly iqr: number;
  readonly mad: number;
  /** Coefficient of variation (stdDev / mean), 0 when mean === 0. */
  readonly cv: number;
}

export interface OutlierEntry {
  readonly index: number;
  readonly value: number;
  readonly reason: "tukey_low" | "tukey_high" | "mad_extreme";
  /** Tukey distances are in IQR units. With zero IQR, off-fence distances saturate at Number.MAX_VALUE. */
  readonly score: number;
}

export interface OutlierReport {
  readonly method: "tukey_and_mad";
  readonly lowerFence: number;
  readonly upperFence: number;
  readonly median: number;
  readonly mad: number;
  readonly outliers: readonly OutlierEntry[];
  readonly outlierRate: number;
}

export interface MannWhitneyResult {
  readonly u1: number;
  readonly u2: number;
  readonly uMin: number;
  readonly zScore: number;
  readonly pValueTwoSided: number;
  /** Cliff's delta in [-1, 1]: P(X > Y) - P(X < Y). */
  readonly cliffsDelta: number;
  readonly effectMagnitude: "negligible" | "small" | "medium" | "large";
}

export interface BootstrapConfidenceInterval {
  readonly estimate: number;
  readonly lower: number;
  readonly upper: number;
  readonly confidenceLevel: number;
  readonly resamples: number;
  readonly seed: number;
}

export interface ComparisonVerdict {
  readonly baselineMedian: number;
  readonly candidateMedian: number;
  /** For "lower-is-better" (latency): baseline / candidate (>1 means faster). For "higher-is-better" (MGas/s): candidate / baseline (>1 means faster). */
  readonly speedupRatio: number;
  readonly percentChange: number;
  readonly mannWhitney: MannWhitneyResult;
  readonly ratioCi: BootstrapConfidenceInterval;
  readonly verdict: "faster" | "slower" | "no_significant_change";
}

export type MetricDirection = "lower-is-better" | "higher-is-better";

function assertFiniteSamples(samples: readonly number[], name = "samples"): void {
  if (samples.length === 0) {
    throw new RangeError(`${name} must contain at least one finite number`);
  }
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (v === undefined || !Number.isFinite(v)) {
      throw new RangeError(`${name}[${i}] must be a finite number (got ${String(v)})`);
    }
  }
}

export function sortedAsc(samples: readonly number[]): number[] {
  assertFiniteSamples(samples);
  return [...samples].sort((a, b) => a - b);
}

/**
 * Computes quantile q in [0, 1] using Type 7 linear interpolation (R / NumPy default).
 */
export function percentileFromSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) {
    throw new RangeError("sorted array must not be empty");
  }
  if (!Number.isFinite(q) || q < 0 || q > 1) {
    throw new RangeError(`quantile q must be in [0, 1], got ${q}`);
  }
  if (sorted.length === 1) {
    return sorted[0]!;
  }
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const loVal = sorted[lo]!;
  const hiVal = sorted[hi]!;
  if (lo === hi) {
    return loVal;
  }
  const weight = pos - lo;
  const span = hiVal - loVal;
  // Opposite finite extremes can overflow the subtraction.
  return Number.isFinite(span)
    ? loVal + weight * span
    : (1 - weight) * loVal + weight * hiVal;
}

export function percentile(samples: readonly number[], q: number): number {
  return percentileFromSorted(sortedAsc(samples), q);
}

/**
 * Computes full non-parametric and parametric summary statistics for a sample set.
 */
export function summarizeSamples(samples: readonly number[]): LatencySummary {
  const sorted = sortedAsc(samples);
  const n = sorted.length;
  // A power of two shifts the exponent without rounding the significand.
  // Keep both the sum and squared deviations in range until the final step.
  const largest = Math.max(Math.abs(sorted[0]!), Math.abs(sorted[n - 1]!));
  const scale = largest === 0 ? 1 : 2 ** Math.min(1023, Math.floor(Math.log2(largest)));
  // Reserve one extra bit for rounding in long sums. Avoid shrinking small
  // residuals all the way to the scale of a much larger cancelling pair.
  const divisor = largest > Number.MAX_VALUE / (2 * n) ? 2 ** (1 + Math.ceil(Math.log2(n))) : 1;
  let sum = 0;
  let correction = 0;
  for (const v of sorted) {
    const x = v / divisor;
    const next = sum + x;
    correction += Math.abs(sum) >= Math.abs(x) ? (sum - next) + x : (x - next) + sum;
    sum = next;
  }
  const estimate = ((sum + correction) / n) * divisor;
  const mean = Math.min(sorted[n - 1]!, Math.max(sorted[0]!, estimate));
  const center = mean / scale;

  let sqDiffSum = 0;
  let residual = 0;
  for (const v of sorted) {
    const d = v / scale - center;
    sqDiffSum += d * d;
    residual += d;
  }
  // Correct for rounding of the center, especially for adjacent floats.
  const corrected = Math.max(0, sqDiffSum - residual * residual / n);
  const stdDev = n > 1 ? Math.sqrt(corrected / (n - 1)) * scale : 0;

  const q1 = percentileFromSorted(sorted, 0.25);
  const p50 = percentileFromSorted(sorted, 0.5);
  const q3 = percentileFromSorted(sorted, 0.75);
  const p95 = percentileFromSorted(sorted, 0.95);
  const p99 = percentileFromSorted(sorted, 0.99);
  const iqr = q3 - q1;

  const absDevs = sorted.map((v) => Math.abs(v - p50)).sort((a, b) => a - b);
  const mad = percentileFromSorted(absDevs, 0.5);

  return {
    count: n,
    min: sorted[0]!,
    p50,
    p95,
    p99,
    max: sorted[n - 1]!,
    mean,
    stdDev,
    q1,
    q3,
    iqr,
    mad,
    cv: mean === 0 ? 0 : stdDev / Math.abs(mean),
  };
}

/**
 * Detects outliers using BOTH Tukey fences (k=1.5 IQR) and Iglewicz-Hoaglin
 * modified Z-scores (|0.6745 * (x - median) / MAD| > 3.5) for transparent disclosure.
 */
export function detectOutliers(
  samples: readonly number[],
  options: { tukeyK?: number; madThreshold?: number } = {},
): OutlierReport {
  const tukeyK = options.tukeyK ?? 1.5;
  const madThreshold = options.madThreshold ?? 3.5;
  if (!Number.isFinite(tukeyK) || tukeyK <= 0) {
    throw new RangeError(`tukeyK must be > 0, got ${tukeyK}`);
  }
  if (!Number.isFinite(madThreshold) || madThreshold <= 0) {
    throw new RangeError(`madThreshold must be > 0, got ${madThreshold}`);
  }

  const summary = summarizeSamples(samples);
  const lowerFence = summary.q1 - tukeyK * summary.iqr;
  const upperFence = summary.q3 + tukeyK * summary.iqr;

  const outliers: OutlierEntry[] = [];
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]!;
    if (v < lowerFence) {
      outliers.push({
        index: i,
        value: v,
        reason: "tukey_low",
        score: summary.iqr === 0 ? Number.MAX_VALUE : (summary.q1 - v) / summary.iqr,
      });
      continue;
    }
    if (v > upperFence) {
      outliers.push({
        index: i,
        value: v,
        reason: "tukey_high",
        score: summary.iqr === 0 ? Number.MAX_VALUE : (v - summary.q3) / summary.iqr,
      });
      continue;
    }
    if (summary.mad > 0) {
      const modZ = (0.67448975 * Math.abs(v - summary.p50)) / summary.mad;
      if (modZ > madThreshold) {
        outliers.push({
          index: i,
          value: v,
          reason: "mad_extreme",
          score: modZ,
        });
      }
    }
  }

  return {
    method: "tukey_and_mad",
    lowerFence,
    upperFence,
    median: summary.p50,
    mad: summary.mad,
    outliers,
    outlierRate: outliers.length / samples.length,
  };
}

/**
 * Computes the geometric mean of strictly positive finite values using log-sum
 * to prevent floating-point overflow/underflow on large suites.
 */
export function geometricMean(values: readonly number[]): number {
  assertFiniteSamples(values, "values");
  let logSum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v <= 0) {
      throw new RangeError(`geometricMean requires strictly positive values; values[${i}] = ${v}`);
    }
    logSum += Math.log(v);
  }
  return Math.exp(logSum / values.length);
}

/**
 * Computes normalized geometric-mean speedup of candidate over baseline across
 * paired workloads. Guarantees baseline-independence: geomean(A/C) / geomean(B/C) = geomean(A/B).
 */
export function geometricMeanSpeedup(
  baseline: readonly number[],
  candidate: readonly number[],
  direction: MetricDirection = "lower-is-better",
): number {
  if (baseline.length !== candidate.length || baseline.length === 0) {
    throw new RangeError("baseline and candidate must be non-empty arrays of equal length");
  }
  const ratios: number[] = [];
  for (let i = 0; i < baseline.length; i++) {
    const b = baseline[i]!;
    const c = candidate[i]!;
    if (!Number.isFinite(b) || !Number.isFinite(c) || b <= 0 || c <= 0) {
      throw new RangeError(`paired workload values at index ${i} must be strictly positive finite numbers`);
    }
    ratios.push(direction === "lower-is-better" ? b / c : c / b);
  }
  return geometricMean(ratios);
}

/**
 * Abramowitz & Stegun 7.1.26 approximation for erfc(x) = 1 - erf(x) with x >= 0,
 * max absolute error < 1.5e-7. Returning the tail directly keeps small values that
 * computing 1 - erf(x) would round to zero.
 */
function erfc(x: number): number {
  if (x === 0) return 1;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t);
  return poly * Math.exp(-x * x);
}

function normalTwoSidedPValue(z: number): number {
  return Math.min(1, erfc(Math.abs(z) / Math.SQRT2));
}

/**
 * Computes Cliff's delta in [-1, 1]: P(x > y) - P(x < y), plus Romano et al. (2006)
 * magnitude thresholds (|d| < 0.147 negligible, < 0.33 small, < 0.474 medium, >= 0.474 large).
 */
export function cliffsDelta(
  x: readonly number[],
  y: readonly number[],
): { delta: number; magnitude: "negligible" | "small" | "medium" | "large" } {
  assertFiniteSamples(x, "x");
  assertFiniteSamples(y, "y");

  let greater = 0;
  let less = 0;
  for (const xv of x) {
    for (const yv of y) {
      if (xv > yv) greater++;
      else if (xv < yv) less++;
    }
  }
  const delta = (greater - less) / (x.length * y.length);
  const absD = Math.abs(delta);
  const magnitude =
    absD < 0.147 ? "negligible" : absD < 0.33 ? "small" : absD < 0.474 ? "medium" : "large";
  return { delta, magnitude };
}

/**
 * Non-parametric two-sided Mann-Whitney U test with mid-rank tie handling and
 * tie-corrected normal approximation + Cliff's delta effect size.
 */
export function mannWhitneyU(x: readonly number[], y: readonly number[]): MannWhitneyResult {
  assertFiniteSamples(x, "x");
  assertFiniteSamples(y, "y");

  const n1 = x.length;
  const n2 = y.length;
  const n = n1 + n2;

  const combined: Array<{ value: number; group: 1 | 2 }> = [];
  for (const v of x) combined.push({ value: v, group: 1 });
  for (const v of y) combined.push({ value: v, group: 2 });
  combined.sort((a, b) => a.value - b.value);

  let rankSum1 = 0;
  let tieCorrectionSum = 0;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && combined[j + 1]!.value === combined[i]!.value) {
      j++;
    }
    const tieSize = j - i + 1;
    if (tieSize > 1) {
      tieCorrectionSum += tieSize * tieSize * tieSize - tieSize;
    }
    const avgRank = (i + 1 + (j + 1)) / 2;
    for (let k = i; k <= j; k++) {
      if (combined[k]!.group === 1) {
        rankSum1 += avgRank;
      }
    }
    i = j + 1;
  }

  const u1 = rankSum1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const uMin = Math.min(u1, u2);
  const meanU = (n1 * n2) / 2;

  const tieFactor = n > 1 ? tieCorrectionSum / (n * (n - 1)) : 0;
  const varianceU = ((n1 * n2) / 12) * (n + 1 - tieFactor);

  let zScore = 0;
  let pValueTwoSided = 1;
  if (varianceU > 0) {
    // Continuity correction only when |u1 - meanU| > 0.5
    const diff = u1 - meanU;
    const absDiff = Math.abs(diff);
    const corrected = absDiff > 0.5 ? absDiff - 0.5 : 0;
    zScore = (diff >= 0 ? 1 : -1) * (corrected / Math.sqrt(varianceU));
    pValueTwoSided = normalTwoSidedPValue(zScore);
  }

  const { delta, magnitude } = cliffsDelta(x, y);
  return {
    u1,
    u2,
    uMin,
    zScore,
    pValueTwoSided,
    cliffsDelta: delta,
    effectMagnitude: magnitude,
  };
}

/**
 * Deterministic Mulberry32 PRNG for reproducible CI bootstrap intervals.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic percentile bootstrap confidence interval for the ratio of medians
 * between candidate and baseline samples.
 */
export function bootstrapMedianRatioCI(
  baseline: readonly number[],
  candidate: readonly number[],
  options: {
    direction?: MetricDirection;
    confidenceLevel?: number;
    resamples?: number;
    seed?: number;
  } = {},
): BootstrapConfidenceInterval {
  assertFiniteSamples(baseline, "baseline");
  assertFiniteSamples(candidate, "candidate");
  for (const v of baseline) {
    if (v <= 0) throw new RangeError("bootstrapMedianRatioCI requires strictly positive baseline values");
  }
  for (const v of candidate) {
    if (v <= 0) throw new RangeError("bootstrapMedianRatioCI requires strictly positive candidate values");
  }

  const direction = options.direction ?? "lower-is-better";
  const confidenceLevel = options.confidenceLevel ?? 0.95;
  const resamples = options.resamples ?? 2000;
  const seed = options.seed ?? 0x5eed1234;

  if (!Number.isFinite(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 1) {
    throw new RangeError(`confidenceLevel must be in (0, 1), got ${confidenceLevel}`);
  }
  if (!Number.isInteger(resamples) || resamples < 10) {
    throw new RangeError(`resamples must be an integer >= 10, got ${resamples}`);
  }

  const baseMed = percentile(baseline, 0.5);
  const candMed = percentile(candidate, 0.5);
  const estimate = direction === "lower-is-better" ? baseMed / candMed : candMed / baseMed;

  const rng = createSeededRng(seed);
  const ratios = new Array<number>(resamples);
  const bSample = new Array<number>(baseline.length);
  const cSample = new Array<number>(candidate.length);

  for (let r = 0; r < resamples; r++) {
    for (let i = 0; i < baseline.length; i++) {
      bSample[i] = baseline[Math.floor(rng() * baseline.length)]!;
    }
    for (let i = 0; i < candidate.length; i++) {
      cSample[i] = candidate[Math.floor(rng() * candidate.length)]!;
    }
    bSample.sort((a, b) => a - b);
    cSample.sort((a, b) => a - b);
    const bm = percentileFromSorted(bSample, 0.5);
    const cm = percentileFromSorted(cSample, 0.5);
    ratios[r] = direction === "lower-is-better" ? bm / cm : cm / bm;
  }

  ratios.sort((a, b) => a - b);
  const alpha = 1 - confidenceLevel;
  const lower = percentileFromSorted(ratios, alpha / 2);
  const upper = percentileFromSorted(ratios, 1 - alpha / 2);

  return {
    estimate,
    lower,
    upper,
    confidenceLevel,
    resamples,
    seed,
  };
}

/**
 * Classifies whether candidate is statistically and practically faster/slower than baseline.
 * Requires ALL three:
 *   1. Mann-Whitney U two-sided p < alpha (default 0.05)
 *   2. Practical effect size |percentChange| >= minPracticalPercent (default 2%)
 *   3. Bootstrap CI for speedup ratio excludes 1.0
 *
 * Alpha must be a probability in [0, 1]. The minimum practical change must
 * be finite and nonnegative. Zero removes the practical effect threshold.
 */
export function compareDistributions(
  baseline: readonly number[],
  candidate: readonly number[],
  options: {
    direction?: MetricDirection;
    alpha?: number;
    minPracticalPercent?: number;
    resamples?: number;
    seed?: number;
  } = {},
): ComparisonVerdict {
  const direction = options.direction ?? "lower-is-better";
  const alpha = options.alpha ?? 0.05;
  const minPracticalPercent = options.minPracticalPercent ?? 2.0;
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new RangeError(`alpha must be in [0, 1], got ${alpha}`);
  }
  if (!Number.isFinite(minPracticalPercent) || minPracticalPercent < 0) {
    throw new RangeError(`minPracticalPercent must be finite and nonnegative, got ${minPracticalPercent}`);
  }

  const baselineMedian = percentile(baseline, 0.5);
  const candidateMedian = percentile(candidate, 0.5);
  const speedupRatio =
    direction === "lower-is-better" ? baselineMedian / candidateMedian : candidateMedian / baselineMedian;
  const percentChange = (speedupRatio - 1) * 100;

  const mw = mannWhitneyU(baseline, candidate);
  const ratioCi = bootstrapMedianRatioCI(baseline, candidate, {
    direction,
    resamples: options.resamples,
    seed: options.seed,
  });

  let verdict: ComparisonVerdict["verdict"] = "no_significant_change";
  const statisticallySignificant = mw.pValueTwoSided < alpha;
  const practicallySignificant = Math.abs(percentChange) >= minPracticalPercent;

  if (statisticallySignificant && practicallySignificant) {
    if (ratioCi.lower > 1.0 && speedupRatio > 1.0) {
      verdict = "faster";
    } else if (ratioCi.upper < 1.0 && speedupRatio < 1.0) {
      verdict = "slower";
    }
  }

  return {
    baselineMedian,
    candidateMedian,
    speedupRatio,
    percentChange,
    mannWhitney: mw,
    ratioCi,
    verdict,
  };
}

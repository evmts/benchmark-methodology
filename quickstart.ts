import {
  compareDistributions,
  detectOutliers,
  geometricMeanSpeedup,
  renderChampionPrompt,
  validateBenchmarkResult,
} from "./src/index.ts";
import { report } from "./tests/report-fixture.ts";

// Compare two latency sample arrays (throws RangeError on empty or non-finite inputs)
const comparison = compareDistributions(
  [12.4, 12.1, 12.8, 12.3, 12.5],
  [9.8, 9.6, 10.1, 9.7, 9.9],
  { direction: "lower-is-better", seed: 42 },
);
const outliers = detectOutliers([9.8, 9.6, 10.1, 9.7, 9.9, 28.4]);
const speedup = geometricMeanSpeedup([12.4, 40.0], [9.8, 25.0], "lower-is-better");

// Render a champion prompt (throws RangeError if minConfigs < 2 or targetRepo is not https://)
const prompt = renderChampionPrompt({
  targetName: "Reth",
  targetRepo: "https://github.com/paradigmxyz/reth",
  minConfigs: 2,
});

// Validate the supplied report. Collect the parity evidence separately.
const check = validateBenchmarkResult(report());
if (!check.valid) {
  throw new Error(check.issues.map((i) => `[${i.rule}] ${i.path}: ${i.message}`).join("\n"));
}
console.log(JSON.stringify({
  medians: [comparison.baselineMedian, comparison.candidateMedian],
  outliers: outliers.outliers.map(item => item.value),
  speedup: Number(speedup.toFixed(2)),
  valid: check.valid,
}));

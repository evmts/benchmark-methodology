import { expect, test } from "bun:test";
import {
  bootstrapMedianRatioCI, createSeededRng, detectOutliers, geometricMeanSpeedup,
  mannWhitneyU, renderTemplate, summarizeSamples, validateBenchmarkResult, validateBenchmarkSuite, validateControversyLedger,
} from "../src/index.ts";
import { report } from "./report-fixture.ts";

function generator(seed: number) {
  const rng = createSeededRng(seed);
  return (length: number) => Array.from({ length }, () => 1 + Math.floor(rng() * 20));
}

test("mid-rank U agrees with an independent pair-count oracle for unequal groups with ties", () => {
  const draw = generator(421);
  for (let n = 1; n <= 60; n++) {
    const a = draw(n);
    const b = draw(61 - n);
    let wins = 0;
    for (const x of a) for (const y of b) wins += x === y ? 0.5 : Number(x > y);
    const result = mannWhitneyU(a, b);
    expect(result.u1).toBe(wins);
    expect(result.u2).toBe(a.length * b.length - wins);
  }
});

test("strictly increasing nonlinear transforms preserve all rank-based inferences", () => {
  const draw = generator(91);
  for (let i = 1; i <= 40; i++) {
    const a = draw(i);
    const b = draw(i + 2);
    expect(mannWhitneyU(a.map(x => x ** 3), b.map(x => x ** 3))).toEqual(mannWhitneyU(a, b));
  }
});

test("positive affine transformations preserve outlier indices, reasons and scores", () => {
  const draw = generator(527);
  for (let size = 4; size <= 60; size++) {
    const data = [200, ...draw(size), -20];
    const findings = (values: number[]) => detectOutliers(values).outliers.map(({ index, reason, score }) =>
      [index, reason, score]);
    expect(findings(data.map(x => x * 4 + 9))).toEqual(findings(data));
  }
});

test("relaxing both detectors cannot add a previously undisclosed observation", () => {
  const draw = generator(881);
  for (let size = 5; size <= 60; size++) {
    // The spike lies beyond every possible relaxed fence, so the subset check is never empty.
    const data = [...draw(size), 200];
    const strict = detectOutliers(data, { tukeyK: 0.25, madThreshold: 1 });
    const relaxed = detectOutliers(data, { tukeyK: 1.5, madThreshold: 3 });
    const indices = new Set(strict.outliers.map(entry => entry.index));
    expect(relaxed.outliers.map(entry => entry.index)).toContain(size);
    expect(relaxed.outliers.every(entry => indices.has(entry.index))).toBe(true);
  }
});

test("sample variance agrees with the pairwise squared-distance identity", () => {
  const draw = generator(622);
  for (let n = 2; n <= 40; n++) {
    const xs = draw(n);
    let sum = 0;
    for (const x of xs) for (const y of xs) sum += (x - y) ** 2;
    expect(summarizeSamples(xs).stdDev ** 2).toBeCloseTo(sum / (2 * n * (n - 1)), 10);
  }
});

test("a wider confidence level nests bootstrap limits from the same resample stream", () => {
  const draw = generator(45);
  for (let seed = 0; seed < 24; seed++) {
    const a = draw(seed + 3);
    const b = draw(12);
    const ci = (confidenceLevel: number) => bootstrapMedianRatioCI(a, b, { seed, confidenceLevel, resamples: 64 });
    const inner = ci(0.8);
    const outer = ci(0.99);
    expect(outer.lower).toBeLessThanOrEqual(inner.lower);
    expect(outer.upper).toBeGreaterThanOrEqual(inner.upper);
    expect(outer.estimate).toBe(inner.estimate);
  }
});

test("changing the unit independently per workload does not affect the aggregate speedup", () => {
  const draw = generator(593);
  for (let n = 1; n <= 40; n++) {
    const a = draw(n);
    const b = draw(n);
    const scales = draw(n);
    const convert = (x: number, index: number) => x * scales[index]!;
    expect(geometricMeanSpeedup(a.map(convert), b.map(convert))).toBe(geometricMeanSpeedup(a, b));
  }
});

test("every ordering violation identifies its original suite, configuration and regime", () => {
  for (const target of [0, 1, 2]) {
    for (const config of [0, 1]) {
      for (const regime of ["cold", "warm"] as const) {
        const suite = ["a", "b", "c"].map(id => report(id));
        const original = suite[target]!;
        suite[target] = {
          ...original,
          configs: original.configs.map((entry, index) => index !== config ? entry : {
            ...entry, [regime]: { ...entry[regime], p95Ms: 0 },
          }),
        };
        const result = validateBenchmarkSuite(suite);
        expect(result.issues.map(issue => issue.path)).toEqual([`suite[${target}].configs[${config}].${regime}`]);
      }
    }
  }
});

test("all subsets of four omitted countermeasures have exactly the expected ledger status", () => {
  for (let mask = 0; mask < 16; mask++) {
    const rows = ["# Findings", "## Existing suites", "- Suite A"];
    for (let i = 0; i < 4; i++) {
      rows.push(`Controversy: Case ${i}`);
      if (!(mask & (1 << i))) rows.push(`Countermeasure: Measure ${i}`);
    }
    expect(validateControversyLedger(rows.join("\n")).valid).toBe(mask === 0);
  }
});

test("generated replacement text containing dollar operators is preserved at every occurrence", () => {
  const rng = createSeededRng(752);
  const parts = ["$&", "$1", "$'", "$$", "$<name>", "Δ", "\n"];
  for (let i = 0; i < 64; i++) {
    const value = "x" + Array.from({ length: 12 }, () => parts[Math.floor(rng() * parts.length)]).join("");
    expect(renderTemplate("{{X}}!{{X}}", { X: value })).toBe(value + "!" + value);
  }
});

test("the README program and result match the runnable quickstart", async () => {
  const root = new URL("../", import.meta.url);
  const readme = (await Bun.file(new URL("README.md", root)).text()).replaceAll("\r\n", "\n");
  const section = readme.split("## Programmatic API")[1]?.split("\n## ")[0];
  const code = section?.split("```ts\n")[1]?.split("\n```")[0];
  const output = section?.split("```json\n")[1]?.split("\n```")[0];
  if (!code || !output) throw new Error("Expected the README program and its output");
  const source = await Bun.file(new URL("quickstart.ts", root)).text();
  expect(code).toBe(source.replaceAll("\r\n", "\n").trimEnd());
  const proc = Bun.spawnSync([process.execPath, "quickstart.ts"], { cwd: import.meta.dir + "/.." });
  expect(proc.exitCode).toBe(0);
  expect(proc.stdout.toString().trim()).toBe(output);
  expect(JSON.parse(proc.stdout.toString())).toEqual({
    medians: [12.4, 9.8], outliers: [28.4], speedup: 1.42, valid: true,
  });
}, 30000);

test("the README parity and configuration requirements apply to each competitor", () => {
  const sample = report();
  const validate = (configs: unknown[]) => validateBenchmarkResult({ ...sample, configs });
  expect(validateBenchmarkResult(sample).valid).toBe(true);
  expect(validate(sample.configs.slice(0, 1)).valid).toBe(false);
  for (const role of ["default", "tuned"]) {
    const result = validate(sample.configs.map(entry => ({ ...entry, role })));
    expect(result.issues.map(i => i.rule)).toEqual(["multi_config"]);
  }
  for (const [index, entry] of sample.configs.entries()) {
    for (const [key, value] of Object.entries({
      verified: false, mismatches: 1, checkedItems: 0, witness: " ",
    })) {
      const configs = [...sample.configs];
      const parity = { ...entry.parity, [key]: value };
      configs[index] = { ...entry, parity };
      const result = validate(configs);
      expect(result.valid).toBe(false);
      expect(result.issues.map(i => i.path)).toEqual([`$.configs[${index}].parity.${key}`]);
    }
  }
});

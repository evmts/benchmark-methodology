import { describe, expect, test } from "bun:test";
import {
  validateBenchmarkResult, validateBenchmarkSuite, type ValidationResult, type ValidateOptions,
} from "../src/schema.ts";
import { config, regime, report } from "./report-fixture.ts";

const issues = (result: ValidationResult) => result.issues.map(({ rule, path }) => [rule, path]);
const check = (patch: Record<string, unknown>, options?: ValidateOptions) =>
  validateBenchmarkResult({ ...report(), ...patch }, options);
const host = (patch: Record<string, unknown>) => check({ host: { ...report().host, ...patch } });
const tuned = (patch: Record<string, unknown>, options?: ValidateOptions) =>
  check({ configs: [config("stock", "default"), { ...config("fast", "tuned"), ...patch }] }, options);
const evidence = (patch: Record<string, unknown>) =>
  tuned({ parity: { ...config("fast", "tuned").parity, ...patch } });
const warm = (patch: Record<string, unknown>) => tuned({ warm: { ...regime(), ...patch } });

describe("report identity and provenance", () => {
  test("a valid minimal report allows unpinned CPUs, empty flag lists and abbreviated mixed-case commits", () => {
    expect(validateBenchmarkResult(report())).toEqual({ valid: true, issues: [] });
  });

  test("numeric versions do not silently match the string schema version", () => {
    expect(issues(check({ schemaVersion: 1 }))).toEqual([["schema", "$.schemaVersion"]]);
  });

  test("a display name does not replace a blank machine-readable target id", () => {
    expect(issues(check({ targetId: " \t " }))).toEqual([["schema", "$.targetId"]]);
  });

  test("an identifier alone cannot supply a missing display name", () => {
    expect(issues(check({ targetName: undefined }))).toEqual([["schema", "$.targetName"]]);
  });

  test("a repository shorthand needs a complete HTTPS URL", () => {
    expect(issues(check({ targetRepo: "org/repo" }))).toEqual([["schema", "$.targetRepo"]]);
  });

  test("local time without an explicit offset is ambiguous", () => {
    expect(issues(check({ recordedAt: "2026-02-01T12:00:00" }))).toEqual([["schema", "$.recordedAt"]]);
  });

  test("a null host produces one actionable issue instead of reporting every child field", () => {
    expect(issues(check({ host: null }))).toEqual([["host_disclosure", "$.host"]]);
  });

  test("missing hardware descriptions are disclosed together", () => {
    expect(issues(host({ cpuModel: "", storage: "  ", kernel: null }))).toEqual([
      ["host_disclosure", "$.host.cpuModel"],
      ["host_disclosure", "$.host.storage"],
      ["host_disclosure", "$.host.kernel"],
    ]);
  });

  test("RAM capacity must be a positive measurement rather than a formatted label", () => {
    expect(issues(host({ ramGiB: "16 GiB" }))).toEqual([["host_disclosure", "$.host.ramGiB"]]);
  });

  test("the string false is not a CPU pinning disclosure", () => {
    expect(issues(host({ cpuPinned: "false" }))).toEqual([["host_disclosure", "$.host.cpuPinned"]]);
  });

  test("per-regime peak values do not remove the need for a measurement method", () => {
    expect(issues(host({ externalRssMethod: " " }))).toEqual([["host_disclosure", "$.host.externalRssMethod"]]);
  });
});

describe("configuration selection", () => {
  test("a malformed config container retains independent metadata findings", () => {
    expect(issues(check({ configs: {}, host: null }))).toEqual([
      ["host_disclosure", "$.host"], ["multi_config", "$.configs"],
    ]);
  });

  test("a missing entry does not prevent validation of a later configuration", () => {
    const result = check({ configs: [null, config("stock", "default"), { ...config("fast", "tuned"), label: "" }] });
    expect(issues(result)).toEqual([["schema", "$.configs[0]"], ["schema", "$.configs[2].label"]]);
  });

  test("a custom minimum reports the requested and supplied counts", () => {
    const result = check({}, { minConfigs: 3 });
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toContain("at least 3 configs, got 2");
  });

  test("multiple tuned alternatives can share a baseline", () => {
    const configs = [...report().configs, config("memory", "tuned")];
    expect(check({ configs }, { minConfigs: 3 }).valid).toBe(true);
  });

  test("duplicate configuration identifiers point to the later definition", () => {
    expect(issues(tuned({ id: "stock" }))).toEqual([["multi_config", "$.configs[1].id"]]);
  });

  test("empty configuration identifiers are invalid despite a populated label", () => {
    expect(issues(tuned({ id: " " }))).toEqual([["schema", "$.configs[1].id"]]);
  });

  test("an unsupported role reports both the invalid field and the absent tuned alternative", () => {
    expect(issues(tuned({ role: "experimental" }))).toEqual([
      ["multi_config", "$.configs[1].role"], ["multi_config", "$.configs"],
    ]);
  });

  test("the commit field rejects a branch name even if the version is known", () => {
    expect(issues(tuned({ commitSha: "main" }))).toEqual([["host_disclosure", "$.configs[1].commitSha"]]);
  });

  test("a full commit identifier does not substitute for a missing version", () => {
    expect(issues(tuned({ version: "", commitSha: "a".repeat(40) }))).toEqual([
      ["host_disclosure", "$.configs[1].version"],
    ]);
  });

  test("a scalar build command and non-string CLI arguments are both diagnosed", () => {
    expect(issues(tuned({ buildFlags: "-O3", cliFlags: ["--workers", 8] }))).toEqual([
      ["schema", "$.configs[1].buildFlags"], ["schema", "$.configs[1].cliFlags"],
    ]);
  });

  test("the justification minimum counts trimmed text and accepts the exact boundary", () => {
    expect(tuned({ justification: "12345678901234567890" }).valid).toBe(true);
    expect(issues(tuned({ justification: " 1234567890123456789 " }))).toEqual([
      ["multi_config", "$.configs[1].justification"],
    ]);
  });
});

describe("parity evidence", () => {
  test("omitted evidence is reported against the entire parity object", () => {
    expect(issues(tuned({ parity: undefined }))).toEqual([["zero_diff_parity", "$.configs[1].parity"]]);
  });

  test("verification requires an explicit boolean decision", () => {
    expect(issues(evidence({ verified: 1 }))).toEqual([["zero_diff_parity", "$.configs[1].parity.verified"]]);
  });

  test("a textual zero cannot certify a numeric mismatch count", () => {
    expect(issues(evidence({ mismatches: "0" }))).toEqual([["zero_diff_parity", "$.configs[1].parity.mismatches"]]);
  });

  test("fractional item counts do not qualify as complete comparisons", () => {
    expect(issues(evidence({ checkedItems: 1.5 }))).toEqual([["zero_diff_parity", "$.configs[1].parity.checkedItems"]]);
  });

  test("a blank witness is not evidence even with perfect agreement", () => {
    expect(issues(evidence({ witness: "\n" }))).toEqual([["zero_diff_parity", "$.configs[1].parity.witness"]]);
  });

  test("a partially populated evidence object lists all absent facts", () => {
    expect(issues(tuned({ parity: { verified: true } }))).toEqual([
      ["zero_diff_parity", "$.configs[1].parity.mismatches"],
      ["zero_diff_parity", "$.configs[1].parity.checkedItems"],
      ["zero_diff_parity", "$.configs[1].parity.witness"],
    ]);
  });
});

describe("measurement regimes", () => {
  test("warm-only validation may omit the cold regime entirely", () => {
    expect(tuned({ cold: undefined }, { requireCold: false }).valid).toBe(true);
  });

  test("an optional cold regime is still validated when supplied", () => {
    expect(issues(tuned({ cold: null }, { requireCold: false }))).toEqual([["schema", "$.configs[1].cold"]]);
  });

  test("an absent warm regime stays invalid even in warm-only mode", () => {
    expect(issues(tuned({ warm: undefined }, { requireCold: false }))).toEqual([["schema", "$.configs[1].warm"]]);
  });

  test("timer-resolution ties may put every percentile at zero", () => {
    expect(warm({ minMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, samples: 1 }).valid).toBe(true);
  });

  test("invalid numeric data suppresses misleading order errors but retains other diagnostics", () => {
    expect(issues(warm({ minMs: -1, p50Ms: NaN, p95Ms: 20, peakRssBytes: 0 }))).toEqual([
      ["schema", "$.configs[1].warm.minMs"], ["schema", "$.configs[1].warm.p50Ms"],
      ["host_disclosure", "$.configs[1].warm.peakRssBytes"],
    ]);
  });

  test("a quantile ordering diagnostic includes the actual offending tail values", () => {
    const result = warm({ p99Ms: 9 });
    expect(issues(result)).toEqual([["quantile_monotonicity", "$.configs[1].warm"]]);
    expect(result.issues[0]?.message).toContain("p99 (9) <= max (8)");
  });

  test("a recorded throughput cannot be zero when latency is present", () => {
    expect(issues(warm({ throughput: 0 }))).toEqual([["schema", "$.configs[1].warm.throughput"]]);
  });

  test("fractional sample counts are invalid even with complete quantiles", () => {
    expect(issues(warm({ samples: 3.5 }))).toEqual([["schema", "$.configs[1].warm.samples"]]);
  });

  test("cold peak memory is independent of the warm measurement", () => {
    expect(issues(tuned({ cold: { ...regime(), peakRssBytes: Infinity } }))).toEqual([
      ["host_disclosure", "$.configs[1].cold.peakRssBytes"],
    ]);
  });
});

describe("suite aggregation", () => {
  test("an empty suite reports its own missing input", () => {
    expect(issues(validateBenchmarkSuite([]))).toEqual([["schema", "$"]]);
  });

  test("repeated competitor identities are attributed to the later report", () => {
    expect(issues(validateBenchmarkSuite([report(), report("other"), report()]))).toEqual([["schema", "suite[2].targetId"]]);
  });

  test("configuration identifiers are local to each competitor", () => {
    expect(validateBenchmarkSuite([report(), report("other")]).valid).toBe(true);
  });

  test("a suite-wide minimum is forwarded to every competitor", () => {
    expect(issues(validateBenchmarkSuite([report(), report("other")], { minConfigs: 3 }))).toEqual([
      ["multi_config", "suite[0].configs"], ["multi_config", "suite[1].configs"],
    ]);
  });

  test("a valid competitor cannot hide a failing canonical baseline", () => {
    const broken = { ...report(), host: null };
    const result = validateBenchmarkSuite([report("other"), broken], { requireReferenceBaselineInSuite: "reference" });
    expect(issues(result)).toEqual([["host_disclosure", "suite[1].host"]]);
  });

  test("warm-only policy is forwarded to every configuration in a suite", () => {
    const configs = report().configs.map(entry => ({ ...entry, cold: undefined }));
    expect(validateBenchmarkSuite([{ ...report(), configs }], { requireCold: false }).valid).toBe(true);
  });
});

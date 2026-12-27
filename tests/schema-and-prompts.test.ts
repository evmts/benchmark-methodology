import { describe, expect, test } from "bun:test";
import {
  extractPlaceholders,
  renderChampionPrompt,
  renderControversyResearchPrompt,
  renderTemplate,
} from "../src/prompts.ts";
import {
  validateBenchmarkResult,
  validateBenchmarkSuite,
  validateControversyLedger,
  type BenchmarkResultFile,
} from "../src/schema.ts";
import defaultFlow, { createControversyResearchFlow } from "../smithers/research-controversies.flow.tsx";

function sampleResult(targetId = "geth"): BenchmarkResultFile {
  return {
    schemaVersion: "1.0",
    targetId,
    targetName: targetId === "geth" ? "go-ethereum (Geth)" : "Reth",
    targetRepo:
      targetId === "geth"
        ? "https://github.com/ethereum/go-ethereum"
        : "https://github.com/paradigmxyz/reth",
    recordedAt: "2026-12-05T12:00:00Z",
    host: {
      cpuModel: "AMD EPYC 9354P",
      ramGiB: 128,
      storage: "4TB NVMe",
      kernel: "Linux 6.12.0",
      cpuPinned: true,
      externalRssMethod: "cgroup v2 memory.peak",
    },
    configs: [
      {
        id: `${targetId}-default`,
        role: "default",
        label: "Default Production",
        commitSha: "abcdef1234567890",
        version: "v1.0.0",
        buildFlags: ["--release"],
        cliFlags: ["--full"],
        justification: "Baseline official production configuration from upstream documentation.",
        parity: {
          verified: true,
          mismatches: 0,
          checkedItems: 1000,
          witness: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        },
        warm: { minMs: 10, p50Ms: 20, p95Ms: 40, p99Ms: 50, maxMs: 60, peakRssBytes: 8_000_000_000 },
        cold: { minMs: 20, p50Ms: 40, p95Ms: 90, p99Ms: 120, maxMs: 150, peakRssBytes: 7_500_000_000 },
      },
      {
        id: `${targetId}-tuned`,
        role: "tuned",
        label: "Tuned Native",
        commitSha: "abcdef1234567890",
        version: "v1.0.0",
        buildFlags: ["--release", "-C target-cpu=native"],
        cliFlags: ["--full", "--cache=16384"],
        justification: "Enables native ISA instructions and 16 GiB cache to reduce trie read stalls.",
        parity: {
          verified: true,
          mismatches: 0,
          checkedItems: 1000,
          witness: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        },
        warm: { minMs: 8, p50Ms: 15, p95Ms: 32, p99Ms: 42, maxMs: 52, peakRssBytes: 14_000_000_000 },
        cold: { minMs: 17, p50Ms: 35, p95Ms: 80, p99Ms: 110, maxMs: 140, peakRssBytes: 13_000_000_000 },
      },
    ],
  };
}

describe("prompt templates & research-controversies flow", () => {
  test("renders champion and controversy prompts with zero unreplaced placeholders", () => {
    const champion = renderChampionPrompt({
      targetName: "Reth",
      targetRepo: "https://github.com/paradigmxyz/reth",
      minConfigs: 3,
    });
    expect(champion).toContain("Reth");
    expect(champion).toContain("https://github.com/paradigmxyz/reth");
    expect(champion).toContain("at least 3 meaningful configurations");
    expect(extractPlaceholders(champion)).toEqual([]);

    const research = renderControversyResearchPrompt("Full Ethereum Execution Clients");
    expect(research).toContain("Full Ethereum Execution Clients");
    expect(extractPlaceholders(research)).toEqual([]);
  });

  test("rejects invalid champion prompt parameters and leftover placeholders", () => {
    expect(() =>
      renderChampionPrompt({
        targetName: "Reth",
        targetRepo: "http://insecure.example.com",
        minConfigs: 2,
      }),
    ).toThrow(RangeError);
    expect(() =>
      renderChampionPrompt({
        targetName: "Reth",
        targetRepo: "https://github.com/paradigmxyz/reth",
        minConfigs: 1,
      }),
    ).toThrow(RangeError);
    expect(() => renderTemplate("Hello {{FOO}} {{BAR}}", { FOO: "world" })).toThrow();
  });

  test("createControversyResearchFlow produces valid flow object and default export", () => {
    expect(defaultFlow.id).toBe("research-benchmark-controversies");
    expect(defaultFlow.stages.length).toBe(1);
    expect(defaultFlow.stages[0].outputPath).toBe("research/controversies.md");
    expect(extractPlaceholders(defaultFlow.stages[0].prompt)).toEqual([]);

    const custom = createControversyResearchFlow("WASM Runtimes", "docs/wasm-controversies.md");
    expect(custom.description).toContain("WASM Runtimes");
    expect(custom.stages[0].outputPath).toBe("docs/wasm-controversies.md");
    expect(custom.stages[0].prompt).toContain("WASM Runtimes");
  });

  test("names a custom outputPath in the prompt instead of the default path", () => {
    const custom = createControversyResearchFlow("WASM", "docs/wasm.md");
    expect(custom.stages[0].prompt).toContain("docs/wasm.md");
    expect(custom.stages[0].prompt).not.toContain("research/controversies.md");
    expect(defaultFlow.stages[0].prompt).toContain("research/controversies.md");
  });

  test("research prompt's example ledger satisfies validateControversyLedger", () => {
    const prompt = renderControversyResearchPrompt("WASM Runtimes");
    const example = prompt.match(/```markdown\n([\s\S]*?)```/)?.[1] ?? "";
    expect(validateControversyLedger(example)).toEqual({ valid: true, issues: [] });
  });

  test("renderTemplate inserts values literally in a single pass", () => {
    expect(renderTemplate("{{X}}", { X: "A$$B" })).toBe("A$$B");
    expect(renderTemplate("{{X}}", { X: "A$&B" })).toBe("A$&B");
    // A value is never expanded as a template; a placeholder-like value fails closed.
    expect(() => renderTemplate("{{A}} {{B}}", { A: "{{B}}", B: "x" })).toThrow("Unreplaced");
  });

  test("renderTemplate rejects malformed tokens and unknown keys", () => {
    expect(() => renderTemplate("{{ DOMAIN }}", { DOMAIN: "x" })).toThrow();
    expect(() => renderTemplate("{{ DOMAIN }}", {})).toThrow("Unreplaced");
    expect(() => renderTemplate("{{domain}}", {})).toThrow("Unreplaced");
    expect(() => renderTemplate("{{A}}", { A: "x", B: "y" })).toThrow("Unknown");
  });
});

describe("methodology schema & suite validators", () => {
  test("rejects single-config submissions and missing default/tuned roles", () => {
    const base = sampleResult();
    const single = { ...base, configs: [base.configs[0]!] };
    const r1 = validateBenchmarkResult(single);
    expect(r1.valid).toBe(false);
    expect(r1.issues.some((i) => i.rule === "multi_config")).toBe(true);

    const noDefault = structuredClone(sampleResult());
    (noDefault.configs[0] as { role: string }).role = "tuned";
    const r2 = validateBenchmarkResult(noDefault);
    expect(r2.valid).toBe(false);
    expect(r2.issues.some((i) => i.message.includes('"default"'))).toBe(true);
  });

  test("rejects missing cold regime when requireCold is enabled", () => {
    const noCold = structuredClone(sampleResult());
    delete (noCold.configs[0] as { cold?: unknown }).cold;
    const res = validateBenchmarkResult(noCold, { requireCold: true });
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.rule === "warm_cold_separation")).toBe(true);
  });

  test("reports invalid suite entries at their index and retains nested paths", () => {
    const missingId = { ...sampleResult("reth"), targetId: "" };
    const result = validateBenchmarkSuite([sampleResult("geth"), null, 42, "reth", missingId]);
    expect(result.valid).toBe(false);
    expect(result.issues.map(({ rule, path }) => [rule, path])).toEqual([
      ["schema", "suite[1]"],
      ["schema", "suite[2]"],
      ["schema", "suite[3]"],
      ["schema", "suite[4].targetId"],
    ]);
  });

  test("enforces canonical reference baseline (geth) presence in benchmark suites", () => {
    const rethOnly = validateBenchmarkSuite([sampleResult("reth")], {
      requireReferenceBaselineInSuite: "geth",
    });
    expect(rethOnly.valid).toBe(false);
    expect(rethOnly.issues.some((i) => i.message.includes('"geth"'))).toBe(true);

    const withGeth = validateBenchmarkSuite([sampleResult("geth"), sampleResult("reth")], {
      requireReferenceBaselineInSuite: "geth",
    });
    expect(withGeth.valid).toBe(true);
  });

  test("rejects impossible recordedAt timestamps", () => {
    const issuesFor = (recordedAt: string) =>
      validateBenchmarkResult({ ...sampleResult(), recordedAt }).issues.map((i) => i.path);
    for (const bad of [
      "2026-99-99T99:99:99Z",
      "2026-13-01T00:00:00Z",
      "2026-02-29T00:00:00Z",
      "2026-01-01T24:00:00Z",
      "2026-01-01T00:00:00+10:60",
      "1900-02-29T12:00:00Z",
      "2026-04-31T00:00:00Z",
    ]) {
      expect(issuesFor(bad), bad).toEqual(["$.recordedAt"]);
    }
    for (const ok of ["0000-02-29T00:00:00Z", "2028-02-29T23:59:59.123Z", "2026-12-31T00:00:00+05:30"]) {
      expect(issuesFor(ok), ok).toEqual([]);
    }
  });

  test("requires each controversy to have its own non-empty countermeasure", () => {
    const ledger = (...entries: string[]) =>
      ["# Controversies", "## Existing Suites", "- Suite A", "## Disputes", ...entries].join("\n");
    const uneven = ledger(
      "- Controversy: A", "- Countermeasure: one", "- Countermeasure: two", "- Controversy: B",
    );
    const blank = ledger(
      "1. **First**", "   - *Controversy:* A", "   - *Countermeasure:*",
      "2. **Second**", "   - *Controversy:* B", "   - *Countermeasure:* Drop caches.",
    );
    const noText = ledger("- Controversy: unfair", "- Countermeasure:  ");
    const reversed = ledger("Countermeasure: premature", "Controversy: bias");
    const noDispute = ledger("- Controversy:", "- Countermeasure: report both");
    for (const bad of [uneven, blank, noText, reversed, noDispute]) {
      expect(validateControversyLedger(bad).issues.map((i) => i.rule)).toEqual(["controversy_ledger"]);
    }

    const nested = ledger("- **Controversy:** A", "- **Our Harness Countermeasure:**", "  - Drop caches.");
    expect(validateControversyLedger(nested).valid).toBe(true);
  });

  test("validates controversy ledger structure", () => {
    const validMd = `# Controversies

## 1. Existing Benchmark Suites
- Suite A

## 2. Fairness Disputes
1. **Cache Bias**
   - *Controversy:* Warm cache not dropped.
   - *Countermeasure:* Run drop_caches and publish both tracks.
`;
    expect(validateControversyLedger(validMd).valid).toBe(true);

    const missingCountermeasure = `# Controversies
## Existing Suites
- Suite A
- *Controversy:* Something unfair.
`;
    const bad = validateControversyLedger(missingCountermeasure);
    expect(bad.valid).toBe(false);
    expect(bad.issues.some((i) => i.rule === "controversy_ledger")).toBe(true);
  });
});

import { describe, expect, test } from "bun:test";
import {
  extractPlaceholders, renderChampionPrompt, renderControversyResearchPrompt,
  renderTemplate, validateControversyLedger,
} from "../src/index.ts";
import { createControversyResearchFlow } from "../smithers/research-controversies.flow.tsx";

const ledger = (...lines: string[]) => validateControversyLedger(
  ["# Findings", "## Landscape", "A previous suite", ...lines].join("\n"),
);

describe("fairness evidence in Markdown", () => {
  test("ledger descriptions can be written in languages without Latin characters", () => {
    expect(ledger("Controversy: 缓存", "Countermeasure: 分开测量").valid).toBe(true);
  });

  test("case-insensitive labels work in CRLF reports", () => {
    expect(ledger("controversy: caching\r\nOUR HARNESS COUNTERMEASURE: separate runs").valid).toBe(true);
  });

  test("a paragraph separated by blank lines may complete a label", () => {
    expect(ledger("Controversy:", "", "A warmup bias", "Countermeasure:", "", "Measure both states").valid).toBe(true);
  });

  test("a heading cannot supply a missing countermeasure", () => {
    expect(ledger("Controversy: variance", "Countermeasure:", "## Next steps").valid).toBe(false);
  });

  test("an unindented bullet can follow a paragraph-style label", () => {
    expect(ledger("Controversy: skew", "Countermeasure:", "- Report percentiles").valid).toBe(true);
  });

  test("a sibling numbered item is not the continuation of a blank mitigation", () => {
    expect(ledger("1) Controversy: skew", "2) Countermeasure:", "3) Next case").valid).toBe(false);
  });

  test("a numbered child item can explain a mitigation under a list label", () => {
    expect(ledger("+ Controversy: skew", "+ Countermeasure:", "   1. Report p99").valid).toBe(true);
  });

  test("punctuation alone does not describe a dispute and the diagnostic gives its ordinal", () => {
    const result = ledger("Controversy: CPU", "Countermeasure: pin", "Controversy: **...**", "Countermeasure: repeat");
    expect(result.issues.map(entry => entry.message)).toEqual(["controversy 2 needs a description"]);
  });

  test("a run of open disputes reports the total number still unmatched", () => {
    const result = ledger("Controversy: CPU", "Controversy: I/O", "Controversy: RAM", "Countermeasure: report RSS");
    expect(result.issues[0]?.message).toContain("2 of 3 controversies");
  });

  test("a landscape heading at the wrong nesting depth is not a survey section", () => {
    const result = validateControversyLedger("# Results\n### Landscape\nControversy: CPU\nCountermeasure: pin");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toContain("landscape");
  });
});

describe("prompt composition", () => {
  test("placeholder discovery produces a stable unique ordering including digits and underscores", () => {
    expect(extractPlaceholders("{{Z}} {{A_2}} {{Z}} {{A_1}}")).toEqual(["A_1", "A_2", "Z"]);
  });

  test("adjacent repeated tokens render without extra whitespace or escaping", () => {
    expect(renderTemplate("{{A}}{{A}}{{B}}", { A: "Δ", B: "\n" + "two" })).toBe("ΔΔ\ntwo");
  });

  test("a blank replacement reports the exact missing placeholder", () => {
    expect(() => renderTemplate("{{NAME}} {{VERSION}}", { NAME: "tool", VERSION: " \t" })).toThrow("{{VERSION}}");
  });

  test("template errors enumerate every unexpected replacement key", () => {
    expect(() => renderTemplate("plain text", { UNUSED: "x", EXTRA: "y" })).toThrow("UNUSED, EXTRA");
  });

  test("a fractional configuration target is rejected before it reaches a champion", () => {
    expect(() => renderChampionPrompt({
      targetName: "Tool", targetRepo: "https://example.invalid/tool", minConfigs: 2.5,
    })).toThrow(/minConfigs/);
  });

  test("blank research domains cannot create an empty survey task", () => {
    expect(() => renderControversyResearchPrompt("  ")).toThrow(/domain/);
  });

  test("flow creation rejects an empty destination rather than using a default silently", () => {
    expect(() => createControversyResearchFlow("EVM", "  ")).toThrow(/outputPath/);
  });
});

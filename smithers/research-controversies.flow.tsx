/**
 * Smithers 1.0 Durable Workflow: Benchmark Landscape & Fairness Controversy Research
 *
 * Researches all existing benchmarks and fairness disputes in a target domain
 * and saves a structured ledger to `research/controversies.md` before any
 * benchmark harness is built.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export function createControversyResearchFlow(domain: string, outputPath = "research/controversies.md") {
  const promptTpl = readFileSync(resolve(import.meta.dir, "../prompts/research-controversies.md"), "utf8");
  return {
    id: "research-benchmark-controversies",
    description: `Survey existing benchmarks & fairness controversies for ${domain}`,
    stages: [
      {
        id: "survey-and-controversies",
        mode: "sequential" as const,
        prompt: promptTpl.replaceAll("{{DOMAIN}}", domain),
        outputPath,
      },
    ],
  };
}

export default createControversyResearchFlow("Full Ethereum Execution Clients");

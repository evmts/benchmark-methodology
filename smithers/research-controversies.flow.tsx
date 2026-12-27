/**
 * Smithers 1.0 Durable Workflow: Benchmark Landscape & Fairness Controversy Research
 *
 * Researches all existing benchmarks and fairness disputes in a target domain
 * and saves a structured ledger to `research/controversies.md` before any
 * benchmark harness is built.
 */
import { renderControversyResearchPrompt } from "../src/prompts.ts";

export interface ControversyResearchStage {
  readonly id: "survey-and-controversies";
  readonly mode: "sequential";
  readonly prompt: string;
  readonly outputPath: string;
}

export interface ControversyResearchFlow {
  readonly id: "research-benchmark-controversies";
  readonly description: string;
  readonly stages: readonly [ControversyResearchStage];
}

export function createControversyResearchFlow(
  domain: string,
  outputPath = "research/controversies.md",
): ControversyResearchFlow {
  if (!outputPath || outputPath.trim().length === 0) {
    throw new RangeError("outputPath must be a non-empty string");
  }
  return {
    id: "research-benchmark-controversies",
    description: `Survey existing benchmarks & fairness controversies for ${domain.trim()}`,
    stages: [
      {
        id: "survey-and-controversies",
        mode: "sequential" as const,
        prompt: renderControversyResearchPrompt(domain, outputPath),
        outputPath: outputPath.trim(),
      },
    ],
  };
}

export default createControversyResearchFlow("Full Ethereum Execution Clients");

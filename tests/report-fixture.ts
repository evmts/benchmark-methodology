import type { BenchmarkResultFile, ConfigurationResult, RegimeMetrics } from "../src/schema.ts";

export function regime(): RegimeMetrics {
  return { minMs: 1, p50Ms: 3, p95Ms: 5, p99Ms: 6, maxMs: 8, peakRssBytes: 1024 };
}

export function config(id: string, role: "default" | "tuned"): ConfigurationResult {
  return {
    id, role, label: id, commitSha: "0123ABC", version: "1.0",
    buildFlags: [], cliFlags: role === "default" ? [] : ["--threads=2"],
    justification: role === "default" ? "Measures the out-of-box baseline." : "Trades memory for parallelism.",
    parity: { verified: true, mismatches: 0, checkedItems: 1, witness: "reference run 1" },
    warm: regime(), cold: regime(),
  };
}

export function report(targetId = "reference"): BenchmarkResultFile {
  return {
    schemaVersion: "1.0", targetId, targetName: targetId,
    targetRepo: "https://example.invalid/project", recordedAt: "2026-01-01T12:00:00Z",
    host: {
      cpuModel: "Example CPU", ramGiB: 16, storage: "NVMe", kernel: "Linux",
      cpuPinned: false, externalRssMethod: "wait4",
    },
    configs: [config("stock", "default"), config("parallel", "tuned")],
  };
}

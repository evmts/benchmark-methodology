import { expect, test } from "bun:test";
import { resolve } from "node:path";

function cli(script: string, ...args: string[]) {
  const child = Bun.spawnSync([process.execPath, resolve(import.meta.dir, "..", script), ...args], {
    cwd: import.meta.dir, stdout: "pipe", stderr: "pipe",
  });
  return { status: child.exitCode, out: child.stdout.toString(), error: child.stderr.toString() };
}

test("benchmark smoke mode emits a machine-readable report with coherent timings", () => {
  const result = cli("bench/run.ts", "--smoke", "--json", "--iterations", "3");
  expect(result.status, result.error).toBe(0);
  const report = JSON.parse(result.out);
  expect(report.mode).toBe("smoke");
  const names = new Set<string>();
  for (const row of report.results) {
    expect(row.iterations).toBe(3);
    expect(row.warmup).toBe(3);
    expect(row.firstUs).toBeGreaterThanOrEqual(0);
    expect(row.p50Us).toBeLessThanOrEqual(row.p95Us);
    expect(row.p95Us).toBeLessThanOrEqual(row.p99Us);
    expect(row.iqrUs).toBeGreaterThanOrEqual(0);
    expect(row.opsPerSec).toBeGreaterThan(0);
    names.add(row.name);
  }
  expect(names.size).toBe(report.results.length);
  expect(names.has("summarizeSamples(n=1000)")).toBe(true);
});

test("human-readable benchmark output distinguishes first-pass and steady-state measurements", () => {
  const result = cli("bench/run.ts", "--smoke", "--iterations", "3");
  expect(result.status, result.error).toBe(0);
  expect(result.out).toContain("smoke, warmup=3, iters=3");
  expect(result.out).toMatch(/p50=.*p95=.*p99=.*iqr=.*first=.*ops\/s=/);
});

test("an insufficient measurement budget exits without publishing JSON", () => {
  const result = cli("bench/run.ts", "--iterations", "2", "--json");
  expect(result.status).not.toBe(0);
  expect(result.out).toBe("");
  expect(result.error).toContain("Invalid --iterations");
});

test("benchmark help returns before validating or timing a requested run", () => {
  const result = cli("bench/run.ts", "--help", "--iterations", "0");
  expect(result.status).toBe(0);
  expect(result.out).toContain("--iterations");
  expect(result.out).not.toContain("p50=");
});

test("the fuzzer reports an explicit seed in a form callers can replay", () => {
  const first = cli("scripts/fuzz.ts", "--seed", "255", "--trials", "3");
  expect(first.status, first.error).toBe(0);
  expect(first.out).toContain("[seed=0xff]");
  const again = cli("scripts/fuzz.ts", "--seed", "0xff", "--trials", "3");
  expect(again.status, again.error).toBe(0);
  const stable = (text: string) => text.replace(/passed in [\d.]+ms/, "passed");
  expect(stable(again.out)).toBe(stable(first.out));
});

test("a zero-trial run cannot masquerade as a completed fuzz suite", () => {
  const result = cli("scripts/fuzz.ts", "--trials", "0");
  expect(result.status).not.toBe(0);
  expect(result.error).toContain("Invalid --trials");
  expect(result.out).not.toContain("fuzz OK");
});

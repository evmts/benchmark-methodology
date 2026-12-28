import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { renderTemplate } from "../src/prompts.ts";

const ROOT = resolve(import.meta.dir, "..");

describe("docs & repository integrity", () => {
  test("renderTemplate preserves dollar sequences in replacement values", () => {
    expect(renderTemplate("Cost: {{PRICE}}", { PRICE: "$5 $$5 $& $` $'" })).toBe("Cost: $5 $$5 $& $` $'");
  });

  test("renderTemplate rejects placeholders introduced by replacement values", () => {
    expect(() => renderTemplate("Value: {{VALUE}}", { VALUE: "{{MISSING}}" })).toThrow(/Unreplaced prompt placeholder/);
  });

  test("scripts/verify-docs.ts passes with exit code 0", () => {
    const proc = Bun.spawnSync(["bun", "scripts/verify-docs.ts"], {
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    const stderr = new TextDecoder().decode(proc.stderr);
    const stdout = new TextDecoder().decode(proc.stdout);
    expect(proc.exitCode, `stderr:\n${stderr}\nstdout:\n${stdout}`).toBe(0);
    expect(stdout).toContain("verify-docs OK");
  });

  test("scripts/fuzz.ts accepts only unsigned 32-bit seeds, including zero", () => {
    const run = (seed: string) =>
      Bun.spawnSync(["bun", "scripts/fuzz.ts", "--trials", "1", "--seed", seed], {
        cwd: ROOT,
        stdout: "pipe",
        stderr: "pipe",
      });
    for (const seed of ["0", "4294967295"]) {
      const result = run(seed);
      expect(result.exitCode, result.stderr.toString()).toBe(0);
    }
    for (const seed of ["", "-1", "4294967296"]) {
      const result = run(seed);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr.toString()).toContain("Invalid --seed");
    }
  });

  test("scripts/verify-docs.ts --help prints usage and exits 0", () => {
    const proc = Bun.spawnSync(["bun", "scripts/verify-docs.ts", "--help"], {
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(proc.exitCode).toBe(0);
    expect(new TextDecoder().decode(proc.stdout)).toContain("Usage:");
  });
});

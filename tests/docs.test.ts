import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

describe("docs & repository integrity", () => {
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

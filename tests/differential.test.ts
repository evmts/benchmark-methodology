import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Stand in for the external process at its text boundary. The production
// differential still uses the compiled Lean package and its median oracle.
function run(seed: string, extra = "") {
  const dir = mkdtempSync(join(tmpdir(), "median-oracle-"));
  try {
    writeFileSync(join(dir, "lake"), `#!/bin/sh
exec /usr/bin/awk '{ left = int((NF+1)/2); right = int((NF+2)/2); print $left + $right, "2" ENVIRON["EXTRA"] }'
`, { mode: 0o755 });
    return Bun.spawnSync([process.execPath, "scripts/differential.ts", seed], {
      env: { ...process.env, PATH: dir, EXTRA: extra },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("accept exact even and odd medians at both seed boundaries", () => {
  for (const seed of ["0", "4294967295"]) {
    const result = run(seed);
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).toContain(`4096 Lean median vectors, seed=${seed}`);
  }
});

test("reject truncated seeds and surplus rational fields", () => {
  for (const seed of ["", "-1", "4294967296"]) {
    expect(run(seed).stderr.toString()).toContain("expected uint32 seed");
  }
  const result = run("42", " 13");
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain("invalid oracle row 0");
});

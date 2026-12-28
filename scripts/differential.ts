import { createSeededRng, percentile } from "../src/stats.ts";

const raw = process.argv[2] ?? "42";
const seed = Number(raw);
if (!raw.trim() || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
  throw new Error("expected uint32 seed");
}
const rng = createSeededRng(seed);
const samples = Array.from({ length: 4096 }, (_, i) =>
  Array.from({ length: 1 + (i % 64) }, () => Math.floor(rng() * (i % 2 ? 7 : 65536)) - 3)
);
const input = samples.map(xs => [...xs].sort((a, b) => a - b).join(" ")).join("\n");
const result = Bun.spawnSync(["lake", "env", "lean", "--run", "MedianOracle.lean"], {
  cwd: "formal", stdin: Buffer.from(input + "\n"),
});
if (result.exitCode !== 0) throw new Error(result.stderr.toString() + result.stdout.toString());
const rows = result.stdout.toString().trim().split("\n");
if (rows.length !== samples.length) throw new Error("missing oracle rows");
for (const [i, xs] of samples.entries()) {
  const row = rows[i]!;
  if (!/^-?\d+ [1-9]\d*$/.test(row)) throw new Error(`invalid oracle row ${i}`);
  const [num, den] = row.split(" ").map(BigInt);
  // Integer samples have a half-integer median. Compare the fractions exactly.
  if (BigInt(percentile(xs, 0.5) * 2) * den! !== num! * 2n) {
    throw new Error(`median mismatch seed=${seed} vector=${i} sample=${xs}`);
  }
}
console.log(`verified ${rows.length} Lean median vectors, seed=${seed}`);

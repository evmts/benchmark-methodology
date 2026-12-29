# `benchmark-methodology`

Reusable, controversy-first benchmarking methodology, agent skill ([`SKILL.md`](./SKILL.md)), prompt templates, [Smithers](https://smithers.sh) durable research workflow, machine-checked Lean 4 proofs, and zero-dependency TypeScript statistical & compliance verification library.

## Ecosystem Bridge: Tevm (`evmts/*`) + Smithers

`evmts/benchmark-methodology` bridges two ecosystems:

- **Tevm Ethereum Execution Benchmarking (`evmts/*`):** Defines the shared fairness rules, parity gates, and statistical engine used to benchmark full Ethereum execution clients (Geth, Reth, Nethermind, Besu, Erigon, Ethrex, [ZEVM](https://zevm.sh)) and EVM engines ([Guillotine](https://guillotine.tevm.sh), [`evm2-turbo`](https://github.com/evmts/evm2-turbo)).
- **[Smithers](https://smithers.sh) Durable Orchestration (`smithers/`, `.smithers/`):** Encodes Phase-0 controversy research ([`smithers/research-controversies.flow.tsx`](./smithers/research-controversies.flow.tsx)) and scheduled maintenance ([`.smithers/workflows/gardening.ts`](./.smithers/workflows/gardening.ts)) as durable workflows so multi-hour benchmark campaigns, research syntheses, and tamper-checked verification runs cache completed steps and resume cleanly after interruption.

## Core Principles

1. **Controversy-First Design (Phase 0):** Survey existing public benchmarks and catalog fairness disputes in `research/controversies.md` *before* writing a harness. Under `## Existing suites`, name at least one suite in a list item or table data row before the first `Controversy:` label. Pair each controversy with its own `Countermeasure:`. [`validateControversyLedger`](src/schema.ts) rejects an empty survey even when every dispute has a response.
2. **0-Diff Correctness Parity Gate:** Reject any performance measurement without deterministic semantic parity (`parity.verified === true`, `parity.mismatches === 0`, exact `stateRoot`, `receiptsRoot`, and gas used).
3. **Per-Competitor Champion Agents (`>= 2` Configs):** Assign [`prompts/champion-agent.md`](./prompts/champion-agent.md) to *every* competitor, testing both an official default configuration and at least one tuned configuration with full build/CLI flags and explicit trade-off justifications.
4. **Warm Steady-State vs Cold First-Pass Separation:** Separate and report both regimes (including page-cache-dropped Cold I/O vs Warm Steady-State for full nodes).
5. **Statistical Rigor & Transparent Outlier Disclosure:** Aggregate cross-workload ratios with the **geometric mean** (Fleming & Wallace, 1986), report `min`/`p50`/`p95`/`p99`/`max` + `IQR`/`MAD`, gate regressions with non-parametric **Mann-Whitney U**, **Cliff's delta**, and seeded **bootstrap CIs**, and disclose Tukey/MAD outliers without silently discarding them.
6. **Pinned Hardware & External RSS:** Pin CPU cores (`taskset`), measure Peak RSS externally via `cgroup v2` (`memory.peak`) or `wait4(pid).ru_maxrss`, and disclose full host metadata and commit SHAs.

## Repository Layout

```text
benchmark-methodology/
├── README.md                              # Overview, quickstart, verification, and API reference
├── AGENTS.md                              # Maintainer invariants and jj workflow rules
├── SKILL.md                               # Agent skill (framework guide & anti-gaming rules)
├── METHODOLOGY.md                         # Canonical methodology rules imported downstream
├── spec.md                                # Repository specification
├── .smithers/
│   ├── factory.json                       # Smithers Cloud cron/manual trigger manifest
│   ├── prompts/gardening.md               # Daily gardening prompt
│   └── workflows/gardening.ts             # Smithers Cloud gardening workflow
├── prompts/
│   ├── spec.md                            # Prompt template & placeholder contract
│   ├── champion-agent.md                  # Per-competitor champion prompt template
│   └── research-controversies.md          # Phase-0 landscape & controversy survey prompt
├── smithers/
│   ├── spec.md                            # Smithers workflow specification
│   └── research-controversies.flow.tsx    # Controversy-first research workflow definition
├── src/
│   ├── index.ts                           # Public barrel exports
│   ├── stats.ts                           # Percentiles, Tukey/MAD outliers, geomean, Mann-Whitney U, Cliff's delta, bootstrap CI
│   ├── schema.ts                          # Methodology compliance & controversy-ledger validators
│   └── prompts.ts                         # Fail-closed prompt template renderer
├── formal/
│   ├── spec.md                            # Lean 4 formal verification theorem catalog
│   ├── lean-toolchain                     # Pinned Lean 4 toolchain (v4.35.0)
│   ├── lakefile.toml                      # Zero-dependency Lake build (-DwarningAsError=true)
│   └── BenchmarkMethodologyFormal.lean    # Machine-checked proofs (quantile monotonicity, median bounds, affine equivariance, Fleming-Wallace)
├── bench/
│   └── run.ts                             # Reproducible statistical engine microbenchmarks (warmup + p50/p95/p99/ops/s)
├── scripts/
│   ├── verify-docs.ts                     # Markdown link, SKILL.md frontmatter, spec.md, and placeholder gate
│   └── fuzz.ts                            # Deterministic 2,500-trial adversarial distribution & NaN/Inf fuzzer
└── tests/
    ├── stats.test.ts                      # Unit & edge-case tests for statistical engine
    ├── invariants.test.ts                 # Property-based mathematical & soundness invariant proofs
    ├── schema-and-prompts.test.ts         # Compliance validator, prompt renderer, and flow tests
    └── docs.test.ts                       # Documentation & CLI verification tests
```

## Quickstart & Verification

Requires [Bun](https://bun.sh/) `>= 1.3` (and Lean 4 `v4.35.0` via `elan` for formal proofs).

```bash
bun install
bun run typecheck       # Strict TypeScript check (tsc --noEmit)
bun test                # Unit, schema, prompt, docs, and property-based invariant tests
bun run test:fuzz       # 2,500-trial adversarial distribution fuzzer (heavy tails, zeros, ties, extreme scales, NaN/Inf)
bun run bench           # Reproducible statistical engine microbenchmarks (add -- --smoke for CI mode)
bun run verify:docs     # Verify SKILL.md frontmatter, local links, folder spec.md files, and prompt placeholders
bun run verify:formal   # Build Lean 4 formal proofs (cd formal && lake build --wfail; 0 sorry, 0 custom axioms)
bun run verify          # Run all JS/TS gates (typecheck + test + test:fuzz + bench --smoke + verify:docs)
```

### Cloudflare verification

| Gate | Measured coverage | Replay |
| --- | --- | --- |
| Unit and property tests | 40 tests | `bun test` |
| Lean differential oracle | 4,096 integer samples compared against the exact rational median | `bun run verify:formal && bun scripts/differential.ts` |
| SMT models | 6 satisfiable hypotheses and 6 discharged claims, tied to 6 production spans | `python3 verify/smt/run_smt_suite.py` |
| [Safety audit](./SAFETY.md) | 5 reviewed production modules with zero fingerprint drift | `python3 scripts/check-safety-audit.py` |
| Distribution fuzzing | 2,500 seeded trials in the smoke campaign | `bun run test:fuzz` |
| Microbenchmarks | 5 kernels with first-call timings and interleaved warm samples | `bun run bench -- --smoke` |

The SMT models cover confidence-tail ordering, ratio cancellation, tied ranks, Tukey fences, interleaving, and parity acceptance. The Lean oracle compares exact medians on sorted integer inputs with TypeScript results on the original permutations.

## Formal Verification (`formal/`)

[`formal/BenchmarkMethodologyFormal.lean`](./formal/BenchmarkMethodologyFormal.lean) builds under Lean 4 `v4.35.0` with zero external dependencies, `-DwarningAsError=true`, **0 `sorry`**, and **0 custom axioms** (audited in [`.github/workflows/verify.yml`](./.github/workflows/verify.yml)):

- **Exact Type-7 Quantile Monotonicity** (`quantile_zero`, `quantile_one`, `quantile_monotonicity`): `q₁ ≤ q₂ → quantile xs q₁ ≤ quantile xs q₂`.
- **Median & Summary Bounds** (`quantile_bounds`, `median_bounds`, `summary_quantile_chain`): `min ≤ q1 ≤ p50 ≤ q3 ≤ max`, `p50 ≤ p95 ≤ p99 ≤ max`, and `0 ≤ IQR`.
- **Affine Scale-Equivariance** (`quantile_affine_equivariance`, `iqr_affine_scale`): `quantile (a·X + b) q ≈ a · quantile X q + b` and `iqr (a·X + b) ≈ a · iqr X`.
- **Fleming & Wallace (1986) Baseline-Independence** (`fleming_wallace_ratio_cancellation`, `fleming_wallace_baseline_independence`, `fleming_wallace_reciprocal_symmetry`, `prodQ_scale`, `prodQ_bounds`): `ratioProd A C / ratioProd B C ≈ ratioProd A B` and ranking invariance under arbitrary positive baseline replacement `C → D`.

## Programmatic API

Run [`bun quickstart.ts`](quickstart.ts) from the repository root. It uses the sample report in [tests/report-fixture.ts](tests/report-fixture.ts). Pass your own parsed report to `validateBenchmarkResult` when checking real measurements.

```ts
import {
  compareDistributions,
  detectOutliers,
  geometricMeanSpeedup,
  renderChampionPrompt,
  validateBenchmarkResult,
} from "./src/index.ts";
import { report } from "./tests/report-fixture.ts";

// Compare two latency sample arrays (throws RangeError on empty or non-finite inputs)
const comparison = compareDistributions(
  [12.4, 12.1, 12.8, 12.3, 12.5],
  [9.8, 9.6, 10.1, 9.7, 9.9],
  { direction: "lower-is-better", seed: 42 },
);
const outliers = detectOutliers([9.8, 9.6, 10.1, 9.7, 9.9, 28.4]);
const speedup = geometricMeanSpeedup([12.4, 40.0], [9.8, 25.0], "lower-is-better");

// Render a champion prompt (throws RangeError if minConfigs < 2 or targetRepo is not https://)
const prompt = renderChampionPrompt({
  targetName: "Reth",
  targetRepo: "https://github.com/paradigmxyz/reth",
  minConfigs: 2,
});

// Validate the supplied report. Collect the parity evidence separately.
const check = validateBenchmarkResult(report());
if (!check.valid) {
  throw new Error(check.issues.map((i) => `[${i.rule}] ${i.path}: ${i.message}`).join("\n"));
}
console.log(JSON.stringify({
  medians: [comparison.baselineMedian, comparison.candidateMedian],
  outliers: outliers.outliers.map(item => item.value),
  speedup: Number(speedup.toFixed(2)),
  valid: check.valid,
}));
```

The medians are in milliseconds. The speedup is the geometric mean across two workloads, rounded to two decimal places.

```json
{"medians":[12.4,9.8],"outliers":[28.4],"speedup":1.42,"valid":true}
```

The single-workload comparison and the two-workload speedup answer different questions. For the first workload, the median ratio is 12.4 / 9.8, or about 1.27. With seed 42 and 2,000 resamples, `comparison.ratioCi` gives a 95% bootstrap interval of about 1.22 to 1.31. Record the seed and resample count with the original samples to reproduce the interval. Changing the seed can change its endpoints.

The outlier example adds a 28.4 ms spike at index 5. Keep that observation in the report. Raising both `tukeyK` and `madThreshold` can remove flags, but it cannot flag a new index in the same sample.

The validator checks the report’s declarations. By default it requires at least two configurations, including both `default` and `tuned`. Each needs a verified parity record with zero mismatches, a positive integer count and a nonempty witness. The benchmark runner must compare the actual state roots, receipts and gas use before recording that evidence.

## Ecosystem & Downstream Adopters

| Project | Role |
|---|---|
| **[evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks)** | Full Ethereum execution client suite (`geth`, `reth`, `reth+guillotine`, `reth+evm2`, `nethermind`, `besu`, `erigon`, `ethrex`) over Engine API (`engine_newPayloadV4` + `engine_forkchoiceUpdatedV3`) and EIP-7870 reference hardware profiles, driven by Smithers workflows. |
| **[Guillotine](https://guillotine.tevm.sh)** ([`evmts/guillotine`](https://github.com/evmts/guillotine)) | Cross-EVM interpreter & native JIT benchmark suite (`bench/site/`) built around `@bench/ui` and spec-driven regeneration. |
| **[ZEVM](https://zevm.sh)** | Zig Ethereum execution node evaluated under the full-client Engine API and state-root parity rules. |
| **[`evmts/evm2-turbo`](https://github.com/evmts/evm2-turbo)** | High-performance Rust `alloy-rs/evm2` fork benchmarked head-to-head against Guillotine and `reth+evm2`. |
| **[Smithers](https://smithers.sh)** | Durable workflow runtime executing Phase-0 controversy surveys, multi-config champion loops, and scheduled gardening flows. |

## License

[MIT](./LICENSE) — Copyright (c) 2026 Tevm Inc.

## Tested behavior

The [decision tests](tests/decision-boundaries.test.ts) check that ties remain in the denominator of Cliff’s delta. They also check the median ratio for groups of unequal size and reject a zero observation in the candidate sample. The [report tests](tests/report-properties.test.ts) compare the mid-rank calculation with independent pair counting.

Run from the repository root.

```sh
bun test tests/decision-boundaries.test.ts tests/invariants.test.ts tests/report-properties.test.ts
```

If you change a linked test, update this guide in the same change. [How Smithers checks changes](https://github.com/smithersai/action/blob/201f5da6e2334d60b13ad220f33c391a5403cbab/docs/impact.md)

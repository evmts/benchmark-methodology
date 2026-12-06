# `benchmark-methodology`

Reusable, controversy-first benchmarking methodology, agent skill (`SKILL.md`), prompt templates, Smithers 1.0 research workflow, and zero-dependency TypeScript statistical & compliance verification library shared across EVM and full Ethereum execution client benchmark suites.

Used directly by [evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks) and [evmts/guillotine](https://github.com/evmts/guillotine).

## Core Principles

1. **Controversy-First Design (Phase 0):** Survey existing public benchmarks and catalog fairness disputes in `research/controversies.md` *before* writing a harness. Every documented objection requires an explicit countermeasure.
2. **0-Diff Correctness Parity Gate:** No performance number is valid without deterministic semantic parity (exact `stateRoot`, `receiptsRoot`, and gas used).
3. **Per-Competitor Champion Agents (`>= 2` Configs):** Assign an ambitious champion prompt to *every* competitor, testing both an official default configuration and at least one tuned configuration with full flags and honest trade-off justifications.
4. **Warm Steady-State vs Cold First-Pass Separation:** Always separate and report both regimes (including page-cache-dropped Cold I/O vs Warm Steady-State for full nodes).
5. **Statistical Rigor & Transparent Outlier Disclosure:** Aggregate cross-workload ratios with the **geometric mean** (Fleming & Wallace), report `p50`/`p95`/`p99` + IQR + MAD, test regressions with non-parametric **Mann-Whitney U**, **Cliff's delta**, and seeded **bootstrap CIs**, and disclose Tukey/MAD outliers without silently discarding them.
6. **Pinned Hardware & External RSS:** Pin CPU cores (`taskset`), measure Peak RSS externally via `cgroup v2` (`memory.peak`) or `wait4(pid).ru_maxrss`, and disclose full host metadata and commit SHAs.

## Repository Layout

```text
benchmark-methodology/
├── README.md                              # Overview, quickstart, and CLI/API reference
├── AGENTS.md                              # Maintainer & agent invariants
├── SKILL.md                               # Agent skill (framework guide & anti-gaming rules)
├── METHODOLOGY.md                         # Canonical methodology rules imported downstream
├── spec.md                                # Repository specification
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
│   ├── lean-toolchain                     # Pinned Lean 4 toolchain (v4.32.0)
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

Requires [Bun](https://bun.sh/) `>= 1.3`.

```bash
bun install
bun run typecheck       # Strict TypeScript check (tsc --noEmit)
bun test                # Unit, schema, prompt, docs, and property-based invariant tests
bun run test:fuzz       # 2,500-trial adversarial distribution fuzzer (heavy tails, zeros, ties, extreme scales, NaN/Inf)
bun run bench           # Reproducible statistical engine microbenchmarks (add -- --smoke for CI mode)
bun run verify:docs     # Verify SKILL.md frontmatter, local links, folder spec.md files, and prompt placeholders
bun run verify:formal   # Build Lean 4 formal proofs (cd formal && lake build --wfail; 0 sorry, 0 custom axioms)
bun run verify          # Run all JS/TS gates (typecheck + test + test:fuzz + bench smoke + verify:docs)
```

### Formal Verification (`formal/`)

[`formal/BenchmarkMethodologyFormal.lean`](./formal/BenchmarkMethodologyFormal.lean) provides machine-checked Lean 4 proofs (0 `sorry`, 0 custom axioms, zero external dependencies) covering:

- **Exact R-7 Quantile Monotonicity** (`quantile_monotonicity`): `q₁ ≤ q₂ → quantile xs q₁ ≤ quantile xs q₂`
- **Median & Summary Bounds** (`quantile_bounds`, `median_bounds`, `summary_quantile_chain`): `min ≤ q1 ≤ p50 ≤ q3 ≤ max`, `p50 ≤ p95 ≤ p99 ≤ max`, `0 ≤ IQR`
- **Affine Scale-Equivariance** (`quantile_affine_equivariance`, `iqr_affine_scale`): `quantile (a·X + b) q ≈ a · quantile X q + b` and `iqr (a·X + b) ≈ a · iqr X`
- **Fleming & Wallace (1986) Baseline-Independence** (`fleming_wallace_ratio_cancellation`, `fleming_wallace_baseline_independence`, `fleming_wallace_reciprocal_symmetry`, `prodQ_scale`, `prodQ_bounds`): `ratioProd A C / ratioProd B C ≈ ratioProd A B` and ranking invariance under arbitrary positive baseline replacement `C → D`.

### Programmatic API

```ts
import {
  compareDistributions,
  detectOutliers,
  geometricMeanSpeedup,
  renderChampionPrompt,
  validateBenchmarkResult,
} from "./src/index.ts";

const comparison = compareDistributions(baselineMs, candidateMs, {
  direction: "lower-is-better",
  seed: 42,
});
const outliers = detectOutliers(candidateMs);
const speedup = geometricMeanSpeedup(baselineWorkloads, candidateWorkloads, "lower-is-better");
```

### Downstream Adopters

- **[evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks)** — Full Ethereum execution client benchmark suite (`geth`, `reth`, `reth+guillotine`, `reth+evm2`, `nethermind`, `besu`, `erigon`, `ethrex`) using Engine API `engine_newPayloadV4` + `engine_forkchoiceUpdatedV3` and EIP-7870 reference hardware profiles.
- **[evmts/guillotine](https://github.com/evmts/guillotine)** — Cross-EVM interpreter & JIT benchmark suite (`bench/site/`) built around `@bench/ui` and spec-driven regeneration.

## License

[MIT](./LICENSE) — Copyright (c) 2026 Tevm Inc.

# `formal/` — Lean 4 Formal Verification Specification

## Purpose

Machine-checked mathematical verification (Lean 4 `v4.35.0`, zero external dependencies, `-DwarningAsError=true`) of the core statistical invariants implemented in [`../src/stats.ts`](../src/stats.ts).

## Verified Theorems (`BenchmarkMethodologyFormal.lean`)

1. **`quantile_zero` & `quantile_one`**: Exact Type-7 linear interpolation endpoints (`quantile xs 0 ≈ min(xs)` and `quantile xs 1 ≈ max(xs)`).
2. **`quantile_monotonicity`**: For any sorted non-empty sample list and `0 ≤ q₁ ≤ q₂ ≤ 1`, `quantile xs q₁ ≤ quantile xs q₂`.
3. **`quantile_bounds`, `median_bounds`, & `summary_quantile_chain`**: `min ≤ q1 ≤ p50 ≤ q3 ≤ max`, `p50 ≤ p95 ≤ p99 ≤ max`, and `0 ≤ IQR`.
4. **`quantile_affine_equivariance` & `iqr_affine_scale`**: `quantile (a·X + b) q ≈ a · quantile X q + b` and `iqr (a·X + b) ≈ a · iqr X`. For sample quantiles and IQRs, these laws require `a ≥ 0`, which keeps the mapped list sorted. For negative `a`, the Lean identities hold only positionally, without re-sorting.
5. **`fleming_wallace_ratio_cancellation`**: Exact baseline cancellation `ratioProd A C / ratioProd B C ≈ ratioProd A B` (Fleming & Wallace, 1986).
6. **`fleming_wallace_baseline_independence`**: Exact ranking invariance under arbitrary positive baseline replacement `ratioProd A C ≤ ratioProd B C ↔ ratioProd A D ≤ ratioProd B D`.
7. **`fleming_wallace_reciprocal_symmetry`**: `ratioProd A B * ratioProd B A ≈ 1`.
8. **`prodQ_scale` & `prodQ_bounds`**: Positive homogeneity and `min^n ≤ ∏ X ≤ max^n`.
9. `same_rank_iff`, `interpolation_width` and `singleton_ranks` characterize the ranks selected for interpolation.
10. `odd_median_ranks`, `even_median_ranks` and `complementary_quartile_ranks` give the central and reflected indices for either sample parity.
11. `tail_rank_cutoffs` proves that p95 and p99 use the final order statistic as their upper endpoint exactly through sample sizes 20 and 100, respectively.

## Invariants

- **0 `sorry`** and **0 custom `axiom` declarations** (enforced via Lean metaprogramming audit in CI).
- `cd formal && lake build --wfail` builds both the proof library and the `MedianOracle` executable.

## Check a median

From `formal/`, pass one sorted, nonempty sample per line. Separate integers with a single space.

```sh
printf '1 2 3\n1 2 3 4\n' | lake exe MedianOracle
```

Each output line gives the numerator and denominator of the exact median. The example prints `4 2` and `5 2`, representing 2 and 2.5. Fractions can be unreduced. A blank line, malformed integer, or unsorted sample stops the run. Correct the input and rerun.

From the repository root, run `bun run verify:formal && bun scripts/differential.ts` to compare 4,096 seeded samples against TypeScript.

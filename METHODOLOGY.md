# Canonical Benchmarking Methodology (`METHODOLOGY.md`)

1. **Controversy-First Design:** Run [`smithers/research-controversies.flow.tsx`](./smithers/research-controversies.flow.tsx) before designing any harness. Address every documented fairness criticism explicitly in the harness spec, `research/controversies.md` (validated by `validateControversyLedger`), and UI callouts.
2. **Zero-Diff Verification:** Every benchmarked configuration must pass deterministic correctness verification (exact gas, receipts, and/or `stateRoot`) before any performance number is recorded (`validateBenchmarkResult` enforces `parity.verified === true` and `parity.mismatches === 0`).
3. **Per-Competitor Champion Agents:** Rather than tuning only the author's own system, assign a dedicated [Smithers](https://smithers.sh) champion agent ([`prompts/champion-agent.md`](./prompts/champion-agent.md)) to *every* competitor with an ambitious goal: produce the fastest honest configuration(s) for that competitor, test `>= 2` configurations (official default vs tuned), fix symmetric harness bottlenecks, and write an honest technical justification for the site.
4. **Warm Steady-State vs Cold First-Pass:** Always separate and report both regimes (and for full clients, separate Cold Page-Cache I/O vs Warm Page-Cache vs Full State-Root Commit).
5. **Pinned Hardware & External RSS:** Pin CPU cores (`taskset`), measure Peak RSS externally via OS `wait4` / `cgroup v2`, and disclose host CPU, RAM, NVMe, kernel, and exact commit SHAs.
6. **Statistical Rigor & Transparent Outlier Disclosure:** Aggregate cross-workload speedups strictly with the geometric mean (`geometricMeanSpeedup`), report `p50`/`p95`/`p99` + `IQR`/`MAD` rather than means alone, test run-to-run changes via Mann-Whitney U + Cliff's delta + seeded bootstrap CIs (`compareDistributions`), and disclose outliers (`detectOutliers`) instead of silently dropping tail spikes.
7. **Spec-Driven Regenerable UI:** Separate data-agnostic UI components (`@bench/ui`) from benchmark data (`site-data.json`), document every folder with `spec.md`, always retain the canonical reference baseline (e.g., `geth`) in overview tables/ratios, and track updates via versioned `changelog` entries + `localStorage` returning-visitor notifications.
8. **Try to Reverse the Result:** Before publishing a ranking, race one competitor against itself with the same harness. Publish no ranking unless the whole interval clears that difference. Then change one factor at a time and report every change that reverses or erases the lead:
   - **Order:** alternate competitors, and also run each in a block.
   - **Timer:** time the first execution, and start the clock before setup.
   - **Repeated inputs:** a replay hashes, verifies and parses the same bytes again, so any process-wide cache answers from the second run on. Vary the inputs, or label the result as a cache measurement.
   - **Build:** swap the size, stable-compiler and cache variants of each competitor.
   - **Workload:** run at least one other mix of work.

   Count fresh processes as replicates. Timer samples from one process share its memory layout and compiler state, so they are not independent. [EVM Lab](https://github.com/evmts/benchmarks-tevm-sh/tree/main/lab) runs these checks for EVM engines.

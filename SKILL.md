---
name: benchmark-methodology
description: >
  Rigorous, controversy-aware, Smithers-orchestrated benchmarking methodology
  for systems software, VMs, compilers, and full blockchain execution clients.
  Use when designing a benchmark suite, auditing benchmark fairness, choosing
  the right benchmarking framework, running multi-configuration per-competitor
  champion agents, or building a spec-driven regenerable benchmark website.
---

# Benchmark Methodology Skill

## 1. Phase 0 — Always Research Controversies First
Before writing a single harness line, run [`smithers/research-controversies.flow.tsx`](./smithers/research-controversies.flow.tsx) (using [`prompts/research-controversies.md`](./prompts/research-controversies.md)) to survey existing benchmarks in the domain and explicitly collect **fairness controversies**:
- Where do practitioners argue a benchmark is misleading or rigged?
- Common recurring disputes:
  - **Warm vs Cold asymmetry:** One engine caches parsed/analyzed artifacts while another re-parses every iteration (e.g., `evmone-advanced` re-running `analyze()` per warm call).
  - **Hidden global memoization:** Unlabeled Keccak/hash/state caches or pre-warmed JIT pools.
  - **Hardware / ISA mismatch:** Portable builds vs `-march=native` / `-C target-cpu=native` / BMI2 / ADX / AVX2.
  - **Incomplete work:** Measuring execution-only while skipping state root / trie commitment, DB compaction, RLP decode, or receipt verification.
  - **Missing reference baseline:** Omitting the canonical industry baseline (e.g., `geth` in Ethereum) even in compact overview cards.
  - **Single-config cherry-picking:** Tuning your own engine across 6 configs while running competitors on unoptimized defaults.
  - **Statistical & tail-latency hiding:** Reporting only arithmetic means, aggregating cross-workload speedups with arithmetic mean instead of geometric mean, or silently dropping GC/compaction tail spikes.

## 2. Choosing the Best Benchmarking Framework

| Workload / Measurement | Best Framework | When to Use It | Watch Out For |
|---|---|---|---|
| **Rust microbenchmarks & contract-level loops** | **Criterion.rs** (`criterion`) or **Divan** | Sub-microsecond to multi-millisecond Rust functions needing statistical outlier detection, bootstrap CIs, and regression comparison. | Watch for LLVM dead-code elimination (`black_box`), allocator warm-up, and cross-language FFI overhead when comparing non-Rust engines. |
| **CLI startup, cold-start, and cross-language process timing** | **Hyperfine** (`hyperfine --warmup 1 --runs 5`) | Comparing whole binaries across Rust, Zig, Go, C++, Java, C# with zero harness bias. | Always pair with `/usr/bin/time -v` or OS `wait4(pid).ru_maxrss` for Peak RSS; pin cores with `taskset`. |
| **Multi-language EVM / VM suites (10+ engines)** | **Custom JSON-protocol per-engine runners** (`compare-*`) | Identical JSON workload input, identical warmup/sample loop, external `wait4` RSS, strict 0-diff output & gas parity gate per sample. | Keep the timed loop minimal; never put JSON parsing or DB reset inside the warm timer unless symmetric; always verify warm cache parity across every runner. |
| **Full Ethereum execution clients (sync, payload validation, Engine API)** | **Engine API replay harness** ([ethpandaops/benchmarkoor](https://github.com/ethpandaops/benchmarkoor), [NethermindEth/gas-benchmarks](https://github.com/NethermindEth/gas-benchmarks), custom `engine_newPayloadV4` + `engine_forkchoiceUpdatedV3` driver) + **Prometheus / cgroup v2 / `perf`** | Realistic full-node benchmarking on [EIP-7870](https://eips.ethereum.org/EIPS/eip-7870) reference hardware including state trie / MPT, DB I/O (MDBX/Pebble/RocksDB), RLP, signature recovery, and Engine API latency (`p50`/`p95`/`p99`). | Control page cache (`sync && echo 3 > /proc/sys/vm/drop_caches` for cold I/O vs warm page cache), NVMe wear/thermal throttling, identical pre-synced datadirs, and identical state root verification! |
| **Go engines (`geth`, `gevm`, `erigon`)** | **`testing.B` + `benchstat`** (micro) / **Engine API** (macro) | Idiomatic Go memory allocation profiling (`-benchmem`) and GC sensitivity (`GOGC=100` vs `GOGC=400`, `GOMEMLIMIT`). | Default `GOGC=100` often causes frequent STW GC pauses on high-allocation block replay; always test a GC-tuned config too. |
| **CPU microarchitecture / flamegraphs / cache misses** | **Linux `perf stat` / `perf record` + `samply` / `cargo-flamegraph`** | Diagnosing *why* an engine is faster or slower (IPC, L1i/L1d/LLC misses, branch mispredicts, dTLB misses). | Run on bare metal (never virtualized cloud VMs without PMU counters) with `taskset` core pinning and disabled frequency boost when measuring micro-deltas. |

## 3. Non-Negotiable Rules
1. **0-Diff Parity Gate:** Every single result must verify exact semantic output (`stateRoot`, `receiptsRoot`, gas used). Enforced programmatically via `validateBenchmarkResult` in [`src/schema.ts`](./src/schema.ts).
2. **Multi-Configuration Mandate:** Benchmark `>= 2` configurations for **every** competitor (official default + tuned/native/GC/JIT/DB-tuned), driven by a dedicated **Champion Agent** ([`prompts/champion-agent.md`](./prompts/champion-agent.md)) that tries its hardest for that competitor and justifies every configuration.
3. **Spec-Is-Source UI:** Keep UI components 100% data-agnostic (`packages/ui/spec.md`) and compose benchmark dashboards purely from `site-data.json` + `spec.md` files.
4. **Durable Smithers Orchestration:** Encode research, dependency updates, champion optimization loops, parity gates, changelog generation, and publishing as modular Smithers 1.0 workflows.

## 4. Statistical Rigor & Outlier Disclosure
Latency and block-execution distributions are right-skewed and frequently bimodal (cache hits vs NVMe reads, GC pauses, DB compaction). Follow these quantitative rules implemented in [`src/stats.ts`](./src/stats.ts):
1. **Report Quantiles & Dispersion:** Always report `min`, `p50`, `p95`, `p99`, `max`, `IQR`, and `MAD` alongside sustained throughput (e.g., `MGas/s`).
2. **Geometric Mean for Cross-Workload Speedups:** Never average speedup ratios arithmetically across workloads; use `geometricMeanSpeedup()` so rankings are mathematically invariant to the chosen reference baseline (Fleming & Wallace, 1986).
3. **Non-Parametric Significance Testing:** Use two-sided **Mann-Whitney U** (with tie correction), **Cliff's delta** effect size, and deterministic seeded **bootstrap confidence intervals** (`compareDistributions()`) before claiming a regression or speedup in changelogs.
4. **Disclose Outliers, Never Drop Them Silently:** Flag spikes via Tukey fences (`1.5 * IQR`) and Iglewicz-Hoaglin modified Z-scores (`|M| > 3.5` via `detectOutliers()`) so GC pauses and compaction cliffs remain visible to operators.

## Reference Downstream Adopters
- [evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks) — Full Ethereum execution client suite (Geth, Reth, Nethermind, Besu, Erigon, Ethrex, [ZEVM](https://zevm.sh), and Reth EVM engine swaps).
- [evmts/guillotine](https://github.com/evmts/guillotine) ([guillotine.tevm.sh](https://guillotine.tevm.sh)) — Cross-EVM benchmark suite (`bench/site/`) comparing Guillotine against [`evmts/evm2-turbo`](https://github.com/evmts/evm2-turbo) and other EVM engines.
- [Smithers](https://smithers.sh) — Durable workflow engine orchestrating Phase-0 controversy surveys, multi-config champion loops, and tamper-checked verification campaigns.

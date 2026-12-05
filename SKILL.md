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
Before writing a single harness line, run `smithers/research-controversies.flow.tsx` (using `prompts/research-controversies.md`) to survey existing benchmarks in the domain and explicitly collect **fairness controversies**:
- Where do practitioners argue a benchmark is misleading or rigged?
- Common recurring disputes:
  - **Warm vs Cold asymmetry:** One engine caches parsed/analyzed artifacts while another re-parses every iteration (e.g., `evmone-advanced` re-running `analyze()` per warm call).
  - **Hidden global memoization:** Unlabeled Keccak/hash/state caches or pre-warmed JIT pools.
  - **Hardware / ISA mismatch:** Portable builds vs `-march=native` / `-C target-cpu=native` / BMI2 / ADX / AVX2.
  - **Incomplete work:** Measuring execution-only while skipping state root / trie commitment, DB compaction, RLP decode, or receipt verification.
  - **Missing reference baseline:** Omitting the canonical industry baseline (e.g., `geth` in Ethereum) even in compact overview cards.
  - **Single-config cherry-picking:** Tuning your own engine across 6 configs while running competitors on unoptimized defaults.

## 2. Choosing the Best Benchmarking Framework

| Workload / Measurement | Best Framework | When to Use It | Watch Out For |
|---|---|---|---|
| **Rust microbenchmarks & contract-level loops** | **Criterion.rs** (`criterion`) or **Divan** | Sub-microsecond to multi-millisecond Rust functions needing statistical outlier detection, bootstrap CIs, and regression comparison. | Watch for LLVM dead-code elimination (`black_box`), allocator warm-up, and cross-language FFI overhead when comparing non-Rust engines. |
| **CLI startup, cold-start, and cross-language process timing** | **Hyperfine** (`hyperfine --warmup 1 --runs 5`) | Comparing whole binaries across Rust, Zig, Go, C++, Java, C# with zero harness bias. | Always pair with `/usr/bin/time -v` or OS `wait4(pid).ru_maxrss` for Peak RSS; pin cores with `taskset`. |
| **Multi-language EVM / VM suites (10+ engines)** | **Custom JSON-protocol per-engine runners** (`compare-*`) | Identical JSON workload input, identical warmup/sample loop, external `wait4` RSS, strict 0-diff output & gas parity gate per sample. | Keep the timed loop minimal; never put JSON parsing or DB reset inside the warm timer unless symmetric; always verify warm cache parity across every runner. |
| **Full Ethereum execution clients (sync, payload validation, Engine API)** | **Engine API replay harness** (`ethpandaops/benchmarkoor`, `gas-benchmarks`, custom `engine_newPayloadV4` driver) + **Prometheus / cgroup v2 / `perf`** | Realistic full-node benchmarking including state trie / MPT / Verkle, DB I/O (MDBX/Pebble/RocksDB), RLP, signature recovery, and Engine API latency (`p50`/`p95`/`p99`). | Control page cache (`echo 3 > /proc/sys/vm/drop_caches` for cold I/O vs warm page cache), NVMe wear/thermal throttling, identical pre-synced datadirs, and identical state root verification! |
| **Go engines (`geth`, `gevm`, `erigon`)** | **`testing.B` + `benchstat`** (micro) / **Engine API** (macro) | Idiomatic Go memory allocation profiling (`-benchmem`) and GC sensitivity (`GOGC=100` vs `GOGC=400`, `GOMEMLIMIT`). | Default `GOGC=100` often causes frequent STW GC pauses on high-allocation block replay; always test a GC-tuned config too. |
| **CPU microarchitecture / flamegraphs / cache misses** | **Linux `perf stat` / `perf record` + `samply` / `cargo-flamegraph`** | Diagnosing *why* an engine is faster or slower (IPC, L1i/L1d/LLC misses, branch mispredicts, dTLB misses). | Run on bare metal (never virtualized cloud VMs without PMU counters) with `taskset` core pinning and disabled frequency boost when measuring micro-deltas. |

## 3. Non-Negotiable Rules
1. **0-Diff Parity Gate:** Every single result must verify exact semantic output (state root, receipts, gas used).
2. **Multi-Configuration Mandate:** Benchmark `>= 2` configurations for **every** competitor (default + tuned/native/GC/JIT/DB-tuned), driven by a dedicated **Champion Agent** (`prompts/champion-agent.md`) that tries its hardest for that competitor and justifies every configuration.
3. **Spec-Is-Source UI:** Keep UI components 100% data-agnostic (`packages/ui/spec.md`) and compose benchmark dashboards purely from `site-data.json` + `spec.md` files.
4. **Durable Smithers Orchestration:** Encode research, dependency updates, champion optimization loops, parity gates, changelog generation, and publishing as modular Smithers 1.0 workflows.

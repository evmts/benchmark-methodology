# Prompt: Research Existing Benchmarks & Fairness Controversies (`{{DOMAIN}}`)

Survey all existing public benchmarks, blog posts, GitHub issues, PRs, X/Twitter threads, and academic/protocol reports for **{{DOMAIN}}**.

## Required Output (`research/controversies.md`)
1. **Landscape Survey:** List every major existing benchmark suite, harness, and hardware spec (e.g., gas-benchmarks, benchmarkoor, EIP-7870, client sync benches), what each measures, and its strengths/blind spots.
2. **Controversy & Fairness Ledger:** Explicitly catalog every public argument where engineers disputed benchmark fairness:
   - What was disputed (e.g., warm vs cold cache, state-root skipping, DB compaction/pruning, single-config cherry-picking, `-march=native` asymmetry, Go `GOGC`, JVM/JIT warmup, hardware/NVMe variance)?
   - Who raised the objection and what valid technical point did they make?
   - **Our Harness Countermeasure:** Concrete engineering rule our benchmark suite adopts to eliminate or transparently disclose that exact issue.
3. **Framework Recommendation:** Recommend the best measurement framework(s) for each layer (micro, Engine API payload validation, full-block sync, I/O/RSS/CPU profiling) following `benchmark-methodology/SKILL.md`.

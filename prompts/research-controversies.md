# Prompt: Research Existing Benchmarks & Fairness Controversies (`{{DOMAIN}}`)

Survey all existing public benchmarks, blog posts, GitHub issues, PRs, X/Twitter threads, and academic/protocol reports for **{{DOMAIN}}**.

## Required Ledger Format
Save the ledger to `{{OUTPUT_PATH}}`. Use an H1 title and a `##` landscape heading. Under that heading, list at least one existing suite in a list item or table data row before describing disputes. Give every dispute a `Controversy:` label with a description, followed by an `Our Harness Countermeasure:` label with a concrete rule. Keep the labels shown below so `validateControversyLedger` can check the file.

```markdown
# Benchmark controversies in {{DOMAIN}}

## 1. Landscape Survey
- **Suite name:** What it measures, its hardware spec, strengths, and blind spots.

## 2. Controversy & Fairness Ledger
1. **Short dispute title**
   - **Controversy:** What was disputed, who raised it, and their valid technical point.
   - **Our Harness Countermeasure:** The concrete rule our suite adopts.

## 3. Framework Recommendation
- **Layer:** Recommended framework and why.
```

## Research checklist
1. **Landscape Survey:** List every major existing benchmark suite, harness, and hardware spec (e.g., gas-benchmarks, benchmarkoor, EIP-7870, client sync benches), what each measures, and its strengths/blind spots.
2. **Controversy & Fairness Ledger:** Explicitly catalog every public argument where engineers disputed benchmark fairness:
   - **Controversy:** What was disputed (e.g., warm vs cold cache, state-root skipping, DB compaction/pruning, single-config cherry-picking, `-march=native` asymmetry, Go `GOGC`, JVM/JIT warmup, hardware/NVMe variance)?
   - Who raised the objection and what valid technical point did they make?
   - **Our Harness Countermeasure:** Concrete engineering rule our benchmark suite adopts to eliminate or transparently disclose that exact issue.
3. **Framework Recommendation:** Recommend the best measurement framework(s) for each layer (micro, Engine API payload validation, full-block sync, I/O/RSS/CPU profiling) following `benchmark-methodology/SKILL.md`.

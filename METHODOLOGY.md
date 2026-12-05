# Canonical Benchmarking Methodology (`METHODOLOGY.md`)

1. **Controversy-First Design:** Run `smithers/research-controversies.flow.tsx` before designing any harness. Address every documented fairness criticism explicitly in the harness spec and UI callouts.
2. **Zero-Diff Verification:** Every benchmarked configuration must pass deterministic correctness verification (exact gas, receipts, and/or state root) before any performance number is recorded.
3. **Per-Competitor Champion Agents:** Rather than tuning only the author's own system, assign a dedicated Smithers champion agent to *every* competitor with an ambitious goal: produce the fastest honest configuration(s) for that competitor, test `>= 2` configurations (default vs tuned), fix symmetric harness bottlenecks, and write an honest technical justification for the site.
4. **Warm Steady-State vs Cold First-Pass:** Always separate and report both regimes (and for full clients, separate Cold Page-Cache I/O vs Warm Page-Cache vs Full State-Root Commit).
5. **Pinned Hardware & External RSS:** Pin CPU cores (`taskset`), measure Peak RSS externally via OS `wait4` / cgroups, and disclose host CPU, RAM, NVMe, kernel, and exact commit SHAs.
6. **Spec-Driven Regenerable UI:** Separate data-agnostic UI components (`@bench/ui`) from benchmark data (`site-data.json`), document every folder with `spec.md`, and track updates via versioned `changelog` entries + `localStorage` returning-visitor notifications.

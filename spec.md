# `benchmark-methodology` — Repository Specification

Reusable benchmarking skill, canonical methodology, prompt templates, [Smithers](https://smithers.sh) durable research workflow, Lean 4 formal proofs, and zero-dependency TypeScript statistical & compliance verification library shared across `evmts/*` Ethereum execution client and EVM benchmark repositories (including [evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks), [evmts/guillotine](https://github.com/evmts/guillotine), [ZEVM](https://zevm.sh), and [evmts/evm2-turbo](https://github.com/evmts/evm2-turbo)).

## Components

- [`README.md`](./README.md): Repository overview, Tevm + Smithers ecosystem bridge, verification commands, and programmatic API guide.
- [`AGENTS.md`](./AGENTS.md): Maintainer invariants and `jj` workflow rules.
- [`SKILL.md`](./SKILL.md): Agent skill documenting framework selection, anti-gaming rules, statistical rigor, and controversy-first benchmarking.
- [`METHODOLOGY.md`](./METHODOLOGY.md): Canonical methodology imported by downstream benchmark repos.
- [`.smithers/factory.json`](./.smithers/factory.json) & [`.smithers/workflows/gardening.ts`](./.smithers/workflows/gardening.ts): Smithers Cloud daily gardening workflow and trigger manifest.
- [`prompts/spec.md`](./prompts/spec.md), [`prompts/research-controversies.md`](./prompts/research-controversies.md), [`prompts/champion-agent.md`](./prompts/champion-agent.md): Prompt templates and placeholder contracts.
- [`smithers/spec.md`](./smithers/spec.md), [`smithers/research-controversies.flow.tsx`](./smithers/research-controversies.flow.tsx): Smithers durable workflow that executes controversy research and names the destination for structured findings (default `research/controversies.md`).
- [`src/`](./src/index.ts): Zero-dependency TypeScript statistical engine (`stats.ts`), methodology compliance validator (`schema.ts`), and fail-closed prompt renderer (`prompts.ts`).
- [`formal/`](./formal/spec.md): Lean 4 `v4.35.0` zero-dependency formal proofs ([`BenchmarkMethodologyFormal.lean`](./formal/BenchmarkMethodologyFormal.lean)) of quantile monotonicity, median bounds, affine equivariance, and Fleming-Wallace baseline independence.
- [`bench/run.ts`](./bench/run.ts): Reproducible microbenchmark suite for the statistical engine (`--smoke` supported for CI).
- [`scripts/fuzz.ts`](./scripts/fuzz.ts) & [`scripts/verify-docs.ts`](./scripts/verify-docs.ts): Deterministic 2,500-trial adversarial statistical fuzzer and documentation/placeholder integrity gate.
- `tests/`: Unit, edge-case, documentation, and deterministic seeded property-based invariant verification suites (`bun run verify`).

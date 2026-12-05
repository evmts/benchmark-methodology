# `benchmark-methodology` — Repository Specification

Reusable benchmarking skill, canonical methodology, prompt templates, Smithers 1.0 research workflow, and zero-dependency TypeScript statistical & compliance verification library shared across EVM and full-client benchmark repositories (such as [evmts/evm-client-benchmarks](https://github.com/evmts/evm-client-benchmarks)).

## Components
- [`README.md`](./README.md): Repository overview, verification commands, and programmatic API guide.
- [`AGENTS.md`](./AGENTS.md): Maintainer invariants and `jj` workflow rules.
- [`SKILL.md`](./SKILL.md): Agent skill documenting framework selection, anti-gaming rules, statistical rigor, and controversy-first benchmarking.
- [`METHODOLOGY.md`](./METHODOLOGY.md): Canonical methodology imported by downstream benchmark repos.
- [`prompts/spec.md`](./prompts/spec.md), [`prompts/research-controversies.md`](./prompts/research-controversies.md), [`prompts/champion-agent.md`](./prompts/champion-agent.md): Prompt templates and placeholder contracts.
- [`smithers/spec.md`](./smithers/spec.md), [`smithers/research-controversies.flow.tsx`](./smithers/research-controversies.flow.tsx): Smithers 1.0 durable workflow that executes controversy research and saves structured findings to `research/controversies.md`.
- [`src/`](./src/index.ts): Zero-dependency TypeScript statistical engine (`stats.ts`), methodology compliance validator (`schema.ts`), and fail-closed prompt renderer (`prompts.ts`).
- [`scripts/verify-docs.ts`](./scripts/verify-docs.ts): Automated gate verifying `SKILL.md` frontmatter, local Markdown links, folder `spec.md` coverage, and prompt placeholders.
- `tests/`: Unit, edge-case, documentation, and deterministic seeded property-based invariant verification suites (`bun run verify`).

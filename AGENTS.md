# AGENTS.md — `evmts/benchmark-methodology`

## Repository Role
Canonical benchmarking methodology, agent skill (`SKILL.md`), prompt templates (`prompts/`), Smithers research workflow (`smithers/`), and statistical/compliance verification library (`src/`) shared across `evmts` benchmark suites (including `evmts/evm-client-benchmarks` and `evmts/guillotine`).

## Non-Negotiable Invariants
1. **Spec-Is-Source:** Keep `spec.md` present and accurate in the repository root, `prompts/spec.md`, and `smithers/spec.md`.
2. **Fail-Closed Verification:** Never weaken `src/schema.ts` parity/multi-config/quantile checks or `src/prompts.ts` unreplaced-placeholder guards.
3. **Deterministic Statistics:** All randomized statistical routines (such as `bootstrapMedianRatioCI`) must accept an explicit PRNG seed and produce reproducible outputs across runs.
4. **No Broken Links or Template Drift:** Every change to `SKILL.md`, `METHODOLOGY.md`, `README.md`, or `prompts/*.md` must pass `bun run verify:docs`.
5. **Preserve Public Flow Paths:** Downstream repos reference `SKILL.md`, `METHODOLOGY.md`, `prompts/research-controversies.md`, `prompts/champion-agent.md`, and `smithers/research-controversies.flow.tsx` by path—do not rename them without updating downstream adopters.

## Required Verification Before Pushing
```bash
bun run verify
```
This runs:
- `bun run typecheck` (`tsc --noEmit` with strict TypeScript flags)
- `bun test` (unit, schema, prompt, docs, and property-based mathematical invariant suites)
- `bun run verify:docs` (Markdown link checker, `SKILL.md` frontmatter, folder `spec.md`, and prompt placeholder audit)

## VCS Workflow
Use Jujutsu (`jj`) rather than raw `git` commands:
```bash
jj describe -m "feat: ..."
jj bookmark set main -r @
jj git push --bookmark main
```

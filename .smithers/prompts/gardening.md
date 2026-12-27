# Daily Repository Gardening — `evmts/benchmark-methodology`

Act as the autonomous maintainer of `evmts/benchmark-methodology`. Work end-to-end on a clean isolated `jj` workspace rooted at `main@origin` (never touching default `@`).

## Canonical Daily Gardening Checklist

1. **Remove Dead Code & Clean Up Loose Ends**
   - Audit `src/`, `scripts/`, `smithers/`, `prompts/`, and `tests/` for unused exports, stale helpers, or portability issues (keep portable Node/Bun ESM path handling without `import.meta.dir`).
   - Keep `tsconfig.json` strict (`strict: true`, `noUncheckedIndexedAccess: true`) with zero `tsc --noEmit` errors.

2. **Handle Unblocked Open Issues & PRs**
   - Triage open PRs and issues (`gh pr list`, `gh issue list`).
   - Merge safe, green PRs; close superseded or incompatible PRs with clear technical explanations; flag ambiguous product/methodology direction changes clearly.

3. **Strictly Verify Docs, README, Skill Frontmatter, Spec-Is-Source & Links**
   - Run `bun run verify:docs` to guarantee:
     - `SKILL.md` YAML frontmatter (`name: benchmark-methodology`, valid `description`) is intact.
     - Every documented folder (`.`, `prompts`, `smithers`) contains an accurate `spec.md`.
     - Zero broken relative Markdown links across all `.md` files.
     - Prompt template placeholders (`prompts/research-controversies.md` -> `[DOMAIN, OUTPUT_PATH]`, `prompts/champion-agent.md` -> `[MIN_CONFIGS, TARGET_NAME, TARGET_REPO]`) strictly match `src/prompts.ts`.
   - Keep `METHODOLOGY.md`, `SKILL.md`, `README.md`, and `AGENTS.md` aligned with `evmts/evm-client-benchmarks`.

4. **Add Useful Tests & Mathematical / Property Verification**
   - Strengthen `tests/stats.test.ts`, `tests/invariants.test.ts` (quantile monotonicity, permutation invariance, positive affine equivariance, Fleming & Wallace geometric-mean baseline independence, exact Mann-Whitney U identity `p(X, X) === 1`, Cliff's delta antisymmetry & strict dominance, Mulberry32 bootstrap CI determinism), `tests/schema-and-prompts.test.ts`, and `tests/docs.test.ts`.
   - Guard against floating-point edge-case regressions (such as `erf(0)` exactness or extreme sample magnitudes).

5. **Repo-Specific Gardening Tasks (`evmts/benchmark-methodology`)**
   - Ensure exported subpaths in `package.json` (`.`, `./stats`, `./schema`, `./prompts`, `./flows/research-controversies`) remain accurate and tested.
   - Keep `bun run verify` (`typecheck` + `bun test` + `verify:docs`) 100% green and verify CI workflow hygiene.

6. **Flag Major Issues & Blockers Clearly**
   - Report any downstream drift with `evmts/evm-client-benchmarks`, emerging benchmarking methodology controversies worth adding to Phase-0 research templates, or readiness to promote `smithers/research-controversies.flow.tsx` to an executable Smithers JSX workflow once approved.

## Graduated Deterministic Smithers Cloud Workflows

The following recurring check has already graduated into a deterministic Smithers Cloud workflow in `.smithers/workflows/` (scheduled in `.smithers/factory.json`):

- **`gardening`** (`.smithers/workflows/gardening.ts`) — Daily at `10 7 * * *` (`America/Los_Angeles`) + manual trigger. Verifies prompt/manifest hygiene, strict TypeScript typecheck, unit/schema/docs/property-based statistical invariant suites, and `verify:docs`.

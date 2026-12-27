# `smithers/` — Reusable Smithers 1.0 Research Workflow

Contains the portable Phase-0 workflow definition imported or mirrored by downstream benchmark repositories before harness implementation.

## Flows
- **`smithers/research-controversies.flow.tsx`**:
  - Exports `createControversyResearchFlow(domain, outputPath?)` and a default export configured for `"Full Ethereum Execution Clients"`.
  - Uses `renderControversyResearchPrompt` from `../src/prompts.ts` to guarantee zero unreplaced placeholders.
  - Names `outputPath` (default `research/controversies.md`) in both the stage metadata and the prompt as the destination for structured findings, which downstream repos validate with `validateControversyLedger` (`src/schema.ts`).

## Verification
- Type-checked under `bun run typecheck` (`tsc --noEmit`).
- Exercised by `tests/schema-and-prompts.test.ts` to verify default export structure, custom domain interpolation, and zero leftover placeholders.

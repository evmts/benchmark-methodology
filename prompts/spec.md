# `prompts/` — Reusable Benchmark Prompt Templates

Prompt templates are plain Markdown files with explicit `{{UPPER_SNAKE_CASE}}` placeholders rendered through `src/prompts.ts` (`renderTemplate`).

## Templates & Required Placeholders

| Template | Renderer | Required Placeholders | Enforced Constraints |
|---|---|---|---|
| `prompts/research-controversies.md` | `renderControversyResearchPrompt(domain, outputPath?)` | `{{DOMAIN}}`, `{{OUTPUT_PATH}}` | Non-empty domain name and output path (default `research/controversies.md`) |
| `prompts/champion-agent.md` | `renderChampionPrompt({ targetName, targetRepo, minConfigs })` | `{{TARGET_NAME}}`, `{{TARGET_REPO}}`, `{{MIN_CONFIGS}}` | `https://` repo URL; integer `minConfigs >= 2` |

## Invariants
- Zero unreplaced `{{...}}` tokens may survive template rendering (`renderTemplate` fails closed).
- `scripts/verify-docs.ts` renders each template with values for exactly the required keys. Missing or extra keys and unresolved tokens such as `{{extra}}` or `{{ EXTRA }}` fail verification.

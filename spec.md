# `benchmark-methodology` — Repository Specification

Reusable benchmarking skill, methodology, prompt templates, and Smithers 1.0 research workflow shared across EVM and full-client benchmark repositories.

- `SKILL.md`: Agent skill documenting framework selection, anti-gaming rules, and controversy-first benchmarking.
- `METHODOLOGY.md`: Canonical methodology imported by downstream benchmark repos.
- `prompts/research-controversies.md`: Prompt for surveying existing benchmarks and fairness disputes.
- `prompts/champion-agent.md`: Reusable per-competitor champion prompt template.
- `smithers/research-controversies.flow.tsx`: Smithers 1.0 durable workflow that executes controversy research and saves structured findings to `research/controversies.md`.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const PROMPTS_DIR = resolve(MODULE_DIR, "../prompts");

const PLACEHOLDER_RE = /\{\{([A-Z0-9_]+)\}\}/g;
// Any `{{...}}` token, including spaced or lowercase ones that cannot be rendered.
const TOKEN_RE = /\{\{[^{}]*\}\}/g;
const HTTPS_URL_RE = /^https:\/\/[a-zA-Z0-9.-]+(\/[^\s]*)?$/;

export interface ChampionPromptParams {
  readonly targetName: string;
  readonly targetRepo: string;
  readonly minConfigs: number;
}

/**
 * Extracts the unique sorted set of `{{PLACEHOLDER}}` names in a prompt template.
 */
export function extractPlaceholders(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER_RE)) {
    if (match[1]) {
      found.add(match[1]);
    }
  }
  return [...found].sort();
}

/**
 * Interpolates `{{KEY}}` placeholders and fails closed if any placeholder remains
 * unreplaced or if an unknown/empty replacement value is provided.
 */
export function renderTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  const required = extractPlaceholders(template);
  for (const key of required) {
    const val = values[key];
    if (val === undefined || val.trim().length === 0) {
      throw new Error(`Missing or empty value for prompt placeholder {{${key}}}`);
    }
  }
  const unknown = Object.keys(values).filter((key) => !required.includes(key));
  if (unknown.length > 0) {
    throw new Error(`Unknown prompt placeholder value(s): ${unknown.join(", ")}`);
  }

  // A callback keeps `$` sequences literal; one pass never expands inserted values.
  const rendered = template.replace(PLACEHOLDER_RE, (_token, key: string) => values[key]!);

  const leftover = rendered.match(TOKEN_RE) ?? [];
  if (leftover.length > 0) {
    throw new Error(`Unreplaced prompt placeholder(s) remain: ${leftover.join(", ")}`);
  }

  return rendered;
}

export function renderControversyResearchPrompt(
  domain: string,
  outputPath = "research/controversies.md",
): string {
  if (!domain || domain.trim().length === 0) {
    throw new RangeError("domain must be a non-empty string");
  }
  const tpl = readFileSync(resolve(PROMPTS_DIR, "research-controversies.md"), "utf8");
  return renderTemplate(tpl, { DOMAIN: domain.trim(), OUTPUT_PATH: outputPath.trim() });
}

export function renderChampionPrompt(params: ChampionPromptParams): string {
  if (!params.targetName || params.targetName.trim().length === 0) {
    throw new RangeError("targetName must be a non-empty string");
  }
  if (!HTTPS_URL_RE.test(params.targetRepo)) {
    throw new RangeError(`targetRepo must be a valid https:// URL, got "${params.targetRepo}"`);
  }
  if (!Number.isInteger(params.minConfigs) || params.minConfigs < 2) {
    throw new RangeError(`minConfigs must be an integer >= 2 (multi-configuration mandate), got ${params.minConfigs}`);
  }
  const tpl = readFileSync(resolve(PROMPTS_DIR, "champion-agent.md"), "utf8");
  return renderTemplate(tpl, {
    TARGET_NAME: params.targetName.trim(),
    TARGET_REPO: params.targetRepo.trim(),
    MIN_CONFIGS: String(params.minConfigs),
  });
}

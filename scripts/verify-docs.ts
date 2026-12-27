#!/usr/bin/env bun
/**
 * Verifies documentation integrity for evmts/benchmark-methodology:
 *   1. SKILL.md YAML frontmatter contains valid name and description.
 *   2. Every local relative Markdown link resolves to an existing file.
 *   3. Every documented repository folder contains a spec.md (Spec-Is-Source rule).
 *   4. Prompt templates declare the exact placeholders expected by src/prompts.ts.
 *
 * Usage:
 *   bun scripts/verify-docs.ts [--help]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractPlaceholders } from "../src/prompts.ts";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`verify-docs — Validate Markdown links, SKILL.md frontmatter, folder specs, and prompt templates

Usage:
  bun scripts/verify-docs.ts [options]

Options:
  -h, --help    Show this help message`);
  process.exit(0);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const errors: string[] = [];

function collectMarkdownFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".git" || entry === ".jj" || entry === ".smithers" || entry === ".lake") {
      continue;
    }
    const full = resolve(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectMarkdownFiles(full));
    } else if (entry.endsWith(".md")) {
      out.push(full);
    }
  }
  return out;
}

// 1. Validate SKILL.md frontmatter
const skillPath = resolve(ROOT, "SKILL.md");
if (!existsSync(skillPath)) {
  errors.push("Missing SKILL.md at repository root");
} else {
  const skill = readFileSync(skillPath, "utf8");
  const fmMatch = skill.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fmMatch) {
    errors.push("SKILL.md is missing YAML frontmatter (--- ... ---)");
  } else {
    const fm = fmMatch[1] ?? "";
    if (!/^name:\s*benchmark-methodology\s*$/m.test(fm)) {
      errors.push('SKILL.md frontmatter must declare "name: benchmark-methodology"');
    }
    if (!/^description:\s*/m.test(fm)) {
      errors.push("SKILL.md frontmatter must declare a description");
    }
  }
}

// 2. Validate required spec.md files per folder
const requiredSpecDirs = [".", "formal", "prompts", "smithers"];
for (const dir of requiredSpecDirs) {
  const specFile = resolve(ROOT, dir, "spec.md");
  if (!existsSync(specFile)) {
    errors.push(`Missing required spec.md in folder "${dir}"`);
  }
}

// 3. Validate local relative Markdown links across all .md files
const mdFiles = collectMarkdownFiles(ROOT);
const LINK_RE = /\[[^\]]+\]\(([^)]+)\)/g;

for (const file of mdFiles) {
  const content = readFileSync(file, "utf8");
  for (const match of content.matchAll(LINK_RE)) {
    const rawTarget = match[1]?.trim() ?? "";
    if (
      rawTarget.length === 0 ||
      rawTarget.startsWith("http://") ||
      rawTarget.startsWith("https://") ||
      rawTarget.startsWith("mailto:") ||
      rawTarget.startsWith("#")
    ) {
      continue;
    }
    const [targetPath] = rawTarget.split("#");
    if (!targetPath) continue;
    const resolved = resolve(dirname(file), targetPath);
    if (!existsSync(resolved)) {
      errors.push(`Broken local link in ${file.slice(ROOT.length + 1)}: "${rawTarget}"`);
    }
  }
}

// 4. Validate prompt placeholders match renderers
const expectedPlaceholders: Record<string, string[]> = {
  "prompts/research-controversies.md": ["DOMAIN", "OUTPUT_PATH"],
  "prompts/champion-agent.md": ["MIN_CONFIGS", "TARGET_NAME", "TARGET_REPO"],
};

for (const [relPath, expected] of Object.entries(expectedPlaceholders)) {
  const full = resolve(ROOT, relPath);
  if (!existsSync(full)) {
    errors.push(`Missing prompt template: ${relPath}`);
    continue;
  }
  const actual = extractPlaceholders(readFileSync(full, "utf8"));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(
      `Placeholder mismatch in ${relPath}: expected [${expected.join(", ")}], got [${actual.join(", ")}]`,
    );
  }
}

if (errors.length > 0) {
  console.error(`verify-docs FAILED (${errors.length} issue(s)):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`verify-docs OK: checked ${mdFiles.length} Markdown files, SKILL.md frontmatter, folder specs, and prompt placeholders.`);

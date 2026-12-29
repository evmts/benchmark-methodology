/**
 * Canonical schema and compliance validators enforcing the non-negotiable
 * benchmarking rules defined in METHODOLOGY.md and SKILL.md.
 */

export interface ParityEvidence {
  readonly verified: boolean;
  readonly mismatches: number;
  readonly checkedItems: number;
  readonly witness: string;
}

export interface RegimeMetrics {
  readonly minMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly maxMs: number;
  readonly peakRssBytes: number;
  readonly throughput?: number;
  readonly samples?: number;
}

export interface ConfigurationResult {
  readonly id: string;
  readonly role: "default" | "tuned";
  readonly label: string;
  readonly commitSha: string;
  readonly version: string;
  readonly buildFlags: readonly string[];
  readonly cliFlags: readonly string[];
  readonly justification: string;
  readonly parity: ParityEvidence;
  readonly warm: RegimeMetrics;
  readonly cold?: RegimeMetrics;
}

export interface HostMetadata {
  readonly cpuModel: string;
  readonly ramGiB: number;
  readonly storage: string;
  readonly kernel: string;
  readonly cpuPinned: boolean;
  readonly externalRssMethod: string;
}

export interface BenchmarkResultFile {
  readonly schemaVersion: "1.0";
  readonly targetId: string;
  readonly targetName: string;
  readonly targetRepo: string;
  readonly recordedAt: string;
  readonly host: HostMetadata;
  readonly configs: readonly ConfigurationResult[];
}

export interface ValidationIssue {
  readonly rule:
    | "schema"
    | "zero_diff_parity"
    | "multi_config"
    | "warm_cold_separation"
    | "host_disclosure"
    | "quantile_monotonicity"
    | "controversy_ledger";
  readonly path: string;
  readonly message: string;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}

export interface ValidateOptions {
  readonly minConfigs?: number;
  readonly requireCold?: boolean;
  readonly requireReferenceBaselineInSuite?: string;
}

const HTTPS_URL_RE = /^https:\/\/[a-zA-Z0-9.-]+(\/[^\s]*)?$/;
const COMMIT_SHA_RE = /^[0-9a-f]{7,40}$/i;
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isIsoTimestamp(v: string): boolean {
  const match = ISO_TIMESTAMP_RE.exec(v);
  if (!match) return false;
  // Day 0 of the following month is the last day of this one.
  const lastDay = new Date(0);
  lastDay.setUTCFullYear(Number(match[1]), Number(match[2]), 0);
  return Number(match[3]) <= lastDay.getUTCDate();
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function isNonNegativeFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

function validateRegime(
  regime: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (typeof regime !== "object" || regime === null) {
    issues.push({ rule: "schema", path, message: "regime metrics must be an object" });
    return;
  }
  const r = regime as Record<string, unknown>;
  const fields = ["minMs", "p50Ms", "p95Ms", "p99Ms", "maxMs"] as const;
  let allNumeric = true;
  for (const field of fields) {
    if (!isNonNegativeFinite(r[field])) {
      allNumeric = false;
      issues.push({
        rule: "schema",
        path: `${path}.${field}`,
        message: `${field} must be a non-negative finite number`,
      });
    }
  }
  if (allNumeric) {
    const minMs = r.minMs as number;
    const p50Ms = r.p50Ms as number;
    const p95Ms = r.p95Ms as number;
    const p99Ms = r.p99Ms as number;
    const maxMs = r.maxMs as number;
    if (!(minMs <= p50Ms && p50Ms <= p95Ms && p95Ms <= p99Ms && p99Ms <= maxMs)) {
      issues.push({
        rule: "quantile_monotonicity",
        path,
        message: `quantiles must be monotonic: min (${minMs}) <= p50 (${p50Ms}) <= p95 (${p95Ms}) <= p99 (${p99Ms}) <= max (${maxMs})`,
      });
    }
  }
  if (!isPositiveFinite(r.peakRssBytes)) {
    issues.push({
      rule: "host_disclosure",
      path: `${path}.peakRssBytes`,
      message: "external peakRssBytes must be a strictly positive finite integer/number",
    });
  }
  if (r.throughput !== undefined && !isPositiveFinite(r.throughput)) {
    issues.push({
      rule: "schema",
      path: `${path}.throughput`,
      message: "throughput must be a strictly positive finite number when provided",
    });
  }
  if (r.samples !== undefined && (!Number.isInteger(r.samples) || (r.samples as number) < 1)) {
    issues.push({
      rule: "schema",
      path: `${path}.samples`,
      message: "samples must be an integer >= 1 when provided",
    });
  }
}

/**
 * Validates a single competitor benchmark result file against all rules in METHODOLOGY.md.
 */
export function validateBenchmarkResult(
  input: unknown,
  options: ValidateOptions = {},
): ValidationResult {
  const minConfigs = options.minConfigs ?? 2;
  const requireCold = options.requireCold ?? true;
  const issues: ValidationIssue[] = [];

  if (typeof input !== "object" || input === null) {
    return {
      valid: false,
      issues: [{ rule: "schema", path: "$", message: "result must be a JSON object" }],
    };
  }

  const doc = input as Record<string, unknown>;

  if (doc.schemaVersion !== "1.0") {
    issues.push({
      rule: "schema",
      path: "$.schemaVersion",
      message: `expected schemaVersion "1.0", got ${JSON.stringify(doc.schemaVersion)}`,
    });
  }
  if (!isNonEmptyString(doc.targetId)) {
    issues.push({ rule: "schema", path: "$.targetId", message: "targetId must be a non-empty string" });
  }
  if (!isNonEmptyString(doc.targetName)) {
    issues.push({ rule: "schema", path: "$.targetName", message: "targetName must be a non-empty string" });
  }
  if (!isNonEmptyString(doc.targetRepo) || !HTTPS_URL_RE.test(doc.targetRepo)) {
    issues.push({
      rule: "schema",
      path: "$.targetRepo",
      message: "targetRepo must be a valid https:// repository URL",
    });
  }
  if (!isNonEmptyString(doc.recordedAt) || !isIsoTimestamp(doc.recordedAt)) {
    issues.push({
      rule: "schema",
      path: "$.recordedAt",
      message: "recordedAt must be an ISO-8601 timestamp",
    });
  }

  // Host provenance disclosure (METHODOLOGY.md Rule 5)
  if (typeof doc.host !== "object" || doc.host === null) {
    issues.push({ rule: "host_disclosure", path: "$.host", message: "host metadata is required" });
  } else {
    const host = doc.host as Record<string, unknown>;
    if (!isNonEmptyString(host.cpuModel)) {
      issues.push({ rule: "host_disclosure", path: "$.host.cpuModel", message: "cpuModel must be disclosed" });
    }
    if (!isPositiveFinite(host.ramGiB)) {
      issues.push({ rule: "host_disclosure", path: "$.host.ramGiB", message: "ramGiB must be > 0" });
    }
    if (!isNonEmptyString(host.storage)) {
      issues.push({ rule: "host_disclosure", path: "$.host.storage", message: "storage/NVMe device must be disclosed" });
    }
    if (!isNonEmptyString(host.kernel)) {
      issues.push({ rule: "host_disclosure", path: "$.host.kernel", message: "OS/kernel version must be disclosed" });
    }
    if (typeof host.cpuPinned !== "boolean") {
      issues.push({ rule: "host_disclosure", path: "$.host.cpuPinned", message: "cpuPinned boolean must be disclosed" });
    }
    if (!isNonEmptyString(host.externalRssMethod)) {
      issues.push({
        rule: "host_disclosure",
        path: "$.host.externalRssMethod",
        message: "externalRssMethod (e.g., cgroup v2 memory.peak or wait4 ru_maxrss) must be disclosed",
      });
    }
  }

  // Multi-configuration mandate (METHODOLOGY.md Rule 3)
  if (!Array.isArray(doc.configs)) {
    issues.push({ rule: "multi_config", path: "$.configs", message: "configs must be an array" });
    return { valid: false, issues };
  }

  if (doc.configs.length < minConfigs) {
    issues.push({
      rule: "multi_config",
      path: "$.configs",
      message: `multi-configuration mandate requires at least ${minConfigs} configs, got ${doc.configs.length}`,
    });
  }

  const seenIds = new Set<string>();
  let hasDefault = false;
  let hasTuned = false;

  for (let i = 0; i < doc.configs.length; i++) {
    const cfgPath = `$.configs[${i}]`;
    const raw = doc.configs[i];
    if (typeof raw !== "object" || raw === null) {
      issues.push({ rule: "schema", path: cfgPath, message: "config entry must be an object" });
      continue;
    }
    const cfg = raw as Record<string, unknown>;

    if (!isNonEmptyString(cfg.id)) {
      issues.push({ rule: "schema", path: `${cfgPath}.id`, message: "config id must be non-empty" });
    } else if (seenIds.has(cfg.id)) {
      issues.push({ rule: "multi_config", path: `${cfgPath}.id`, message: `duplicate config id "${cfg.id}"` });
    } else {
      seenIds.add(cfg.id);
    }

    if (cfg.role === "default") {
      hasDefault = true;
    } else if (cfg.role === "tuned") {
      hasTuned = true;
    } else {
      issues.push({
        rule: "multi_config",
        path: `${cfgPath}.role`,
        message: `role must be "default" or "tuned", got ${JSON.stringify(cfg.role)}`,
      });
    }

    if (!isNonEmptyString(cfg.label)) {
      issues.push({ rule: "schema", path: `${cfgPath}.label`, message: "label must be non-empty" });
    }
    if (!isNonEmptyString(cfg.commitSha) || !COMMIT_SHA_RE.test(cfg.commitSha)) {
      issues.push({
        rule: "host_disclosure",
        path: `${cfgPath}.commitSha`,
        message: "commitSha must be a 7-40 character hexadecimal commit SHA",
      });
    }
    if (!isNonEmptyString(cfg.version)) {
      issues.push({ rule: "host_disclosure", path: `${cfgPath}.version`, message: "version must be non-empty" });
    }
    if (!Array.isArray(cfg.buildFlags) || !cfg.buildFlags.every((f) => typeof f === "string")) {
      issues.push({ rule: "schema", path: `${cfgPath}.buildFlags`, message: "buildFlags must be a string array" });
    }
    if (!Array.isArray(cfg.cliFlags) || !cfg.cliFlags.every((f) => typeof f === "string")) {
      issues.push({ rule: "schema", path: `${cfgPath}.cliFlags`, message: "cliFlags must be a string array" });
    }
    if (!isNonEmptyString(cfg.justification) || cfg.justification.trim().length < 20) {
      issues.push({
        rule: "multi_config",
        path: `${cfgPath}.justification`,
        message: "justification must explain what the configuration optimizes and its trade-offs (>= 20 chars)",
      });
    }

    // Rule 2: Zero-Diff Parity Gate
    if (typeof cfg.parity !== "object" || cfg.parity === null) {
      issues.push({
        rule: "zero_diff_parity",
        path: `${cfgPath}.parity`,
        message: "0-diff parity verification object is mandatory",
      });
    } else {
      const parity = cfg.parity as Record<string, unknown>;
      if (parity.verified !== true) {
        issues.push({
          rule: "zero_diff_parity",
          path: `${cfgPath}.parity.verified`,
          message: "configuration failed 0-diff correctness parity gate (verified !== true)",
        });
      }
      if (parity.mismatches !== 0) {
        issues.push({
          rule: "zero_diff_parity",
          path: `${cfgPath}.parity.mismatches`,
          message: `expected 0 parity mismatches, got ${JSON.stringify(parity.mismatches)}`,
        });
      }
      if (!Number.isInteger(parity.checkedItems) || (parity.checkedItems as number) < 1) {
        issues.push({
          rule: "zero_diff_parity",
          path: `${cfgPath}.parity.checkedItems`,
          message: "checkedItems must be an integer >= 1",
        });
      }
      if (!isNonEmptyString(parity.witness)) {
        issues.push({
          rule: "zero_diff_parity",
          path: `${cfgPath}.parity.witness`,
          message: "witness (e.g., canonical stateRoot / receiptsRoot / gas parity hash) is required",
        });
      }
    }

    // Rule 4: Warm Steady-State vs Cold First-Pass
    validateRegime(cfg.warm, `${cfgPath}.warm`, issues);
    if (requireCold) {
      if (cfg.cold === undefined) {
        issues.push({
          rule: "warm_cold_separation",
          path: `${cfgPath}.cold`,
          message: "cold regime metrics are mandatory alongside warm steady-state metrics",
        });
      } else {
        validateRegime(cfg.cold, `${cfgPath}.cold`, issues);
      }
    } else if (cfg.cold !== undefined) {
      validateRegime(cfg.cold, `${cfgPath}.cold`, issues);
    }
  }

  if (doc.configs.length >= minConfigs) {
    if (!hasDefault) {
      issues.push({
        rule: "multi_config",
        path: "$.configs",
        message: 'multi-configuration mandate requires at least one "default" baseline configuration',
      });
    }
    if (!hasTuned) {
      issues.push({
        rule: "multi_config",
        path: "$.configs",
        message: 'multi-configuration mandate requires at least one "tuned" configuration',
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Validates that a multi-competitor benchmark suite includes the canonical reference
 * baseline (e.g., "geth" in Ethereum) and that every competitor passes validation.
 */
export function validateBenchmarkSuite(
  results: readonly unknown[],
  options: ValidateOptions = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (results.length === 0) {
    return {
      valid: false,
      issues: [{ rule: "schema", path: "$", message: "suite must contain at least one competitor result" }],
    };
  }

  const seenTargets = new Set<string>();
  for (let i = 0; i < results.length; i++) {
    const res = validateBenchmarkResult(results[i], options);
    for (const issue of res.issues) {
      issues.push({
        rule: issue.rule,
        path: issue.path.replace(/^\$/, `suite[${i}]`),
        message: issue.message,
      });
    }
    const targetId = (results[i] as Record<string, unknown> | null)?.targetId;
    if (typeof targetId === "string" && targetId.trim().length > 0) {
      if (seenTargets.has(targetId)) {
        issues.push({
          rule: "schema",
          path: `suite[${i}].targetId`,
          message: `duplicate targetId "${targetId}" in benchmark suite`,
        });
      }
      seenTargets.add(targetId);
    }
  }

  if (
    options.requireReferenceBaselineInSuite &&
    !seenTargets.has(options.requireReferenceBaselineInSuite)
  ) {
    issues.push({
      rule: "multi_config",
      path: "$",
      message: `suite must include canonical reference baseline "${options.requireReferenceBaselineInSuite}"`,
    });
  }

  return { valid: issues.length === 0, issues };
}

const LEDGER_LABEL_RE = /\b(Controversy|(?:Our Harness )?Countermeasure):/gi;
const LIST_ITEM_RE = /^(\s*)(?:[-*+]|\d+[.)])\s/;
const SURVEY_HEADING_RE = /^##[ \t]+.*(?:landscape|existing|suite).*$/gim;
const TABLE_DELIMITER_RE = /^[\s|:]*-[\s|:-]*$/;
const WORD_RE = /[\p{L}\p{N}]/u;

/**
 * Whether the label at `index` has text before `end`: on its own line, or on the next
 * non-blank line unless that line is a heading or a sibling/parent list item.
 */
function hasLabelText(markdown: string, label: string, index: number, end: number): boolean {
  const start = index + label.length;
  const [sameLine = "", ...following] = markdown.slice(start, end).split("\n");
  if (WORD_RE.test(sameLine)) return true;
  const next = following.find((line) => line.trim().length > 0);
  if (next === undefined || !WORD_RE.test(next.replace(LIST_ITEM_RE, "")) || /^\s*#/.test(next)) return false;
  const nextItem = LIST_ITEM_RE.exec(next);
  if (!nextItem) return true;
  const labelLine = markdown.slice(markdown.lastIndexOf("\n", index) + 1, start);
  const labelIndent = labelLine.length - labelLine.trimStart().length;
  const nextIndent = nextItem[1]!.length;
  return nextIndent > labelIndent || (nextIndent === labelIndent && !LIST_ITEM_RE.test(labelLine));
}

/**
 * Whether the survey section starting at `start` lists a suite: a list item or a table
 * data row that contains text. The section ends at the next H1 or H2. Only the part before
 * its first ledger label counts, so a dispute or its countermeasure is not a listed suite.
 */
function listsExistingSuite(markdown: string, start: number): boolean {
  const section = markdown.slice(start).split(/^ {0,3}#{1,2}(?!\S)/m, 1)[0]!;
  const survey = section.split(LEDGER_LABEL_RE, 1)[0]!;
  let previous = "";
  let inTable = false;
  for (const line of survey.split("\n")) {
    const item = LIST_ITEM_RE.exec(line);
    if (item && WORD_RE.test(line.slice(item[0].length))) return true;
    if (!line.includes("|")) {
      inTable = false;
    } else if (inTable) {
      if (WORD_RE.test(line)) return true;
    } else {
      inTable = TABLE_DELIMITER_RE.test(line) && previous.includes("|");
    }
    previous = line;
  }
  return false;
}

/**
 * Validates a Phase-0 `research/controversies.md` ledger:
 * - Must have an H1 heading
 * - Must list at least one existing suite in a landscape section (table data row or list item)
 * - Must catalog at least one fairness controversy, each followed by its own non-empty Countermeasure
 */
export function validateControversyLedger(markdown: string): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!/^#[ \t]+\S/m.test(markdown)) {
    issues.push({
      rule: "controversy_ledger",
      path: "research/controversies.md",
      message: "controversy ledger must begin with an H1 title",
    });
  }
  const surveyHeadings = [...markdown.matchAll(SURVEY_HEADING_RE)];
  if (!surveyHeadings.some((heading) => listsExistingSuite(markdown, heading.index + heading[0].length))) {
    issues.push({
      rule: "controversy_ledger",
      path: "research/controversies.md",
      message:
        surveyHeadings.length === 0
          ? "controversy ledger must include a landscape survey section of existing benchmark suites"
          : "landscape survey section must list at least one existing suite as a table data row or list item",
    });
  }
  const labels = [...markdown.matchAll(LEDGER_LABEL_RE)];
  let controversyCount = 0;
  let unpairedCount = 0;
  let awaitingCountermeasure = false;
  for (const [i, label] of labels.entries()) {
    const hasText = hasLabelText(markdown, label[0], label.index, labels[i + 1]?.index ?? markdown.length);
    if (label[1]!.toLowerCase() === "controversy") {
      if (!hasText) {
        issues.push({
          rule: "controversy_ledger",
          path: "research/controversies.md",
          message: `controversy ${controversyCount + 1} needs a description`,
        });
      }
      controversyCount++;
      if (awaitingCountermeasure) unpairedCount++;
      awaitingCountermeasure = true;
    } else if (hasText) {
      awaitingCountermeasure = false;
    }
  }
  if (awaitingCountermeasure) unpairedCount++;

  if (controversyCount === 0) {
    issues.push({
      rule: "controversy_ledger",
      path: "research/controversies.md",
      message: "controversy ledger must document at least one explicit Controversy entry",
    });
  }
  if (labels.length === controversyCount) {
    issues.push({
      rule: "controversy_ledger",
      path: "research/controversies.md",
      message: "controversy ledger must pair controversies with concrete Countermeasure rules",
    });
  } else if (unpairedCount > 0) {
    issues.push({
      rule: "controversy_ledger",
      path: "research/controversies.md",
      message: `${unpairedCount} of ${controversyCount} controversies lack a non-empty countermeasure; every controversy requires an explicit countermeasure`,
    });
  }

  return { valid: issues.length === 0, issues };
}

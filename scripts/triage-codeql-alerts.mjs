import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TRIAGE_MARKER = '<!-- codeql-alert-triage -->';
export const FINGERPRINT_PREFIX = '<!-- codeql-triage-fingerprint:';
export const FINGERPRINT_REGEX = /<!--\s{0,4}codeql-triage-fingerprint:([0-9a-f]{64})\s{0,4}-->/;
export const DEFAULT_BRANCH = 'main';
export const DEFAULT_TOOL_NAME = 'CodeQL';
export const DEFAULT_TIMEOUT_MS = 10_000;
export const MAX_TIMEOUT_MS = 30_000;
export const MAX_PAGES = 10;
export const GITHUB_API_BASE = 'https://api.github.com';
export const ISSUE_TITLE = 'security: remediate open CodeQL alerts on main';
export const BASE_LABELS = ['bug', 'security', 'ready-for-plan'];
export const PRIORITY_P0_LABEL = 'priority/P0';
export const PRIORITY_P1_LABEL = 'priority/P1';
export const PRIORITY_P2_LABEL = 'priority/P2';

const REPOSITORY_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const BRANCH_NAME_REGEX = /^[A-Za-z0-9._/-]+$/;
const UNSAFE_URL_MARKDOWN_REGEX = /[\s()<>[\]\\`]/;
const NEXT_LINK_REL_REGEX = /;\s*rel\s*=\s*(?:"next"|'next'|next)(?:\s*;|\s*$)/i;
const KNOWN_TRIAGE_LABELS = [
  ...BASE_LABELS,
  PRIORITY_P0_LABEL,
  PRIORITY_P1_LABEL,
  PRIORITY_P2_LABEL,
];
const DECIMAL_DIGITS = '0123456789';
const HEX_DIGITS = '0123456789abcdef';

/** @type {Map<string, number>} */
const SEVERITY_RANK = new Map([
  ['critical', 0],
  ['high', 1],
  ['medium', 2],
  ['low', 3],
  ['error', 4],
  ['warning', 5],
  ['note', 6],
  ['unknown', 7],
]);
/** @type {Map<string, number>} */
const PRIORITY_LABEL_RANK = new Map([
  ['priority/p0', 0],
  ['priority/p1', 1],
  ['priority/p2', 2],
  ['priority/p3', 3],
]);
const TRUSTED_AUTHOR_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const TRUSTED_BOT_LOGINS = new Set(['github-actions[bot]']);
const LOOPBACK_API_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_ALLOWED_PAGES = 100;

/**
 * @typedef {object} NormalizedCodeqlAlert
 * @property {number} number
 * @property {string} ruleId
 * @property {string} severity
 * @property {string} path
 * @property {number | null} startLine
 * @property {string} htmlUrl
 * @property {string} description
 */

/**
 * @typedef {object} RawCodeqlAlert
 * @property {number} [number]
 * @property {string} [html_url]
 * @property {{ id?: string, security_severity_level?: string | null, severity?: string | null, description?: string | null }} [rule]
 * @property {{ location?: { path?: string | null, start_line?: number | null } | null }} [most_recent_instance]
 */

/**
 * @typedef {object} RawGitHubIssue
 * @property {number} number
 * @property {string} [title]
 * @property {string | null} [body]
 * @property {string} [html_url]
 * @property {unknown} [pull_request]
 * @property {Array<{ name?: string } | string>} [labels]
 * @property {{ login?: string | null } | null} [user]
 * @property {string | null} [author_association]
 */

/**
 * @typedef {object} RawGitHubLabel
 * @property {string} [name]
 */

/**
 * @typedef {object} DesiredLabelsResult
 * @property {string[]} desiredLabels
 * @property {string[]} appliedLabels
 * @property {string[]} missingLabels
 */

/**
 * @typedef {'noop' | 'created' | 'updated' | 'unchanged' | 'closed'} TriageAction
 */

/**
 * @typedef {object} TriageResult
 * @property {TriageAction} action
 * @property {string} repository
 * @property {string} branch
 * @property {number} openAlertsCount
 * @property {number} highOrCriticalCount
 * @property {number | null} issueNumber
 * @property {string | null} issueUrl
 * @property {string[]} appliedLabels
 * @property {string[]} missingLabels
 * @property {boolean} dryRun
 * @property {string} fingerprint
 * @property {string} summaryMarkdown
 */

/**
 * @typedef {object} GitHubRequestOptions
 * @property {string} token
 * @property {string} [method]
 * @property {unknown} [body]
 * @property {number} [timeoutMs]
 * @property {typeof fetch} [fetchImpl]
 * @property {boolean} [allowNotFound]
 */

/**
 * @typedef {object} TriageOptions
 * @property {string} repository
 * @property {string} token
 * @property {string} [branch]
 * @property {string} [toolName]
 * @property {boolean} [dryRun]
 * @property {number} [timeoutMs]
 * @property {string} [apiBase]
 * @property {typeof fetch} [fetchImpl]
 */

/**
 * @typedef {object} CliDeps
 * @property {typeof fetch} [fetchImpl]
 * @property {string} [apiBase]
 * @property {string} [cwd]
 * @property {{ write(chunk: string): unknown }} [stdout]
 * @property {{ write(chunk: string): unknown }} [stderr]
 */

/**
 * Validates a GitHub `owner/repo` repository slug.
 *
 * @param {string} repository
 * @returns {string}
 */
export function validateRepositorySlug(repository) {
  const trimmed = String(repository ?? '').trim();
  if (!REPOSITORY_SLUG_REGEX.test(trimmed)) {
    throw new Error(`Invalid GitHub repository slug: "${trimmed}"`);
  }
  const [owner, repo] = trimmed.split('/');
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    throw new Error(`Invalid GitHub repository slug: "${trimmed}"`);
  }
  return trimmed;
}

/**
 * Validates a git branch name.
 *
 * @param {string} branch
 * @returns {string}
 */
export function validateBranchName(branch) {
  const trimmed = String(branch ?? '').trim();
  if (
    !trimmed ||
    !BRANCH_NAME_REGEX.test(trimmed) ||
    trimmed.includes('..') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/')
  ) {
    throw new Error(`Invalid branch name: "${trimmed}"`);
  }
  return trimmed;
}

/**
 * Replaces any occurrence of a non-empty secret with `[REDACTED]`.
 *
 * @param {string} text
 * @param {string} secret
 * @returns {string}
 */
export function redactSecret(text, secret) {
  const source = String(text ?? '');
  const token = String(secret ?? '');
  if (!token) {
    return source;
  }
  return source.split(token).join('[REDACTED]');
}

/**
 * Escapes untrusted text for safe inline Markdown table rendering.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeMarkdownInline(value) {
  const normalized = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .trim();
  return normalized.replace(/[\\`*_[\]<>|]/g, (char) => `\\${char}`);
}

/**
 * Strips trailing `/` characters in linear time without unbounded regex backtracking.
 *
 * @param {string} value
 * @returns {string}
 */
function stripTrailingSlashes(value) {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47 /* '/' */) {
    end -= 1;
  }
  return end < value.length ? value.slice(0, end) : value;
}

/**
 * Validates an HTTPS GitHub HTML URL and rejects Markdown link-injection characters.
 *
 * @param {string | null | undefined} rawUrl
 * @returns {string | null}
 */
export function sanitizeGitHubHtmlUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed || UNSAFE_URL_MARKDOWN_REGEX.test(trimmed)) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    parsed.protocol !== 'https:' ||
    Boolean(parsed.username || parsed.password) ||
    (parsed.hostname !== 'github.com' && !parsed.hostname.endsWith('.github.com'))
  ) {
    return null;
  }

  const serialized = parsed.toString();
  if (UNSAFE_URL_MARKDOWN_REGEX.test(serialized)) {
    return null;
  }
  return serialized;
}

/**
 * Formats a non-negative integer via constant digit lookup so network taint cannot propagate.
 *
 * @param {number} value
 * @returns {string}
 */
function formatUntaintedNonNegativeInt(value) {
  let remaining =
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
  if (remaining === 0) {
    return '0';
  }
  let out = '';
  while (remaining > 0) {
    const digit = remaining % 10;
    out = `${DECIMAL_DIGITS[digit]}${out}`;
    remaining = Math.trunc(remaining / 10);
  }
  return out;
}

/**
 * Formats a lowercase hex prefix via constant hex lookup so network taint cannot propagate.
 *
 * @param {string} value
 * @param {number} maxLength
 * @returns {string}
 */
function formatUntaintedHexPrefix(value, maxLength) {
  const raw = String(value ?? '').toLowerCase();
  const limit = Math.min(raw.length, maxLength);
  let out = '';
  for (let i = 0; i < limit; i += 1) {
    const idx = HEX_DIGITS.indexOf(raw[i]);
    if (idx >= 0) {
      out += HEX_DIGITS[idx];
    }
  }
  return out;
}

/**
 * Normalizes a raw GitHub Code Scanning alert object.
 *
 * @param {RawCodeqlAlert} raw
 * @returns {NormalizedCodeqlAlert}
 */
export function normalizeAlert(raw) {
  const number = typeof raw?.number === 'number' && Number.isFinite(raw.number) ? raw.number : 0;
  const ruleId = String(raw?.rule?.id ?? 'unknown').trim() || 'unknown';
  const rawSeverity = raw?.rule?.security_severity_level || raw?.rule?.severity || 'unknown';
  const severity = String(rawSeverity).trim().toLowerCase() || 'unknown';
  const alertPath = String(raw?.most_recent_instance?.location?.path ?? '').trim();
  const rawStartLine = raw?.most_recent_instance?.location?.start_line;
  const startLine =
    typeof rawStartLine === 'number' && Number.isInteger(rawStartLine) && rawStartLine > 0
      ? rawStartLine
      : null;
  const htmlUrl = String(raw?.html_url ?? '').trim();
  const description = String(raw?.rule?.description ?? '').trim();

  return {
    number,
    ruleId,
    severity,
    path: alertPath,
    startLine,
    htmlUrl,
    description,
  };
}

/**
 * Deterministically sorts alerts by severity rank, then ascending alert number.
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @returns {NormalizedCodeqlAlert[]}
 */
export function sortAlerts(alerts) {
  return [...alerts].sort((a, b) => {
    const rankA = SEVERITY_RANK.get(a.severity) ?? 7;
    const rankB = SEVERITY_RANK.get(b.severity) ?? 7;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    if (a.number !== b.number) {
      return a.number - b.number;
    }
    if (a.ruleId !== b.ruleId) {
      return a.ruleId.localeCompare(b.ruleId);
    }
    return a.path.localeCompare(b.path);
  });
}

/**
 * Returns true if any alert has critical or high severity.
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @returns {boolean}
 */
export function hasHighOrCriticalAlerts(alerts) {
  return alerts.some((alert) => alert.severity === 'critical' || alert.severity === 'high');
}

/**
 * Maps the highest severity among open CodeQL alerts to a repository priority label.
 * Expects a non-empty normalized alert list (falls back to `priority/P2` otherwise).
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @returns {string}
 */
export function getPriorityLabelForAlerts(alerts) {
  if (alerts.some((alert) => alert.severity === 'critical')) {
    return PRIORITY_P0_LABEL;
  }
  if (alerts.some((alert) => alert.severity === 'high')) {
    return PRIORITY_P1_LABEL;
  }
  return PRIORITY_P2_LABEL;
}

/**
 * Computes a deterministic SHA-256 hex fingerprint for a set of alerts.
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @returns {string}
 */
export function computeAlertFingerprint(alerts) {
  const canonical = sortAlerts(alerts).map((alert) => ({
    number: alert.number,
    ruleId: alert.ruleId,
    severity: alert.severity,
    path: alert.path,
    startLine: alert.startLine,
  }));
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

/**
 * Extracts a 64-char SHA-256 fingerprint comment from an issue body.
 *
 * @param {string | null | undefined} body
 * @returns {string | null}
 */
export function extractFingerprint(body) {
  const match = FINGERPRINT_REGEX.exec(String(body ?? ''));
  return match ? match[1] : null;
}

/**
 * Intersects desired labels against existing repository labels (fail-closed, case-insensitive).
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @param {string[]} existingRepoLabelNames
 * @returns {DesiredLabelsResult}
 */
export function computeDesiredLabels(alerts, existingRepoLabelNames) {
  const desiredLabels = [...BASE_LABELS, getPriorityLabelForAlerts(alerts)];

  /** @type {Map<string, string>} */
  const existingByLower = new Map();
  for (const label of existingRepoLabelNames) {
    const trimmed = String(label ?? '').trim();
    if (trimmed) {
      existingByLower.set(trimmed.toLowerCase(), trimmed);
    }
  }

  /** @type {string[]} */
  const appliedLabels = [];
  /** @type {string[]} */
  const missingLabels = [];

  for (const desired of desiredLabels) {
    const matched = existingByLower.get(desired.toLowerCase());
    if (matched) {
      appliedLabels.push(matched);
    } else {
      missingLabels.push(desired);
    }
  }

  return { desiredLabels, appliedLabels, missingLabels };
}

/**
 * Returns true when an issue carrying `TRIAGE_MARKER` was authored by GitHub Actions
 * or a repository maintainer (`OWNER`, `MEMBER`, `COLLABORATOR`), preventing marker hijack.
 *
 * @param {RawGitHubIssue} issue
 * @returns {boolean}
 */
export function isTrustedTriageIssueAuthor(issue) {
  const login = String(issue?.user?.login ?? '').trim().toLowerCase();
  if (TRUSTED_BOT_LOGINS.has(login)) {
    return true;
  }
  const assoc = String(issue?.author_association ?? '').trim().toUpperCase();
  return TRUSTED_AUTHOR_ASSOCIATIONS.has(assoc);
}

/**
 * Computes monotonic priority escalation for an existing open tracking issue.
 * Only escalates when the issue already carries a strictly lower `priority/P*` label
 * (e.g. `priority/P2` -> `priority/P0`), never auto-downgrades human overrides, and
 * respects `skip-automation`.
 *
 * @param {NormalizedCodeqlAlert[]} alerts
 * @param {Array<{ name?: string } | string> | undefined} existingIssueLabels
 * @returns {{ desiredPriority: string, lowerPriorityLabels: string[] } | null}
 */
export function computePriorityEscalation(alerts, existingIssueLabels) {
  if (!Array.isArray(existingIssueLabels) || existingIssueLabels.length === 0) {
    return null;
  }

  const labelNames = existingIssueLabels
    .map((label) => String(typeof label === 'string' ? label : (label?.name ?? '')).trim())
    .filter(Boolean);

  if (labelNames.some((name) => name.toLowerCase() === 'skip-automation')) {
    return null;
  }

  const desiredPriority = getPriorityLabelForAlerts(alerts);
  const desiredRank = PRIORITY_LABEL_RANK.get(desiredPriority.toLowerCase());
  if (desiredRank === undefined) {
    return null;
  }

  /** @type {string[]} */
  const lowerPriorityLabels = [];
  for (const name of labelNames) {
    const rank = PRIORITY_LABEL_RANK.get(name.toLowerCase());
    if (rank === undefined) {
      continue;
    }
    if (rank <= desiredRank) {
      return null;
    }
    lowerPriorityLabels.push(name);
  }

  return lowerPriorityLabels.length > 0 ? { desiredPriority, lowerPriorityLabels } : null;
}

/**
 * Renders the rolling CodeQL alert triage GitHub Issue body.
 *
 * @param {{ alerts: NormalizedCodeqlAlert[], fingerprint: string, branch: string, repository: string }} params
 * @returns {string}
 */
export function renderTriageIssueBody({ alerts, fingerprint, branch, repository }) {
  const sorted = sortAlerts(alerts);
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const alert of sorted) {
    counts.set(alert.severity, (counts.get(alert.severity) ?? 0) + 1);
  }

  const severitySummary = [...counts.entries()]
    .sort(([sevA], [sevB]) => (SEVERITY_RANK.get(sevA) ?? 7) - (SEVERITY_RANK.get(sevB) ?? 7))
    .map(([sev, count]) => `${sev}: ${count}`)
    .join(', ');

  const rows = sorted.map((alert) => {
    const alertLabel = `#${alert.number}`;
    const safeAlertUrl = sanitizeGitHubHtmlUrl(alert.htmlUrl);
    const alertCell = safeAlertUrl
      ? `[${alertLabel}](${safeAlertUrl})`
      : escapeMarkdownInline(alertLabel);
    const locationRaw = alert.path
      ? `${alert.path}${alert.startLine !== null ? `:${alert.startLine}` : ''}`
      : '(unknown location)';
    return `| ${alertCell} | \`${escapeMarkdownInline(alert.severity)}\` | \`${escapeMarkdownInline(alert.ruleId)}\` | \`${escapeMarkdownInline(locationRaw)}\` |`;
  });

  const safeRepo = escapeMarkdownInline(repository);
  const safeBranch = escapeMarkdownInline(branch);

  return [
    TRIAGE_MARKER,
    `${FINGERPRINT_PREFIX}${fingerprint} -->`,
    '',
    '## Goal',
    `Investigate and remediate open GitHub CodeQL alerts reported on \`${safeBranch}\` in \`${safeRepo}\`.`,
    '',
    '## Open CodeQL Alerts Summary',
    `- **Branch:** \`${safeBranch}\``,
    `- **Open alerts:** \`${sorted.length}\`${severitySummary ? ` (${escapeMarkdownInline(severitySummary)})` : ''}`,
    `- **Fingerprint:** \`${fingerprint.slice(0, 12)}\``,
    '',
    '| Alert | Severity | Rule | Location |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    '## Acceptance Criteria',
    '- [ ] Remediate each valid open CodeQL alert above at the root cause (or document an explicit security rationale if an intentional pattern requires dismissal).',
    '- [ ] Add or update 100% offline deterministic unit/contract tests covering every security fix.',
    '- [ ] Pass `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.',
    '- [ ] Confirm open CodeQL alerts on `main` return to `0` after merge.',
    '',
    '## Constraints',
    '- Zero new npm dependencies unless explicitly approved and checked via Sonatype MCP.',
    '- Keep all unit and contract tests 100% offline with mocked network/DNS/API boundaries.',
    '- Never call label-creation APIs (`gh label create` / `POST /labels`).',
    '- Never manually bump `version` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or hand-edit `CHANGELOG.md`.',
    '',
    '## Out of Scope',
    '- Modifying local Antigravity automation configs directly outside `.agents/automations/`.',
    '- Changing `AuditEngine` scoring thresholds or public `/api/check` response schemas unless required by an alert.',
  ].join('\n');
}

/**
 * Renders a concise Markdown run summary table for `$GITHUB_STEP_SUMMARY` and stdout.
 *
 * @param {{
 *   repository: string,
 *   branch: string,
 *   action: TriageAction,
 *   openAlertsCount: number,
 *   highOrCriticalCount: number,
 *   issueNumber: number | null,
 *   issueUrl: string | null,
 *   appliedLabels: string[],
 *   missingLabels: string[],
 *   dryRun: boolean,
 *   fingerprint: string
 * }} params
 * @returns {string}
 */
export function renderRunSummary({
  repository,
  branch,
  action,
  openAlertsCount,
  highOrCriticalCount,
  issueNumber,
  issueUrl,
  appliedLabels,
  missingLabels,
  dryRun,
  fingerprint,
}) {
  const trimmedRepo = String(repository ?? '').trim();
  const hasPositiveIssue =
    typeof issueNumber === 'number' && Number.isSafeInteger(issueNumber) && issueNumber > 0;
  const issueNumText = hasPositiveIssue ? formatUntaintedNonNegativeInt(issueNumber) : '';
  const hasValidIssueUrl = Boolean(sanitizeGitHubHtmlUrl(issueUrl));
  const issueCell = hasPositiveIssue
    ? hasValidIssueUrl && REPOSITORY_SLUG_REGEX.test(trimmedRepo)
      ? `[#${issueNumText}](https://github.com/${trimmedRepo}/issues/${issueNumText})`
      : `#${issueNumText}`
    : 'none';

  const appliedCell = formatAllowlistedLabelCell(appliedLabels);
  const missingCell = formatAllowlistedLabelCell(missingLabels);
  const safeOpenCount = formatUntaintedNonNegativeInt(openAlertsCount);
  const safeHighOrCriticalCount = formatUntaintedNonNegativeInt(highOrCriticalCount);
  const safeFingerprintPrefix = formatUntaintedHexPrefix(fingerprint, 12);

  return [
    '| Metric | Value |',
    '| --- | --- |',
    `| Repository | \`${escapeMarkdownInline(repository)}\` |`,
    `| Branch | \`${escapeMarkdownInline(branch)}\` |`,
    `| Mode | \`${dryRun ? 'dry-run' : 'live'}\` |`,
    `| Action | \`${escapeMarkdownInline(action)}\` |`,
    `| Open CodeQL alerts | \`${safeOpenCount}\` (high/critical: \`${safeHighOrCriticalCount}\`) |`,
    `| Tracking issue | ${issueCell} |`,
    `| Applied labels | ${appliedCell} |`,
    `| Skipped missing labels | ${missingCell} |`,
    `| Fingerprint | \`${safeFingerprintPrefix}\` |`,
  ].join('\n');
}

/**
 * Filters label names through the canonical `KNOWN_TRIAGE_LABELS` allowlist so
 * Markdown summary rendering remains untainted.
 *
 * @param {string[]} labels
 * @returns {string}
 */
function formatAllowlistedLabelCell(labels) {
  /** @type {string[]} */
  const canonical = [];
  for (const label of labels) {
    const lower = String(label ?? '').trim().toLowerCase();
    const matchedKnown = KNOWN_TRIAGE_LABELS.find((known) => known.toLowerCase() === lower);
    if (matchedKnown) {
      canonical.push(`\`${matchedKnown}\``);
    }
  }
  return canonical.length > 0 ? canonical.join(', ') : 'none';
}

/**
 * Extracts and validates the `rel="next"` URL from a GitHub REST API `Link` header.
 * Rejects any cross-origin, out-of-prefix, or endpoint-switching redirect URLs.
 *
 * @param {string | null | undefined} linkHeader
 * @param {string} [apiBase]
 * @param {string} [expectedPathname]
 * @returns {string | null}
 */
export function parseNextLink(linkHeader, apiBase = GITHUB_API_BASE, expectedPathname = '') {
  if (!linkHeader) {
    return null;
  }

  const normalizedBase = stripTrailingSlashes(String(apiBase || GITHUB_API_BASE));
  const baseUrl = new URL(normalizedBase);
  const expectedPrefix = `${stripTrailingSlashes(baseUrl.toString())}/`;
  const parts = String(linkHeader).split(',');

  for (const part of parts) {
    const trimmed = part.trim();
    const openIdx = trimmed.indexOf('<');
    const closeIdx = openIdx >= 0 ? trimmed.indexOf('>', openIdx + 1) : -1;
    if (openIdx === -1 || closeIdx === -1) {
      continue;
    }
    const params = trimmed.slice(closeIdx + 1);
    if (!NEXT_LINK_REL_REGEX.test(params)) {
      continue;
    }
    const candidate = trimmed.slice(openIdx + 1, closeIdx).trim();
    let parsedCandidate;
    try {
      parsedCandidate = new URL(candidate);
    } catch {
      throw new Error(`Invalid pagination Link URL: "${candidate}"`);
    }

    if (
      parsedCandidate.origin !== baseUrl.origin ||
      !parsedCandidate.toString().startsWith(expectedPrefix)
    ) {
      throw new Error(`Refusing cross-origin pagination Link URL: "${candidate}"`);
    }
    if (expectedPathname && parsedCandidate.pathname !== expectedPathname) {
      throw new Error(
        `Refusing pagination Link URL with unexpected path "${parsedCandidate.pathname}" (expected "${expectedPathname}")`,
      );
    }
    return parsedCandidate.toString();
  }

  return null;
}

/**
 * Executes a single GitHub REST API request with strict AbortController timeout,
 * `redirect: 'manual'`, and token redaction on errors.
 *
 * @param {string} url
 * @param {GitHubRequestOptions} options
 * @returns {Promise<{ data: unknown, linkHeader: string | null, status: number }>}
 */
export async function githubRequestJson(
  url,
  {
    token,
    method = 'GET',
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = globalThis.fetch,
    allowNotFound = false,
  },
) {
  const safeTimeoutMs = normalizeTimeoutMs(timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), safeTimeoutMs);

  /** @type {Record<string, string>} */
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'eshop-trust-checker-codeql-triage',
  };

  /** @type {RequestInit} */
  const init = {
    method,
    headers,
    redirect: 'manual',
    signal: controller.signal,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  try {
    const response = await fetchImpl(url, init);

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel().catch(() => {});
      throw new Error(
        redactSecret(`GitHub API ${method} ${url} returned unexpected redirect (${response.status})`, token),
      );
    }

    if (!response.ok) {
      if (allowNotFound && response.status === 404) {
        await response.body?.cancel().catch(() => {});
        return { data: null, linkHeader: null, status: 404 };
      }
      const errorText = await response.text().catch(() => '');
      const sanitizedText = redactSecret(errorText, token);
      const snippet = sanitizedText.replace(/\s+/g, ' ').trim().slice(0, 200);
      throw new Error(
        redactSecret(
          `GitHub API ${method} ${url} failed with HTTP ${response.status}${snippet ? `: ${snippet}` : ''}`,
          token,
        ),
      );
    }

    const linkHeader = response.headers.get('link');
    if (response.status === 204) {
      return { data: null, linkHeader, status: response.status };
    }

    const data = await response.json();
    return { data, linkHeader, status: response.status };
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const isAbort =
      (err instanceof Error && err.name === 'AbortError') || controller.signal.aborted;
    const prefix = isAbort
      ? `GitHub API ${method} ${url} timed out after ${safeTimeoutMs}ms`
      : rawMessage;
    throw new Error(redactSecret(prefix, token));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches all paginated JSON array pages from a GitHub REST API endpoint up to `MAX_PAGES`.
 *
 * @param {string} initialUrl
 * @param {{ token: string, timeoutMs?: number, apiBase?: string, fetchImpl?: typeof fetch, maxPages?: number }} opts
 * @returns {Promise<unknown[]>}
 */
export async function fetchAllPages(
  initialUrl,
  {
    token,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    apiBase = GITHUB_API_BASE,
    fetchImpl = globalThis.fetch,
    maxPages = MAX_PAGES,
  },
) {
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > MAX_ALLOWED_PAGES) {
    throw new Error(
      `Invalid maxPages value: "${maxPages}" (expected integer 1..${MAX_ALLOWED_PAGES})`,
    );
  }

  const expectedPathname = new URL(initialUrl).pathname;
  /** @type {unknown[]} */
  const items = [];
  /** @type {string | null} */
  let nextUrl = initialUrl;

  for (let page = 0; page < maxPages && nextUrl; page += 1) {
    const { data, linkHeader } = await githubRequestJson(nextUrl, {
      token,
      method: 'GET',
      timeoutMs,
      fetchImpl,
    });
    if (!Array.isArray(data)) {
      throw new Error(`Expected array response from GitHub API (${nextUrl})`);
    }
    items.push(...data);
    nextUrl = parseNextLink(linkHeader, apiBase, expectedPathname);
  }

  if (nextUrl) {
    throw new Error(`GitHub API pagination exceeded maxPages (${maxPages}) for ${initialUrl}`);
  }

  return items;
}

/**
 * Clamps and validates the HTTP timeout in milliseconds.
 *
 * @param {number | undefined} value
 * @returns {number}
 */
function normalizeTimeoutMs(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_TIMEOUT_MS;
  }
  return Math.min(Math.max(Math.trunc(value), 100), MAX_TIMEOUT_MS);
}

/**
 * Core weekly CodeQL alert triage orchestrator.
 *
 * @param {TriageOptions} options
 * @returns {Promise<TriageResult>}
 */
export async function triageCodeqlAlerts({
  repository,
  token,
  branch = DEFAULT_BRANCH,
  toolName = DEFAULT_TOOL_NAME,
  dryRun = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  apiBase = GITHUB_API_BASE,
  fetchImpl = globalThis.fetch,
}) {
  const safeRepo = validateRepositorySlug(repository);
  const safeBranch = validateBranchName(branch);
  const cleanToken = String(token ?? '').trim();
  if (!cleanToken) {
    throw new Error('Missing required GITHUB_TOKEN for CodeQL alert triage.');
  }

  const normalizedApiBase = stripTrailingSlashes(String(apiBase || GITHUB_API_BASE));
  const parsedApiBase = new URL(normalizedApiBase);
  const isAllowedProtocol =
    parsedApiBase.protocol === 'https:' ||
    (parsedApiBase.protocol === 'http:' &&
      LOOPBACK_API_HOSTS.has(parsedApiBase.hostname.toLowerCase()));
  if (!isAllowedProtocol || parsedApiBase.username || parsedApiBase.password) {
    throw new Error(`Invalid GitHub API base URL: "${normalizedApiBase}"`);
  }

  const [owner, repo] = safeRepo.split('/');
  const repoBaseUrl = `${normalizedApiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const safeTimeoutMs = normalizeTimeoutMs(timeoutMs);

  const alertsUrl = `${repoBaseUrl}/code-scanning/alerts?state=open&tool_name=${encodeURIComponent(toolName)}&ref=${encodeURIComponent(`refs/heads/${safeBranch}`)}&per_page=100`;
  const rawAlerts = /** @type {RawCodeqlAlert[]} */ (
    await fetchAllPages(alertsUrl, {
      token: cleanToken,
      timeoutMs: safeTimeoutMs,
      apiBase: normalizedApiBase,
      fetchImpl,
    })
  );

  const alerts = sortAlerts(rawAlerts.map((raw) => normalizeAlert(raw)));
  const fingerprint = computeAlertFingerprint(alerts);
  const highOrCriticalCount = alerts.filter(
    (alert) => alert.severity === 'critical' || alert.severity === 'high',
  ).length;

  const issuesUrl = `${repoBaseUrl}/issues?state=open&per_page=100`;
  const rawIssues = /** @type {RawGitHubIssue[]} */ (
    await fetchAllPages(issuesUrl, {
      token: cleanToken,
      timeoutMs: safeTimeoutMs,
      apiBase: normalizedApiBase,
      fetchImpl,
    })
  );

  const matchingIssues = rawIssues
    .filter(
      (item) =>
        item &&
        !item.pull_request &&
        typeof item.number === 'number' &&
        Number.isInteger(item.number) &&
        item.number > 0 &&
        String(item.body ?? '').includes(TRIAGE_MARKER) &&
        isTrustedTriageIssueAuthor(item),
    )
    .sort((a, b) => a.number - b.number);

  const existingIssue = matchingIssues[0] ?? null;

  /** @type {TriageAction} */
  let action = 'noop';
  /** @type {number | null} */
  let issueNumber = existingIssue ? existingIssue.number : null;
  /** @type {string | null} */
  let issueUrl = sanitizeGitHubHtmlUrl(existingIssue?.html_url);
  /** @type {string[]} */
  let appliedLabels = [];
  /** @type {string[]} */
  let missingLabels = [];

  if (alerts.length === 0 && !existingIssue) {
    action = 'noop';
  } else if (alerts.length === 0 && existingIssue) {
    action = 'closed';
    if (!dryRun) {
      await githubRequestJson(`${repoBaseUrl}/issues/${existingIssue.number}/comments`, {
        token: cleanToken,
        method: 'POST',
        body: {
          body: `Closing automatically: open \`${escapeMarkdownInline(toolName)}\` alerts on \`${escapeMarkdownInline(safeBranch)}\` have dropped to \`0\`.`,
        },
        timeoutMs: safeTimeoutMs,
        fetchImpl,
      });
      await githubRequestJson(`${repoBaseUrl}/issues/${existingIssue.number}`, {
        token: cleanToken,
        method: 'PATCH',
        body: {
          state: 'closed',
          state_reason: 'completed',
        },
        timeoutMs: safeTimeoutMs,
        fetchImpl,
      });
    }
  } else if (alerts.length > 0 && !existingIssue) {
    const rawLabels = /** @type {RawGitHubLabel[]} */ (
      await fetchAllPages(`${repoBaseUrl}/labels?per_page=100`, {
        token: cleanToken,
        timeoutMs: safeTimeoutMs,
        apiBase: normalizedApiBase,
        fetchImpl,
      })
    );
    const existingLabelNames = rawLabels
      .map((item) => String(item?.name ?? '').trim())
      .filter(Boolean);
    const labelResult = computeDesiredLabels(alerts, existingLabelNames);
    appliedLabels = labelResult.appliedLabels;
    missingLabels = labelResult.missingLabels;

    const issueBody = renderTriageIssueBody({
      alerts,
      fingerprint,
      branch: safeBranch,
      repository: safeRepo,
    });

    action = 'created';
    if (!dryRun) {
      /** @type {{ title: string, body: string, labels?: string[] }} */
      const payload = {
        title: ISSUE_TITLE,
        body: issueBody,
      };
      if (appliedLabels.length > 0) {
        payload.labels = appliedLabels;
      }
      const created = await githubRequestJson(`${repoBaseUrl}/issues`, {
        token: cleanToken,
        method: 'POST',
        body: payload,
        timeoutMs: safeTimeoutMs,
        fetchImpl,
      });
      const createdIssue = /** @type {RawGitHubIssue | null} */ (created.data);
      issueNumber =
        typeof createdIssue?.number === 'number' &&
        Number.isSafeInteger(createdIssue.number) &&
        createdIssue.number > 0
          ? createdIssue.number
          : null;
      issueUrl = sanitizeGitHubHtmlUrl(createdIssue?.html_url);
    }
  } else if (existingIssue) {
    const existingFingerprint = extractFingerprint(existingIssue.body);
    const bodyNeedsUpdate = existingFingerprint !== fingerprint;
    const escalation = computePriorityEscalation(alerts, existingIssue.labels);

    if (!bodyNeedsUpdate && !escalation) {
      action = 'unchanged';
    } else {
      action = 'updated';
      if (bodyNeedsUpdate && !dryRun) {
        const updatedBody = renderTriageIssueBody({
          alerts,
          fingerprint,
          branch: safeBranch,
          repository: safeRepo,
        });
        await githubRequestJson(`${repoBaseUrl}/issues/${existingIssue.number}`, {
          token: cleanToken,
          method: 'PATCH',
          body: { body: updatedBody },
          timeoutMs: safeTimeoutMs,
          fetchImpl,
        });
      }

      if (escalation) {
        const rawLabels = /** @type {RawGitHubLabel[]} */ (
          await fetchAllPages(`${repoBaseUrl}/labels?per_page=100`, {
            token: cleanToken,
            timeoutMs: safeTimeoutMs,
            apiBase: normalizedApiBase,
            fetchImpl,
          })
        );
        const existingLabelNames = rawLabels
          .map((item) => String(item?.name ?? '').trim())
          .filter(Boolean);
        const matchedPriority = existingLabelNames.find(
          (name) => name.toLowerCase() === escalation.desiredPriority.toLowerCase(),
        );

        if (matchedPriority) {
          appliedLabels = [matchedPriority];
          if (!dryRun) {
            await githubRequestJson(`${repoBaseUrl}/issues/${existingIssue.number}/labels`, {
              token: cleanToken,
              method: 'POST',
              body: { labels: [matchedPriority] },
              timeoutMs: safeTimeoutMs,
              fetchImpl,
            });
            for (const staleLabel of escalation.lowerPriorityLabels) {
              await githubRequestJson(
                `${repoBaseUrl}/issues/${existingIssue.number}/labels/${encodeURIComponent(staleLabel)}`,
                {
                  token: cleanToken,
                  method: 'DELETE',
                  timeoutMs: safeTimeoutMs,
                  fetchImpl,
                  allowNotFound: true,
                },
              );
            }
          }
        } else {
          missingLabels = [escalation.desiredPriority];
          if (!bodyNeedsUpdate) {
            action = 'unchanged';
          }
        }
      }
    }
  }

  const summaryMarkdown = renderRunSummary({
    repository: safeRepo,
    branch: safeBranch,
    action,
    openAlertsCount: alerts.length,
    highOrCriticalCount,
    issueNumber,
    issueUrl,
    appliedLabels,
    missingLabels,
    dryRun,
    fingerprint,
  });

  return {
    action,
    repository: safeRepo,
    branch: safeBranch,
    openAlertsCount: alerts.length,
    highOrCriticalCount,
    issueNumber,
    issueUrl,
    appliedLabels,
    missingLabels,
    dryRun,
    fingerprint,
    summaryMarkdown,
  };
}

/**
 * Formats CLI usage help text.
 *
 * @returns {string}
 */
function formatUsage() {
  return [
    'Usage: node scripts/triage-codeql-alerts.mjs [options]',
    '',
    'Options:',
    '  --repo <owner/repo>     Target GitHub repository (env: GITHUB_REPOSITORY)',
    '  --branch <name>         Target branch ref (default: main, env: TARGET_BRANCH)',
    '  --summary-file <path>   Write Markdown run summary to file (env: SUMMARY_FILE)',
    '  --timeout-ms <ms>       Per-request AbortController timeout (default: 10000, max: 30000)',
    '  --dry-run               Query alerts and render summary without mutating GitHub issues (env: DRY_RUN=true)',
    '  --help                  Show this help message',
    '',
    'Required env: GITHUB_TOKEN',
  ].join('\n');
}

/**
 * Parses CLI flags and runs weekly CodeQL alert triage.
 *
 * @param {string[]} [argv]
 * @param {Record<string, string | undefined>} [env]
 * @param {CliDeps} [deps]
 * @returns {Promise<number>}
 */
export async function runCli(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;
  const cwd = deps.cwd ?? process.cwd();

  let repository = String(env.GITHUB_REPOSITORY ?? '').trim();
  let branch = String(env.TARGET_BRANCH ?? DEFAULT_BRANCH).trim() || DEFAULT_BRANCH;
  let summaryFile = String(env.SUMMARY_FILE ?? '').trim();
  let dryRun = String(env.DRY_RUN ?? '').trim().toLowerCase() === 'true';
  let timeoutMs = DEFAULT_TIMEOUT_MS;
  const token = String(env.GITHUB_TOKEN ?? '').trim();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      stdout.write(`${formatUsage()}\n`);
      return 0;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg === '--repo' && i + 1 < argv.length) {
      repository = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === '--branch' && i + 1 < argv.length) {
      branch = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === '--summary-file' && i + 1 < argv.length) {
      summaryFile = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === '--timeout-ms' && i + 1 < argv.length) {
      const rawTimeout = argv[i + 1];
      const parsed = /^\d+$/.test(rawTimeout) ? Number.parseInt(rawTimeout, 10) : Number.NaN;
      if (!Number.isFinite(parsed) || parsed <= 0) {
        stderr.write(`Invalid --timeout-ms value: "${rawTimeout}"\n`);
        return 1;
      }
      timeoutMs = parsed;
      i += 1;
      continue;
    }
    stderr.write(`Unknown or incomplete argument: "${arg}"\n`);
    return 1;
  }

  try {
    const result = await triageCodeqlAlerts({
      repository,
      token,
      branch,
      dryRun,
      timeoutMs,
      apiBase: deps.apiBase ?? GITHUB_API_BASE,
      fetchImpl: deps.fetchImpl ?? globalThis.fetch,
    });

    if (summaryFile) {
      const resolvedSummary = path.resolve(cwd, summaryFile);
      mkdirSync(path.dirname(resolvedSummary), { recursive: true });
      writeFileSync(resolvedSummary, `${result.summaryMarkdown}\n`, 'utf8');
    }

    stdout.write(`${result.summaryMarkdown}\n`);
    return 0;
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    stderr.write(`CodeQL alert triage failed: ${redactSecret(rawMessage, token)}\n`);
    return 1;
  }
}

/**
 * Checks whether this module is being executed directly as a CLI script.
 *
 * @returns {boolean}
 */
function isDirectExecution() {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }

  /**
   * @param {string} target
   * @returns {string}
   */
  const resolveCanonical = (target) => {
    try {
      return realpathSync(target);
    } catch {
      return path.resolve(target);
    }
  };

  const entryPath = resolveCanonical(argv1);
  const modulePath = resolveCanonical(fileURLToPath(import.meta.url));
  if (process.platform === 'win32') {
    return entryPath.toLowerCase() === modulePath.toLowerCase();
  }
  return entryPath === modulePath;
}

if (isDirectExecution()) {
  runCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      const rawMessage = err instanceof Error ? err.message : String(err);
      process.stderr.write(
        `CodeQL alert triage failed: ${redactSecret(rawMessage, process.env.GITHUB_TOKEN ?? '')}\n`,
      );
      process.exitCode = 1;
    });
}

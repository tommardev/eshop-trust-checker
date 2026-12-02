import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HEADER_REGEX =
  /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?: .{10,72}$/;

export const HEADER_WITH_BANG_REGEX =
  /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?!?: .{10,72}$/;

export const SUBJECT_ISSUE_REF_REGEX =
  /\(\s*(?:(?:closes?|fix(?:es)?|resolves?)\s+)?#\d+\s*\)/i;

export const HEADER_BANG_REGEX = /^[a-z]+(?:\([^)]+\))?!:/i;

export const BREAKING_FOOTER_REGEX = /^\s*BREAKING[ -]CHANGE\s*:/mi;

export const RELEASE_AS_FOOTER_REGEX = /^\s*Release-As\s*:/mi;

export const AI_CONTEXT_PATH_PATTERNS = [/^AGENTS\.md$/, /^docs\//, /^\.agents\//];

export const MIN_BODY_NON_WHITESPACE_CHARS = 30;

const EXEMPT_HEADER_PATTERNS = [
  /^Merge\b/,
  /^Revert\b/,
  /^chore\(main\): release /,
];

const GIT_SCISSOR_REGEX = /^# -+ >8 -+\s*$/m;
const GIT_COMMENT_LINE_REGEX = /^#(?:\s|$)/;
const STANDALONE_CONTEXT_REGEX = /^Context:\s*$/;
const INLINE_CONTEXT_REGEX = /^Context:\s+\S/;
const BULLET_LINE_REGEX = /^\s*-\s+\S/;

/**
 * @typedef {Object} ValidateCommitOptions
 * @property {string} message
 * @property {string[]} [stagedFiles]
 * @property {boolean} [allowReleaseDirective]
 */

/**
 * @typedef {Object} CommitValidationResult
 * @property {boolean} ok
 * @property {string[]} errors
 * @property {boolean} exempt
 */

/**
 * Strips Git verbose scissor diffs, single-`#` Git comment lines (preserving
 * Markdown `## ...` headings), normalizes line endings to LF, and trims
 * leading/trailing empty lines.
 *
 * @param {string} rawMessage
 * @returns {string}
 */
export function stripGitCommentsAndDiff(rawMessage) {
  let normalized = String(rawMessage ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const scissorMatch = GIT_SCISSOR_REGEX.exec(normalized);
  if (scissorMatch && typeof scissorMatch.index === 'number') {
    normalized = normalized.slice(0, scissorMatch.index);
  }

  const keptLines = normalized
    .split('\n')
    .filter((line) => !GIT_COMMENT_LINE_REGEX.test(line));

  let start = 0;
  while (start < keptLines.length && keptLines[start].trim() === '') {
    start += 1;
  }

  let end = keptLines.length;
  while (end > start && keptLines[end - 1].trim() === '') {
    end -= 1;
  }

  return keptLines.slice(start, end).join('\n');
}

/**
 * Returns true if any staged file touches `AGENTS.md`, `docs/`, or `.agents/`.
 *
 * @param {string[]} [stagedFiles]
 * @returns {boolean}
 */
export function requiresContextSection(stagedFiles = []) {
  return stagedFiles.some((filePath) => {
    const normalizedPath = String(filePath ?? '').trim().replace(/\\/g, '/');
    return AI_CONTEXT_PATH_PATTERNS.some((pattern) => pattern.test(normalizedPath));
  });
}

/**
 * Returns true when `bodyLines` contains a standalone `Context:` heading line
 * followed (after optional blank lines) by at least one `- <text>` bullet line.
 *
 * @param {string[]} bodyLines
 * @returns {boolean}
 */
export function hasValidContextSection(bodyLines) {
  for (let i = 0; i < bodyLines.length; i += 1) {
    if (!STANDALONE_CONTEXT_REGEX.test(bodyLines[i])) {
      continue;
    }

    for (let j = i + 1; j < bodyLines.length; j += 1) {
      if (bodyLines[j].trim() === '') {
        continue;
      }
      if (BULLET_LINE_REGEX.test(bodyLines[j])) {
        return true;
      }
      break;
    }
  }

  return false;
}

/**
 * Validates a commit message against repository Conventional Commit, Pre-1.0
 * SemVer safety, body sufficiency, and conditional `Context:` rules.
 *
 * @param {ValidateCommitOptions} options
 * @returns {CommitValidationResult}
 */
export function validateCommitMessage({
  message,
  stagedFiles = [],
  allowReleaseDirective = false,
}) {
  const cleaned = stripGitCommentsAndDiff(message ?? '');
  const lines = cleaned === '' ? [] : cleaned.split('\n');
  const header = (lines[0] ?? '').trimEnd();

  if (!header) {
    return {
      ok: false,
      errors: ['Commit message header is empty.'],
      exempt: false,
    };
  }

  if (EXEMPT_HEADER_PATTERNS.some((pattern) => pattern.test(header))) {
    return {
      ok: true,
      errors: [],
      exempt: true,
    };
  }

  /** @type {string[]} */
  const errors = [];
  const restLines = lines.slice(1);
  const restText = restLines.join('\n');

  if (!allowReleaseDirective) {
    if (HEADER_BANG_REGEX.test(header)) {
      errors.push(
        'Pre-1.0 SemVer safety: "!" breaking-change marker in commit header is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
      );
    }
    if (BREAKING_FOOTER_REGEX.test(restText)) {
      errors.push(
        'Pre-1.0 SemVer safety: "BREAKING CHANGE:" / "BREAKING-CHANGE:" footer is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
      );
    }
    if (RELEASE_AS_FOOTER_REGEX.test(restText)) {
      errors.push(
        'Pre-1.0 SemVer safety: "Release-As:" footer is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
      );
    }
  }

  const headerRegex = allowReleaseDirective ? HEADER_WITH_BANG_REGEX : HEADER_REGEX;
  if (allowReleaseDirective || !HEADER_BANG_REGEX.test(header)) {
    if (!headerRegex.test(header)) {
      errors.push(
        `Invalid commit header "${header}". Expected format: ^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\\([a-z0-9-]+\\))?: .{10,72}$`,
      );
    } else {
      const colonIdx = header.indexOf(': ');
      const description = colonIdx >= 0 ? header.slice(colonIdx + 2) : '';
      if (description.trim().length < 10) {
        errors.push(
          `Commit header description must have at least 10 non-whitespace-trimmed characters (got ${description.trim().length}).`,
        );
      }
    }
  }

  if (SUBJECT_ISSUE_REF_REGEX.test(header)) {
    errors.push(
      'Subject hygiene: do not include parenthesized issue references such as (#123), (Closes #48), (Fixes #48), or (Resolves #48) in the commit subject line; move them to the commit body or footer.',
    );
  }

  if (lines.length >= 2 && lines[1].trim() !== '') {
    errors.push('Missing blank line separating commit header and body.');
  }

  const bodyLines = lines.length >= 3 && lines[1].trim() === '' ? lines.slice(2) : [];
  const bodyText = bodyLines.join('\n');
  const nonWhitespaceCount = bodyText.replace(/\s+/g, '').length;

  if (nonWhitespaceCount < MIN_BODY_NON_WHITESPACE_CHARS) {
    errors.push(
      `Commit body must explain WHY/WHAT with at least ${MIN_BODY_NON_WHITESPACE_CHARS} non-whitespace characters (got ${nonWhitespaceCount}).`,
    );
  }

  if (requiresContextSection(stagedFiles) && !hasValidContextSection(bodyLines)) {
    const hasInlineContext = restLines.some((line) => INLINE_CONTEXT_REGEX.test(line));
    if (hasInlineContext) {
      errors.push(
        'Invalid "Context:" section for staged AI/docs files (AGENTS.md, docs/, or .agents/): inline "Context: ..." prose is not allowed; place "Context:" on its own line followed by at least one "- ..." bullet.',
      );
    } else {
      errors.push(
        'Missing required "Context:" section for staged AI/docs files (AGENTS.md, docs/, or .agents/): add a standalone "Context:" line followed by at least one "- ..." bullet.',
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    exempt: false,
  };
}

/**
 * Formats validation errors with a concise valid example and `-F` handoff tip.
 *
 * @param {string[]} errors
 * @param {boolean} [includeContextExample]
 * @returns {string}
 */
export function formatValidationErrors(errors, includeContextExample = false) {
  const lines = [
    'Commit message rejected by scripts/validate-commit-msg.mjs:',
    '',
    ...errors.map((err) => `  - ${err}`),
    '',
    'Valid example:',
    '  fix(ci): harden preview smoke triggers, commit status, and auth route',
    '',
    '  Address review findings before merge:',
    '  - Add repository_dispatch trigger alongside deployment_status.',
    '  - Scope bypass header strictly to this project Vercel hosts.',
  ];

  if (includeContextExample) {
    lines.push(
      '',
      '  Context:',
      '  - Updated docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md Iteration Log for Issue #15.',
    );
  }

  lines.push(
    '',
    'Tip: Write multi-line commit messages to .gh-commit-body.md (gitignored) and run:',
    '  git commit -F .gh-commit-body.md',
  );

  return lines.join('\n');
}

/**
 * Parses CLI arguments for `scripts/validate-commit-msg.mjs`.
 *
 * @param {string[]} argv
 * @returns {{ commitMsgFile: string | null, stagedFiles: string[], stagedFilesFile: string | null, noGit: boolean, error: string | null }}
 */
function parseCliArgs(argv) {
  /** @type {string | null} */
  let commitMsgFile = null;
  /** @type {string[]} */
  const stagedFiles = [];
  /** @type {string | null} */
  let stagedFilesFile = null;
  let noGit = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-git') {
      noGit = true;
    } else if (arg === '--staged-file') {
      const next = argv[i + 1];
      if (!next) {
        return {
          commitMsgFile,
          stagedFiles,
          stagedFilesFile,
          noGit,
          error: 'Missing path argument after --staged-file.',
        };
      }
      stagedFiles.push(next);
      i += 1;
    } else if (arg === '--staged-files-file') {
      const next = argv[i + 1];
      if (!next) {
        return {
          commitMsgFile,
          stagedFiles,
          stagedFilesFile,
          noGit,
          error: 'Missing path argument after --staged-files-file.',
        };
      }
      stagedFilesFile = next;
      i += 1;
    } else if (arg.startsWith('-')) {
      return {
        commitMsgFile,
        stagedFiles,
        stagedFilesFile,
        noGit,
        error: `Unknown option: ${arg}`,
      };
    } else if (!commitMsgFile) {
      commitMsgFile = arg;
    } else {
      return {
        commitMsgFile,
        stagedFiles,
        stagedFilesFile,
        noGit,
        error: `Unexpected extra positional argument: ${arg}`,
      };
    }
  }

  if (!commitMsgFile) {
    return {
      commitMsgFile,
      stagedFiles,
      stagedFilesFile,
      noGit,
      error: 'Usage: node scripts/validate-commit-msg.mjs <commit-msg-file> [--staged-file <path>] [--staged-files-file <path>] [--no-git]',
    };
  }

  return { commitMsgFile, stagedFiles, stagedFilesFile, noGit, error: null };
}

/**
 * Runs the validator CLI and returns the exit code (`0` on pass, `1` on failure).
 *
 * @param {string[]} [argv]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {number}
 */
export function runCli(argv = process.argv.slice(2), env = process.env) {
  const parsed = parseCliArgs(argv);
  if (parsed.error || !parsed.commitMsgFile) {
    process.stderr.write(`${parsed.error ?? 'Missing commit message file path.'}\n`);
    return 1;
  }

  let rawMessage;
  try {
    rawMessage = readFileSync(parsed.commitMsgFile, 'utf8');
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Failed to read commit message file "${parsed.commitMsgFile}": ${reason}\n`);
    return 1;
  }

  /** @type {string[]} */
  const stagedFiles = [...parsed.stagedFiles];
  const hasExplicitStagedSource =
    parsed.noGit || parsed.stagedFiles.length > 0 || parsed.stagedFilesFile !== null;

  if (parsed.stagedFilesFile !== null) {
    try {
      const fileContent = readFileSync(parsed.stagedFilesFile, 'utf8');
      for (const line of fileContent.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) {
          stagedFiles.push(trimmed);
        }
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Failed to read staged files list "${parsed.stagedFilesFile}": ${reason}\n`);
      return 1;
    }
  } else if (!hasExplicitStagedSource) {
    try {
      const gitOutput = execFileSync('git', ['diff', '--cached', '--name-only'], {
        encoding: 'utf8',
      });
      for (const line of gitOutput.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) {
          stagedFiles.push(trimmed);
        }
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Failed to inspect staged files via git diff --cached --name-only: ${reason}\n`);
      return 1;
    }
  }

  const allowReleaseDirective = env.ALLOW_RELEASE_DIRECTIVE === '1';
  const result = validateCommitMessage({
    message: rawMessage,
    stagedFiles,
    allowReleaseDirective,
  });

  if (!result.ok) {
    const includeContextExample = requiresContextSection(stagedFiles);
    process.stderr.write(`${formatValidationErrors(result.errors, includeContextExample)}\n`);
    return 1;
  }

  return 0;
}

/**
 * Checks whether this module is being executed directly as a CLI script.
 *
 * @returns {boolean}
 */
function isDirectExecution() {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }

  /**
   * @param {string} targetPath
   * @returns {string}
   */
  const safeResolve = (targetPath) => {
    try {
      return realpathSync(targetPath);
    } catch {
      return path.resolve(targetPath);
    }
  };

  const entryPath = safeResolve(entryArg);
  const modulePath = safeResolve(fileURLToPath(import.meta.url));

  if (process.platform === 'win32') {
    return entryPath.toLowerCase() === modulePath.toLowerCase();
  }
  return entryPath === modulePath;
}

if (isDirectExecution()) {
  process.exitCode = runCli();
}

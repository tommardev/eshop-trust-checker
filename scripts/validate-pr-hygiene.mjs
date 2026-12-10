import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HEADER_REGEX,
  HEADER_WITH_BANG_REGEX,
  HEADER_BANG_REGEX,
  SUBJECT_ISSUE_REF_REGEX,
  BREAKING_FOOTER_REGEX,
  RELEASE_AS_FOOTER_REGEX,
  requiresContextSection,
  hasValidContextSection,
  validateCommitMessage,
} from './validate-commit-msg.mjs';

export const DEPENDABOT_TITLE_REGEX =
  /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?: .{10,120}$/;

export const DEPENDABOT_TITLE_WITH_BANG_REGEX =
  /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?!?: .{10,120}$/;

export const RELEASE_PLEASE_TITLE_REGEX = /^chore\(main\): release /;

const STANDALONE_CONTEXT_REGEX = /^Context:\s*$/;
const INLINE_CONTEXT_REGEX = /^Context:\s+\S/;
const BULLET_LINE_REGEX = /^\s*-\s+\S/;
const PLACEHOLDER_BULLET_REGEX = /^\s*-\s+(?:none|n\/a|tbd|todo)\b/i;
const GIT_REF_REGEX = /^(?!-)(?!.*\.\.)[A-Za-z0-9._/@^{}~-]+$/;
const GIT_MAX_BUFFER_BYTES = 16 * 1024 * 1024;

/**
 * Removes complete HTML comment blocks (`<!-- ... -->`) iteratively until no
 * complete comment markers remain, avoiding single-pass regex sanitization
 * issues on nested/reconstituted comments such as `<!<!--x-->-- ... -->`.
 *
 * @param {string} input
 * @returns {string}
 */
export function stripHtmlComments(input) {
  let text = String(input ?? '');
  let searchFrom = 0;

  while (true) {
    const start = text.indexOf('<!--', searchFrom);
    if (start === -1) {
      break;
    }
    const end = text.indexOf('-->', start + 4);
    if (end === -1) {
      break;
    }
    text = text.slice(0, start) + text.slice(end + 3);
    searchFrom = Math.max(0, start - 3);
  }

  return text;
}

/**
 * Classifies a pull request actor/mode for Layer-3 PR hygiene rules.
 *
 * @param {{ prAuthor?: string, headRef?: string, prTitle?: string, isSameRepo?: boolean }} [options]
 * @returns {'release-please' | 'dependabot' | 'standard'}
 */
export function classifyPrActor({
  prAuthor = '',
  headRef = '',
  prTitle = '',
  isSameRepo = true,
} = {}) {
  const author = String(prAuthor ?? '').trim();
  const ref = String(headRef ?? '').trim();
  const title = String(prTitle ?? '').trim();

  if (
    author === 'github-actions[bot]' &&
    ref.startsWith('release-please--') &&
    RELEASE_PLEASE_TITLE_REGEX.test(title) &&
    isSameRepo !== false
  ) {
    return 'release-please';
  }

  if (author === 'dependabot[bot]' && ref.startsWith('dependabot/') && isSameRepo !== false) {
    return 'dependabot';
  }

  return 'standard';
}

/**
 * Validates a pull request title against Conventional Commit and Pre-1.0 rules.
 *
 * @param {{ title?: string, mode?: 'release-please' | 'dependabot' | 'standard', allowReleaseDirective?: boolean }} [options]
 * @returns {{ ok: boolean, errors: string[], exempt: boolean }}
 */
export function validatePrTitle({
  title = '',
  mode = 'standard',
  allowReleaseDirective = false,
} = {}) {
  if (mode === 'release-please') {
    return { ok: true, errors: [], exempt: true };
  }

  const normalizedTitle = String(title ?? '').replace(/\r?\n/g, ' ').trim();
  if (!normalizedTitle) {
    return {
      ok: false,
      errors: ['PR title is empty.'],
      exempt: false,
    };
  }

  /** @type {string[]} */
  const errors = [];

  if (!allowReleaseDirective && HEADER_BANG_REGEX.test(normalizedTitle)) {
    errors.push(
      'Pre-1.0 SemVer safety: "!" breaking-change marker in PR title is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
    );
  }

  if (SUBJECT_ISSUE_REF_REGEX.test(normalizedTitle)) {
    errors.push(
      'Subject hygiene: do not include parenthesized issue references such as (#16), (Closes #16), (Fixes #16), or (Resolves #16) in the PR title; put them in the PR body instead.',
    );
  }

  if (allowReleaseDirective || !HEADER_BANG_REGEX.test(normalizedTitle)) {
    const isDependabot = mode === 'dependabot';
    const titleRegex = isDependabot
      ? allowReleaseDirective
        ? DEPENDABOT_TITLE_WITH_BANG_REGEX
        : DEPENDABOT_TITLE_REGEX
      : allowReleaseDirective
        ? HEADER_WITH_BANG_REGEX
        : HEADER_REGEX;

    if (!titleRegex.test(normalizedTitle)) {
      const maxLen = isDependabot ? 120 : 72;
      errors.push(
        `Invalid PR title "${normalizedTitle}". Expected format: ^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\\([a-z0-9-]+\\))?: .{10,${maxLen}}$`,
      );
    } else {
      const colonIdx = normalizedTitle.indexOf(': ');
      const description = colonIdx >= 0 ? normalizedTitle.slice(colonIdx + 2) : '';
      if (description.trim().length < 10) {
        errors.push(
          `PR title description must have at least 10 non-whitespace-trimmed characters (got ${description.trim().length}).`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    exempt: false,
  };
}

/**
 * Returns true if any standalone `Context:` section in `bodyLines` contains at
 * least one immediate `- <text>` bullet that is not a placeholder (`None`, `N/A`,
 * `TBD`, `TODO`).
 *
 * @param {string[]} bodyLines
 * @returns {boolean}
 */
function hasConcreteContextBullet(bodyLines) {
  for (let i = 0; i < bodyLines.length; i += 1) {
    if (!STANDALONE_CONTEXT_REGEX.test(bodyLines[i])) {
      continue;
    }

    let sawBullet = false;
    for (let j = i + 1; j < bodyLines.length; j += 1) {
      const line = bodyLines[j];
      if (line.trim() === '') {
        if (sawBullet) {
          break;
        }
        continue;
      }
      if (BULLET_LINE_REGEX.test(line)) {
        sawBullet = true;
        if (!PLACEHOLDER_BULLET_REGEX.test(line)) {
          return true;
        }
        continue;
      }
      break;
    }
  }

  return false;
}

/**
 * Validates a pull request body for Pre-1.0 release-directive safety and
 * conditional `Context:` preservation when `AGENTS.md`, `docs/`, or `.agents/`
 * are modified.
 *
 * @param {{ body?: string, changedFiles?: string[], mode?: 'release-please' | 'dependabot' | 'standard', allowReleaseDirective?: boolean }} [options]
 * @returns {{ ok: boolean, errors: string[], exempt: boolean, contextRequired: boolean }}
 */
export function validatePrBody({
  body = '',
  changedFiles = [],
  mode = 'standard',
  allowReleaseDirective = false,
} = {}) {
  if (mode === 'release-please' || mode === 'dependabot') {
    return { ok: true, errors: [], exempt: true, contextRequired: false };
  }

  const normalizedBody = stripHtmlComments(
    String(body ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n'),
  );
  const bodyLines = normalizedBody === '' ? [] : normalizedBody.split('\n');

  /** @type {string[]} */
  const errors = [];

  if (!allowReleaseDirective) {
    if (BREAKING_FOOTER_REGEX.test(normalizedBody)) {
      errors.push(
        'Pre-1.0 SemVer safety: "BREAKING CHANGE:" / "BREAKING-CHANGE:" footer in PR body is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
      );
    }
    if (RELEASE_AS_FOOTER_REGEX.test(normalizedBody)) {
      errors.push(
        'Pre-1.0 SemVer safety: "Release-As:" footer in PR body is forbidden unless ALLOW_RELEASE_DIRECTIVE=1 is explicitly set by a human.',
      );
    }
  }

  const contextRequired = requiresContextSection(changedFiles);
  if (contextRequired) {
    if (!hasValidContextSection(bodyLines)) {
      const hasInlineContext = bodyLines.some((line) => INLINE_CONTEXT_REGEX.test(line));
      if (hasInlineContext) {
        errors.push(
          'Invalid "Context:" section in PR body for changed AI/docs files (AGENTS.md, docs/, or .agents/): inline "Context: ..." prose is not allowed; place "Context:" on its own line followed by at least one concrete "- ..." bullet.',
        );
      } else {
        errors.push(
          'Missing required "Context:" section in PR body for changed AI/docs files (AGENTS.md, docs/, or .agents/): add a standalone "Context:" line followed by at least one concrete "- ..." bullet so squash-merges preserve Context: on main.',
        );
      }
    } else if (!hasConcreteContextBullet(bodyLines)) {
      errors.push(
        'Placeholder-only "Context:" section in PR body for changed AI/docs files (AGENTS.md, docs/, or .agents/): replace "- None" (or N/A / TBD / TODO) with concrete WHY/WHAT context bullets.',
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    exempt: false,
    contextRequired,
  };
}

/**
 * Validates every non-merge commit in a PR range by reusing `validateCommitMessage`.
 *
 * @param {{ commits?: Array<{ sha: string, message: string, files?: string[] }>, mode?: 'release-please' | 'dependabot' | 'standard', allowReleaseDirective?: boolean }} [options]
 * @returns {{ ok: boolean, errors: string[], exempt: boolean, checkedCount: number }}
 */
export function validatePrCommits({
  commits = [],
  mode = 'standard',
  allowReleaseDirective = false,
} = {}) {
  if (mode === 'release-please' || mode === 'dependabot') {
    return { ok: true, errors: [], exempt: true, checkedCount: 0 };
  }

  /** @type {string[]} */
  const errors = [];

  for (const commit of commits) {
    const shortSha = String(commit?.sha ?? '').slice(0, 7) || 'unknown';
    const result = validateCommitMessage({
      message: commit?.message ?? '',
      stagedFiles: commit?.files ?? [],
      allowReleaseDirective,
    });
    if (!result.ok) {
      for (const err of result.errors) {
        errors.push(`Commit ${shortSha}: ${err}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    exempt: false,
    checkedCount: commits.length,
  };
}

/**
 * Safely parses JSON text without throwing.
 *
 * @param {string} raw
 * @param {string} label
 * @returns {{ ok: true, data: any } | { ok: false, error: string }}
 */
function safeParseJson(raw, label) {
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Malformed JSON in ${label}: ${reason}` };
  }
}

/**
 * Blocks manual edits to `CHANGELOG.md`, `.release-please-manifest.json`, and
 * `"version"` fields inside `package.json` / `package-lock.json` on all non-release
 * PRs (including both `standard` and `dependabot` PRs).
 *
 * @param {{ changedFiles?: string[], readFileAtRef?: (ref: string, filePath: string) => string | null, baseRef?: string, headRef?: string, mode?: 'release-please' | 'dependabot' | 'standard' }} [options]
 * @returns {{ ok: boolean, errors: string[], exempt: boolean }}
 */
export function validateVersionAndChangelogGuard({
  changedFiles = [],
  readFileAtRef,
  baseRef = '',
  headRef = '',
  mode = 'standard',
} = {}) {
  if (mode === 'release-please') {
    return { ok: true, errors: [], exempt: true };
  }

  const normalizedFiles = new Set(
    changedFiles.map((filePath) => String(filePath ?? '').trim().replace(/\\/g, '/')),
  );

  /** @type {string[]} */
  const errors = [];

  if (normalizedFiles.has('CHANGELOG.md')) {
    errors.push(
      'Manual edits to CHANGELOG.md are forbidden on non-release PRs (managed by release-please).',
    );
  }

  if (normalizedFiles.has('.release-please-manifest.json')) {
    errors.push(
      'Manual edits to .release-please-manifest.json are forbidden on non-release PRs (managed by release-please).',
    );
  }

  const needsPackageCheck =
    normalizedFiles.has('package.json') || normalizedFiles.has('package-lock.json');

  if (needsPackageCheck && typeof readFileAtRef !== 'function') {
    errors.push(
      'Unable to verify package.json / package-lock.json version guard: missing readFileAtRef helper.',
    );
    return { ok: false, errors, exempt: false };
  }

  if (normalizedFiles.has('package.json')) {
    const baseRaw = readFileAtRef(baseRef, 'package.json');
    const headRaw = readFileAtRef(headRef, 'package.json');

    if (headRaw === null || headRaw === undefined) {
      errors.push('package.json is missing or unreadable at head ref.');
    } else {
      const headParsed = safeParseJson(headRaw, 'head package.json');
      if (!headParsed.ok) {
        errors.push(headParsed.error);
      } else if (baseRaw !== null && baseRaw !== undefined) {
        const baseParsed = safeParseJson(baseRaw, 'base package.json');
        if (!baseParsed.ok) {
          errors.push(baseParsed.error);
        } else if (baseParsed.data?.version !== headParsed.data?.version) {
          errors.push(
            `Manual "version" change in package.json is forbidden on non-release PRs (base: ${JSON.stringify(baseParsed.data?.version)}, head: ${JSON.stringify(headParsed.data?.version)}). Versions are managed by release-please.`,
          );
        }
      }
    }
  }

  if (normalizedFiles.has('package-lock.json')) {
    const baseRaw = readFileAtRef(baseRef, 'package-lock.json');
    const headRaw = readFileAtRef(headRef, 'package-lock.json');

    if (headRaw !== null && headRaw !== undefined) {
      const headParsed = safeParseJson(headRaw, 'head package-lock.json');
      if (!headParsed.ok) {
        errors.push(headParsed.error);
      } else if (baseRaw !== null && baseRaw !== undefined) {
        const baseParsed = safeParseJson(baseRaw, 'base package-lock.json');
        if (!baseParsed.ok) {
          errors.push(baseParsed.error);
        } else {
          const baseRootVersion = baseParsed.data?.version;
          const headRootVersion = headParsed.data?.version;
          const basePkgVersion = baseParsed.data?.packages?.['']?.version;
          const headPkgVersion = headParsed.data?.packages?.['']?.version;

          if (baseRootVersion !== headRootVersion || basePkgVersion !== headPkgVersion) {
            errors.push(
              `Manual "version" change in package-lock.json is forbidden on non-release PRs (root: ${JSON.stringify(baseRootVersion)} -> ${JSON.stringify(headRootVersion)}, packages[""]: ${JSON.stringify(basePkgVersion)} -> ${JSON.stringify(headPkgVersion)}). Versions are managed by release-please.`,
            );
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    exempt: false,
  };
}

/**
 * Orchestrates all Layer-3 PR hygiene checks.
 *
 * @param {{ prTitle?: string, prBody?: string, prAuthor?: string, headRef?: string, isSameRepo?: boolean, changedFiles?: string[], commits?: Array<{ sha: string, message: string, files?: string[] }>, readFileAtRef?: (ref: string, filePath: string) => string | null, baseRef?: string, headSha?: string, allowReleaseDirective?: boolean }} [options]
 */
export function validatePrHygiene({
  prTitle = '',
  prBody = '',
  prAuthor = '',
  headRef = '',
  isSameRepo = true,
  changedFiles = [],
  commits = [],
  readFileAtRef,
  baseRef = '',
  headSha = '',
  allowReleaseDirective = false,
} = {}) {
  const mode = classifyPrActor({ prAuthor, headRef, prTitle, isSameRepo });

  const title = validatePrTitle({ title: prTitle, mode, allowReleaseDirective });
  const body = validatePrBody({ body: prBody, changedFiles, mode, allowReleaseDirective });
  const commitsResult = validatePrCommits({ commits, mode, allowReleaseDirective });
  const versionGuard = validateVersionAndChangelogGuard({
    changedFiles,
    readFileAtRef,
    baseRef,
    headRef: headSha,
    mode,
  });

  const errors = [
    ...title.errors,
    ...body.errors,
    ...commitsResult.errors,
    ...versionGuard.errors,
  ];

  return {
    ok: errors.length === 0,
    mode,
    checks: {
      title,
      body,
      commits: commitsResult,
      versionGuard,
    },
    errors,
    changedFilesCount: changedFiles.length,
    commitsCount: commits.length,
  };
}

/**
 * Escapes inline Markdown/HTML control characters so untrusted PR titles or
 * commit headers cannot inject links, raw HTML, or headings into job summaries.
 *
 * @param {string} text
 * @returns {string}
 */
function escapeMarkdownInline(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([\\`[\]|])/g, '\\$1');
}

/**
 * Formats a concise Markdown summary suitable for `$GITHUB_STEP_SUMMARY`.
 *
 * @param {ReturnType<typeof validatePrHygiene>} result
 * @returns {string}
 */
export function formatSummaryMarkdown(result) {
  /**
   * @param {{ ok: boolean, exempt: boolean, errors: string[] }} check
   * @returns {string}
   */
  const statusLabel = (check) => {
    if (check.exempt) {
      return 'EXEMPT';
    }
    return check.ok ? 'PASS' : 'FAIL';
  };

  /**
   * @param {{ ok: boolean, exempt: boolean, errors: string[] }} check
   * @param {string} passNote
   * @returns {string}
   */
  const detailLabel = (check, passNote) => {
    if (check.exempt) {
      return `Exempt (${result.mode})`;
    }
    if (check.ok) {
      return passNote;
    }
    return `${check.errors.length} error(s)`;
  };

  const bodyPassNote = result.checks.body.contextRequired
    ? 'Valid Context: section verified'
    : 'No AI/docs Context: required';

  const lines = [
    `Mode: \`${result.mode}\` · Changed files: \`${result.changedFilesCount}\` · Non-merge commits: \`${result.commitsCount}\``,
    '',
    '| Check | Status | Details |',
    '| --- | --- | --- |',
    `| PR Title | \`${statusLabel(result.checks.title)}\` | ${detailLabel(result.checks.title, 'Conventional Commit title verified')} |`,
    `| PR Body & Context | \`${statusLabel(result.checks.body)}\` | ${detailLabel(result.checks.body, bodyPassNote)} |`,
    `| PR Commits | \`${statusLabel(result.checks.commits)}\` | ${detailLabel(result.checks.commits, `${result.checks.commits.checkedCount} commit(s) verified`)} |`,
    `| Version & Changelog Guard | \`${statusLabel(result.checks.versionGuard)}\` | ${detailLabel(result.checks.versionGuard, 'No manual version/changelog edits')} |`,
  ];

  if (!result.ok) {
    lines.push('', '#### Hygiene Errors', '');
    for (const err of result.errors) {
      lines.push(`- ${escapeMarkdownInline(err)}`);
    }
  }

  return lines.join('\n');
}

/**
 * Executes git with argument arrays (never shell-interpolated).
 *
 * @param {string[]} args
 * @param {{ cwd?: string, allowFailure?: boolean }} [options]
 * @returns {string | null}
 */
function runGit(args, { cwd = process.cwd(), allowFailure = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: GIT_MAX_BUFFER_BYTES,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    const errObj = /** @type {{ status?: unknown, signal?: unknown, code?: unknown } | null} */ (
      err && typeof err === 'object' ? err : null
    );
    const isGitExitError =
      errObj !== null &&
      typeof errObj.status === 'number' &&
      !errObj.signal &&
      errObj.code !== 'ENOBUFS';
    if (allowFailure && isGitExitError) {
      return null;
    }
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`git ${args.join(' ')} failed: ${reason}`);
  }
}

/**
 * Creates a git repository inspector backed by `execFileSync('git', ...)`.
 *
 * @param {{ cwd?: string }} [options]
 */
export function createGitInspector({ cwd = process.cwd() } = {}) {
  return {
    /**
     * @param {string} baseSha
     * @param {string} headSha
     * @returns {string}
     */
    getMergeBase(baseSha, headSha) {
      const output = runGit(['merge-base', baseSha, headSha], { cwd });
      return String(output ?? '').trim();
    },

    /**
     * @param {string} mergeBase
     * @param {string} headSha
     * @returns {string[]}
     */
    getChangedFiles(mergeBase, headSha) {
      const output = runGit(['diff', '--name-only', mergeBase, headSha, '--'], { cwd });
      return String(output ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    },

    /**
     * @param {string} mergeBase
     * @param {string} headSha
     * @returns {Array<{ sha: string, message: string, files: string[] }>}
     */
    getCommits(mergeBase, headSha) {
      const revList = runGit(['rev-list', '--no-merges', `${mergeBase}..${headSha}`], { cwd });
      const shas = String(revList ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      return shas.map((sha) => {
        const message = String(runGit(['log', '-1', '--format=%B', sha], { cwd }) ?? '');
        const filesRaw = String(
          runGit(['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha], { cwd }) ?? '',
        );
        const files = filesRaw
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        return { sha, message, files };
      });
    },

    /**
     * @param {string} ref
     * @param {string} filePath
     * @returns {string | null}
     */
    readFileAtRef(ref, filePath) {
      const normalizedPath = String(filePath).replace(/\\/g, '/');
      return runGit(['show', `${ref}:${normalizedPath}`], { cwd, allowFailure: true });
    },
  };
}

/**
 * Parses optional CLI flags (`--cwd`, `--summary-file`).
 *
 * @param {string[]} argv
 * @returns {{ cwd: string | null, summaryFile: string | null, error: string | null }}
 */
function parseCliArgs(argv) {
  /** @type {string | null} */
  let cwd = null;
  /** @type {string | null} */
  let summaryFile = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--cwd') {
      const next = argv[i + 1];
      if (!next) {
        return { cwd, summaryFile, error: 'Missing path argument after --cwd.' };
      }
      cwd = next;
      i += 1;
    } else if (arg === '--summary-file') {
      const next = argv[i + 1];
      if (!next) {
        return { cwd, summaryFile, error: 'Missing path argument after --summary-file.' };
      }
      summaryFile = next;
      i += 1;
    } else {
      return { cwd, summaryFile, error: `Unknown argument: ${arg}` };
    }
  }

  return { cwd, summaryFile, error: null };
}

/**
 * Runs the PR Hygiene CLI and returns the exit code (`0` on pass, `1` on failure).
 *
 * @param {string[]} [argv]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {number}
 */
export function runCli(argv = process.argv.slice(2), env = process.env) {
  const parsed = parseCliArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n`);
    return 1;
  }

  const cwd = parsed.cwd ?? process.cwd();
  const summaryFile = parsed.summaryFile ?? env.PR_HYGIENE_SUMMARY_FILE ?? '';
  const prTitle = env.PR_TITLE ?? '';
  const prBody = env.PR_BODY ?? '';
  const prAuthor = env.PR_AUTHOR ?? '';
  const headRef = env.PR_HEAD_REF ?? '';
  const baseSha = (env.PR_BASE_SHA ?? '').trim();
  const headSha = (env.PR_HEAD_SHA ?? '').trim();
  const sameRepoRaw = String(env.PR_SAME_REPO ?? 'true').trim().toLowerCase();
  const isSameRepo = sameRepoRaw !== 'false' && sameRepoRaw !== '0';
  const allowReleaseDirective = env.ALLOW_RELEASE_DIRECTIVE === '1';

  if (!baseSha || !headSha) {
    process.stderr.write(
      'PR Hygiene validator requires PR_BASE_SHA and PR_HEAD_SHA environment variables.\n',
    );
    return 1;
  }

  if (!GIT_REF_REGEX.test(baseSha) || !GIT_REF_REGEX.test(headSha)) {
    process.stderr.write(
      'PR Hygiene validator rejected invalid PR_BASE_SHA or PR_HEAD_SHA git ref.\n',
    );
    return 1;
  }

  const inspector = createGitInspector({ cwd });
  let mergeBase;
  let changedFiles;
  let commits;

  try {
    mergeBase = inspector.getMergeBase(baseSha, headSha);
    changedFiles = inspector.getChangedFiles(mergeBase, headSha);
    commits = inspector.getCommits(mergeBase, headSha);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Failed to inspect PR git range: ${reason}\n`);
    return 1;
  }

  const result = validatePrHygiene({
    prTitle,
    prBody,
    prAuthor,
    headRef,
    isSameRepo,
    changedFiles,
    commits,
    readFileAtRef: inspector.readFileAtRef,
    baseRef: mergeBase,
    headSha,
    allowReleaseDirective,
  });

  if (summaryFile) {
    try {
      const resolvedSummary = path.resolve(cwd, summaryFile);
      mkdirSync(path.dirname(resolvedSummary), { recursive: true });
      writeFileSync(resolvedSummary, `${formatSummaryMarkdown(result)}\n`, 'utf8');
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Failed to write PR Hygiene summary file "${summaryFile}": ${reason}\n`);
      return 1;
    }
  }

  if (!result.ok) {
    const errorLines = [
      `PR Hygiene failed (mode=${result.mode}):`,
      ...result.errors.map((err) => `  - ${err}`),
    ];
    process.stderr.write(`${errorLines.join('\n')}\n`);
    return 1;
  }

  process.stdout.write(
    `PR Hygiene passed (mode=${result.mode}, files=${result.changedFilesCount}, commits=${result.commitsCount}).\n`,
  );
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

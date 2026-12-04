import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  classifyPrActor,
  formatSummaryMarkdown,
  stripHtmlComments,
  validatePrBody,
  validatePrHygiene,
  validatePrTitle,
  validateVersionAndChangelogGuard,
} from '../../scripts/validate-pr-hygiene.mjs';
import { resolveRepoPath } from '../helpers/workflow-yaml.ts';

const VALIDATOR_PATH = resolveRepoPath('scripts/validate-pr-hygiene.mjs');

const VALID_COMMIT_BODY =
  'Explain why this governance change is needed and what verification behavior was added.';

function git(cwd: string, hooksDir: string, args: string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'commit.gpgsign=false',
      '-c',
      `core.hooksPath=${hooksDir}`,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      ...args,
    ],
    {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
}

function initTempGitRepo(): { tmpDir: string; repoDir: string; hooksDir: string; mainSha: string } {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'pr-hygiene-test-'));
  const repoDir = path.join(tmpDir, 'repo');
  const hooksDir = path.join(tmpDir, 'empty-hooks');
  mkdirSync(repoDir, { recursive: true });
  mkdirSync(hooksDir, { recursive: true });

  git(repoDir, hooksDir, ['init', '--initial-branch=main']);

  writeFileSync(
    path.join(repoDir, 'package.json'),
    `${JSON.stringify({ name: 'fixture-repo', version: '0.1.6', scripts: { test: 'echo ok' } }, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    path.join(repoDir, 'package-lock.json'),
    `${JSON.stringify(
      {
        name: 'fixture-repo',
        version: '0.1.6',
        lockfileVersion: 3,
        packages: { '': { name: 'fixture-repo', version: '0.1.6' } },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  mkdirSync(path.join(repoDir, 'docs'), { recursive: true });
  writeFileSync(path.join(repoDir, 'docs', 'NOTES.md'), '# Notes\n', 'utf8');

  git(repoDir, hooksDir, ['add', '-A']);
  git(repoDir, hooksDir, [
    'commit',
    '-m',
    `chore: initialize fixture repository\n\n${VALID_COMMIT_BODY}\n\nContext:\n- Seed fixture repository for offline PR hygiene tests.`,
  ]);

  const mainSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);
  return { tmpDir, repoDir, hooksDir, mainSha };
}

describe('classifyPrActor', () => {
  it('classifies genuine release-please PR as release-please', () => {
    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'github-actions[bot]',
        headRef: 'release-please--branches--main',
        prTitle: 'chore(main): release 0.1.7',
        isSameRepo: true,
      }),
      'release-please',
    );
  });

  it('rejects spoofed release-please branches from non-bots or forks', () => {
    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'contributor',
        headRef: 'release-please--branches--main',
        prTitle: 'chore(main): release 0.1.7',
        isSameRepo: true,
      }),
      'standard',
    );

    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'github-actions[bot]',
        headRef: 'release-please--branches--main',
        prTitle: 'chore(main): release 0.1.7',
        isSameRepo: false,
      }),
      'standard',
    );

    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'github-actions[bot]',
        headRef: 'release-please--branches--main',
        prTitle: 'feat: spoofed non-release title',
        isSameRepo: true,
      }),
      'standard',
    );
  });

  it('classifies genuine dependabot[bot] PR as dependabot and standard users as standard', () => {
    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'dependabot[bot]',
        headRef: 'dependabot/npm_and_yarn/npm-minor-patch-1234',
        prTitle: 'chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates',
        isSameRepo: true,
      }),
      'dependabot',
    );

    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'contributor',
        headRef: 'dependabot/npm_and_yarn/spoof',
        prTitle: 'chore(deps): spoof dependabot branch',
        isSameRepo: true,
      }),
      'standard',
    );

    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'dependabot[bot]',
        headRef: 'dependabot/npm_and_yarn/npm-minor-patch-1234',
        prTitle: 'chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates',
        isSameRepo: false,
      }),
      'standard',
    );

    assert.strictEqual(
      classifyPrActor({
        prAuthor: 'tommardev',
        headRef: 'feat/issue-16-governance',
        prTitle: 'ci: add Layer-3 PR hygiene workflow',
        isSameRepo: true,
      }),
      'standard',
    );
  });
});

describe('validatePrTitle', () => {
  it('accepts all 9 valid Conventional Commit tags with and without scope', () => {
    const tags = ['feat', 'fix', 'refactor', 'docs', 'test', 'chore', 'ci', 'perf', 'style'];
    for (const tag of tags) {
      const noScope = validatePrTitle({ title: `${tag}: implement concise valid title` });
      assert.strictEqual(noScope.ok, true, `Expected ${tag}: without scope to pass`);

      const withScope = validatePrTitle({
        title: `${tag}(governance): implement concise valid title`,
      });
      assert.strictEqual(withScope.ok, true, `Expected ${tag}(scope): to pass`);
    }
  });

  it('rejects invalid tags, empty/short/long descriptions, parenthesized issue refs, and !: unless allowed', () => {
    assert.strictEqual(validatePrTitle({ title: '' }).ok, false);
    assert.strictEqual(validatePrTitle({ title: 'build: update webpack pipeline config' }).ok, false);
    assert.strictEqual(validatePrTitle({ title: 'fix: too short' }).ok, false);
    assert.strictEqual(
      validatePrTitle({
        title: `feat: ${'a'.repeat(73)}`,
      }).ok,
      false,
    );

    const hashRef = validatePrTitle({ title: 'ci: add PR hygiene workflow (#16)' });
    assert.strictEqual(hashRef.ok, false);
    assert.ok(hashRef.errors.some((err) => err.includes('issue references')));

    const closesRef = validatePrTitle({ title: 'ci: add PR hygiene workflow (Closes #16)' });
    assert.strictEqual(closesRef.ok, false);

    const bangBlocked = validatePrTitle({
      title: 'feat!: break public audit response schema',
      allowReleaseDirective: false,
    });
    assert.strictEqual(bangBlocked.ok, false);
    assert.ok(bangBlocked.errors.some((err) => err.includes('Pre-1.0 SemVer safety')));

    const bangAllowed = validatePrTitle({
      title: 'feat!: break public audit response schema',
      allowReleaseDirective: true,
    });
    assert.strictEqual(bangAllowed.ok, true);
  });

  it('allows grouped Dependabot titles up to 120 chars and release-please release titles', () => {
    const groupedDependabotTitle =
      'chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates';
    assert.strictEqual(
      validatePrTitle({ title: groupedDependabotTitle, mode: 'dependabot' }).ok,
      true,
    );

    const tooLongDependabotTitle = `chore(deps): ${'x'.repeat(121)}`;
    assert.strictEqual(
      validatePrTitle({ title: tooLongDependabotTitle, mode: 'dependabot' }).ok,
      false,
    );

    const releasePleaseTitle = validatePrTitle({
      title: 'chore(main): release 0.1.7',
      mode: 'release-please',
    });
    assert.strictEqual(releasePleaseTitle.ok, true);
    assert.strictEqual(releasePleaseTitle.exempt, true);
  });
});

describe('validatePrBody', () => {
  it('passes when no AGENTS.md, docs/, or .agents/ files changed even with Context: - None', () => {
    const res = validatePrBody({
      body: '## Context (AI Layer & Docs)\n\nContext:\n- None\n\n## Validation\n- npm test: passed',
      changedFiles: ['src/lib/audit-engine.ts'],
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.contextRequired, false);
  });

  it('fails when docs/PRD.md changed and Context: is missing or only has placeholder bullets', () => {
    const missing = validatePrBody({
      body: '## Summary\n\n- Updated product requirements.',
      changedFiles: ['docs/PRD.md'],
    });
    assert.strictEqual(missing.ok, false);
    assert.strictEqual(missing.contextRequired, true);
    assert.ok(missing.errors.some((err) => err.includes('Missing required "Context:"')));

    const placeholderNone = validatePrBody({
      body: [
        '## Context (AI Layer & Docs)',
        '',
        'Context:',
        '- None',
        '',
        '## Validation',
        '- `npm test`: passed',
      ].join('\n'),
      changedFiles: ['docs/PRD.md'],
    });
    assert.strictEqual(placeholderNone.ok, false);
    assert.ok(placeholderNone.errors.some((err) => err.includes('Placeholder-only')));

    const placeholderNa = validatePrBody({
      body: 'Context:\n- N/A\n\n## Follow-Up Issues\n- Real bullet in later section',
      changedFiles: ['AGENTS.md'],
    });
    assert.strictEqual(placeholderNa.ok, false);
    assert.ok(placeholderNa.errors.some((err) => err.includes('Placeholder-only')));
  });

  it('passes when HTML comments are stripped and real Context: bullets are present', () => {
    const res = validatePrBody({
      body: [
        '## Context (AI Layer & Docs)',
        '',
        '<!-- Required when changing AGENTS.md, docs/, or .agents/ so GitHub squash-merges preserve Context: on main. -->',
        'Context:',
        '- Updated docs/PRD.md to clarify offline compliance audit behavior.',
      ].join('\n'),
      changedFiles: ['docs/PRD.md'],
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.contextRequired, true);
  });

  it('strips nested/reconstituted HTML comments cleanly and leaves unclosed markers fail-closed', () => {
    assert.strictEqual(
      stripHtmlComments('before <!<!--inner-->-- hidden --> after'),
      'before  after',
    );

    const nestedHiddenContext = validatePrBody({
      body: '<!<!--x-->-- Context:\n- Hidden context inside reconstituted comment -->\n## Summary\n- No real context.',
      changedFiles: ['docs/PRD.md'],
    });
    assert.strictEqual(nestedHiddenContext.ok, false);
    assert.ok(nestedHiddenContext.errors.some((err) => err.includes('Missing required "Context:"')));

    const unclosedBreaking = validatePrBody({
      body: '<!-- unclosed comment\nBREAKING CHANGE: alters public API schema',
      changedFiles: ['src/lib/audit-engine.ts'],
      allowReleaseDirective: false,
    });
    assert.strictEqual(unclosedBreaking.ok, false);
    assert.ok(unclosedBreaking.errors.some((err) => err.includes('BREAKING CHANGE')));

    const inlineContext = validatePrBody({
      body: 'Context: inline prose instead of bullets',
      changedFiles: ['docs/PRD.md'],
    });
    assert.strictEqual(inlineContext.ok, false);
    assert.ok(inlineContext.errors.some((err) => err.includes('inline "Context: ..." prose')));
  });

  it('rejects BREAKING CHANGE: and Release-As: unless allowReleaseDirective is true, and exempts bots', () => {
    const breakingBlocked = validatePrBody({
      body: 'Summary\n\nBREAKING CHANGE: alters API schema',
      changedFiles: ['src/lib/audit-engine.ts'],
      allowReleaseDirective: false,
    });
    assert.strictEqual(breakingBlocked.ok, false);
    assert.ok(breakingBlocked.errors.some((err) => err.includes('BREAKING CHANGE')));

    const releaseAsBlocked = validatePrBody({
      body: 'Summary\n\nRelease-As: 0.2.0',
      changedFiles: ['src/lib/audit-engine.ts'],
      allowReleaseDirective: false,
    });
    assert.strictEqual(releaseAsBlocked.ok, false);
    assert.ok(releaseAsBlocked.errors.some((err) => err.includes('Release-As:')));

    const allowed = validatePrBody({
      body: 'Summary\n\nBREAKING CHANGE: intentional\nRelease-As: 0.2.0',
      changedFiles: ['src/lib/audit-engine.ts'],
      allowReleaseDirective: true,
    });
    assert.strictEqual(allowed.ok, true);

    assert.strictEqual(
      validatePrBody({
        body: '',
        changedFiles: ['docs/PRD.md'],
        mode: 'release-please',
      }).exempt,
      true,
    );
    assert.strictEqual(
      validatePrBody({
        body: '',
        changedFiles: ['docs/PRD.md'],
        mode: 'dependabot',
      }).exempt,
      true,
    );
  });
});

describe('validateVersionAndChangelogGuard', () => {
  const makeReader =
    (filesByRef: Record<string, Record<string, string>>) =>
    (ref: string, filePath: string): string | null =>
      filesByRef[ref]?.[filePath] ?? null;

  it('allows package.json and package-lock.json edits when version fields are unchanged', () => {
    const readFileAtRef = makeReader({
      base: {
        'package.json': JSON.stringify({ name: 'app', version: '0.1.6', devDependencies: {} }),
        'package-lock.json': JSON.stringify({
          name: 'app',
          version: '0.1.6',
          packages: { '': { version: '0.1.6' } },
        }),
      },
      head: {
        'package.json': JSON.stringify({
          name: 'app',
          version: '0.1.6',
          devDependencies: { prettier: '3.0.0' },
        }),
        'package-lock.json': JSON.stringify({
          name: 'app',
          version: '0.1.6',
          packages: { '': { version: '0.1.6' }, 'node_modules/prettier': { version: '3.0.0' } },
        }),
      },
    });

    const res = validateVersionAndChangelogGuard({
      changedFiles: ['package.json', 'package-lock.json'],
      readFileAtRef,
      baseRef: 'base',
      headRef: 'head',
      mode: 'standard',
    });
    assert.strictEqual(res.ok, true);
  });

  it('blocks version changes in package.json or package-lock.json and edits to CHANGELOG.md or manifest', () => {
    const pkgBumpReader = makeReader({
      base: { 'package.json': JSON.stringify({ version: '0.1.6' }) },
      head: { 'package.json': JSON.stringify({ version: '0.1.7' }) },
    });
    const pkgBump = validateVersionAndChangelogGuard({
      changedFiles: ['package.json'],
      readFileAtRef: pkgBumpReader,
      baseRef: 'base',
      headRef: 'head',
    });
    assert.strictEqual(pkgBump.ok, false);
    assert.ok(pkgBump.errors.some((err) => err.includes('package.json')));

    const lockRootBumpReader = makeReader({
      base: {
        'package-lock.json': JSON.stringify({ version: '0.1.6', packages: { '': { version: '0.1.6' } } }),
      },
      head: {
        'package-lock.json': JSON.stringify({ version: '0.1.7', packages: { '': { version: '0.1.6' } } }),
      },
    });
    assert.strictEqual(
      validateVersionAndChangelogGuard({
        changedFiles: ['package-lock.json'],
        readFileAtRef: lockRootBumpReader,
        baseRef: 'base',
        headRef: 'head',
      }).ok,
      false,
    );

    const lockRootPkgBumpReader = makeReader({
      base: {
        'package-lock.json': JSON.stringify({ version: '0.1.6', packages: { '': { version: '0.1.6' } } }),
      },
      head: {
        'package-lock.json': JSON.stringify({ version: '0.1.6', packages: { '': { version: '0.1.7' } } }),
      },
    });
    assert.strictEqual(
      validateVersionAndChangelogGuard({
        changedFiles: ['package-lock.json'],
        readFileAtRef: lockRootPkgBumpReader,
        baseRef: 'base',
        headRef: 'head',
      }).ok,
      false,
    );

    const changelogEdit = validateVersionAndChangelogGuard({
      changedFiles: ['CHANGELOG.md'],
    });
    assert.strictEqual(changelogEdit.ok, false);

    const manifestEdit = validateVersionAndChangelogGuard({
      changedFiles: ['.release-please-manifest.json'],
    });
    assert.strictEqual(manifestEdit.ok, false);
  });

  it('exempts release-please PRs ONLY and still enforces guard on dependabot PRs', () => {
    const pkgBumpReader = makeReader({
      base: { 'package.json': JSON.stringify({ version: '0.1.6' }) },
      head: { 'package.json': JSON.stringify({ version: '0.1.7' }) },
    });

    const releasePleaseRes = validateVersionAndChangelogGuard({
      changedFiles: ['package.json', 'package-lock.json', 'CHANGELOG.md', '.release-please-manifest.json'],
      readFileAtRef: pkgBumpReader,
      baseRef: 'base',
      headRef: 'head',
      mode: 'release-please',
    });
    assert.strictEqual(releasePleaseRes.ok, true);
    assert.strictEqual(releasePleaseRes.exempt, true);

    const dependabotRes = validateVersionAndChangelogGuard({
      changedFiles: ['package.json', 'CHANGELOG.md', '.release-please-manifest.json'],
      readFileAtRef: pkgBumpReader,
      baseRef: 'base',
      headRef: 'head',
      mode: 'dependabot',
    });
    assert.strictEqual(dependabotRes.ok, false);
    assert.strictEqual(dependabotRes.exempt, false);
    assert.strictEqual(dependabotRes.errors.length, 3);
  });
});

describe('formatSummaryMarkdown', () => {
  it('escapes Markdown links, raw HTML, and newlines in untrusted error strings', () => {
    const result = validatePrHygiene({
      prTitle: 'bad [click](https://evil.example) <img src=x>\n## Spoofed Heading',
      prBody: '',
      prAuthor: 'external-user',
      headRef: 'feat/test',
      isSameRepo: false,
      changedFiles: [],
      commits: [],
    });

    assert.strictEqual(result.ok, false);
    const markdown = formatSummaryMarkdown(result);
    assert.ok(!markdown.includes('[click](https://evil.example)'));
    assert.ok(!markdown.includes('<img'));
    assert.ok(!markdown.includes('\n## Spoofed Heading'));
    assert.ok(markdown.includes('\\[click\\]'));
    assert.ok(markdown.includes('&lt;img src=x&gt;'));
  });
});

describe('validate-pr-hygiene CLI end-to-end (isolated os.tmpdir git repos)', () => {
  it('passes a clean feature PR touching docs/ and writes the Markdown summary file', () => {
    const { tmpDir, repoDir, hooksDir, mainSha } = initTempGitRepo();
    try {
      git(repoDir, hooksDir, ['checkout', '-b', 'feat/issue-16-docs']);
      writeFileSync(path.join(repoDir, 'docs', 'NOTES.md'), '# Notes\n\nUpdated.\n', 'utf8');
      git(repoDir, hooksDir, ['add', '-A']);
      git(repoDir, hooksDir, [
        'commit',
        '-m',
        `docs: update governance notes for PR hygiene\n\n${VALID_COMMIT_BODY}\n\nContext:\n- Updated docs/NOTES.md with governance guidance.`,
      ]);
      const headSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);
      const summaryPath = path.join(tmpDir, 'summary.md');

      const run = spawnSync(
        process.execPath,
        [VALIDATOR_PATH, '--cwd', repoDir, '--summary-file', summaryPath],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            PR_TITLE: 'docs: update governance notes for PR hygiene',
            PR_BODY: '## Context (AI Layer & Docs)\n\nContext:\n- Updated docs/NOTES.md for testing.',
            PR_AUTHOR: 'tommardev',
            PR_HEAD_REF: 'feat/issue-16-docs',
            PR_BASE_SHA: mainSha,
            PR_HEAD_SHA: headSha,
            PR_SAME_REPO: 'true',
          },
        },
      );

      assert.strictEqual(run.status, 0, `Expected exit 0, stderr: ${run.stderr}`);
      const summary = readFileSync(summaryPath, 'utf8');
      assert.ok(summary.includes('`PASS`'));
      assert.ok(summary.includes('Valid Context: section verified'));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when a PR contains a --no-verify-bypassed bad commit message and names its short SHA', () => {
    const { tmpDir, repoDir, hooksDir, mainSha } = initTempGitRepo();
    try {
      git(repoDir, hooksDir, ['checkout', '-b', 'fix/bad-commit']);
      writeFileSync(path.join(repoDir, 'README.md'), '# Fixture\n', 'utf8');
      git(repoDir, hooksDir, ['add', '-A']);
      git(repoDir, hooksDir, ['commit', '-m', 'wip']);
      const badSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);
      const shortSha = badSha.slice(0, 7);

      const run = spawnSync(process.execPath, [VALIDATOR_PATH, '--cwd', repoDir], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PR_TITLE: 'fix: update fixture readme documentation',
          PR_BODY: '## Summary\n- Updated fixture readme.',
          PR_AUTHOR: 'tommardev',
          PR_HEAD_REF: 'fix/bad-commit',
          PR_BASE_SHA: mainSha,
          PR_HEAD_SHA: badSha,
          PR_SAME_REPO: 'true',
        },
      });

      assert.strictEqual(run.status, 1, 'Expected exit 1 for bad commit message in PR range');
      assert.ok(
        run.stderr.includes(`Commit ${shortSha}:`),
        `Expected stderr to name offending short SHA ${shortSha}, got: ${run.stderr}`,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('uses merge-base isolation so a concurrent release-please bump on main does not cause false positives', () => {
    const { tmpDir, repoDir, hooksDir } = initTempGitRepo();
    try {
      // Create feature branch from initial main (0.1.6)
      git(repoDir, hooksDir, ['checkout', '-b', 'feat/independent-change']);
      writeFileSync(path.join(repoDir, 'README.md'), '# Independent feature\n', 'utf8');
      git(repoDir, hooksDir, ['add', '-A']);
      git(repoDir, hooksDir, [
        'commit',
        '-m',
        `feat: add independent readme update\n\n${VALID_COMMIT_BODY}`,
      ]);
      const featureHeadSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);

      // Advance main with a release-please bump (0.1.6 -> 0.1.7)
      git(repoDir, hooksDir, ['checkout', 'main']);
      writeFileSync(
        path.join(repoDir, 'package.json'),
        `${JSON.stringify({ name: 'fixture-repo', version: '0.1.7', scripts: { test: 'echo ok' } }, null, 2)}\n`,
        'utf8',
      );
      writeFileSync(path.join(repoDir, 'CHANGELOG.md'), '# Changelog\n\n## 0.1.7\n', 'utf8');
      git(repoDir, hooksDir, ['add', '-A']);
      git(repoDir, hooksDir, ['commit', '-m', 'chore(main): release 0.1.7']);
      const advancedMainSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);

      const run = spawnSync(process.execPath, [VALIDATOR_PATH, '--cwd', repoDir], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PR_TITLE: 'feat: add independent readme update',
          PR_BODY: '## Summary\n- Independent feature branch.',
          PR_AUTHOR: 'tommardev',
          PR_HEAD_REF: 'feat/independent-change',
          PR_BASE_SHA: advancedMainSha,
          PR_HEAD_SHA: featureHeadSha,
          PR_SAME_REPO: 'true',
        },
      });

      assert.strictEqual(
        run.status,
        0,
        `Expected merge-base isolation to avoid false positives, stderr: ${run.stderr}`,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when a non-release PR manually bumps package.json version', () => {
    const { tmpDir, repoDir, hooksDir, mainSha } = initTempGitRepo();
    try {
      git(repoDir, hooksDir, ['checkout', '-b', 'chore/manual-version-bump']);
      writeFileSync(
        path.join(repoDir, 'package.json'),
        `${JSON.stringify({ name: 'fixture-repo', version: '0.2.0', scripts: { test: 'echo ok' } }, null, 2)}\n`,
        'utf8',
      );
      git(repoDir, hooksDir, ['add', '-A']);
      git(repoDir, hooksDir, [
        'commit',
        '-m',
        `chore: attempt manual version bump\n\n${VALID_COMMIT_BODY}`,
      ]);
      const headSha = git(repoDir, hooksDir, ['rev-parse', 'HEAD']);

      const run = spawnSync(process.execPath, [VALIDATOR_PATH, '--cwd', repoDir], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PR_TITLE: 'chore: attempt manual version bump',
          PR_BODY: '## Summary\n- Attempted manual version edit.',
          PR_AUTHOR: 'tommardev',
          PR_HEAD_REF: 'chore/manual-version-bump',
          PR_BASE_SHA: mainSha,
          PR_HEAD_SHA: headSha,
          PR_SAME_REPO: 'true',
        },
      });

      assert.strictEqual(run.status, 1, 'Expected exit 1 for manual package.json version bump');
      assert.ok(
        run.stderr.includes('Manual "version" change in package.json is forbidden'),
        `Expected version guard error in stderr, got: ${run.stderr}`,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects unsafe git ref arguments containing leading dashes or range operators', () => {
    const { tmpDir, repoDir, mainSha } = initTempGitRepo();
    try {
      const dashRef = spawnSync(process.execPath, [VALIDATOR_PATH, '--cwd', repoDir], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PR_TITLE: 'chore: test ref validation safety',
          PR_BODY: '## Summary\n- Ref test.',
          PR_AUTHOR: 'tommardev',
          PR_HEAD_REF: 'chore/test-refs',
          PR_BASE_SHA: '--option=value',
          PR_HEAD_SHA: mainSha,
        },
      });
      assert.strictEqual(dashRef.status, 1);
      assert.ok(dashRef.stderr.includes('rejected invalid PR_BASE_SHA or PR_HEAD_SHA'));

      const rangeRef = spawnSync(process.execPath, [VALIDATOR_PATH, '--cwd', repoDir], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PR_TITLE: 'chore: test ref validation safety',
          PR_BODY: '## Summary\n- Ref test.',
          PR_AUTHOR: 'tommardev',
          PR_HEAD_REF: 'chore/test-refs',
          PR_BASE_SHA: mainSha,
          PR_HEAD_SHA: `${mainSha}..HEAD`,
        },
      });
      assert.strictEqual(rangeRef.status, 1);
      assert.ok(rangeRef.stderr.includes('rejected invalid PR_BASE_SHA or PR_HEAD_SHA'));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

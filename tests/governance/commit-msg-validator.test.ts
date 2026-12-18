import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  formatValidationErrors,
  hasValidContextSection,
  MIN_BODY_NON_WHITESPACE_CHARS,
  requiresContextSection,
  stripGitCommentsAndDiff,
  validateCommitMessage,
} from '../../scripts/validate-commit-msg.mjs';
import { REPO_ROOT, resolveRepoPath } from '../helpers/workflow-yaml.ts';

interface PackageJsonScripts {
  scripts?: Record<string, string>;
}

const VALIDATOR_PATH = resolveRepoPath('scripts/validate-commit-msg.mjs');
const HOOK_PATH = resolveRepoPath('.githooks/commit-msg');
const PACKAGE_JSON_PATH = resolveRepoPath('package.json');

const VALID_BODY =
  'Explain why this change is needed and what behavior is updated across the module.';

const FIXTURE_99231EB = [
  'docs: add repo and hosting config inventory and clean up doc drifts',
  '',
  'Separate live repository, ruleset, Vercel hosting, and configured secrets status into docs/REPO_AND_HOSTING_CONFIG.md so AGENTS.md and docs/agents/ stay reusable, and fix verified documentation drifts against main.',
  '',
  'Context: Added docs/REPO_AND_HOSTING_CONFIG.md; updated AGENTS.md and .github/copilot-instructions.md with 4-way doc boundary and pointers; synced docs/agents/stack.md, security.md, conventions.md, best-practices.md, AUTOMATION_WORKFLOW.md, and PR_CHECKS_AND_PREVIEW_ROADMAP.md.',
].join('\n');

const FIXTURE_0BD9B96 = [
  'fix(ci): harden preview smoke triggers, commit status, and auth route',
  '',
  'Address PR #42 fresh-eyes review findings before merge:',
  '- Add Vercel-recommended repository_dispatch (vercel.deployment.success)',
  '  trigger alongside deployment_status in preview-smoke.yml so previews',
  '  trigger when Vercel deployment_status events are off.',
  '- Run commit-status on `success() || failure()` (skipping cancellations)',
  '  and report `error` when smoke-probe is skipped after setup failure.',
  '- Scope x-vercel-protection-bypass strictly to this project\'s Vercel',
  '  hosts, check Content-Type before reading response body, add 3xx',
  '  Deployment Protection hints, use explicit --input-type=module, and',
  '  sanitize Markdown cells in $GITHUB_STEP_SUMMARY.',
  '- Add RFC 9110 WWW-Authenticate header on 401 and Vercel fail-open',
  '  console.warn in POST /api/sync-blacklist.',
  '- Add offline behavioral tests for commit-status, negative smoke-probe',
  '  paths, strengthened route-guard wiring, and explicit undefined auth arg.',
  '',
  'Context:',
  '- Updated docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md Iteration Log for Issue #15',
  '  to record dual repository_dispatch + deployment_status trigger support',
  '  and smoke/summary hardening.',
].join('\n');

const FIXTURE_106D9E8_BODY = [
  '## Summary',
  '',
  'Implements Stage 1 of Phase C public repository security and governance',
  '(ADR-002 / Roadmap `4.4` & `5.4`):',
  '- **CodeQL SAST workflow (`.github/workflows/codeql.yml`):** 40-char',
  '  SHA-pinned `node24` actions (`actions/checkout@v7.0.1` with',
  '  `persist-credentials: false`,',
  '  `github/codeql-action/{init,analyze}@v4.39.5`), top-level `permissions:',
  '  {}`, job-level `contents: read` + `security-events: write`.',
  '- **Offline contract tests (`src/lib/__tests__/codeql-workflow.test.ts`):**',
  '  6 pure Node.js offline tests verifying workflow triggers and security.',
  '',
  '## Linked Issue',
  '',
  'Closes #32',
].join('\n');

const FIXTURE_EE5F0BD = [
  'docs(agents): require GitHub Actions job summaries in workflow conventions',
  '',
  'Ensure every new or updated GitHub Actions workflow emits a concise GITHUB_STEP_SUMMARY so run outcomes and skipped steps are immediately visible.',
  '',
  'Context:',
  '- Updated AGENTS.md with GitHub Actions Job Summary convention and CI workflows pointer',
  '- Added GitHub Actions Workflows section to docs/agents/conventions.md',
].join('\n');

const FIXTURE_913B495 = [
  'ci(release): auto-open Release PR on push to main',
  '',
  'Remove skip-github-pull-request on push so releasable feat:/fix: merges immediately open or update the Release PR. Keep Core 1a unexempted so autonomous sidecars pause briefly while a human reviews and merges the Release PR.',
  '',
  'Context:',
  '- Updated docs/AUTOMATION_WORKFLOW.md Release Automation Coexistence section to reflect auto-opened Release PRs and the intentional Core 1a coordination gate',
].join('\n');

describe('validateCommitMessage historical fixtures', () => {
  it('rejects historical bad commit ff528bc (title-only plan commit touching .agents/)', () => {
    const result = validateCommitMessage({
      message: 'docs(plan): add implementation plan for issue #44',
      stagedFiles: ['.agents/plans/issue-44-repo-hosting-config-inventory-and-doc-drifts.md'],
    });

    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.exempt, false);
    assert.ok(
      result.errors.some((err) => err.includes(`at least ${MIN_BODY_NON_WHITESPACE_CHARS}`)),
      `Expected body sufficiency error, got: ${result.errors.join('; ')}`,
    );
    assert.ok(
      result.errors.some((err) => err.includes('Missing required "Context:" section')),
      `Expected missing Context section error, got: ${result.errors.join('; ')}`,
    );
  });

  it('rejects historical bad commit 99231eb (inline Context: prose instead of bullets)', () => {
    const result = validateCommitMessage({
      message: FIXTURE_99231EB,
      stagedFiles: ['AGENTS.md', 'docs/REPO_AND_HOSTING_CONFIG.md'],
    });

    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.exempt, false);
    assert.ok(
      result.errors.some((err) => err.includes('inline "Context: ..." prose is not allowed')),
      `Expected inline Context error, got: ${result.errors.join('; ')}`,
    );
  });

  it('rejects historical bad commit d256191 (title-only review fix touching docs/agents/)', () => {
    const result = validateCommitMessage({
      message: 'fix(review): reference WhoisChecker and SslChecker normalizeOptions timeout constants',
      stagedFiles: ['docs/agents/conventions.md', 'docs/agents/security.md'],
    });

    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.exempt, false);
    assert.ok(
      result.errors.some((err) => err.includes(`at least ${MIN_BODY_NON_WHITESPACE_CHARS}`)),
      `Expected body sufficiency error, got: ${result.errors.join('; ')}`,
    );
    assert.ok(
      result.errors.some((err) => err.includes('Missing required "Context:" section')),
      `Expected missing Context section error, got: ${result.errors.join('; ')}`,
    );
  });

  it('accepts historical benchmark commit 0bd9b96', () => {
    const result = validateCommitMessage({
      message: FIXTURE_0BD9B96,
      stagedFiles: ['docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md', '.github/workflows/preview-smoke.yml'],
    });

    assert.deepStrictEqual(result, { ok: true, errors: [], exempt: false });
  });

  it('accepts pre-squash 106d9e8 (preserving Markdown ## headings) and rejects post-squash (#40)', () => {
    const preSquash = validateCommitMessage({
      message: `feat: add CodeQL workflow, live CI/CodeQL badges, and governance docs\n\n${FIXTURE_106D9E8_BODY}`,
      stagedFiles: ['.github/workflows/codeql.yml', 'README.md'],
    });
    assert.deepStrictEqual(preSquash, { ok: true, errors: [], exempt: false });

    const postSquash = validateCommitMessage({
      message: `feat: add CodeQL workflow, live CI/CodeQL badges, and governance docs (#40)\n\n${FIXTURE_106D9E8_BODY}`,
      stagedFiles: ['.agents/plans/issue-32.md', 'docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md'],
    });
    assert.strictEqual(postSquash.ok, false);
    assert.ok(
      postSquash.errors.some((err) => err.includes('Subject hygiene')),
      `Expected subject hygiene error for (#40), got: ${postSquash.errors.join('; ')}`,
    );
    assert.ok(
      postSquash.errors.some((err) => err.includes('Missing required "Context:" section')),
      `Expected missing Context error, got: ${postSquash.errors.join('; ')}`,
    );
  });

  it('accepts verbatim main commits ee5f0bd and 913b495 with Context bullets', () => {
    const ee5f0bd = validateCommitMessage({
      message: FIXTURE_EE5F0BD,
      stagedFiles: ['AGENTS.md', 'docs/agents/conventions.md'],
    });
    assert.deepStrictEqual(ee5f0bd, { ok: true, errors: [], exempt: false });

    const c913b495 = validateCommitMessage({
      message: FIXTURE_913B495,
      stagedFiles: ['.github/workflows/release-please.yml', 'docs/AUTOMATION_WORKFLOW.md'],
    });
    assert.deepStrictEqual(c913b495, { ok: true, errors: [], exempt: false });
  });

  it('exempts release-please commits 6a1074c and 07146e0', () => {
    const c6a1074c = validateCommitMessage({
      message: 'chore(main): release 0.1.4 (#41)',
      stagedFiles: ['package.json', 'CHANGELOG.md'],
    });
    assert.deepStrictEqual(c6a1074c, { ok: true, errors: [], exempt: true });

    const c07146e0 = validateCommitMessage({
      message: 'chore(main): release 0.1.5 (#46)',
      stagedFiles: ['package.json', 'CHANGELOG.md'],
    });
    assert.deepStrictEqual(c07146e0, { ok: true, errors: [], exempt: true });
  });
});

describe('validateCommitMessage rules and edge cases', () => {
  it('exempts Merge and Revert commits', () => {
    const exemptHeaders = [
      "Merge branch 'main' into feat/issue-48",
      'Merge pull request #52 from tommardev/feat',
      'Revert "feat: add foo"',
    ];

    for (const header of exemptHeaders) {
      const result = validateCommitMessage({ message: header, stagedFiles: ['AGENTS.md'] });
      assert.deepStrictEqual(result, { ok: true, errors: [], exempt: true });
    }
  });

  it('accepts all 9 allowed Conventional Commit tags with and without kebab-case scope', () => {
    const tags = ['feat', 'fix', 'refactor', 'docs', 'test', 'chore', 'ci', 'perf', 'style'];

    for (const tag of tags) {
      const noScope = validateCommitMessage({
        message: `${tag}: implement clean validation rule\n\n${VALID_BODY}`,
      });
      assert.strictEqual(noScope.ok, true, `Expected ${tag} without scope to pass`);

      const withScope = validateCommitMessage({
        message: `${tag}(commit-hygiene): implement clean validation rule\n\n${VALID_BODY}`,
      });
      assert.strictEqual(withScope.ok, true, `Expected ${tag} with scope to pass`);
    }
  });

  it('rejects empty, invalid tag, uppercase scope, short, long, and whitespace-padded headers', () => {
    const emptyResult = validateCommitMessage({ message: '   \n# comment only\n' });
    assert.strictEqual(emptyResult.ok, false);
    assert.ok(emptyResult.errors[0].includes('empty'));

    const invalidHeaders = [
      'build: update webpack pipeline config',
      'WIP: temporary local checkpoint commit',
      'feat(API): reject uppercase scope name',
      'feat: too short',
      `feat: ${'a'.repeat(73)}`,
      'feat:    short   ',
    ];

    for (const header of invalidHeaders) {
      const result = validateCommitMessage({ message: `${header}\n\n${VALID_BODY}` });
      assert.strictEqual(result.ok, false, `Expected header "${header}" to fail`);
    }
  });

  it('enforces subject hygiene while allowing Issue Planner unparenthesized issue #N references', () => {
    const forbiddenSubjects = [
      'feat: add commit hook guard (#123)',
      'fix: enforce commit rules (Closes #48)',
      'fix: enforce commit rules (Fixes #48)',
      'chore: align commit docs (resolves #9)',
    ];

    for (const subject of forbiddenSubjects) {
      const result = validateCommitMessage({ message: `${subject}\n\n${VALID_BODY}` });
      assert.strictEqual(result.ok, false, `Expected "${subject}" to fail subject hygiene`);
      assert.ok(result.errors.some((err) => err.includes('Subject hygiene')));
    }

    const plannerValid = validateCommitMessage({
      message: [
        'docs(plan): add implementation plan for issue #48',
        '',
        'Add concrete implementation plan covering commit-msg hook, rules sync, and automation -F handoff.',
        '',
        'Context:',
        '- Added .agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md',
      ].join('\n'),
      stagedFiles: ['.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md'],
    });
    assert.deepStrictEqual(plannerValid, { ok: true, errors: [], exempt: false });
  });

  it('enforces Pre-1.0 SemVer safety by default and unlocks with allowReleaseDirective', () => {
    const directives = [
      `feat!: breaking change in audit contract\n\n${VALID_BODY}`,
      `feat(api)!: breaking change in audit contract\n\n${VALID_BODY}`,
      `feat: update public response schema\n\n${VALID_BODY}\n\nBREAKING CHANGE: response shape changed.`,
      `feat: update public response schema\n\n${VALID_BODY}\n\nBREAKING-CHANGE: response shape changed.`,
      `chore: prepare manual minor bump release\n\n${VALID_BODY}\n\nRelease-As: 0.2.0`,
    ];

    for (const message of directives) {
      const blocked = validateCommitMessage({ message });
      assert.strictEqual(blocked.ok, false, `Expected directive commit to fail by default: ${message}`);
      assert.ok(blocked.errors.some((err) => err.includes('Pre-1.0 SemVer safety')));

      const allowed = validateCommitMessage({ message, allowReleaseDirective: true });
      assert.strictEqual(
        allowed.ok,
        true,
        `Expected directive commit to pass when allowReleaseDirective=true, got: ${allowed.errors.join('; ')}`,
      );
    }
  });

  it('enforces blank separator, 30 non-whitespace body threshold, and strips CRLF/comments/diffs', () => {
    const missingBlankLine = validateCommitMessage({
      message: `fix: require blank line before body\n${VALID_BODY}`,
    });
    assert.strictEqual(missingBlankLine.ok, false);
    assert.ok(missingBlankLine.errors.some((err) => err.includes('Missing blank line')));

    const body29 = validateCommitMessage({
      message: `fix: verify minimum body threshold\n\n${'a'.repeat(29)}`,
    });
    assert.strictEqual(body29.ok, false);

    const body30 = validateCommitMessage({
      message: `fix: verify minimum body threshold\n\n${'a'.repeat(30)}`,
    });
    assert.strictEqual(body30.ok, true);

    const paddedOnlyByGitCommentsAndDiff = [
      'fix: ignore git comments and verbose diff\r',
      '\r',
      'Too short\r',
      '# Please enter the commit message for your changes. Lines starting\r',
      '# with # will be ignored, and an empty message aborts the commit.\r',
      '# ------------------------ >8 ------------------------\r',
      'diff --git a/src/app/page.tsx b/src/app/page.tsx\r',
      '+const lotsOfDiffTextThatMustNotCountTowardBodyLength = true;\r',
    ].join('\n');

    const cleaned = stripGitCommentsAndDiff(paddedOnlyByGitCommentsAndDiff);
    assert.strictEqual(cleaned, 'fix: ignore git comments and verbose diff\n\nToo short');

    const strippedResult = validateCommitMessage({ message: paddedOnlyByGitCommentsAndDiff });
    assert.strictEqual(strippedResult.ok, false);
    assert.ok(strippedResult.errors.some((err) => err.includes('got 8')));
  });

  it('enforces conditional Context section across POSIX/Windows paths and bullet syntax', () => {
    assert.strictEqual(requiresContextSection(['AGENTS.md']), true);
    assert.strictEqual(requiresContextSection(['docs/agents/conventions.md']), true);
    assert.strictEqual(requiresContextSection(['.agents/plans/issue-48.md']), true);
    assert.strictEqual(requiresContextSection(['docs\\AUTOMATION_WORKFLOW.md']), true);
    assert.strictEqual(requiresContextSection(['src/app/page.tsx', 'package.json']), false);

    assert.strictEqual(hasValidContextSection(['Context:', '- Updated AGENTS.md']), true);
    assert.strictEqual(hasValidContextSection(['Context:', '', '  - Updated AGENTS.md']), true);
    assert.strictEqual(hasValidContextSection(['Context:', '-   ']), false);
    assert.strictEqual(hasValidContextSection(['Context:', 'Updated AGENTS.md without bullet']), false);

    const emptyBullet = validateCommitMessage({
      message: `docs: update agent rules reference\n\n${VALID_BODY}\n\nContext:\n-   `,
      stagedFiles: ['AGENTS.md'],
    });
    assert.strictEqual(emptyBullet.ok, false);

    const proseContext = validateCommitMessage({
      message: `docs: update agent rules reference\n\n${VALID_BODY}\n\nContext:\nUpdated AGENTS.md without bullet.`,
      stagedFiles: ['docs\\AUTOMATION_WORKFLOW.md'],
    });
    assert.strictEqual(proseContext.ok, false);

    const validWithBlankBeforeBullet = validateCommitMessage({
      message: `docs: update agent rules reference\n\n${VALID_BODY}\n\nContext:\n\n- Updated AGENTS.md commit guidance.`,
      stagedFiles: ['AGENTS.md'],
    });
    assert.strictEqual(validWithBlankBeforeBullet.ok, true);

    const nonAiFiles = validateCommitMessage({
      message: `feat: update scoring summary banner\n\n${VALID_BODY}`,
      stagedFiles: ['src/app/page.tsx', 'package.json'],
    });
    assert.strictEqual(nonAiFiles.ok, true);
  });

  it('formats actionable validation errors with optional Context example', () => {
    const formatted = formatValidationErrors(['Sample failure reason.'], true);
    assert.ok(formatted.includes('Sample failure reason.'));
    assert.ok(formatted.includes('Valid example:'));
    assert.ok(formatted.includes('Context:'));
    assert.ok(formatted.includes('git commit -F .gh-commit-body.md'));
  });
});

describe('validate-commit-msg CLI subprocess behavior (isolated os.tmpdir)', () => {
  it('exits 0 for valid messages, exits 1 with actionable stderr for invalid, and honors ALLOW_RELEASE_DIRECTIVE', () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'commit-msg-test-'));

    try {
      const validMsgPath = path.join(tmpDir, 'valid.txt');
      const invalidMsgPath = path.join(tmpDir, 'invalid.txt');
      const releaseMsgPath = path.join(tmpDir, 'release-as.txt');
      const stagedFilesPath = path.join(tmpDir, 'staged.txt');

      writeFileSync(validMsgPath, FIXTURE_0BD9B96, 'utf8');
      writeFileSync(invalidMsgPath, 'docs(plan): add implementation plan for issue #44\n', 'utf8');
      writeFileSync(
        releaseMsgPath,
        `chore: bump minor release intentionally\n\n${VALID_BODY}\n\nRelease-As: 0.2.0\n`,
        'utf8',
      );
      writeFileSync(stagedFilesPath, 'docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md\n', 'utf8');

      const validRun = spawnSync(
        process.execPath,
        [VALIDATOR_PATH, validMsgPath, '--staged-files-file', stagedFilesPath],
        { encoding: 'utf8' },
      );
      assert.strictEqual(validRun.status, 0, `Expected exit 0, stderr: ${validRun.stderr}`);

      const invalidRun = spawnSync(
        process.execPath,
        [VALIDATOR_PATH, invalidMsgPath, '--staged-file', '.agents/plans/issue-44.md'],
        { encoding: 'utf8' },
      );
      assert.strictEqual(invalidRun.status, 1);
      assert.ok(invalidRun.stderr.includes('Commit message rejected'));
      assert.ok(invalidRun.stderr.includes('Context:'));
      assert.ok(invalidRun.stderr.includes('git commit -F .gh-commit-body.md'));

      const releaseBlocked = spawnSync(
        process.execPath,
        [VALIDATOR_PATH, releaseMsgPath, '--no-git'],
        {
          encoding: 'utf8',
          env: { ...process.env, ALLOW_RELEASE_DIRECTIVE: '' },
        },
      );
      assert.strictEqual(releaseBlocked.status, 1);
      assert.ok(releaseBlocked.stderr.includes('Release-As:'));

      const releaseAllowed = spawnSync(
        process.execPath,
        [VALIDATOR_PATH, releaseMsgPath, '--no-git'],
        {
          encoding: 'utf8',
          env: { ...process.env, ALLOW_RELEASE_DIRECTIVE: '1' },
        },
      );
      assert.strictEqual(
        releaseAllowed.status,
        0,
        `Expected exit 0 with ALLOW_RELEASE_DIRECTIVE=1, stderr: ${releaseAllowed.stderr}`,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('.githooks/commit-msg and package.json hook contracts', () => {
  it('.githooks/commit-msg exists, uses LF-only line endings, and invokes scripts/validate-commit-msg.mjs', () => {
    assert.strictEqual(existsSync(HOOK_PATH), true, 'Expected .githooks/commit-msg to exist');

    const hookContent = readFileSync(HOOK_PATH, 'utf8');
    assert.ok(
      hookContent.startsWith('#!/bin/sh\n'),
      '.githooks/commit-msg must start with POSIX #!/bin/sh followed by LF',
    );
    assert.strictEqual(
      hookContent.includes('\r'),
      false,
      '.githooks/commit-msg must use LF-only line endings (zero CR characters)',
    );
    assert.ok(
      hookContent.includes('node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"'),
      '.githooks/commit-msg must invoke scripts/validate-commit-msg.mjs via git rev-parse --show-toplevel',
    );
  });

  it('package.json defines hooks:install and a CI/no-.git-safe prepare script without mutating repo git config', () => {
    const pkg = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as PackageJsonScripts;
    assert.strictEqual(pkg.scripts?.['hooks:install'], 'git config core.hooksPath .githooks');

    const prepareScript = pkg.scripts?.prepare ?? '';
    assert.ok(prepareScript.includes('CI'), 'prepare script must guard against CI');
    assert.ok(prepareScript.includes('.git'), 'prepare script must guard against missing .git');

    const inlineMatch = /^node -e "(.+)"$/.exec(prepareScript);
    assert.ok(inlineMatch, `Expected prepare script to invoke node -e "...", got: ${prepareScript}`);
    const inlineCode = inlineMatch[1].replace(/\\"/g, '"');

    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'prepare-guard-test-'));
    try {
      const noGitRun = spawnSync(process.execPath, ['-e', inlineCode], {
        cwd: tmpDir,
        encoding: 'utf8',
        env: { ...process.env, CI: '' },
      });
      assert.strictEqual(noGitRun.status, 0, `prepare must no-op cleanly without .git: ${noGitRun.stderr}`);

      const ciTrueRun = spawnSync(process.execPath, ['-e', inlineCode], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        env: { ...process.env, CI: 'true' },
      });
      assert.strictEqual(ciTrueRun.status, 0, `prepare must no-op cleanly when CI=true: ${ciTrueRun.stderr}`);

      const ciOneRun = spawnSync(process.execPath, ['-e', inlineCode], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        env: { ...process.env, CI: '1' },
      });
      assert.strictEqual(ciOneRun.status, 0, `prepare must no-op cleanly when CI=1: ${ciOneRun.stderr}`);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Layer 1 commit rule docs alignment', () => {
  const readNormalized = (relPath: string): string =>
    readFileSync(resolveRepoPath(relPath), 'utf8').replace(/\r\n/g, '\n');

  it('.agents/commands/commit.md mandates required body, bulleted Context, reserved prefixes, and git commit -F', () => {
    const content = readNormalized('.agents/commands/commit.md');
    assert.strictEqual(
      content.includes('[Optional body'),
      false,
      '.agents/commands/commit.md must not mark the commit body as optional',
    );
    for (const required of [
      'ci:',
      'style:',
      'Pre-1.0',
      'Release-As:',
      'Reserved / Workflow Commit Prefixes',
      'fix(review):',
      'docs(plan):',
      'git commit -F .gh-commit-body.md',
      '--no-verify',
      'validate-commit-msg.mjs',
      'Context:\n-',
    ]) {
      assert.ok(
        content.includes(required),
        `.agents/commands/commit.md must include "${required}"`,
      );
    }
  });

  it('.gemini/skills/commit/SKILL.md is a thin shim deferring to .agents/commands/commit.md', () => {
    const content = readNormalized('.gemini/skills/commit/SKILL.md');
    for (const required of [
      'name: commit',
      'description:',
      '.agents/commands/commit.md',
      'validate-commit-msg.mjs',
    ]) {
      assert.ok(
        content.includes(required),
        `.gemini/skills/commit/SKILL.md must include "${required}"`,
      );
    }
    assert.strictEqual(
      content.includes('[Optional body'),
      false,
      '.gemini/skills/commit/SKILL.md must not mark the commit body as optional',
    );
    assert.strictEqual(
      content.includes('Benchmark example'),
      false,
      '.gemini/skills/commit/SKILL.md must not duplicate benchmark prose from .agents/commands/commit.md',
    );
    assert.ok(
      content.split('\n').length <= 35,
      `.gemini/skills/commit/SKILL.md must remain a thin shim (<= 35 lines), got ${content.split('\n').length}`,
    );
  });

  it('.claude/references/conventions.md provides thin ## commit and ## pr pointers to SSOT', () => {
    const convPath = resolveRepoPath('.claude/references/conventions.md');
    assert.strictEqual(existsSync(convPath), true, 'Expected .claude/references/conventions.md to exist');

    const content = readNormalized('.claude/references/conventions.md');
    for (const required of [
      '## commit',
      '.agents/commands/commit.md',
      'validate-commit-msg.mjs',
      '## pr',
      '.github/PULL_REQUEST_TEMPLATE.md',
      'docs/agents/planning.md',
    ]) {
      assert.ok(
        content.includes(required),
        `.claude/references/conventions.md must include "${required}"`,
      );
    }
    assert.strictEqual(
      content.includes('30 non-whitespace'),
      false,
      '.claude/references/conventions.md must not duplicate verbose commit rules',
    );
    assert.strictEqual(
      content.includes('Benchmark example'),
      false,
      '.claude/references/conventions.md must not duplicate benchmark prose',
    );
  });

  it('AGENTS.md and docs/AUTOMATION_WORKFLOW.md document all 9 tags, hooks, and automation commit -F handoff', () => {
    const agents = readNormalized('AGENTS.md');
    for (const required of [
      'npm run hooks:install',
      '.githooks/',
      'scripts/',
      'ci:',
      'perf:',
      'style:',
      'git commit -F .gh-commit-body.md',
      '.githooks/commit-msg',
      'scripts/validate-commit-msg.mjs',
    ]) {
      assert.ok(agents.includes(required), `AGENTS.md must include "${required}"`);
    }

    const workflow = readNormalized('docs/AUTOMATION_WORKFLOW.md');
    for (const required of [
      '.agents/plans/.gh-commit-body.md',
      'git commit -F .agents/plans/.gh-commit-body.md',
      'commit -F .gh-commit-body.md',
      'scripts/validate-commit-msg.mjs',
      'sync-automations.ps1',
      'npm run hooks:install',
    ]) {
      assert.ok(
        workflow.includes(required),
        `docs/AUTOMATION_WORKFLOW.md must include "${required}"`,
      );
    }
  });
});

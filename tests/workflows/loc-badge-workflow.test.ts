import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  SHA_PINNED_USES_REGEX,
  extractIndentedBlock,
  extractJobs,
  extractJobSteps,
  extractRunBlocks,
  extractUsesLines,
  hasMainBranchTarget,
  isBlankOrComment,
  readRepoText,
  resolveRepoPath,
  splitLines,
} from '../helpers/workflow-yaml.ts';

const WORKFLOW_RELATIVE_PATH = '.github/workflows/loc-badge.yml';
const WORKFLOW_PATH = resolveRepoPath(WORKFLOW_RELATIVE_PATH);

const BADGES_RAW_BASE_URL =
  'https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/';

function readWorkflowText(): string {
  return readRepoText(WORKFLOW_RELATIVE_PATH);
}

describe('.github/workflows/loc-badge.yml contract', () => {
  it('exists, uses spaces without tabs, triggers on push/pull_request to main + workflow_dispatch, and avoids pull_request_target', () => {
    assert.strictEqual(
      existsSync(WORKFLOW_PATH),
      true,
      `Expected ${WORKFLOW_RELATIVE_PATH} to exist`,
    );

    const workflowText = readWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      workflowText.includes('\t'),
      false,
      'loc-badge.yml must not contain tab characters',
    );
    assert.ok(
      lines.some((line) => /^name:\s*LOC & Agentic Metrics\s*$/.test(line)),
      'loc-badge.yml must set workflow name: LOC & Agentic Metrics',
    );
    assert.strictEqual(
      /\bpull_request_target\b/.test(workflowText),
      false,
      'loc-badge.yml must never use pull_request_target',
    );

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.ok(onBlock.length > 0, 'loc-badge.yml must define an on: trigger block');

    const pushBlock = extractIndentedBlock(onBlock, 2, 'push');
    const pullRequestBlock = extractIndentedBlock(onBlock, 2, 'pull_request');
    const dispatchBlock = extractIndentedBlock(onBlock, 2, 'workflow_dispatch');

    assert.strictEqual(
      hasMainBranchTarget(pushBlock),
      true,
      'loc-badge.yml must trigger on push targeting main',
    );
    assert.strictEqual(
      hasMainBranchTarget(pullRequestBlock),
      true,
      'loc-badge.yml must trigger on pull_request targeting main',
    );
    assert.ok(dispatchBlock.length > 0, 'loc-badge.yml must support workflow_dispatch');

    const concurrencyBlock = extractIndentedBlock(lines, 0, 'concurrency');
    assert.ok(
      concurrencyBlock.some((line) =>
        /^\s+group:\s*\$\{\{\s*github\.workflow\s*\}\}-\$\{\{\s*github\.ref\s*\}\}\s*$/.test(line),
      ),
      'concurrency.group must be ${{ github.workflow }}-${{ github.ref }}',
    );
    assert.ok(
      concurrencyBlock.some((line) =>
        /^\s+cancel-in-progress:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}\s*$/.test(
          line,
        ),
      ),
      "concurrency.cancel-in-progress must be ${{ github.event_name == 'pull_request' }}",
    );
  });

  it('enforces top-level permissions: {} and least-privilege split across metrics-pr and publish-badges', () => {
    const workflowText = readWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      /\bwrite-all\b/.test(workflowText),
      false,
      'loc-badge.yml must never grant write-all permissions',
    );

    const topPermissions = extractIndentedBlock(lines, 0, 'permissions');
    assert.deepStrictEqual(
      topPermissions.map((line) => line.trim()),
      ['permissions: {}'],
      'Top-level permissions must be empty (permissions: {})',
    );

    const jobs = extractJobs(lines);
    assert.deepStrictEqual(
      Array.from(jobs.keys()),
      ['metrics-pr', 'publish-badges'],
      'loc-badge.yml must define exact two jobs: metrics-pr and publish-badges',
    );

    const metricsPr = jobs.get('metrics-pr');
    const publishBadges = jobs.get('publish-badges');
    assert.ok(metricsPr, 'Expected metrics-pr job');
    assert.ok(publishBadges, 'Expected publish-badges job');

    for (const [jobId, jobLines] of [
      ['metrics-pr', metricsPr],
      ['publish-badges', publishBadges],
    ] as const) {
      assert.ok(
        jobLines.some((line) => /^    runs-on:\s*ubuntu-latest\s*$/.test(line)),
        `Job ${jobId} must use runs-on: ubuntu-latest`,
      );
      assert.ok(
        jobLines.some((line) => /^    timeout-minutes:\s*5\s*$/.test(line)),
        `Job ${jobId} must set timeout-minutes: 5`,
      );
    }

    assert.ok(
      metricsPr.some((line) => /^    if:\s*github\.event_name == 'pull_request'\s*$/.test(line)),
      "metrics-pr must guard if: github.event_name == 'pull_request'",
    );
    const prPermissions = extractIndentedBlock(metricsPr, 4, 'permissions')
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim());
    assert.deepStrictEqual(
      prPermissions,
      ['contents: read'],
      'metrics-pr must grant only contents: read',
    );
    assert.strictEqual(
      metricsPr.some((line) => !isBlankOrComment(line) && /:\s*write\b/.test(line)),
      false,
      'metrics-pr must never grant any : write permission',
    );

    assert.ok(
      publishBadges.some((line) =>
        /^    if:\s*github\.event_name == 'push' \|\| github\.event_name == 'workflow_dispatch'\s*$/.test(
          line,
        ),
      ),
      "publish-badges must guard if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'",
    );
    const publishPermissions = extractIndentedBlock(publishBadges, 4, 'permissions')
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim());
    assert.deepStrictEqual(
      publishPermissions,
      ['contents: write'],
      'publish-badges must grant only contents: write',
    );
  });

  it('uses only 40-char SHA-pinned official checkout and setup-node actions with zero npm ci or external downloads', () => {
    const lines = splitLines(readWorkflowText());
    const usesLines = extractUsesLines(lines);

    assert.strictEqual(
      usesLines.length,
      4,
      'Expected exactly 4 uses: declarations (2 checkout + 2 setup-node)',
    );

    for (const usesLine of usesLines) {
      assert.match(
        usesLine,
        SHA_PINNED_USES_REGEX,
        `Action reference must be 40-char SHA-pinned with # vX.Y.Z comment: ${usesLine}`,
      );
      assert.ok(
        usesLine.startsWith('uses: actions/checkout@') ||
          usesLine.startsWith('uses: actions/setup-node@'),
        `Only official actions/checkout and actions/setup-node are permitted: ${usesLine}`,
      );
    }

    const checkoutCount = usesLines.filter((line) =>
      line.startsWith('uses: actions/checkout@'),
    ).length;
    const setupNodeCount = usesLines.filter((line) =>
      line.startsWith('uses: actions/setup-node@'),
    ).length;
    assert.strictEqual(checkoutCount, 2, 'Expected 2 actions/checkout steps');
    assert.strictEqual(setupNodeCount, 2, 'Expected 2 actions/setup-node steps');

    const jobs = extractJobs(lines);
    for (const [jobId, jobLines] of jobs.entries()) {
      const steps = extractJobSteps(jobLines);

      const checkoutStep = steps.find((step) =>
        step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
      );
      assert.ok(checkoutStep, `Job ${jobId} must include an actions/checkout step`);
      assert.ok(
        checkoutStep.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
        `Job ${jobId} checkout step must set persist-credentials: false`,
      );

      const setupNodeStep = steps.find((step) =>
        step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/setup-node@/.test(line)),
      );
      assert.ok(setupNodeStep, `Job ${jobId} must include an actions/setup-node step`);
      assert.ok(
        setupNodeStep.some((line) => /^\s+node-version:\s*['"]24['"]\s*$/.test(line)),
        `Job ${jobId} setup-node step must set node-version: '24'`,
      );
    }

    const allRunBlocks = extractRunBlocks(lines);
    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        /\b(?:npm\s+(?:ci|install)|curl|wget)\b/i.test(runBlock.content),
        false,
        `run: block at line ${runBlock.lineNumber} must not invoke npm ci/install, curl, or wget`,
      );
    }
  });

  it('publishes only to single-commit orphan badges branch with env-based extraheader auth and never pushes to main', () => {
    const lines = splitLines(readWorkflowText());
    const jobs = extractJobs(lines);
    const publishBadges = jobs.get('publish-badges');
    assert.ok(publishBadges, 'Expected publish-badges job');

    const steps = extractJobSteps(publishBadges);
    const publishStep = steps.find((step) =>
      step.some((line) => /^\s+id:\s*publish\s*$/.test(line)),
    );
    assert.ok(publishStep, 'publish-badges must define a step with id: publish');

    const runBlocks = extractRunBlocks(publishStep);
    assert.strictEqual(runBlocks.length, 1, 'publish step must have 1 run: block');
    const script = runBlocks[0].content;

    assert.ok(
      script.includes('git init --initial-branch=badges'),
      'publish step must initialize a fresh orphan badges branch',
    );
    assert.ok(
      script.includes('HEAD:refs/heads/badges'),
      'publish step must push strictly to HEAD:refs/heads/badges',
    );
    assert.strictEqual(
      /\bgit\s+push\b[^\n]*\b(?:refs\/heads\/main|HEAD:main|\bmain\b)/.test(script),
      false,
      'publish step must never push to main',
    );
    assert.ok(
      script.includes('GIT_CONFIG_COUNT=1'),
      'publish step must inject auth via GIT_CONFIG_COUNT',
    );
    assert.ok(
      script.includes('.extraheader'),
      'publish step must authenticate via http.<server>/.extraheader',
    );
    assert.strictEqual(
      /https?:\/\/[^/\s]*\$?\{?GITHUB_TOKEN\}?/.test(script),
      false,
      'publish step must never embed GITHUB_TOKEN in a git remote URL',
    );
    assert.strictEqual(
      /\becho\b[^\n]*\$\{?(?:GITHUB_TOKEN|AUTH_HEADER)\b/.test(script),
      false,
      'publish step must never echo $GITHUB_TOKEN or $AUTH_HEADER values',
    );
    assert.ok(
      script.includes("::add-mask::") && script.includes('unset AUTH_HEADER'),
      'publish step must mask derived AUTH_HEADER and unset it after push',
    );
  });

  it('writes if: always() $GITHUB_STEP_SUMMARY via env: on both jobs and avoids ${{ in all run: blocks', () => {
    const lines = splitLines(readWorkflowText());
    const jobs = extractJobs(lines);

    for (const [jobId, jobLines] of jobs.entries()) {
      const steps = extractJobSteps(jobLines);
      const summarySteps = steps.filter((step) =>
        extractRunBlocks(step).some((runBlock) => runBlock.content.includes('$GITHUB_STEP_SUMMARY')),
      );

      assert.strictEqual(
        summarySteps.length,
        1,
        `Job ${jobId} must include 1 step writing to $GITHUB_STEP_SUMMARY`,
      );

      const summaryStep = summarySteps[0];
      assert.ok(
        summaryStep.some((line) => /^\s+if:\s*always\(\)\s*$/.test(line)),
        `Job ${jobId} summary step must set if: always()`,
      );

      const envBlock = extractIndentedBlock(summaryStep, 8, 'env');
      assert.ok(
        envBlock.length >= 2 && envBlock.slice(1).some((line) => /\$\{\{/.test(line)),
        `Job ${jobId} summary step must pass expressions via env:`,
      );
    }

    const allRunBlocks = extractRunBlocks(lines);
    assert.strictEqual(allRunBlocks.length, 5, 'Expected 5 run: blocks across both jobs');

    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        runBlock.content.includes('${{'),
        false,
        `run: block starting at line ${runBlock.lineNumber} must not inline \${{ ... }} expressions; pass via env: instead`,
      );
    }
  });

  it('keeps README.md metrics badges and docs/REPO_AND_HOSTING_CONFIG.md workflow inventory in sync', () => {
    const readme = readRepoText('README.md');

    // Top-row badges
    assert.ok(
      readme.includes(
        `[![Code SLOC](https://img.shields.io/endpoint?url=${BADGES_RAW_BASE_URL}loc.json)](#codebase--agentic-breakdown)`,
      ),
      'README.md must include the top-row Code SLOC endpoint badge',
    );
    assert.ok(
      readme.includes(
        '[![AGENTS.md](https://img.shields.io/badge/AGENTS.md-AAIF%20standard-6366f1)](AGENTS.md)',
      ),
      'README.md must include the top-row AGENTS.md badge',
    );
    assert.ok(
      readme.includes(
        `[![Agent Skills](https://img.shields.io/endpoint?url=${BADGES_RAW_BASE_URL}agent-skills.json)](skills-lock.json)`,
      ),
      'README.md must include the top-row Agent Skills endpoint badge',
    );

    // 5 breakdown endpoint badges
    const breakdownBadges = [
      'loc-app.json',
      'loc-tests.json',
      'loc-ci-config.json',
      'loc-docs-agents.json',
      'agentic-layer.json',
    ];
    for (const badgeFile of breakdownBadges) {
      assert.ok(
        readme.includes(`https://img.shields.io/endpoint?url=${BADGES_RAW_BASE_URL}${badgeFile}`),
        `README.md must include breakdown endpoint badge for ${badgeFile}`,
      );
    }

    const hostingConfig = readRepoText('docs/REPO_AND_HOSTING_CONFIG.md');
    const section5Index = hostingConfig.indexOf('## 5. Active Workflows Inventory');
    assert.notStrictEqual(
      section5Index,
      -1,
      'docs/REPO_AND_HOSTING_CONFIG.md must contain Section 5 Active Workflows Inventory',
    );

    const section5Text = hostingConfig.slice(section5Index);
    assert.ok(
      section5Text.includes('.github/workflows/loc-badge.yml'),
      'Section 5 Active Workflows Inventory must list .github/workflows/loc-badge.yml',
    );
    assert.ok(
      section5Text.includes('LOC & Agentic Metrics'),
      'Section 5 Active Workflows Inventory must list workflow name LOC & Agentic Metrics',
    );
  });
});

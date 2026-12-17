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
  isBlankOrComment,
  readRepoText,
  resolveRepoPath,
  splitLines,
} from '../helpers/workflow-yaml.ts';

const WORKFLOW_RELATIVE_PATH = '.github/workflows/pr-hygiene.yml';
const WORKFLOW_PATH = resolveRepoPath(WORKFLOW_RELATIVE_PATH);

function readWorkflowText(): string {
  return readRepoText(WORKFLOW_RELATIVE_PATH);
}

describe('.github/workflows/pr-hygiene.yml contract', () => {
  it('exists, uses spaces without tabs, triggers on pull_request (including Draft PRs), and avoids pull_request_target', () => {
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
      'pr-hygiene.yml must not contain tab characters',
    );
    assert.ok(
      lines.some((line) => /^name:\s*PR Hygiene\s*$/.test(line)),
      'pr-hygiene.yml must set workflow name: PR Hygiene',
    );
    assert.strictEqual(
      /\bpull_request_target\b/.test(workflowText),
      false,
      'pr-hygiene.yml must never use pull_request_target',
    );
    assert.strictEqual(
      /!\s*github\.event\.pull_request\.draft/.test(workflowText),
      false,
      'pr-hygiene.yml must not filter out Draft PRs (!github.event.pull_request.draft)',
    );

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.ok(onBlock.length > 0, 'pr-hygiene.yml must define an on: trigger block');

    const pullRequestBlock = extractIndentedBlock(onBlock, 2, 'pull_request');
    assert.ok(
      pullRequestBlock.length > 0,
      'pr-hygiene.yml must trigger on pull_request',
    );

    const typesBlock = extractIndentedBlock(pullRequestBlock, 4, 'types');
    const types = typesBlock
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim().replace(/^-\s*/, ''));

    for (const requiredType of [
      'opened',
      'edited',
      'synchronize',
      'reopened',
      'ready_for_review',
    ] as const) {
      assert.ok(
        types.includes(requiredType),
        `pr-hygiene.yml pull_request.types must include "${requiredType}"`,
      );
    }

    const concurrencyBlock = extractIndentedBlock(lines, 0, 'concurrency');
    assert.ok(concurrencyBlock.length > 0, 'pr-hygiene.yml must define a concurrency: block');
    assert.ok(
      concurrencyBlock.some((line) => /^\s+cancel-in-progress:\s*true\s*$/.test(line)),
      'pr-hygiene.yml concurrency must set cancel-in-progress: true',
    );
  });

  it('enforces top-level permissions: {} and least-privilege read-only permissions on pr-hygiene job', () => {
    const workflowText = readWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      /\bwrite-all\b/.test(workflowText),
      false,
      'pr-hygiene.yml must never grant write-all permissions',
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
      ['pr-hygiene'],
      'pr-hygiene.yml must define a single job: pr-hygiene',
    );

    const prHygieneJob = jobs.get('pr-hygiene');
    assert.ok(prHygieneJob, 'Expected pr-hygiene job');

    assert.ok(
      prHygieneJob.some((line) => /^    runs-on:\s*ubuntu-latest\s*$/.test(line)),
      'pr-hygiene job must use runs-on: ubuntu-latest',
    );
    assert.ok(
      prHygieneJob.some((line) => /^    timeout-minutes:\s*5\s*$/.test(line)),
      'pr-hygiene job must set timeout-minutes: 5',
    );

    const jobPermissions = extractIndentedBlock(prHygieneJob, 4, 'permissions')
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim())
      .sort();

    assert.deepStrictEqual(
      jobPermissions,
      ['contents: read', 'pull-requests: read'],
      'pr-hygiene job permissions must be strictly limited to contents: read and pull-requests: read',
    );
    assert.strictEqual(
      prHygieneJob.some((line) => !isBlankOrComment(line) && /:\s*write\b/.test(line)),
      false,
      'pr-hygiene job must never grant any : write permission',
    );
  });

  it('pins every action to a 40-char SHA, configures checkout safely, avoids ${{ in run: blocks, and writes if: always() $GITHUB_STEP_SUMMARY', () => {
    const lines = splitLines(readWorkflowText());
    const usesLines = extractUsesLines(lines);

    assert.strictEqual(
      usesLines.length,
      2,
      'Expected exactly 2 uses: declarations (checkout + setup-node)',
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

    const jobs = extractJobs(lines);
    const prHygieneJob = jobs.get('pr-hygiene');
    assert.ok(prHygieneJob, 'Expected pr-hygiene job');

    const steps = extractJobSteps(prHygieneJob);

    const checkoutStep = steps.find((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
    );
    assert.ok(checkoutStep, 'pr-hygiene job must include an actions/checkout step');
    assert.ok(
      checkoutStep.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
      'checkout step must set persist-credentials: false',
    );
    assert.ok(
      checkoutStep.some((line) => /^\s+fetch-depth:\s*0\s*$/.test(line)),
      'checkout step must set fetch-depth: 0',
    );

    const allRunBlocks = extractRunBlocks(lines);
    assert.ok(allRunBlocks.length >= 2, 'Expected validator and summary run: blocks');

    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        runBlock.content.includes('${{'),
        false,
        `run: block starting at line ${runBlock.lineNumber} must not inline \${{ ... }} expressions; pass via env: instead`,
      );
    }

    const summarySteps = steps.filter((step) =>
      extractRunBlocks(step).some((runBlock) => runBlock.content.includes('$GITHUB_STEP_SUMMARY')),
    );
    assert.strictEqual(
      summarySteps.length,
      1,
      'pr-hygiene job must include 1 step writing to $GITHUB_STEP_SUMMARY',
    );

    const summaryStep = summarySteps[0];
    assert.ok(
      summaryStep.some((line) => /^\s+if:\s*always\(\)\s*$/.test(line)),
      'summary step must set if: always()',
    );

    const envBlock = extractIndentedBlock(summaryStep, 8, 'env');
    assert.ok(
      envBlock.length >= 2 && envBlock.slice(1).some((line) => /\$\{\{/.test(line)),
      'summary step must pass expressions via env:',
    );
  });

  it('keeps docs/REPO_AND_HOSTING_CONFIG.md Section 2 and Section 5 in sync with PR Hygiene required status', () => {
    const hostingConfig = readRepoText('docs/REPO_AND_HOSTING_CONFIG.md');

    const section2Index = hostingConfig.indexOf('## 2. Branch Ruleset (Protect main)');
    const section3Index = hostingConfig.indexOf('## 3.');
    assert.notStrictEqual(
      section2Index,
      -1,
      'docs/REPO_AND_HOSTING_CONFIG.md must contain Section 2 Branch Ruleset (Protect main)',
    );
    assert.ok(
      section3Index > section2Index,
      'docs/REPO_AND_HOSTING_CONFIG.md must contain Section 3 after Section 2',
    );

    const section2Text = hostingConfig.slice(section2Index, section3Index);
    assert.ok(
      section2Text.includes('Required Status Checks (`6`)'),
      'Section 2 Branch Ruleset must list Required Status Checks (`6`)',
    );
    assert.ok(
      section2Text.includes('PR Hygiene'),
      'Section 2 Branch Ruleset must list PR Hygiene as a required status check',
    );

    const section5Index = hostingConfig.indexOf('## 5. Active Workflows Inventory');
    assert.notStrictEqual(
      section5Index,
      -1,
      'docs/REPO_AND_HOSTING_CONFIG.md must contain Section 5 Active Workflows Inventory',
    );

    const section5Text = hostingConfig.slice(section5Index);
    assert.ok(
      section5Text.includes('.github/workflows/pr-hygiene.yml'),
      'Section 5 Active Workflows Inventory must list .github/workflows/pr-hygiene.yml',
    );
    assert.ok(
      section5Text.includes('PR Hygiene'),
      'Section 5 Active Workflows Inventory must list workflow name PR Hygiene',
    );

    const prHygieneRow = splitLines(section5Text).find((line) =>
      line.includes('.github/workflows/pr-hygiene.yml'),
    );
    assert.ok(
      prHygieneRow,
      'Section 5 Active Workflows Inventory must have a table row for .github/workflows/pr-hygiene.yml',
    );
    assert.match(
      prHygieneRow,
      /\|\s*Yes\b/i,
      'Section 5 pr-hygiene.yml row must mark PR Hygiene as required on main (Yes)',
    );
    assert.strictEqual(
      prHygieneRow.includes('No (informational)'),
      false,
      'Section 5 pr-hygiene.yml row must not mark PR Hygiene as No (informational)',
    );
  });
});

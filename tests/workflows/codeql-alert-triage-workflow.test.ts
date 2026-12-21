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

const TRIAGE_WORKFLOW_RELATIVE_PATH = '.github/workflows/codeql-alert-triage.yml';
const TRIAGE_WORKFLOW_PATH = resolveRepoPath(TRIAGE_WORKFLOW_RELATIVE_PATH);

function readTriageWorkflowText(): string {
  return readRepoText(TRIAGE_WORKFLOW_RELATIVE_PATH);
}

describe('.github/workflows/codeql-alert-triage.yml contract', () => {
  it('exists, uses spaces without tabs, names CodeQL Alert Triage, triggers on weekly schedule and workflow_dispatch, and avoids pull_request_target', () => {
    assert.strictEqual(
      existsSync(TRIAGE_WORKFLOW_PATH),
      true,
      `Expected ${TRIAGE_WORKFLOW_RELATIVE_PATH} to exist`,
    );

    const workflowText = readTriageWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      workflowText.includes('\t'),
      false,
      'codeql-alert-triage.yml must not contain tab characters',
    );
    assert.ok(
      lines.some((line) => /^name:\s*CodeQL Alert Triage\s*$/.test(line)),
      'codeql-alert-triage.yml must set workflow name: CodeQL Alert Triage',
    );
    assert.strictEqual(
      /\bpull_request_target\b/.test(workflowText),
      false,
      'codeql-alert-triage.yml must never use pull_request_target',
    );

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.ok(onBlock.length > 0, 'codeql-alert-triage.yml must define an on: trigger block');

    const scheduleBlock = extractIndentedBlock(onBlock, 2, 'schedule');
    assert.ok(
      scheduleBlock.some((line) => /^\s+-\s+cron:\s*['"]53 4 \* \* 1['"]\s*(?:#.*)?$/.test(line)),
      "codeql-alert-triage.yml must configure weekly schedule cron '53 4 * * 1'",
    );

    const workflowDispatchBlock = extractIndentedBlock(onBlock, 2, 'workflow_dispatch');
    assert.ok(
      workflowDispatchBlock.length > 0,
      'codeql-alert-triage.yml must allow manual workflow_dispatch runs',
    );
  });

  it('enforces top-level permissions: {}, zero write-all or contents: write, non-cancelling concurrency, and minimal triage job permissions', () => {
    const workflowText = readTriageWorkflowText();
    const lines = splitLines(workflowText);

    const topLevelPermissions = extractIndentedBlock(lines, 0, 'permissions');
    assert.strictEqual(
      topLevelPermissions.length,
      1,
      'Top-level permissions: must be inline empty mapping {}',
    );
    assert.match(
      topLevelPermissions[0],
      /^permissions:\s*\{\}\s*(?:#.*)?$/,
      'Top-level permissions: must be permissions: {}',
    );

    assert.strictEqual(
      /\bwrite-all\b/.test(workflowText),
      false,
      'codeql-alert-triage.yml must never grant write-all permissions',
    );
    assert.strictEqual(
      lines.some((line) => !isBlankOrComment(line) && /^\s*contents:\s*write\b/.test(line)),
      false,
      'codeql-alert-triage.yml must never grant contents: write',
    );

    const concurrencyBlock = extractIndentedBlock(lines, 0, 'concurrency');
    assert.ok(
      concurrencyBlock.some((line) =>
        /^\s+group:\s*\$\{\{\s*github\.workflow\s*\}\}-\$\{\{\s*github\.ref\s*\}\}\s*$/.test(line),
      ),
      'concurrency.group must be ${{ github.workflow }}-${{ github.ref }}',
    );
    assert.ok(
      concurrencyBlock.some((line) => /^\s+cancel-in-progress:\s*false\s*$/.test(line)),
      'concurrency.cancel-in-progress must be false',
    );

    const jobs = extractJobs(lines);
    assert.deepStrictEqual(
      Array.from(jobs.keys()),
      ['triage'],
      'codeql-alert-triage.yml must define a single job named triage',
    );

    const triageJob = jobs.get('triage');
    assert.ok(triageJob, 'Expected triage job to exist');
    assert.ok(
      triageJob.some((line) => /^    runs-on:\s*ubuntu-latest\s*$/.test(line)),
      'triage job must use runs-on: ubuntu-latest',
    );
    assert.ok(
      triageJob.some((line) => /^    timeout-minutes:\s*5\s*$/.test(line)),
      'triage job must set timeout-minutes: 5',
    );

    const jobPermissionsBlock = extractIndentedBlock(triageJob, 4, 'permissions');
    const jobPermissionEntries = jobPermissionsBlock
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim())
      .sort();

    assert.deepStrictEqual(
      jobPermissionEntries,
      ['contents: read', 'issues: write', 'security-events: read'],
      'triage job permissions must grant strictly contents: read, issues: write, and security-events: read',
    );
  });

  it('pins every GitHub Action to a full 40-char SHA with semver comment and configures checkout, Node 24, and triage env bindings', () => {
    const lines = splitLines(readTriageWorkflowText());
    const usesLines = extractUsesLines(lines);

    assert.strictEqual(
      usesLines.length,
      2,
      'Expected 2 uses: declarations (actions/checkout and actions/setup-node)',
    );
    for (const usesLine of usesLines) {
      assert.match(
        usesLine,
        SHA_PINNED_USES_REGEX,
        `Action reference must be 40-char SHA-pinned with # vX.Y.Z comment: ${usesLine}`,
      );
    }

    const jobs = extractJobs(lines);
    const triageJob = jobs.get('triage');
    assert.ok(triageJob, 'Expected triage job to exist');

    const steps = extractJobSteps(triageJob);
    assert.ok(steps.length >= 4, 'triage job must include checkout, setup-node, triage, and summary steps');

    const checkoutStep = steps.find((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
    );
    assert.ok(checkoutStep, 'Expected actions/checkout step');
    const checkoutWith = extractIndentedBlock(checkoutStep, 8, 'with');
    assert.ok(
      checkoutWith.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
      'actions/checkout must set persist-credentials: false',
    );

    const setupNodeStep = steps.find((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/setup-node@/.test(line)),
    );
    assert.ok(setupNodeStep, 'Expected actions/setup-node step');
    const setupNodeWith = extractIndentedBlock(setupNodeStep, 8, 'with');
    assert.ok(
      setupNodeWith.some((line) => /^\s+node-version:\s*['"]?24['"]?\s*$/.test(line)),
      'actions/setup-node must configure node-version: 24',
    );

    const triageStep = steps.find((step) =>
      extractRunBlocks(step).some((runBlock) =>
        runBlock.content.includes('node scripts/triage-codeql-alerts.mjs'),
      ),
    );
    assert.ok(triageStep, 'Expected step invoking node scripts/triage-codeql-alerts.mjs');
    const triageEnv = extractIndentedBlock(triageStep, 8, 'env');
    assert.ok(
      triageEnv.some((line) => /^\s+GITHUB_TOKEN:\s*\$\{\{\s*github\.token\s*\}\}\s*$/.test(line)),
      'triage step must bind GITHUB_TOKEN via env:',
    );
    assert.ok(
      triageEnv.some((line) =>
        /^\s+GITHUB_REPOSITORY:\s*\$\{\{\s*github\.repository\s*\}\}\s*$/.test(line),
      ),
      'triage step must bind GITHUB_REPOSITORY via env:',
    );
    assert.ok(
      triageEnv.some((line) => /^\s+TARGET_BRANCH:\s*main\s*$/.test(line)),
      'triage step must bind TARGET_BRANCH: main via env:',
    );
    assert.ok(
      triageEnv.some((line) => /^\s+SUMMARY_FILE:\s*\$\{\{\s*runner\.temp\s*\}\}\//.test(line)),
      'triage step must bind SUMMARY_FILE via env:',
    );
  });

  it('writes if: always() $GITHUB_STEP_SUMMARY using env: variables and avoids ${{ in all run: blocks', () => {
    const lines = splitLines(readTriageWorkflowText());
    const jobs = extractJobs(lines);
    const triageJob = jobs.get('triage');
    assert.ok(triageJob, 'Expected triage job to exist');

    const steps = extractJobSteps(triageJob);
    const summarySteps = steps.filter((step) =>
      extractRunBlocks(step).some((runBlock) => runBlock.content.includes('$GITHUB_STEP_SUMMARY')),
    );
    assert.strictEqual(
      summarySteps.length,
      1,
      'triage job must include 1 step writing to $GITHUB_STEP_SUMMARY',
    );

    const summaryStep = summarySteps[0];
    assert.ok(
      summaryStep.some((line) => /^\s+if:\s*always\(\)\s*$/.test(line)),
      'summary step must set if: always()',
    );

    const envBlock = extractIndentedBlock(summaryStep, 8, 'env');
    assert.ok(
      envBlock.length >= 2 && envBlock.slice(1).some((line) => /\$\{\{/.test(line)),
      'summary step must pass GitHub expressions via env:',
    );

    const allRunBlocks = extractRunBlocks(lines);
    assert.strictEqual(allRunBlocks.length, 2, 'Expected 2 run: blocks (triage + summary)');
    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        runBlock.content.includes('${{'),
        false,
        `run: block starting at line ${runBlock.lineNumber} must not inline \${{ ... }} expressions; pass via env: instead`,
      );
    }
  });

  it('keeps docs/REPO_AND_HOSTING_CONFIG.md Section 2 Code Scanning rule and Section 5 8-workflow inventory in sync', () => {
    const hostingConfig = readRepoText('docs/REPO_AND_HOSTING_CONFIG.md');

    const section2Index = hostingConfig.indexOf('## 2. Branch Ruleset (Protect main)');
    const section3Index = hostingConfig.indexOf('## 3.');
    assert.notStrictEqual(section2Index, -1, 'Expected Section 2 Branch Ruleset in REPO_AND_HOSTING_CONFIG.md');
    assert.ok(section3Index > section2Index, 'Expected Section 3 after Section 2');

    const section2Text = hostingConfig.slice(section2Index, section3Index);
    assert.ok(
      section2Text.includes('`CodeQL`'),
      'Section 2 must document CodeQL tool for Code Scanning merge protection',
    );
    assert.ok(
      section2Text.includes('`alerts_threshold: errors`'),
      'Section 2 must document alerts_threshold: errors',
    );
    assert.ok(
      section2Text.includes('`security_alerts_threshold: high_or_higher`'),
      'Section 2 must document security_alerts_threshold: high_or_higher',
    );

    const section5Index = hostingConfig.indexOf('## 5. Active Workflows Inventory');
    assert.notStrictEqual(section5Index, -1, 'Expected Section 5 Active Workflows Inventory');
    const section5Text = hostingConfig.slice(section5Index);

    assert.ok(
      section5Text.includes('Only the 8 active workflows currently present in `.github/workflows/`'),
      'Section 5 Active Workflows Inventory must reflect 8 active workflows',
    );

    const triageRow = splitLines(section5Text).find((line) =>
      line.includes('.github/workflows/codeql-alert-triage.yml'),
    );
    assert.ok(triageRow, 'Section 5 must include a row for .github/workflows/codeql-alert-triage.yml');
    assert.ok(triageRow.includes('`CodeQL Alert Triage`'), 'Section 5 row must list CodeQL Alert Triage');
    assert.ok(triageRow.includes('`53 4 * * 1`'), 'Section 5 row must list schedule 53 4 * * 1');
  });
});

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

const SECURITY_WORKFLOW_RELATIVE_PATH = '.github/workflows/security.yml';
const SECURITY_WORKFLOW_PATH = resolveRepoPath(SECURITY_WORKFLOW_RELATIVE_PATH);

function readSecurityWorkflowText(): string {
  return readRepoText(SECURITY_WORKFLOW_RELATIVE_PATH);
}

describe('.github/workflows/security.yml contract', () => {
  it('exists, uses spaces without tabs, names Security, stays Draft-PR compatible, and configures triggers and PR-only concurrency', () => {
    assert.strictEqual(
      existsSync(SECURITY_WORKFLOW_PATH),
      true,
      `Expected ${SECURITY_WORKFLOW_RELATIVE_PATH} to exist`,
    );

    const workflowText = readSecurityWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      workflowText.includes('\t'),
      false,
      'security.yml must not contain tab characters',
    );
    assert.ok(
      lines.some((line) => /^name:\s*Security\s*$/.test(line)),
      'security.yml must set workflow name: Security',
    );
    assert.strictEqual(
      /\bpull_request_target\b/.test(workflowText),
      false,
      'security.yml must never use pull_request_target',
    );
    assert.strictEqual(
      /!\s*github\.event\.pull_request\.draft/.test(workflowText),
      false,
      'security.yml must not filter out Draft PRs (!github.event.pull_request.draft)',
    );

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.ok(onBlock.length > 0, 'security.yml must define an on: trigger block');

    const pullRequestBlock = extractIndentedBlock(onBlock, 2, 'pull_request');
    const pushBlock = extractIndentedBlock(onBlock, 2, 'push');
    const scheduleBlock = extractIndentedBlock(onBlock, 2, 'schedule');
    const workflowDispatchBlock = extractIndentedBlock(onBlock, 2, 'workflow_dispatch');

    assert.strictEqual(
      hasMainBranchTarget(pullRequestBlock),
      true,
      'security.yml must trigger on pull_request targeting main',
    );
    assert.strictEqual(
      hasMainBranchTarget(pushBlock),
      true,
      'security.yml must trigger on push targeting main',
    );

    const cronLine = scheduleBlock.find((line) => /^\s+-\s+cron:\s*/.test(line));
    assert.ok(cronLine, 'security.yml must define a schedule cron entry');
    const cronMatch = /^\s+-\s+cron:\s*['"](\S+\s+\S+\s+\S+\s+\S+\s+(\S+))['"]\s*(?:#.*)?$/.exec(
      cronLine,
    );
    assert.ok(cronMatch, `schedule cron entry must be a valid 5-field expression: ${cronLine}`);
    assert.match(
      cronMatch[2],
      /^(?:[0-7]|SUN|MON|TUE|WED|THU|FRI|SAT)$/i,
      `schedule cron must run weekly on a single day of the week: ${cronLine}`,
    );

    assert.ok(
      workflowDispatchBlock.length > 0,
      'security.yml must allow manual workflow_dispatch runs',
    );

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

  it('enforces top-level permissions: {}, zero write scopes, and parallel gitleaks and audit jobs with timeout-minutes: 10', () => {
    const workflowText = readSecurityWorkflowText();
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
      'security.yml must never grant write-all permissions',
    );
    assert.strictEqual(
      lines.some((line) => !isBlankOrComment(line) && /:\s*write\b/i.test(line)),
      false,
      'security.yml must never grant any : write permission scope',
    );

    const jobs = extractJobs(lines);
    assert.deepStrictEqual(
      Array.from(jobs.keys()),
      ['gitleaks', 'audit'],
      'security.yml must define exactly two jobs: gitleaks and audit',
    );

    const expectedPermissions: Record<string, string[]> = {
      gitleaks: ['contents: read', 'pull-requests: read'],
      audit: ['contents: read'],
    };

    for (const [jobId, expectedJobPerms] of Object.entries(expectedPermissions)) {
      const jobLines = jobs.get(jobId);
      assert.ok(jobLines, `Expected ${jobId} job to exist`);

      assert.ok(
        jobLines.some((line) => new RegExp(`^    name:\\s*${jobId}\\s*$`).test(line)),
        `${jobId} job must set matching lowercase name: ${jobId}`,
      );
      assert.ok(
        jobLines.some((line) => /^    runs-on:\s*ubuntu-latest\s*$/.test(line)),
        `${jobId} job must use runs-on: ubuntu-latest`,
      );
      assert.ok(
        jobLines.some((line) => /^    timeout-minutes:\s*10\s*$/.test(line)),
        `${jobId} job must set timeout-minutes: 10`,
      );
      assert.strictEqual(
        jobLines.some((line) => /^    needs:/.test(line)),
        false,
        `${jobId} job must run in parallel without needs:`,
      );

      const jobPermissionsBlock = extractIndentedBlock(jobLines, 4, 'permissions');
      const jobPermissionEntries = jobPermissionsBlock
        .slice(1)
        .filter((line) => !isBlankOrComment(line))
        .map((line) => line.trim())
        .sort();

      assert.deepStrictEqual(
        jobPermissionEntries,
        expectedJobPerms,
        `${jobId} job permissions must strictly match ${expectedJobPerms.join(', ')}`,
      );
    }
  });

  it('pins every GitHub Action to a 40-char SHA with semver comment and configures gitleaks and audit steps safely in order', () => {
    const workflowText = readSecurityWorkflowText();
    const lines = splitLines(workflowText);
    const usesLines = extractUsesLines(lines);

    assert.strictEqual(
      usesLines.length,
      4,
      'Expected 4 uses: declarations (2 actions/checkout, 1 actions/setup-node, 1 gitleaks/gitleaks-action)',
    );

    for (const usesLine of usesLines) {
      assert.match(
        usesLine,
        SHA_PINNED_USES_REGEX,
        `Action reference must be 40-char SHA-pinned with # vX.Y.Z comment: ${usesLine}`,
      );
    }

    assert.strictEqual(
      usesLines.filter((line) => line.startsWith('uses: actions/checkout@')).length,
      2,
      'Expected 2 actions/checkout steps',
    );
    assert.strictEqual(
      usesLines.filter((line) => line.startsWith('uses: actions/setup-node@')).length,
      1,
      'Expected 1 actions/setup-node step',
    );
    assert.strictEqual(
      usesLines.filter((line) => line.startsWith('uses: gitleaks/gitleaks-action@')).length,
      1,
      'Expected 1 gitleaks/gitleaks-action step',
    );

    const jobs = extractJobs(lines);

    // gitleaks job step invariants
    const gitleaksJob = jobs.get('gitleaks');
    assert.ok(gitleaksJob, 'Expected gitleaks job to exist');
    const gitleaksSteps = extractJobSteps(gitleaksJob);

    const gitleaksCheckoutIndex = gitleaksSteps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
    );
    const gitleaksActionIndex = gitleaksSteps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*gitleaks\/gitleaks-action@/.test(line)),
    );

    assert.notStrictEqual(gitleaksCheckoutIndex, -1, 'gitleaks job must checkout repository');
    assert.notStrictEqual(gitleaksActionIndex, -1, 'gitleaks job must run gitleaks/gitleaks-action');
    assert.ok(
      gitleaksCheckoutIndex < gitleaksActionIndex,
      'gitleaks job must checkout before running gitleaks/gitleaks-action',
    );

    const gitleaksCheckoutWith = extractIndentedBlock(gitleaksSteps[gitleaksCheckoutIndex], 8, 'with');
    assert.ok(
      gitleaksCheckoutWith.some((line) => /^\s+fetch-depth:\s*0\s*$/.test(line)),
      'gitleaks checkout must set fetch-depth: 0',
    );
    assert.ok(
      gitleaksCheckoutWith.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
      'gitleaks checkout must set persist-credentials: false',
    );

    const gitleaksEnv = extractIndentedBlock(gitleaksSteps[gitleaksActionIndex], 8, 'env');
    assert.ok(
      gitleaksEnv.some((line) =>
        /^\s+GITHUB_TOKEN:\s*\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}\s*$/.test(line),
      ),
      'gitleaks step must pass GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }} via env:',
    );
    assert.ok(
      gitleaksEnv.some((line) => /^\s+GITLEAKS_ENABLE_COMMENTS:\s*['"]false['"]\s*$/.test(line)),
      "gitleaks step must set GITLEAKS_ENABLE_COMMENTS: 'false' via env:",
    );
    assert.strictEqual(
      /\bGITLEAKS_LICENSE\b/.test(workflowText),
      false,
      'security.yml must never reference paid GITLEAKS_LICENSE secret',
    );

    // audit job step invariants
    const auditJob = jobs.get('audit');
    assert.ok(auditJob, 'Expected audit job to exist');
    const auditSteps = extractJobSteps(auditJob);

    const auditCheckoutIndex = auditSteps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
    );
    const setupNodeIndex = auditSteps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/setup-node@/.test(line)),
    );
    const installIndex = auditSteps.findIndex((step) =>
      extractRunBlocks(step).some((runBlock) => runBlock.content.trim() === 'npm ci --ignore-scripts'),
    );
    const npmAuditIndex = auditSteps.findIndex((step) =>
      extractRunBlocks(step).some((runBlock) => runBlock.content.trim() === 'npm audit --audit-level=high'),
    );

    assert.notStrictEqual(auditCheckoutIndex, -1, 'audit job must checkout repository');
    assert.notStrictEqual(setupNodeIndex, -1, 'audit job must set up Node.js');
    assert.notStrictEqual(installIndex, -1, 'audit job must run npm ci --ignore-scripts');
    assert.notStrictEqual(npmAuditIndex, -1, 'audit job must run npm audit --audit-level=high');
    assert.ok(
      auditCheckoutIndex < setupNodeIndex &&
        setupNodeIndex < installIndex &&
        installIndex < npmAuditIndex,
      'audit job steps must execute in order: checkout -> setup-node -> npm ci --ignore-scripts -> npm audit --audit-level=high',
    );

    const auditCheckoutWith = extractIndentedBlock(auditSteps[auditCheckoutIndex], 8, 'with');
    assert.ok(
      auditCheckoutWith.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
      'audit checkout must set persist-credentials: false',
    );

    const setupNodeWith = extractIndentedBlock(auditSteps[setupNodeIndex], 8, 'with');
    assert.ok(
      setupNodeWith.some((line) => /^\s+node-version:\s*['"]?24['"]?\s*$/.test(line)),
      "audit setup-node must set node-version: '24'",
    );
    assert.ok(
      setupNodeWith.some((line) => /^\s+cache:\s*['"]?npm['"]?\s*$/.test(line)),
      "audit setup-node must set cache: 'npm'",
    );

    const auditStepRunBlocks = extractRunBlocks(auditSteps[npmAuditIndex]);
    assert.strictEqual(auditStepRunBlocks.length, 1, 'Expected 1 run: block for npm audit step');
    assert.strictEqual(
      auditStepRunBlocks[0].content.includes('|| true'),
      false,
      'npm audit step must not mask failure exit codes with || true',
    );
    assert.strictEqual(
      /--audit-level=(?:critical|none)/i.test(auditStepRunBlocks[0].content),
      false,
      'npm audit step must not weaken --audit-level=high',
    );
  });

  it('writes if: always() $GITHUB_STEP_SUMMARY in both jobs via env: and avoids ${{ in all run: blocks', () => {
    const lines = splitLines(readSecurityWorkflowText());
    const jobs = extractJobs(lines);

    const expectedSummaryHeadings: Record<string, string> = {
      gitleaks: 'Security Summary (gitleaks)',
      audit: 'Security Summary (audit)',
    };

    for (const [jobId, expectedHeading] of Object.entries(expectedSummaryHeadings)) {
      const jobLines = jobs.get(jobId);
      assert.ok(jobLines, `Expected ${jobId} job to exist`);

      const steps = extractJobSteps(jobLines);
      const summarySteps = steps.filter((step) =>
        extractRunBlocks(step).some((runBlock) => runBlock.content.includes('$GITHUB_STEP_SUMMARY')),
      );

      assert.strictEqual(
        summarySteps.length,
        1,
        `${jobId} job must include 1 step writing to $GITHUB_STEP_SUMMARY`,
      );

      const summaryStep = summarySteps[0];
      assert.ok(
        summaryStep.some((line) => /^\s+if:\s*always\(\)\s*$/.test(line)),
        `${jobId} summary step must set if: always()`,
      );

      const envBlock = extractIndentedBlock(summaryStep, 8, 'env');
      assert.ok(
        envBlock.length >= 2 && envBlock.slice(1).some((line) => /\$\{\{/.test(line)),
        `${jobId} summary step must pass GitHub expressions via env:`,
      );

      const summaryRuns = extractRunBlocks(summaryStep);
      assert.strictEqual(summaryRuns.length, 1);
      assert.ok(
        summaryRuns[0].content.includes(expectedHeading),
        `${jobId} summary output must include heading "${expectedHeading}"`,
      );
    }

    const allRunBlocks = extractRunBlocks(lines);
    assert.strictEqual(
      allRunBlocks.length,
      4,
      'Expected 4 run: blocks total (gitleaks summary + audit install, audit, summary)',
    );

    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        runBlock.content.includes('${{'),
        false,
        `run: block starting at line ${runBlock.lineNumber} must not inline \${{ ... }} expressions; pass via env: instead`,
      );
    }
  });

  it('keeps README.md Security badge, docs/REPO_AND_HOSTING_CONFIG.md inventory, and empty .env.example baseline in sync', () => {
    const readme = readRepoText('README.md');
    assert.ok(
      readme.includes(
        '[![Security](https://github.com/tommardev/eshop-trust-checker/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/tommardev/eshop-trust-checker/actions/workflows/security.yml)',
      ),
      'README.md must include the live Security workflow status badge targeting branch=main',
    );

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
      section2Text.includes('Required Status Checks (`7`)'),
      'Section 2 Branch Ruleset must list Required Status Checks (`7`)',
    );
    assert.ok(
      section2Text.includes('`gitleaks`'),
      'Section 2 Branch Ruleset must list gitleaks as a required status check',
    );

    const section5Index = hostingConfig.indexOf('## 5. Active Workflows Inventory');
    assert.notStrictEqual(
      section5Index,
      -1,
      'docs/REPO_AND_HOSTING_CONFIG.md must contain Section 5 Active Workflows Inventory',
    );

    const section5Text = hostingConfig.slice(section5Index);
    assert.ok(
      section5Text.includes('Only the 8 active workflows currently present in `.github/workflows/`'),
      'Section 5 Active Workflows Inventory must reflect 8 active workflows',
    );

    const securityRow = splitLines(section5Text).find((line) =>
      line.includes('.github/workflows/security.yml'),
    );
    assert.ok(
      securityRow,
      'Section 5 Active Workflows Inventory must have a table row for .github/workflows/security.yml',
    );
    assert.ok(securityRow.includes('`Security`'), 'Section 5 security.yml row must list workflow name Security');
    assert.ok(securityRow.includes('`gitleaks`'), 'Section 5 security.yml row must list gitleaks check');
    assert.ok(securityRow.includes('`audit`'), 'Section 5 security.yml row must list audit check');
    assert.match(
      securityRow,
      /\|\s*Yes\b[^|]*`gitleaks`[^|]*`audit`\s+informational/i,
      'Section 5 security.yml row must mark gitleaks as required (Yes) and audit as informational',
    );
    assert.strictEqual(
      securityRow.includes('No (informational)'),
      false,
      'Section 5 security.yml row must not mark Security checks as No (informational)',
    );

    const gitleaksIgnoreLines = splitLines(readRepoText('.gitleaksignore')).filter(
      (line) => !isBlankOrComment(line),
    );
    assert.ok(
      gitleaksIgnoreLines.length > 0,
      '.gitleaksignore must document the verified historical test-fixture fingerprints',
    );
    for (const fingerprint of gitleaksIgnoreLines) {
      assert.match(
        fingerprint,
        /^[0-9a-f]{40}:[^:\s]+:[a-z0-9-]+:\d+$/,
        `.gitleaksignore entries must be commit-pinned fingerprints (sha:file:rule:line): ${fingerprint}`,
      );
    }

    const envExampleLines = splitLines(readRepoText('.env.example'));
    const nonCommentEnvLines = envExampleLines.filter((line) => !isBlankOrComment(line));
    assert.ok(
      nonCommentEnvLines.length > 0,
      '.env.example must retain placeholder variable declarations',
    );
    for (const envLine of nonCommentEnvLines) {
      assert.match(
        envLine,
        /^[A-Z][A-Z0-9_]*=\s*$/,
        `.env.example must not contain populated secret values: ${envLine}`,
      );
    }
  });
});

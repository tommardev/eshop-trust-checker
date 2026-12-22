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

const CODEQL_WORKFLOW_RELATIVE_PATH = '.github/workflows/codeql.yml';
const CODEQL_WORKFLOW_PATH = resolveRepoPath(CODEQL_WORKFLOW_RELATIVE_PATH);
const CODEQL_CONFIG_RELATIVE_PATH = '.github/codeql/codeql-config.yml';
const CODEQL_CONFIG_PATH = resolveRepoPath(CODEQL_CONFIG_RELATIVE_PATH);

function readCodeqlWorkflowText(): string {
  return readRepoText(CODEQL_WORKFLOW_RELATIVE_PATH);
}

describe('.github/workflows/codeql.yml contract', () => {
  it('exists, uses spaces without tabs, names CodeQL, and configures push, pull_request, weekly schedule, and workflow_dispatch without pull_request_target', () => {
    assert.strictEqual(
      existsSync(CODEQL_WORKFLOW_PATH),
      true,
      `Expected ${CODEQL_WORKFLOW_RELATIVE_PATH} to exist`,
    );

    const workflowText = readCodeqlWorkflowText();
    const lines = splitLines(workflowText);

    assert.strictEqual(
      workflowText.includes('\t'),
      false,
      'codeql.yml must not contain tab characters',
    );
    assert.ok(
      lines.some((line) => /^name:\s*CodeQL\s*$/.test(line)),
      'codeql.yml must set workflow name: CodeQL',
    );
    assert.strictEqual(
      /\bpull_request_target\b/.test(workflowText),
      false,
      'codeql.yml must never use pull_request_target',
    );

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.ok(onBlock.length > 0, 'codeql.yml must define an on: trigger block');

    const pushBlock = extractIndentedBlock(onBlock, 2, 'push');
    const pullRequestBlock = extractIndentedBlock(onBlock, 2, 'pull_request');
    const scheduleBlock = extractIndentedBlock(onBlock, 2, 'schedule');
    const workflowDispatchBlock = extractIndentedBlock(onBlock, 2, 'workflow_dispatch');

    assert.strictEqual(
      hasMainBranchTarget(pushBlock),
      true,
      'codeql.yml must trigger on push targeting main',
    );
    assert.strictEqual(
      hasMainBranchTarget(pullRequestBlock),
      true,
      'codeql.yml must trigger on pull_request targeting main',
    );

    const cronLine = scheduleBlock.find((line) => /^\s+-\s+cron:\s*/.test(line));
    assert.ok(cronLine, 'codeql.yml must define a schedule cron entry');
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
      'codeql.yml must allow manual workflow_dispatch runs',
    );
  });

  it('enforces top-level permissions: {}, minimal job permissions, and PR-only concurrency cancellation', () => {
    const workflowText = readCodeqlWorkflowText();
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
      'codeql.yml must never grant write-all permissions',
    );
    assert.strictEqual(
      lines.some((line) => !isBlankOrComment(line) && /^\s*contents:\s*write\b/.test(line)),
      false,
      'codeql.yml must never grant contents: write',
    );

    const jobs = extractJobs(lines);
    const analyzeJob = jobs.get('analyze');
    assert.ok(analyzeJob, 'Expected analyze job to exist');

    const jobPermissionsBlock = extractIndentedBlock(analyzeJob, 4, 'permissions');
    const jobPermissionEntries = jobPermissionsBlock
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => line.trim())
      .sort();

    assert.deepStrictEqual(
      jobPermissionEntries,
      ['contents: read', 'security-events: write'],
      'analyze job permissions must grant only contents: read and security-events: write',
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

  it('defines a single analyze job on ubuntu-latest with timeout-minutes: 20 and javascript-typescript matrix', () => {
    const lines = splitLines(readCodeqlWorkflowText());
    const jobs = extractJobs(lines);

    assert.deepStrictEqual(
      Array.from(jobs.keys()),
      ['analyze'],
      'codeql.yml must define a single job named analyze',
    );

    const analyzeJob = jobs.get('analyze');
    assert.ok(analyzeJob, 'Expected analyze job to exist');

    assert.ok(
      analyzeJob.some((line) =>
        /^    name:\s*Analyze \(\$\{\{\s*matrix\.language\s*\}\}\)\s*$/.test(line),
      ),
      'analyze job must set name: Analyze (${{ matrix.language }})',
    );
    assert.ok(
      analyzeJob.some((line) => /^    runs-on:\s*ubuntu-latest\s*$/.test(line)),
      'analyze job must use runs-on: ubuntu-latest',
    );
    assert.ok(
      analyzeJob.some((line) => /^    timeout-minutes:\s*20\s*$/.test(line)),
      'analyze job must set timeout-minutes: 20',
    );

    const strategyBlock = extractIndentedBlock(analyzeJob, 4, 'strategy');
    assert.ok(
      strategyBlock.some((line) => /^      fail-fast:\s*false\s*$/.test(line)),
      'analyze job strategy must set fail-fast: false',
    );

    const matrixBlock = extractIndentedBlock(strategyBlock, 6, 'matrix');
    assert.ok(
      matrixBlock.some((line) => /^\s+-\s+language:\s*javascript-typescript\s*$/.test(line)),
      'analyze matrix must target language: javascript-typescript',
    );
    assert.ok(
      matrixBlock.some((line) => /^\s+build-mode:\s*none\s*$/.test(line)),
      'analyze matrix must set build-mode: none',
    );
  });

  it('pins every GitHub Action (including 3-segment sub-actions) to a full 40-char commit SHA with semver comment', () => {
    const lines = splitLines(readCodeqlWorkflowText());
    const usesLines = extractUsesLines(lines);

    assert.strictEqual(
      usesLines.length,
      3,
      'Expected 3 uses: declarations (checkout, codeql-action/init, codeql-action/analyze)',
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
      1,
      'Expected 1 actions/checkout step',
    );
    assert.strictEqual(
      usesLines.filter((line) => line.startsWith('uses: github/codeql-action/init@')).length,
      1,
      'Expected 1 github/codeql-action/init step',
    );
    assert.strictEqual(
      usesLines.filter((line) => line.startsWith('uses: github/codeql-action/analyze@')).length,
      1,
      'Expected 1 github/codeql-action/analyze step',
    );
  });

  it('configures checkout persist-credentials: false, security-extended queries, and language category in order', () => {
    const lines = splitLines(readCodeqlWorkflowText());
    const jobs = extractJobs(lines);
    const analyzeJob = jobs.get('analyze');
    assert.ok(analyzeJob, 'Expected analyze job to exist');

    const steps = extractJobSteps(analyzeJob);
    assert.ok(steps.length >= 4, 'analyze job must include checkout, init, analyze, and summary steps');

    const checkoutIndex = steps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*actions\/checkout@/.test(line)),
    );
    const initIndex = steps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*github\/codeql-action\/init@/.test(line)),
    );
    const analyzeIndex = steps.findIndex((step) =>
      step.some((line) => /^\s+(?:-\s+)?uses:\s*github\/codeql-action\/analyze@/.test(line)),
    );

    assert.notStrictEqual(checkoutIndex, -1, 'Expected actions/checkout step');
    assert.notStrictEqual(initIndex, -1, 'Expected github/codeql-action/init step');
    assert.notStrictEqual(analyzeIndex, -1, 'Expected github/codeql-action/analyze step');
    assert.ok(
      checkoutIndex < initIndex && initIndex < analyzeIndex,
      'Steps must execute in order: checkout -> init -> analyze',
    );

    const checkoutWith = extractIndentedBlock(steps[checkoutIndex], 8, 'with');
    assert.ok(
      checkoutWith.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line)),
      'actions/checkout must set persist-credentials: false',
    );

    const initWith = extractIndentedBlock(steps[initIndex], 8, 'with');
    assert.ok(
      initWith.some((line) => /^\s+languages:\s*\$\{\{\s*matrix\.language\s*\}\}\s*$/.test(line)),
      'codeql-action/init must set languages: ${{ matrix.language }}',
    );
    assert.ok(
      initWith.some((line) =>
        /^\s+build-mode:\s*\$\{\{\s*matrix\.build-mode\s*\}\}\s*$/.test(line),
      ),
      'codeql-action/init must set build-mode: ${{ matrix.build-mode }}',
    );
    assert.ok(
      initWith.some((line) => /^\s+queries:\s*security-extended\s*$/.test(line)),
      'codeql-action/init must set queries: security-extended',
    );
    assert.ok(
      initWith.some((line) =>
        /^\s+config-file:\s*\.\/\.github\/codeql\/codeql-config\.yml\s*$/.test(line),
      ),
      'codeql-action/init must set config-file: ./.github/codeql/codeql-config.yml',
    );

    const analyzeWith = extractIndentedBlock(steps[analyzeIndex], 8, 'with');
    assert.ok(
      analyzeWith.some((line) =>
        /^\s+category:\s*["']\/language:\$\{\{\s*matrix\.language\s*\}\}["']\s*$/.test(line),
      ),
      'codeql-action/analyze must set category: "/language:${{ matrix.language }}"',
    );
  });

  it('writes if: always() $GITHUB_STEP_SUMMARY using env: variables and avoids ${{ in all run: blocks', () => {
    const lines = splitLines(readCodeqlWorkflowText());
    const jobs = extractJobs(lines);
    const analyzeJob = jobs.get('analyze');
    assert.ok(analyzeJob, 'Expected analyze job to exist');

    const steps = extractJobSteps(analyzeJob);
    const summarySteps = steps.filter((step) =>
      extractRunBlocks(step).some((runBlock) => runBlock.content.includes('$GITHUB_STEP_SUMMARY')),
    );

    assert.strictEqual(
      summarySteps.length,
      1,
      'analyze job must include 1 step writing to $GITHUB_STEP_SUMMARY',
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

    const summaryRuns = extractRunBlocks(summaryStep);
    assert.strictEqual(summaryRuns.length, 1);
    assert.ok(
      summaryRuns[0].content.includes('CodeQL Summary'),
      'summary output must include CodeQL Summary heading',
    );

    const allRunBlocks = extractRunBlocks(lines);
    assert.strictEqual(allRunBlocks.length, 1, 'Expected 1 run: block (summary step)');

    for (const runBlock of allRunBlocks) {
      assert.strictEqual(
        runBlock.content.includes('${{'),
        false,
        `run: block starting at line ${runBlock.lineNumber} must not inline \${{ ... }} expressions; pass via env: instead`,
      );
    }
  });

  it('defines .github/codeql/codeql-config.yml with required test paths-ignore exclusions and without disable-default-queries', () => {
    assert.strictEqual(
      existsSync(CODEQL_CONFIG_PATH),
      true,
      `Expected ${CODEQL_CONFIG_RELATIVE_PATH} to exist`,
    );

    const configText = readRepoText(CODEQL_CONFIG_RELATIVE_PATH);
    assert.strictEqual(
      configText.includes('\t'),
      false,
      'codeql-config.yml must not contain tab characters',
    );
    assert.strictEqual(
      /^\s*disable-default-queries\s*:/m.test(configText),
      false,
      'codeql-config.yml must not set disable-default-queries',
    );

    const configLines = splitLines(configText);
    const pathsIgnoreBlock = extractIndentedBlock(configLines, 0, 'paths-ignore');
    assert.ok(pathsIgnoreBlock.length > 1, 'codeql-config.yml must define a non-empty paths-ignore block');

    const ignoredPaths = pathsIgnoreBlock
      .slice(1)
      .filter((line) => !isBlankOrComment(line))
      .map((line) => {
        const match = /^\s*-\s+(.+?)\s*(?:#.*)?$/.exec(line);
        if (!match) return '';
        const raw = match[1].trim();
        if (
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"))
        ) {
          return raw.slice(1, -1);
        }
        return raw;
      })
      .filter(Boolean);

    const requiredExclusions = [
      'tests',
      '**/__tests__',
      '**/*.test.ts',
      '**/*.spec.ts',
      '**/*.test.js',
      '**/*.spec.js',
    ];

    for (const pattern of requiredExclusions) {
      assert.ok(
        ignoredPaths.includes(pattern),
        `codeql-config.yml paths-ignore must include ${pattern} (found: ${ignoredPaths.join(', ')})`,
      );
    }
  });
});

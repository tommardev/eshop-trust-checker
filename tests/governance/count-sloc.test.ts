import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  BADGE_FILENAMES,
  buildBadgePayloads,
  classifyFile,
  computeMetrics,
  countAgenticLayer,
  countSloc,
  formatCompactNumber,
  formatRatio,
  normalizeRelPath,
  renderMarkdownSummary,
  stripComments,
} from '../../scripts/count-sloc.mjs';
import { REPO_ROOT, readRepoJson, resolveRepoPath } from '../helpers/workflow-yaml.ts';

interface PackageJsonScripts {
  scripts?: Record<string, string>;
}

interface ShieldsBadgeJson {
  schemaVersion: number;
  label: string;
  message: string;
  color: string;
}

const SCRIPT_PATH = resolveRepoPath('scripts/count-sloc.mjs');

describe('count-sloc comment stripping and blank-line exclusion', () => {
  it('strips //, /* */, and JSDoc comments while keeping inline and trailing code', () => {
    const source = [
      '// Full-line comment',
      'const a = 1; // inline trailing comment',
      '',
      '/**',
      ' * JSDoc comment line',
      ' */',
      '/* leading block comment */ const b = 2;',
      'const c = /* mid */ 3;',
      '   ',
      'export const sum = a + b + c;',
    ].join('\n');

    const result = countSloc(source, 'src/lib/sample.ts');
    assert.strictEqual(result.totalLines, 10);
    assert.strictEqual(result.sloc, 4);

    const stripped = stripComments(source, 'src/lib/sample.ts');
    assert.strictEqual(stripped.includes('Full-line comment'), false);
    assert.strictEqual(stripped.includes('inline trailing comment'), false);
    assert.strictEqual(stripped.includes('JSDoc comment line'), false);
    assert.ok(stripped.includes('const b = 2;'));
  });

  it('strips standalone JSX comments while preserving empty braces and inline JSX expressions', () => {
    const source = [
      'export function Card({ title }: { title: string }) {',
      '  const obj = {};',
      '  return (',
      '    <div>',
      '      {/* single-line JSX comment */}',
      '      {/*',
      '        multi-line JSX comment',
      '      */}',
      '      {/* first */ /* second */}',
      '      <span>{/* keep */ title}</span>',
      '    </div>',
      '  );',
      '}',
    ].join('\n');

    const result = countSloc(source, 'src/components/Card.tsx');
    // Lines 1, 2, 3, 4, 10, 11, 12, 13 are code (8 lines); lines 5-9 are JSX comments only.
    assert.strictEqual(result.totalLines, 13);
    assert.strictEqual(result.sloc, 8);

    const stripped = stripComments(source, 'src/components/Card.tsx');
    assert.ok(stripped.includes('const obj = {};'));
    assert.ok(stripped.includes('<span>{ title}</span>'));
    assert.strictEqual(stripped.includes('single-line JSX comment'), false);
    assert.strictEqual(stripped.includes('multi-line JSX comment'), false);
  });

  it('handles JSX closing tags before slash attributes and apostrophes in JSX text without corrupting comments', () => {
    const source = [
      'export function Banner() {',
      '  return (',
      '    <div>',
      '      <span>A</span><span className="bg-black/50">B</span> // trailing comment',
      '      {/* comment after closing tag */}',
      "      <p>User's trust score</p>",
      '      {/* comment after apostrophe */}',
      '      // full-line comment after apostrophe',
      '    </div>',
      '  );',
      '}',
    ].join('\n');

    const result = countSloc(source, 'src/components/Banner.tsx');
    // Lines 1, 2, 3, 4, 6, 9, 10, 11 are code (8 lines); lines 5, 7, 8 are comments only.
    assert.strictEqual(result.totalLines, 11);
    assert.strictEqual(result.sloc, 8);

    const stripped = stripComments(source, 'src/components/Banner.tsx');
    assert.ok(stripped.includes('className="bg-black/50"'));
    assert.strictEqual(stripped.includes('trailing comment'), false);
    assert.strictEqual(stripped.includes('comment after closing tag'), false);
    assert.strictEqual(stripped.includes('comment after apostrophe'), false);
    assert.strictEqual(stripped.includes('full-line comment after apostrophe'), false);
  });

  it('preserves URLs and comment-like tokens inside strings, templates, and regex literals', () => {
    const source = [
      'const url1 = "https://example.com/a/*b*/";',
      "const url2 = 'http://localhost//test';",
      'const rdap = `https://rdap.domreg.lt/${/* comment */ domain}`;',
      'const escaped = "escaped \\" // still string";',
      'const urlRegex = /^https?:\\/\\/[^/]+/;',
      'const blockRegex = /\\/\\*[\\s\\S]*?\\*\\//;',
      'const ratio = a / b; // trailing comment after division',
    ].join('\n');

    const stripped = stripComments(source, 'src/lib/urls.ts');
    assert.ok(stripped.includes('"https://example.com/a/*b*/"'));
    assert.ok(stripped.includes("'http://localhost//test'"));
    assert.ok(stripped.includes('`https://rdap.domreg.lt/${ domain}`'));
    assert.strictEqual(stripped.includes('/* comment */'), false);
    assert.ok(stripped.includes('"escaped \\" // still string"'));
    assert.ok(stripped.includes('/^https?:\\/\\/[^/]+/'));
    assert.ok(stripped.includes('/\\/\\*[\\s\\S]*?\\*\\//'));
    assert.ok(stripped.includes('const ratio = a / b;'));
    assert.strictEqual(stripped.includes('trailing comment after division'), false);

    const result = countSloc(source, 'src/lib/urls.ts');
    assert.strictEqual(result.sloc, 7);
    assert.strictEqual(result.totalLines, 7);
  });

  it('handles CSS comments without stripping url("https://...")', () => {
    const source = [
      '/* Reset styles */',
      '.hero {',
      '  /* multi',
      '     line */',
      '  background-image: url("https://example.com/a.png");',
      '}',
    ].join('\n');

    const stripped = stripComments(source, 'src/app/globals.css');
    assert.ok(stripped.includes('url("https://example.com/a.png")'));
    assert.strictEqual(stripped.includes('Reset styles'), false);

    const result = countSloc(source, 'src/app/globals.css');
    assert.strictEqual(result.sloc, 3);
    assert.strictEqual(result.totalLines, 6);
  });

  it('strips YAML, shell, and PowerShell # / <# #> comments while preserving quoted hashes', () => {
    const yamlSource = [
      '# Workflow comment',
      'name: Demo # inline comment',
      "tag: '# inside single quotes'",
      'msg: "# inside double quotes"',
      '',
    ].join('\n');

    const yamlResult = countSloc(yamlSource, '.github/workflows/demo.yml');
    assert.strictEqual(yamlResult.sloc, 3);
    assert.strictEqual(yamlResult.totalLines, 4);
    const yamlStripped = stripComments(yamlSource, '.github/workflows/demo.yml');
    assert.ok(yamlStripped.includes("'# inside single quotes'"));
    assert.ok(yamlStripped.includes('"# inside double quotes"'));
    assert.strictEqual(yamlStripped.includes('inline comment'), false);

    const ps1Source = [
      '<#',
      '  PowerShell block comment',
      '#>',
      '# Line comment',
      '$value = "keep # hash"',
      'Write-Output $value # trailing',
    ].join('\n');

    const ps1Result = countSloc(ps1Source, '.agents/automations/sync.ps1');
    assert.strictEqual(ps1Result.sloc, 2);
    assert.strictEqual(ps1Result.totalLines, 6);
    const ps1Stripped = stripComments(ps1Source, '.agents/automations/sync.ps1');
    assert.ok(ps1Stripped.includes('"keep # hash"'));
    assert.strictEqual(ps1Stripped.includes('PowerShell block comment'), false);
  });

  it('preserves Markdown headings, excludes blank lines, and handles empty/CRLF inputs', () => {
    const mdSource = '# Heading\r\n\r\n## Subheading\r\n\r\nParagraph line.\r\n';
    const mdResult = countSloc(mdSource, 'README.md');
    assert.strictEqual(mdResult.sloc, 3);
    assert.strictEqual(mdResult.totalLines, 5);

    assert.deepStrictEqual(countSloc('', 'src/lib/empty.ts'), { sloc: 0, totalLines: 0 });
  });
});

describe('count-sloc category classification and path normalization', () => {
  it('classifies app, tests (src and tests/), ciConfig, docsAgents, and excluded strictly', () => {
    const cases: Array<[string, ReturnType<typeof classifyFile>]> = [
      // App Code
      ['src/app/page.tsx', 'app'],
      ['src/lib/audit-engine.ts', 'app'],
      ['src/components/SearchBar.tsx', 'app'],
      ['src/types/audit.ts', 'app'],
      ['src/app/globals.css', 'app'],
      // Tests (both src/**/__tests__ and tests/ including tests/helpers/)
      ['src/lib/__tests__/checkers.test.ts', 'tests'],
      ['src/app/api/check/route.spec.ts', 'tests'],
      ['tests/workflows/ci-workflow.test.ts', 'tests'],
      ['tests/governance/governance.test.ts', 'tests'],
      ['tests/helpers/workflow-yaml.ts', 'tests'],
      // CI & Config (including src/data/ and scripts/)
      ['.github/workflows/ci.yml', 'ciConfig'],
      ['src/data/vvtat-blocked-cache.json', 'ciConfig'],
      ['scripts/count-sloc.mjs', 'ciConfig'],
      ['.githooks/commit-msg', 'ciConfig'],
      ['package.json', 'ciConfig'],
      ['tsconfig.json', 'ciConfig'],
      // Docs & Agent Rules
      ['AGENTS.md', 'docsAgents'],
      ['README.md', 'docsAgents'],
      ['docs/ARCHITECTURE.md', 'docsAgents'],
      ['.agents/commands/commit.md', 'docsAgents'],
      ['.agents/automations/antigravity/sync-automations.ps1', 'docsAgents'],
      ['.claude/references/conventions.md', 'docsAgents'],
      ['.gemini/skills/commit/SKILL.md', 'docsAgents'],
      ['.github/copilot-instructions.md', 'docsAgents'],
      // Excluded
      ['package-lock.json', 'excluded'],
      ['skills-lock.json', 'excluded'],
      ['LICENSE', 'excluded'],
      ['pnpm-lock.yaml', 'excluded'],
      ['yarn.lock', 'excluded'],
      ['public/vendor.min.js', 'excluded'],
      ['public/logo.png', 'excluded'],
    ];

    for (const [filePath, expected] of cases) {
      assert.strictEqual(
        classifyFile(filePath),
        expected,
        `Expected ${filePath} to classify as ${expected}`,
      );
    }
  });

  it('normalizes Windows backslashes and leading ./ segments before classification', () => {
    assert.strictEqual(
      normalizeRelPath('.\\src\\lib\\__tests__\\foo.test.ts'),
      'src/lib/__tests__/foo.test.ts',
    );
    assert.strictEqual(classifyFile('src\\lib\\__tests__\\foo.test.ts'), 'tests');
    assert.strictEqual(classifyFile('./src/app/page.tsx'), 'app');
    assert.strictEqual(classifyFile('.\\src\\data\\cache.json'), 'ciConfig');
  });
});

describe('count-sloc metrics computation, agentic layer, and Shields.io payloads', () => {
  it('formats compact numbers and ratios accurately', () => {
    assert.strictEqual(formatCompactNumber(0), '0');
    assert.strictEqual(formatCompactNumber(999), '999');
    assert.strictEqual(formatCompactNumber(2940), '2.9k');
    assert.strictEqual(formatCompactNumber(1_250_000), '1.3M');

    assert.deepStrictEqual(formatRatio(15, 10), { ratio: 1.5, label: '1.5x' });
    assert.deepStrictEqual(formatRatio(5, 0), { ratio: 0, label: '0.0x' });
  });

  it('computes exact metrics, agentic counts, excluded reporting, and Shields.io badges on synthetic fixtures', () => {
    const fileContents: Record<string, string> = {
      'src/lib/core.ts': '// header\nexport const a = 1;\nexport const b = 2;\n',
      'src/lib/__tests__/core.test.ts': 'import assert from "node:assert";\nassert.ok(true);\n',
      'tests/helpers/helper.ts': 'export const helper = 1;\n',
      '.github/workflows/ci.yml': '# ci\nname: CI\non: push\n',
      'src/data/cache.json': '{\n  "items": []\n}\n',
      'README.md': '# Title\n\nBody line\n',
      '.agents/agents/reviewer.md': '# Reviewer\n',
      '.agents/commands/commit.md': '# Commit\n',
      'docs/agents/testing.md': '# Testing\n',
      '.agents/automations/antigravity/automation-daily/automation.template.json': '{}\n',
      '.agents/plans/issue-49-demo.md': '# Plan\n',
      'package-lock.json': '{\n  "lockfileVersion": 3,\n  "packages": {}\n}\n',
      'skills-lock.json': JSON.stringify({ version: 2, skills: { s1: {}, s2: {}, s3: {} } }, null, 2),
      LICENSE: 'GNU AGPL\nLine 2\n',
    };

    const metrics = computeMetrics({ fileContents });

    assert.strictEqual(metrics.schemaVersion, 1);
    assert.strictEqual(metrics.categories.app.sloc, 2);
    assert.strictEqual(metrics.categories.app.files, 1);
    assert.strictEqual(metrics.categories.tests.sloc, 3);
    assert.strictEqual(metrics.categories.tests.files, 2);
    assert.strictEqual(metrics.code.sloc, 5);
    assert.strictEqual(metrics.code.files, 3);
    assert.strictEqual(metrics.code.testToAppRatio, 1.5);
    assert.strictEqual(metrics.code.testToAppRatioLabel, '1.5x');
    assert.strictEqual(metrics.categories.ciConfig.workflows, 1);
    assert.strictEqual(metrics.categories.ciConfig.files, 2);
    assert.strictEqual(metrics.categories.docsAgents.files, 6);

    assert.deepStrictEqual(metrics.agenticLayer, {
      pinnedSkills: 3,
      agents: 1,
      commands: 1,
      docHelpers: 1,
      automations: 1,
      plans: 1,
    });

    assert.strictEqual(metrics.excluded.files, 3);
    assert.deepStrictEqual(
      metrics.excluded.entries.map((entry) => entry.path),
      ['LICENSE', 'package-lock.json', 'skills-lock.json'],
    );

    const payloads = buildBadgePayloads(metrics);
    assert.deepStrictEqual(Object.keys(payloads), [...BADGE_FILENAMES]);
    for (const filename of BADGE_FILENAMES) {
      const badge = payloads[filename];
      assert.strictEqual(badge.schemaVersion, 1, `${filename} must use schemaVersion 1`);
      assert.ok(badge.label.length > 0, `${filename} must have non-empty label`);
      assert.ok(badge.message.length > 0, `${filename} must have non-empty message`);
      assert.ok(badge.color.length > 0, `${filename} must have non-empty color`);
    }
    assert.strictEqual(payloads['loc-tests.json'].color, '16a34a');
    assert.strictEqual(payloads['agent-skills.json'].message, '3 pinned');

    const markdown = renderMarkdownSummary(metrics);
    assert.ok(markdown.includes('Codebase & Agentic Metrics'));
    assert.ok(markdown.includes('1.5x'));
    assert.ok(markdown.includes('Excluded Generated / Vendor Files'));
    assert.ok(markdown.includes('`package-lock.json`'));
    assert.ok(markdown.includes('`skills-lock.json`'));
    assert.ok(markdown.includes('`LICENSE`'));
  });

  it('handles missing or malformed skills-lock.json gracefully in countAgenticLayer', () => {
    const invalid = countAgenticLayer({ files: [], skillsLockContent: '{bad json' });
    assert.strictEqual(invalid.pinnedSkills, 0);

    const missing = countAgenticLayer({ files: [], skillsLockContent: null });
    assert.strictEqual(missing.pinnedSkills, 0);
  });

  it('counts automation.template.json as automations while keeping runbooks in docsAgents and ignoring legacy sidecar.template.json', () => {
    const fileContents: Record<string, string> = {
      '.agents/automations/antigravity/automation-issue-planner/automation.template.json': '{}\n',
      '.agents/automations/antigravity/legacy/sidecar.template.json': '{}\n',
      '.agents/automations/runbooks/_shared.md': '# Shared Runbook\n',
      '.agents/automations/runbooks/issue-planner.md': '# Issue Planner\n',
    };

    const metrics = computeMetrics({ fileContents });
    assert.strictEqual(metrics.categories.docsAgents.files, 4);
    assert.strictEqual(metrics.agenticLayer.automations, 1);
  });

  it('produces deterministic live repository metrics and valid Shields.io payloads', () => {
    const first = computeMetrics({ repoRoot: REPO_ROOT, useGit: true });
    const second = computeMetrics({ repoRoot: REPO_ROOT, useGit: true });
    assert.deepStrictEqual(first, second, 'Consecutive runs must be byte-for-byte identical');

    assert.ok(first.categories.app.sloc > 0, 'Expected positive App Code SLOC');
    assert.ok(first.categories.tests.sloc > 0, 'Expected positive Tests SLOC');
    // Pre-commit: 4 committed workflows in git index; post-commit: >= 5.
    assert.ok(
      first.categories.ciConfig.workflows >= 4,
      `Expected >= 4 git-tracked workflows, got ${first.categories.ciConfig.workflows}`,
    );
    assert.ok(first.agenticLayer.pinnedSkills > 0, 'Expected positive pinnedSkills count');

    const excludedPaths = first.excluded.entries.map((entry) => entry.path);
    assert.ok(excludedPaths.includes('package-lock.json'));
    assert.ok(excludedPaths.includes('skills-lock.json'));
    assert.ok(excludedPaths.includes('LICENSE'));

    // Disk scan (useGit: false) sees all 5 workflows including uncommitted loc-badge.yml.
    const diskScan = computeMetrics({ repoRoot: REPO_ROOT, useGit: false });
    assert.ok(
      diskScan.categories.ciConfig.workflows >= 5,
      `Expected >= 5 workflows on disk, got ${diskScan.categories.ciConfig.workflows}`,
    );

    const payloads = buildBadgePayloads(first);
    for (const filename of BADGE_FILENAMES) {
      const badge = payloads[filename];
      assert.strictEqual(badge.schemaVersion, 1);
      assert.ok(badge.label.trim().length > 0);
      assert.ok(badge.message.trim().length > 0);
      assert.ok(badge.color.trim().length > 0);
    }
  });
});

describe('count-sloc CLI subprocess and package.json contract', () => {
  it('writes badges, markdown summary, and JSON in an isolated os.tmpdir() and rejects invalid flags', () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'count-sloc-test-'));

    try {
      const repoDir = path.join(tmpDir, 'repo');
      const outDir = path.join(tmpDir, 'badges');
      const summaryPath = path.join(tmpDir, 'summary.md');
      const jsonOutPath = path.join(tmpDir, 'metrics-out.json');

      mkdirSync(path.join(repoDir, 'src', 'lib', '__tests__'), { recursive: true });
      mkdirSync(path.join(repoDir, '.github', 'workflows'), { recursive: true });
      mkdirSync(path.join(repoDir, '.agents', 'commands'), { recursive: true });

      writeFileSync(
        path.join(repoDir, '.git'),
        'gitdir: ../main/.git/worktrees/demo\n',
        'utf8',
      );
      writeFileSync(
        path.join(repoDir, 'src', 'lib', 'app.ts'),
        '// app comment\nexport const x = 1;\nexport const y = 2;\n',
        'utf8',
      );
      writeFileSync(
        path.join(repoDir, 'src', 'lib', '__tests__', 'app.test.ts'),
        'import assert from "node:assert";\nassert.strictEqual(1, 1);\n',
        'utf8',
      );
      writeFileSync(
        path.join(repoDir, '.github', 'workflows', 'ci.yml'),
        '# workflow\nname: CI\non: push\n',
        'utf8',
      );
      writeFileSync(path.join(repoDir, '.agents', 'commands', 'commit.md'), '# Commit\n', 'utf8');
      writeFileSync(
        path.join(repoDir, 'skills-lock.json'),
        JSON.stringify({ version: 2, skills: { alpha: {}, beta: {} } }, null, 2),
        'utf8',
      );
      writeFileSync(path.join(repoDir, 'package-lock.json'), '{}\n', 'utf8');
      writeFileSync(path.join(repoDir, 'LICENSE'), 'AGPL\n', 'utf8');

      const okRun = spawnSync(
        process.execPath,
        [
          SCRIPT_PATH,
          '--root',
          repoDir,
          '--no-git',
          '--write-badges',
          outDir,
          '--markdown-summary',
          summaryPath,
          '--json-out',
          jsonOutPath,
          '--json',
        ],
        { encoding: 'utf8' },
      );

      assert.strictEqual(okRun.status, 0, `Expected exit 0, stderr: ${okRun.stderr}`);

      const parsedStdout = JSON.parse(okRun.stdout) as {
        schemaVersion: number;
        code: { sloc: number };
        categories: { ciConfig: { files: number } };
        agenticLayer: { pinnedSkills: number; commands: number };
        excluded: { files: number };
      };
      assert.strictEqual(parsedStdout.schemaVersion, 1);
      assert.strictEqual(parsedStdout.code.sloc, 4);
      assert.strictEqual(parsedStdout.categories.ciConfig.files, 1);
      assert.strictEqual(parsedStdout.agenticLayer.pinnedSkills, 2);
      assert.strictEqual(parsedStdout.agenticLayer.commands, 1);
      assert.strictEqual(parsedStdout.excluded.files, 3);

      assert.strictEqual(existsSync(jsonOutPath), true);
      assert.strictEqual(readFileSync(jsonOutPath, 'utf8'), okRun.stdout);

      assert.strictEqual(existsSync(path.join(outDir, 'metrics.json')), true);
      for (const filename of BADGE_FILENAMES) {
        const badgePath = path.join(outDir, filename);
        assert.strictEqual(existsSync(badgePath), true, `Expected ${filename} to be created`);
        const badge = JSON.parse(readFileSync(badgePath, 'utf8')) as ShieldsBadgeJson;
        assert.strictEqual(badge.schemaVersion, 1);
        assert.ok(badge.label.length > 0);
        assert.ok(badge.message.length > 0);
        assert.ok(badge.color.length > 0);
      }

      assert.strictEqual(existsSync(summaryPath), true);
      const summaryText = readFileSync(summaryPath, 'utf8');
      assert.ok(summaryText.includes('Codebase & Agentic Metrics'));
      assert.ok(summaryText.includes('Excluded Generated / Vendor Files'));
      assert.ok(summaryText.includes('`package-lock.json`'));

      const badFlagRun = spawnSync(process.execPath, [SCRIPT_PATH, '--unknown-flag'], {
        encoding: 'utf8',
      });
      assert.strictEqual(badFlagRun.status, 1);
      assert.ok(badFlagRun.stderr.includes('Unknown option'));

      const missingValRun = spawnSync(process.execPath, [SCRIPT_PATH, '--write-badges'], {
        encoding: 'utf8',
      });
      assert.strictEqual(missingValRun.status, 1);
      assert.ok(missingValRun.stderr.includes('--write-badges'));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('registers "loc": "node scripts/count-sloc.mjs" in package.json scripts', () => {
    const pkg = readRepoJson<PackageJsonScripts>('package.json');
    assert.strictEqual(pkg.scripts?.loc, 'node scripts/count-sloc.mjs');
  });
});

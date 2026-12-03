import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  REPO_ROOT,
  SHA_PINNED_USES_REGEX,
  extractEmbeddedNodeScript,
  extractIndentedBlock,
  extractJobSteps,
  extractJobs,
  extractRunBlocks,
  extractUsesLines,
  hasMainBranchTarget,
  isBlankOrComment,
  leadingSpaces,
  readRepoJson,
  readRepoText,
  resolveRepoPath,
  splitLines,
} from '../helpers/workflow-yaml.ts';

describe('tests/helpers/workflow-yaml.ts', () => {
  it('resolves repo paths and reads package.json as text and JSON', () => {
    const pkgPath = resolveRepoPath('package.json');
    assert.strictEqual(pkgPath, path.resolve(REPO_ROOT, 'package.json'));

    const pkgText = readRepoText('package.json');
    assert.match(pkgText, /"name"\s*:\s*"eshop-trust-checker"/);

    const pkgJson = readRepoJson<{ name: string; scripts: Record<string, string> }>('package.json');
    assert.strictEqual(pkgJson.name, 'eshop-trust-checker');
    assert.strictEqual(typeof pkgJson.scripts.test, 'string');
  });

  it('validates 2-segment and 3-segment SHA-pinned actions and rejects unpinned refs', () => {
    const validSha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
    const validTwoSegment = `uses: actions/checkout@${validSha} # v7.0.1`;
    const validThreeSegment = `uses: github/codeql-action/init@${validSha} # v4.39.5`;

    assert.match(validTwoSegment, SHA_PINNED_USES_REGEX);
    assert.match(validThreeSegment, SHA_PINNED_USES_REGEX);

    const invalidRefs = [
      'uses: actions/checkout@v4',
      `uses: actions/checkout@${validSha.slice(0, 12)} # v7.0.1`,
      `uses: actions/checkout@${validSha}`,
      `uses: actions/checkout@${validSha} # v7`,
      `uses: actions/checkout@${validSha.toUpperCase()} # v7.0.1`,
    ];

    for (const ref of invalidRefs) {
      assert.doesNotMatch(ref, SHA_PINNED_USES_REGEX, `Expected ${ref} to be rejected`);
    }
  });

  it('extracts indented blocks for mappings, inline scalars, block scalars, and regex-special keys', () => {
    const yaml = [
      'permissions: {}',
      'on:',
      '  # comment inside block',
      '  push:',
      '    branches: [main]',
      'notes.v1:',
      '  text: |',
      '    line one',
      '    sibling_lookalike: value',
      '  after: true',
      'sibling:',
      '  keep_out: true',
    ].join('\n');
    const lines = splitLines(yaml);

    assert.deepStrictEqual(extractIndentedBlock(lines, 0, 'permissions'), ['permissions: {}']);

    const onBlock = extractIndentedBlock(lines, 0, 'on');
    assert.deepStrictEqual(onBlock, [
      'on:',
      '  # comment inside block',
      '  push:',
      '    branches: [main]',
    ]);

    const specialBlock = extractIndentedBlock(lines, 0, 'notes.v1');
    assert.deepStrictEqual(specialBlock, [
      'notes.v1:',
      '  text: |',
      '    line one',
      '    sibling_lookalike: value',
      '  after: true',
    ]);
    assert.deepStrictEqual(extractIndentedBlock(lines, 0, 'notesXv1'), []);
  });

  it('splits jobs and job steps accurately even when run block scalars contain list markers or fake keys', () => {
    const yaml = [
      'jobs:',
      '  first-job:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - name: First step',
      '        run: |',
      '          echo "hello"',
      '          - not a new step',
      '          fake-job:',
      '            nested: true',
      '      - name: Second step',
      '        run: npm test',
      '  second-job:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # v4.0.0',
    ].join('\n');

    const jobs = extractJobs(splitLines(yaml));
    assert.deepStrictEqual(Array.from(jobs.keys()), ['first-job', 'second-job']);

    const firstSteps = extractJobSteps(jobs.get('first-job') ?? []);
    assert.strictEqual(firstSteps.length, 2);
    assert.match(firstSteps[0].join('\n'), /- not a new step/);
    assert.match(firstSteps[1].join('\n'), /npm test/);

    const secondSteps = extractJobSteps(jobs.get('second-job') ?? []);
    assert.strictEqual(secondSteps.length, 1);
  });

  it('extracts uses lines while ignoring uses: text inside block scalars and comments', () => {
    const yaml = [
      '      # uses: fake/comment@v1',
      '      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # v4.0.0',
      '      - name: Run script',
      '        run: |',
      '          uses: fake/inside-run@v1',
      '          echo "done"',
      '      - name: Init CodeQL',
      '        uses: github/codeql-action/init@0123456789abcdef0123456789abcdef01234567 # v4.39.5',
    ].join('\n');

    const usesLines = extractUsesLines(splitLines(yaml));
    assert.deepStrictEqual(usesLines, [
      'uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # v4.0.0',
      'uses: github/codeql-action/init@0123456789abcdef0123456789abcdef01234567 # v4.39.5',
    ]);
  });

  it('captures single-line and multi-line run blocks with accurate 1-based line numbers', () => {
    const yaml = [
      '      - name: Lint',
      '        run: npm run lint',
      '      - name: Multi-line',
      '        run: |',
      '          echo "line 1"',
      '',
      '          echo "line 2"',
      '      - name: After',
      '        uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # v4.0.0',
    ].join('\n');
    const lines = splitLines(yaml);

    assert.strictEqual(leadingSpaces(lines[1]), 8);
    assert.strictEqual(isBlankOrComment('   # comment'), true);
    assert.strictEqual(isBlankOrComment('   '), true);
    assert.strictEqual(isBlankOrComment('   run: test'), false);

    const blocks = extractRunBlocks(lines);
    assert.strictEqual(blocks.length, 2);
    assert.deepStrictEqual(blocks[0], {
      lineNumber: 2,
      content: 'npm run lint',
    });
    assert.strictEqual(blocks[1].lineNumber, 4);
    assert.strictEqual(blocks[1].content, '          echo "line 1"\n\n          echo "line 2"');
  });

  it('detects main branch targets in block lists and inline arrays while rejecting other branches', () => {
    const blockList = splitLines(['  push:', '    branches:', '      - main'].join('\n'));
    const inlineArray = splitLines(['  pull_request:', '    branches: ["main"]'].join('\n'));
    const nonMain = splitLines(['  push:', '    branches:', '      - develop'].join('\n'));
    const noBranches = splitLines(['  workflow_dispatch:'].join('\n'));

    assert.strictEqual(hasMainBranchTarget(blockList), true);
    assert.strictEqual(hasMainBranchTarget(inlineArray), true);
    assert.strictEqual(hasMainBranchTarget(nonMain), false);
    assert.strictEqual(hasMainBranchTarget(noBranches), false);
  });

  it('extracts and dedents an embedded node heredoc script from an arbitrary jobId and stepId', () => {
    const workflow = [
      'jobs:',
      '  custom-job:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - name: Run embedded probe',
      '        id: check.v1',
      '        run: |',
      "          node --input-type=module <<'EOF'",
      '          const value = 42;',
      '          if (value > 0) {',
      '            console.log(value);',
      '          }',
      '          EOF',
    ].join('\n');

    const script = extractEmbeddedNodeScript(workflow, 'custom-job', 'check.v1');
    assert.strictEqual(
      script,
      ['const value = 42;', 'if (value > 0) {', '  console.log(value);', '}'].join('\n'),
    );
  });
});

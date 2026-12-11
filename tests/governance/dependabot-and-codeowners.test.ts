import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import {
  extractIndentedBlock,
  readRepoText,
  resolveRepoPath,
  splitLines,
} from '../helpers/workflow-yaml.ts';

const DEPENDABOT_PATH = '.github/dependabot.yml';
const CODEOWNERS_PATH = '.github/CODEOWNERS';
const RAW_EMAIL_PATTERN = /@[a-z0-9.-]+\.[a-z]{2,}/i;

function splitUpdateBlocks(lines: string[]): Map<string, string[]> {
  const updates = new Map<string, string[]>();
  let currentEcosystem: string | null = null;
  let currentLines: string[] = [];

  for (const line of lines) {
    const match = /^  - package-ecosystem:\s*"([^"]+)"\s*$/.exec(line);
    if (match) {
      if (currentEcosystem !== null) {
        updates.set(currentEcosystem, currentLines);
      }
      currentEcosystem = match[1];
      currentLines = [line];
      continue;
    }

    if (currentEcosystem !== null) {
      currentLines.push(line);
    }
  }

  if (currentEcosystem !== null) {
    updates.set(currentEcosystem, currentLines);
  }

  return updates;
}

describe('.github/dependabot.yml contract', () => {
  it('uses spaces without tabs, version: 2, weekly grouped npm and github-actions updates, chore+scope commits, and no target-branch', () => {
    assert.strictEqual(
      existsSync(resolveRepoPath(DEPENDABOT_PATH)),
      true,
      `Expected ${DEPENDABOT_PATH} to exist`,
    );

    const text = readRepoText(DEPENDABOT_PATH);
    const lines = splitLines(text);

    assert.strictEqual(text.includes('\t'), false, 'dependabot.yml must not contain tabs');
    assert.ok(
      lines.some((line) => /^version:\s*2\s*$/.test(line)),
      'dependabot.yml must set version: 2',
    );
    assert.strictEqual(
      /^\s*target-branch:/m.test(text),
      false,
      'dependabot.yml must not set target-branch (disables security-updates groups)',
    );

    const updates = splitUpdateBlocks(lines);
    assert.deepStrictEqual(
      Array.from(updates.keys()),
      ['npm', 'github-actions'],
      'dependabot.yml must configure exact two ecosystems: npm and github-actions',
    );

    for (const ecosystem of ['npm', 'github-actions'] as const) {
      const block = updates.get(ecosystem);
      assert.ok(block, `Expected ${ecosystem} update block`);

      assert.ok(
        block.some((line) => /^    directory:\s*"\/"\s*$/.test(line)),
        `${ecosystem} must target directory: "/"`,
      );
      assert.ok(
        block.some((line) => /^      interval:\s*"weekly"\s*$/.test(line)),
        `${ecosystem} must use schedule interval: "weekly"`,
      );
      assert.ok(
        block.some((line) => /^      time:\s*"03:00"\s*$/.test(line)),
        `${ecosystem} must run weekly updates at 03:00 UTC`,
      );
      assert.ok(
        block.some((line) => /^    open-pull-requests-limit:\s*5\s*$/.test(line)),
        `${ecosystem} must set open-pull-requests-limit: 5`,
      );

      const cooldownBlock = extractIndentedBlock(block, 4, 'cooldown');
      assert.ok(
        cooldownBlock.some((line) => /^      default-days:\s*7\s*$/.test(line)),
        `${ecosystem} cooldown must set default-days: 7`,
      );
      if (ecosystem === 'npm') {
        assert.ok(
          cooldownBlock.some((line) => /^      semver-minor-days:\s*7\s*$/.test(line)),
          'npm cooldown must set semver-minor-days: 7',
        );
        assert.ok(
          cooldownBlock.some((line) => /^      semver-patch-days:\s*3\s*$/.test(line)),
          'npm cooldown must set semver-patch-days: 3',
        );
      } else {
        assert.strictEqual(
          cooldownBlock.some((line) => /^\s+semver-(?:major|minor|patch)-days:/.test(line)),
          false,
          'github-actions cooldown must not use unsupported semver-*-days options',
        );
      }

      const commitMsgBlock = extractIndentedBlock(block, 4, 'commit-message');
      assert.ok(
        commitMsgBlock.some((line) => /^      prefix:\s*"chore"\s*$/.test(line)),
        `${ecosystem} commit-message must set prefix: "chore"`,
      );
      assert.ok(
        commitMsgBlock.some((line) => /^      include:\s*"scope"\s*$/.test(line)),
        `${ecosystem} commit-message must set include: "scope"`,
      );

      const groupsBlock = extractIndentedBlock(block, 4, 'groups');
      const groupsText = groupsBlock.join('\n');
      assert.ok(
        /^\s+applies-to:\s*security-updates\s*$/m.test(groupsText),
        `${ecosystem} groups must define applies-to: security-updates`,
      );
      assert.ok(
        /^\s+applies-to:\s*version-updates\s*$/m.test(groupsText),
        `${ecosystem} groups must define applies-to: version-updates`,
      );

      const groupNames = groupsBlock
        .map((line) => /^      ([a-z0-9-]+):\s*$/.exec(line)?.[1])
        .filter((name): name is string => Boolean(name));
      assert.strictEqual(
        groupNames.length,
        2,
        `${ecosystem} must define 2 groups (security-updates and version-updates)`,
      );

      for (const groupName of groupNames) {
        const groupLines = extractIndentedBlock(groupsBlock, 6, groupName);
        const groupBody = groupLines.join('\n');
        assert.ok(
          /^\s+-\s*"\*"\s*$/m.test(groupBody),
          `${ecosystem} group ${groupName} must match patterns: ["*"]`,
        );
        assert.ok(
          /^\s+-\s*"minor"\s*$/m.test(groupBody) && /^\s+-\s*"patch"\s*$/m.test(groupBody),
          `${ecosystem} group ${groupName} must include minor and patch update-types`,
        );
      }
    }
  });

  it('ignores npm semver-major version updates globally, guards @types/node Node 24 LTS and Issue #30 pinned stack, and keeps github-actions majors enabled', () => {
    const lines = splitLines(readRepoText(DEPENDABOT_PATH));
    const updates = splitUpdateBlocks(lines);
    const npmBlock = updates.get('npm');
    assert.ok(npmBlock, 'Expected npm update block');

    const actionsBlock = updates.get('github-actions');
    assert.ok(actionsBlock, 'Expected github-actions update block');
    assert.strictEqual(
      actionsBlock.some((line) => /version-update:semver-major/.test(line)),
      false,
      'github-actions must keep semver-major updates enabled so runner deprecations are caught',
    );

    const ignoreBlock = extractIndentedBlock(npmBlock, 4, 'ignore');
    assert.ok(ignoreBlock.length > 0, 'npm block must define ignore rules');

    // Parse ignore items into { dependencyName, versions[], updateTypes[] }
    const ignoreItems: Array<{
      dependencyName: string;
      versions: string[];
      updateTypes: string[];
    }> = [];
    let currentItem: { dependencyName: string; versions: string[]; updateTypes: string[] } | null =
      null;
    let currentField: 'versions' | 'updateTypes' | null = null;

    for (const line of ignoreBlock.slice(1)) {
      const depMatch = /^      - dependency-name:\s*"([^"]+)"\s*$/.exec(line);
      if (depMatch) {
        if (currentItem) {
          ignoreItems.push(currentItem);
        }
        currentItem = { dependencyName: depMatch[1], versions: [], updateTypes: [] };
        currentField = null;
        continue;
      }

      if (!currentItem) {
        continue;
      }

      if (/^        versions:\s*$/.test(line)) {
        currentField = 'versions';
      } else if (/^        update-types:\s*$/.test(line)) {
        currentField = 'updateTypes';
      } else {
        const listMatch = /^          -\s*"([^"]+)"\s*$/.exec(line);
        if (listMatch && currentField) {
          currentItem[currentField].push(listMatch[1]);
        }
      }
    }
    if (currentItem) {
      ignoreItems.push(currentItem);
    }

    assert.ok(
      ignoreItems.some(
        (item) =>
          item.dependencyName === '*' &&
          item.updateTypes.includes('version-update:semver-major') &&
          item.versions.length === 0,
      ),
      'npm ignore must suppress version-update:semver-major globally via dependency-name: "*"',
    );

    const expectedMajorGuards: Array<[string, string]> = [
      ['@types/node', '>= 25.0.0'],
      ['next', '>= 16.0.0'],
      ['eslint-config-next', '>= 16.0.0'],
      ['eslint', '>= 9.0.0'],
      ['react', '>= 19.0.0'],
      ['react-dom', '>= 19.0.0'],
      ['@types/react', '>= 19.0.0'],
      ['@types/react-dom', '>= 19.0.0'],
    ];

    for (const [dep, minBlockedVersion] of expectedMajorGuards) {
      const depItems = ignoreItems.filter((item) => item.dependencyName === dep);
      assert.ok(
        depItems.some(
          (item) => item.versions.includes(minBlockedVersion) && item.updateTypes.length === 0,
        ),
        `npm ignore must include a dedicated versions: ["${minBlockedVersion}"] rule for ${dep}`,
      );
      assert.ok(
        depItems.some(
          (item) =>
            item.updateTypes.includes('version-update:semver-major') && item.versions.length === 0,
        ),
        `npm ignore must include a dedicated update-types: ["version-update:semver-major"] rule for ${dep}`,
      );
    }
  });
});

describe('.github/CODEOWNERS contract', () => {
  it('exists, assigns * @tommardev, and contains zero raw email addresses', () => {
    assert.strictEqual(
      existsSync(resolveRepoPath(CODEOWNERS_PATH)),
      true,
      `Expected ${CODEOWNERS_PATH} to exist`,
    );

    const content = readRepoText(CODEOWNERS_PATH);
    assert.ok(
      /^\*\s+@tommardev\s*$/m.test(content),
      '.github/CODEOWNERS must map * @tommardev',
    );
    assert.strictEqual(
      RAW_EMAIL_PATTERN.test(content),
      false,
      '.github/CODEOWNERS must not expose raw email addresses',
    );
  });
});

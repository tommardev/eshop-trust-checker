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
      const trimmed = line.trim();
      if (trimmed !== '' && !trimmed.startsWith('#') && !/^\s/.test(line)) {
        updates.set(currentEcosystem, currentLines);
        currentEcosystem = null;
        currentLines = [];
        break;
      }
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
      const scheduleBlock = extractIndentedBlock(block, 4, 'schedule');
      assert.ok(
        scheduleBlock.some((line) => /^      interval:\s*"weekly"\s*$/.test(line)),
        `${ecosystem} must use schedule interval: "weekly"`,
      );
      assert.ok(
        scheduleBlock.some((line) => /^      day:\s*"monday"\s*$/.test(line)),
        `${ecosystem} must run weekly updates on monday`,
      );
      assert.ok(
        scheduleBlock.some((line) => /^      time:\s*"03:00"\s*$/.test(line)),
        `${ecosystem} must run weekly updates at 03:00 UTC`,
      );
      assert.ok(
        scheduleBlock.some((line) => /^      timezone:\s*"UTC"\s*$/.test(line)),
        `${ecosystem} must use schedule timezone: "UTC"`,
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
      assert.strictEqual(
        cooldownBlock.some((line) => /^\s+exclude:/.test(line)),
        false,
        `${ecosystem} cooldown must not silently bypass dependencies via exclude:`,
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
      extractIndentedBlock(actionsBlock, 4, 'ignore').length,
      0,
      'github-actions must not define ignore rules that suppress major runner updates',
    );
    assert.strictEqual(
      extractIndentedBlock(actionsBlock, 4, 'allow').length,
      0,
      'github-actions must not define allow rules that suppress major runner updates',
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
      } else if (/^        [a-z0-9-]+:\s*/i.test(line)) {
        currentField = null;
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

    const wildcardItems = ignoreItems.filter((item) => item.dependencyName === '*');
    assert.strictEqual(
      wildcardItems.length,
      1,
      'npm ignore must define exactly one dependency-name: "*" rule',
    );
    assert.deepStrictEqual(
      wildcardItems[0].updateTypes,
      ['version-update:semver-major'],
      'npm wildcard ignore must suppress only version-update:semver-major',
    );
    assert.deepStrictEqual(
      wildcardItems[0].versions,
      [],
      'npm wildcard ignore must not suppress specific versions',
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
          (item) =>
            item.versions.length === 1 &&
            item.versions[0] === minBlockedVersion &&
            item.updateTypes.length === 0,
        ),
        `npm ignore must include a dedicated versions: ["${minBlockedVersion}"] rule for ${dep}`,
      );
      assert.ok(
        depItems.some(
          (item) =>
            item.updateTypes.length === 1 &&
            item.updateTypes[0] === 'version-update:semver-major' &&
            item.versions.length === 0,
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

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { resolveRepoPath } from '../helpers/workflow-yaml.ts';

function readNormalized(relPath: string): string {
  return readFileSync(resolveRepoPath(relPath), 'utf8').replace(/\r\n/g, '\n');
}

function extractFrontmatter(content: string): string | null {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);
  return match ? match[1] : null;
}

interface SkillsConfig {
  entries?: Array<{ path?: string }>;
}

describe('custom commands, custom agents, workspace skill shims, and upstream manifest', () => {
  it('every .agents/commands/*.md file has YAML frontmatter with a description', () => {
    const commandsDir = resolveRepoPath('.agents/commands');
    const files = readdirSync(commandsDir).filter((file) => file.endsWith('.md')).sort();
    assert.ok(files.length > 0, 'Expected at least one command in .agents/commands/');

    for (const file of files) {
      const relPath = `.agents/commands/${file}`;
      const content = readNormalized(relPath);
      const frontmatter = extractFrontmatter(content);
      assert.ok(frontmatter, `${relPath} must begin with YAML frontmatter`);
      assert.match(
        frontmatter,
        /^description:\s*\S+/m,
        `${relPath} frontmatter must include a non-empty description`,
      );
    }
  });

  it('every .agents/agents/*.md file has YAML frontmatter with matching name and description', () => {
    const agentsDir = resolveRepoPath('.agents/agents');
    const files = readdirSync(agentsDir).filter((file) => file.endsWith('.md')).sort();
    assert.ok(files.length > 0, 'Expected at least one agent in .agents/agents/');

    for (const file of files) {
      const stem = path.basename(file, '.md');
      const relPath = `.agents/agents/${file}`;
      const content = readNormalized(relPath);
      const frontmatter = extractFrontmatter(content);
      assert.ok(frontmatter, `${relPath} must begin with YAML frontmatter`);
      assert.match(
        frontmatter,
        new RegExp(`^name:\\s*${stem}$`, 'm'),
        `${relPath} frontmatter name must match filename stem "${stem}"`,
      );
      assert.match(
        frontmatter,
        /^description:\s*\S+/m,
        `${relPath} frontmatter must include a non-empty description`,
      );
    }
  });

  it('every .gemini/skills/*/SKILL.md is a thin SSOT shim pointing to .agents/commands/<name>.md', () => {
    const skillsDir = resolveRepoPath('.gemini/skills');
    const skillDirs = readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    assert.ok(skillDirs.length > 0, 'Expected at least one skill directory in .gemini/skills/');

    for (const name of skillDirs) {
      const commandRelPath = `.agents/commands/${name}.md`;
      assert.strictEqual(
        existsSync(resolveRepoPath(commandRelPath)),
        true,
        `Expected matching SSOT command ${commandRelPath} for .gemini/skills/${name}/SKILL.md`,
      );

      const shimRelPath = `.gemini/skills/${name}/SKILL.md`;
      const content = readNormalized(shimRelPath);
      const frontmatter = extractFrontmatter(content);

      assert.ok(frontmatter, `${shimRelPath} must begin with YAML frontmatter`);
      assert.match(
        frontmatter,
        new RegExp(`^name:\\s*${name}$`, 'm'),
        `${shimRelPath} frontmatter name must equal "${name}"`,
      );
      assert.match(
        frontmatter,
        /^description:\s*\S+/m,
        `${shimRelPath} frontmatter must include a non-empty description`,
      );
      assert.ok(
        content.includes(commandRelPath),
        `${shimRelPath} must point to SSOT command ${commandRelPath}`,
      );

      const lineCount = content.split('\n').length;
      assert.ok(
        lineCount <= 35,
        `${shimRelPath} must remain a thin shim (<= 35 lines), got ${lineCount}`,
      );
    }
  });

  it('.agents/skills.json registers .gemini/skills for workspace skill discovery', () => {
    const configPath = resolveRepoPath('.agents/skills.json');
    assert.strictEqual(existsSync(configPath), true, 'Expected .agents/skills.json to exist');

    const parsed = JSON.parse(readNormalized('.agents/skills.json')) as SkillsConfig;
    assert.ok(Array.isArray(parsed.entries), '.agents/skills.json must contain an entries array');
    assert.ok(
      parsed.entries.some((entry) => entry.path === '.gemini/skills'),
      '.agents/skills.json must register .gemini/skills',
    );
  });

  it('triage-agent.md stays portable, harness-agnostic, and uses hybrid discover-first + reference rubric', () => {
    const content = readNormalized('.agents/agents/triage-agent.md');
    const frontmatter = extractFrontmatter(content);
    assert.ok(frontmatter, '.agents/agents/triage-agent.md must begin with YAML frontmatter');

    assert.strictEqual(
      /^hooks:/m.test(frontmatter),
      false,
      '.agents/agents/triage-agent.md must not include Claude-only hooks frontmatter',
    );

    for (const required of [
      'gh label list',
      'gh label create',
      'AGENTS.md',
      'Reference Taxonomy',
      'Fresh-repo bootstrap',
    ]) {
      assert.ok(
        content.includes(required),
        `.agents/agents/triage-agent.md must include "${required}"`,
      );
    }

    for (const forbidden of ['feature-request', 'phase-1-foundation']) {
      assert.strictEqual(
        content.includes(forbidden),
        false,
        `.agents/agents/triage-agent.md must remain repo-agnostic and not hardcode "${forbidden}"`,
      );
    }
  });

  it('docs-impact.md keeps vendor-neutral .agents/ paths and drops Archon monorepo paths', () => {
    const docsImpact = readNormalized('.agents/agents/docs-impact.md');
    for (const required of [
      'AGENTS.md',
      '.agents/agents/*.md',
      '.agents/commands/**/*.md',
      'CONTRIBUTING.md',
    ]) {
      assert.ok(
        docsImpact.includes(required),
        `.agents/agents/docs-impact.md must include "${required}"`,
      );
    }
    assert.strictEqual(
      docsImpact.includes('packages/docs-web/'),
      false,
      '.agents/agents/docs-impact.md must not reference Archon monorepo docs path',
    );
  });

  it('docs/agents/upstream-sync.md tracks every local agent and command and is linked from AGENTS.md', () => {
    const manifestRelPath = 'docs/agents/upstream-sync.md';
    assert.strictEqual(
      existsSync(resolveRepoPath(manifestRelPath)),
      true,
      `Expected ${manifestRelPath} to exist`,
    );

    const manifest = readNormalized(manifestRelPath);
    assert.ok(
      manifest.includes('https://github.com/coleam00/Archon'),
      `${manifestRelPath} must record upstream repository URL`,
    );

    const agentFiles = readdirSync(resolveRepoPath('.agents/agents')).filter((f) =>
      f.endsWith('.md'),
    );
    for (const file of agentFiles) {
      assert.ok(
        manifest.includes(`.agents/agents/${file}`),
        `${manifestRelPath} must track .agents/agents/${file}`,
      );
    }

    const commandFiles = readdirSync(resolveRepoPath('.agents/commands')).filter((f) =>
      f.endsWith('.md'),
    );
    for (const file of commandFiles) {
      assert.ok(
        manifest.includes(`.agents/commands/${file}`),
        `${manifestRelPath} must track .agents/commands/${file}`,
      );
    }

    const agentsMd = readNormalized('AGENTS.md');
    assert.ok(
      agentsMd.includes('docs/agents/upstream-sync.md'),
      'AGENTS.md must point to docs/agents/upstream-sync.md',
    );
    assert.ok(
      agentsMd.includes('.agents/skills.json'),
      'AGENTS.md must document .agents/skills.json',
    );
  });
});

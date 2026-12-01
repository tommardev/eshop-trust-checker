import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface SidecarAgentPermissions {
  workspace_uris?: string[];
  access_grants?: string[];
}

interface SidecarTemplate {
  builtin?: string;
  restart_policy?: string;
  args?: string[];
  description?: string;
  display_name?: string;
  agent_permissions?: SidecarAgentPermissions;
}

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const AUTOMATIONS_ROOT = path.resolve(REPO_ROOT, '.agents', 'automations');

const EXPECTED_AUTOMATION_FILES = [
  '.agents/automations/README.md',
  '.agents/automations/antigravity/sync-automations.ps1',
  '.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json',
  '.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json',
  '.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json',
] as const;

const STANDARD_PR_HEADINGS = [
  '## Summary',
  '## Linked Issue',
  '## What Changed',
  '## Validation',
  '## Reviewer Focus (Critical / High)',
  '## Manual Owner Actions',
  '## Follow-Up Issues',
] as const;

const TEMPLATE_FORBIDDEN_PATH_PATTERNS = [
  /(?<![A-Za-z])[A-Za-z]:[\\/]/,
  /\/Users\//,
  /\/home\//,
] as const;

const DOC_FORBIDDEN_PERSONAL_PATH_PATTERNS = [
  /[A-Za-z]:[\\/]+Users[\\/][A-Za-z0-9._-]+/i,
  /\/Users\/[A-Za-z0-9._-]+/,
  /\/home\/[A-Za-z0-9._-]+/,
  /(?<![A-Za-z])[A-Za-z]:[\\/](?!Users[\\/]<)/i,
] as const;

function resolveRepoPath(relativePath: string): string {
  return path.resolve(REPO_ROOT, relativePath);
}

function readRepoText(relativePath: string): string {
  return readFileSync(resolveRepoPath(relativePath), 'utf8');
}

function readTemplate(relativePath: string): SidecarTemplate {
  return JSON.parse(readRepoText(relativePath)) as SidecarTemplate;
}

function findTemplateFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findTemplateFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.template.json')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

describe('harness-agnostic automation templates and PR contract', () => {
  it('expected .agents/automations/ files exist', () => {
    for (const file of EXPECTED_AUTOMATION_FILES) {
      assert.strictEqual(
        existsSync(resolveRepoPath(file)),
        true,
        `Expected automation asset ${file} to exist`,
      );
    }
  });

  it('every .agents/automations/**/*.template.json parses as valid JSON and follows Antigravity schedule schema', () => {
    const templateFiles = findTemplateFiles(AUTOMATIONS_ROOT);
    assert.ok(
      templateFiles.length >= 3,
      `Expected at least 3 template files under .agents/automations/, found ${templateFiles.length}`,
    );

    for (const filePath of templateFiles) {
      const relPath = path.relative(REPO_ROOT, filePath);
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as SidecarTemplate;

      assert.strictEqual(parsed.builtin, 'schedule', `${relPath} must have builtin === "schedule"`);
      assert.strictEqual(
        parsed.restart_policy,
        'always',
        `${relPath} must have restart_policy === "always"`,
      );
      assert.ok(
        typeof parsed.display_name === 'string' && parsed.display_name.trim().length > 0,
        `${relPath} must have a non-empty display_name`,
      );
      assert.ok(
        typeof parsed.description === 'string' && parsed.description.trim().length > 0,
        `${relPath} must have a non-empty description`,
      );

      assert.ok(Array.isArray(parsed.args), `${relPath} must define args array`);
      assert.strictEqual(parsed.args.length, 7, `${relPath} args must contain 7 elements`);
      assert.deepStrictEqual(
        parsed.args.slice(0, 6),
        ['${CRON}', '${LANGUAGE_SERVER_EXE}', 'agentapi', 'new-conversation', '--model=${MODEL}', '--'],
        `${relPath} args prefix must match Antigravity schedule invocation`,
      );
      assert.ok(
        typeof parsed.args[6] === 'string' && parsed.args[6].trim().length > 0,
        `${relPath} args[6] must be a non-empty prompt string`,
      );

      const workspaceUris = parsed.agent_permissions?.workspace_uris;
      assert.ok(
        Array.isArray(workspaceUris) && workspaceUris.includes('file:///${REPO_PATH}'),
        `${relPath} agent_permissions.workspace_uris must include "file:///\${REPO_PATH}"`,
      );

      const accessGrants = parsed.agent_permissions?.access_grants;
      assert.ok(
        Array.isArray(accessGrants) && accessGrants.length > 0,
        `${relPath} agent_permissions.access_grants must be a non-empty array`,
      );
    }
  });

  it('maintains strict sanitization hygiene with zero personal paths or projectId', () => {
    const templateFiles = findTemplateFiles(AUTOMATIONS_ROOT);
    assert.ok(templateFiles.length >= 3, 'Expected at least 3 templates to audit for sanitization');

    for (const filePath of templateFiles) {
      const relPath = path.relative(REPO_ROOT, filePath);
      const raw = readFileSync(filePath, 'utf8');

      for (const pattern of TEMPLATE_FORBIDDEN_PATH_PATTERNS) {
        assert.strictEqual(
          pattern.test(raw),
          false,
          `${relPath} must not contain hardcoded OS/personal path matching ${pattern}`,
        );
      }

      assert.strictEqual(
        /projectId/i.test(raw),
        false,
        `${relPath} must not contain any projectId value or reference`,
      );
    }

    const docAndScriptFiles = [
      '.agents/automations/README.md',
      '.agents/automations/antigravity/sync-automations.ps1',
    ] as const;

    for (const relPath of docAndScriptFiles) {
      const raw = readRepoText(relPath);
      for (const pattern of DOC_FORBIDDEN_PERSONAL_PATH_PATTERNS) {
        assert.strictEqual(
          pattern.test(raw),
          false,
          `${relPath} must not contain hardcoded personal username or local checkout path matching ${pattern}`,
        );
      }
    }
  });

  it('Sidecar 1 (github-issue-implementation-plan-generator) enforces 2-tier verification and offline testing', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json',
    );
    const prompt = template.args?.[6] ?? '';

    const requiredTokens = [
      'Agent-Runnable Verification',
      'External / Manual Owner Steps',
      'WhoisChecker',
      'SslChecker',
      'WebScraper',
      'fetch',
      'npx tsc --noEmit --incremental false',
      'npm run lint',
      'npm test',
      'npm run build',
    ] as const;

    for (const token of requiredTokens) {
      assert.ok(
        prompt.includes(token),
        `Sidecar 1 prompt must include "${token}"`,
      );
    }
  });

  it('Sidecar 2 (plan-ready-issue-implementer) opens Draft PRs with standardized PR body and least-privilege grants', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json',
    );
    const prompt = template.args?.[6] ?? '';
    const grants = template.agent_permissions?.access_grants ?? [];

    assert.ok(prompt.includes('gh pr create --draft'), 'Sidecar 2 prompt must open Draft PRs');

    for (const heading of STANDARD_PR_HEADINGS) {
      assert.ok(
        prompt.includes(heading),
        `Sidecar 2 prompt must specify PR body heading "${heading}"`,
      );
    }

    assert.ok(
      /do not run piv-review-changes/i.test(prompt),
      'Sidecar 2 prompt must explicitly avoid running piv-review-changes',
    );

    assert.ok(
      grants.some(
        (g) => g.includes('gh pr create --draft') && g.includes('(?:feat|fix)/issue-'),
      ),
      'Sidecar 2 access_grants must include a --draft + (?:feat|fix)/issue- regex grant for gh pr create',
    );
    assert.ok(
      grants.some((g) => g.includes('git push') && g.includes('(?:feat|fix)/issue-')),
      'Sidecar 2 access_grants must include a branch-scoped (?:feat|fix)/issue- regex grant for git push',
    );

    assert.strictEqual(
      grants.includes('command(gh pr create)'),
      false,
      'Sidecar 2 access_grants must not include bare command(gh pr create)',
    );
    assert.strictEqual(
      grants.includes('command(git push)'),
      false,
      'Sidecar 2 access_grants must not include bare command(git push)',
    );
  });

  it('Sidecar 3 (pr-review-and-fix) enforces Draft-PR review contract and strict least-privilege grant exclusions', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json',
    );
    const prompt = template.args?.[6] ?? '';
    const grants = template.agent_permissions?.access_grants ?? [];

    const requiredPromptTokens = [
      'isDraft',
      'implemented',
      'CONFLICTING',
      '<!-- sidecar-review-v1:',
      'gh pr checks',
      'worktrees/review-pr-',
      '.gh-review-body.md',
      'fix(review):',
      '@ts-ignore',
      '@ts-expect-error',
      'eslint-disable',
      'automation-failed',
      'gh pr comment',
      'gh pr ready',
    ] as const;

    for (const token of requiredPromptTokens) {
      assert.ok(
        prompt.includes(token),
        `Sidecar 3 prompt must include "${token}"`,
      );
    }

    assert.ok(
      /never\b[^.]*gh pr checkout/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid gh pr checkout',
    );
    assert.ok(
      /never\b[^.]*\.claude\/code-reviews\//i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid writing .claude/code-reviews/',
    );
    assert.ok(
      /never\b[^.]*gh pr review/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid gh pr review',
    );

    const forbiddenGrantSubstrings = [
      'gh pr merge',
      'gh pr review',
      'gh pr checkout',
      'gh issue create',
      'gh label create',
      'npm install',
    ] as const;

    for (const forbidden of forbiddenGrantSubstrings) {
      assert.strictEqual(
        grants.some((g) => g.includes(forbidden)),
        false,
        `Sidecar 3 access_grants must exclude "${forbidden}"`,
      );
    }

    const forbiddenExactGrants = [
      'command(git push)',
      'command(git -C)',
      'command(*)',
      'read_file(*)',
      'write_file(*)',
      'mcp(*)',
    ] as const;

    for (const exact of forbiddenExactGrants) {
      assert.strictEqual(
        grants.includes(exact),
        false,
        `Sidecar 3 access_grants must exclude bare/wildcard grant "${exact}"`,
      );
    }

    assert.ok(
      grants.some(
        (g) =>
          g.startsWith('command(regex:') &&
          g.includes('git push origin (?:feat|fix)/issue-'),
      ),
      'Sidecar 3 access_grants must include branch-scoped git push origin (?:feat|fix)/issue- regex grant',
    );
    assert.ok(
      grants.some(
        (g) =>
          g.startsWith('command(regex:') &&
          g.includes('git -C worktrees/review-pr-[0-9]+'),
      ),
      'Sidecar 3 access_grants must include worktrees/review-pr-[0-9]+-scoped git -C regex grants',
    );
    assert.ok(
      grants.some((g) => g.includes('gh pr comment')),
      'Sidecar 3 access_grants must include gh pr comment grant',
    );
    assert.ok(
      grants.some((g) => g.includes('gh pr ready')),
      'Sidecar 3 access_grants must include gh pr ready grant',
    );
  });

  it('enforces global grant safety across all automation templates', () => {
    const templateFiles = findTemplateFiles(AUTOMATIONS_ROOT);
    const forbiddenSubstrings = ['gh label create', 'gh pr merge'] as const;
    const forbiddenWildcards = [
      'command(*)',
      'read_file(*)',
      'write_file(*)',
      'mcp(*)',
    ] as const;

    for (const filePath of templateFiles) {
      const relPath = path.relative(REPO_ROOT, filePath);
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as SidecarTemplate;
      const grants = parsed.agent_permissions?.access_grants ?? [];

      for (const forbidden of forbiddenSubstrings) {
        assert.strictEqual(
          grants.some((g) => g.includes(forbidden)),
          false,
          `${relPath} must not grant "${forbidden}"`,
        );
      }

      for (const wildcard of forbiddenWildcards) {
        assert.strictEqual(
          grants.includes(wildcard),
          false,
          `${relPath} must not grant wildcard "${wildcard}"`,
        );
      }

      for (const grant of grants) {
        if (!grant.startsWith('command(regex:') || !grant.endsWith(')')) {
          continue;
        }
        const pattern = grant.slice('command(regex:'.length, -1);
        assert.strictEqual(
          /\[[^\]]* [^\]]*\]/.test(pattern),
          false,
          `${relPath} regex grant must not contain literal spaces inside character classes (use \\s / \\S): ${grant}`,
        );
        assert.strictEqual(
          /"[^"]* [^"]*"/.test(pattern),
          false,
          `${relPath} regex grant must not contain literal spaces inside quoted tokens (use \\s): ${grant}`,
        );
      }
    }
  });

  it('sync-automations.ps1 satisfies PowerShell 7 sync and backup static contract', () => {
    const script = readRepoText('.agents/automations/antigravity/sync-automations.ps1');

    const requiredTokens = [
      '#Requires -Version 7.0',
      '$TargetDir',
      '$ConfigPath',
      '$RepoPath',
      '$LanguageServerExe',
      '$Sidecar3Model',
      '$SkipEnableInConfig',
      'ConvertFrom-Json',
      'sidecars-backups',
      'projectId',
    ] as const;

    for (const token of requiredTokens) {
      assert.ok(
        script.includes(token),
        `sync-automations.ps1 must include "${token}"`,
      );
    }
  });

  it('.github/PULL_REQUEST_TEMPLATE.md aligns with the standardized evidence-first PR Body Contract', () => {
    const prTemplate = readRepoText('.github/PULL_REQUEST_TEMPLATE.md');

    for (const heading of STANDARD_PR_HEADINGS) {
      assert.ok(
        prTemplate.includes(heading),
        `.github/PULL_REQUEST_TEMPLATE.md must include heading "${heading}"`,
      );
    }

    assert.ok(
      prTemplate.includes('### Before Merge'),
      '.github/PULL_REQUEST_TEMPLATE.md must include "### Before Merge"',
    );
    assert.ok(
      prTemplate.includes('### After Merge'),
      '.github/PULL_REQUEST_TEMPLATE.md must include "### After Merge"',
    );
    assert.strictEqual(
      prTemplate.includes('- [ ]'),
      false,
      '.github/PULL_REQUEST_TEMPLATE.md must not contain static "- [ ]" checkboxes',
    );
  });
});

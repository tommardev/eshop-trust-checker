import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { REPO_ROOT, readRepoText, resolveRepoPath } from '../helpers/workflow-yaml.ts';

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

const AUTOMATIONS_ROOT = resolveRepoPath('.agents/automations');
const ANTIGRAVITY_ROOT = path.resolve(AUTOMATIONS_ROOT, 'antigravity');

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

function findFilesNamed(dir: string, targetFileName: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFilesNamed(fullPath, targetFileName));
    } else if (entry.isFile() && entry.name === targetFileName) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function tokenizeShellCommand(commandLine: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inDoubleQuotes = false;

  for (let i = 0; i < commandLine.length; i += 1) {
    const ch = commandLine[i];
    if (ch === '"') {
      inDoubleQuotes = !inDoubleQuotes;
      current += ch;
    } else if (/\s/.test(ch) && !inDoubleQuotes) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function matchesGrantBothSemantics(grant: string, commandLine: string): boolean {
  if (!grant.startsWith('command(') || !grant.endsWith(')')) {
    return false;
  }

  const inner = grant.slice('command('.length, -1);
  if (inner.startsWith('regex:')) {
    const pattern = inner.slice('regex:'.length);
    // Windows full-line regex semantics
    const fullLineRegex = new RegExp(`^(?:${pattern})$`);
    if (!fullLineRegex.test(commandLine)) {
      return false;
    }

    // POSIX token-prefix regex semantics (each whitespace-separated regex token matches the corresponding shell token)
    const patternTokens = pattern.split(' ');
    const cmdTokens = tokenizeShellCommand(commandLine);
    if (cmdTokens.length < patternTokens.length) {
      return false;
    }
    for (let i = 0; i < patternTokens.length; i += 1) {
      const tokenRegex = new RegExp(`^(?:${patternTokens[i]})$`);
      if (!tokenRegex.test(cmdTokens[i])) {
        return false;
      }
    }
    return true;
  }

  const prefixTokens = tokenizeShellCommand(inner);
  const cmdTokens = tokenizeShellCommand(commandLine);
  if (cmdTokens.length < prefixTokens.length) {
    return false;
  }
  return prefixTokens.every((token, idx) => cmdTokens[idx] === token);
}

function matchesAnyGrant(grants: string[], commandLine: string): boolean {
  return grants.some((grant) => matchesGrantBothSemantics(grant, commandLine));
}

describe('harness-agnostic automation templates and PR contract', () => {
  it('expected .agents/automations/ files exist and no stray sidecar.json exists under antigravity/', () => {
    for (const file of EXPECTED_AUTOMATION_FILES) {
      assert.strictEqual(
        existsSync(resolveRepoPath(file)),
        true,
        `Expected automation asset ${file} to exist`,
      );
    }

    const straySidecars = findFilesNamed(ANTIGRAVITY_ROOT, 'sidecar.json').map((filePath) =>
      path.relative(REPO_ROOT, filePath),
    );
    assert.deepStrictEqual(
      straySidecars,
      [],
      `Expected zero rendered sidecar.json files under .agents/automations/antigravity/, found: ${straySidecars.join(', ')}`,
    );
  });

  it('every .agents/automations/antigravity/**/*.template.json parses as valid JSON and follows Antigravity schedule schema', () => {
    const templateFiles = findTemplateFiles(ANTIGRAVITY_ROOT);
    assert.ok(
      templateFiles.length >= 3,
      `Expected at least 3 template files under .agents/automations/, found ${templateFiles.length}`,
    );

    for (const filePath of templateFiles) {
      const relPath = path.relative(REPO_ROOT, filePath);
      const raw = readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as SidecarTemplate;

      assert.strictEqual(
        raw.includes('${LANGUAGE_SERVER_EXE}'),
        false,
        `${relPath} must not contain legacy \${LANGUAGE_SERVER_EXE} placeholder`,
      );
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
      assert.strictEqual(parsed.args.length, 6, `${relPath} args must contain 6 elements`);
      assert.deepStrictEqual(
        parsed.args.slice(0, 5),
        ['${CRON}', 'agentapi', 'new-conversation', '--model=${MODEL}', '--'],
        `${relPath} args prefix must match Antigravity 2.41.1 schedule invocation`,
      );
      assert.ok(
        typeof parsed.args[5] === 'string' && parsed.args[5].trim().length > 0,
        `${relPath} args[5] must be a non-empty prompt string`,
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
    const templateFiles = findTemplateFiles(ANTIGRAVITY_ROOT);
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

  it('Sidecar 1 (github-issue-implementation-plan-generator) enforces 2-tier verification, dirty-tree stop, offline testing, and scoped grants', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json',
    );
    const prompt = template.args?.[5] ?? '';
    const grants = template.agent_permissions?.access_grants ?? [];

    const requiredTokens = [
      'without stopping for user input',
      'git symbolic-ref --short HEAD',
      'git status -s',
      'dirty',
      'git push origin main',
      'Agent-Runnable Verification',
      'External / Manual Owner Steps',
      'sync-automations.ps1',
      'After Merge',
      'docs/agents/testing.md',
      'npx tsc --noEmit --incremental false',
      'npm run lint',
      'npm test',
      'npm run build',
      '.agents/plans/.gh-commit-body.md',
      'git commit -F .agents/plans/.gh-commit-body.md',
      '.agents/commands/commit.md',
    ] as const;

    for (const token of requiredTokens) {
      assert.ok(
        prompt.includes(token),
        `Sidecar 1 prompt must include "${token}"`,
      );
    }

    assert.strictEqual(
      prompt.includes('WhoisChecker'),
      false,
      'Sidecar 1 prompt must point to docs/agents/testing.md instead of duplicating the offline mock class list',
    );

    assert.strictEqual(
      grants.includes('command(gh api)'),
      false,
      'Sidecar 1 access_grants must not include unused command(gh api)',
    );
    assert.strictEqual(
      grants.includes('command(git commit)'),
      false,
      'Sidecar 1 access_grants must not include bare command(git commit)',
    );
    assert.ok(
      grants.includes('command(regex:git commit -F \\.agents/plans/\\.gh-commit-body\\.md)'),
      'Sidecar 1 access_grants must include command(regex:git commit -F \\.agents/plans/\\.gh-commit-body\\.md)',
    );
    assert.strictEqual(
      grants.includes('command(git push)'),
      false,
      'Sidecar 1 access_grants must not include bare command(git push)',
    );
    assert.ok(
      grants.includes('command(regex:git push origin main)'),
      'Sidecar 1 access_grants must include command(regex:git push origin main)',
    );
  });

  it('Sidecar 2 (plan-ready-issue-implementer) opens Draft PRs with standardized PR body, failure cleanup, and least-privilege grants', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json',
    );
    const prompt = template.args?.[5] ?? '';
    const grants = template.agent_permissions?.access_grants ?? [];

    const requiredPromptTokens = [
      'without stopping for user input',
      'gh pr create --draft',
      '45s',
      'toolSummary',
      'On push or PR-creation failure',
      '.gh-fail-body.md',
      'dirty',
      'docs/agents/testing.md',
      '.agents/commands/commit.md',
      '.gh-commit-body.md',
      'commit -F .gh-commit-body.md',
      '.github/PULL_REQUEST_TEMPLATE.md',
      'Closes #<NUMBER>',
      '## Manual Owner Actions',
      '## AI Assistance Disclosure',
    ] as const;

    for (const token of requiredPromptTokens) {
      assert.ok(
        prompt.includes(token),
        `Sidecar 2 prompt must include "${token}"`,
      );
    }

    assert.strictEqual(
      prompt.includes('WhoisChecker'),
      false,
      'Sidecar 2 prompt must point to docs/agents/testing.md instead of duplicating the offline mock class list',
    );
    assert.strictEqual(
      prompt.includes('sync-automations.ps1'),
      false,
      'Sidecar 2 prompt must delegate After Merge sync-automations.ps1 guidance to .github/PULL_REQUEST_TEMPLATE.md',
    );

    assert.ok(
      /do not run piv-review-changes/i.test(prompt),
      'Sidecar 2 prompt must explicitly avoid running piv-review-changes',
    );

    assert.ok(
      grants.some(
        (g) =>
          g.includes('gh pr create --draft') &&
          g.includes('(?:feat|fix)/issue-') &&
          g.includes('worktrees/issue-[0-9]+-[A-Za-z0-9._-]+/\\.gh-pr-body\\.md'),
      ),
      'Sidecar 2 access_grants must include a --draft + branch-scoped + worktree .gh-pr-body.md regex grant for gh pr create',
    );
    assert.ok(
      grants.some((g) => g.includes('git push') && g.includes('(?:feat|fix)/issue-')),
      'Sidecar 2 access_grants must include a branch-scoped (?:feat|fix)/issue- regex grant for git push',
    );
    assert.ok(
      grants.some(
        (g) =>
          g.startsWith('command(regex:') &&
          g.includes('git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+'),
      ),
      'Sidecar 2 access_grants must include worktrees/issue-*-scoped git -C regex grants',
    );
    assert.ok(
      grants.some((g) =>
        g.includes('git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+ commit -F \\.gh-commit-body\\.md'),
      ),
      'Sidecar 2 access_grants must include worktree-scoped commit -F .gh-commit-body.md regex grant',
    );

    const forbiddenExactGrants = [
      'command(gh pr create)',
      'command(gh issue comment)',
      'command(git commit)',
      'command(git push)',
      'command(git -C)',
      'command(npm install)',
    ] as const;

    for (const forbidden of forbiddenExactGrants) {
      assert.strictEqual(
        grants.includes(forbidden),
        false,
        `Sidecar 2 access_grants must not include overly broad grant "${forbidden}"`,
      );
    }
  });

  it('Sidecar 3 (pr-review-and-fix) enforces Draft-PR review contract, Crash Guard, conflict fail-closed, and strict least-privilege grants', () => {
    const template = readTemplate(
      '.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json',
    );
    const prompt = template.args?.[5] ?? '';
    const grants = template.agent_permissions?.access_grants ?? [];

    const requiredPromptTokens = [
      'without stopping for user input',
      'isDraft',
      'implemented',
      'UNKNOWN',
      'CONFLICTING',
      '<!-- sidecar-review-v1:',
      'pass=1 outcome=',
      'outcome=ready',
      'outcome=fixed-ready',
      'outcome=blocked',
      'docs/REPO_AND_HOSTING_CONFIG.md',
      'gh pr checks',
      'smoke',
      'git fetch origin main',
      'Crash Guard',
      'log origin/main..HEAD --format=%s',
      'gh pr diff',
      'worktrees/review-pr-',
      '.gh-review-body.md',
      '.gh-commit-body.md',
      'commit -F .gh-commit-body.md',
      'fix(review):',
      'docs/agents/testing.md',
      '.agents/commands/commit.md',
      '45s',
      'rev-parse HEAD',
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

    assert.strictEqual(
      prompt.includes('WhoisChecker'),
      false,
      'Sidecar 3 prompt must point to docs/agents/testing.md instead of duplicating the offline mock class list',
    );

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
    assert.ok(
      /never\b[^.]*gh pr merge/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid gh pr merge',
    );
    assert.ok(
      /never\b[^.]*gh issue create/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid gh issue create',
    );
    assert.ok(
      /never\b[^.]*gh label create/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid gh label create',
    );
    assert.ok(
      /never\b[^.]*npm install/i.test(prompt),
      'Sidecar 3 prompt must explicitly forbid npm install',
    );

    const forbiddenGrantSubstrings = [
      'gh pr merge',
      'gh pr review',
      'gh pr checkout',
      'gh issue create',
      'gh issue comment',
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
      'command(git add)',
      'command(git commit)',
      'command(git checkout)',
      'command(git status)',
      'command(git pull)',
      'command(*)',
      'read_file(*)',
      'write_file(*)',
      'mcp(*)',
    ] as const;

    for (const exact of forbiddenExactGrants) {
      assert.strictEqual(
        grants.includes(exact),
        false,
        `Sidecar 3 access_grants must exclude bare/wildcard/root-git grant "${exact}"`,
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
      grants.some((g) =>
        g.includes('git -C worktrees/review-pr-[0-9]+ commit -F \\.gh-commit-body\\.md'),
      ),
      'Sidecar 3 access_grants must include worktrees/review-pr-[0-9]+-scoped commit -F .gh-commit-body.md regex grant',
    );
    assert.ok(
      grants.includes('mcp(exa/web_search_exa)') && grants.includes('mcp(exa/web_fetch_exa)'),
      'Sidecar 3 access_grants must include read-only Exa MCP grants',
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

  it('enforces global grant safety and regex hygiene across all automation templates', () => {
    const templateFiles = findTemplateFiles(ANTIGRAVITY_ROOT);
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
        assert.doesNotThrow(
          () => new RegExp(pattern),
          `${relPath} regex grant must compile cleanly with new RegExp(): ${grant}`,
        );
        assert.strictEqual(
          /\[[^\]]* [^\]]*\]/.test(pattern),
          false,
          `${relPath} regex grant must not contain literal spaces inside character classes (use \\s / \\S): ${grant}`,
        );
        assert.strictEqual(
          /\([^)]* [^)]*\)/.test(pattern),
          false,
          `${relPath} regex grant must not contain literal spaces inside parenthesized groups (use \\s): ${grant}`,
        );
        assert.strictEqual(
          /"[^"]* [^"]*"/.test(pattern),
          false,
          `${relPath} regex grant must not contain literal spaces inside quoted tokens (use \\s): ${grant}`,
        );
      }
    }
  });

  it('verifies concrete prompt commands match access_grants under both POSIX token-prefix and Windows full-line regex semantics and rejects forbidden mutations', () => {
    const sidecar1Grants =
      readTemplate(
        '.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json',
      ).agent_permissions?.access_grants ?? [];
    const sidecar2Grants =
      readTemplate(
        '.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json',
      ).agent_permissions?.access_grants ?? [];
    const sidecar3Grants =
      readTemplate(
        '.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json',
      ).agent_permissions?.access_grants ?? [];

    const sidecar1Allowed = [
      'gh pr list --state open --json number,title,url --limit 10',
      'gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url',
      'gh issue view 45 --json number,title,body,comments',
      'git symbolic-ref --short HEAD',
      'git status -s',
      'git checkout main',
      'git pull --ff-only',
      'git ls-files .agents/plans',
      'gh issue edit 45 --add-label "planning-in-progress"',
      'git add .agents/plans/issue-45-automations.md',
      'git commit -F .agents/plans/.gh-commit-body.md',
      'git push origin main',
      'gh issue edit 45 --remove-label "planning-in-progress" --add-label "automation-failed"',
      'gh issue edit 45 --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"',
      'gh issue comment 45 --body "Implementation plan committed to .agents/plans/issue-45-automations.md and issue marked plan-ready."',
    ] as const;

    const sidecar1Rejected = [
      'git commit -m "docs(plan): add implementation plan for issue #45"',
      'git commit -F .agents/plans/.gh-commit-body.md --no-verify',
      'git commit -F .env.local',
      'git push origin main --force',
      'git push origin feat/issue-45-automations',
      'gh api repos/tommardev/eshop-trust-checker/issues',
      'gh label create automation-failed',
      'gh pr merge 52 --squash',
    ] as const;

    for (const cmd of sidecar1Allowed) {
      assert.strictEqual(
        matchesAnyGrant(sidecar1Grants, cmd),
        true,
        `Sidecar 1 must allow prompt command: ${cmd}`,
      );
    }
    for (const cmd of sidecar1Rejected) {
      assert.strictEqual(
        matchesAnyGrant(sidecar1Grants, cmd),
        false,
        `Sidecar 1 must reject forbidden command: ${cmd}`,
      );
    }

    const sidecar2Allowed = [
      'gh pr list --state open --json number,title,url --limit 10',
      'gh issue list --state open --limit 100 --json number,title,url,createdAt,labels,body,comments',
      'gh issue edit 45 --remove-label "plan-ready" --add-label "in-progress"',
      'git symbolic-ref --short HEAD',
      'git status -s',
      'git checkout main',
      'git pull --ff-only',
      'git worktree prune',
      'git worktree add -B feat/issue-45-automations worktrees/issue-45-automations main',
      'git worktree add -B fix/issue-45-automations worktrees/issue-45-automations main',
      'npx tsc -p worktrees/issue-45-automations/tsconfig.json --noEmit --incremental false',
      'npm --prefix worktrees/issue-45-automations run lint',
      'npm --prefix worktrees/issue-45-automations test',
      'npm --prefix worktrees/issue-45-automations run build',
      'git -C worktrees/issue-45-automations status',
      'git -C worktrees/issue-45-automations status -s',
      'git -C worktrees/issue-45-automations diff',
      'git -C worktrees/issue-45-automations diff --stat',
      'git -C worktrees/issue-45-automations log',
      'git -C worktrees/issue-45-automations add -A',
      'git -C worktrees/issue-45-automations commit -F .gh-commit-body.md',
      'git push -u origin feat/issue-45-automations',
      'git push -u origin fix/issue-45-automations',
      'gh pr create --draft --base main --head feat/issue-45-automations --title "feat: harden sidecar templates" --body-file worktrees/issue-45-automations/.gh-pr-body.md',
      'gh pr create --draft --base main --head fix/issue-45-automations --title "fix: harden sidecar templates" --body-file worktrees/issue-45-automations/.gh-pr-body.md',
      'gh issue comment 45 --body "Working tree is dirty; aborting automated implementation."',
      'gh issue comment 45 --body-file worktrees/issue-45-automations/.gh-fail-body.md',
      'gh issue comment 45 --body-file worktrees/issue-45-automations/.gh-done-body.md',
      'git worktree remove --force worktrees/issue-45-automations',
    ] as const;

    const sidecar2Rejected = [
      'git -C worktrees/issue-45-automations commit -m "feat: harden sidecar templates"',
      'git -C worktrees/issue-45-automations commit -F .gh-commit-body.md --no-verify',
      'git -C worktrees/issue-45-automations commit -F .env.local',
      'git push origin main --force',
      'git push -u origin main',
      'gh pr create --base main --head feat/issue-45-test --title "feat: x" --body-file worktrees/issue-45-test/.gh-pr-body.md',
      'gh pr create --draft --base main --head feat/issue-45-test --title "feat: x" --body-file .env.local',
      'git -C worktrees/issue-45-x push origin main',
      'git -C worktrees/review-pr-52 status',
      'npm install lodash',
    ] as const;

    for (const cmd of sidecar2Allowed) {
      assert.strictEqual(
        matchesAnyGrant(sidecar2Grants, cmd),
        true,
        `Sidecar 2 must allow prompt command: ${cmd}`,
      );
    }
    for (const cmd of sidecar2Rejected) {
      assert.strictEqual(
        matchesAnyGrant(sidecar2Grants, cmd),
        false,
        `Sidecar 2 must reject forbidden command: ${cmd}`,
      );
    }

    const sidecar3Allowed = [
      'gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10',
      'gh issue list --state open --limit 100 --json number,title,labels,url',
      'git worktree list --porcelain',
      'gh pr view 52 --json comments,headRefOid,mergeable',
      'gh pr checks 52',
      'gh pr diff 52',
      'git fetch origin main',
      'git fetch origin feat/issue-45-harness-agnostic-automations',
      'git worktree prune',
      'git worktree add -B feat/issue-45-harness-agnostic-automations worktrees/review-pr-52 origin/feat/issue-45-harness-agnostic-automations',
      'git -C worktrees/review-pr-52 status',
      'git -C worktrees/review-pr-52 status -s',
      'git -C worktrees/review-pr-52 diff',
      'git -C worktrees/review-pr-52 diff origin/main...HEAD',
      'git -C worktrees/review-pr-52 log origin/main..HEAD --format=%s',
      'git -C worktrees/review-pr-52 rev-parse HEAD',
      'git -C worktrees/review-pr-52 add -A',
      'git -C worktrees/review-pr-52 commit -F .gh-commit-body.md',
      'npx tsc -p worktrees/review-pr-52/tsconfig.json --noEmit --incremental false',
      'npm --prefix worktrees/review-pr-52 run lint',
      'npm --prefix worktrees/review-pr-52 test',
      'npm --prefix worktrees/review-pr-52 run build',
      'git push origin feat/issue-45-harness-agnostic-automations',
      'git push origin fix/issue-45-bugfix',
      'gh pr comment 52 --body-file worktrees/review-pr-52/.gh-review-body.md',
      'gh pr ready 52',
      'gh issue edit 45 --add-label "automation-failed"',
      'git worktree remove --force worktrees/review-pr-52',
    ] as const;

    const sidecar3Rejected = [
      'git push origin main --force',
      'git push origin main',
      'git -C worktrees/review-pr-52 commit -m "feat: x"',
      'git -C worktrees/review-pr-52 commit -m "fix(review): bypass file"',
      'git -C worktrees/review-pr-52 commit -F .gh-commit-body.md --no-verify',
      'git -C worktrees/review-pr-52 commit -F .env.local',
      'git -C worktrees/review-pr-52 push origin main',
      'gh pr review 52 --approve',
      'gh pr merge 52 --squash',
      'gh pr checkout 52',
      'gh issue comment 45 --body "blocked"',
      'gh issue create --title "follow up"',
      'npm install lodash',
    ] as const;

    for (const cmd of sidecar3Allowed) {
      assert.strictEqual(
        matchesAnyGrant(sidecar3Grants, cmd),
        true,
        `Sidecar 3 must allow prompt command: ${cmd}`,
      );
    }
    for (const cmd of sidecar3Rejected) {
      assert.strictEqual(
        matchesAnyGrant(sidecar3Grants, cmd),
        false,
        `Sidecar 3 must reject forbidden command: ${cmd}`,
      );
    }
  });

  it('sync-automations.ps1 satisfies PowerShell 7 sync, path normalization, 3-placeholder expansion, and backup static contract', () => {
    const script = readRepoText('.agents/automations/antigravity/sync-automations.ps1');

    const requiredTokens = [
      '#Requires -Version 7.0',
      '$TargetDir',
      '$ConfigPath',
      '$RepoPath',
      '$Sidecar1Model',
      '$Sidecar2Model',
      '$Sidecar3Model',
      '$CronZone',
      '$SkipEnableInConfig',
      'ToLowerInvariant()',
      'GetUnresolvedProviderPathFromPSPath($TargetDir)',
      'ConvertFrom-Json',
      'sidecars-backups',
      'projectId',
      '$automations | ForEach-Object { $_.Id }',
      '${REPO_PATH}',
      '${MODEL}',
      '${CRON}',
      '\\$\\{(REPO_PATH|MODEL|CRON)\\}',
    ] as const;

    for (const token of requiredTokens) {
      assert.ok(
        script.includes(token),
        `sync-automations.ps1 must include "${token}"`,
      );
    }

    const forbiddenLegacyTokens = [
      'Resolve-LanguageServerExe',
      '$LanguageServerExe',
      'ANTIGRAVITY_LANGUAGE_SERVER_EXE',
      'LANGUAGE_SERVER_EXE',
    ] as const;

    for (const forbidden of forbiddenLegacyTokens) {
      assert.strictEqual(
        script.includes(forbidden),
        false,
        `sync-automations.ps1 must not include legacy token "${forbidden}"`,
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
    assert.ok(
      prTemplate.includes('.agents/automations/**'),
      '.github/PULL_REQUEST_TEMPLATE.md must document .agents/automations/** under ### After Merge',
    );
    assert.ok(
      prTemplate.includes('pwsh -File .agents/automations/antigravity/sync-automations.ps1'),
      '.github/PULL_REQUEST_TEMPLATE.md must document pwsh -File .agents/automations/antigravity/sync-automations.ps1 under ### After Merge',
    );
    assert.ok(
      prTemplate.includes('## Context (AI Layer & Docs)'),
      '.github/PULL_REQUEST_TEMPLATE.md must include "## Context (AI Layer & Docs)"',
    );
    assert.ok(
      /^Context:\s*$/m.test(prTemplate),
      '.github/PULL_REQUEST_TEMPLATE.md must include a standalone "Context:" line',
    );
    assert.ok(
      prTemplate.includes('## AI Assistance Disclosure'),
      '.github/PULL_REQUEST_TEMPLATE.md must include "## AI Assistance Disclosure"',
    );
    assert.ok(
      prTemplate.includes('Review & Verification:'),
      '.github/PULL_REQUEST_TEMPLATE.md must include a neutral "Review & Verification:" disclosure line',
    );
    assert.strictEqual(
      prTemplate.includes('Human-reviewed and verified via local and CI checks'),
      false,
      '.github/PULL_REQUEST_TEMPLATE.md must not pre-claim "Human-reviewed and verified via local and CI checks" before human review',
    );
    assert.ok(
      prTemplate.includes('Offline test mocks:'),
      '.github/PULL_REQUEST_TEMPLATE.md must include an offline test mocks evidence prompt',
    );
    assert.ok(
      prTemplate.includes('Preview URL:'),
      '.github/PULL_REQUEST_TEMPLATE.md must include a Preview URL evidence prompt',
    );
    assert.strictEqual(
      prTemplate.includes('- [ ]'),
      false,
      '.github/PULL_REQUEST_TEMPLATE.md must not contain static "- [ ]" checkboxes',
    );
  });

  it('all automation templates include flexible shared preamble, output style, command-line safety rule, harness-agnostic workflow steps, and zero legacy placeholder', () => {
    const templatePaths = [
      '.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json',
      '.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json',
      '.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json',
    ] as const;

    const sharedPreambleTokens = [
      'Preamble & Operating Rules:',
      'actively select the model or tier that fits instead of defaulting to inherit',
      'When reporting subagent work or when completing answers',
      'Output Style:',
      'CRITICAL COMMAND-LINE SAFETY RULE:',
    ] as const;

    const forbiddenSubagentPlumbingPatterns = [
      /\binvoke_subagent\b/,
      /\bTypeName:\s*"/,
      /\bWorkspace:\s*"/,
      /\bModel:\s*"(?:inherit|flash|flash_lite|pro)"/i,
    ] as const;

    for (const relPath of templatePaths) {
      const raw = readRepoText(relPath);
      const prompt = readTemplate(relPath).args?.[5] ?? '';
      for (const token of sharedPreambleTokens) {
        assert.ok(
          prompt.includes(token),
          `${relPath} prompt must include shared preamble token "${token}"`,
        );
      }
      for (const pattern of forbiddenSubagentPlumbingPatterns) {
        assert.strictEqual(
          pattern.test(prompt),
          false,
          `${relPath} must not hardcode harness subagent syntax or models (${pattern}); defer delegation and model choice to Preamble & Operating Rules`,
        );
      }
      assert.strictEqual(
        raw.includes('${LANGUAGE_SERVER_EXE}'),
        false,
        `${relPath} must not regress to legacy \${LANGUAGE_SERVER_EXE}`,
      );
    }
  });
});

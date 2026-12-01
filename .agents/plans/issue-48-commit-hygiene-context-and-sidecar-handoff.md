# Feature: Enforce Atomic Commit Message Quality, AI Context Sections, and Sidecar Commit-File Handoff (Issue #48)

The following plan is complete and self-contained for one-pass execution. Before implementing, validate every referenced file path and line range in the active worktree.

Pay special attention to:
- **Anti-self-lockout (CRITICAL):** Do **NOT** run `git config core.hooksPath .githooks`, `npm run hooks:install`, `npm run prepare`, or `pwsh -File .agents/automations/antigravity/sync-automations.ps1` against the live repository or `~/.gemini/config/` during autonomous PR execution. `core.hooksPath` is stored in shared `.git/config` across all worktrees; activating it before the human syncs live Sidecars 1–3 to `git commit -F` would block Sidecar 2 and Sidecar 3's own single-line `-m` commits on this PR.
- **Zero new npm dependencies:** Pure Node.js `>=22.18.0` built-ins only (`node:fs`, `node:path`, `node:url`, `node:child_process`, `node:os`). Never add `husky`, `commitlint`, or any external package.
- **Zero runtime application edits:** Do **not** modify `src/app/**`, `src/components/**`, non-test `src/lib/*.ts`, or `src/data/**`.
- **Zero collision with `#16` (Layer 3):** Do **not** modify `.github/PULL_REQUEST_TEMPLATE.md`, `.github/workflows/pr-hygiene.yml`, `.github/CODEOWNERS`, or `.github/dependabot.yml`.
- **Pre-1.0 Versioning & Commit Format:** Use a `chore:` Conventional Commit (no Pre-1.0 version bump; forbid `!`, `BREAKING CHANGE:`, and `Release-As:`) with a `Context:` section per `.agents/commands/commit.md`. Never manually edit `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.

---

## Feature Description

Establish Layers 1 and 2 of repository commit-message governance across both interactive coding agents and all three scheduled Antigravity automation sidecars:

1. **Layer 2 (Deterministic Local Enforcement):** Add a zero-dependency Node.js commit validator (`scripts/validate-commit-msg.mjs`), a worktree-safe POSIX Git hook (`.githooks/commit-msg`), safe opt-in/install scripts (`hooks:install` and CI-guarded `prepare`) in `package.json`, and an offline unit + CLI test suite (`src/lib/__tests__/commit-msg-validator.test.ts`).
2. **Layer 1 (Single-Source Agent Rules & Sidecar `-F` Handoff):** Align `.agents/commands/commit.md`, `.gemini/skills/commit/SKILL.md`, `.claude/references/conventions.md` (new, consumed by `piv-commit`), `AGENTS.md`, and `docs/AUTOMATION_WORKFLOW.md` on one commit standard (benchmark: `0bd9b96`), and migrate all three sanitized sidecar templates under `.agents/automations/antigravity/` from single-line `commit -m` to multi-line `git commit -F` using gitignored `.gh-commit-body.md` files, backed by updated contract tests in `src/lib/__tests__/automations-templates.test.ts`.

---

## User Story

As a solo maintainer running both interactive AI sessions and unattended autonomous sidecars on `eshop-trust-checker`
I want a single-source commit message standard enforced locally by a zero-dependency `commit-msg` hook and honored by all three sidecar templates via `git commit -F`
So that every commit explains WHY/WHAT, preserves bulleted `Context:` notes whenever AI rules or docs change, never triggers accidental Pre-1.0 SemVer bumps or duplicate `(#N)` changelog references, and provides a reusable validator module for CI Layer 3 (`#16`).

---

## Problem Statement

1. **Title-only and context-missing commits leak into history:** Recent automated and interactive commits (`ff528bc`, `d256191`) landed with single-line titles and zero body or `Context:` notes, while `99231eb` collapsed `Context:` into a single inline sentence instead of bulleted entries.
2. **Fragmented commit instructions across agent harnesses:**
   - `.agents/commands/commit.md` currently marks the commit body as `[Optional]` and shows no `git commit -F` handoff guidance.
   - `.gemini/skills/commit/SKILL.md` is missing `ci:`/`style:` tags and omits Pre-1.0 `release-please` safety rules.
   - `.agents/skills/piv-commit/SKILL.md` checks `.claude/references/conventions.md` (`## commit`) first; because that file does not exist, `piv-commit` falls back to generic single-line `<tag>: <atomic description>` commits without body or `Context:`.
   - `AGENTS.md` (`## Git / PRs`) lists only 6 of the 9 Conventional Commit tags and does not point to `.githooks/`.
3. **Sidecar templates force single-line `-m` commits:** All three templates under `.agents/automations/antigravity/` forbid multi-line shell arguments and currently grant/invoke `commit -m "..."`, preventing structured bodies and `Context:` bullets on automated plan, implementation, and review-fix commits.
4. **No deterministic local commit-message guard:** Without `scripts/validate-commit-msg.mjs` and `.githooks/commit-msg`, rules are advisory only and cannot be reused later by `.github/workflows/pr-hygiene.yml` in `#16`.

---

## Solution Statement

1. **Phase 1 (Layer 2 — Validator, Hook & Offline Tests):**
   - Implement `scripts/validate-commit-msg.mjs` (pure ESM, Node `>=22.18.0`, zero npm deps, JSDoc-typed for clean TypeScript strict checking) exporting `validateCommitMessage({ message, stagedFiles, allowReleaseDirective })` plus reusable parsing/formatting helpers and a CLI entrypoint supporting both `git diff --cached --name-only` and explicit `--staged-file` / `--staged-files-file` / `--no-git` flags (enabling clean reuse by `#16`'s CI workflow).
   - Create LF-only POSIX hook `.githooks/commit-msg` invoking `node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`.
   - Add `"hooks:install"` and a CI/missing-`.git`-safe `"prepare"` script to `package.json` (`scripts` only).
   - Add offline tests in `src/lib/__tests__/commit-msg-validator.test.ts` validating historical bad/good fixtures, edge cases, CLI exit codes/stderr output, hook format, and `package.json` script hygiene.
2. **Phase 2 (Layer 1 — Rules Sync & All 3 Sidecar `-F` Templates):**
   - Tighten `.agents/commands/commit.md` and mirror it into `.gemini/skills/commit/SKILL.md`.
   - Create `.claude/references/conventions.md` with `## commit` deferring to `.agents/commands/commit.md`.
   - Update `AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md` to document all 9 commit tags, required body + bulleted `Context:`, `.githooks/`, and the 3-sidecar `commit -F` workflow.
   - Update all 3 `sidecar.template.json` files under `.agents/automations/antigravity/` (prompts + least-privilege `access_grants`) to write `.gh-commit-body.md` (already gitignored by `.gitignore:36` `.gh-*-body.md`) and commit via `commit -F`, preserving Sidecar 3's `fix(review):` first-line prefix for the Step 3 Crash Guard.
   - Extend `src/lib/__tests__/automations-templates.test.ts` to assert all 3 templates use `commit -F` with `.gh-commit-body.md`, enforce tightened `-F` grants (rejecting `-m` and `--no-verify`), and preserve Sidecar 3's `fix(review):` prefix contract.
3. **Phase 3 (Validation & Ordered Post-Merge Owner Handoff):**
   - Run all 4 required offline validations (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) without touching local `core.hooksPath` or live `~/.gemini/config/`.
   - Carry the strict 2-step post-merge activation order (`sync-automations.ps1` FIRST, `npm run hooks:install` SECOND) into the PR's `## Manual Owner Actions` -> `### After Merge` section.

---

## Out of Scope / Non-Goals

- **Not included (`#16` Layer 3 boundary):** Creating `.github/workflows/pr-hygiene.yml` or modifying `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, or `.github/dependabot.yml` (owned by `#16`, which will reuse `scripts/validate-commit-msg.mjs`).
- **Not included (`#18` boundary):** Adding Prettier or formatting hooks.
- **Not included (`#43` boundary):** Moving repo tests from `src/lib/__tests__/` into `tests/` (`tests/` does not exist yet on `main`, and `package.json` `test` globs `src/**/*.test.ts`).
- **Not changing:** Runtime application code (`src/app/**`, `src/components/**`, non-test `src/lib/*.ts`, `src/data/**`), `.github/workflows/*.yml`, `package.json` `"version"`/`dependencies`/`devDependencies`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Not executed during PR automation:** Running `git config core.hooksPath .githooks`, `npm run hooks:install`, `npm run prepare`, or `sync-automations.ps1` against live `~/.gemini/config/`.

---

## Feature Metadata

- **Feature Type**: Chore / Governance / Tooling / Documentation / Offline Tests
- **Estimated Complexity**: Medium
- **Primary Systems Affected**: `scripts/validate-commit-msg.mjs`, `.githooks/commit-msg`, `package.json` (`scripts` only), `.agents/commands/commit.md`, `.gemini/skills/commit/SKILL.md`, `.claude/references/conventions.md`, `AGENTS.md`, `docs/AUTOMATION_WORKFLOW.md`, `.agents/automations/antigravity/*/sidecar.template.json` (all 3), `src/lib/__tests__/commit-msg-validator.test.ts`, `src/lib/__tests__/automations-templates.test.ts`
- **Dependencies**: None (`#45` is already merged in `main`; zero new npm dependencies; coordinates with `#16` and `#43`)

---

## Related Work

- **Implements**: [GitHub Issue #48](https://github.com/tommardev/eshop-trust-checker/issues/48)
- **Back-references**:
  - `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` — Bootstrapped `.agents/automations/antigravity/*/sidecar.template.json`, `sync-automations.ps1`, and `src/lib/__tests__/automations-templates.test.ts` that Phase 2 extends.
  - `.agents/plans/issue-33-pre-1-0-release-please-and-version-sync.md` — Established Pre-1.0 SemVer (`0.MINOR.PATCH`) rules and prohibition on `!`, `BREAKING CHANGE:`, and `Release-As:` unless human-approved.
- **Forward-references**:
  - Issue `#16` (Layer 3) — Will reuse `scripts/validate-commit-msg.mjs` in `.github/workflows/pr-hygiene.yml` and add `## Context (AI Layer & Docs)` to `.github/PULL_REQUEST_TEMPLATE.md`.
  - Issue `#43` — Will later relocate `src/lib/__tests__/commit-msg-validator.test.ts` and `src/lib/__tests__/automations-templates.test.ts` into `tests/governance/`.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ THESE FILES BEFORE IMPLEMENTING!)

- `package.json` (lines 12–21) — Node `>=22.18.0` engine and `scripts` block (`lint` only checks `src`, `test` globs `src/**/*.test.ts` and `src/**/*.spec.ts`).
- `tsconfig.json` (lines 1–29) — `"strict": true`, `"allowJs": true`, `"moduleResolution": "bundler"`, `"allowImportingTsExtensions": true`. JSDoc annotations in `scripts/validate-commit-msg.mjs` ensure clean strict typechecking when imported from `src/lib/__tests__/commit-msg-validator.test.ts`.
- `.gitignore` (lines 30–36) — Line 33 ignores `.claude/skills` (NOT `.claude/references/`); line 36 ignores `.gh-*-body.md` across all directories (so `.agents/plans/.gh-commit-body.md`, `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md`, and `worktrees/review-pr-<PR>/.gh-commit-body.md` are all gitignored).
- `.agents/commands/commit.md` (lines 31–92) — Current commit process, 9 tags, Pre-1.0 SemVer rules, currently `[Optional]` body (lines 63–65), and `### 4. Capture AI Context Changes` (lines 70–92).
- `.gemini/skills/commit/SKILL.md` (lines 32–85) — Outdated mirror missing `ci:`/`style:` tags, Pre-1.0 SemVer rules, required body, and `commit -F` handoff.
- `.agents/skills/piv-commit/SKILL.md` (lines 1–33, gitignored reference) — Line 12 explicitly reads `.claude/references/conventions.md` (`## commit`) when present.
- `AGENTS.md` (lines 22–32, 41–66, 83–102) — `## Commands`, `## Layout`, `## Boundaries`, and `## Git / PRs` (line 97 currently lists only 6 tags).
- `docs/AUTOMATION_WORKFLOW.md` (lines 112–118, 148–153, 185–205, 232–245) — Sidecars 1–3 commit commands, Crash Guard (`log origin/main..HEAD --format=%s`), Commit Context Reminder, and Access Grants summary.
- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (lines 11, 21, 36–38) — Sidecar 1 prompt Step (5), `write_file(${REPO_PATH}/.agents/plans)`, and `command(git commit)`.
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (lines 11, 21, 35–53) — Sidecar 2 Preamble/Step (6), `write_file(${REPO_PATH})`, and worktree `git -C ... commit -m` grant (line 41) + root `command(git commit)` (line 50).
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (lines 11, 21, 33–41) — Sidecar 3 Steps (3)–(5), `write_file(${REPO_PATH}/worktrees)`, and `git -C ... commit -m "fix(review):..."` grant (line 40).
- `src/lib/__tests__/automations-templates.test.ts` (lines 94–159, 273–776) — Dual POSIX token-prefix + Windows full-line regex grant matcher (`matchesGrantBothSemantics`), regex hygiene rules (no literal spaces inside `[...]`, `(...)`, or `"..."`), and Sidecars 1–3 prompt/grant allow+reject matrices.
- `src/lib/__tests__/governance.test.ts` (lines 1–46, 180–191) — Offline repo-contract test conventions (`REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`) and `package.json` metadata invariants that must stay untouched.

### New Files to Create

- `scripts/validate-commit-msg.mjs` — Pure Node.js (`>=22.18.0`) zero-dependency commit message validator module + CLI entrypoint.
- `.githooks/commit-msg` — LF-only POSIX shell `commit-msg` hook invoking `node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`.
- `.claude/references/conventions.md` — Project conventions reference with `## commit` section deferring to `.agents/commands/commit.md` so `piv-commit` enforces repo commit rules.
- `src/lib/__tests__/commit-msg-validator.test.ts` — Comprehensive 100% offline unit & CLI test suite covering `scripts/validate-commit-msg.mjs`, `.githooks/commit-msg`, `package.json` hook scripts, and Layer 1 docs alignment.

### Relevant Documentation (READ BEFORE IMPLEMENTING!)

- `docs/agents/conventions.md` (lines 43–48) — Pre-1.0 SemVer versioning rules (`0.MINOR.PATCH`, `release-please`).
- `docs/agents/planning.md` (lines 42–58) — Standardized PR Body Contract (`## Manual Owner Actions` -> `### After Merge`).
- `docs/agents/security.md` (lines 45–50) — Local Automation Configs & Human Air-Gap boundary (never overwrite `~/.gemini/config/`, zero permission self-escalation, sanitization hygiene).
- `docs/agents/testing.md` (lines 11–44) — Offline `node --test` requirements, test naming, and 4 validation commands.
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) — Header, optional scope, blank line separator, body, and footers specification.
- [Git Hooks — `commit-msg`](https://git-scm.com/docs/githooks#_commit_msg) — Single file-path argument `$1`, exit status behavior, and `core.hooksPath` worktree sharing.

### Patterns to Follow

**Dual-Semantics Regex Grants (`src/lib/__tests__/automations-templates.test.ts:120-159, 578-602`):**
Every `command(regex:...)` grant in `sidecar.template.json` is validated under BOTH:
1. Windows full-line regex: `new RegExp('^(?:' + pattern + ')$')`
2. POSIX token-prefix regex: each space-separated token in `pattern` matches the corresponding shell token.
Therefore, regex grants MUST NOT contain literal spaces inside `[...]`, `(...)`, or `"..."` (use `\s` / `\S`), and every command token must correspond 1:1 to a space-separated pattern token.

**Offline Contract Tests (`src/lib/__tests__/governance.test.ts:1-46`):**
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
```
All tests run offline under native `node --test` on Node `>=22.18.0` with explicit file extensions on relative imports (no `@/*` aliases in test imports of `scripts/`).

**Commit Message Benchmark (`0bd9b96`):**
```text
fix(ci): harden preview smoke triggers, commit status, and auth route

Address PR #42 fresh-eyes review findings before merge:
- Add Vercel-recommended repository_dispatch trigger alongside deployment_status.
- Scope x-vercel-protection-bypass strictly to this project's Vercel hosts.

Context:
- Updated docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md Iteration Log for Issue #15.
```

---

## IMPLEMENTATION PLAN

Phases run strictly in order so Layer 2 (validator, hook, and tests) is verified before Layer 1 (rules and sidecar templates) wires into it, followed by full offline validation and post-merge owner handoff notes.

### Phase 1: Layer 2 — Zero-Dependency Commit Validator, Hook & Offline Tests

**Tasks:**
- Create `scripts/validate-commit-msg.mjs` exporting `validateCommitMessage` and supporting helpers plus a Windows/POSIX-safe CLI entrypoint.
- Create LF-only `.githooks/commit-msg` calling `node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`.
- Add `"hooks:install"` and CI/no-`.git`-safe `"prepare"` scripts to `package.json` (`scripts` only).
- Create offline unit and CLI test suite `src/lib/__tests__/commit-msg-validator.test.ts` testing historical bad/good fixtures, all edge cases, CLI behavior in `os.tmpdir()`, `.githooks/commit-msg`, and `package.json` scripts.

### Phase 2: Layer 1 — Single-Source Agent Commit Rules & All 3 Sidecar `-F` Templates

**Depends on:** Phase 1 (validator contract and `.gh-commit-body.md` conventions established and tested)

**Tasks:**
- Tighten `.agents/commands/commit.md` (required body, `0bd9b96` benchmark, bulleted `Context:`, `git commit -F .gh-commit-body.md`).
- Sync `.gemini/skills/commit/SKILL.md` with `.agents/commands/commit.md`.
- Create `.claude/references/conventions.md` with `## commit` deferring to `.agents/commands/commit.md`.
- Update `AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md` with complete 9 tags, required body + `Context:`, `.githooks/`, and 3-sidecar `commit -F` handoff.
- Update all 3 `sidecar.template.json` files under `.agents/automations/antigravity/` (prompts + tightened `commit -F` grants; preserving Sidecar 3's `fix(review):` subject prefix).
- Extend `src/lib/__tests__/automations-templates.test.ts` to enforce `commit -F` with `.gh-commit-body.md`, reject `-m` and `--no-verify`, and verify Sidecar 3's `fix(review):` prefix contract.

### Phase 3: Validation & Post-Merge Handoff Verification

**Depends on:** Phase 1 and Phase 2

**Tasks:**
- Run full offline validation suite (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`).
- Run isolated CLI probes on `scripts/validate-commit-msg.mjs` in `os.tmpdir()` (verifying zero live `core.hooksPath` mutation).
- Verify git diff hygiene (zero runtime app edits, zero `#16` file edits, zero version/changelog edits, LF line endings on `.githooks/commit-msg`) and prepare the ordered **After Merge** steps for the PR's `## Manual Owner Actions` section.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently testable.

### 1. CREATE `scripts/validate-commit-msg.mjs`

- **IMPLEMENT**: Create a pure Node.js (`>=22.18.0`) ESM module with JSDoc type annotations (so TypeScript `--strict` with `allowJs: true` checks imports cleanly) exporting:
  - Constants:
    - `HEADER_REGEX = /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?: .{10,72}$/`
    - `HEADER_WITH_BANG_REGEX = /^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?!?: .{10,72}$/`
    - `SUBJECT_ISSUE_REF_REGEX = /\(\s*(?:(?:closes?|fix(?:es)?|resolves?)\s+)?#\d+\s*\)/i`
    - `HEADER_BANG_REGEX = /^[a-z]+(?:\([^)]+\))?!:/i`
    - `BREAKING_FOOTER_REGEX = /^\s*BREAKING[ -]CHANGE\s*:/mi`
    - `RELEASE_AS_FOOTER_REGEX = /^\s*Release-As\s*:/mi`
    - `AI_CONTEXT_PATH_PATTERNS = [/^AGENTS\.md$/, /^docs\//, /^\.agents\//]`
    - `MIN_BODY_NON_WHITESPACE_CHARS = 30`
  - Helper `stripGitCommentsAndDiff(rawMessage)`:
    - Normalizes `\r\n` and `\r` to `\n`.
    - Truncates from the Git verbose scissor line `/^# -+ >8 -+\s*$/m` onward if present.
    - Removes single-`#` Git comment lines (`/^#(?:\s|$)/`) while preserving Markdown subheadings (`## ...`).
    - Trims leading/trailing empty lines.
  - Helper `requiresContextSection(stagedFiles = [])`:
    - Normalizes backslashes to forward slashes (`f.replace(/\\/g, '/')`) and returns `true` if any file matches `AI_CONTEXT_PATH_PATTERNS`.
  - Helper `hasValidContextSection(bodyLines)`:
    - Finds a standalone heading line matching `/^Context:\s*$/`.
    - Scans forward from the next line, skipping blank lines; returns `true` iff the first non-blank line matches `/^\s*-\s+\S/` (a bullet with non-empty text).
    - Also detect inline `/^Context:\s+\S/` so error reporting tells the author explicitly to place `Context:` on its own line followed by `- ...` bullets (catching `99231eb`-style commits cleanly).
  - Pure exported function `validateCommitMessage({ message, stagedFiles = [], allowReleaseDirective = false })`:
    - Returns `{ ok: boolean, errors: string[], exempt: boolean }`.
    - Cleans message via `stripGitCommentsAndDiff(message ?? '')`.
    - Splits into `lines`; `header = (lines[0] ?? '').trimEnd()`.
    - If `!header`, returns `{ ok: false, errors: ['Commit message header is empty.'], exempt: false }`.
    - **Exemptions (checked first):** If `/^Merge\b/.test(header)` or `/^Revert\b/.test(header)` or `/^chore\(main\): release /.test(header)`, immediately returns `{ ok: true, errors: [], exempt: true }`.
    - **Pre-1.0 SemVer safety (when `!allowReleaseDirective`):**
      - If `HEADER_BANG_REGEX.test(header)`: push actionable error forbidding `!` in header unless `ALLOW_RELEASE_DIRECTIVE=1` is set by a human.
      - If `BREAKING_FOOTER_REGEX.test(bodyText)`: push actionable error forbidding `BREAKING CHANGE:` footer unless `ALLOW_RELEASE_DIRECTIVE=1` is set by a human.
      - If `RELEASE_AS_FOOTER_REGEX.test(bodyText)`: push actionable error forbidding `Release-As:` footer unless `ALLOW_RELEASE_DIRECTIVE=1` is set by a human.
    - **Header format:**
      - Choose `allowReleaseDirective ? HEADER_WITH_BANG_REGEX : HEADER_REGEX`.
      - If `!HEADER_BANG_REGEX.test(header)` (or `allowReleaseDirective`) and `!headerRegex.test(header)`, push error quoting the required Conventional Commits format (`^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?: .{10,72}$`).
      - Also verify the description after `: ` has at least 10 non-whitespace-trimmed characters (`desc.trim().length >= 10`) so whitespace-padded headers cannot sneak through.
    - **Subject hygiene:**
      - If `SUBJECT_ISSUE_REF_REGEX.test(header)`: push error rejecting `(#<N>)`, `(Closes #<N>)`, or `(Fixes #<N>)` in the subject line (move issue references to body/footer).
    - **Body sufficiency:**
      - Require blank line on `lines[1]` (`lines.length >= 2 && lines[1].trim() !== ''` -> push `"Missing blank line separating commit header and body."`).
      - Compute `bodyLines = lines.length >= 3 && lines[1].trim() === '' ? lines.slice(2) : []` and `bodyText = bodyLines.join('\n')`.
      - Compute `nonWhitespaceCount = bodyText.replace(/\s+/g, '').length`. If `nonWhitespaceCount < MIN_BODY_NON_WHITESPACE_CHARS`, push actionable error stating body requires at least 30 non-whitespace characters explaining WHY/WHAT (actual count included).
    - **Conditional `Context:` block:**
      - If `requiresContextSection(stagedFiles)` and `!hasValidContextSection(bodyLines)`: push actionable error listing the matched rule (`AGENTS.md`, `docs/`, or `.agents/`), noting inline `Context: ...` is invalid if detected, and requiring a standalone `Context:` line followed by at least one `- ...` bullet.
    - Return `{ ok: errors.length === 0, errors, exempt: false }`.
  - Helper `formatValidationErrors(errors, includeContextExample = false)`:
    - Produces a concise, actionable multi-line message showing every failed rule and a short valid `0bd9b96`-style example (including `Context:` bullet when relevant) plus a reminder to use `git commit -F .gh-commit-body.md`.
  - CLI entrypoint (`runCli(argv = process.argv.slice(2), env = process.env)`):
    - Parses positional `<commit-msg-file>` plus optional `--staged-file <path>` (repeatable), `--staged-files-file <path>`, and `--no-git`.
    - When no `--staged-file` / `--staged-files-file` / `--no-git` flag is provided, obtains staged files via `execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })` (using `execFileSync`, never shell string interpolation).
    - Reads `allowReleaseDirective = env.ALLOW_RELEASE_DIRECTIVE === '1'`.
    - On failure, prints `formatValidationErrors(...)` to `process.stderr` and returns exit code `1`; on pass, returns `0`.
  - Direct-execution guard (`isDirectExecution()`):
    - Compares `realpathSync` (with `path.resolve` fallback) of `process.argv[1]` and `fileURLToPath(import.meta.url)` case-insensitively on `process.platform === 'win32'` so Windows drive-letter casing differences (`d:\` vs `D:\`) never suppress CLI execution, while importing the module from tests never triggers `process.exit()`.
- **PATTERN**: Pure static-style Node ESM utilities with `node:` built-in imports only; clean JSDoc types for TypeScript compatibility.
- **IMPORTS**: `node:child_process` (`execFileSync`), `node:fs` (`readFileSync`, `realpathSync`), `node:path`, `node:url` (`fileURLToPath`).
- **GOTCHA**:
  1. Do NOT use `execSync` (shell interpolation risk); always use `execFileSync('git', ['diff', '--cached', '--name-only'], ...)`.
  2. Do NOT strip `## Heading` Markdown lines when stripping Git `# ` comments (`/^(?:#(?:\s|$))/`, not `/^#/`).
  3. Notice Sidecar 1's valid header `docs(plan): add implementation plan for issue #48` contains `#48` WITHOUT parentheses — `SUBJECT_ISSUE_REF_REGEX` must ONLY reject parenthesized forms `(#<N>)`, `(Closes #<N>)`, `(Fixes #<N>)`, `(Resolves #<N>)`!
  4. When `allowReleaseDirective === true`, allow optional `!` before `:` in header regex so `ALLOW_RELEASE_DIRECTIVE=1` actually unlocks `!` commits as specified in AC.
- **VALIDATE**: `node -e "import('./scripts/validate-commit-msg.mjs').then(m => { if (typeof m.validateCommitMessage !== 'function') process.exit(1); console.log('OK'); })"`
- **SATISFIES**: Phase 1 AC #1, AC #2

### 2. CREATE `.githooks/commit-msg`

- **IMPLEMENT**: Create POSIX shell hook `.githooks/commit-msg` with **LF (`\n`) line endings only**:
  ```sh
  #!/bin/sh
  set -e

  node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"
  ```
- **PATTERN**: Standard POSIX `#!/bin/sh` Git hook matching Issue #48 Phase 1 specification (`node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`), resolving cleanly in both the main repository and `worktrees/*` on Windows Git Bash, macOS, and Linux.
- **IMPORTS**: N/A (POSIX shell).
- **GOTCHA**:
  1. **MUST use LF (`\n`) line endings** — CRLF (`\r\n`) breaks `/bin/sh` on Linux/macOS with `bad interpreter`.
  2. **DO NOT run `git config core.hooksPath .githooks` or `npm run hooks:install`** during PR execution (anti-self-lockout!).
  3. Sidecar 2 does not hold a `git update-index` grant, so do not attempt `git update-index --chmod=+x` inside Sidecar 2 (documented in `OPEN QUESTIONS / ASSUMPTIONS` and Manual Owner Actions).
- **VALIDATE**: `node -e "const fs=require('node:fs'); const s=fs.readFileSync('.githooks/commit-msg','utf8'); if(!s.startsWith('#!/bin/sh\n')||s.includes('\r')||!s.includes('validate-commit-msg.mjs')) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 1 AC #3

### 3. UPDATE `package.json`

- **IMPLEMENT**: Add ONLY two entries to `"scripts"` in `package.json` (lines 15–21), leaving `"version"`, `"dependencies"`, `"devDependencies"`, `"overrides"`, and all metadata completely untouched:
  ```json
  "hooks:install": "git config core.hooksPath .githooks",
  "prepare": "node -e \"const fs=require('node:fs'),cp=require('node:child_process');if(process.env.CI==='true'||process.env.CI==='1'||!fs.existsSync('.git'))process.exit(0);cp.execFileSync('git',['config','core.hooksPath','.githooks'],{stdio:'inherit'});\""
  ```
- **PATTERN**: `package.json:15-21` existing script style (`npm run ...`, zero external packages).
- **IMPORTS**: Built-in `node:fs` and `node:child_process` inside inline Node command (cross-platform across Windows `cmd.exe`/PowerShell and Linux/macOS `sh`).
- **GOTCHA**:
  1. Never edit `"version"` (`"0.1.5"`), `dependencies`, `devDependencies`, or `package-lock.json`.
  2. Check both `CI === 'true'` (GitHub Actions) and `CI === '1'` (Vercel) plus `!fs.existsSync('.git')` (tarball/container builds without `.git`).
  3. Do **NOT** execute `npm run hooks:install` or `npm run prepare` against this repo during autonomous implementation (anti-self-lockout!). Test the `prepare` guard safely with `CI=true` or in `os.tmpdir()` without `.git`.
- **VALIDATE**: `node -e "const p=JSON.parse(require('node:fs').readFileSync('package.json','utf8')); if(p.scripts['hooks:install']!=='git config core.hooksPath .githooks'||!p.scripts.prepare||!p.scripts.prepare.includes('CI')||!p.scripts.prepare.includes('.git')) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 1 AC #4

### 4. CREATE `src/lib/__tests__/commit-msg-validator.test.ts`

- **IMPLEMENT**: Create 100% offline unit + CLI test suite (`node:test` + `node:assert/strict`) importing `validateCommitMessage`, `formatValidationErrors`, `requiresContextSection`, and `stripGitCommentsAndDiff` from `../../../scripts/validate-commit-msg.mjs`.
  - Include **zero** external network, DNS, TLS, or HTTP calls (no `WhoisChecker`, `SslChecker`, `WebScraper`, or `fetch`).
  - Cover all required test cases:
    1. **Historical bad commit fixtures (MUST FAIL with clear reasons):**
       - `ff528bc`: `docs(plan): add implementation plan for issue #44` with staged `[".agents/plans/issue-44-repo-hosting-config-inventory-and-doc-drifts.md"]` -> fails body sufficiency AND missing `Context:` section.
       - `99231eb`: exact verbatim multi-line message (header + prose paragraph + inline `Context: Added docs/REPO_AND_HOSTING_CONFIG.md; ...`) with staged `["AGENTS.md", "docs/REPO_AND_HOSTING_CONFIG.md"]` -> fails `Context:` bullet requirement (and flags inline `Context:`).
       - `d256191`: `fix(review): reference WhoisChecker and SslChecker normalizeOptions timeout constants` with staged `["docs/agents/conventions.md", "docs/agents/security.md"]` -> fails body sufficiency AND missing `Context:` section.
    2. **Historical good commit fixtures (MUST PASS):**
       - `0bd9b96`: exact verbatim benchmark commit (`fix(ci): harden preview smoke triggers, commit status, and auth route` + multi-bullet body + bulleted `Context:`) with staged `["docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md", ".github/workflows/preview-smoke.yml"]` -> passes.
       - `106d9e8` (pre-squash commit shape — see `OPEN QUESTIONS / ASSUMPTIONS`): `feat: add CodeQL workflow, live CI/CodeQL badges, and governance docs` + `106d9e8` Markdown `## Summary` body with non-AI-context staged files `[".github/workflows/codeql.yml", "README.md"]` -> passes (proving Markdown `##` headings are preserved and not stripped as Git `#` comments). Also assert that verbatim post-squash `106d9e8` (with GitHub-appended ` (#40)` and `.agents/plans/` + `docs/` staged) fails subject hygiene and `Context:`, confirming the local hook catches duplicate `(#N)` references before squash merge.
       - Additional verbatim `main` good commits with `Context:` bullets (`ee5f0bd` and `913b495`) -> pass unmodified.
       - `6a1074c`: verbatim `chore(main): release 0.1.4 (#41)` -> passes (`exempt: true`).
       - `07146e0`: verbatim `chore(main): release 0.1.5 (#46)` -> passes (`exempt: true`).
    3. **Edge cases:**
       - Exemptions: `Merge branch 'main' into feat/issue-48`, `Merge pull request #52 from tommardev/feat`, `Revert "feat: add foo"` -> pass (`exempt: true`).
       - All 9 valid Conventional Commit tags (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`, `perf`, `style`) with and without kebab-case scope -> pass.
       - Invalid tags (`build:`, `WIP:`, uppercase scope `feat(API):`, short description `<10` chars, long description `>72` chars, whitespace-padded description) -> fail.
       - Subject hygiene: `(#123)`, `(Closes #48)`, `(Fixes #48)`, `(resolves #9)` in subject -> fail; Sidecar 1's `docs(plan): add implementation plan for issue #48` (unparenthesized `issue #48` + body + `Context:` bullet) -> passes!
       - Pre-1.0 SemVer safety:
         - `feat!: breaking change`, `feat(api)!: breaking change`, `BREAKING CHANGE: ...` footer, `BREAKING-CHANGE: ...` footer, and `Release-As: 0.2.0` footer all **fail** when `allowReleaseDirective` is omitted/`false`.
         - All of the above **pass** when `allowReleaseDirective: true` (with valid body >=30 chars).
       - Body sufficiency: missing blank line (`header\nbody line`), body with 29 non-whitespace chars -> fail; body with 30 non-whitespace chars -> passes; CRLF (`\r\n`), Git comment lines (`# Please enter...`), and Git verbose scissor diff (`# ------------------------ >8 ------------------------\ndiff --git ...`) stripped cleanly so comments/diffs do not artificially pad body length.
       - Conditional `Context:` enforcement:
         - Triggered for `AGENTS.md`, `docs/agents/conventions.md`, `.agents/plans/issue-48.md`, and Windows backslash paths `docs\\AUTOMATION_WORKFLOW.md`.
         - Not triggered for `src/app/page.tsx` or `package.json`.
         - Fails when `Context:` has empty bullet (`-   `), non-bullet prose, or inline `Context: ...`.
         - Passes when `Context:` has one or more `- ...` bullets (including optional blank line before `- ...`).
    4. **CLI subprocess tests (isolated in `os.tmpdir()`, zero repo mutation):**
       - Creates temp directory via `mkdtempSync(path.join(os.tmpdir(), 'commit-msg-test-'))`, cleans up in `finally` with `rmSync(..., { recursive: true, force: true })`.
       - Runs `execFileSync('node', [validatorPath, msgPath, '--staged-files-file', filesPath])` (or `spawnSync` to capture `status`, `stdout`, `stderr`) for:
         - Valid message -> exit `0`.
         - Invalid message -> exit `1` with actionable stderr mentioning failed rules and example.
         - `Release-As: 0.2.0` without env -> exit `1`; with `ALLOW_RELEASE_DIRECTIVE: '1'` -> exit `0`.
    5. **Static contract tests for `.githooks/commit-msg` and `package.json`:**
       - `.githooks/commit-msg` exists, starts with `#!/bin/sh\n`, contains zero `\r` characters (LF-only), and invokes `node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`.
       - `package.json` contains `"hooks:install": "git config core.hooksPath .githooks"` and a `"prepare"` script that exits 0 cleanly when invoked with `CI=true` or in a temp directory without `.git` (tested safely via `spawnSync('node', ['-e', ...])` in `os.tmpdir()`, NEVER mutating repo `.git/config`!).
- **PATTERN**: Mirror `src/lib/__tests__/governance.test.ts:1-46` (`REPO_ROOT`, `node:test`, `node:assert/strict`).
- **IMPORTS**: `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, `node:os`, `node:path`, `node:url`, `../../../scripts/validate-commit-msg.mjs`.
- **GOTCHA**:
  - Place in `src/lib/__tests__/commit-msg-validator.test.ts` (NOT `tests/governance/...`) because `#43` has not merged yet and `package.json` `test` script only globs `src/**/*.test.ts` and `src/**/*.spec.ts`.
  - Verify `npx tsc --noEmit --incremental false` passes cleanly on the `.mjs` import under `"strict": true`!
- **VALIDATE**: `node --test "src/lib/__tests__/commit-msg-validator.test.ts"`
- **SATISFIES**: Phase 1 AC #5

### 5. UPDATE `.agents/commands/commit.md`

- **IMPLEMENT**: Tighten `.agents/commands/commit.md` (lines 31–92):
  - Keep all 9 tags (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`, `perf:`, `style:`) and Pre-1.0 SemVer rules (`L45–49`).
  - Document exact header rules: optional lowercase kebab scope, 10–72 char description, no `(#<N>)` / `(Closes #<N>)` / `(Fixes #<N>)` in the subject line.
  - Replace `[Optional body ...]` (`L63–65`) with a **required** blank line + concise WHY/WHAT body (minimum 30 non-whitespace characters; concise bullets encouraged for multi-file diffs).
  - Add a `0bd9b96`-style concise bulleted benchmark example under `### 3. Create Commit` showing header, why/what bullets, and bulleted `Context:`.
  - Instruct agents to write multi-line commit messages to a gitignored file (`.gh-commit-body.md`, covered by `.gitignore` `.gh-*-body.md`) and commit with `git commit -F .gh-commit-body.md` — **never** single-line `-m` with stripped newlines, and **never** `--no-verify`.
  - Under `### 4. Capture AI Context Changes`: explicitly mandate a standalone `Context:` heading line followed by at least one `- ...` bullet line whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/` (including `.agents/automations/`, `.agents/plans/`, `.agents/commands/`, `.agents/rules/`, `.agents/skills/`), noting inline `Context: ...` prose is rejected by `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`).
- **PATTERN**: Preserve Markdown structure and concise bullet style of `.agents/commands/commit.md:1-92`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Ensure no `[Optional body` string remains anywhere in `.agents/commands/commit.md`.
- **VALIDATE**: `node -e "const s=require('node:fs').readFileSync('.agents/commands/commit.md','utf8'); if(s.includes('[Optional body')||!s.includes('git commit -F')||!s.includes('validate-commit-msg.mjs')||!s.includes('Context:\n-')) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 2 AC #1

### 6. UPDATE `.gemini/skills/commit/SKILL.md`

- **IMPLEMENT**: Synchronize `.gemini/skills/commit/SKILL.md` (lines 32–85) with `.agents/commands/commit.md`:
  - Keep YAML frontmatter (`name: commit`, `description: Create an atomic commit for current changes`).
  - Add missing `ci:` and `style:` tags to the Conventional Commit list (all 9 tags matching `.agents/commands/commit.md`).
  - Add the **Pre-1.0 SemVer Impact (`release-please`)** rules (`feat:`/`fix:` = patch; other 7 tags = no bump; forbid `!`, `BREAKING CHANGE:`, `Release-As:` unless `ALLOW_RELEASE_DIRECTIVE=1` set by human; never manually bump versions or edit `CHANGELOG.md`).
  - Replace `[Optional body ...]` with required blank line + WHY/WHAT body (>=30 non-whitespace chars), `0bd9b96`-style bulleted benchmark example, `git commit -F .gh-commit-body.md` instruction (never single-line `-m` or `--no-verify`), and mandatory standalone `Context:` + `- ...` bullet(s) for `AGENTS.md`, `docs/`, and `.agents/`.
- **PATTERN**: Mirror `.agents/commands/commit.md` while keeping the `name: commit` skill frontmatter of `.gemini/skills/commit/SKILL.md:1-4`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Do not drop `name: commit` from the frontmatter.
- **VALIDATE**: `node -e "const s=require('node:fs').readFileSync('.gemini/skills/commit/SKILL.md','utf8'); const req=['name: commit','ci:','style:','Pre-1.0','git commit -F','Release-As:']; if(s.includes('[Optional body')||!req.every(k=>s.includes(k))) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 2 AC #2

### 7. CREATE `.claude/references/conventions.md`

- **IMPLEMENT**: Create `.claude/references/conventions.md` (note `.claude/references/` is NOT gitignored; only `.claude/skills` and `.claude/settings.local.json` are in `.gitignore`):
  - Brief header pointing to `AGENTS.md`, `docs/agents/`, and `.agents/commands/commit.md` as the single source of truth.
  - `## commit` section (exact heading read by `.agents/skills/piv-commit/SKILL.md:12-14`) deferring directly to `.agents/commands/commit.md` and listing the enforceable checklist:
    - Exact 9 tags (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`, `perf`, `style`), optional lowercase kebab scope, 10–72 char description, no `(#<N>)`/`(Closes #<N>)`/`(Fixes #<N>)` in subject.
    - Pre-1.0 SemVer safety (forbid `!`, `BREAKING CHANGE:`, `Release-As:` unless `ALLOW_RELEASE_DIRECTIVE=1` explicitly set by human; never bump version/changelog files manually).
    - Required blank line + concise WHY/WHAT body (>=30 non-whitespace characters; bullets for multi-file diffs).
    - Required standalone `Context:` heading + `- ...` bullet(s) whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/` (not only `.claude/`!).
    - Always commit multi-line messages via `git commit -F .gh-commit-body.md` (gitignored via `.gh-*-body.md`); never pass `--no-verify`; validated by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`.
- **PATTERN**: Directly satisfies `.agents/skills/piv-commit/SKILL.md:12-14` (`## commit` heading).
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Keep the heading exact (`## commit`, lowercase `commit`) so `piv-commit` matches it verbatim. Do not invent a second style guide—explicitly defer to `.agents/commands/commit.md`.
- **VALIDATE**: `node -e "const s=require('node:fs').readFileSync('.claude/references/conventions.md','utf8'); const req=['## commit','.agents/commands/commit.md','git commit -F','Context:','validate-commit-msg.mjs']; if(!req.every(k=>s.includes(k))) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 2 AC #3

### 8. UPDATE `AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**:
  1. **`AGENTS.md`**:
     - Under `## Commands` (`L22–32`): add `- Install git hooks: \`npm run hooks:install\`` (keep lean, 1 line).
     - Under `## Layout` (`L43–65`): add `.githooks/` (`Local Git hooks (commit-msg)`) and `scripts/` (`Zero-dependency repo governance scripts`).
     - Under `## Git / PRs` (`L95–102`):
       - Update line 97 to list all 9 Conventional Commit tags matching `.agents/commands/commit.md`: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`, `perf:`, `style:`.
       - Update line 98 to state: follow `.agents/commands/commit.md` (required non-empty WHY/WHAT body >=30 chars, standalone `Context:` with `- ...` bullets whenever `AGENTS.md`, `docs/`, or `.agents/` change, multi-line commits via `git commit -F .gh-commit-body.md`, enforced locally by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`).
  2. **`docs/AUTOMATION_WORKFLOW.md`**:
     - Update Sidecar 1 Step 5 (`L113`): write structured plan commit message (header + summary + `Context:` bullet) to `.agents/plans/.gh-commit-body.md` (gitignored, inside existing `write_file(${REPO_PATH}/.agents/plans)` grant) and commit with `git commit -F .agents/plans/.gh-commit-body.md`.
     - Update Sidecar 2 Step 6 (`L149`): write structured commit message (header + concise why/what bullets + conditional `Context:` bullets) to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` and commit with `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md`.
     - Update Sidecar 3 Step 5 (`L204`): write structured fix commit message (keeping line 1 prefixed `fix(review): <sanitized summary>` so Step 3's Crash Guard `log origin/main..HEAD --format=%s` continues to match, plus finding/fix bullets + conditional `Context:` bullets) to `worktrees/review-pr-<PR>/.gh-commit-body.md` and commit with `git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md`.
     - Update `Commit Context Reminder` (`L238`) and `Access Grants & Windows Sandbox Notes` (`L242–243`) to note `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`), tightened `commit -F` regex grants across all 3 sidecars, and the required post-merge activation order (`sync-automations.ps1` FIRST, `npm run hooks:install` SECOND).
- **PATTERN**: Match existing concise density in `AGENTS.md:22-102` and `docs/AUTOMATION_WORKFLOW.md:112-245`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Keep `AGENTS.md` lean (anti-bloat). Do not remove any existing tokens checked by `src/lib/__tests__/automations-templates.test.ts` or break Mermaid diagram syntax in `docs/AUTOMATION_WORKFLOW.md`.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const a=fs.readFileSync('AGENTS.md','utf8'); const w=fs.readFileSync('docs/AUTOMATION_WORKFLOW.md','utf8'); if(!a.includes('style:')||!a.includes('.githooks/commit-msg')||!w.includes('.agents/plans/.gh-commit-body.md')||!w.includes('commit -F .gh-commit-body.md')) process.exit(1); console.log('OK');"`
- **SATISFIES**: Phase 2 AC #4

### 9. UPDATE All 3 Antigravity Sidecar Templates (`.agents/automations/antigravity/*/sidecar.template.json`)

- **IMPLEMENT**: Update all 3 sanitized templates to replace `commit -m` with structured `commit -F` using `.gh-commit-body.md`, preserving every existing safety rule, placeholder (`${CRON}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${REPO_PATH}`), and dual POSIX/Windows regex hygiene:
  1. **Sidecar 1 (`.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`):**
     - Prompt Step `(5)`: instruct writing a structured commit message via `write_file` to `${REPO_PATH}/.agents/plans/.gh-commit-body.md` (header `docs(plan): add implementation plan for issue #<number>`, blank line + concise plan summary >=30 non-whitespace chars, blank line + `Context:` with at least one `- ...` bullet), then running `'git add .agents/plans/issue-<number>-<kebab-slug>.md'` and `'git commit -F .agents/plans/.gh-commit-body.md'` as separate commands (sandbox first, `BypassSandbox: true` fallback on `.git` permission denial; NEVER `--no-verify`).
     - `access_grants`: keep `"write_file(${REPO_PATH}/.agents/plans)"` (already covers `.agents/plans/.gh-commit-body.md`); replace bare `"command(git commit)"` (`L37`) with `"command(regex:git commit -F \\.agents/plans/\\.gh-commit-body\\.md)"`.
  2. **Sidecar 2 (`.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`):**
     - Prompt Preamble (`L11`): update granted worktree git operations list from `commit -m` to `commit -F`, and add `.gh-commit-body.md` to the gitignored markdown handoff file list (`worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md, .gh-pr-body.md, .gh-fail-body.md, or .gh-done-body.md`).
     - Prompt Step `(6)`: instruct writing a structured commit message via `write_file` to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` (header `<type>: <sanitized summary>` using `feat`, `fix`, `ci`, `chore`, `docs`, `refactor`, `test`, `perf`, or `style`; 10–72 chars; omit `(#<NUMBER>)` and `(Closes #<NUMBER>)` from subject; forbid `!`/`BREAKING CHANGE:`/`Release-As:`; blank line + concise why/what bullets >=30 non-whitespace chars; blank line + `Context:` with `- ...` bullets whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/`), then running `'git -C worktrees/issue-<NUMBER>-<slug> add -A'` and `'git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md'` (sandbox first, `BypassSandbox: true` fallback; NEVER `--no-verify`).
     - `access_grants`: replace `L41` (`commit -m` regex) with `"command(regex:git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+ commit -F \\.gh-commit-body\\.md)"` and remove unused bare `"command(git commit)"` (`L50`) so Sidecar 2 cannot bypass worktree `-F` or pass `--no-verify`.
  3. **Sidecar 3 (`.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`):**
     - Prompt Step `(3)`: note `.gh-review-body.md` and `.gh-commit-body.md` (both gitignored via `.gh-*-body.md`).
     - Prompt Step `(4)`: preserve `'fix(review): <concise summary>'` requirement.
     - Prompt Step `(5)`: instruct writing a structured commit message via `write_file` to `worktrees/review-pr-<PR>/.gh-commit-body.md` (line 1 MUST start with `fix(review): <sanitized summary>` — 10–72 chars, no `(#<N>)` — so Step 3's Crash Guard `log origin/main..HEAD --format=%s` continues to work; blank line + concise finding/fix bullets >=30 non-whitespace chars; blank line + `Context:` with `- ...` bullets whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/`), then running `'git -C worktrees/review-pr-<PR> add -A'` and `'git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md'` (sandbox first, `BypassSandbox: true` fallback; NEVER `--no-verify`).
     - `access_grants`: replace `L40` (`commit -m "fix(review):..."` regex) with `"command(regex:git -C worktrees/review-pr-[0-9]+ commit -F \\.gh-commit-body\\.md)"`.
- **PATTERN**: Mirror existing JSON structure and token-clean `command(regex:...)` syntax in `.agents/automations/antigravity/*/sidecar.template.json` (zero spaces inside `[...]`, `(...)`, or `"..."`).
- **IMPORTS**: N/A (JSON).
- **GOTCHA**:
  1. Never leak personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`) or `projectId`.
  2. Never remove any required prompt token asserted in `src/lib/__tests__/automations-templates.test.ts` (such as `fix(review):`, `log origin/main..HEAD --format=%s`, `sync-automations.ps1`, `STANDARD_PR_HEADINGS`, etc.).
  3. In JSON strings, escape backslashes properly (`\\.gh-commit-body\\.md` in raw JSON parses to `\.gh-commit-body\.md` in the JS regex string).
  4. Never execute `sync-automations.ps1` against live `~/.gemini/config/`.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const paths=['.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json','.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json','.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json']; for(const p of paths){const j=JSON.parse(fs.readFileSync(p,'utf8')); const pr=j.args[6]; const g=j.agent_permissions.access_grants; if(!pr.includes('commit -F')||!pr.includes('.gh-commit-body.md')||!g.some(x=>x.includes('commit -F'))) process.exit(1);} console.log('OK');"`
- **SATISFIES**: Phase 2 AC #5

### 10. UPDATE `src/lib/__tests__/automations-templates.test.ts`

- **IMPLEMENT**: Extend `src/lib/__tests__/automations-templates.test.ts` (lines 273–776) to verify the `commit -F` contract across all 3 sidecars:
  - **Sidecar 1 test (`L273–321`):**
    - Add required prompt tokens: `'.agents/plans/.gh-commit-body.md'`, `'git commit -F .agents/plans/.gh-commit-body.md'`, `'Context:'`.
    - Assert `grants.includes('command(git commit)') === false` and `grants.includes('command(regex:git commit -F \\.agents/plans/\\.gh-commit-body\\.md)') === true`.
  - **Sidecar 2 test (`L323–402`):**
    - Add required prompt tokens: `'.gh-commit-body.md'`, `'commit -F .gh-commit-body.md'`, `'Context:'`.
    - Assert `grants.includes('command(git commit)') === false` and `grants.some(g => g.includes('git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+ commit -F \\.gh-commit-body\\.md'))`.
  - **Sidecar 3 test (`L404–545`):**
    - Add required prompt tokens: `'.gh-commit-body.md'`, `'commit -F .gh-commit-body.md'`, `'fix(review):'` (already present), `'Context:'`.
    - Assert `grants.some(g => g.includes('git -C worktrees/review-pr-[0-9]+ commit -F \\.gh-commit-body\\.md'))` and confirm Sidecar 3 still forbids bare `'command(git commit)'`.
  - **Concrete command allow/reject matrix (`L606–776`):**
    - Sidecar 1 allowed: replace `'git commit -m "docs(plan): add implementation plan for issue #45"'` (`L631`) with `'git commit -F .agents/plans/.gh-commit-body.md'`.
    - Sidecar 1 rejected: add `'git commit -m "docs(plan): add implementation plan for issue #45"'`, `'git commit -F .agents/plans/.gh-commit-body.md --no-verify'`, `'git commit -F .env.local'`.
    - Sidecar 2 allowed: replace `'git -C worktrees/issue-45-automations commit -m "feat: harden sidecar templates"'` (`L682`) with `'git -C worktrees/issue-45-automations commit -F .gh-commit-body.md'`.
    - Sidecar 2 rejected: add `'git -C worktrees/issue-45-automations commit -m "feat: harden sidecar templates"'`, `'git -C worktrees/issue-45-automations commit -F .gh-commit-body.md --no-verify'`, `'git -C worktrees/issue-45-automations commit -F .env.local'`.
    - Sidecar 3 allowed: replace `'git -C worktrees/review-pr-52 commit -m "fix(review): fail closed on merge conflict"'` (`L736`) with `'git -C worktrees/review-pr-52 commit -F .gh-commit-body.md'`.
    - Sidecar 3 rejected: keep `'git -C worktrees/review-pr-52 commit -m "feat: x"'` (`L752`), and add `'git -C worktrees/review-pr-52 commit -m "fix(review): bypass file"'`, `'git -C worktrees/review-pr-52 commit -F .gh-commit-body.md --no-verify'`, `'git -C worktrees/review-pr-52 commit -F .env.local'`.
- **PATTERN**: Follow exact assertion style in `src/lib/__tests__/automations-templates.test.ts:273-776`.
- **IMPORTS**: Existing imports unchanged (100% offline, zero network/DNS/TLS/HTTP calls).
- **GOTCHA**: Do not weaken or drop any existing assertion in `automations-templates.test.ts` (including sanitization, regex hygiene, `sync-automations.ps1`, and `.github/PULL_REQUEST_TEMPLATE.md` checks).
- **VALIDATE**: `node --test "src/lib/__tests__/automations-templates.test.ts"`
- **SATISFIES**: Phase 2 AC #6

---

## TESTING STRATEGY

### Offline Deterministic Policy (Mandatory)

- **All unit tests MUST run 100% deterministically offline in the sandbox.** No test may invoke live external network, DNS, TLS, or HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`, or GitHub API). Any checker/service tests in the repo continue mocking external I/O, and all new tests in `src/lib/__tests__/commit-msg-validator.test.ts` and `src/lib/__tests__/automations-templates.test.ts` operate exclusively on in-memory strings, repo files, and isolated `os.tmpdir()` scratch files.
- **Zero Git config side-effects:** Tests MUST NEVER execute `git config core.hooksPath` against the repository `.git/config`.

### Unit & Contract Tests

- `src/lib/__tests__/commit-msg-validator.test.ts`:
  - Direct unit tests of `validateCommitMessage()`, `stripGitCommentsAndDiff()`, `requiresContextSection()`, and `formatValidationErrors()`.
  - Subprocess CLI tests invoking `node scripts/validate-commit-msg.mjs <tmp-msg> --staged-files-file <tmp-files>` (and `--no-git`) inside `os.tmpdir()`.
  - Static assertions on `.githooks/commit-msg` (LF line endings, `#!/bin/sh`, `git rev-parse --show-toplevel` invocation), `package.json` (`hooks:install`, `prepare`), and Layer 1 rule docs (`.agents/commands/commit.md`, `.gemini/skills/commit/SKILL.md`, `.claude/references/conventions.md`, `AGENTS.md`).
- `src/lib/__tests__/automations-templates.test.ts`:
  - Existing 10 contract tests preserved + expanded for `commit -F` with `.gh-commit-body.md`, tightened regex grants, `--no-verify` rejection, and Sidecar 3's `fix(review):` subject prefix.

### Edge Cases Checklist

- Historical bad commits (`ff528bc`, `99231eb`, `d256191`) all fail with exact, actionable reasons.
- Historical good commits (`0bd9b96`, `106d9e8` pre-squash shape, `6a1074c`, `07146e0`, `ee5f0bd`, `913b495`) all pass; post-squash `106d9e8` with `(#40)` is explicitly verified as rejected pre-merge.
- `Merge ...`, `Revert ...`, and `chore(main): release ...` exemptions pass.
- Forbidden `!`, `BREAKING CHANGE:`, `BREAKING-CHANGE:`, `Release-As:` fail by default and pass with `allowReleaseDirective: true` / `ALLOW_RELEASE_DIRECTIVE=1`.
- Subject hygiene rejects `(#123)`, `(Closes #48)`, `(Fixes #48)` while allowing Sidecar 1's `docs(plan): add implementation plan for issue #48`.
- CRLF line endings, `# ` Git comment lines, and `# --- >8 ---` verbose diffs are stripped without dropping Markdown `## ` headings.
- Conditional `Context:` enforces standalone `Context:` + `- ...` bullet for `AGENTS.md`, `docs/*`, `.agents/*` (both `/` and `\`), rejects inline `Context: ...` and empty `-   `, and is not required for `src/app/*` commits.

---

## VALIDATION COMMANDS

Execute all four mandatory validation commands to confirm zero regressions:

```bash
npx tsc --noEmit --incremental false
npm run lint
npm test
npm run build
```

---

## 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification (Executed by Implementer / Reviewer in Worktree)

1. **Full 4-command validation suite** (targeting the active worktree):
   - `npx tsc --noEmit --incremental false` (must exit `0` — confirms JSDoc-typed `.mjs` import in `.ts` test compiles cleanly under `--strict`)
   - `npm run lint` (must exit `0`, 0 warnings/errors)
   - `npm test` (must exit `0`, 100% offline with zero external network/DNS/TLS/HTTP calls; includes both `commit-msg-validator.test.ts` and updated `automations-templates.test.ts`)
   - `npm run build` (must exit `0`)
2. **Safe CLI dry-run probes (no `core.hooksPath` mutation):**
   - Run `node scripts/validate-commit-msg.mjs <temp-valid-file> --no-git` -> verify exit `0`.
   - Run `node scripts/validate-commit-msg.mjs <temp-bad-file> --staged-file AGENTS.md` -> verify exit `1` and actionable stderr output.
   - Verify `git config --get core.hooksPath` was NOT modified during execution.
3. **Diff hygiene check:**
   - Confirm zero edits to `src/app/**`, `src/components/**`, non-test `src/lib/*.ts`, `src/data/**`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/workflows/**`, `package.json` `"version"`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
   - Confirm `.githooks/commit-msg` uses LF-only line endings (`\n`, no `\r`).
   - Confirm zero personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`) or `projectId` in `.agents/automations/**`.

### Tier 2: External / Manual Owner Steps (Carry Into PR `## Manual Owner Actions`)

#### Before Merge
- Review the `access_grants` diffs in all 3 `.agents/automations/antigravity/*/sidecar.template.json` files (human air-gap review) to confirm bare `command(git commit)` and `commit -m` grants were tightened to `commit -F` with `.gh-commit-body.md`.
- *(Optional for Linux/macOS contributors)* If desired in git index, mark `.githooks/commit-msg` executable (`100755`) via `git update-index --chmod=+x .githooks/commit-msg` before merging (Windows Git Bash runs `#!/bin/sh` hooks regardless of `100644`/`100755`, while Linux/macOS require `100755`).

#### After Merge (EXECUTE STRICTLY IN THIS EXACT ORDER!)
1. **FIRST — Sync live Antigravity sidecars to `git commit -F`:**
   ```powershell
   pwsh -File .agents/automations/antigravity/sync-automations.ps1
   ```
   Confirm all 3 rendered `~/.gemini/config/sidecars/*/sidecar.json` files use `commit -F` and `.gh-commit-body.md`.
2. **SECOND — Activate the local `commit-msg` Git hook:**
   ```powershell
   npm run hooks:install
   ```
   (Runs `git config core.hooksPath .githooks` — only activate AFTER Step 1 so live Sidecars 1–3 never deadlock on single-line `-m` commits.)

---

## ACCEPTANCE CRITERIA

- [ ] `scripts/validate-commit-msg.mjs` exists (pure Node.js `>=22.18.0`, zero new npm deps), exports `validateCommitMessage({ message, stagedFiles, allowReleaseDirective })`, enforces exemptions, header regex, subject hygiene, Pre-1.0 SemVer safety, body sufficiency (`>=30` non-whitespace chars), and conditional bulleted `Context:` for `AGENTS.md`/`docs/`/`.agents/`, and prints actionable errors + example on CLI exit `1`.
- [ ] `.githooks/commit-msg` exists (LF-only POSIX shell hook) invoking `node "$(git rev-parse --show-toplevel)/scripts/validate-commit-msg.mjs" "$1"`.
- [ ] `package.json` (`scripts` only) adds `"hooks:install": "git config core.hooksPath .githooks"` and a safe `"prepare"` script (no-op when `CI=true`/`CI=1` or `.git` is missing).
- [ ] `src/lib/__tests__/commit-msg-validator.test.ts` verifies historical bad fixtures (`ff528bc`, `99231eb`, `d256191`), historical good fixtures (`0bd9b96`, `106d9e8`, `6a1074c`, `07146e0`), all edge cases, CLI behavior, hook contract, and `package.json` scripts 100% offline.
- [ ] `.agents/commands/commit.md` mandates required body, includes a `0bd9b96`-style bulleted example, requires bulleted `Context:` for `AGENTS.md`/`docs/`/`.agents/`, and directs `git commit -F .gh-commit-body.md`.
- [ ] `.gemini/skills/commit/SKILL.md` is synced with `.agents/commands/commit.md` (including `ci:`/`style:`, Pre-1.0 SemVer rules, required body, `Context:` bullets, and `commit -F`).
- [ ] `.claude/references/conventions.md` exists with a `## commit` section deferring to `.agents/commands/commit.md` so `piv-commit` enforces repository rules.
- [ ] `AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md` document all 9 Conventional Commit tags, required body + `Context:`, `.githooks/`, and the 3-sidecar `commit -F` handoff.
- [ ] All 3 `.agents/automations/antigravity/*/sidecar.template.json` templates use `git commit -F` with `.gh-commit-body.md` (Sidecar 1: `.agents/plans/.gh-commit-body.md`; Sidecar 2: `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md`; Sidecar 3: `worktrees/review-pr-<PR>/.gh-commit-body.md` keeping line 1 prefixed with `fix(review): <sanitized summary>`).
- [ ] `src/lib/__tests__/automations-templates.test.ts` asserts all 3 sidecar templates use `commit -F` with `.gh-commit-body.md`, enforce tightened `-F` grants (rejecting `-m` and `--no-verify`), and preserve Sidecar 3's `fix(review):` subject prefix.
- [ ] All 4 validations pass (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) with zero live `core.hooksPath` or `~/.gemini/config/` mutation, and the PR's `## Manual Owner Actions` -> `### After Merge` lists `sync-automations.ps1` FIRST and `npm run hooks:install` SECOND.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 tasks (1–4) completed and validated offline
- [ ] Phase 2 tasks (5–10) completed and validated offline
- [ ] `npx tsc --noEmit --incremental false` passes (0 errors)
- [ ] `npm run lint` passes (0 warnings/errors)
- [ ] `npm test` passes (100% offline, increased test count, 0 skipped/deleted tests)
- [ ] `npm run build` passes
- [ ] Anti-self-lockout verified (`core.hooksPath` untouched, `sync-automations.ps1` not run against `~/.gemini/config/`)
- [ ] Zero edits to `#16` files, runtime app files, or version/changelog files
- [ ] PR `## Manual Owner Actions` -> `### After Merge` lists ordered `sync-automations.ps1` then `npm run hooks:install`

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Historical fixture `106d9e8` (`Assumed — verified from git log -1 106d9e8`):**
   - Inspecting `git log -1 --stat 106d9e8` shows `106d9e8` is a GitHub squash-merge commit on `main` whose subject ends with GitHub's auto-appended ` (#40)` (`feat: add CodeQL workflow, live CI/CodeQL badges, and governance docs (#40)`) and whose changed files include `.agents/plans/` and `docs/` without a `Context:` section (authored prior to `#16` adding `## Context` to `.github/PULL_REQUEST_TEMPLATE.md`).
   - Meanwhile, Issue #48 explicitly requires rejecting `(#<N>)` in the subject line AND requiring `Context:` when `.agents/` or `docs/` are staged.
   - **Assumption applied:** Never weaken the `(#<N>)` or `Context:` rules. Test `106d9e8`'s pre-squash author message (`feat: add CodeQL workflow, live CI/CodeQL badges, and governance docs` + full `106d9e8` Markdown `## Summary` body with non-AI-context files) as passing, include real verbatim `main` commits `ee5f0bd` and `913b495` (which pass 100% unmodified with `Context:` bullets on `AGENTS.md`/`docs/`), and explicitly assert that verbatim post-squash `106d9e8` (with `(#40)` and `docs/`/`.agents/`) is caught by the local hook so duplicate `(#N)` suffixes are prevented pre-merge.
2. **Test file location (`Assumed — verified against main`):**
   - Issue #43 (`tests/` migration) has not merged yet (`tests/` does not exist and `package.json` `test` script only globs `src/**/*.test.ts` and `src/**/*.spec.ts`). Therefore, the new test file MUST be created at `src/lib/__tests__/commit-msg-validator.test.ts` (matching Issue #48's fallback path).
3. **Executable file mode `100755` on `.githooks/commit-msg` on Windows (`Assumed — Sidecar 2 grant constraint`):**
   - Creating `.githooks/commit-msg` via `write_file` on Windows stages it as `100644`. Sidecar 2 intentionally does not hold a `git update-index` grant, and Windows Git Bash executes `#!/bin/sh` hooks regardless of the POSIX exec bit. Linux/macOS contributors require `100755`; this is noted under `### Before Merge` as an optional owner step (`git update-index --chmod=+x .githooks/commit-msg`).
4. **Tightening `commit` grants in Sidecars 1–3 (`Assumed — least-privilege alignment`):**
   - Replacing `command(git commit)` (Sidecar 1 & 2) and `commit -m` regex grants (Sidecar 2 & 3) with exact `-F` regex grants scoped strictly to `.gh-commit-body.md` enforces least-privilege security (blocking `--no-verify` and arbitrary file reads like `-F .env.local`) while staying 100% compatible with both POSIX token-prefix and Windows full-line regex matching in `automations-templates.test.ts`.
5. **CLI `--staged-file` / `--staged-files-file` / `--no-git` flags (`Assumed — forward compatibility with #16`):**
   - Adding optional CLI flags alongside the default `git diff --cached --name-only` lets Issue `#16`'s `.github/workflows/pr-hygiene.yml` invoke `scripts/validate-commit-msg.mjs` directly against PR commit messages without needing a staged Git index.

---

## NOTES (open canvas)

### Historical Commit Verification Matrix (Captured from `main`)

| Commit | Expected | Real Subject & Body Characteristics | Primary Triggered Rule(s) |
| :--- | :--- | :--- | :--- |
| `ff528bc` | **FAIL** | Title-only `docs(plan): add implementation plan for issue #44`, touched `.agents/plans/...` | Body `< 30` chars + missing bulleted `Context:` |
| `99231eb` | **FAIL** | Valid header + prose paragraph + inline `Context: Added docs/...` (no bullets), touched `AGENTS.md` + `docs/` | Inline `Context:` instead of standalone `Context:` + `- ...` bullet |
| `d256191` | **FAIL** | Title-only `fix(review): reference WhoisChecker and SslChecker normalizeOptions timeout constants`, touched `docs/agents/` | Body `< 30` chars + missing bulleted `Context:` |
| `0bd9b96` | **PASS** | Benchmark commit (`fix(ci): ...` + bulleted body + standalone `Context:` + `- ...` bullet), touched `docs/` | All rules satisfied |
| `ee5f0bd` | **PASS** | Verbatim `docs(agents): ...` + body + `Context:` bullets, touched `AGENTS.md` + `docs/` | All rules satisfied |
| `913b495` | **PASS** | Verbatim `ci(release): ...` + body + `Context:` bullet, touched `.github/workflows/` + `docs/` | All rules satisfied |
| `106d9e8` | **PASS (pre-squash)** | Pre-squash title (without GitHub's ` (#40)`) + rich `## Summary` Markdown body (non-AI files); post-squash verbatim caught on `(#40)` + `Context:` | Proves `## ` headings survive comment stripping & `(#N)` guard works |
| `6a1074c` | **PASS (exempt)** | `chore(main): release 0.1.4 (#41)` | Matches `^chore\(main\): release ` exemption |
| `07146e0` | **PASS (exempt)** | `chore(main): release 0.1.5 (#46)` | Matches `^chore\(main\): release ` exemption |

### Sidecar `commit -F` Handoff Matrix

| Sidecar | Commit Body File (Gitignored via `.gh-*-body.md`) | Existing `write_file` Grant | New `command(regex:...)` Commit Grant |
| :--- | :--- | :--- | :--- |
| Sidecar 1 (`github-issue-implementation-plan-generator`) | `.agents/plans/.gh-commit-body.md` | `write_file(${REPO_PATH}/.agents/plans)` | `command(regex:git commit -F \.agents/plans/\.gh-commit-body\.md)` |
| Sidecar 2 (`plan-ready-issue-implementer`) | `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` | `write_file(${REPO_PATH})` | `command(regex:git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+ commit -F \.gh-commit-body\.md)` |
| Sidecar 3 (`pr-review-and-fix`) | `worktrees/review-pr-<PR>/.gh-commit-body.md` | `write_file(${REPO_PATH}/worktrees)` | `command(regex:git -C worktrees/review-pr-[0-9]+ commit -F \.gh-commit-body\.md)` |

### Rollout Sequencing Risk (Why Post-Merge Order Matters)

Activating `core.hooksPath=.githooks` BEFORE syncing Sidecars 1–3 would cause the currently live Sidecar 1/2/3 `sidecar.json` instances (which still execute single-line `commit -m "..."` without body or `Context:`) to fail on their very next commit. Executing `pwsh -File .agents/automations/antigravity/sync-automations.ps1` FIRST and `npm run hooks:install` SECOND guarantees zero pipeline self-lockout.

---

## AMENDMENTS

*(None yet — append dated entries here only if the plan changes after initial creation.)*

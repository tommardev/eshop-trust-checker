# Feature: Extract Shared Workflow YAML Test Helpers and Separate Repo Tests into `tests/` (Issue #43)

The following plan is complete and self-contained for one-pass execution. Before implementing, validate every referenced file path and line range in the active worktree.

Pay special attention to:
- **Zero new npm dependencies:** Pure Node.js `>=22.18.0` built-ins (`node:test`, `node:assert/strict`, `node:fs`, `node:path`, `node:url`, `node:child_process`, `node:os`) + TypeScript only. Never add `yaml`, `js-yaml`, `vitest`, `jest`, or any package to `package.json`.
- **Explicit `.ts` relative extensions under `tests/`:** `node --test` uses Node 22.18+/24 native TypeScript execution, which does **not** resolve `@/*` tsconfig aliases or extensionless `.ts` imports. Every relative import inside `tests/` must include its explicit `.ts` or `.mjs` extension (for example `../helpers/workflow-yaml.ts`, `../../scripts/validate-commit-msg.mjs`).
- **Zero assertion loss:** Every single existing test case and assertion across all moved files must be preserved verbatim (baseline on `main`: **191 tests across 55 suites**; target after adding `tests/workflows/workflow-yaml-helper.test.ts`: **>= 197 passing tests** with **0 failures**).
- **Zero runtime application or workflow YAML edits:** Do **not** modify `.github/workflows/*.yml`, `src/app/**`, `src/components/**`, non-test `src/lib/*.ts`, `src/data/**`, or `.agents/automations/**`.
- **Pre-1.0 Versioning & Commit Format:** Use a `refactor:` (or `test:`) Conventional Commit and PR title (no Pre-1.0 SemVer bump; forbid `!`, `BREAKING CHANGE:`, and `Release-As:`), with a required WHY/WHAT body (`>=30` non-whitespace chars) and a standalone `Context:` section with `- ...` bullets (required because `AGENTS.md` and `docs/agents/testing.md` are modified). Never manually edit `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.

---

## Feature Description

Deduplicate the ~250 lines of copy-pasted GitHub Actions YAML parsing utilities across `ci-workflow.test.ts`, `codeql-workflow.test.ts`, and `preview-smoke-workflow.test.ts` into a single canonical helper module (`tests/helpers/workflow-yaml.ts`), relocate all 6 repo-level workflow and governance contract test suites out of `src/lib/__tests__/` into a dedicated root `tests/` directory (`tests/workflows/` and `tests/governance/`), wire `package.json` (`test` and `lint`) to cover both `src/` and `tests/`, and update `AGENTS.md` and `docs/agents/testing.md` to document the two test seams cleanly.

---

## User Story

As a maintainer and autonomous coding agent working on `eshop-trust-checker`
I want one shared workflow-YAML test helper module and a clean separation between application unit tests (`src/**/__tests__/`) and repo-level CI/governance contract tests (`tests/workflows/`, `tests/governance/`)
So that upcoming CI/governance PRs (`#49`, `#16`, `#17`, `#18`, `#19`, `#24`, `#51`) import reusable YAML parsing helpers without copy-pasting 250+ lines per file, `src/lib/__tests__/` stays strictly scoped to application code, and CI/governance test edits stop busting the Next.js `.next/cache` key (`hashFiles('src/**/*', ...)`).

---

## Problem Statement

1. **Heavy YAML parser duplication across 3 workflow test files:** `src/lib/__tests__/ci-workflow.test.ts` (lines 7–286), `src/lib/__tests__/codeql-workflow.test.ts` (lines 7–280), and `src/lib/__tests__/preview-smoke-workflow.test.ts` (lines 9–340) each duplicate the exact same ~250 lines of YAML line/block/job/step/uses/run extraction helpers (`RunBlock`, `REPO_ROOT`, `SHA_PINNED_USES_REGEX`, `BLOCK_SCALAR_VALUE_REGEX`, `BLOCK_SCALAR_RUN_REGEX`, `splitLines`, `leadingSpaces`, `isBlankOrComment`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, plus `hasMainBranchTarget` in `ci`/`codeql` and `extractEmbeddedNodeScript` in `preview-smoke`).
2. **Subtle regex drift already emerged:** `ci-workflow.test.ts:16` uses a 2-segment `SHA_PINNED_USES_REGEX` (`owner/repo@sha`), whereas `codeql-workflow.test.ts:16-17` and `preview-smoke-workflow.test.ts:49-50` support multi-segment sub-actions (`owner/repo(/subpath)*@sha`). Centralizing prevents drift across upcoming workflow tests (`#49`, `#16`, `#17`, `#18`, `#51`).
3. **Repo-level contract tests live inside `src/lib/__tests__/`:** Six of the nine files in `src/lib/__tests__/` (`ci-workflow.test.ts`, `codeql-workflow.test.ts`, `preview-smoke-workflow.test.ts`, `governance.test.ts`, `automations-templates.test.ts`, `commit-msg-validator.test.ts`) test `.github/workflows/`, root governance files, `.agents/automations/`, and `.githooks/` rather than `src/lib/` application modules. Keeping them under `src/` also unnecessarily invalidates the Next.js `.next/cache` key in `.github/workflows/ci.yml:189` (`hashFiles('src/**/*', ...)`).
4. **Windows `core.autocrlf=true` worktree trap on `.githooks/commit-msg`:** Baseline verification on Windows `main` (`core.autocrlf=true`) revealed `git ls-files --eol .githooks/commit-msg` is `i/lf w/crlf`, causing `commit-msg-validator.test.ts:460` (`.githooks/commit-msg must start with POSIX #!/bin/sh followed by LF`) to fail on fresh Windows checkouts/worktrees because no `.gitattributes` pins `.githooks/*` to `eol=lf`.

---

## Solution Statement

1. **Create `tests/helpers/workflow-yaml.ts`** (non-test helper filename) exporting all canonical repo-path and workflow-YAML helpers (`REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`, `RunBlock`, `SHA_PINNED_USES_REGEX`, `BLOCK_SCALAR_VALUE_REGEX`, `BLOCK_SCALAR_RUN_REGEX`, `splitLines`, `leadingSpaces`, `isBlankOrComment`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `hasMainBranchTarget`, and generalized `extractEmbeddedNodeScript(workflowText, jobId, stepId)`).
2. **Move and deduplicate all 3 workflow contract tests into `tests/workflows/`** importing from `../helpers/workflow-yaml.ts`, and add `tests/workflows/workflow-yaml-helper.test.ts` to unit-test the helper's parsing and edge-case behavior offline.
3. **Move all 3 repo-level governance/tooling contract tests into `tests/governance/`** (`governance.test.ts`, `automations-templates.test.ts`, `commit-msg-validator.test.ts`), reusing `REPO_ROOT` / `resolveRepoPath` / `readRepoText` / `readRepoJson` from `../helpers/workflow-yaml.ts` and updating the relative import in `commit-msg-validator.test.ts` from `../../../scripts/validate-commit-msg.mjs` to `../../scripts/validate-commit-msg.mjs`. Leave the 3 application unit test files (`checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`) untouched in `src/lib/__tests__/`.
4. **Add a surgical 2-line `.gitattributes`** scoped exclusively to `.githooks/* text eol=lf` (zero impact on any other file's line endings) so `tests/governance/commit-msg-validator.test.ts` passes deterministically on both Windows (`core.autocrlf=true`) and Linux CI worktrees without weakening a single assertion.
5. **Update `package.json` (`scripts.test` and `scripts.lint`)**, `AGENTS.md`, and `docs/agents/testing.md` so `src/` and `tests/` are both discovered, linted, typechecked, and clearly documented as the two canonical test seams.

---

## Out of Scope / Non-Goals

- **Not changing:** Any `.github/workflows/*.yml` file (`ci.yml`, `codeql.yml`, `preview-smoke.yml`, `release-please.yml`).
- **Not moving or modifying:** Application unit tests in `src/lib/__tests__/` (`checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`).
- **Not changing:** Runtime application code (`src/app/**`, `src/components/**`, non-test `src/lib/*.ts`, `src/data/**`), `scripts/validate-commit-msg.mjs`, `.agents/automations/**`, or historical plans in `.agents/plans/`.
- **Not changing:** Historical commit-message fixture strings inside `commit-msg-validator.test.ts` (line 72 references `src/lib/__tests__/codeql-workflow.test.ts` verbatim from commit `106d9e8` and must remain untouched).
- **Not included:** Adding new test frameworks (Vitest, Jest, Playwright — tracked in `#19` / `#50`), adding repo-wide `* text=auto` line-ending rules, or touching `"version"`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.

---

## Feature Metadata

- **Feature Type**: Refactor / Test Infrastructure / Documentation
- **Estimated Complexity**: Medium
- **Primary Systems Affected**: `tests/helpers/workflow-yaml.ts`, `tests/workflows/*.test.ts`, `tests/governance/*.test.ts`, `src/lib/__tests__/` (removal of 6 relocated files), `package.json` (`scripts.test`, `scripts.lint`), `.gitattributes`, `AGENTS.md`, `docs/agents/testing.md`
- **Dependencies**: None (`#15`, `#45`, and `#48` are already merged in `main`; zero new npm dependencies; unblocks clean test placement for `#49`, `#16`, `#17`, `#18`, `#19`, `#24`, `#51`)

---

## Related Work

- **Implements**: [GitHub Issue #43](https://github.com/tommardev/eshop-trust-checker/issues/43)
- **Back-references**:
  - `.agents/plans/issue-13-ci-prep-node-runtime-test-discovery-and-docs.md` — Established cross-platform quoted glob discovery in `package.json` `scripts.test` on Node `>=22.18.0`.
  - `.agents/plans/issue-14-github-actions-core-ci-workflow.md` — Created `.github/workflows/ci.yml` (`hashFiles('src/**/*', ...)` build cache key) and `ci-workflow.test.ts`.
  - `.agents/plans/issue-15-preview-runtime-sync-guard-and-smoke-check.md` — Added `preview-smoke-workflow.test.ts` with `extractEmbeddedNodeScript`.
  - `.agents/plans/issue-32-codeql-security-ruleset.md` — Added `codeql-workflow.test.ts` with 3-segment `SHA_PINNED_USES_REGEX`.
  - `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` (line 80) — Explicitly deferred moving `automations-templates.test.ts` into `tests/` to `#43`.
  - `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` (line 90) — Explicitly deferred moving `commit-msg-validator.test.ts` and `automations-templates.test.ts` into `tests/governance/` to `#43`.
- **Forward-references**:
  - Issues `#49`, `#16`, `#17`, `#18`, `#19`, `#24`, `#50`, `#51` — Will place new workflow/governance contract tests under `tests/workflows/` and `tests/governance/` and import shared helpers from `../helpers/workflow-yaml.ts`.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ THESE FILES BEFORE IMPLEMENTING!)

- `src/lib/__tests__/ci-workflow.test.ts` (lines 1–287, 288–606) — Duplicated YAML helpers + 6 CI workflow contract tests (note line 16 2-segment `SHA_PINNED_USES_REGEX` superseded by multi-segment regex, and lines 275–286 `hasMainBranchTarget`).
- `src/lib/__tests__/codeql-workflow.test.ts` (lines 1–281, 282–591) — Duplicated YAML helpers + canonical 3+-segment `SHA_PINNED_USES_REGEX` (lines 16–17) + `hasMainBranchTarget` (lines 269–280) + 6 CodeQL contract tests.
- `src/lib/__tests__/preview-smoke-workflow.test.ts` (lines 1–340, 342–1293) — Duplicated YAML helpers + `extractEmbeddedNodeScript` (lines 302–340, currently hardcodes `jobs.get('smoke')`) + 16 workflow & offline subprocess tests (Suites A, B, C).
- `src/lib/__tests__/governance.test.ts` (lines 1–46, 47–253) — Uses `REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson` + 5 public-readiness governance tests.
- `src/lib/__tests__/automations-templates.test.ts` (lines 1–67, 161–883) — Uses `REPO_ROOT`, `resolveRepoPath`, `readRepoText` + 10 automation template & PR contract tests.
- `src/lib/__tests__/commit-msg-validator.test.ts` (lines 1–26, 62–78, 459–621) — Imports `../../../scripts/validate-commit-msg.mjs` (line 16 -> becomes `../../scripts/validate-commit-msg.mjs`), uses `REPO_ROOT` (line 22), preserves historical fixture string on line 72, checks `.githooks/commit-msg` LF endings (lines 460–477), and checks required tokens in `AGENTS.md` (lines 590–605).
- `package.json` (lines 15–23) — Current `scripts.lint` (`eslint --ext .ts,.tsx src`) and `scripts.test` (`node --test "src/**/*.test.ts" "src/**/*.spec.ts"`).
- `tsconfig.json` (lines 1–29) — Confirms `"include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"]`, `"allowImportingTsExtensions": true`, `"allowJs": true`, `"strict": true`, `"noEmit": true` — already covers `tests/**/*.ts` with zero `tsconfig.json` changes needed.
- `.eslintrc.json` (lines 1–3) — `{"extends": "next/core-web-vitals"}` — works on `tests/` when passed to `eslint --ext .ts,.tsx src tests`.
- `AGENTS.md` (lines 42–76, 92–97) — `## Layout`, `**Seams**`, and `## Testing` sections to update (must preserve all tokens checked by `commit-msg-validator.test.ts:592-602`).
- `docs/agents/testing.md` (lines 1–44) — `## Test Layout` and `## Commands` sections to update.
- `.github/workflows/ci.yml` (lines 46–48, 138–140, 184–192) — Confirms CI invokes `npm run lint` and `npm test` directly (so `package.json` updates automatically cover `tests/` in CI) and build cache hashes `src/**/*` (so moving repo tests to `tests/` stops busting `.next/cache`).

### New Files to Create

- `tests/helpers/workflow-yaml.ts` — Canonical shared repo-path and GitHub Actions YAML parsing helpers (filename intentionally does NOT match `*.test.ts` or `*.spec.ts`).
- `tests/workflows/workflow-yaml-helper.test.ts` — Offline unit tests covering `tests/helpers/workflow-yaml.ts` parsing edge cases.
- `.gitattributes` — Minimal 2-line file pinning `.githooks/* text eol=lf` so Windows `core.autocrlf=true` worktrees preserve LF on POSIX hooks.

### Files to Move (Create at Destination + Remove Old Source)

- `src/lib/__tests__/ci-workflow.test.ts` → `tests/workflows/ci-workflow.test.ts`
- `src/lib/__tests__/codeql-workflow.test.ts` → `tests/workflows/codeql-workflow.test.ts`
- `src/lib/__tests__/preview-smoke-workflow.test.ts` → `tests/workflows/preview-smoke-workflow.test.ts`
- `src/lib/__tests__/governance.test.ts` → `tests/governance/governance.test.ts`
- `src/lib/__tests__/automations-templates.test.ts` → `tests/governance/automations-templates.test.ts`
- `src/lib/__tests__/commit-msg-validator.test.ts` → `tests/governance/commit-msg-validator.test.ts`

### Relevant Documentation (READ BEFORE IMPLEMENTING!)

- `docs/agents/testing.md` — Offline mocking rules, naming conventions, and canonical validation commands.
- `docs/agents/conventions.md` — Import rules, Pre-1.0 versioning rules, and module conventions.
- `docs/agents/stack.md` — Node.js `>=22.18.0` / 24 LTS native TypeScript execution details (`allowImportingTsExtensions: true`).

### Patterns to Follow

**Canonical `tests/helpers/workflow-yaml.ts` Public API:**

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RunBlock {
  lineNumber: number;
  content: string;
}

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Supports 2-segment (owner/repo@sha) and 3+-segment sub-actions (github/codeql-action/init@sha)
export const SHA_PINNED_USES_REGEX =
  /^uses:\s+[\w.-]+\/[\w.-]+(?:\/[\w.-]+)*@[0-9a-f]{40}\s+#\s+v\d+\.\d+\.\d+$/;

export const BLOCK_SCALAR_VALUE_REGEX =
  /^(\s*)(?:-\s+)?[a-zA-Z0-9_-]+:\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/;

export const BLOCK_SCALAR_RUN_REGEX =
  /^(\s*)(?:-\s+)?run:\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/;

export function resolveRepoPath(relativePath: string): string;
export function readRepoText(relativePath: string): string;
export function readRepoJson<T>(relativePath: string): T;
export function splitLines(text: string): string[];
export function leadingSpaces(line: string): number;
export function isBlankOrComment(line: string): boolean;
export function extractIndentedBlock(lines: string[], indent: number, key: string): string[];
export function extractJobs(lines: string[]): Map<string, string[]>;
export function extractJobSteps(jobLines: string[]): string[][];
export function extractUsesLines(lines: string[]): string[];
export function extractRunBlocks(lines: string[]): RunBlock[];
export function hasMainBranchTarget(triggerBlock: string[]): boolean;
export function extractEmbeddedNodeScript(
  workflowText: string,
  jobId: string,
  stepId: string,
): string;
```

**Relative Import Pattern inside `tests/workflows/*.test.ts` and `tests/governance/*.test.ts`:**

```ts
import {
  REPO_ROOT,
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
```

---

## IMPLEMENTATION PLAN

### Phase 1: Foundation — Shared Helper Module & Hook EOL Guard

- Create `tests/helpers/workflow-yaml.ts` containing all canonical repo-path and YAML workflow test helpers (zero new npm dependencies).
- Create `tests/workflows/workflow-yaml-helper.test.ts` to unit-test the shared helper functions directly offline.
- Add minimal `.gitattributes` pinning `.githooks/* text eol=lf` and ensure `.githooks/commit-msg` is LF in the active worktree (producing zero diff against `HEAD`'s `i/lf` blob).

### Phase 2: Workflow Test Migration & Deduplication

**Depends on:** Phase 1 (`tests/helpers/workflow-yaml.ts`)

- Relocate `ci-workflow.test.ts`, `codeql-workflow.test.ts`, and `preview-smoke-workflow.test.ts` from `src/lib/__tests__/` to `tests/workflows/`.
- Replace duplicated YAML parsing helpers with imports from `../helpers/workflow-yaml.ts` while preserving 100% of existing `describe`/`it` blocks and assertions.
- Delete the old files from `src/lib/__tests__/`.

### Phase 3: Governance Test Migration

**Depends on:** Phase 1 (`tests/helpers/workflow-yaml.ts` for `REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`)
**Independent of:** Phase 2

- Relocate `governance.test.ts`, `automations-templates.test.ts`, and `commit-msg-validator.test.ts` from `src/lib/__tests__/` to `tests/governance/`.
- Update `REPO_ROOT` / repo-file helpers to import from `../helpers/workflow-yaml.ts` (depth-independent!) and update the script import in `commit-msg-validator.test.ts` from `../../../scripts/validate-commit-msg.mjs` to `../../scripts/validate-commit-msg.mjs`.
- Delete the old files from `src/lib/__tests__/`, leaving exactly 3 application unit test files in `src/lib/__tests__/` (`checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`).

### Phase 4: Scripts, Documentation & Full Offline Validation

**Depends on:** Phase 2 and Phase 3

- Update `package.json` (`scripts.test` and `scripts.lint`) to cover both `src/` and `tests/`.
- Update `AGENTS.md` and `docs/agents/testing.md` to document the two test seams (`src/**/__tests__/` and `tests/workflows/` + `tests/governance/` + `tests/helpers/`).
- Run all 4 required validation commands and verify test count (`>= 197` passing, `0` failing) and zero stale files in `src/lib/__tests__/`.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently testable.

### 1. CREATE `tests/helpers/workflow-yaml.ts`

- **IMPLEMENT**: Create the shared non-test helper module exporting:
  - `RunBlock` interface (`{ lineNumber: number; content: string }`).
  - `REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')`.
  - `resolveRepoPath(relativePath: string): string`, `readRepoText(relativePath: string): string`, and `readRepoJson<T>(relativePath: string): T`.
  - `SHA_PINNED_USES_REGEX` (using the multi-segment pattern from `src/lib/__tests__/codeql-workflow.test.ts:16-17`), `BLOCK_SCALAR_VALUE_REGEX`, and `BLOCK_SCALAR_RUN_REGEX`.
  - `splitLines`, `leadingSpaces`, `isBlankOrComment`, `extractIndentedBlock` (escape regex metacharacters in `key`), `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `hasMainBranchTarget`.
  - Generalized `extractEmbeddedNodeScript(workflowText: string, jobId: string, stepId: string): string` (accepting `jobId` instead of hardcoding `'smoke'`, escaping regex metacharacters in `stepId`, and dedenting by common leading indent).
- **PATTERN**: Mirror exact parsing logic from `src/lib/__tests__/preview-smoke-workflow.test.ts:9-340`, `src/lib/__tests__/codeql-workflow.test.ts:16-17,269-280`, and `src/lib/__tests__/governance.test.ts:35-45`.
- **IMPORTS**: `assert` from `'node:assert/strict'`, `readFileSync` from `'node:fs'`, `path` from `'node:path'`, `fileURLToPath` from `'node:url'`.
- **GOTCHA**: Filename MUST be `tests/helpers/workflow-yaml.ts` (must NOT end in `.test.ts` or `.spec.ts`, otherwise `node --test "tests/**/*.test.ts"` would execute it as a test file). Do not use `@/*` aliases.
- **VALIDATE**: `npx tsc --noEmit --incremental false`
- **SATISFIES**: AC #1

### 2. CREATE `tests/workflows/workflow-yaml-helper.test.ts`

- **IMPLEMENT**: Add a focused, 100% offline unit test suite (6–8 tests) for `tests/helpers/workflow-yaml.ts` covering:
  - `REPO_ROOT`, `resolveRepoPath`, `readRepoText`, and `readRepoJson` resolving `package.json` cleanly.
  - `SHA_PINNED_USES_REGEX` matching 2-segment (`actions/checkout@<40hex> # v7.0.1`) and 3-segment (`github/codeql-action/init@<40hex> # v4.39.5`) actions while rejecting tag-only refs (`@v4`), short SHAs, and missing semver comments.
  - `extractIndentedBlock` handling block mappings, inline scalars (`permissions: {}`), block scalars (`run: |`), and comments without bleeding into sibling keys.
  - `extractJobs` and `extractJobSteps` splitting multiple jobs/steps accurately even when `run: |` bodies contain lines starting with `- ` or `  foo:`.
  - `extractUsesLines` ignoring `uses:` text inside `run: |` block scalars and stripping leading `- ` list markers.
  - `extractRunBlocks` capturing both single-line `run:` and multi-line `run: |` with accurate 1-based `lineNumber`.
  - `hasMainBranchTarget` matching both block list (`- main`) and inline array (`branches: [main]`) while rejecting non-main branches.
  - `extractEmbeddedNodeScript(workflowText, jobId, stepId)` extracting and dedenting `node --input-type=module <<'EOF'` scripts from an arbitrary `jobId`.
- **PATTERN**: Follow `node:test` + `node:assert/strict` structure in `src/lib/__tests__/ci-workflow.test.ts`.
- **IMPORTS**: `describe`, `it` from `'node:test'`, `assert` from `'node:assert/strict'`, and exported helpers from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Keep 100% offline using in-memory YAML fixture strings only (zero network, DNS, TLS, or HTTP calls).
- **VALIDATE**: `node --test "tests/workflows/workflow-yaml-helper.test.ts"`
- **SATISFIES**: AC #1, AC #6

### 3. CREATE `.gitattributes` (Scoped LF Pin for `.githooks/*`)

- **IMPLEMENT**: Create `.gitattributes` at repository root containing only:
  ```gitattributes
  # Ensure POSIX Git hooks always check out with LF even under Windows core.autocrlf=true
  .githooks/* text eol=lf
  ```
  If the active worktree is on Windows and `.githooks/commit-msg` was checked out with `\r\n` prior to creating `.gitattributes`, rewrite `.githooks/commit-msg` with identical LF (`\n`) bytes so the worktree matches `HEAD`'s `i/lf` index blob (verify `git diff -- .githooks/commit-msg` is empty).
- **PATTERN**: Minimal targeted Git attribute rule; does not affect any source, test, or Markdown file line endings.
- **IMPORTS**: N/A.
- **GOTCHA**: Do **NOT** add `* text=auto` or rewrite line endings across other files (`#18` keeps `endOfLine: "auto"` and explicitly excludes repo-wide EOL rewrites). Verify `git status -s` shows `.gitattributes` as the only new root config file and does **not** mark `.githooks/commit-msg` as modified.
- **VALIDATE**: `git ls-files --eol .githooks/commit-msg`
- **SATISFIES**: AC #6 (ensures `tests/governance/commit-msg-validator.test.ts` passes deterministically on Windows and Linux worktrees without weakening assertions)

### 4. MOVE & REFACTOR `src/lib/__tests__/ci-workflow.test.ts` → `tests/workflows/ci-workflow.test.ts`

- **IMPLEMENT**: Create `tests/workflows/ci-workflow.test.ts` importing shared constants and YAML helpers from `../helpers/workflow-yaml.ts` (`SHA_PINNED_USES_REGEX`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractRunBlocks`, `extractUsesLines`, `hasMainBranchTarget`, `isBlankOrComment`, `readRepoText`, `resolveRepoPath`, `splitLines`). Preserve all 6 `it(...)` tests and every assertion verbatim, then delete `src/lib/__tests__/ci-workflow.test.ts`.
- **PATTERN**: Keep `CI_WORKFLOW_RELATIVE_PATH`, `CI_WORKFLOW_PATH = resolveRepoPath(CI_WORKFLOW_RELATIVE_PATH)`, `EXPECTED_JOBS`, and the entire `describe('.github/workflows/ci.yml contract', ...)` block intact.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `existsSync` from `'node:fs'`; helpers from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Do not drop unused imports (`path`, `fileURLToPath`, `readFileSync`) accidentally leaving ESLint warnings — remove any imports now handled by `../helpers/workflow-yaml.ts`.
- **VALIDATE**: `node --test "tests/workflows/ci-workflow.test.ts"`
- **SATISFIES**: AC #2, AC #6

### 5. MOVE & REFACTOR `src/lib/__tests__/codeql-workflow.test.ts` → `tests/workflows/codeql-workflow.test.ts`

- **IMPLEMENT**: Create `tests/workflows/codeql-workflow.test.ts` importing shared constants and YAML helpers from `../helpers/workflow-yaml.ts`. Preserve all 6 `it(...)` tests and every assertion verbatim, then delete `src/lib/__tests__/codeql-workflow.test.ts`.
- **PATTERN**: Keep `CODEQL_WORKFLOW_RELATIVE_PATH`, `CODEQL_WORKFLOW_PATH = resolveRepoPath(CODEQL_WORKFLOW_RELATIVE_PATH)`, and the entire `describe('.github/workflows/codeql.yml contract', ...)` block intact.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `existsSync` from `'node:fs'`; helpers from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Preserve exact assertion on 3-segment sub-actions (`github/codeql-action/init`, `github/codeql-action/analyze`) and clean unused `path`/`fileURLToPath`/`readFileSync` imports.
- **VALIDATE**: `node --test "tests/workflows/codeql-workflow.test.ts"`
- **SATISFIES**: AC #2, AC #6

### 6. MOVE & REFACTOR `src/lib/__tests__/preview-smoke-workflow.test.ts` → `tests/workflows/preview-smoke-workflow.test.ts`

- **IMPLEMENT**: Create `tests/workflows/preview-smoke-workflow.test.ts` importing shared constants and YAML helpers (including generalized `extractEmbeddedNodeScript`) from `../helpers/workflow-yaml.ts`. Update the two calls to `extractEmbeddedNodeScript`:
  - Suite B: `extractEmbeddedNodeScript(readWorkflowText(), 'smoke', 'smoke-probe')`
  - Suite C: `extractEmbeddedNodeScript(readWorkflowText(), 'smoke', 'commit-status')`
  Preserve the subprocess mock-`fetch` harness (`runEmbeddedNodeScript`, `runEmbeddedSmokeProbe`, `runEmbeddedCommitStatus`) and all 16 `it(...)` tests across Suites A, B, and C verbatim, then delete `src/lib/__tests__/preview-smoke-workflow.test.ts`.
- **PATTERN**: Keep `WORKFLOW_RELATIVE_PATH`, `WORKFLOW_PATH = resolveRepoPath(WORKFLOW_RELATIVE_PATH)`, and Suites A/B/C intact; retain `readFileSync` because `runEmbeddedNodeScript` reads `outputPath` and `tracePath` from `tmpdir()`.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `spawnSync` from `'node:child_process'`; `existsSync`, `mkdtempSync`, `readFileSync`, `rmSync` from `'node:fs'`; `tmpdir` from `'node:os'`; `path` from `'node:path'`; helpers from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Verify Suite B and Suite C continue executing 100% offline using the mocked `globalThis.fetch` harness (zero live HTTP calls). Remove unused `fileURLToPath` import.
- **VALIDATE**: `node --test "tests/workflows/preview-smoke-workflow.test.ts"`
- **SATISFIES**: AC #2, AC #6

### 7. MOVE `src/lib/__tests__/governance.test.ts` → `tests/governance/governance.test.ts`

- **IMPLEMENT**: Create `tests/governance/governance.test.ts` importing `readRepoJson`, `readRepoText`, and `resolveRepoPath` from `../helpers/workflow-yaml.ts` (replacing local `REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`). Preserve all 5 `it(...)` tests and assertions verbatim, then delete `src/lib/__tests__/governance.test.ts`.
- **PATTERN**: Reuse `resolveRepoPath`, `readRepoText`, `readRepoJson` from `../helpers/workflow-yaml.ts`.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `existsSync` from `'node:fs'`; `{ readRepoJson, readRepoText, resolveRepoPath }` from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Remove now-unused `readFileSync`, `path`, and `fileURLToPath` imports.
- **VALIDATE**: `node --test "tests/governance/governance.test.ts"`
- **SATISFIES**: AC #2, AC #6

### 8. MOVE `src/lib/__tests__/automations-templates.test.ts` → `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**: Create `tests/governance/automations-templates.test.ts` importing `REPO_ROOT`, `readRepoText`, and `resolveRepoPath` from `../helpers/workflow-yaml.ts` (eliminating depth-sensitive `'..', '..', '..'` calculation). Preserve all 10 `it(...)` tests and every assertion verbatim, then delete `src/lib/__tests__/automations-templates.test.ts`.
- **PATTERN**: Keep `AUTOMATIONS_ROOT = resolveRepoPath('.agents/automations')`, `ANTIGRAVITY_ROOT = resolveRepoPath('.agents/automations/antigravity')` (or `path.resolve(REPO_ROOT, ...)`), `readTemplate`, `findTemplateFiles`, `findFilesNamed`, `matchesGrantBothSemantics`, and all tests unchanged.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `existsSync`, `readdirSync`, `readFileSync` from `'node:fs'`; `path` from `'node:path'`; `{ REPO_ROOT, readRepoText, resolveRepoPath }` from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Remove unused `fileURLToPath` import. Do NOT touch `.agents/automations/**`.
- **VALIDATE**: `node --test "tests/governance/automations-templates.test.ts"`
- **SATISFIES**: AC #2 (repo-level contract test separation, fulfilling `#45`/`#48` forward-references), AC #6

### 9. MOVE `src/lib/__tests__/commit-msg-validator.test.ts` → `tests/governance/commit-msg-validator.test.ts`

- **IMPLEMENT**: Create `tests/governance/commit-msg-validator.test.ts`:
  - Update the relative import on line 16 from `'../../../scripts/validate-commit-msg.mjs'` to `'../../scripts/validate-commit-msg.mjs'`.
  - Import `REPO_ROOT` and `resolveRepoPath` from `'../helpers/workflow-yaml.ts'` (replacing the 3-level `path.resolve(..., '..', '..', '..')` calculation).
  - Preserve all 22 `it(...)` tests, all historical commit fixtures (including line 72's verbatim `src/lib/__tests__/codeql-workflow.test.ts` string in `FIXTURE_106D9E8_BODY`), and every assertion verbatim.
  - Delete `src/lib/__tests__/commit-msg-validator.test.ts`.
- **PATTERN**: Keep `VALIDATOR_PATH = resolveRepoPath('scripts/validate-commit-msg.mjs')`, `HOOK_PATH = resolveRepoPath('.githooks/commit-msg')`, `PACKAGE_JSON_PATH = resolveRepoPath('package.json')`, and `readNormalized` using `resolveRepoPath(relPath)`.
- **IMPORTS**: `describe`, `it` from `'node:test'`; `assert` from `'node:assert/strict'`; `spawnSync` from `'node:child_process'`; `existsSync`, `mkdtempSync`, `readFileSync`, `rmSync`, `writeFileSync` from `'node:fs'`; `os` from `'node:os'`; `path` from `'node:path'`; validator exports from `'../../scripts/validate-commit-msg.mjs'`; `{ REPO_ROOT, resolveRepoPath }` from `'../helpers/workflow-yaml.ts'`.
- **GOTCHA**: Do **NOT** alter historical fixture `FIXTURE_106D9E8_BODY` line 72. Remove unused `fileURLToPath` import. Confirm `.githooks/commit-msg` passes the LF assertion (line 464).
- **VALIDATE**: `node --test "tests/governance/commit-msg-validator.test.ts"`
- **SATISFIES**: AC #2 (fulfilling `#48` forward-reference), AC #6

### 10. UPDATE `package.json`

- **IMPLEMENT**: Update only `scripts.lint` and `scripts.test` in `package.json` (lines 19–20):
  - `"lint": "eslint --ext .ts,.tsx src tests"`
  - `"test": "node --test \"src/**/*.test.ts\" \"src/**/*.spec.ts\" \"tests/**/*.test.ts\" \"tests/**/*.spec.ts\""`
- **PATTERN**: Preserve double-quoted glob arguments from `package.json:20` so Node handles cross-platform glob expansion identically on Windows and Linux.
- **IMPORTS**: N/A.
- **GOTCHA**: Do **NOT** modify `"version"`, `"dependencies"`, `"devDependencies"`, `"overrides"`, `"prepare"`, `"hooks:install"`, or `package-lock.json`.
- **VALIDATE**: `npm test` and `npm run lint`
- **SATISFIES**: AC #4, AC #6

### 11. UPDATE `AGENTS.md` and `docs/agents/testing.md`

- **IMPLEMENT**:
  - In `AGENTS.md`:
    - Add `tests/` (`helpers/`, `workflows/`, `governance/`) to the `## Layout` tree (lines 44–68).
    - Update `**Seams** -> - **Tests:**` (line 75) and `## Testing` (lines 92–96) to document the two seams:
      1. Application unit tests co-located in `src/**/__tests__/*.test.ts` (or `*.spec.ts`).
      2. Repo-level workflow & governance contract tests in `tests/workflows/` and `tests/governance/`, backed by shared non-test helpers in `tests/helpers/` (e.g., `tests/helpers/workflow-yaml.ts`).
  - In `docs/agents/testing.md`:
    - Update `## Test Layout` (lines 9–14) to document both seams clearly, note that helper modules under `tests/helpers/` must NOT match `*.test.ts` or `*.spec.ts`, and note that relative imports under `tests/` must use explicit `.ts` / `.mjs` extensions (no `@/*` aliases under native `node --test`).
    - Update `## Commands` (lines 30–36) so `npm test` lists both `src/**/*.test.ts`/`src/**/*.spec.ts` and `tests/**/*.test.ts`/`tests/**/*.spec.ts`, and `npm run lint` reflects `src` and `tests`.
- **PATTERN**: Keep `AGENTS.md` concise (anti-bloat) and mirror existing bullet style in `docs/agents/testing.md`.
- **IMPORTS**: N/A.
- **GOTCHA**: Preserve every required token in `AGENTS.md` asserted by `tests/governance/commit-msg-validator.test.ts:590-605` (`npm run hooks:install`, `.githooks/`, `scripts/`, `ci:`, `perf:`, `style:`, `git commit -F .gh-commit-body.md`, `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`). Remember to include a `Context:` section with `- ...` bullets in the final commit message because `AGENTS.md` and `docs/agents/testing.md` changed.
- **VALIDATE**: `node --test "tests/governance/commit-msg-validator.test.ts"`
- **SATISFIES**: AC #5

---

## TESTING STRATEGY

### Offline Determinism Requirement (Mandatory)

- **All unit and contract tests MUST run 100% deterministically offline in the sandbox.**
- Every application unit test (`src/lib/__tests__/checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`) MUST continue mocking all external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`).
- All workflow and governance contract tests under `tests/workflows/` and `tests/governance/` MUST operate exclusively on local repository files, in-memory YAML fixtures, isolated `os.tmpdir()` scratch directories, and mocked `globalThis.fetch` subprocess harnesses — zero live HTTP, DNS, TLS, or GitHub API requests.

### Unit & Contract Test Inventory (Baseline vs. Target)

| Location | File | Baseline Tests | Target Tests | Status |
| --- | --- | ---: | ---: | --- |
| `src/lib/__tests__/` | `checkers.test.ts` | 100 | 100 | Unchanged (app unit tests) |
| `src/lib/__tests__/` | `sync-blacklist-auth.test.ts` | 15 | 15 | Unchanged (app unit tests) |
| `src/lib/__tests__/` | `version.test.ts` | 11 | 11 | Unchanged (app unit tests) |
| `tests/workflows/` | `ci-workflow.test.ts` | 6 | 6 | Moved + deduplicated |
| `tests/workflows/` | `codeql-workflow.test.ts` | 6 | 6 | Moved + deduplicated |
| `tests/workflows/` | `preview-smoke-workflow.test.ts` | 16 | 16 | Moved + deduplicated |
| `tests/workflows/` | `workflow-yaml-helper.test.ts` | 0 | >= 6 | New helper unit tests |
| `tests/governance/` | `governance.test.ts` | 5 | 5 | Moved + shared `REPO_ROOT` |
| `tests/governance/` | `automations-templates.test.ts` | 10 | 10 | Moved + shared `REPO_ROOT` |
| `tests/governance/` | `commit-msg-validator.test.ts` | 22 | 22 | Moved + updated script path |
| **Total** | **10 test files + 1 helper** | **191** | **>= 197** | **0 failures, 0 skipped** |

### Edge Cases Covered

- `tests/helpers/workflow-yaml.ts` is **not** picked up as a test file by `node --test "tests/**/*.test.ts" "tests/**/*.spec.ts"`.
- `SHA_PINNED_USES_REGEX` accepts both 2-segment (`actions/checkout@...`) and 3-segment (`github/codeql-action/init@...`) SHA-pinned actions and rejects unpinned/malformed refs.
- `extractUsesLines` ignores `uses:` strings appearing inside `run: |` block scalars.
- `extractEmbeddedNodeScript` works with arbitrary `jobId` and properly dedents common indentation.
- `tests/governance/commit-msg-validator.test.ts` resolves `../../scripts/validate-commit-msg.mjs`, preserves `FIXTURE_106D9E8_BODY` verbatim, and passes the `.githooks/commit-msg` LF check on Windows and Linux.
- `src/lib/__tests__/` contains ONLY `checkers.test.ts`, `sync-blacklist-auth.test.ts`, and `version.test.ts`.

---

## VALIDATION COMMANDS

### Tier 1: Agent-Runnable Verification

Execute every command below (all run 100% offline in sandbox; zero failures/errors allowed):

1. **TypeScript strict typecheck (covers `src/` and `tests/`):**
   ```
   npx tsc --noEmit --incremental false
   ```
2. **ESLint across both `src` and `tests`:**
   ```
   npm run lint
   ```
3. **Full offline test suite (`src/` + `tests/`, verify `>= 197` pass and `0` fail):**
   ```
   npm test
   ```
4. **Next.js production build:**
   ```
   npm run build
   ```
5. **Local layout & cleanliness probes:**
   - Verify `git ls-files src/lib/__tests__` (or `ls` in worktree) lists ONLY `checkers.test.ts`, `sync-blacklist-auth.test.ts`, and `version.test.ts`.
   - Verify `git ls-files tests` lists `tests/helpers/workflow-yaml.ts`, `tests/workflows/` (4 files), and `tests/governance/` (3 files).
   - Verify `git diff -- .github/workflows` is empty (zero workflow YAML modifications).
   - Verify `git diff -- package-lock.json .release-please-manifest.json CHANGELOG.md` is empty.
   - No UI files are modified, so Chrome DevTools visual verification is N/A.

### Tier 2: External / Manual Owner Steps

- **Before Merge:** None (all checks run automatically in GitHub Actions `Protect main`: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`).
- **After Merge:** None (this issue does not touch `.agents/automations/**`, secrets, hosting, or branch rulesets; optional local hygiene on Windows `main`: after `git pull`, run `git checkout -- .githooks/commit-msg` once if you want the existing Windows working copy of `.githooks/commit-msg` refreshed to LF under the new `.gitattributes` rule).

---

## ACCEPTANCE CRITERIA

- [ ] `tests/helpers/workflow-yaml.ts` exists (does NOT match `*.test.ts` or `*.spec.ts`) and exports the canonical shared YAML/workflow and repo-path helpers (`REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`, `RunBlock`, `SHA_PINNED_USES_REGEX`, `BLOCK_SCALAR_VALUE_REGEX`, `BLOCK_SCALAR_RUN_REGEX`, `splitLines`, `leadingSpaces`, `isBlankOrComment`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `hasMainBranchTarget`, `extractEmbeddedNodeScript`) with zero new npm dependencies.
- [ ] All 3 workflow tests are moved to `tests/workflows/` (`ci-workflow.test.ts`, `codeql-workflow.test.ts`, `preview-smoke-workflow.test.ts`) and refactored to import from `../helpers/workflow-yaml.ts`, with `tests/workflows/workflow-yaml-helper.test.ts` validating helper behavior offline.
- [ ] All 3 repo-level governance/tooling tests are moved to `tests/governance/` (`governance.test.ts`, `automations-templates.test.ts`, `commit-msg-validator.test.ts`), reusing `../helpers/workflow-yaml.ts` repo-path helpers and using `../../scripts/validate-commit-msg.mjs` in `commit-msg-validator.test.ts`.
- [ ] Only the 3 application unit test files remain in `src/lib/__tests__/` (`checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`).
- [ ] `package.json` updates `scripts.test` to `node --test "src/**/*.test.ts" "src/**/*.spec.ts" "tests/**/*.test.ts" "tests/**/*.spec.ts"` and `scripts.lint` to `eslint --ext .ts,.tsx src tests`.
- [ ] `AGENTS.md` and `docs/agents/testing.md` document the two test seams (`src/**/__tests__/` for application unit tests; `tests/workflows/`, `tests/governance/`, and `tests/helpers/` for repo-level contract tests).
- [ ] `.gitattributes` pins `.githooks/* text eol=lf` so `tests/governance/commit-msg-validator.test.ts` passes deterministically on both Windows and Linux without weakening any test assertion.
- [ ] All 4 validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) pass 100% offline with `>= 197` passing tests, `0` failures, and zero dropped assertions.

---

## COMPLETION CHECKLIST

- [ ] All 11 step-by-step tasks completed in order
- [ ] Each task's validation command passed immediately
- [ ] `npx tsc --noEmit --incremental false` exits 0
- [ ] `npm run lint` exits 0 across both `src` and `tests`
- [ ] `npm test` exits 0 offline with `>= 197` passing tests (`0` failed, `0` skipped)
- [ ] `npm run build` exits 0
- [ ] Zero changes to `.github/workflows/*.yml`, `package.json` `"version"`/dependencies, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, or `.agents/automations/**`
- [ ] Commit uses `refactor:` (no Pre-1.0 bump) via `commit -F .gh-commit-body.md` with WHY/WHAT body and bulleted `Context:` section

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Moving `automations-templates.test.ts` and `commit-msg-validator.test.ts` alongside `governance.test.ts` into `tests/governance/`:** Issue `#43` was authored on `2026-11-26` before `#45` (`automations-templates.test.ts`) and `#48` (`commit-msg-validator.test.ts`) merged; both `#45`'s plan (line 80) and `#48`'s plan (line 90) explicitly record `#43` as the ticket that relocates them into `tests/governance/`. Moving all 3 repo-level governance/tooling contract tests keeps `src/lib/__tests__/` strictly scoped to the 3 application unit test files (`checkers.test.ts`, `sync-blacklist-auth.test.ts`, `version.test.ts`), matching `#43`'s stated goal and AC #3 verbatim.
2. **Assumed — Adding a 2-line `.gitattributes` scoped solely to `.githooks/* text eol=lf`:** Running `npm test` on Windows `main` (`core.autocrlf=true`) revealed `git ls-files --eol .githooks/commit-msg` is `i/lf w/crlf`, causing a deterministic failure in `commit-msg-validator.test.ts:460` on every fresh Windows checkout/worktree (affecting both Sidecar 2 and Sidecar 3). Pinning only `.githooks/*` to `eol=lf` fixes the Windows worktree failure without weakening the test assertion and without rewriting line endings on any other file (staying compatible with `#18`).
3. **Assumed — Unifying `SHA_PINNED_USES_REGEX` on the 3+-segment pattern and generalizing `extractEmbeddedNodeScript(workflowText, jobId, stepId)`:** `ci-workflow.test.ts` still asserts exact action counts and prefixes (`actions/checkout@`, `actions/setup-node@`, `actions/cache@`), so adopting the canonical multi-segment regex from `codeql-workflow.test.ts` and `preview-smoke-workflow.test.ts` weakens zero assertions while supporting future sub-action workflows (`#51`).

---

## NOTES (open canvas)

- **Deduplication impact:** Removes ~750 lines of duplicated YAML parser helpers across `ci-workflow.test.ts`, `codeql-workflow.test.ts`, and `preview-smoke-workflow.test.ts`, replacing them with ~280 lines in `tests/helpers/workflow-yaml.ts` + dedicated helper unit tests.
- **Next.js build cache benefit:** `.github/workflows/ci.yml:189` hashes `src/**/*` for `.next/cache`. Moving all 6 repo-level contract test suites out of `src/lib/__tests__/` into `tests/` means future workflow, governance, and automation PRs (`#49`, `#16`, `#17`, `#18`, `#24`, `#51`) will get `.next/cache` hits instead of cold rebuilds.
- **No `tsconfig.json` change required:** `tsconfig.json:27` already includes `**/*.ts`, and `allowImportingTsExtensions: true` + `allowJs: true` are already set, so `tests/helpers/workflow-yaml.ts`, `tests/workflows/*.test.ts`, and `tests/governance/*.test.ts` (including `../../scripts/validate-commit-msg.mjs`) are typechecked automatically by `npx tsc --noEmit --incremental false` and `npm run build`.

---

## AMENDMENTS

*(None yet — append-only log for any post-approval/post-execution updates.)*

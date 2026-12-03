# Feature: Local Zero-Dep SLOC & Agentic Metrics Workflow with Shields.io README Badges (Issue #49)

The following plan is complete and self-contained for one-pass execution. Before implementing, validate every referenced file path and line range in the active worktree.

Pay special attention to:
- **Zero new npm dependencies and zero third-party plugins/Actions:** Use **only** Node.js `>=22.18.0` built-ins (`node:fs`, `node:path`, `node:child_process`, `node:url`) in `scripts/count-sloc.mjs` and **only** official 40-char SHA-pinned GitHub Actions (`actions/checkout`, `actions/setup-node`) in `.github/workflows/loc-badge.yml`. Never add npm packages, download external LOC CLIs (`scc`/`tokei`/`cloc`), or use unverified third-party Marketplace Actions.
- **Test layout (`#43` is already merged):** Repo-level governance and workflow tests belong under `tests/governance/` and `tests/workflows/` (NOT `src/lib/__tests__/`), reusing `tests/helpers/workflow-yaml.ts` with explicit `.ts`/`.mjs` relative import extensions. `scripts/count-sloc.mjs` MUST support both `src/**/__tests__` and `tests/`.
- **Branch protection & orphan branch safety:** `.github/workflows/loc-badge.yml` must NEVER commit or push to `main`. On `push` to `main` / `workflow_dispatch`, it force-pushes a fresh single-commit orphan `badges` branch (`HEAD:refs/heads/badges`) using built-in `GITHUB_TOKEN` without writing credentials to `.git/config` or command-line args. On `pull_request`, the PR job runs strictly read-only (`permissions: { contents: read }`).
- **Pre-1.0 Versioning & Commit Format:** Use a `ci:` or `chore:` Conventional Commit (no Pre-1.0 version bump; forbid `!`, `BREAKING CHANGE:`, and `Release-As:`) with a standalone `Context:` bullet section (because `docs/REPO_AND_HOSTING_CONFIG.md` changes). Never manually edit `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Zero runtime application edits:** Do **not** modify `src/app/**`, `src/components/**`, `src/lib/**`, `src/types/**`, `src/data/**`, `.github/PULL_REQUEST_TEMPLATE.md`, or `.agents/automations/**`.

---

## Feature Description

Add a local, zero-dependency source-line and agentic-layer metrics counter (`scripts/count-sloc.mjs`, runnable via `npm run loc`) paired with an informational GitHub Actions workflow (`.github/workflows/loc-badge.yml`) and live Shields.io endpoint badges in `README.md`.

The counter transparently separates:
1. **App Code** (`src/` excluding tests & `src/data/`): comment-stripped, blank-line-excluded SLOC & file count.
2. **Tests** (`src/**/__tests__`, `*.test.*`, `*.spec.*`, and `tests/`): SLOC, file count, and **Test-to-App ratio** (e.g., `1.8x`).
3. **CI & Config** (`.github/` non-Markdown configs/workflows, `scripts/`, `.githooks/`, root configs, `src/data/`): non-blank lines (with `#` comments stripped for YAML/shell/PS1) & GitHub Actions workflow count.
4. **Docs & Agent Rules** (`AGENTS.md`, `CLAUDE.md`, `docs/`, `.agents/`, `.claude/`, `.gemini/`, `*.md`): non-blank lines & file count — strictly separated from production SLOC.
5. **Agentic Layer** (`skills-lock.json`, `.agents/`, `docs/agents/`): live counts of pinned Agent Skills, subagents, commands, doc helpers, and automation templates.
6. **Excluded Generated / Vendor Files** (`package-lock.json`, `skills-lock.json`, `LICENSE`, plus lockfile/minified/binary guards): reported honestly in `metrics.json` and `$GITHUB_STEP_SUMMARY`, never added to SLOC or other category totals.

On `pull_request` to `main`, `.github/workflows/loc-badge.yml` runs read-only (`permissions: { contents: read }`) and prints the full breakdown table to `$GITHUB_STEP_SUMMARY`. On `push` to `main` (and `workflow_dispatch`), it publishes `metrics.json` and 7 Shields.io Endpoint v1 JSON files to a fresh single-commit orphan `badges` branch (`permissions: { contents: write }`), powering auto-updating badges in `README.md` with zero bot commits to `main` and zero PATs/Gists.

---

## User Story

As a repository maintainer and external evaluator browsing `eshop-trust-checker`
I want transparent, auto-updating SLOC, test-ratio, docs/config, and agentic-layer badges in `README.md` plus a read-only PR breakdown summary
So that anyone can verify real application code size versus tests, configuration, documentation, and AI tooling without trusting inflated raw line counts or introducing unverified third-party CI binaries.

---

## Problem Statement

1. **GitHub language bars and raw line counts are misleading on modern agentic repositories:** Lockfiles (`package-lock.json`, `skills-lock.json`), verbatim `LICENSE` text, static JSON caches (`src/data/`), Markdown docs, and AI rules/plans distort naive line counts if not cleanly separated from production application code and tests.
2. **Third-party LOC CLIs and badge services add supply-chain risk:** External LOC binaries (`scc`, `tokei`, `cloc`) fall below the repository's `>=25k–50k` star bar and third-party hosted LOC badge endpoints (`sloc.xyz`, `ghloc.dev`, `tokei.rs`) introduce availability and privacy dependencies.
3. **Branch protection (`Protect main`) forbids bot commits to `main`:** Badge data must update automatically after merges to `main` without pushing commits to `main`, requiring PATs, or bloating git history.

---

## Solution Statement

1. **Phase 1 — Zero-Dependency Counter (`scripts/count-sloc.mjs`) & `package.json` Script:**
   - Implement `scripts/count-sloc.mjs` using only Node.js `>=22.18.0` built-ins (`node:fs`, `node:path`, `node:child_process`, `node:url`) with full JSDoc types for TypeScript `--strict` compatibility.
   - Include a deterministic state-machine comment stripper handling JS/TS/TSX/JSX (`//`, `/* */`, JSX `{/* */}`, single/double/template strings with nested `${...}`, regex literals containing `//` or `/*`), CSS (`/* */` + strings), and YAML/shell/PowerShell (`#` + strings + `<# ... #>`), while keeping Markdown headings intact.
   - Classify 100% of tracked files (`git ls-files -z`, with `--no-git` recursive scan for temp-dir tests) into 5 non-overlapping buckets (`app`, `tests`, `ciConfig`, `docsAgents`, `excluded`), plus live Agentic Layer counts (`skills-lock.json`, `.agents/agents/`, `.agents/commands/`, `docs/agents/`, `.agents/automations/`).
   - Emit deterministic `metrics.json` (no volatile timestamps), 7 Shields.io Endpoint v1 JSON files (`loc.json`, `loc-app.json`, `loc-tests.json`, `loc-ci-config.json`, `loc-docs-agents.json`, `agent-skills.json`, `agentic-layer.json`), and a Markdown summary table.
   - Add `"loc": "node scripts/count-sloc.mjs"` to `package.json` (`scripts` only).
2. **Phase 2 — Hardened Workflow (`.github/workflows/loc-badge.yml`), `README.md` Badges & Inventory:**
   - Create `.github/workflows/loc-badge.yml` with top-level `permissions: {}`, PR-only concurrency cancellation, and two least-privilege jobs using only 40-char SHA-pinned `actions/checkout@v7.0.1` (`persist-credentials: false`) and `actions/setup-node@v7.1.0` (Node `24`, zero `npm ci`):
     - `metrics-pr` (`if: github.event_name == 'pull_request'`, `permissions: { contents: read }`) — read-only metrics + `if: always()` `$GITHUB_STEP_SUMMARY`.
     - `publish-badges` (`if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'`, `permissions: { contents: write }`) — generates badges into `$RUNNER_TEMP/badges`, initializes a fresh single-commit orphan `badges` repo there, pushes `HEAD:refs/heads/badges` using `GIT_CONFIG_COUNT`/`http.<server>/.extraheader` env auth (never persisting token or writing to `main`), and publishes `if: always()` `$GITHUB_STEP_SUMMARY`.
   - Update `README.md` with the 3 top-row badges (`Code SLOC`, `AGENTS.md`, `Agent Skills`) and a compact **Codebase & Agentic Breakdown** badge strip backed by `https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/*.json`.
   - Update `docs/REPO_AND_HOSTING_CONFIG.md` (Section 4 `GITHUB_TOKEN` row and Section 5 Active Workflows Inventory table).
3. **Phase 3 — Offline Contract Tests & Full Validation:**
   - Create `tests/governance/count-sloc.test.ts` (comment stripping, JSX comments, URLs/regexes in strings, blank lines, category separation including both `src/**/__tests__` and `tests/`, agentic layer counts, Shields.io v1 schemas, CLI `--write-badges` / `--markdown-summary` in isolated `os.tmpdir()`).
   - Create `tests/workflows/loc-badge-workflow.test.ts` reusing `tests/helpers/workflow-yaml.ts` (triggers, official SHA-pinned actions only, least-privilege split permissions, `persist-credentials: false`, orphan `badges` branch push safety, zero `${{` inside `run:`, `if: always()` `$GITHUB_STEP_SUMMARY`, and `README.md` + `docs/REPO_AND_HOSTING_CONFIG.md` alignment).
   - Run all 4 required validation commands + local CLI probes.

---

## Out of Scope / Non-Goals

- **Not changing `Protect main` ruleset:** `.github/workflows/loc-badge.yml` is informational only and must NOT be added to required status checks.
- **Not touching `.github/PULL_REQUEST_TEMPLATE.md`:** Coordinated via Issue `#16` to avoid merge conflicts.
- **Not adding OpenSSF Scorecard workflow/badge:** Tracked separately in Issue `#51`.
- **Not using third-party LOC services/binaries/Actions:** No `sloc.xyz`, `ghloc.dev`, `codetabs.com`, `tokei.rs`, `scc`/`tokei`/`cloc` downloads, `llms.txt`, or `% AI-written` vanity badges.
- **Not adding external npm packages:** Zero edits to `dependencies`, `devDependencies`, `overrides`, `package-lock.json`, `"version"`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Not modifying runtime application code or automations:** No edits to `src/**` or `.agents/automations/**`.

---

## Feature Metadata

- **Feature Type**: New Capability (CI / Tooling / Documentation / Offline Contract Tests)
- **Estimated Complexity**: Medium
- **Primary Systems Affected**: `scripts/count-sloc.mjs`, `package.json` (`scripts` only), `.github/workflows/loc-badge.yml`, `README.md`, `docs/REPO_AND_HOSTING_CONFIG.md`, `tests/governance/count-sloc.test.ts`, `tests/workflows/loc-badge-workflow.test.ts`
- **Dependencies**: None (`#43` is already merged in `main`; zero new npm dependencies; zero external secrets or PATs)

---

## Related Work

- **Implements**: [GitHub Issue #49](https://github.com/tommardev/eshop-trust-checker/issues/49)
- **Back-references**:
  - `.agents/plans/issue-43-extract-workflow-yaml-helpers-and-tests-dir.md` — Established `tests/helpers/workflow-yaml.ts`, `tests/workflows/`, `tests/governance/`, and `package.json` test/lint globs reused here.
  - `.agents/plans/issue-44-repo-hosting-config-inventory-and-doc-drifts.md` — Created `docs/REPO_AND_HOSTING_CONFIG.md` Active Workflows Inventory updated here.
  - `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` — Established the `scripts/*.mjs` zero-dependency JSDoc-typed ESM + `isDirectExecution()` + `tests/governance/*.test.ts` pattern mirrored here.
- **Forward-references**:
  - Issue `#51` — Will add OpenSSF Scorecard workflow and README badge alongside the badges added here.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ THESE FILES BEFORE IMPLEMENTING!)

- `scripts/validate-commit-msg.mjs` (lines 1–60, 274–463) — Canonical pattern for zero-dependency ESM scripts under `scripts/`: JSDoc types (`@typedef`, `@param`, `@returns`), `execFileSync` (no shell interpolation), clean `runCli(argv)` export, and Windows/POSIX-safe `isDirectExecution()` guard.
- `package.json` (lines 12–23) — `engines.node` (`>=22.18.0`) and `scripts` block (`lint` covers `src tests`, `test` covers `src/**/*.test.ts`, `src/**/*.spec.ts`, `tests/**/*.test.ts`, `tests/**/*.spec.ts`). Add `"loc": "node scripts/count-sloc.mjs"` here without touching `"version"` or dependencies.
- `tsconfig.json` (lines 1–29) — `"strict": true`, `"allowJs": true`, `"allowImportingTsExtensions": true`. JSDoc annotations in `scripts/count-sloc.mjs` guarantee clean strict typecheck when imported from `tests/governance/count-sloc.test.ts`.
- `.github/workflows/ci.yml` (lines 14–70) — Verified 40-char commit SHAs for `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` (`persist-credentials: false`) and `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0` (`node-version: '24'`), PR-only concurrency cancellation, and `if: always()` `$GITHUB_STEP_SUMMARY` via `env:` + `tee -a "$GITHUB_STEP_SUMMARY"`.
- `.github/workflows/release-please.yml` (lines 11–79) — Canonical example of top-level `permissions: {}` with job-level `permissions`, `workflow_dispatch: {}`, and concise `if: always()` `$GITHUB_STEP_SUMMARY`.
- `.github/workflows/preview-smoke.yml` (lines 377–417) — Reference for sanitized Markdown table cells in `$GITHUB_STEP_SUMMARY` and strict repository/URL regex validation before GitHub API/Git calls.
- `tests/helpers/workflow-yaml.ts` (lines 1–295) — Shared helpers (`REPO_ROOT`, `SHA_PINNED_USES_REGEX`, `resolveRepoPath`, `readRepoText`, `readRepoJson`, `splitLines`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `hasMainBranchTarget`, `isBlankOrComment`).
- `tests/workflows/ci-workflow.test.ts` (lines 1–195, 296–350) — Exact assertion style for workflow contract tests (no tabs, trigger branches, least-privilege permissions, SHA pinning, `persist-credentials: false`, zero `${{` inside `run:`, `if: always()` summary step).
- `tests/governance/commit-msg-validator.test.ts` (lines 1–26, 392–456) — Exact pattern for testing a `scripts/*.mjs` module directly AND via `spawnSync(process.execPath, [...])` in an isolated `os.tmpdir()` directory cleaned up in `finally`.
- `tests/governance/governance.test.ts` (lines 92–114, 179–238) — Critical README invariants that MUST remain green: zero raw email addresses (`/@[a-z0-9.-]+\.[a-z]{2,}/i`), zero template placeholders, preserve `<!-- x-release-please-version -->`, License/Issues/Last Commit/CI/CodeQL badges, and all 5 governance links.
- `README.md` (lines 1–16, 61–106) — Hero badge row (`lines 3–13`), Commands block (`lines 69–90`), and `## 🤖 AI Agentic Workflow` (`lines 94–105`) where the compact **Codebase & Agentic Breakdown** badge strip fits naturally.
- `docs/REPO_AND_HOSTING_CONFIG.md` (lines 57–81) — Section 4 (`GITHUB_TOKEN` row, line 66) and Section 5 (`Active Workflows Inventory`, lines 70–80).
- `skills-lock.json` (lines 1–25, 650–656) — Top-level `{ "skills": { "<name>": { ... } }, "version": 2 }` schema used to count pinned Agent Skills (`Object.keys(parsed.skills).length`).

### New Files to Create

- `scripts/count-sloc.mjs` — Pure Node.js (`>=22.18.0`) zero-dependency SLOC, config/docs line, and agentic-layer metrics counter + Shields.io Endpoint v1 JSON generator + CLI entrypoint.
- `.github/workflows/loc-badge.yml` — Hardened informational GitHub Actions workflow (`metrics-pr` read-only PR summary job + `publish-badges` single-commit orphan `badges` branch job on `push`/`workflow_dispatch`).
- `tests/governance/count-sloc.test.ts` — 100% offline unit & CLI test suite for `scripts/count-sloc.mjs` and `package.json` `"loc"` script.
- `tests/workflows/loc-badge-workflow.test.ts` — 100% offline contract test suite for `.github/workflows/loc-badge.yml`, `README.md` metrics badges, and `docs/REPO_AND_HOSTING_CONFIG.md` workflow inventory.

### Relevant Documentation (READ BEFORE IMPLEMENTING!)

- `docs/agents/conventions.md` (lines 43–54) — Pre-1.0 versioning rules and mandatory GitHub Actions `if: always()` `$GITHUB_STEP_SUMMARY` with `env:`-passed expressions.
- `docs/agents/security.md` (lines 37–44) — CI/CD workflow hardening (40-char SHA pinning with `# vX.Y.Z`, least-privilege `permissions`, `persist-credentials: false`, explicit `timeout-minutes`, never `pull_request_target`).
- `docs/agents/testing.md` (lines 9–47) — `tests/workflows/`, `tests/governance/`, `tests/helpers/` layout, explicit `.ts`/`.mjs` relative import extensions, and mandatory offline test policy.
- [Shields.io Endpoint Badge Specification](https://shields.io/badges/endpoint-badge) — `schemaVersion: 1`, `label`, `message`, `color` JSON contract.
- [GitHub Docs: Adding a job summary](https://docs.github.com/actions/using-workflows/workflow-commands-for-github-actions#adding-a-job-summary) — `$GITHUB_STEP_SUMMARY` Markdown formatting.

### Patterns to Follow

**Zero-Dependency ESM Script (`scripts/validate-commit-msg.mjs:1-10, 434-463`):**
- Pure `node:*` imports only, JSDoc typedefs/annotations on all exports, `execFileSync` (never `execSync`), exported pure functions + `runCli(argv)`, and Windows/POSIX-safe `isDirectExecution()` guard.

**SHA-Pinned Workflow Actions (`.github/workflows/ci.yml:31, 37`):**
```yaml
- name: Checkout repository
  uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with:
    persist-credentials: false

- name: Setup Node.js
  id: setup-node
  uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
  with:
    node-version: '24'
```

**Native `node --test` Imports Under `tests/` (`tests/governance/commit-msg-validator.test.ts:1-16`):**
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ... } from '../../scripts/count-sloc.mjs';
import { REPO_ROOT, resolveRepoPath } from '../helpers/workflow-yaml.ts';
```

---

## IMPLEMENTATION PLAN

Phases run strictly in order: Phase 1 builds and verifies the core zero-dependency counter and `package.json` command; Phase 2 wires the GitHub Actions workflow, `README.md` badges, and hosting inventory docs; Phase 3 adds comprehensive offline unit/contract tests and runs full validation.

### Phase 1: Zero-Dependency SLOC & Agentic Metrics Engine

**Tasks:**
- Create `scripts/count-sloc.mjs` with state-machine comment stripping, deterministic file classification, agentic layer introspection, Shields.io Endpoint v1 badge generation, Markdown summary rendering, and CLI flags (`--json`, `--write-badges`, `--markdown-summary`, `--json-out`, `--root`, `--no-git`).
- Add `"loc": "node scripts/count-sloc.mjs"` to `package.json` (`scripts` only).

### Phase 2: Hardened Workflow, README Badges & Operations Inventory

**Depends on:** Phase 1 (workflow invokes `node scripts/count-sloc.mjs` with `--write-badges` and `--markdown-summary`)

**Tasks:**
- Create `.github/workflows/loc-badge.yml` with split least-privilege jobs (`metrics-pr` with `contents: read`; `publish-badges` with `contents: write` publishing a single-commit orphan `badges` branch using env-injected `GIT_CONFIG_*` auth and `persist-credentials: false`), official SHA-pinned actions only, and `if: always()` `$GITHUB_STEP_SUMMARY` on both jobs.
- Update `README.md` with the 3 top-row badges (`Code SLOC`, `AGENTS.md`, `Agent Skills`), `npm run loc` in the Commands snippet, and the compact live **Codebase & Agentic Breakdown** badge strip.
- Update `docs/REPO_AND_HOSTING_CONFIG.md` Section 4 (`GITHUB_TOKEN`) and Section 5 (`Active Workflows Inventory`).

### Phase 3: Offline Contract Tests & Full Validation

**Depends on:** Phase 1 and Phase 2

**Tasks:**
- Create `tests/governance/count-sloc.test.ts` testing comment stripping, JSX comments, strings/regexes with `https://` and `/*`, blank lines, category separation (`src/**/__tests__` and `tests/`), agentic layer counts, Shields.io v1 schemas, and isolated `os.tmpdir()` CLI runs.
- Create `tests/workflows/loc-badge-workflow.test.ts` testing `.github/workflows/loc-badge.yml` security/structure invariants, `README.md` badge links, and `docs/REPO_AND_HOSTING_CONFIG.md` inventory alignment.
- Run all 4 required validation commands and local CLI smoke probes.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently testable.

### 1. CREATE `scripts/count-sloc.mjs`

- **IMPLEMENT**: Create a pure Node.js (`>=22.18.0`) zero-dependency ESM module with complete JSDoc annotations (clean under `tsc --strict` with `allowJs: true`) exporting:
  1. **Constants:**
     - `BADGE_FILENAMES = ['loc.json', 'loc-app.json', 'loc-tests.json', 'loc-ci-config.json', 'loc-docs-agents.json', 'agent-skills.json', 'agentic-layer.json']`
     - `EXCLUDED_EXACT_FILES = new Set(['package-lock.json', 'skills-lock.json', 'LICENSE', 'pnpm-lock.yaml', 'yarn.lock'])`
     - `BINARY_OR_MINIFIED_REGEX = /(?:\.min\.(?:js|css)|\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip|gz|tar|mp4|webm|svgz))$/i`
     - `WORKFLOW_FILE_REGEX = /^\.github\/workflows\/[^/]+\.ya?ml$/i`
  2. **`normalizeRelPath(filePath)`:**
     - Replaces `\` with `/`, strips leading `./`, and trims whitespace.
  3. **`classifyFile(filePath)` -> `'app' | 'tests' | 'ciConfig' | 'docsAgents' | 'excluded'`:**
     - Strict non-overlapping precedence (matches 100% of tracked repository files):
       1. `excluded`: `EXCLUDED_EXACT_FILES.has(baseOrRel)` (check exact repo-relative path for root `package-lock.json`, `skills-lock.json`, `LICENSE`, `pnpm-lock.yaml`, `yarn.lock`) OR `BINARY_OR_MINIFIED_REGEX.test(rel)`.
       2. `tests`: `/^tests\//.test(rel)` OR `/^src\/(?:.+\/)?__tests__\//.test(rel)` OR `/^src\/.+\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(rel)`.
       3. `app`: `/^src\//.test(rel)` AND NOT `/^src\/data\//.test(rel)`.
       4. `docsAgents`: `/^(?:docs|\.agents|\.claude|\.gemini)\//.test(rel)` OR `rel === '.github/copilot-instructions.md'` OR `/\.md$/i.test(rel)`.
       5. `ciConfig`: all remaining tracked files (`.github/workflows/*`, `.github/ISSUE_TEMPLATE/*`, `src/data/*`, `scripts/*`, `.githooks/*`, root configs such as `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.js`, `postcss.config.js`, `.eslintrc.json`, `.gitignore`, `.gitattributes`, `.env.example`, `release-please-config.json`, `.release-please-manifest.json`).
  4. **`stripJsLikeComments(source, { allowJsx = false, allowLineComments = true, allowRegex = true })`:**
     - Deterministic character-by-character state machine preserving every `\n` so line boundaries stay accurate:
       - Handles single-quoted `'...'` and double-quoted `"..."` strings with `\` escape handling (so `"https://example.com"` and `'/* literal */'` remain intact code).
       - Handles template literals `` `...` `` with `\` escapes and nested `${ ... }` expressions using a `templateBraceStack` (so `` `https://a.lt/${/* comment */ id}` `` strips only the comment inside `${...}` while preserving `https://a.lt/` and `id`).
       - Handles JS/TS regex literals (`/.../`) when `allowRegex` is `true` and `/` is not `//` or `/*`, tracking `canStartRegex` from the previous non-whitespace token (`true` at start or after `= ( [ { , ; : ? ! & | ^ ~ + - * % < >` or keywords `return|throw|case|in|of|typeof|void|delete|new|yield|await|else|do`; `false` after other identifiers, numbers, `) ] }`, strings, or template closings) and tracking `[...]` character classes + `\` escapes inside regexes.
       - Handles `// ...` line comments (when `allowLineComments` is `true`) until `\n` (preserving `\n`).
       - Handles `/* ... */` multi-line block comments (preserving internal `\n`s).
       - Handles **JSX comments `{/* ... */}`** when `allowJsx` is `true`: upon seeing `{` in code state, look ahead skipping whitespace, `/* ... */` blocks, and `// ...\n` comments; if at least one comment was skipped AND the next non-whitespace character is `}`, consume the entire `{ ... }` span, emitting only its internal `\n` characters (leaving blank lines that are excluded from SLOC). Real empty braces `{}` have `sawComment === false` and are preserved as code!
  5. **`stripHashComments(source, { allowPowerShellBlock = false })`:**
     - For `.yml`, `.yaml`, `.sh`, `.ps1`, `.gitignore`, `.gitattributes`, `.env.example`, `.githooks/commit-msg`:
     - Strips unquoted `# ...` to end of line while preserving `#` inside `'...'` and `"..."` strings (handling `\` escapes in double quotes; `''` / `` ` `` in PS1).
     - When `allowPowerShellBlock` is `true` (`.ps1`), also strips `<# ... #>` multi-line block comments while preserving internal `\n`s.
  6. **`stripComments(source, filePath)` & `countSloc(source, filePath)`:**
     - Dispatches by extension/basename:
       - `.tsx`, `.jsx` -> `stripJsLikeComments(src, { allowJsx: true, allowLineComments: true, allowRegex: true })`
       - `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` -> `stripJsLikeComments(src, { allowJsx: false, allowLineComments: true, allowRegex: true })`
       - `.css` -> `stripJsLikeComments(src, { allowJsx: false, allowLineComments: false, allowRegex: false })`
       - `.ps1` -> `stripHashComments(src, { allowPowerShellBlock: true })`
       - `.yml`, `.yaml`, `.sh`, `.gitignore`, `.gitattributes`, `.env.example`, or basename `commit-msg` -> `stripHashComments(src, { allowPowerShellBlock: false })`
       - `.json`, `.md`, and other text -> no comment stripping (count non-blank lines; preserves Markdown `#` headings).
     - Normalizes `\r\n` / `\r` to `\n`, computes `totalLines` (0 for empty string, else count of newline-delimited lines ignoring a single trailing newline), and `sloc` (count of lines where `line.trim().length > 0` after comment stripping).
  7. **`formatCompactNumber(value)` & `formatRatio(testsSloc, appSloc)`:**
     - `formatCompactNumber(n)`: `< 1000` -> `String(n)`; `1000–999999` -> `${(n / 1000).toFixed(1)}k` (e.g., `2940` -> `'2.9k'`, `6900` -> `'6.9k'`); `>= 1000000` -> `${(n / 1000000).toFixed(1)}M`.
     - `formatRatio(testsSloc, appSloc)`: returns numeric ratio `appSloc > 0 ? Number((testsSloc / appSloc).toFixed(2)) : 0` and label string `${(appSloc > 0 ? testsSloc / appSloc : 0).toFixed(1)}x`.
  8. **`countAgenticLayer({ files, skillsLockContent })`:**
     - Parses `skillsLockContent` JSON safely (`skills` object keys count -> `pinnedSkills`, `0` if missing/invalid).
     - Counts from normalized `files`:
       - `agents`: `/^\.agents\/agents\/[^/]+\.md$/i`
       - `commands`: `/^\.agents\/commands\/[^/]+\.md$/i`
       - `docHelpers`: `/^docs\/agents\/[^/]+\.md$/i`
       - `automations`: `/^\.agents\/automations\/.+sidecar\.template\.json$/i`
       - `plans`: `/^\.agents\/plans\/issue-\d+-.*\.md$/i`
  9. **`listRepoFiles(repoRoot, { useGit = true })`:**
     - When `useGit` is `true`, runs `execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' })`, splits on `\0`, filters empty entries, normalizes, and sorts deterministically (`a.localeCompare(b, 'en')`).
     - When `useGit` is `false`, walks `repoRoot` recursively with `readdirSync(..., { withFileTypes: true })`, skipping `.git`, `node_modules`, `.next`, `worktrees`, `.agents/skills`, `.agents/scratch`, `.claude/skills`, `coverage`, `dist`, `out`, and sorting deterministically.
  10. **`computeMetrics({ repoRoot, files, fileContents, useGit = true })`:**
      - Deterministic output object (`schemaVersion: 1`, **no volatile timestamps**):
        ```js
        {
          schemaVersion: 1,
          code: { sloc, files, testToAppRatio, testToAppRatioLabel },
          categories: {
            app: { sloc, totalLines, files },
            tests: { sloc, totalLines, files },
            ciConfig: { lines, totalLines, files, workflows },
            docsAgents: { lines, totalLines, files },
          },
          agenticLayer: { pinnedSkills, agents, commands, docHelpers, automations, plans },
          excluded: { files, totalLines, entries: [{ path, totalLines }] },
        }
        ```
      - Note: `excluded.entries` is sorted by `path`, reporting each excluded file's `path` and `totalLines` for full transparency without adding them to `code` or `categories`.
      - When reading files from disk, skip missing files cleanly (e.g., if deleted in working tree before commit) and read UTF-8 text.
  11. **`buildBadgePayloads(metrics)`:**
      - Returns an object keyed by the 7 exact filenames in `BADGE_FILENAMES`, every payload conforming strictly to Shields.io Endpoint Schema v1 (`schemaVersion: 1`, `label`, `message`, `color`):
        - `'loc.json'`: `{ schemaVersion: 1, label: 'Code SLOC', message: `${compact(code.sloc)} (${compact(app.sloc)} app · ${compact(tests.sloc)} tests)`, color: '2563eb' }`
        - `'loc-app.json'`: `{ schemaVersion: 1, label: 'App Code', message: `${compact(app.sloc)} SLOC · ${app.files} files`, color: '0ea5e9' }`
        - `'loc-tests.json'`: `{ schemaVersion: 1, label: 'Tests', message: `${compact(tests.sloc)} SLOC (${code.testToAppRatioLabel}) · ${tests.files} files`, color: code.testToAppRatio >= 1 ? '16a34a' : code.testToAppRatio >= 0.5 ? 'ca8a04' : 'dc2626' }`
        - `'loc-ci-config.json'`: `{ schemaVersion: 1, label: 'CI & Config', message: `${compact(ciConfig.lines)} lines · ${ciConfig.workflows} workflows`, color: '64748b' }`
        - `'loc-docs-agents.json'`: `{ schemaVersion: 1, label: 'Docs & Agent Rules', message: `${compact(docsAgents.lines)} lines · ${docsAgents.files} files`, color: '8b5cf6' }`
        - `'agent-skills.json'`: `{ schemaVersion: 1, label: 'Agent Skills', message: `${agenticLayer.pinnedSkills} pinned`, color: '7c3aed' }`
        - `'agentic-layer.json'`: `{ schemaVersion: 1, label: 'Agentic Layer', message: `${agenticLayer.pinnedSkills} skills · ${agenticLayer.agents} agents · ${agenticLayer.commands} cmds · ${agenticLayer.docHelpers} helpers`, color: '7c3aed' }`
  12. **`writeBadgesDirectory(outDir, metrics)`:**
      - Calls `mkdirSync(outDir, { recursive: true })`.
      - Writes `metrics.json` and all 7 Shields.io endpoint JSON files (`JSON.stringify(obj, null, 2) + '\n'`).
  13. **`renderMarkdownSummary(metrics)`:**
      - Returns a concise, scannable Markdown breakdown with:
        - Main table: Category (`App Code`, `Tests`, `Code SLOC Total`, `CI & Config`, `Docs & Agent Rules`), Lines / SLOC, Files, Notes (e.g., Test-to-App ratio, workflow count).
        - Agentic Layer line/table: pinned skills (`skills-lock.json`), agents (`.agents/agents/`), commands (`.agents/commands/`), doc helpers (`docs/agents/`), automation templates (`.agents/automations/`).
        - Excluded Generated / Vendor Files section listing each excluded file (`package-lock.json`, `skills-lock.json`, `LICENSE`, etc.) and its raw line count with an explicit note that excluded files are never counted in SLOC.
  14. **`runCli(argv = process.argv.slice(2))` + `isDirectExecution()`:**
      - Supports `--json`, `--write-badges <dir>`, `--markdown-summary <file>`, `--json-out <file>`, `--root <dir>`, `--no-git`, `--help`.
      - Rejects unknown flags or missing option values with exit code `1` and clear stderr usage.
      - Default stdout output: `renderMarkdownSummary(metrics)` (or pretty `metrics.json` when `--json` is passed).
      - Uses the exact `isDirectExecution()` guard from `scripts/validate-commit-msg.mjs:434-463`.
- **PATTERN**: Mirror `scripts/validate-commit-msg.mjs` (pure Node built-ins, JSDoc types, `execFileSync`, `runCli`, `isDirectExecution`).
- **IMPORTS**: `node:child_process` (`execFileSync`), `node:fs` (`existsSync`, `mkdirSync`, `readdirSync`, `readFileSync`, `realpathSync`, `writeFileSync`), `node:path`, `node:url` (`fileURLToPath`).
- **GOTCHA**:
  1. Never use `execSync` — always `execFileSync('git', ['ls-files', '-z'], ...)`.
  2. Ensure `package-lock.json`, `skills-lock.json`, and `LICENSE` are strictly matched in `excluded` BEFORE `ciConfig`/`docsAgents`.
  3. Verify `tests/helpers/workflow-yaml.ts` is classified as `tests` (not `app` or `ciConfig`) because it is under `tests/`.
  4. Verify `src/data/*.json` is classified as `ciConfig` (not `app`) per Issue #49.
  5. Keep `metrics.json` completely deterministic (zero `Date.now()` / ISO timestamps).
- **VALIDATE**: `node scripts/count-sloc.mjs --json`
- **SATISFIES**: AC #1

### 2. UPDATE `package.json`

- **IMPLEMENT**: Add `"loc": "node scripts/count-sloc.mjs"` to `"scripts"` in `package.json` (lines 15–23), leaving `"version"`, `"dependencies"`, `"devDependencies"`, `"overrides"`, and all metadata completely untouched.
- **PATTERN**: `package.json:15-23` existing scripts block.
- **IMPORTS**: N/A (JSON).
- **GOTCHA**: Never modify `"version"` (`"0.1.5"`), `dependencies`, `devDependencies`, or `package-lock.json`. Verify `tests/governance/governance.test.ts` and `tests/governance/commit-msg-validator.test.ts` still pass untouched.
- **VALIDATE**: `npm run loc`
- **SATISFIES**: AC #1

### 3. CREATE `.github/workflows/loc-badge.yml`

- **IMPLEMENT**: Create `.github/workflows/loc-badge.yml` with spaces (zero tabs), top-level `permissions: {}`, PR-only concurrency cancellation, and two strictly separated jobs:
  - **Name:** `LOC & Agentic Metrics`
  - **Triggers (`on:`):**
    - `push`: `branches: [main]`
    - `pull_request`: `branches: [main]`
    - `workflow_dispatch: {}`
  - **Concurrency:**
    ```yaml
    concurrency:
      group: ${{ github.workflow }}-${{ github.ref }}
      cancel-in-progress: ${{ github.event_name == 'pull_request' }}
    ```
  - **Job 1: `metrics-pr` (`name: Metrics Preview (PR)`):**
    - `if: github.event_name == 'pull_request'`
    - `runs-on: ubuntu-latest`
    - `timeout-minutes: 5`
    - `permissions: { contents: read }` (strictly read-only — zero write permissions on PRs)
    - Steps:
      1. `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` (`persist-credentials: false`)
      2. `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0` (`id: setup-node`, `node-version: '24'`)
      3. `Compute SLOC and agentic metrics` (`id: metrics`): runs `node scripts/count-sloc.mjs --markdown-summary "$RUNNER_TEMP/metrics-summary.md" --json-out "$RUNNER_TEMP/metrics.json"`
      4. `Summarize run` (`if: always()`): passes `EVENT_NAME`, `NODE_VERSION`, `METRICS_OUTCOME`, `SUMMARY_FILE` via `env:` (ZERO `${{ ... }}` in `run:`), writes trigger/mode (`read-only PR preview — badges branch not modified`), outcome table, and appends `$SUMMARY_FILE` if present via `tee -a "$GITHUB_STEP_SUMMARY"`.
  - **Job 2: `publish-badges` (`name: Publish Metrics Badges`):**
    - `if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'`
    - `runs-on: ubuntu-latest`
    - `timeout-minutes: 5`
    - `permissions: { contents: write }`
    - Steps:
      1. `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` (`persist-credentials: false`)
      2. `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0` (`id: setup-node`, `node-version: '24'`)
      3. `Generate metrics and badge JSONs` (`id: metrics`): runs `node scripts/count-sloc.mjs --write-badges "$RUNNER_TEMP/badges" --markdown-summary "$RUNNER_TEMP/metrics-summary.md"`
      4. `Publish single-commit orphan badges branch` (`id: publish`):
         - `env:` passes `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`, `GITHUB_REPOSITORY: ${{ github.repository }}`, `GITHUB_SERVER_URL: ${{ github.server_url }}`, `GITHUB_SHA: ${{ github.sha }}`, `BADGES_DIR: ${{ runner.temp }}/badges`.
         - `run:` shell script:
           - Validates `GITHUB_REPOSITORY` (`^[\w.-]+/[\w.-]+$`), `GITHUB_SERVER_URL` (`^https://`), non-empty `GITHUB_TOKEN`, and `BADGES_DIR` containing `metrics.json` and `loc.json`.
           - Creates a fresh isolated git repo inside `"$BADGES_DIR"` (`git init --initial-branch=badges`), configures `user.name "github-actions[bot]"` and `user.email "41898282+github-actions[bot]@users.noreply.github.com"`, stages only the JSON files (`git add -- *.json`), creates a single root commit (`git commit -m "chore(badges): update SLOC and agentic metrics for ${SHORT_SHA}"`), computes `AUTH_HEADER` from `x-access-token:${GITHUB_TOKEN}` with `base64 -w 0` (never echoed), and runs:
             ```bash
             GIT_CONFIG_COUNT=1 \
             GIT_CONFIG_KEY_0="http.${GITHUB_SERVER_URL}/.extraheader" \
             GIT_CONFIG_VALUE_0="AUTHORIZATION: basic ${AUTH_HEADER}" \
             git push --force "${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}.git" HEAD:refs/heads/badges
             ```
           - Never touches `main` or the checked-out repository `.git/` directory!
      5. `Summarize run` (`if: always()`): passes `EVENT_NAME`, `NODE_VERSION`, `METRICS_OUTCOME`, `PUBLISH_OUTCOME`, `SUMMARY_FILE`, `GITHUB_SHA` via `env:` (ZERO `${{ ... }}` in `run:`), writes trigger/mode (`publish single-commit orphan badges branch`), step outcomes, and appends `$SUMMARY_FILE` if present via `tee -a "$GITHUB_STEP_SUMMARY"`.
- **PATTERN**: Mirror `.github/workflows/ci.yml:14-70` and `.github/workflows/release-please.yml:11-79` (exact action SHAs, `permissions: {}`, `persist-credentials: false`, `env:`-only expressions, `if: always()` `$GITHUB_STEP_SUMMARY`).
- **IMPORTS**: Only official SHA-pinned `actions/checkout` and `actions/setup-node` (zero `npm ci`, zero third-party actions).
- **GOTCHA**:
  1. Never inline `${{ ... }}` inside any `run:` block! Pass every GitHub expression via `env:`.
  2. Never use `pull_request_target` or `write-all`.
  3. Never push to `main` — strictly `HEAD:refs/heads/badges`.
  4. Never echo `$GITHUB_TOKEN` or `$AUTH_HEADER`.
  5. Keep `if: always()` on both jobs' `Summarize run` steps, and ensure `SUMMARY_FILE` is read defensively (`if [ -f "$SUMMARY_FILE" ]; then ... fi`) in case `metrics` failed before creating it.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const y=fs.readFileSync('.github/workflows/loc-badge.yml','utf8'); if(y.includes('\t')||y.includes('pull_request_target')||!y.includes('HEAD:refs/heads/badges')||!y.includes('GITHUB_STEP_SUMMARY')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #3, AC #4, AC #5, AC #6

### 4. UPDATE `README.md`

- **IMPLEMENT**:
  1. **Top hero badge row (`README.md:3-13`):** Add the 3 concise badges cleanly alongside the existing badges (preserving `<!-- x-release-please-version -->` and all existing badges untouched):
     ```markdown
     [![Code SLOC](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/loc.json)](#codebase--agentic-breakdown)
     [![AGENTS.md](https://img.shields.io/badge/AGENTS.md-AAIF%20standard-6366f1)](AGENTS.md)
     [![Agent Skills](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/agent-skills.json)](skills-lock.json)
     ```
  2. **Commands snippet (`README.md:69-90`):** Optionally add `# Patikrinti SLOC ir agentinio sluoksnio metrikas` / `npm run loc` so local developers know how to run the counter directly.
  3. **Compact live breakdown strip inside `## 🤖 AI Agentic Workflow` (`README.md:94-106`):** Add a concise `### Codebase & Agentic Breakdown` subsection right after the skills restore command:
     ```markdown
     ### Codebase & Agentic Breakdown

     [![App Code](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/loc-app.json)](src/)
     [![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/loc-tests.json)](tests/)
     [![CI & Config](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/loc-ci-config.json)](.github/workflows/)
     [![Docs & Agent Rules](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/loc-docs-agents.json)](AGENTS.md)
     [![Agentic Layer](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/agentic-layer.json)](skills-lock.json)

     Auto-updated on every merge to `main` via [`scripts/count-sloc.mjs`](scripts/count-sloc.mjs) (`npm run loc`) and the single-commit orphan `badges` branch (zero bot commits to `main`). Generated/vendor files (`package-lock.json`, `skills-lock.json`, `LICENSE`) are explicitly excluded from SLOC.
     ```
- **PATTERN**: Match existing badge Markdown syntax in `README.md:3-13` and section tone in `README.md:94-105`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**:
  1. Do NOT introduce any string matching `RAW_EMAIL_PATTERN` (`/@[a-z0-9.-]+\.[a-z]{2,}/i`) or `PLACEHOLDER_PATTERN` (`tests/governance/governance.test.ts:30-31`).
  2. Do NOT alter `<!-- x-release-please-version -->` (`README.md:4`), existing badges, or governance links (`LICENSE`, `COMMERCIAL_LICENSE.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`).
  3. Verify the anchor `#codebase--agentic-breakdown` matches GitHub's heading slug for `### Codebase & Agentic Breakdown`.
- **VALIDATE**: `node --test "tests/governance/governance.test.ts"`
- **SATISFIES**: AC #7

### 5. UPDATE `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**:
  1. In **Section 4 (`Environment Variables & Secrets Matrix`, line 66)**: update the `GITHUB_TOKEN` purpose cell to also mention `.github/workflows/loc-badge.yml` (publishes single-commit orphan `badges` branch on `push`/`workflow_dispatch`).
  2. In **Section 5 (`Active Workflows Inventory`, lines 70–80)**: update the intro count from `4 active workflows` to `5 active workflows` and append the row for `.github/workflows/loc-badge.yml`:
     ```markdown
     | [`.github/workflows/loc-badge.yml`](../.github/workflows/loc-badge.yml) | `LOC & Agentic Metrics` | `push` & `pull_request` (`main`), `workflow_dispatch` | `Metrics Preview (PR)`, `Publish Metrics Badges` | No (informational) | Zero-dependency SLOC & agentic metrics summary on PRs (`contents: read`) and Shields.io badge JSON publishing to single-commit orphan `badges` branch on `main` (`contents: write`) |
     ```
- **PATTERN**: Exact Markdown table formatting of `docs/REPO_AND_HOSTING_CONFIG.md:57-80`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Zero secrets, tokens, emails, or personal OS paths (Section 0 Zero-Secrets Policy). Because this touches `docs/`, the PR commit message MUST include a standalone `Context:` heading + `- ...` bullet per `.githooks/commit-msg`!
- **VALIDATE**: `node -e "const s=require('node:fs').readFileSync('docs/REPO_AND_HOSTING_CONFIG.md','utf8'); if(!s.includes('.github/workflows/loc-badge.yml')||!s.includes('5 active workflows')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #9

### 6. CREATE `tests/governance/count-sloc.test.ts`

- **IMPLEMENT**: Create a 100% offline unit & CLI test suite (`node:test` + `node:assert/strict`) importing exported functions from `../../scripts/count-sloc.mjs` and `REPO_ROOT` / `resolveRepoPath` from `../helpers/workflow-yaml.ts`. Include **zero** external network, DNS, TLS, or HTTP calls.
  - Cover all required behaviors and edge cases:
    1. **Comment stripping & blank-line exclusion (`stripComments` / `countSloc`):**
       - Single-line `//` comments (full-line and trailing inline `const a = 1; // note`).
       - Multi-line `/* ... */` and JSDoc `/** ... */` block comments (including trailing code after `*/` on the same line: `/* comment */ const b = 2;`).
       - **JSX comments** in `.tsx` / `.jsx`: single-line `{/* comment */}`, multi-line `{/* \n comment \n */}`, consecutive `{/* a */ /* b */}`, while keeping real empty braces `const obj = {};` and inline JSX `{/* keep */ title}` counted!
       - **URLs & comment-like tokens inside strings/templates/regexes (anti-false-positive):**
         - Double-quoted `"https://example.com/a/*b*/"`
         - Single-quoted `'http://localhost//test'`
         - Template literals `` `https://rdap.domreg.lt/${/* comment */ domain}` ``
         - Escaped quotes `"escaped \" // still string"`
         - Regex literals `/^https?:\/\/[^/]+/` and `/\/\*[\s\S]*?\*\//` vs division `const ratio = a / b; // trailing comment`
       - CSS `/* ... */` comments while preserving `url("https://example.com/a.png")`.
       - YAML / shell / PowerShell `#` comments (preserving `'# inside quotes'` and stripping unquoted `# comment` + PS1 `<# ... #>`).
       - Markdown `# Heading` preserved as non-blank line; blank lines excluded.
    2. **Category separation (`classifyFile`):**
       - App Code: `src/app/page.tsx`, `src/lib/audit-engine.ts`, `src/components/SearchBar.tsx`, `src/types/audit.ts`, `src/app/globals.css` -> `'app'`.
       - Tests (both `src/**/__tests__` AND `tests/` for `#43` compatibility): `src/lib/__tests__/checkers.test.ts`, `src/app/api/check/route.spec.ts`, `tests/workflows/ci-workflow.test.ts`, `tests/governance/governance.test.ts`, `tests/helpers/workflow-yaml.ts` -> `'tests'`.
       - CI & Config: `.github/workflows/ci.yml`, `src/data/vvtat-blocked-cache.json`, `scripts/count-sloc.mjs`, `.githooks/commit-msg`, `package.json`, `tsconfig.json` -> `'ciConfig'`.
       - Docs & Agent Rules: `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, `.agents/commands/commit.md`, `.agents/automations/antigravity/sync-automations.ps1`, `.claude/references/conventions.md`, `.gemini/skills/commit/SKILL.md`, `.github/copilot-instructions.md` -> `'docsAgents'`.
       - Excluded: `package-lock.json`, `skills-lock.json`, `LICENSE`, `pnpm-lock.yaml`, `yarn.lock`, `public/vendor.min.js` -> `'excluded'`.
       - Windows backslash normalization (`src\\lib\\__tests__\\foo.test.ts` -> `'tests'`).
    3. **Metrics, Agentic Layer & Shields.io Endpoint JSONs (`computeMetrics`, `buildBadgePayloads`, `renderMarkdownSummary`):**
       - Synthetic in-memory/temp fixture repo testing exact SLOC math, Test-to-App ratio (`1.5x`), workflow count, excluded file reporting (present in `excluded`, absent from `code`/`categories`), and `skills-lock.json` + `.agents/agents/` + `.agents/commands/` + `docs/agents/` counts.
       - Live repository sanity run (`computeMetrics({ repoRoot: REPO_ROOT })`): asserts deterministic output across 2 consecutive calls (`assert.deepStrictEqual`), `app.sloc > 0`, `tests.sloc > 0`, `ciConfig.workflows >= 5`, `agenticLayer.pinnedSkills > 0`, `excluded.entries` includes `package-lock.json`, `skills-lock.json`, and `LICENSE`, and all 7 Shields.io payloads have `schemaVersion === 1`, non-empty `label`, `message`, `color`.
    4. **CLI subprocess & `package.json` contract (isolated `os.tmpdir()`):**
       - Runs `spawnSync(process.execPath, [SCRIPT_PATH, '--root', tmpRepo, '--no-git', '--write-badges', outDir, '--markdown-summary', summaryPath, '--json'])`, verifies exit `0`, verifies `metrics.json` + all 7 badge JSON files exist and parse cleanly, verifies Markdown summary contains breakdown + Excluded section, and verifies invalid flags exit `1`. Clean up `tmpDir` in `finally`.
       - Asserts `package.json` defines `"loc": "node scripts/count-sloc.mjs"`.
- **PATTERN**: Mirror `tests/governance/commit-msg-validator.test.ts:1-26, 392-456`.
- **IMPORTS**: `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, `node:os`, `node:path`, `../../scripts/count-sloc.mjs`, `../helpers/workflow-yaml.ts`.
- **GOTCHA**: Keep relative import extensions explicit (`.mjs` and `.ts`); never use `@/*` aliases under `tests/`; clean up all `os.tmpdir()` scratch directories in `finally`.
- **VALIDATE**: `node --test "tests/governance/count-sloc.test.ts"`
- **SATISFIES**: AC #2

### 7. CREATE `tests/workflows/loc-badge-workflow.test.ts`

- **IMPLEMENT**: Create a 100% offline workflow & docs contract test suite (`node:test` + `node:assert/strict`) reusing `tests/helpers/workflow-yaml.ts` (zero external network/DNS/TLS/HTTP calls):
  1. **Triggers & YAML hygiene:**
     - `.github/workflows/loc-badge.yml` exists, contains zero tabs, never uses `pull_request_target`, sets `name: LOC & Agentic Metrics`, and defines `on:` with `push` (`branches: main`), `pull_request` (`branches: main`), and `workflow_dispatch`.
     - `concurrency` uses `${{ github.workflow }}-${{ github.ref }}` and `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.
  2. **Least-privilege permissions & job split:**
     - Top-level `permissions: {}` (never `write-all`).
     - Exact two jobs: `metrics-pr` and `publish-badges`, both on `ubuntu-latest` with explicit `timeout-minutes: 5`.
     - `metrics-pr` guards `if: github.event_name == 'pull_request'` and grants ONLY `contents: read` (zero `: write` permissions inside `metrics-pr`).
     - `publish-badges` guards `if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'` and grants ONLY `contents: write`.
  3. **Official SHA-pinned actions only (zero third-party actions / zero `npm ci`):**
     - Every `uses:` matches `SHA_PINNED_USES_REGEX` (40-char commit SHA + `# vX.Y.Z`).
     - Every `uses:` starts strictly with `uses: actions/checkout@` or `uses: actions/setup-node@` (exactly 2 checkouts + 2 setup-nodes = 4 `uses:` total; zero third-party Marketplace actions).
     - Every `actions/checkout` step sets `persist-credentials: false`, and every `actions/setup-node` step sets `node-version: '24'`.
     - Zero `npm ci` / `npm install` / `curl` / `wget` downloads inside any `run:` block.
  4. **Orphan `badges` branch safety & token hygiene:**
     - `publish-badges` initializes an orphan/initial `badges` branch in a temp directory (`$BADGES_DIR` / `RUNNER_TEMP`) and pushes strictly to `HEAD:refs/heads/badges` (never pushes to `main` or `HEAD:main`).
     - Uses `GIT_CONFIG_COUNT` / `http.${GITHUB_SERVER_URL}/.extraheader` env-based auth (never puts `$GITHUB_TOKEN` in a remote URL or echoes it).
  5. **`$GITHUB_STEP_SUMMARY` & expression-injection hygiene:**
     - Both `metrics-pr` and `publish-badges` include exactly 1 `if: always()` step writing to `$GITHUB_STEP_SUMMARY` with expressions passed via `env:`.
     - Zero `run:` blocks anywhere in `.github/workflows/loc-badge.yml` contain `${{`.
  6. **`README.md` & `docs/REPO_AND_HOSTING_CONFIG.md` alignment:**
     - `README.md` includes the 3 top-row badges (`Code SLOC`, `AGENTS.md`, `Agent Skills`) and all 5 breakdown endpoint badges (`loc-app.json`, `loc-tests.json`, `loc-ci-config.json`, `loc-docs-agents.json`, `agentic-layer.json`) pointing to `https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/`.
     - `docs/REPO_AND_HOSTING_CONFIG.md` documents `.github/workflows/loc-badge.yml` in Section 5 (`Active Workflows Inventory`).
- **PATTERN**: Mirror `tests/workflows/ci-workflow.test.ts` and `tests/workflows/codeql-workflow.test.ts`.
- **IMPORTS**: `node:test`, `node:assert/strict`, `node:fs`, `../helpers/workflow-yaml.ts`.
- **GOTCHA**: Keep all assertions strict and deterministic; verify `npm run lint` (which lints both `src` and `tests`) passes cleanly with zero ESLint issues.
- **VALIDATE**: `node --test "tests/workflows/loc-badge-workflow.test.ts"`
- **SATISFIES**: AC #8, AC #9

---

## TESTING STRATEGY

### Offline Deterministic Policy (Mandatory)

- **All unit and contract tests MUST run 100% deterministically offline in the sandbox.** Every existing checker/engine test mocks external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`), and all new tests in `tests/governance/count-sloc.test.ts` and `tests/workflows/loc-badge-workflow.test.ts` operate strictly on in-memory fixtures, local repository files, and isolated `os.tmpdir()` scratch directories with zero network requests.
- **Zero git/repo mutation in tests:** CLI tests use isolated `os.tmpdir()` directories (`--no-git`) and clean up in `finally`.

### Unit & Contract Tests

- `tests/governance/count-sloc.test.ts`:
  - Direct unit tests for `stripComments`, `countSloc`, `classifyFile`, `formatCompactNumber`, `formatRatio`, `countAgenticLayer`, `computeMetrics`, `buildBadgePayloads`, and `renderMarkdownSummary`.
  - Isolated subprocess CLI tests verifying `--write-badges`, `--markdown-summary`, `--json`, `--root`, `--no-git`, and error exit codes.
  - Live repo sanity + determinism assertion (two runs produce byte-identical JSON).
- `tests/workflows/loc-badge-workflow.test.ts`:
  - Full workflow YAML contract tests via `tests/helpers/workflow-yaml.ts` (triggers, permissions split, official SHA-pinned actions only, `persist-credentials: false`, orphan `badges` branch push safety, zero `${{` in `run:`, `if: always()` `$GITHUB_STEP_SUMMARY`).
  - `README.md` badge URLs + `docs/REPO_AND_HOSTING_CONFIG.md` inventory sync assertions.

### Edge Cases Checklist

- `//` and `/* */` inside `"..."`, `'...'`, and `` `...` `` strings (e.g., `https://example.com`, `'/* not comment */'`) are NOT stripped.
- Template literal `${ ... }` expressions containing comments strip the comment while preserving the surrounding template and expression code.
- Regex literals containing `//` or `/*` (e.g., `/^https?:\/\//`, `/\/\*.*\*\//`) are NOT stripped; division `a / b // comment` still strips `// comment`.
- Standalone single-line and multi-line JSX comments `{/* ... */}` are stripped cleanly without leaving `{}` counted as SLOC; real empty object literals `const x = {};` ARE counted.
- Both `src/**/__tests__/*.test.ts` and `tests/**/*.ts` (including `tests/helpers/*.ts`) are classified under `tests`, while `src/data/*.json` is classified under `ciConfig`, not `app`.
- `package-lock.json`, `skills-lock.json`, and `LICENSE` are strictly excluded from SLOC and reported only under `excluded`.
- `README.md` continues passing all existing `tests/governance/governance.test.ts` checks (zero raw emails, preserved `x-release-please-version` comment and governance links).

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

1. **Full 4-command validation suite** (in active worktree):
   - `npx tsc --noEmit --incremental false` (exits `0`; confirms JSDoc-typed `scripts/count-sloc.mjs` compiles cleanly when imported by `tests/governance/count-sloc.test.ts` under `--strict`)
   - `npm run lint` (exits `0`; checks both `src` and `tests` with 0 errors/warnings)
   - `npm test` (exits `0`; 100% offline across `src/**` and `tests/**`, including both new test files and existing `governance.test.ts`)
   - `npm run build` (exits `0`)
2. **Local CLI smoke probes:**
   - Run `npm run loc` -> verify clean Markdown breakdown table showing App Code, Tests + ratio, CI & Config, Docs & Agent Rules, Agentic Layer (`skills-lock.json` count), and Excluded files.
   - Run `node scripts/count-sloc.mjs --write-badges <temp-dir> --markdown-summary <temp-summary>` (inside `os.tmpdir()` and remove afterward) -> verify `metrics.json` and all 7 Shields.io v1 JSON files (`loc.json`, `loc-app.json`, `loc-tests.json`, `loc-ci-config.json`, `loc-docs-agents.json`, `agent-skills.json`, `agentic-layer.json`) are created and valid JSON.
3. **Diff hygiene check:**
   - Confirm zero edits to `src/**`, `.github/PULL_REQUEST_TEMPLATE.md`, `.agents/automations/**`, `package.json` `"version"`/`dependencies`/`devDependencies`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.

### Tier 2: External / Manual Owner Steps (Carry Into PR `## Manual Owner Actions`)

#### Before Merge
- None (informational workflow; requires zero new secrets, zero PATs, zero `Protect main` ruleset edits, and zero npm dependency approvals).

#### After Merge
1. Verify the first `LOC & Agentic Metrics` (`publish-badges`) run on `main` completes green and creates the single-commit orphan `badges` branch (`https://github.com/tommardev/eshop-trust-checker/tree/badges`) containing `metrics.json` and all 7 endpoint JSON files.
2. Open the repository homepage (`https://github.com/tommardev/eshop-trust-checker`) and confirm the 3 top-row badges (`Code SLOC`, `AGENTS.md`, `Agent Skills`) and 5 **Codebase & Agentic Breakdown** badges render with live values (allow 1–5 minutes for initial Shields.io cache population).

---

## ACCEPTANCE CRITERIA

- [ ] `scripts/count-sloc.mjs` exists (zero new dependencies, runnable via `npm run loc` or `node scripts/count-sloc.mjs`), outputs deterministic `metrics.json` covering App SLOC, Test SLOC + ratio, CI & Config, Docs & Agent Rules, Agentic Layer counts (`skills-lock.json`, `.agents/`, `docs/agents/`), and Excluded files, and supports `--write-badges <dir>` to emit all 7 Shields.io Endpoint v1 JSON files (`schemaVersion: 1`) plus `metrics.json`.
- [ ] `tests/governance/count-sloc.test.ts` runs 100% offline and verifies comment stripping (`//`, `/* */`, JSX `{/* */}`, strings/templates/regexes containing `https://` or `/*`), blank-line exclusion, category separation (supporting both `src/**/__tests__` and `tests/`), `skills-lock.json` / agentic layer counting, Shields.io payloads, and CLI flags.
- [ ] `.github/workflows/loc-badge.yml` uses **only** official 40-char SHA-pinned Actions (`actions/checkout`, `actions/setup-node`) with `persist-credentials: false`, zero third-party Marketplace Actions, zero external binary downloads, and zero `npm ci`.
- [ ] On `push` to `main` (and `workflow_dispatch`), `publish-badges` (`permissions: { contents: write }`) generates all badge JSONs and force-pushes a fresh single-commit orphan `badges` branch (`HEAD:refs/heads/badges`) using built-in `GITHUB_TOKEN` (never touching `main`).
- [ ] On `pull_request` to `main`, `metrics-pr` (`permissions: { contents: read }`) runs read-only and prints the full Markdown breakdown table (including excluded files) in `$GITHUB_STEP_SUMMARY` without modifying `badges`.
- [ ] Both jobs include an `if: always()` `$GITHUB_STEP_SUMMARY` step reporting trigger/mode, outcome, and full metrics table with `${{ ... }}` passed strictly via `env:` (zero `${{` inside `run:`).
- [ ] `README.md` includes the 3 top-row badges (`Code SLOC`, `AGENTS.md`, `Agent Skills`) and the compact live **Codebase & Agentic Breakdown** badge strip backed by `https://raw.githubusercontent.com/tommardev/eshop-trust-checker/badges/*.json` while preserving all existing badges and governance checks.
- [ ] `tests/workflows/loc-badge-workflow.test.ts` validates `.github/workflows/loc-badge.yml` (triggers, official SHA-pinned actions only, least-privilege permissions split, orphan branch safety, `$GITHUB_STEP_SUMMARY` hygiene) and `README.md` / `docs/REPO_AND_HOSTING_CONFIG.md` alignment offline.
- [ ] `docs/REPO_AND_HOSTING_CONFIG.md` Active Workflows Inventory (and `GITHUB_TOKEN` matrix row) is updated for `.github/workflows/loc-badge.yml`.
- [ ] All 4 validation commands pass: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 tasks (1–2) completed and verified via `npm run loc`
- [ ] Phase 2 tasks (3–5) completed and verified
- [ ] Phase 3 tasks (6–7) completed and verified offline
- [ ] `npx tsc --noEmit --incremental false` passes (0 errors)
- [ ] `npm run lint` passes (0 warnings/errors across `src` and `tests`)
- [ ] `npm test` passes (100% offline, all existing + new tests green, 0 skipped/deleted tests)
- [ ] `npm run build` passes
- [ ] Zero edits to `src/**`, `.github/PULL_REQUEST_TEMPLATE.md`, `.agents/automations/**`, or version/changelog files

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Pure Node.js built-in lexer vs. `typescript` `ts.createScanner` (`Assumed — recommended default chosen`):**
   - Issue #49 permits either pure Node.js built-ins or `ts.createScanner`. Choosing pure Node.js built-ins (`node:fs`, `node:path`, `node:child_process`, `node:url`) with a dedicated, unit-tested state-machine lexer (covering JS/TS/TSX/JSX comments, strings, templates, regexes, CSS, and YAML/shell/PS1 `#` comments) eliminates `npm ci` from `.github/workflows/loc-badge.yml` (cutting CI runtime to a few seconds and keeping `scripts/` 100% zero-dependency even before `npm install`).
2. **Test file locations (`Assumed — verified against main`):**
   - Issue `#43` has already merged (`tests/helpers/workflow-yaml.ts`, `tests/workflows/`, `tests/governance/` exist, and `package.json` `test`/`lint` already include `tests`). Per Issue #49's explicit note, new tests are placed in `tests/governance/count-sloc.test.ts` and `tests/workflows/loc-badge-workflow.test.ts`.
3. **Classification of `scripts/` and `.githooks/` (`Assumed — consistent with App Code boundary`):**
   - Issue #49 scopes `App Code` to `src/` (excl. tests & `src/data/`). Repository tooling files (`scripts/*.mjs`, `.githooks/*`) are therefore counted under `CI & Config` alongside `.github/` and root configs, while `tests/helpers/*` is counted under `Tests`.
4. **Deterministic `metrics.json` without timestamps (`Assumed — test & diff friendliness`):**
   - Omitting wall-clock timestamps from `metrics.json` makes consecutive runs on the same commit byte-for-byte identical and trivially testable. The orphan `badges` branch commit message still records the source `main` short SHA for traceability.
5. **Initial README badge rendering before first merge to `main` (`Assumed — expected rollout behavior`):**
   - Until this PR is merged to `main` and `.github/workflows/loc-badge.yml` creates the orphan `badges` branch on the first `push` to `main`, Shields.io endpoint badges pointing to `.../badges/*.json` will temporarily show `resource not found` on the feature branch preview and populate automatically after merge (captured under Tier 2 After Merge).

---

## NOTES (open canvas)

### File Classification Precedence Map

| Order | Category | Matched Paths | Comment Stripping | Counted in Code SLOC? |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `excluded` | `package-lock.json`, `skills-lock.json`, `LICENSE`, `pnpm-lock.yaml`, `yarn.lock`, minified/binary files | None (raw `totalLines` reported for honesty) | **No** |
| 2 | `tests` | `tests/**`, `src/**/__tests__/**`, `src/**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}` | JS/TS/TSX/JSX lexer | **Yes** |
| 3 | `app` | `src/**` (excluding `src/data/**` and `tests`) | JS/TS/TSX/JSX/CSS lexer | **Yes** |
| 4 | `docsAgents` | `docs/**`, `.agents/**`, `.claude/**`, `.gemini/**`, `.github/copilot-instructions.md`, `*.md` | Non-blank lines (Markdown `#` preserved; PS1/YAML in `.agents/` stripped cleanly if applicable) | **No** |
| 5 | `ciConfig` | All remaining tracked files (`.github/workflows/*`, `.github/ISSUE_TEMPLATE/*`, `src/data/**`, `scripts/**`, `.githooks/**`, root configs) | `#` for YAML/shell/PS1/hook/dot-configs; JS lexer for `.mjs`/`.js`; non-blank for `.json` | **No** |

### Shields.io Endpoint Files Emitted to Orphan `badges` Branch

| File | Location in `README.md` | Label | Message Format Example |
| :--- | :--- | :--- | :--- |
| `metrics.json` | Raw machine-readable archive | — | Full deterministic metrics JSON |
| `loc.json` | Top hero badge row | `Code SLOC` | `5.9k (2.1k app · 3.8k tests)` |
| `agent-skills.json` | Top hero badge row | `Agent Skills` | `78 pinned` |
| `loc-app.json` | Breakdown strip | `App Code` | `2.1k SLOC · 20 files` |
| `loc-tests.json` | Breakdown strip | `Tests` | `3.8k SLOC (1.8x) · 10 files` |
| `loc-ci-config.json` | Breakdown strip | `CI & Config` | `1.6k lines · 5 workflows` |
| `loc-docs-agents.json` | Breakdown strip | `Docs & Agent Rules` | `9.2k lines · 60 files` |
| `agentic-layer.json` | Breakdown strip | `Agentic Layer` | `78 skills · 11 agents · 6 cmds · 7 helpers` |

---

## AMENDMENTS

*(None yet — append dated entries here only if the plan changes after initial creation.)*

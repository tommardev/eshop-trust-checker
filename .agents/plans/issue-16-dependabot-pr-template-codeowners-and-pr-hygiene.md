# Feature: Governance — Dependabot Config, PR Template Alignment, CODEOWNERS, and Layer-3 PR Hygiene Workflow (Issue #16)

The following plan is complete and self-contained for one-pass execution. Validate exact file paths, existing helper exports, and test contracts before editing.

Pay special attention to:
- **Zero new npm dependencies** and **zero new third-party GitHub Actions** (`scripts/validate-pr-hygiene.mjs` runs on Node 24 reusing `scripts/validate-commit-msg.mjs` plus the already-pinned `actions/checkout` and `actions/setup-node` SHAs).
- **Hard test lock on `.github/PULL_REQUEST_TEMPLATE.md`**: `tests/governance/automations-templates.test.ts:851-874` asserts all 7 `STANDARD_PR_HEADINGS`, `### Before Merge`, `### After Merge`, and **strictly forbids `- [ ]` checkboxes**. Use evidence-first bullet fields (never `- [ ]`) for `## Context (AI Layer & Docs)` and `## AI Assistance Disclosure`.
- **Self-testing on Issue #16's own Draft PR**: Because Issue #16 modifies `docs/` and `.agents/`, its own Draft PR will trigger the new `.github/workflows/pr-hygiene.yml`. The implementing agent MUST include `## Context (AI Layer & Docs)` with a standalone `Context:` line and real `- ...` bullets (not `- None`) plus `## AI Assistance Disclosure` in `.gh-pr-body.md` when opening the Draft PR.
- **Offline determinism**: Every unit and governance test MUST run 100% offline with zero network, DNS, TLS, or HTTP calls (mocking `WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`, and using local temporary git repos in `os.tmpdir()` where git execution is tested).

---

## Feature Description

Establish Layer-3 repository governance and supply-chain hygiene across four coordinated deliverables:

1. **`.github/dependabot.yml`**: Weekly grouped `npm` and `github-actions` updates (`minor`/`patch`) covering both `security-updates` and `version-updates`, Conventional Commit `chore(deps...)` titles, and major-version `ignore` guardrails protecting the pinned Next.js 15 / React 18 / ESLint 8 stack until Issue #30.
2. **`.github/PULL_REQUEST_TEMPLATE.md` (+ Sidecar 2 PR body alignment)**: Preserve the 7 evidence-first headings while adding squash-merge `Context:` preservation (`## Context (AI Layer & Docs)`), a 2-line evidence-first `## AI Assistance Disclosure` section (zero `- [ ]` checkboxes), and offline-mock / Preview URL / SSRF reviewer cues.
3. **`.github/CODEOWNERS`**: Assign default repository review ownership (`* @tommardev`) without exposing raw personal email addresses.
4. **`scripts/validate-pr-hygiene.mjs` + `.github/workflows/pr-hygiene.yml`**: Draft-PR-compatible Layer-3 CI enforcement checking Conventional Commit PR titles, per-commit message hygiene (reusing `scripts/validate-commit-msg.mjs` to catch `--no-verify` bypasses), PR-body `Context:` preservation when `AGENTS.md`/`docs/`/`.agents/` change, and Pre-1.0 manual `"version"` / `CHANGELOG.md` edit protection — paired with full offline contract tests and roadmap/config documentation updates.

## User Story

As a repository maintainer and autonomous pipeline operator
I want automated dependency grouping, code ownership, an evidence-first PR template with `Context:` and AI disclosure fields, and a Layer-3 PR Hygiene workflow
So that dependency updates stay safe and conventional, squash-merges preserve AI-layer context on `main`, `--no-verify` commit bypasses and manual version/changelog edits are caught automatically in CI, and Sidecar 2/3 Draft-PR flows remain green.

## Problem Statement

1. **Missing Dependabot configuration (Roadmap Task 4.1)**: GitHub Dependabot Vulnerability Alerts are enabled, but `.github/dependabot.yml` does not exist yet — leaving weekly grouped dependency updates unconfigured and risking ungrouped or breaking major-version PRs (`next@16`, `react@19`, `eslint@9`) with non-conventional `"Bump ..."` titles.
2. **Missing code ownership & Layer-3 CI enforcement (Roadmap Task 5.3)**: Layers 1 and 2 (`.agents/commands/commit.md`, `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`) enforce commit hygiene locally, but nothing in GitHub Actions validates PR titles, catches `--no-verify` commit bypasses, checks that PR bodies preserve `Context:` for squash-merges touching `AGENTS.md`/`docs/`/`.agents/`, or blocks accidental manual `"version"` / `CHANGELOG.md` edits on non-release PRs.
3. **PR template gaps (Roadmap Task 5.2 + Owner Governance Notes)**: `.github/PULL_REQUEST_TEMPLATE.md` already adopts the 7 evidence-first headings from Issue #45, but lacks `## Context (AI Layer & Docs)` (needed so GitHub squash-merges retain `Context:` on `main`), `## AI Assistance Disclosure` (2026 OSS convention), and explicit offline-mock / Preview URL / SSRF cues. Sidecar 2's template prompt also needs alignment so future automated PRs pass `pr-hygiene.yml` automatically.

## Solution Statement

- Create `.github/dependabot.yml` (Dependabot v2) with weekly `npm` and `github-actions` updates (`open-pull-requests-limit: 5`), `commit-message: { prefix: "chore", include: "scope" }`, separate `groups` for `applies-to: security-updates` and `applies-to: version-updates` (`minor`/`patch`, `*`), and explicit `ignore` rules (separate `versions` and `update-types` entries so both security and version major jumps are blocked cleanly) for `next`, `eslint-config-next`, `eslint`, `react`, `react-dom`, `@types/react`, and `@types/react-dom`.
- Create `.github/CODEOWNERS` mapping `* @tommardev`.
- Update `.github/PULL_REQUEST_TEMPLATE.md` (and Sidecar 2's PR-body prompt in `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`) to add `## Context (AI Layer & Docs)` (with standalone `Context:` line) and `## AI Assistance Disclosure` (bullet fields, zero `- [ ]` checkboxes), plus offline-mock / Preview URL / SSRF cues inside existing sections.
- Implement a zero-dependency Node ESM validator `scripts/validate-pr-hygiene.mjs` importing constants and helpers directly from `scripts/validate-commit-msg.mjs`, and wire it into `.github/workflows/pr-hygiene.yml` using the repo's existing 40-char SHA-pinned `actions/checkout` and `actions/setup-node` actions, minimal read-only permissions, `timeout-minutes: 5`, Draft-PR-compatible `pull_request` triggers (`opened`, `edited`, `synchronize`, `reopened`, `ready_for_review`), and an `if: always()` `$GITHUB_STEP_SUMMARY` step with strict `env:` binding.
- Add comprehensive offline tests in `tests/workflows/pr-hygiene-workflow.test.ts`, `tests/governance/pr-hygiene-validator.test.ts`, and `tests/governance/dependabot-and-codeowners.test.ts`, update `tests/governance/automations-templates.test.ts`, and update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` and `docs/REPO_AND_HOSTING_CONFIG.md`.

## Out of Scope / Non-Goals

- **Not included**: Modifying `.githooks/commit-msg`, `.agents/commands/commit.md`, or Sidecar `-F` commit-message rules (already shipped in Issue #48).
- **Not included**: Modifying live `~/.gemini/config/` automation files directly (strict `AGENTS.md` boundary — edit only the sanitized template in `.agents/automations/` via PR; human runs `sync-automations.ps1` after merge).
- **Not included**: Changing `Protect main` GitHub Repository Ruleset required checks (`PR Hygiene` starts as an informational check; owner can optionally add it to `Protect main` later).
- **Not included**: Adding new npm dependencies or third-party GitHub Actions (e.g., `amannn/action-semantic-pull-request` is superseded by the richer repo-local `scripts/validate-pr-hygiene.mjs` reusing `scripts/validate-commit-msg.mjs`).
- **Not included**: Upgrading Next.js 16 / React 19 / ESLint 9 (tracked in Issue #30) or adding secret scanning / `npm audit` CI gates (tracked in Issue #17).
- **Not changing**: Application runtime code under `src/`, `AuditEngine` scoring thresholds, public API schemas, or `release-please` configuration files (`release-please-config.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `package.json` `"version"`).

## Feature Metadata

**Feature Type**: Enhancement (Repository Governance & Layer-3 CI Enforcement)
**Estimated Complexity**: Medium
**Primary Systems Affected**: `.github/`, `scripts/`, `.agents/automations/`, `tests/workflows/`, `tests/governance/`, `docs/`
**Dependencies**: Zero new npm dependencies; zero new third-party GitHub Actions (Node `>=22.18.0` / Node 24 built-ins + existing SHA-pinned `actions/checkout` and `actions/setup-node`)

## Related Work

**Implements**: GitHub Issue #16 (`Governance: Add Dependabot config, PR template, CODEOWNERS, and PR title check`)

**Back-references**:
- `.agents/plans/issue-43-extract-workflow-yaml-helpers-and-tests-dir.md` — Why: established `tests/helpers/workflow-yaml.ts`, `tests/workflows/`, and `tests/governance/` test seams.
- `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` — Why: established the 7-heading evidence-first PR Body Contract (no `- [ ]` checkboxes) and Draft-PR -> Sidecar 3 lifecycle.
- `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` — Why: implemented Layers 1 & 2 (`scripts/validate-commit-msg.mjs`) specifically designed for Layer-3 reuse in Issue #16.

**Forward-references**:
- Issue #17 (Security CI gate) and Issue #18 (Prettier formatting) — depend on `#16` governance/Dependabot and benefit from `package.json` `"version"`-only guard (allowing dependency/script edits).
- Issue #30 (Next.js 16 / React 19 / ESLint 9 upgrade) — will remove the major-version `ignore` rules added to `.github/dependabot.yml` here.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (MUST READ BEFORE IMPLEMENTING)

- `AGENTS.md` (lines 81-110) — Conventions, `$GITHUB_STEP_SUMMARY` rule, Pre-1.0 `release-please` boundaries, `.agents/automations/` boundaries.
- `scripts/validate-commit-msg.mjs` (lines 1-463) — Exported regexes/functions (`HEADER_REGEX`, `HEADER_WITH_BANG_REGEX`, `HEADER_BANG_REGEX`, `SUBJECT_ISSUE_REF_REGEX`, `BREAKING_FOOTER_REGEX`, `RELEASE_AS_FOOTER_REGEX`, `requiresContextSection`, `hasValidContextSection`, `validateCommitMessage`) to reuse directly in `scripts/validate-pr-hygiene.mjs`.
- `.github/PULL_REQUEST_TEMPLATE.md` (lines 1-37) — Existing 7-heading evidence-first PR template to extend without adding `- [ ]` checkboxes.
- `.github/workflows/ci.yml` (lines 1-90) and `.github/workflows/loc-badge.yml` (lines 1-100) — Canonical workflow structure, 40-char SHA-pinned `actions/checkout` (`3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`) and `actions/setup-node` (`949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0`), `persist-credentials: false`, `env:` bindings, and `if: always()` `$GITHUB_STEP_SUMMARY` pattern.
- `.github/workflows/release-please.yml` (lines 1-70) and `release-please-config.json` (lines 1-20) — `release-please` branch/title conventions (`release-please--branches--main`, `chore(main): release X.Y.Z`) and Pre-1.0 versioning rules.
- `package.json` (lines 1-48) — Current pinned versions (`next: ^15.5.29`, `react: ^18.3.1`, `react-dom: ^18.3.1`, `@types/react: ^18.3.11`, `@types/react-dom: ^18.3.1`, `eslint: 8.57.1`, `eslint-config-next: 15.5.29`) and `npm test` / `npm run lint` scripts.
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (lines 1-62) — Step 6 PR body instructions to align with the two new PR template sections.
- `tests/helpers/workflow-yaml.ts` (lines 1-338) — Zero-dependency YAML parsing/validation helpers (`SHA_PINNED_USES_REGEX`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `readRepoText`).
- `tests/workflows/loc-badge-workflow.test.ts` (lines 1-120, 350-390) — Reference workflow contract test pattern including `docs/REPO_AND_HOSTING_CONFIG.md` Section 5 inventory check.
- `tests/governance/commit-msg-validator.test.ts` (lines 1-120, 390-520) — Reference pattern for offline ESM script unit + `spawnSync` `os.tmpdir()` tests.
- `tests/governance/automations-templates.test.ts` (lines 25-45, 345-390, 850-880) — Existing assertions locking `.github/PULL_REQUEST_TEMPLATE.md` and Sidecar 2 prompt tokens.
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (lines 155-265) — Roadmap Tasks `4.1`, `5.2`, `5.3`, `5.4` and Iteration Log table.
- `docs/REPO_AND_HOSTING_CONFIG.md` (lines 10-85) — Governance status (Section 1), Ruleset status (Section 2), and Active Workflows Inventory table (Section 5).
- `docs/agents/conventions.md` (lines 40-60) and `docs/agents/security.md` (lines 35-50) — GitHub Actions security and summary rules.

### New Files to Create

- `.github/dependabot.yml` — Dependabot v2 configuration for weekly grouped `npm` and `github-actions` updates with `chore` commit prefixes and framework major-version ignores.
- `.github/CODEOWNERS` — Default code ownership (`* @tommardev`).
- `scripts/validate-pr-hygiene.mjs` — Zero-dependency ESM Layer-3 PR hygiene validator (title, commits via `validate-commit-msg.mjs`, PR-body `Context:`, and Pre-1.0 version/changelog guard).
- `.github/workflows/pr-hygiene.yml` — Draft-PR-compatible GitHub Actions workflow running `scripts/validate-pr-hygiene.mjs` with `if: always()` `$GITHUB_STEP_SUMMARY`.
- `tests/workflows/pr-hygiene-workflow.test.ts` — Offline workflow YAML contract tests for `.github/workflows/pr-hygiene.yml` + Active Workflows Inventory sync.
- `tests/governance/pr-hygiene-validator.test.ts` — Offline unit & temporary-git-repo integration tests for `scripts/validate-pr-hygiene.mjs`.
- `tests/governance/dependabot-and-codeowners.test.ts` — Offline structural contract tests for `.github/dependabot.yml` and `.github/CODEOWNERS`.

### Relevant Documentation

- [GitHub Docs — Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)
  - Specific sections: `groups` (`applies-to`, `patterns`, `update-types`), `ignore` (`versions`, `update-types`), `commit-message` (`prefix`, `include: scope`).
  - Why: Confirms `update-types` in `ignore` only applies to version updates (not security updates), so pairing separate `versions: [">= X.0.0"]` and `update-types: ["version-update:semver-major"]` rules cleanly blocks both security and version major jumps.
- [GitHub Docs — Adding a job summary](https://docs.github.com/actions/using-workflows/workflow-commands-for-github-actions#adding-a-job-summary)
  - Why: Required `if: always()` `$GITHUB_STEP_SUMMARY` pattern with `env:`-only expression handling.
- [GitHub Docs — About code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
  - Why: Syntax and placement of `.github/CODEOWNERS`.

### Patterns to Follow

**SHA-Pinned Actions Pattern (exact pins from `.github/workflows/ci.yml`):**
```yaml
- name: Checkout repository
  uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with:
    fetch-depth: 0
    persist-credentials: false

- name: Set up Node.js
  uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
  with:
    node-version: '24'
```

**Safe `$GITHUB_STEP_SUMMARY` Pattern (zero `${{` inside `run:`):**
```yaml
- name: Write job summary
  if: always()
  env:
    EVENT_NAME: ${{ github.event_name }}
    EVENT_ACTION: ${{ github.event.action }}
    HYGIENE_OUTCOME: ${{ steps.hygiene.outcome }}
    PR_IS_DRAFT: ${{ github.event.pull_request.draft }}
    SUMMARY_FILE: ${{ runner.temp }}/pr-hygiene-summary.md
  run: |
    {
      echo "### PR Hygiene Summary"
      ...
    } | tee -a "$GITHUB_STEP_SUMMARY"
```

**ESM Governance Script Pattern (`scripts/validate-commit-msg.mjs`):**
- Pure exported functions (`validatePrTitle`, `validatePrBody`, `validateVersionAndChangelogGuard`, `validatePrHygiene`, `runCli`) plus an `import.meta.url` entry-point guard so `tests/governance/*.test.ts` can both unit-test exported functions directly AND spawn CLI runs in `os.tmpdir()`.
- Relative imports in `tests/` MUST use explicit `.ts` / `.mjs` extensions (`import { ... } from '../../scripts/validate-pr-hygiene.mjs';`).

---

## IMPLEMENTATION PLAN

### Phase 1: Repository Governance Configs & PR Template Alignment

Create `.github/dependabot.yml` and `.github/CODEOWNERS`, update `.github/PULL_REQUEST_TEMPLATE.md` (preserving all 7 existing headings and zero `- [ ]` checkboxes), and align Sidecar 2's PR-body prompt in `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`.

**Tasks:**
- Create `.github/dependabot.yml` with grouped `npm` and `github-actions` updates, `chore` + `scope` commit prefixes, and major-version ignore rules.
- Create `.github/CODEOWNERS` assigning `* @tommardev`.
- Update `.github/PULL_REQUEST_TEMPLATE.md` with `## Context (AI Layer & Docs)`, `## AI Assistance Disclosure` (evidence-first bullets, no checkboxes), and offline-mock / Preview URL / SSRF cues.
- Update Sidecar 2's Step 6 PR body list in `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` so automated Draft PRs include `## Context (AI Layer & Docs)` and `## AI Assistance Disclosure`.

### Phase 2: Layer-3 PR Hygiene Validator & GitHub Actions Workflow

**Depends on:** Phase 1 (aligns PR-body `Context:` detection with the updated PR template and Dependabot `chore(deps...)` conventions)

Build the zero-dependency ESM validator `scripts/validate-pr-hygiene.mjs` (reusing `scripts/validate-commit-msg.mjs`) and wire it into `.github/workflows/pr-hygiene.yml`.

**Tasks:**
- Create `scripts/validate-pr-hygiene.mjs` enforcing PR title hygiene, PR commit-range validation, PR-body `Context:` preservation, and Pre-1.0 `"version"` / `CHANGELOG.md` protection, with spoof-proof `release-please` and `dependabot[bot]` handling.
- Create `.github/workflows/pr-hygiene.yml` with Draft-PR-compatible `pull_request` triggers, minimal permissions, SHA-pinned actions, `timeout-minutes: 5`, strict `env:` binding, and an `if: always()` `$GITHUB_STEP_SUMMARY` step.

### Phase 3: Offline Contract & Unit Tests + Documentation Updates

**Depends on:** Phase 1 and Phase 2

Add offline test suites covering every workflow, validator, Dependabot, CODEOWNERS, and PR template contract, and update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` and `docs/REPO_AND_HOSTING_CONFIG.md`.

**Tasks:**
- Create `tests/workflows/pr-hygiene-workflow.test.ts`.
- Create `tests/governance/pr-hygiene-validator.test.ts`.
- Create `tests/governance/dependabot-and-codeowners.test.ts`.
- Update `tests/governance/automations-templates.test.ts` to assert the updated `.github/PULL_REQUEST_TEMPLATE.md` and Sidecar 2 sections.
- Update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (check off `4.1`, `5.2`, `5.3` + Iteration Log) and `docs/REPO_AND_HOSTING_CONFIG.md` (Section 1 governance status + Section 5 Active Workflows Inventory).

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently verifiable.

### 1. CREATE `.github/dependabot.yml`

- **IMPLEMENT**: Create `.github/dependabot.yml` using Dependabot `version: 2` with two `updates` entries:
  1. `package-ecosystem: "npm"`, `directory: "/"`:
     - `schedule`: `interval: "weekly"`, `day: "monday"`, `time: "06:00"`, `timezone: "UTC"`
     - `open-pull-requests-limit: 5`
     - `commit-message`: `prefix: "chore"`, `include: "scope"` (produces `chore(deps): ...` / `chore(deps-dev): ...` matching `pr-hygiene.yml`)
     - `groups`:
       - `npm-security-minor-patch`: `applies-to: security-updates`, `patterns: ["*"]`, `update-types: ["minor", "patch"]`
       - `npm-minor-patch`: `applies-to: version-updates`, `patterns: ["*"]`, `update-types: ["minor", "patch"]`
     - `ignore` (use separate `versions` and `update-types` entries per package so `versions` also blocks major security bumps while `update-types` blocks semver-major version bumps cleanly):
       - `next`: `versions: [">= 16.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `eslint-config-next`: `versions: [">= 16.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `eslint`: `versions: [">= 9.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `react`: `versions: [">= 19.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `react-dom`: `versions: [">= 19.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `@types/react`: `versions: [">= 19.0.0"]` and `update-types: ["version-update:semver-major"]`
       - `@types/react-dom`: `versions: [">= 19.0.0"]` and `update-types: ["version-update:semver-major"]`
  2. `package-ecosystem: "github-actions"`, `directory: "/"`:
     - `schedule`: `interval: "weekly"`, `day: "monday"`, `time: "06:00"`, `timezone: "UTC"`
     - `open-pull-requests-limit: 5`
     - `commit-message`: `prefix: "chore"`, `include: "scope"`
     - `groups`:
       - `github-actions-security-minor-patch`: `applies-to: security-updates`, `patterns: ["*"]`, `update-types: ["minor", "patch"]`
       - `github-actions-minor-patch`: `applies-to: version-updates`, `patterns: ["*"]`, `update-types: ["minor", "patch"]`
- **PATTERN**: Standard 2-space YAML indentation, zero tabs, LF line endings, matching `.github/workflows/*.yml` formatting.
- **GOTCHA**: Do NOT set `target-branch` (Dependabot docs explicitly warn that `target-branch` disables `groups` for `security-updates`). Do NOT use `prefix: "fix"` or `"feat"` because `release-please` treats `fix:`/`feat:` as patch releases (`release-please-config.json`). Keep `versions` and `update-types` in separate `ignore` entries per dependency so there is zero AND-vs-OR ambiguity.
- **VALIDATE**: `node -e "const fs=require('fs'); const t=fs.readFileSync('.github/dependabot.yml','utf8'); if(t.includes('\t')) process.exit(1); console.log('dependabot.yml ok:', t.split('\n').length, 'lines');"` (and full schema/contract assertions in Task 8).
- **SATISFIES**: Issue #16 AC #1, Comment #2, Roadmap Task 4.1.

### 2. CREATE `.github/CODEOWNERS`

- **IMPLEMENT**: Create `.github/CODEOWNERS` with a concise comment header referencing `Protect main` review ownership and the default rule:
  ```text
  # Default code owner for all paths in tommardev/eshop-trust-checker
  * @tommardev
  ```
- **PATTERN**: GitHub `.github/CODEOWNERS` standard; uses GitHub handle `@tommardev` (no raw email address, consistent with `tests/governance/governance.test.ts:30`).
- **GOTCHA**: Never place a personal email address in `CODEOWNERS`.
- **VALIDATE**: Verify file exists and contains `* @tommardev` (covered by Task 8 tests).
- **SATISFIES**: Issue #16 AC #3, Roadmap Task 5.3.

### 3. UPDATE `.github/PULL_REQUEST_TEMPLATE.md`

- **IMPLEMENT**: Preserve all 7 existing headings (`## Summary`, `## Linked Issue`, `## What Changed`, `## Validation`, `## Reviewer Focus (Critical / High)`, `## Manual Owner Actions` with `### Before Merge` and `### After Merge`, `## Follow-Up Issues`) and update the template with zero `- [ ]` checkboxes:
  - Under `## Validation`: keep the 4 command bullets (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) and add two evidence bullets:
    - `- Offline test mocks: Confirmed (external network, DNS, TLS, and HTTP calls mocked)`
    - `- Preview URL: None (or Vercel Preview URL + smoke result)`
  - Under `## Reviewer Focus (Critical / High)`: update the HTML comment to remind authors to call out security/SSRF/auth boundaries and plan deviations alongside `file:line` items.
  - Add `## Context (AI Layer & Docs)` right after `## What Changed` (or before `## Validation`):
    ```markdown
    ## Context (AI Layer & Docs)

    <!-- Required when changing AGENTS.md, docs/, or .agents/ so GitHub squash-merges preserve Context: on main. Replace "- None" with concrete WHY/WHAT bullets when those paths change. -->
    Context:
    - None
    ```
  - Add `## AI Assistance Disclosure` at the bottom (after `## Follow-Up Issues`):
    ```markdown
    ## AI Assistance Disclosure

    <!-- Evidence-first disclosure (no static checkboxes). -->
    - AI Assistance Used: Yes / No (specify tool/workflow if applicable)
    - Review & Verification: Human-reviewed and verified via local and CI checks
    ```
- **PATTERN**: `.github/PULL_REQUEST_TEMPLATE.md:1-37` and `tests/governance/automations-templates.test.ts:851-874`.
- **GOTCHA**: **NEVER** add `- [ ]` anywhere in `.github/PULL_REQUEST_TEMPLATE.md` — `tests/governance/automations-templates.test.ts:870` strictly asserts `prTemplate.includes('- [ ]') === false`. Keep `Context:` on its own standalone line so `hasValidContextSection()` from `scripts/validate-commit-msg.mjs` matches it verbatim.
- **VALIDATE**: `npm test` (existing `automations-templates.test.ts` must remain 100% green).
- **SATISFIES**: Issue #16 AC #2, Comments #1, #3, #4, Roadmap Task 5.2.

### 4. UPDATE `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`

- **IMPLEMENT**: In Step 6 of the prompt string inside `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (the bullet list describing the standardized evidence-first PR body written to `.gh-pr-body.md`), add the two new sections so future automated Draft PRs pass `.github/workflows/pr-hygiene.yml` automatically:
  - `'## Context (AI Layer & Docs)'` (with standalone `Context:` line followed by concrete `- ...` bullets whenever the PR diff touches `AGENTS.md`, `docs/`, or `.agents/`, or `- None` otherwise)
  - `'## AI Assistance Disclosure'` (2 concise evidence-first bullets stating AI assistance used and confirming local/CI verification, zero static checkboxes)
- **PATTERN**: `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json:11` (Step 6) and `tests/governance/automations-templates.test.ts:340-370`.
- **GOTCHA**:
  - Do NOT modify `access_grants`, commit `-F` instructions, or any other sidecar template.
  - Do NOT include personal OS paths, `projectId`, or raw shell metacharacters in `access_grants`.
  - Do NOT run `sync-automations.ps1` or edit `~/.gemini/config/` during this autonomous session — `pwsh -File .agents/automations/antigravity/sync-automations.ps1` MUST be listed under `### After Merge` in the PR body's `## Manual Owner Actions`.
- **VALIDATE**: `npm test` (verifies `tests/governance/automations-templates.test.ts` passes cleanly).
- **SATISFIES**: Cross-pipeline alignment with Issue #16 Comment #3 (prevents Sidecar 2 Draft PRs on `#17`–`#19`/`#51` from failing `pr-hygiene.yml`).

### 5. CREATE `scripts/validate-pr-hygiene.mjs`

- **IMPLEMENT**: Create a zero-dependency Node ESM script (`scripts/validate-pr-hygiene.mjs`) that imports shared validation primitives from `./validate-commit-msg.mjs` and exports clean, testable pure functions plus a CLI runner:
  - **Imports from `./validate-commit-msg.mjs`**:
    - `HEADER_REGEX`, `HEADER_WITH_BANG_REGEX`, `HEADER_BANG_REGEX`, `SUBJECT_ISSUE_REF_REGEX`, `BREAKING_FOOTER_REGEX`, `RELEASE_AS_FOOTER_REGEX`, `requiresContextSection`, `hasValidContextSection`, `validateCommitMessage`.
  - **Bot / Exemption classification (`classifyPrActor`)**:
    - `isReleasePleasePr`: `prAuthor === 'github-actions[bot]' && headRef.startsWith('release-please--') && /^chore\(main\): release /.test(prTitle.trim())` (also check `isSameRepo !== false` when provided, so fork PRs can never spoof release-please!).
    - `isDependabotPr`: `prAuthor === 'dependabot[bot]' && headRef.startsWith('dependabot/')`.
    - Returns `'release-please' | 'dependabot' | 'standard'`.
  - **Check 1 — `validatePrTitle({ title, mode, allowReleaseDirective })`**:
    - If `mode === 'release-please'`: pass (already matched `/^chore\(main\): release /`).
    - Reject empty/missing title.
    - Reject `!:` (`HEADER_BANG_REGEX`) unless `allowReleaseDirective` is `true`.
    - Reject parenthesized issue refs (`SUBJECT_ISSUE_REF_REGEX`, e.g., `(#16)` or `(Closes #16)`).
    - If `mode === 'dependabot'`: require `^(feat|fix|refactor|docs|test|chore|ci|perf|style)(\([a-z0-9-]+\))?: .{10,120}$` (allowing up to 120 chars for grouped Dependabot PR titles like `chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates`) and trimmed description `>= 10` chars.
    - If `mode === 'standard'`: enforce `allowReleaseDirective ? HEADER_WITH_BANG_REGEX : HEADER_REGEX` (exact 9 tags, optional `[a-z0-9-]+` scope, 10–72 char description) and trimmed description `>= 10` chars.
  - **Check 2 — `validatePrBody({ body, changedFiles, mode, allowReleaseDirective })`**:
    - If `mode === 'release-please'` or `mode === 'dependabot'`: exempt (skipped).
    - Strip HTML comments (`<!--[\s\S]*?-->`) and normalize CRLF/CR to LF.
    - Unless `allowReleaseDirective`, reject `BREAKING_FOOTER_REGEX` (`BREAKING CHANGE:` / `BREAKING-CHANGE:`) and `RELEASE_AS_FOOTER_REGEX` (`Release-As:`) lines in PR body.
    - When `requiresContextSection(changedFiles)` is `true` (PR touches `AGENTS.md`, `docs/`, or `.agents/`):
      - Require `hasValidContextSection(bodyLines)` to be `true` (standalone `Context:` line followed by at least one `- <text>` bullet).
      - Also verify that at least one bullet immediately following `Context:` is NOT a placeholder (`/^-\s+(?:none|n\/a|tbd|todo)\b/i` or bare template hint like `- None (or ...)`). If only placeholder bullets exist, return an actionable error telling the author to replace `- None` with concrete WHY/WHAT context bullets.
  - **Check 3 — `validatePrCommits({ commits, mode, allowReleaseDirective })`**:
    - If `mode === 'release-please'` or `mode === 'dependabot'`: exempt (skipped).
    - For each `{ sha, message, files }` in `commits` (non-merge commits in `<mergeBase>..<headSha>`):
      - Call `validateCommitMessage({ message, stagedFiles: files, allowReleaseDirective })`.
      - If `!res.ok`, prefix each error with `Commit <shortSha>: <err>`.
  - **Check 4 — `validateVersionAndChangelogGuard({ changedFiles, readFileAtRef, baseRef, headRef, mode })`**:
    - If `mode === 'release-please'`: exempt (skipped).
    - Note: runs on BOTH `standard` AND `dependabot` PRs!
    - Normalize paths (`\` -> `/`).
    - If `changedFiles` includes `CHANGELOG.md` -> error: manual edits to `CHANGELOG.md` are forbidden on non-release PRs.
    - If `changedFiles` includes `.release-please-manifest.json` -> error: manual edits to `.release-please-manifest.json` are forbidden on non-release PRs.
    - If `changedFiles` includes `package.json`: parse JSON from `readFileAtRef(baseRef, 'package.json')` and `readFileAtRef(headRef, 'package.json')`; fail ONLY if `basePkg.version !== headPkg.version` (or if head JSON is malformed). Dependency/script edits with unchanged `"version"` PASS!
    - If `changedFiles` includes `package-lock.json`: parse JSON from `baseRef` and `headRef`; fail ONLY if `baseLock.version !== headLock.version` OR `baseLock.packages?.['']?.version !== headLock.packages?.['']?.version`.
  - **Git inspection helpers (used by CLI, injectable/mockable in tests)**:
    - Compute `mergeBase = git merge-base <baseSha> <headSha>` (via `execFileSync('git', ...)`, never shell-interpolating untrusted strings!).
    - `changedFiles`: `git diff --name-only <mergeBase> <headSha>`.
    - Non-merge commits: `git rev-list --no-merges <mergeBase>..<headSha>`. For each sha, get message via `git log -1 --format=%B <sha>` and changed files via `git diff-tree --no-commit-id --name-only -r --root <sha>`.
    - File contents at ref: `git show <ref>:<path>`.
  - **CLI & Markdown Summary output (`runCli`)**:
    - Reads inputs from `env` (`PR_TITLE`, `PR_BODY`, `PR_AUTHOR`, `PR_HEAD_REF`, `PR_BASE_SHA`, `PR_HEAD_SHA`, `PR_SAME_REPO`, `ALLOW_RELEASE_DIRECTIVE`, `PR_HYGIENE_SUMMARY_FILE`) with optional CLI flag overrides (`--cwd`, `--summary-file`).
    - Writes a concise Markdown check table (Title, Commits, PR Body / Context, Version & Changelog Guard, plus Mode/Counts/Errors) to `PR_HYGIENE_SUMMARY_FILE` when set, prints results to stdout/stderr, and exits `0` on pass or `1` on failure.
- **PATTERN**: Mirror `scripts/validate-commit-msg.mjs:1-463` (ESM `.mjs`, JSDoc/clean structure, `execFileSync` with argument arrays, `pathToFileURL(process.argv[1]).href === import.meta.url` entry-point guard).
- **IMPORTS**: `node:child_process`, `node:fs`, `node:path`, `node:url`, and `./validate-commit-msg.mjs`.
- **GOTCHA**:
  - NEVER pass untrusted PR title/body/branch into a shell string (`execSync`); ALWAYS use `execFileSync('git', [...args])` and pass PR metadata through `env:` / Node memory.
  - Use `git merge-base <baseSha> <headSha>` instead of raw `<baseSha>` so concurrent `release-please` bumps on `main` never cause false positives on open feature PRs.
  - Guard `git show <ref>:<path>` when a file is newly added or deleted in the PR (if `package-lock.json` didn't exist at `mergeBase`, handle gracefully without crashing).
  - Keep `package.json` dependency edits working (e.g., Issue #18 adding Prettier or Dependabot bumping packages) by comparing ONLY `"version"` fields, not blocking all `package.json` edits.
- **VALIDATE**: Run Task 7 offline test suite against `scripts/validate-pr-hygiene.mjs`.
- **SATISFIES**: Issue #16 AC #4 and Comment #3 (Layer-3 CI enforcement).

### 6. CREATE `.github/workflows/pr-hygiene.yml`

- **IMPLEMENT**: Create `.github/workflows/pr-hygiene.yml`:
  - `name: PR Hygiene`
  - `on:`
    ```yaml
    on:
      pull_request:
        types:
          - opened
          - edited
          - synchronize
          - reopened
          - ready_for_review
    ```
  - Top-level `permissions: {}`
  - `concurrency:`
    ```yaml
    concurrency:
      group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
      cancel-in-progress: true
    ```
  - Single job `pr-hygiene`:
    - `name: PR Hygiene`
    - `runs-on: ubuntu-latest`
    - `timeout-minutes: 5`
    - `permissions:`
      - `contents: read`
      - `pull-requests: read`
    - Steps:
      1. `Checkout repository` using `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` with `fetch-depth: 0` and `persist-credentials: false`.
      2. `Set up Node.js` using `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0` with `node-version: '24'`.
      3. `Validate PR hygiene` (`id: hygiene`):
         - `env:` binds `PR_TITLE`, `PR_BODY`, `PR_AUTHOR` (`github.event.pull_request.user.login`), `PR_HEAD_REF` (`github.event.pull_request.head.ref`), `PR_BASE_SHA` (`github.event.pull_request.base.sha`), `PR_HEAD_SHA` (`github.event.pull_request.head.sha`), `PR_SAME_REPO` (`${{ github.event.pull_request.head.repo.full_name == github.event.pull_request.base.repo.full_name }}`), `PR_HYGIENE_SUMMARY_FILE: ${{ runner.temp }}/pr-hygiene-summary.md`.
         - `run: node scripts/validate-pr-hygiene.mjs` (zero `${{` inside `run:`!).
      4. `Write job summary` (`if: always()`):
         - `env:` binds `EVENT_NAME`, `EVENT_ACTION`, `PR_NUMBER`, `PR_IS_DRAFT`, `HYGIENE_OUTCOME: ${{ steps.hygiene.outcome }}`, `SUMMARY_FILE: ${{ runner.temp }}/pr-hygiene-summary.md`.
         - `run:` writes a concise Markdown summary header/table (trigger/action, PR draft state, outcome) plus the contents of `$SUMMARY_FILE` (if present) using `tee -a "$GITHUB_STEP_SUMMARY"`. Zero `${{` inside `run:`!
- **PATTERN**: `.github/workflows/ci.yml:1-60`, `.github/workflows/loc-badge.yml:1-60`, `docs/agents/conventions.md:50-54`, `docs/agents/security.md:39-42`.
- **GOTCHA**:
  - NEVER use `pull_request_target`.
  - NEVER interpolate `${{ ... }}` inside any `run:` block (strictly enforced by workflow tests and security policy).
  - NEVER filter out Draft PRs (`!github.event.pull_request.draft`) — Sidecar 2 opens Draft PRs and Sidecar 3 checks `gh pr checks` before promoting to Ready (Issue #16 Comment #2).
  - Ensure `edited` and `ready_for_review` are in `pull_request.types` so fixing a PR title/body or promoting a Draft PR re-runs the check.
- **VALIDATE**: Run Task 7 workflow YAML contract tests (`tests/workflows/pr-hygiene-workflow.test.ts`).
- **SATISFIES**: Issue #16 AC #4, Comments #2 & #3, Roadmap Task 5.3.

### 7. CREATE `tests/workflows/pr-hygiene-workflow.test.ts` AND `tests/governance/pr-hygiene-validator.test.ts`

- **IMPLEMENT**:
  1. **`tests/workflows/pr-hygiene-workflow.test.ts`** (using `tests/helpers/workflow-yaml.ts`):
     - Asserts `.github/workflows/pr-hygiene.yml` has no tabs, `name: PR Hygiene`, uses `pull_request` with `opened`, `edited`, `synchronize`, `reopened`, `ready_for_review`, does NOT use `pull_request_target`, and has NO `!github.event.pull_request.draft` skip filter.
     - Asserts top-level `permissions: {}`, `concurrency:` with `cancel-in-progress: true`, job `pr-hygiene` with `timeout-minutes: 5`, `runs-on: ubuntu-latest`, and `permissions:` strictly limited to `contents: read` and `pull-requests: read` (no `write-all`, no write permissions).
     - Asserts every `uses:` line matches `SHA_PINNED_USES_REGEX`, checkout sets `persist-credentials: false` and `fetch-depth: 0`, zero `${{` appears inside any `run:` block, and an `if: always()` step writes to `$GITHUB_STEP_SUMMARY` passing expressions via `env:`.
     - Asserts `docs/REPO_AND_HOSTING_CONFIG.md` Section 5 (`## 5. Active Workflows Inventory`) documents `.github/workflows/pr-hygiene.yml` and `PR Hygiene`.
  2. **`tests/governance/pr-hygiene-validator.test.ts`** (100% offline unit + isolated `os.tmpdir()` git repo tests):
     - Unit tests for `classifyPrActor`: genuine `release-please` PR, spoofed `release-please--` branch from non-bot or fork (`isSameRepo: false`), genuine `dependabot[bot]` PR, and standard user PR.
     - Unit tests for `validatePrTitle`: all 9 valid tags (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`, `perf`, `style`) with/without scope, invalid tag (`build:`), short/long descriptions, rejecting `(#16)` and `(Closes #16)`, rejecting `!:` unless `allowReleaseDirective`, allowing long grouped Dependabot titles (`chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates` up to 120 chars), and allowing `chore(main): release 0.1.7`.
     - Unit tests for `validatePrBody`: passes when no `AGENTS.md`/`docs/`/`.agents/` changed; fails when `docs/PRD.md` changed and `Context:` is missing; fails when `Context:` only has `- None` / `- N/A` placeholder; passes with HTML template comments stripped and real `Context:` + `- ...` bullets; rejects `BREAKING CHANGE:` and `Release-As:` unless `allowReleaseDirective`; exempts `release-please` and `dependabot`.
     - Unit tests for `validateVersionAndChangelogGuard`: allows `package.json` / `package-lock.json` edits when `"version"` is unchanged; fails when `package.json` `"version"` changes; fails when `package-lock.json` root or `packages[""].version` changes; fails when `CHANGELOG.md` or `.release-please-manifest.json` changes; allows all of the above ONLY when `mode === 'release-please'`; STILL blocks them when `mode === 'dependabot'`.
     - End-to-end offline CLI tests using `spawnSync(process.execPath, ['scripts/validate-pr-hygiene.mjs'])` against temporary git repos created in `os.tmpdir()` (cleaned up in `after`/`finally`):
       - Clean feature PR touching `docs/` with valid commits + valid PR body `Context:` -> exits `0` and writes summary file.
       - PR with a `--no-verify`-bypassed commit (bad commit message in range) -> exits `1` naming the offending short SHA.
       - Feature branch whose base `main` subsequently received a `release-please` version bump commit -> `merge-base` isolation ensures zero false positive on `package.json` `"version"` -> exits `0`.
       - Non-release PR bumping `package.json` `"version"` -> exits `1`.
- **PATTERN**: `tests/workflows/loc-badge-workflow.test.ts`, `tests/governance/commit-msg-validator.test.ts:392-516`.
- **IMPORTS**: `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, `node:os`, `node:path`, `../helpers/workflow-yaml.ts`, `../../scripts/validate-pr-hygiene.mjs`.
- **GOTCHA**: When creating temp git repos in `os.tmpdir()` during tests, explicitly set `-c commit.gpgsign=false`, `-c core.hooksPath=/dev/null` (or isolated repo config without `.githooks`), and `user.name`/`user.email` via `git -c` so test git commits never invoke GPG signing or the parent repo's commit hook. Always clean up temp directories in `try/finally`. Zero network calls!
- **VALIDATE**: `npm test`.
- **SATISFIES**: Issue #16 AC #4, offline test coverage & regression safety.

### 8. CREATE `tests/governance/dependabot-and-codeowners.test.ts` AND UPDATE `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**:
  1. **`tests/governance/dependabot-and-codeowners.test.ts`** (offline structural contract tests):
     - `.github/dependabot.yml`: asserts no tabs, `version: 2`, contains both `package-ecosystem: "npm"` and `package-ecosystem: "github-actions"` with `directory: "/"`, `interval: "weekly"`, `open-pull-requests-limit: 5`, `commit-message` with `prefix: "chore"` and `include: "scope"`, `groups` defining BOTH `applies-to: security-updates` and `applies-to: version-updates` with `patterns: ["*"]` and `minor`/`patch` `update-types` for each ecosystem, NO `target-branch:` key, and `ignore` rules covering `next` (`>= 16.0.0`), `eslint-config-next` (`>= 16.0.0`), `eslint` (`>= 9.0.0`), `react`, `react-dom`, `@types/react`, `@types/react-dom` (`>= 19.0.0`), plus `version-update:semver-major` for each.
     - `.github/CODEOWNERS`: asserts file exists, maps `* @tommardev`, and contains zero raw email addresses.
  2. **UPDATE `tests/governance/automations-templates.test.ts`**:
     - Extend the `.github/PULL_REQUEST_TEMPLATE.md` test (`L851-874`) to also assert presence of `## Context (AI Layer & Docs)`, standalone `Context:` line, `## AI Assistance Disclosure`, offline-mock and Preview URL prompts, while keeping `prTemplate.includes('- [ ]') === false`.
     - Extend Sidecar 2 prompt token assertions (`L345-366`) to assert `## Context (AI Layer & Docs)` and `## AI Assistance Disclosure` are specified for `.gh-pr-body.md`.
- **PATTERN**: `tests/governance/governance.test.ts` and `tests/governance/automations-templates.test.ts:851-874`.
- **GOTCHA**: Keep all existing `STANDARD_PR_HEADINGS` assertions intact so Sidecar 2/3 contracts do not regress.
- **VALIDATE**: `npm test`.
- **SATISFIES**: Issue #16 AC #1, #2, #3, #4.

### 9. UPDATE `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` AND `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**:
  1. **`docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`**:
     - Check off Task `4.1` (`[x]`), Task `5.2` (`[x]`), and Task `5.3` (`[x]`).
     - Update task notes concisely to reflect what actually shipped (`scripts/validate-pr-hygiene.mjs` + `.github/workflows/pr-hygiene.yml` reusing `scripts/validate-commit-msg.mjs`, evidence-first PR template with `## Context (AI Layer & Docs)` and `## AI Assistance Disclosure` and zero `- [ ]` checkboxes, `.github/CODEOWNERS`, `.github/dependabot.yml` with `chore(deps...)` prefixes and grouped minor/patch updates).
     - Append a single-line chronological entry to the Iteration Log table (`L256-265`) for Tasks `4.1`, `5.2`, `5.3` (`Issue #16`).
  2. **`docs/REPO_AND_HOSTING_CONFIG.md`**:
     - Section 1 (`L17-22`): Update Community & governance files line to include `.github/CODEOWNERS` and `.github/dependabot.yml`, and update Dependabot Vulnerability Alerts line to remove "`.github/dependabot.yml` pending in Issue `#16`" (marking `.github/dependabot.yml` active for weekly grouped `npm` + `github-actions` updates).
     - Section 5 (`L70-80`, Active Workflows Inventory): Update workflow count from `5` to `6` and add a row for `.github/workflows/pr-hygiene.yml` (`PR Hygiene`, triggers `pull_request` (`opened`, `edited`, `synchronize`, `reopened`, `ready_for_review`), job `PR Hygiene`, Required: `No (informational)`).
- **PATTERN**: `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md:256-265`, `docs/REPO_AND_HOSTING_CONFIG.md:10-22,70-80`.
- **GOTCHA**: Keep Section 5 table markdown formatting exact so `tests/workflows/loc-badge-workflow.test.ts:368-385` and the new `tests/workflows/pr-hygiene-workflow.test.ts` assertions pass cleanly. Do NOT manually touch `CHANGELOG.md`, `package.json` `"version"`, or `.release-please-manifest.json`.
- **VALIDATE**: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`.
- **SATISFIES**: Issue #16 AC #5 and repo doc-sync invariants.

---

## TESTING STRATEGY

### Offline Determinism Requirement (Mandatory)

- **All unit, workflow, and governance tests MUST run 100% deterministically offline inside the sandbox.**
- External network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) are strictly mocked in existing `src/**/__tests__/*.test.ts` suites; none of the new tests in Issue #16 may invoke network APIs, `gh`, or remote git origins.
- Git CLI integration tests in `tests/governance/pr-hygiene-validator.test.ts` MUST operate strictly on local ephemeral repositories created in `os.tmpdir()` using `git init` and cleaned up in `finally`.

### Unit & Contract Tests

- `tests/workflows/pr-hygiene-workflow.test.ts`: Static YAML security, trigger, Draft-PR, SHA-pinning, `env:`-only interpolation, `$GITHUB_STEP_SUMMARY`, and `docs/REPO_AND_HOSTING_CONFIG.md` inventory checks.
- `tests/governance/pr-hygiene-validator.test.ts`: Pure function tests + local `os.tmpdir()` git CLI tests covering every PR title, commit-range, PR-body `Context:`, version/changelog guard, and bot-exemption/anti-spoofing edge case.
- `tests/governance/dependabot-and-codeowners.test.ts`: Structural validation of `.github/dependabot.yml` and `.github/CODEOWNERS`.
- `tests/governance/automations-templates.test.ts`: Regression tests confirming `.github/PULL_REQUEST_TEMPLATE.md` and Sidecar 2 prompt remain aligned with zero `- [ ]` checkboxes.

### Edge Cases Explicitly Covered

1. Dependabot grouped PR title exceeding 72 chars (`chore(deps): bump the npm-minor-patch group across 1 directory with 3 updates`) -> PASS.
2. Fork or non-bot PR attempting to spoof `release-please--branches--main` branch name to edit `package.json` `"version"` or `CHANGELOG.md` -> FAIL.
3. Genuine `release-please` PR re-triggered by maintainer close/reopen (`pull_request.user.login === 'github-actions[bot]'`, `head.ref` starts with `release-please--`, `isSameRepo === true`) -> PASS.
4. Normal PR modifying `package.json` / `package-lock.json` dependencies without changing `"version"` (e.g., Issue #18 or Dependabot) -> PASS.
5. Feature branch created before `main` receives a `release-please` version bump -> `merge-base` diff prevents false positive -> PASS.
6. PR touching `docs/` with `Context:\n- None` placeholder copied verbatim from template -> FAIL (forces concrete context bullets).
7. PR touching only `src/` with `Context:\n- None` left in template -> PASS (not touching `AGENTS.md`/`docs/`/`.agents/`).
8. PR containing a commit created with `git commit --no-verify` (bad header or missing body) -> FAIL naming exact commit SHA.

---

## VALIDATION COMMANDS

Execute every command from repository/worktree root and confirm exit code `0`:

### Level 1: Typecheck & Lint

```bash
npx tsc --noEmit --incremental false
npm run lint
```

### Level 2: Offline Unit & Governance Tests

```bash
npm test
```

### Level 3: Production Build

```bash
npm run build
```

---

## 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

All checks executable directly by the implementing agent (and Sidecar 3) without external dashboards:
1. Run `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` — verify exit `0` and inspect total passing test counts.
2. Run a local dry-run probe of `scripts/validate-pr-hygiene.mjs` against the PR branch (`BASE_SHA=main`, `HEAD_SHA=HEAD`, actual PR title and `.gh-pr-body.md` body) to confirm exit `0` and verify the generated Markdown summary table before pushing.
3. Verify `git diff --stat` confirms zero unintended edits to `src/`, `package.json` `"version"`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, or live `~/.gemini/config/` files.
4. Confirm `.github/workflows/pr-hygiene.yml` executes and passes on Issue #16's own Draft PR (`gh pr checks`).

### Tier 2: External / Manual Owner Steps

#### Before Merge
- None *(All new governance checks are informational and non-blocking; `PR Hygiene` runs automatically on the PR without Ruleset edits.)*

#### After Merge
1. **Sync updated local automation template** (required because `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` was updated):
   ```powershell
   pwsh -File .agents/automations/antigravity/sync-automations.ps1
   ```
2. **Verify Dependabot Security Updates toggle in GitHub Settings**: In **Settings -> Code security**, confirm **Dependabot security updates** is enabled alongside the already-enabled **Dependabot alerts** (`gh api repos/tommardev/eshop-trust-checker/vulnerability-alerts`), and verify under **Insights -> Dependency graph -> Dependabot** that `.github/dependabot.yml` parses with zero configuration errors.
3. *(Optional)* Decide whether to add `PR Hygiene` to `Protect main` required status checks in **Settings -> Rules -> Rulesets -> Protect main** after observing 2–3 green PR runs (keeping `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 & 5 in sync if promoted).

---

## ACCEPTANCE CRITERIA

- [ ] `.github/dependabot.yml` configures weekly grouped `npm` and `github-actions` updates (`directory: "/"`, `open-pull-requests-limit: 5`, `commit-message: { prefix: "chore", include: "scope" }`), groups both `applies-to: security-updates` and `applies-to: version-updates` (`minor`/`patch`, `*`), and ignores breaking majors for `next`, `eslint-config-next`, `eslint`, `react`, `react-dom`, `@types/react`, and `@types/react-dom`.
- [ ] `.github/PULL_REQUEST_TEMPLATE.md` retains all 7 evidence-first headings with zero `- [ ]` checkboxes, adds `## Context (AI Layer & Docs)` (with standalone `Context:` line), adds 2-line evidence-first `## AI Assistance Disclosure`, and includes offline-mock, Preview URL, and security/SSRF cues.
- [ ] `.github/CODEOWNERS` assigns default ownership `* @tommardev` without raw personal emails.
- [ ] `.github/workflows/pr-hygiene.yml` + `scripts/validate-pr-hygiene.mjs` enforce Layer-3 PR hygiene (Conventional Commit titles, no `(#N)`, no `!`/`BREAKING CHANGE:`/`Release-As:`, per-commit validation via `scripts/validate-commit-msg.mjs`, PR-body `Context:` on `AGENTS.md`/`docs/`/`.agents/` diffs, Pre-1.0 `"version"`/`CHANGELOG.md` guard) with Draft-PR compatibility, 40-char SHA-pinned actions, minimal read-only permissions, `timeout-minutes: 5`, zero `${{` inside `run:`, and an `if: always()` `$GITHUB_STEP_SUMMARY` step.
- [ ] `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` aligns Step 6 PR body generation with `## Context (AI Layer & Docs)` and `## AI Assistance Disclosure`.
- [ ] Offline tests in `tests/workflows/pr-hygiene-workflow.test.ts`, `tests/governance/pr-hygiene-validator.test.ts`, `tests/governance/dependabot-and-codeowners.test.ts`, and `tests/governance/automations-templates.test.ts` pass 100% deterministically without network access.
- [ ] `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` checks off Tasks `4.1`, `5.2`, `5.3` with an Iteration Log entry, and `docs/REPO_AND_HOSTING_CONFIG.md` updates Section 1 and Section 5 (6 active workflows).
- [ ] `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` all pass with zero errors.

---

## COMPLETION CHECKLIST

- [ ] All tasks 1–9 completed in order
- [ ] Zero `- [ ]` checkboxes introduced in `.github/PULL_REQUEST_TEMPLATE.md`
- [ ] Issue #16's own Draft PR body includes `## Context (AI Layer & Docs)` (with real `Context:` bullets) and `## AI Assistance Disclosure`
- [ ] `npx tsc --noEmit --incremental false` passes
- [ ] `npm run lint` passes
- [ ] `npm test` passes 100% offline
- [ ] `npm run build` passes
- [ ] `pwsh -File .agents/automations/antigravity/sync-automations.ps1` listed under `### After Merge` in the PR body's `## Manual Owner Actions`

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Repo-local `scripts/validate-pr-hygiene.mjs` instead of `amannn/action-semantic-pull-request`:**
   - Issue #16's original body (2026-11-18) mentioned a SHA-pinned title-check action, while Comment #3 (2026-11-29) expanded `.github/workflows/pr-hygiene.yml` into full Layer-3 enforcement (rejecting `(#<N>)` and `!` / `BREAKING CHANGE:`, reusing `scripts/validate-commit-msg.mjs` across PR commits and PR-body `Context:`, and guarding `"version"` / `CHANGELOG.md`). Because `amannn/action-semantic-pull-request` cannot perform those repo-specific checks, implementing all four checks cleanly in `scripts/validate-pr-hygiene.mjs` on top of the already-pinned `actions/checkout` and `actions/setup-node` avoids duplicate logic and adds zero third-party action surface.
2. **Assumed — Evidence-first bullets (not `- [ ]` checkboxes) for `## AI Assistance Disclosure`:**
   - Comment #4 suggested a 2-line "AI Assistance Disclosure checkbox/field", whereas Comment #1 and the existing test lock (`tests/governance/automations-templates.test.ts:870`) explicitly prohibit `- [ ]` checkboxes in `.github/PULL_REQUEST_TEMPLATE.md`. Using 2 structured bullet fields satisfies both Comment #4 and the anti-checkbox-blindness contract without weakening the test lock.
3. **Assumed — Also ignore `@types/react` and `@types/react-dom` `>= 19.0.0` in `.github/dependabot.yml`:**
   - Keeping `@types/react` and `@types/react-dom` on `18.x` alongside `react` and `react-dom` (`18.3.1`) prevents TypeScript build breakages until Issue #30 upgrades the React 19 stack together.
4. **Assumed — Include minimal Sidecar 2 PR-body alignment in `.agents/automations/`:**
   - Without updating Sidecar 2's Step 6 PR body list to emit `## Context (AI Layer & Docs)` (with standalone `Context:`) and `## AI Assistance Disclosure`, upcoming automated PRs (`#17`, `#18`, `#19`, `#51` — all of which touch `docs/`) would immediately fail the new `pr-hygiene.yml` check. Comment #3 only warned against duplicating `#48`'s `.githooks/commit-msg` or sidecar `-F` commit changes; adding the PR-body sections keeps the autonomous pipeline unblocked once the owner runs `sync-automations.ps1` after merge.
5. **Assumed — Keep `PR Hygiene` informational (not required in `Protect main`) in this PR:**
   - Changing GitHub Rulesets is a manual owner action outside PR code changes; `docs/REPO_AND_HOSTING_CONFIG.md` records it as informational (`No`) until the maintainer chooses to promote it.
6. **Assumed — Include all 9 repo Conventional Commit types (`perf` in addition to the 8 listed in the roadmap):**
   - `AGENTS.md:104` and `scripts/validate-commit-msg.mjs:7` allow `feat|fix|refactor|docs|test|chore|ci|perf|style`; inheriting `HEADER_REGEX` from `scripts/validate-commit-msg.mjs` keeps local hooks and CI 100% consistent.

---

## NOTES (open canvas)

- **Why `merge-base` matters for the `"version"` / `CHANGELOG.md` guard:** When a `release-please` PR merges to `main`, `package.json` `"version"` and `CHANGELOG.md` update on `main`. Any concurrently open feature branch still has the previous version on its commits. Comparing `<mergeBase>..<headSha>` instead of `<baseSha>..<headSha>` ensures the guard inspects strictly what the PR author changed on their branch, eliminating false failures until rebase/update.
- **Why Dependabot PRs will pause Sidecars 1 & 2 (Core 1a):** `docs/AUTOMATION_WORKFLOW.md` Core 1a intentionally pauses autonomous planning/implementation whenever any open PR exists. Grouping `minor`/`patch` updates weekly on Monday 06:00 UTC (`open-pull-requests-limit: 5`) minimizes Dependabot PR noise to at most 1–2 grouped PRs per week.
- **Permission rationale for `pr-hygiene.yml`:** Because `pr-hygiene.yml` runs `actions/checkout` (`fetch-depth: 0`) to inspect commit messages and `merge-base` diffs without calling write APIs, job-level permissions are strictly `{ contents: read, pull-requests: read }` with top-level `permissions: {}`.

---

## AMENDMENTS

*(Empty at plan creation)*

# Feature: PR-Time Gitleaks Secret Scanning and `npm audit` Security Workflow

The following plan is complete and self-contained for one-pass autonomous implementation of GitHub Issue `#17` (Roadmap Phase 4 Tasks `4.2` and `4.3`). Validate codebase patterns, file line references, and task sanity before editing.

Pay special attention to:
- **Gitleaks `pull-requests: read` requirement:** Primary-source inspection of `gitleaks/gitleaks-action@v3.0.0` (`src/gitleaks.js:373-380`) proves `ScanPullRequest()` calls `GET /repos/{owner}/{repo}/pulls/{pull_number}/commits`, which GitHub rejects with `HTTP 403 Resource not accessible by integration` (`x-accepted-github-permissions: pull_requests=read`) whenever a workflow declares explicit `permissions:` omitting `pull-requests: read` (even on public repos). Keep top-level `permissions: {}`, grant `gitleaks` strictly read-only `contents: read` + `pull-requests: read` (with `GITLEAKS_ENABLE_COMMENTS: 'false'` so zero write scopes are needed), and grant `audit` strictly `contents: read`.
- **Existing premature-badge test guard:** `tests/governance/governance.test.ts` (lines 243–251) currently asserts that `README.md` does **not** include `workflows/security.yml`. You MUST update `tests/governance/governance.test.ts` alongside `README.md` so `npm test` stays green.
- **Zero baseline high/critical advisories verified:** Live `npm audit --audit-level=high` on `main` exits `0` (`0` high/critical vulnerabilities; `9` moderate advisories in `css-what` via `cheerio` and `glob` via `eslint@8.57.1`, tracked separately / Issue `#30`). Do **not** upgrade `package.json`, `package-lock.json`, or any npm packages in this PR.
- **No hardcoded SHA strings in workflow tests:** Follow PR `#69` convention — validate action pinning with `SHA_PINNED_USES_REGEX` from `tests/helpers/workflow-yaml.ts` (40-char hex SHA + `# vX.Y.Z`) rather than hardcoding commit hashes in test assertions, so future Dependabot SHA bumps do not break tests.

---

## Feature Description

Add `.github/workflows/security.yml` (`name: Security`) implementing Roadmap Phase 4 tasks `4.2` (`npm audit --audit-level=high` dependency vulnerability audit gate) and `4.3` (PR-time and scheduled Gitleaks secret scanning) to complement the repository's already-enabled GitHub Secret Scanning, Push Protection, and CodeQL (`#32`). Back the workflow with deterministic offline contract tests in `tests/workflows/security-workflow.test.ts`, update `tests/governance/governance.test.ts`, add the live `Security` status badge to `README.md`, and sync `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` and `docs/REPO_AND_HOSTING_CONFIG.md`.

## User Story

As a maintainer and contributor of `eshop-trust-checker`
I want automated PR-time, push-to-`main`, and weekly scheduled Gitleaks secret scanning and `npm audit --audit-level=high` checks in GitHub Actions
So that leaked secrets and high/critical npm dependency vulnerabilities are caught automatically before merge and continuously monitored on `main` without breaking Draft-PR automation or requiring paid licenses.

## Problem Statement

While `tommardev/eshop-trust-checker` already runs CodeQL SAST (`codeql.yml`), Dependabot alerts/PRs (`dependabot.yml`), and GitHub native Secret Scanning + Push Protection (`#32`), Roadmap Phase 4 still has two open items (`4.2` and `4.3`):
1. No automated CI gate runs `npm audit --audit-level=high` on pull requests, pushes to `main`, or a weekly schedule to detect newly published high/critical npm advisories.
2. No PR-time Gitleaks check (`gitleaks/gitleaks-action`) scans commit diffs for generic high-entropy secrets and non-provider patterns not covered by GitHub's default secret scanning patterns.
3. `README.md` lacks the live `Security` workflow status badge (still explicitly guarded as premature in `tests/governance/governance.test.ts:243`), and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Tasks `4.2`–`4.3` remain unchecked.

## Solution Statement

Deliver Issue `#17` in three clean, offline-verified phases on branch `feat/issue-17-security-gitleaks-and-npm-audit-workflow`:
1. **Create `.github/workflows/security.yml`:**
   - Workflow `name: Security`, Draft-PR-compatible `on: pull_request` (`main`), `push` (`main`), weekly `schedule` (`cron: '37 4 * * 1'`, staggered off Dependabot `0 3 * * 1` and CodeQL `23 4 * * 1`), and `workflow_dispatch: {}`.
   - Top-level `permissions: {}` and PR-only `concurrency` cancellation (`${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`).
   - Two parallel `ubuntu-latest` jobs (`timeout-minutes: 10`, zero `needs:`):
     - `gitleaks`: `permissions: { contents: read, pull-requests: read }`, SHA-pinned `actions/checkout` (`v7.0.1`, `fetch-depth: 0`, `persist-credentials: false`), SHA-pinned `gitleaks/gitleaks-action` (`v3.0.0`, `node24` runtime) with `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` and `GITLEAKS_ENABLE_COMMENTS: 'false'` (no `GITLEAKS_LICENSE`), plus an `if: always()` `$GITHUB_STEP_SUMMARY` table passing `${{ ... }}` via `env:`.
     - `audit`: `permissions: { contents: read }`, SHA-pinned `actions/checkout` (`v7.0.1`, `persist-credentials: false`), SHA-pinned `actions/setup-node` (`v7.2.0`, `node-version: '24'`, `cache: 'npm'`), `npm ci --ignore-scripts`, `npm audit --audit-level=high`, plus an `if: always()` `$GITHUB_STEP_SUMMARY` table passing `${{ ... }}` via `env:`.
2. **Add & Update Offline Contract Tests:**
   - Create `tests/workflows/security-workflow.test.ts` reusing `tests/helpers/workflow-yaml.ts` (zero external deps, zero live network calls).
   - Update `tests/governance/governance.test.ts` to assert the live `Security` badge in `README.md` and remove the obsolete `prematureWorkflowBadges` guard for `workflows/security.yml`.
3. **Sync Documentation & Badges:**
   - Add the live `Security` workflow badge to `README.md` right after the `CodeQL` badge (preserving `<!-- x-release-please-version -->`).
   - Check off Tasks `4.2` and `4.3` and append an Iteration Log row in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`.
   - Register `.github/workflows/security.yml` in `docs/REPO_AND_HOSTING_CONFIG.md` Section 5 (updating active workflow count `6` -> `7`, marked `No (informational)`) and note its read-only `GITHUB_TOKEN` usage in Section 4 (leaving Section 2 `Required Status Checks (6)` untouched).

## Out of Scope / Non-Goals

- **Not included:** Major stack upgrades (`next`, `react`, `eslint` — tracked in Issue `#30`) or modifying `package.json` / `package-lock.json` / `npm` dependencies (`npm audit --audit-level=high` already passes with `0` high/critical advisories).
- **Not included:** Automatically modifying the `Protect main` GitHub branch ruleset (`28117663`) to make `audit` or `gitleaks` required status checks — promoting either check stays an optional `After Merge` Manual Owner Action after observing clean live runs on `main`.
- **Not changing:** `.github/workflows/ci.yml`, `.github/workflows/codeql.yml`, `.github/workflows/pr-hygiene.yml`, `.github/workflows/preview-smoke.yml`, `.github/workflows/release-please.yml`, `.github/workflows/loc-badge.yml`, `.agents/automations/**`, `.env.example`, `package.json` `"version"`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Not included:** Paid/org-only `GITLEAKS_LICENSE` secret or third-party SaaS secret-scanning integrations.

## Feature Metadata

**Feature Type**: Enhancement (CI/CD Security Workflow & Contract Tests)
**Estimated Complexity**: Low–Medium (1 new workflow, 1 new contract test suite, 1 governance test update, 3 documentation/badge updates; zero runtime app code or dependency changes)
**Primary Systems Affected**: `.github/workflows/`, `tests/workflows/`, `tests/governance/`, `README.md`, `docs/`
**Dependencies**: None (`#14` Core CI, `#16` Governance/Dependabot, `#32` Public Security/CodeQL, and `#43` `tests/helpers/workflow-yaml.ts` are all merged on `main`). Zero new npm dependencies.

## Related Work

**Implements**: GitHub Issue `#17` (`ci(security): add PR-time Gitleaks secret scanning and npm audit workflow`) · **Roadmap**: `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (Phase 4 Tasks `4.2` & `4.3`)

**Back-references** (plans this builds on or inherits decisions from):

- `.agents/plans/issue-32-codeql-security-ruleset.md` — Why: established `README.md` workflow badge formatting, `codeql.yml` hardening pattern (`permissions: {}` + job-level scopes, weekly cron, `$GITHUB_STEP_SUMMARY`), and the `workflows/security.yml` premature-badge guard in `governance.test.ts` that this issue completes.
- `.agents/plans/issue-43-extract-workflow-yaml-helpers-and-tests-dir.md` — Why: established `tests/helpers/workflow-yaml.ts` and the `tests/workflows/` contract test seam.
- `.agents/plans/issue-16-dependabot-pr-template-codeowners-and-pr-hygiene.md` — Why: established Draft-PR-compatible `pull_request` workflow testing and `pr-hygiene.yml` read-only `contents: read` + `pull-requests: read` pattern.

**Forward-references**:

- Issue `#30` (Next.js 16 / React 19 / ESLint 9 upgrade) — Will clear the remaining moderate `eslint@8.57.1` (`glob`) advisory; `security.yml` continues guarding against `high`/`critical` regressions across the upgrade.

---

## CONTEXT REFERENCES

### Relevant Codebase Files IMPORTANT: YOU MUST READ THESE FILES BEFORE IMPLEMENTING!

- `.github/workflows/ci.yml` (lines 1–70) — Why: canonical SHA-pinned `actions/checkout` (`v7.0.1`) and `actions/setup-node` (`v7.2.0`, `node-version: '24'`, `cache: 'npm'`), PR-only `concurrency`, lowercase job names, and `if: always()` `$GITHUB_STEP_SUMMARY` Markdown table via `env:`.
- `.github/workflows/codeql.yml` (lines 1–80) — Why: canonical `push` + `pull_request` (`main`) + weekly `schedule` + `workflow_dispatch` triggers, top-level `permissions: {}` with job-level minimal permissions, and `if: always()` summary step.
- `.github/workflows/pr-hygiene.yml` (lines 1–78) — Why: canonical top-level `permissions: {}` with job-level read-only `contents: read` + `pull-requests: read`, `fetch-depth: 0`, and Draft-PR compatibility.
- `tests/helpers/workflow-yaml.ts` (lines 1–295) — Why: shared offline YAML contract helpers (`SHA_PINNED_USES_REGEX`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractRunBlocks`, `extractUsesLines`, `hasMainBranchTarget`, `isBlankOrComment`, `readRepoText`, `resolveRepoPath`, `splitLines`).
- `tests/workflows/codeql-workflow.test.ts` (lines 1–334) — Why: canonical offline contract test pattern for scheduled/PR/push security workflows.
- `tests/workflows/pr-hygiene-workflow.test.ts` (lines 220–280) — Why: canonical `docs/REPO_AND_HOSTING_CONFIG.md` Section 2/5 sync assertion pattern (note line 237 asserts `Required Status Checks (\`6\`)` — do NOT alter Section 2).
- `tests/governance/governance.test.ts` (lines 185–253) — Why: lines 243–251 currently fail if `README.md` contains `workflows/security.yml`; must be updated when adding the `Security` badge.
- `README.md` (lines 1–17) — Why: top badge block (`CI` on line 6, `CodeQL` on line 7); preserve line 4 `<!-- x-release-please-version -->`.
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (lines 167–181, 257–269) — Why: Tasks `4.2`, `4.3`, and the Iteration Log table to update.
- `docs/REPO_AND_HOSTING_CONFIG.md` (lines 57–83) — Why: Section 4 (`GITHUB_TOKEN` row, line 66) and Section 5 (`Active Workflows Inventory`, lines 70–82) to update.
- `docs/agents/security.md` (lines 37–43) — Why: mandatory CI/CD hardening rules (40-char SHA pins, least-privilege permissions, `persist-credentials: false`, no `pull_request_target`, explicit `timeout-minutes`).
- `docs/agents/conventions.md` (lines 43–54) — Why: Pre-1.0 SemVer commit rules (`ci:` produces no version bump) and `$GITHUB_STEP_SUMMARY` rules.
- `docs/agents/testing.md` (lines 1–47) — Why: `tests/workflows/` seam rules, explicit `.ts` relative imports inside `tests/`, offline testing rules, and the 4 standard validation commands.
- `docs/AUTOMATION_WORKFLOW.md` (lines 239–241) — Why: Draft-PR workflow compatibility rule for `#17`.

### New Files to Create

- `.github/workflows/security.yml` — Hardened GitHub Actions security workflow running parallel `gitleaks` and `audit` jobs.
- `tests/workflows/security-workflow.test.ts` — Deterministic offline contract tests verifying `.github/workflows/security.yml`, `README.md` Security badge, and `docs/REPO_AND_HOSTING_CONFIG.md` inventory alignment.

### Relevant Documentation YOU SHOULD READ THESE BEFORE IMPLEMENTING!

- [gitleaks/gitleaks-action v3.0.0 Release & README](https://github.com/gitleaks/gitleaks-action/releases/tag/v3.0.0)
  - Specific details: `v3.0.0` migrates `action.yml` runtime from `node20` to `node24` (required because GitHub removed Node 20 from hosted runners in September 2026); personal accounts (`tommardev`) require no `GITLEAKS_LICENSE`; `GITLEAKS_ENABLE_COMMENTS: 'false'` disables PR review comments (eliminating any need for `pull-requests: write`); `steps.gitleaks.outputs.exit-code` reports the Gitleaks CLI exit code (`0` clean, `2` leaks).
- [GitHub Docs: Adding a job summary](https://docs.github.com/actions/using-workflows/workflow-commands-for-github-actions#adding-a-job-summary)
  - Why: Required `if: always()` `$GITHUB_STEP_SUMMARY` format per `AGENTS.md` and `docs/agents/conventions.md:52-54`.
- [npm Docs: `npm audit`](https://docs.npmjs.com/cli/v11/commands/npm-audit)
  - Specific options: `--audit-level=high` exits non-zero only on `high` or `critical` advisories.

#### Verified 40-Character Action Commit SHAs (Verified 2026-12-21 via repo workflows & `gh api`)

| Action | Release Tag | Verified 40-Char Commit SHA | Runtime | Source |
| :--- | :--- | :--- | :--- | :--- |
| `actions/checkout` | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` | `node24` | `.github/workflows/ci.yml:31` |
| `actions/setup-node` | `v7.2.0` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | `node24` | `.github/workflows/ci.yml:37` |
| `gitleaks/gitleaks-action` | `v3.0.0` | `e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e` | `node24` | `gh api repos/gitleaks/gitleaks-action/commits/v3.0.0` (PGP verified) |

### Patterns to Follow

**1. Workflow Hardening & Summary Pattern (`.github/workflows/ci.yml`, `codeql.yml`, `pr-hygiene.yml`):**
- Top-level `permissions: {}` with job-level minimal read-only permissions (`gitleaks`: `contents: read` + `pull-requests: read`; `audit`: `contents: read`). Zero `: write` scopes anywhere.
- PR-only concurrency cancellation:
  ```yaml
  concurrency:
    group: ${{ github.workflow }}-${{ github.ref }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```
- Every `uses:` pinned to a 40-char commit SHA with `# vX.Y.Z`; every `actions/checkout` sets `persist-credentials: false`.
- Every job ends with an `if: always()` summary step passing `${{ ... }}` exclusively via `env:` and appending a concise Markdown table via `| tee -a "$GITHUB_STEP_SUMMARY"`.

**2. Offline Workflow Contract Test Pattern (`tests/workflows/codeql-workflow.test.ts`, `tests/workflows/pr-hygiene-workflow.test.ts`):**
- Uses only Node.js built-ins (`node:test`, `node:assert/strict`, `node:fs`) and `../helpers/workflow-yaml.ts` (explicit `.ts` relative import; no `@/*` alias in `tests/`).
- Uses `SHA_PINNED_USES_REGEX` rather than hardcoding commit SHAs so Dependabot SHA bumps keep tests green.
- Splits file contents via `splitLines()` (`/\r?\n/`) for Windows/Linux parity.

**3. Badge Formatting Pattern (`README.md:3–16`):**
- One Markdown badge per line, no blank lines inside the top badge block, preserving line 4 `<!-- x-release-please-version -->`.

---

## IMPLEMENTATION PLAN

Phases execute sequentially in the isolated worktree `worktrees/issue-17-security-gitleaks-and-npm-audit-workflow` on branch `feat/issue-17-security-gitleaks-and-npm-audit-workflow`.

### Phase 1: Create `.github/workflows/security.yml`

Author the hardened Security workflow with parallel `gitleaks` and `audit` jobs using verified `node24` 40-char SHA-pinned actions, minimal read-only permissions, `timeout-minutes: 10`, Draft-PR-compatible triggers, and `if: always()` `$GITHUB_STEP_SUMMARY` steps.

### Phase 2: Add Offline Contract Tests & Update Governance Test

**Depends on:** Phase 1 (contract tests read `.github/workflows/security.yml`)

Create `tests/workflows/security-workflow.test.ts` reusing `tests/helpers/workflow-yaml.ts` and update `tests/governance/governance.test.ts` to expect the live `Security` badge in `README.md`.

### Phase 3: Sync README Badge & Repository Documentation

**Depends on:** Phase 1 (can be authored before running Phase 2 tests so README/docs sync assertions pass immediately)

Update `README.md` (add `Security` badge), `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (check off `4.2` and `4.3` + Iteration Log), and `docs/REPO_AND_HOSTING_CONFIG.md` (register `security.yml` in Section 5 as `No (informational)` and mention it in Section 4 `GITHUB_TOKEN`), then run full 4-command validation.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently verifiable.

### 1. CREATE `.github/workflows/security.yml`

- **IMPLEMENT**: Create `.github/workflows/security.yml` with spaces only (no tabs) and the exact hardened YAML below:
  ```yaml
  # Security & supply-chain checks (docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md Tasks 4.2 & 4.3).
  # Runs PR-time/scheduled Gitleaks secret scanning and npm audit (--audit-level=high)
  # in parallel on pull requests (including Draft PRs), pushes to main, a weekly schedule,
  # and manual dispatch.
  name: Security

  on:
    pull_request:
      branches:
        - main
    push:
      branches:
        - main
    schedule:
      - cron: '37 4 * * 1'
    workflow_dispatch: {}

  permissions: {}

  concurrency:
    group: ${{ github.workflow }}-${{ github.ref }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}

  jobs:
    gitleaks:
      name: gitleaks
      runs-on: ubuntu-latest
      timeout-minutes: 10
      permissions:
        contents: read
        pull-requests: read
      steps:
        - name: Checkout repository
          id: checkout
          uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            fetch-depth: 0
            persist-credentials: false

        - name: Scan repository for secrets
          id: gitleaks
          uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e # v3.0.0
          env:
            GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
            GITLEAKS_ENABLE_COMMENTS: 'false'

        - name: Summarize run
          if: always()
          env:
            EVENT_NAME: ${{ github.event_name }}
            CHECKOUT_OUTCOME: ${{ steps.checkout.outcome }}
            GITLEAKS_OUTCOME: ${{ steps.gitleaks.outcome }}
            GITLEAKS_EXIT_CODE: ${{ steps.gitleaks.outputs.exit-code }}
          run: |
            {
              echo "### Security Summary (gitleaks)"
              echo ""
              echo "| Field | Value |"
              echo "| --- | --- |"
              echo "| Trigger | \`${EVENT_NAME}\` |"
              echo "| Checkout (fetch-depth: 0) | \`${CHECKOUT_OUTCOME:-skipped}\` |"
              echo "| Gitleaks scan | \`${GITLEAKS_OUTCOME:-skipped}\` |"
              echo "| Gitleaks exit code | \`${GITLEAKS_EXIT_CODE:-n/a}\` |"
            } | tee -a "$GITHUB_STEP_SUMMARY"

    audit:
      name: audit
      runs-on: ubuntu-latest
      timeout-minutes: 10
      permissions:
        contents: read
      steps:
        - name: Checkout repository
          id: checkout
          uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            persist-credentials: false

        - name: Setup Node.js
          id: setup-node
          uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
          with:
            node-version: '24'
            cache: 'npm'

        - name: Install dependencies (scripts disabled)
          id: install
          run: npm ci --ignore-scripts

        - name: Run npm dependency audit (high+)
          id: audit
          run: npm audit --audit-level=high

        - name: Summarize run
          if: always()
          env:
            EVENT_NAME: ${{ github.event_name }}
            NODE_VERSION: ${{ steps.setup-node.outputs.node-version }}
            NPM_CACHE_HIT: ${{ steps.setup-node.outputs.cache-hit }}
            INSTALL_OUTCOME: ${{ steps.install.outcome }}
            AUDIT_OUTCOME: ${{ steps.audit.outcome }}
          run: |
            {
              echo "### Security Summary (audit)"
              echo ""
              echo "| Field | Value |"
              echo "| --- | --- |"
              echo "| Trigger | \`${EVENT_NAME}\` |"
              echo "| Node.js | \`${NODE_VERSION:-n/a}\` |"
              echo "| npm cache hit | \`${NPM_CACHE_HIT:-false}\` |"
              echo "| npm ci --ignore-scripts | \`${INSTALL_OUTCOME:-skipped}\` |"
              echo "| npm audit --audit-level=high | \`${AUDIT_OUTCOME:-skipped}\` |"
            } | tee -a "$GITHUB_STEP_SUMMARY"
  ```
- **PATTERN**: `.github/workflows/ci.yml` (lines 1–70), `.github/workflows/codeql.yml` (lines 1–80), `.github/workflows/pr-hygiene.yml` (lines 17–37).
- **GOTCHA**:
  - **Assumed — `pull-requests: read` on `gitleaks` job (read-only):** `gitleaks/gitleaks-action@v3.0.0` calls `GET /repos/{owner}/{repo}/pulls/{pull_number}/commits` on `pull_request` events; omitting `pull-requests: read` causes `HTTP 403 Resource not accessible by integration` even on public repos. Setting `GITLEAKS_ENABLE_COMMENTS: 'false'` avoids any need for `pull-requests: write`.
  - Use `gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e # v3.0.0` (`node24`) — do **not** use `v2` (Node 20 was removed from GitHub-hosted runners).
  - Never include `GITLEAKS_LICENSE`, `pull_request_target`, Draft-PR exclusions (`!github.event.pull_request.draft`), `: write` permissions, or inline `${{ ... }}` inside any `run:` block.
  - Keep `npm ci --ignore-scripts` before `npm audit --audit-level=high` so `actions/setup-node` `cache: 'npm'` always has a valid cache directory, lockfile sync is verified on weekly runs, and untrusted npm install scripts never execute in the security workflow.
- **VALIDATE**: Validated by Task 5 (`tests/workflows/security-workflow.test.ts`).
- **SATISFIES**: AC #1, AC #2, AC #3, AC #4.

### 2. UPDATE `README.md`

- **IMPLEMENT**: Add the live `Security` workflow status badge directly after the `CodeQL` badge (line 7) and before the `Next.js` badge (line 8):
  ```markdown
  [![Security](https://github.com/tommardev/eshop-trust-checker/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/tommardev/eshop-trust-checker/actions/workflows/security.yml)
  ```
- **PATTERN**: `README.md` (lines 6–7) — exact same GitHub Actions badge URL structure (`?branch=main`) and single-line badge block layout with zero blank lines.
- **GOTCHA**: Do **not** alter line 4 (`<!-- x-release-please-version -->`), version string `v0.1.6`, or any other existing badges.
- **VALIDATE**: Verified by Task 4 (`tests/governance/governance.test.ts`) and Task 5 (`tests/workflows/security-workflow.test.ts`).
- **SATISFIES**: AC #6 (`Security` badge in `README.md`).

### 3. UPDATE `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` & `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**:
  1. In `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`:
     - Update Task `4.2` (lines 167–172) from `- [ ]` to `- [x]`, update `**Files:**` to `.github/workflows/security.yml`, `tests/workflows/security-workflow.test.ts`, and add a concise `**Status:**` bullet noting the `audit` job runs `npm ci --ignore-scripts` and `npm audit --audit-level=high` on PRs, `main`, weekly schedule (`37 4 * * 1`), and `workflow_dispatch` with `0` baseline high/critical advisories.
     - Update Task `4.3` (lines 174–180) from `- [ ]` to `- [x]`, updating `**Status:**` to record that `.github/workflows/security.yml` adds the parallel `gitleaks` job (`gitleaks/gitleaks-action@v3.0.0`, `fetch-depth: 0`, `GITHUB_TOKEN`, read-only `contents: read` + `pull-requests: read`, `GITLEAKS_ENABLE_COMMENTS: 'false'`, no `GITLEAKS_LICENSE`) alongside GitHub's native Secret Scanning, Push Protection, and empty `.env.example`.
     - Append a new dated row to `## Iteration Log` (after line 269) recording Tasks `4.2, 4.3` for `feat/issue-17-security-gitleaks-and-npm-audit-workflow` (Issue `#17`).
  2. In `docs/REPO_AND_HOSTING_CONFIG.md`:
     - In Section 4 (`Environment Variables & Secrets Matrix`, line 66 `GITHUB_TOKEN` row): include `.github/workflows/security.yml` (read-only PR commit listing for Gitleaks scan).
     - In Section 5 (`Active Workflows Inventory`, line 72): update `Only the 6 active workflows currently present in .github/workflows/ are listed below:` to `Only the 7 active workflows currently present in .github/workflows/ are listed below:`.
     - Append a new row to the Section 5 table (after line 81):
       ```markdown
       | [`.github/workflows/security.yml`](../.github/workflows/security.yml) | `Security` | `pull_request` & `push` (`main`), weekly schedule (`37 4 * * 1`), `workflow_dispatch` | `gitleaks`, `audit` | No (informational) | Parallel PR-time & scheduled Gitleaks secret scanning (`fetch-depth: 0`, `GITLEAKS_ENABLE_COMMENTS: 'false'`) and `npm audit --audit-level=high` dependency vulnerability audit |
       ```
- **PATTERN**: `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (lines 158–166, 265–269) and `docs/REPO_AND_HOSTING_CONFIG.md` (lines 66, 72–82).
- **GOTCHA**:
  - Do **not** edit Section 2 (`Branch Ruleset (Protect main)`) in `docs/REPO_AND_HOSTING_CONFIG.md` — `Required Status Checks (\`6\`)` stays unchanged and is enforced by `tests/workflows/pr-hygiene-workflow.test.ts:237`.
  - Keep `No (informational)` in the `security.yml` row until the maintainer explicitly chooses to promote `audit` or `gitleaks` in the GitHub Ruleset.
- **VALIDATE**: Verified by Task 5 (`tests/workflows/security-workflow.test.ts`) and `tests/workflows/pr-hygiene-workflow.test.ts`.
- **SATISFIES**: AC #6 (Roadmap `4.2`/`4.3` checked off, `security.yml` registered in `docs/REPO_AND_HOSTING_CONFIG.md`).

### 4. UPDATE `tests/governance/governance.test.ts`

- **IMPLEMENT**: Update `tests/governance/governance.test.ts` (lines 185 and 226–252):
  - Rename the test description on line 185 from `'README.md includes governance pointers and Phase-A badges without premature workflow badges'` to `'README.md includes governance pointers, Phase-A badges, and live workflow badges'`.
  - Add a positive assertion right after the `codeql.yml` badge assertion (line 233):
    ```ts
    assert.ok(
      readme.includes('actions/workflows/security.yml/badge.svg'),
      'README.md must include Security workflow status badge',
    );
    ```
  - Remove the now-obsolete `prematureWorkflowBadges = ['workflows/security.yml']` block (lines 243–251).
- **PATTERN**: `tests/governance/governance.test.ts` (lines 226–234).
- **GOTCHA**: Do not weaken or remove any other governance assertions (`LICENSE`, `COMMERCIAL_LICENSE.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `x-release-please-version`, `24.x`/`24 LTS`, `ci.yml`, `codeql.yml`).
- **VALIDATE**: `npm test` (offline).
- **SATISFIES**: AC #6 and AC #7 (zero regressions in existing governance test suite).

### 5. CREATE `tests/workflows/security-workflow.test.ts`

- **IMPLEMENT**: Create deterministic offline contract test suite `tests/workflows/security-workflow.test.ts` reusing `tests/helpers/workflow-yaml.ts` (zero external libraries, zero network calls) verifying:
  1. **Structure, triggers, Draft-PR compatibility, and concurrency:**
     - `.github/workflows/security.yml` exists, contains zero `\t` tab characters, sets `name: Security`, never mentions `pull_request_target`, and never filters out Draft PRs (`!github.event.pull_request.draft`).
     - `on:` defines `pull_request` (`main`), `push` (`main`), weekly `schedule` (valid 5-field cron with single day-of-week), and `workflow_dispatch`.
     - `concurrency` uses `group: ${{ github.workflow }}-${{ github.ref }}` and `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.
  2. **Least-privilege read-only permissions & parallel job configuration:**
     - Top-level `permissions: {}`; zero `write-all` and zero `: write` permissions on any non-comment line.
     - Exact two parallel jobs `['gitleaks', 'audit']` (neither uses `needs:`), each with matching lowercase `name:`, `runs-on: ubuntu-latest`, and `timeout-minutes: 10`.
     - `gitleaks` job permissions are strictly `['contents: read', 'pull-requests: read']`.
     - `audit` job permissions are strictly `['contents: read']`.
  3. **40-char SHA pinning & job step invariants:**
     - Exact 4 `uses:` declarations (`2` `actions/checkout`, `1` `actions/setup-node`, `1` `gitleaks/gitleaks-action`), every one matching `SHA_PINNED_USES_REGEX` (no hardcoded SHA strings).
     - Every `actions/checkout` step sets `persist-credentials: false`.
     - `gitleaks` job: checkout precedes `gitleaks/gitleaks-action` and sets `fetch-depth: 0`; `gitleaks` step passes `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` and `GITLEAKS_ENABLE_COMMENTS: 'false'` via `env:`, and never references `GITLEAKS_LICENSE`.
     - `audit` job: checkout -> `actions/setup-node` (`node-version: '24'`, `cache: 'npm'`) -> `npm ci --ignore-scripts` -> `npm audit --audit-level=high` in exact order, without weakening `--audit-level=high` or masking exit codes (`|| true`).
  4. **`if: always()` `$GITHUB_STEP_SUMMARY` and expression safety:**
     - Both `gitleaks` and `audit` jobs have exactly 1 step writing to `$GITHUB_STEP_SUMMARY` with `if: always()`, `env:` containing `${{`, and headings `Security Summary (gitleaks)` / `Security Summary (audit)`.
     - Across all `run:` blocks (`4` total: `gitleaks` summary + `audit` install, audit, summary), zero blocks inline `${{`.
  5. **README & hosting config inventory sync:**
     - `README.md` contains the exact `Security` workflow status badge URL (`actions/workflows/security.yml/badge.svg?branch=main`).
     - `docs/REPO_AND_HOSTING_CONFIG.md` Section 5 lists `.github/workflows/security.yml`, `Security`, `gitleaks`, `audit`, and marks it `No (informational)` (preserving Section 2 `Required Status Checks (\`6\`)`).
     - `.env.example` contains no populated secret assignments (mirrors repo security baseline).
- **PATTERN**: `tests/workflows/codeql-workflow.test.ts` (lines 1–334) and `tests/workflows/pr-hygiene-workflow.test.ts` (lines 220–280).
- **IMPORTS**: `node:test`, `node:assert/strict`, `node:fs`, and `../helpers/workflow-yaml.ts` (explicit `.ts` extension per `docs/agents/testing.md:14`).
- **GOTCHA**: Do not hardcode 40-char commit SHAs in test assertions (use `SHA_PINNED_USES_REGEX`), and do not use `@/*` path aliases inside `tests/`. Keep tests 100% offline with zero network calls or child process executions of `npm audit`.
- **VALIDATE**: `npm test` (offline).
- **SATISFIES**: AC #5, AC #6, AC #7.

---

## TESTING STRATEGY

All tests MUST follow the offline mocking and contract-testing rules in `docs/agents/testing.md` so `npm test` runs 100% deterministically offline in sandbox and CI (zero live network, DNS, TLS, or npm registry calls).

### Unit & Contract Tests

- **`tests/workflows/security-workflow.test.ts` (New):** Pure Node.js offline YAML/doc contract test suite reusing `tests/helpers/workflow-yaml.ts`. Validates every security hardening invariant (40-char SHA pins, `persist-credentials: false`, `fetch-depth: 0`, top-level `permissions: {}`, read-only job permissions, zero `: write` scopes, `timeout-minutes: 10`, Draft-PR trigger compatibility, no `pull_request_target`, no `GITLEAKS_LICENSE`, `npm ci --ignore-scripts` -> `npm audit --audit-level=high`, `if: always()` `$GITHUB_STEP_SUMMARY` with `env:`-only expressions) plus `README.md` badge and `docs/REPO_AND_HOSTING_CONFIG.md` inventory sync.
- **`tests/governance/governance.test.ts` (Updated):** Verifies `README.md` now includes the live `Security` workflow status badge alongside `CI` and `CodeQL` without regressing any existing license, privacy, or `x-release-please-version` invariants.

### Edge Cases

- **Windows CRLF vs. Linux LF line endings:** `security-workflow.test.ts` uses `splitLines()` (`/\r?\n/`) from `tests/helpers/workflow-yaml.ts` so every regex assertion passes identically on Windows worktrees and `ubuntu-latest` CI runners.
- **Dependabot SHA updates:** Using `SHA_PINNED_USES_REGEX` (instead of pinned literal hashes in assertions) ensures future Dependabot `github-actions` SHA bumps keep `security-workflow.test.ts` green.
- **PR-hygiene Layer-3 check:** Commit message and PR title MUST use `ci(security): ...` (no `(#17)` in subject/title), include a `>=30`-char body, include standalone `Context:` bullets (because `docs/` files change), and include `Closes #17` in the PR body (matching `.github/PULL_REQUEST_TEMPLATE.md`).

---

## VALIDATION COMMANDS & 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

Execute all 4 standard validation commands from `AGENTS.md` and `docs/agents/testing.md` (using the worktree invocation pattern from `.agents/automations/runbooks/_shared.md` when running inside an isolated worktree):

1. **Typecheck:** `npx tsc --noEmit --incremental false`
2. **Lint:** `npm run lint`
3. **Offline Unit & Contract Tests:** `npm test`
4. **Production Build:** `npm run build`

Additional offline agent checks:
- Inspect `git diff` to confirm zero edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `.env.example`, or `.agents/automations/**`.
- Confirm `.github/workflows/security.yml` has zero tabs and matches all 3 verified `node24` 40-char SHAs.

### Tier 2: External / Manual Owner Steps

Carry the following into the PR's `## Manual Owner Actions` section:

- **Before Merge:**
  - Verify on the GitHub PR Checks tab that both live jobs in the new `Security` workflow (`gitleaks` and `audit`) run on the Draft/Ready PR and report `pass` (confirming `gitleaks/gitleaks-action@v3.0.0` lists PR commits cleanly with read-only `contents: read` + `pull-requests: read` and `npm audit --audit-level=high` exits `0`).
- **After Merge:**
  - Confirm the `Security` workflow runs green on `main` (and optionally trigger a manual `workflow_dispatch` run to verify full-history Gitleaks scan cleanliness) and confirm the `Security` badge in `README.md` renders green.
  - *(Optional)* After observing clean runs on `main`, decide whether to promote `audit` and/or `gitleaks` to required status checks in the `Protect main` Ruleset (`28117663`) — if promoted, update `docs/REPO_AND_HOSTING_CONFIG.md` Sections 2 & 5 and `tests/workflows/pr-hygiene-workflow.test.ts` in a dedicated follow-up commit/PR.

*(Note: This plan does NOT touch `.agents/automations/**`, so running `sync-automations.ps1` is NOT required.)*

---

## ACCEPTANCE CRITERIA

- [ ] **AC #1:** `.github/workflows/security.yml` created with `pull_request` (Draft-PR compatible), `push` (`main`), weekly `schedule`, and `workflow_dispatch` triggers; top-level `permissions: {}` with minimal read-only job permissions (`gitleaks`: `contents: read` + `pull-requests: read`; `audit`: `contents: read`); `timeout-minutes: 10` per job; PR-only `concurrency`; and 40-char SHA-pinned `actions/checkout` (`persist-credentials: false`), `actions/setup-node` (Node `24`, `cache: 'npm'`), and `gitleaks/gitleaks-action` (`v3.0.0`, `node24`) with `# vX.Y.Z` comments.
- [ ] **AC #2:** `gitleaks` job scans PRs and `main` with `fetch-depth: 0`, `GITHUB_TOKEN`, `GITLEAKS_ENABLE_COMMENTS: 'false'`, and zero `GITLEAKS_LICENSE` secret.
- [ ] **AC #3:** `audit` job runs `npm ci --ignore-scripts` and `npm audit --audit-level=high` on PRs, `main`, and weekly schedule without breaking major upgrades or new npm dependencies.
- [ ] **AC #4:** Both `gitleaks` and `audit` jobs include an `if: always()` `$GITHUB_STEP_SUMMARY` step passing `${{ ... }}` exclusively via `env:` (zero inline `${{` in any `run:` block).
- [ ] **AC #5:** Offline workflow contract tests added in `tests/workflows/security-workflow.test.ts` (reusing `tests/helpers/workflow-yaml.ts`) and `tests/governance/governance.test.ts` updated for the live `Security` badge.
- [ ] **AC #6:** Tasks `4.2` and `4.3` checked off (+ Iteration Log row) in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, `security.yml` registered in `docs/REPO_AND_HOSTING_CONFIG.md` (Section 5 as `No (informational)` + Section 4 `GITHUB_TOKEN` note), and live `Security` workflow status badge added to `README.md`.
- [ ] **AC #7:** All 4 validation commands pass: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.

---

## COMPLETION CHECKLIST

- [ ] `.github/workflows/security.yml` created and verified against all hardening rules
- [ ] `README.md` updated with `Security` workflow status badge (preserving `<!-- x-release-please-version -->`)
- [ ] `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`4.2`, `4.3`, Iteration Log) updated
- [ ] `docs/REPO_AND_HOSTING_CONFIG.md` (Section 4 `GITHUB_TOKEN` + Section 5 Active Workflows Inventory count `7` & `security.yml` row) updated without touching Section 2
- [ ] `tests/governance/governance.test.ts` updated and passing
- [ ] `tests/workflows/security-workflow.test.ts` created and passing offline
- [ ] All 4 validation commands pass (`tsc`, `lint`, `test`, `build`)
- [ ] Commit uses `ci(security): ...` with `>=30`-char body and standalone `Context:` bullets; PR body follows `.github/PULL_REQUEST_TEMPLATE.md` with `Closes #17` and Tier 2 Manual Owner Actions

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Verified Assumption — Read-Only `pull-requests: read` on `gitleaks` Job:** Issue `#17` AC #1 references minimal `permissions: { contents: read }`. Primary-source inspection of `gitleaks/gitleaks-action@v3.0.0` (`src/gitleaks.js:373-380`) confirms `ScanPullRequest()` calls `GET /repos/{owner}/{repo}/pulls/{pull_number}/commits`, which requires `pull-requests: read` whenever explicit `permissions:` are set (otherwise every PR fails with `HTTP 403 Resource not accessible by integration`). Granting top-level `permissions: {}`, `gitleaks: { contents: read, pull-requests: read }` + `GITLEAKS_ENABLE_COMMENTS: 'false'`, and `audit: { contents: read }` preserves strict least-privilege read-only access (zero `: write` permissions) while ensuring PR scans pass cleanly on the first run.
2. **Verified Assumption — `gitleaks/gitleaks-action@v3.0.0` (`node24`) Pin:** Selected `v3.0.0` (`e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e`, verified via `gh api`) because GitHub removed the Node 20 Actions runtime in September 2026 (`v2` no longer executes on GitHub-hosted runners).
3. **Verified Assumption — `npm ci --ignore-scripts` Before `npm audit --audit-level=high`:** Running `npm ci --ignore-scripts` satisfies `actions/setup-node`'s `cache: 'npm'` (avoiding missing-cache warnings on cold runners), verifies `package-lock.json` integrity on scheduled runs, and prevents untrusted npm install lifecycle scripts from executing in the security job. Live baseline check (`2026-12-21`) confirmed `npm audit --audit-level=high` exits `0` (`0` high/critical; `9` moderate advisories in `css-what`/`cheerio` and `glob`/`eslint@8.57.1`).
4. **Verified Assumption — Commit Prefix & Branch Naming:** Use branch `feat/issue-17-security-gitleaks-and-npm-audit-workflow` (required by `docs/AUTOMATION_WORKFLOW.md` regex `^(feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`) and Conventional Commit / PR title prefix `ci(security): add PR-time Gitleaks secret scanning and npm audit workflow` (produces no Pre-1.0 version bump per `AGENTS.md` and `docs/agents/conventions.md`).
5. **Verified Assumption — Non-Required Informational Checks:** Both `gitleaks` and `audit` remain informational (`No (informational)`) in `docs/REPO_AND_HOSTING_CONFIG.md` Section 5; promoting either to the `Protect main` Ruleset stays an optional `After Merge` Manual Owner Action per Issue `#17` Out of Scope.

## NOTES (open canvas)

- **Why `cron: '37 4 * * 1'`?** Staggered on Monday off-peak UTC away from Dependabot (`0 3 * * 1`) and CodeQL (`23 4 * * 1`) to avoid concurrent Monday runner contention while satisfying the weekly schedule requirement.
- **Why `GITLEAKS_ENABLE_SUMMARY` stays enabled (default `true`) alongside our `if: always()` summary step?** If Gitleaks detects a secret, its built-in summary outputs the redacted finding rule ID and commit/file location (plus uploads `gitleaks-results.sarif`), while our `if: always()` `Summarize run` step guarantees a consistent `Security Summary (gitleaks)` table even if checkout or setup fails before Gitleaks runs.
- **Confidence score for one-pass success:** 9.5/10 (all action SHAs, `gitleaks-action@v3.0.0` source behavior, `npm audit` live baseline, and existing governance/workflow tests were verified directly against `main`).

## AMENDMENTS

*(Empty at creation; append dated entries here if scope or design changes after plan approval.)*

# Feature: Repo & Hosting Config Inventory and Agent/Roadmap Doc Drift Cleanup

The following plan should be complete, but it is important that you validate documentation, codebase patterns, and task sanity before you start implementing.

Pay special attention to:
- **Strict docs-only slice:** Do NOT modify `src/**`, `.github/workflows/*.yml`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `README.md`, `LICENSE`, `SECURITY.md`, `COMMERCIAL_LICENSE.md`, `docs/decisions/*`, `docs/agents/testing.md`, `docs/agents/planning.md`, or `.github/PULL_REQUEST_TEMPLATE.md`.
- **Zero secrets or personal paths:** `docs/REPO_AND_HOSTING_CONFIG.md` records variable/secret **names**, **scopes**, and **configured status** ONLY — never real secret values, API tokens, personal emails, or OS home paths (`C:\Users\...`).
- **Keep `AGENTS.md` lean:** `AGENTS.md` remains a concise index with pointers — do NOT inline configuration tables from `docs/REPO_AND_HOSTING_CONFIG.md`.
- **Existing offline test guarantee:** Even though this is a docs-only PR, run the full 4-command validation suite (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`). All unit tests MUST continue mocking external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) so `npm test` runs deterministically offline in the sandbox.

## Feature Description

Separate live, project-specific repository and hosting configuration from reusable coding-agent rules, and eliminate verified documentation drifts across `AGENTS.md`, `.github/copilot-instructions.md`, `docs/agents/*.md`, `docs/AUTOMATION_WORKFLOW.md`, and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`:

1. **Create `docs/REPO_AND_HOSTING_CONFIG.md`:** A single authoritative human + agent operations inventory documenting live GitHub repository governance, the `Protect main` Ruleset, Vercel hosting/preview/webhook configuration, the Environment Variables & Secrets matrix (names, scopes, and status only), the 4 active GitHub Actions workflows, and a concise Fresh-Repo / Template Reuse Checklist.
2. **Separate Instance State from Reusable Rules & Improve Navigation:** Replace hardcoded live hosting URL / Roadmap Task `3.3` status in `AGENTS.md` and `docs/agents/stack.md` with pointers to `docs/REPO_AND_HOSTING_CONFIG.md` (keeping reusable Node.js serverless constraints in `stack.md`), document the 4-way documentation boundary in `AGENTS.md`, add `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `docs/decisions/` to `AGENTS.md` (`## Layout` and `## Pointers`), and align `.github/copilot-instructions.md`.
3. **Fix Verified Documentation Drifts:** Align `AGENTS.md`, `docs/agents/stack.md`, `docs/agents/security.md`, `docs/agents/conventions.md`, `docs/agents/best-practices.md`, `docs/AUTOMATION_WORKFLOW.md`, and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` with the verified repository state on `main` (replacing brittle `#L...` anchors with symbol names, updating the 5-checker `Promise.all` snippet, fixing `ES5` -> `es2020`, `Next.js 14` -> `Next.js 15`, active Ruleset tense, and Phase 4/5 roadmap task notes).

## User Story

As a maintainer and coding agent working on `eshop-trust-checker` (or reusing its agent-rule templates in future projects)
I want live GitHub/Vercel instance settings isolated in one ops inventory (`docs/REPO_AND_HOSTING_CONFIG.md`) and all agent/roadmap docs aligned with the real codebase
So that agents stop re-prompting for already-configured secrets or toggles, `AGENTS.md` + `docs/agents/` remain cleanly reusable, and upcoming PRs (`#16`–`#19`, `#43`, `#45`) read accurate technical references.

## Problem Statement

1. **Mixed reusable rules and live instance state:** `AGENTS.md` (line 10) and `docs/agents/stack.md` (lines 28–32) embed live project hosting details (`https://eshop-trust-checker.vercel.app`, Roadmap Task `3.3` status), while live secrets (`SYNC_BLACKLIST_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET`), Vercel webhook settings, GitHub security toggles, and the `Protect main` Ruleset are scattered across ADRs, workflow comments, and issue notes.
2. **Missing navigation pointers:** `AGENTS.md` (`## Layout`, `## Pointers`) omits `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `docs/decisions/`; `.github/copilot-instructions.md` omits `planning`, `docs/REPO_AND_HOSTING_CONFIG.md`, and `docs/decisions/`.
3. **Verified doc drifts against `main`:**
   - `AGENTS.md`: missing `npm test` and `--incremental false` note in `## Commands`; outdated `src/lib/` class list (missing `LbChecker`, `SslChecker`, `Security`, `SyncBlacklistAuth`).
   - `docs/agents/stack.md`: `Target: ES5` (actual `tsconfig.json` is `es2020` + `allowImportingTsExtensions: true`); stale `(Planned / Configured)` heading; lists only 1 of 3 `src/data/` JSON caches.
   - `docs/agents/security.md`: broken `#L...` line anchors (`scraper.ts#L30-L31`, `whois-checker.ts#L23-L24`); incomplete env/secrets split; outdated `preview-smoke.yml` trigger/host validation description (missing `repository_dispatch` `vercel.deployment.success` and project-scoped host regex).
   - `docs/agents/conventions.md`: outdated `src/lib/` class list; broken `#L23-L30` line anchor pointing into `BENCHMARK_REGISTRATION_DATES`.
   - `docs/agents/best-practices.md`: outdated 3-checker `Promise.all` snippet (actual `src/lib/audit-engine.ts:25-31` runs 5 checkers).
   - `docs/AUTOMATION_WORKFLOW.md`: future-tense `"once #32 enforces required status checks on main"` (line 158) despite `#32` and `Protect main` being active.
   - `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`: `Next.js 14` in Phase 3 table (line 114); outdated status notes in Tasks `4.1`, `4.3`, and `5.2`.

## Solution Statement

1. Author `docs/REPO_AND_HOSTING_CONFIG.md` strictly from verified repository ground truth (`package.json`, `tsconfig.json`, `next.config.mjs`, `.env.example`, `.github/workflows/{ci,codeql,preview-smoke,release-please}.yml`, `docs/decisions/002-public-repository-readiness-and-governance.md`, and Issue `#44` confirmed dashboard toggles).
2. Refactor `AGENTS.md`, `.github/copilot-instructions.md`, and `docs/agents/stack.md` to cleanly establish the 4-way documentation boundary (`README.md` / `AGENTS.md` + `docs/agents/` / `docs/REPO_AND_HOSTING_CONFIG.md` / `docs/decisions/`) and point to `docs/REPO_AND_HOSTING_CONFIG.md` instead of repeating live hosting state.
3. Apply surgical drift fixes to `docs/agents/security.md`, `docs/agents/conventions.md`, `docs/agents/best-practices.md`, `docs/AUTOMATION_WORKFLOW.md`, and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, replacing brittle `#L...` anchors with stable symbol names.
4. Verify zero regressions with the 4-command validation suite plus an automated offline doc-integrity / secret-leak / scope check.

## Out of Scope / Non-Goals

- **Not included:** Refactoring test folders (`tests/workflows/`, `tests/governance/`, `tests/helpers/`) or updating `docs/agents/testing.md` test-layout sections (tracked in Issue `#43`).
- **Not included:** Versioning `.agents/automations/` templates, updating Sidecar 1/2 schedules (`*/15`, `*/25` -> `:10`, `:30`), adding Sidecar 3 (`:50`), updating `docs/agents/planning.md` PR Body Contract, or updating `.github/PULL_REQUEST_TEMPLATE.md` (tracked in Issues `#45` and `#16`).
- **Not included:** Modifying any `.github/workflows/*.yml`, `src/**`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `README.md`, `LICENSE`, `SECURITY.md`, or `COMMERCIAL_LICENSE.md`.
- **Not included:** Rewriting historical ADRs (`docs/decisions/001-autonomous-queue-opt-in-gate.md`, `docs/decisions/002-public-repository-readiness-and-governance.md`).
- **Not included:** Modifying live GitHub or Vercel settings via API.
- **Not changing:** Any runtime behavior, audit scoring logic, or existing test assertions (`src/lib/__tests__/governance.test.ts` and `version.test.ts` strictly assert `README.md` and `COMMERCIAL_LICENSE.md` — leave those untouched).

## Feature Metadata

**Feature Type**: Documentation & Governance Hygiene
**Estimated Complexity**: Low
**Primary Systems Affected**:
- `docs/REPO_AND_HOSTING_CONFIG.md` (new ops inventory)
- `AGENTS.md` (root agent index, layout, commands, conventions, pointers)
- `.github/copilot-instructions.md` (pointer alignment)
- `docs/agents/stack.md` (`tsconfig` target, heading, caches, hosting pointer)
- `docs/agents/security.md` (symbol references, secrets split, preview bypass rule)
- `docs/agents/conventions.md` (class list, symbol references)
- `docs/agents/best-practices.md` (5-checker `Promise.all` snippet)
- `docs/AUTOMATION_WORKFLOW.md` (present-tense `#32` Ruleset note)
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`Next.js 15` fix, Tasks `4.1`/`4.3`/`5.2` accuracy)
**Dependencies**: Zero new npm dependencies; depends on `#15` (already merged on `main`).

## Related Work

**Implements**: GitHub Issue `#44` (`https://github.com/tommardev/eshop-trust-checker/issues/44`)

**Back-references** (already merged on `main` — ground truth for this inventory):
- `.agents/plans/issue-13-ci-prep-node-runtime-test-discovery-and-docs.md` — Node `>=22.18.0` / `24 LTS` and `npm test` multi-file discovery.
- `.agents/plans/issue-14-github-actions-core-ci-workflow.md` — `.github/workflows/ci.yml` (`lint`, `typecheck`, `test`, `build`).
- `.agents/plans/issue-31-public-repository-readiness-and-governance.md` — `AGPL-3.0-only` + `COMMERCIAL_LICENSE.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`.
- `.agents/plans/issue-32-codeql-security-ruleset.md` — `.github/workflows/codeql.yml`, `Protect main` Ruleset (`actor_id: 5`), GitHub Code Security features.
- `.agents/plans/issue-33-pre-1-0-release-please-and-version-sync.md` — `.github/workflows/release-please.yml` and `NEXT_PUBLIC_APP_VERSION`.
- `.agents/plans/issue-15-preview-runtime-sync-guard-and-smoke-check.md` — `SyncBlacklistAuth`, `.env.example`, and `.github/workflows/preview-smoke.yml`.

**Forward-references** (upcoming issues that build on `#44`):
- Issue `#45` (`Chore/Docs: Version harness-agnostic automations in .agents/automations`) — Depends on `#44`; links to `docs/REPO_AND_HOSTING_CONFIG.md` and updates `AGENTS.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `docs/agents/security.md`.
- Issue `#43` (`Refactor: Extract shared workflow YAML test helpers and separate repo tests into tests/`) — Updates test layout in `AGENTS.md` and `docs/agents/testing.md`.
- Issues `#16`, `#17`, `#18`, `#19` — Rely on accurate stack, security, roadmap, and live config docs established here.

---

## CONTEXT REFERENCES

### Relevant Codebase Files IMPORTANT: YOU MUST READ THESE FILES BEFORE IMPLEMENTING!

**Ground-Truth Verification Files (read-only — do NOT edit):**
- `package.json` (lines 1–45) — Verified versions (`next ^15.5.29`, `react ^18.3.1`, `typescript ^5.6.3`, `engines.node >=22.18.0`), license (`AGPL-3.0-only`), homepage, repo URL, scripts (`test`, `lint`, `build`).
- `tsconfig.json` (lines 1–29) — Verified `target: "es2020"`, `lib: ["dom", "dom.iterable", "esnext"]`, `allowImportingTsExtensions: true`, `downlevelIteration: true`, `strict: true`, `noEmit: true`.
- `next.config.mjs` (lines 1–14) — Verified `NEXT_PUBLIC_APP_VERSION: pkg.version` injection; confirms no `output: 'export'`.
- `.env.example` (lines 1–13) — Verified `SYNC_BLACKLIST_SECRET=` empty placeholder and `VERCEL_AUTOMATION_BYPASS_SECRET` CI-only comment.
- `.github/workflows/ci.yml` (lines 1–60, 175–218) — Verified triggers, `NEXT_TELEMETRY_DISABLED: '1'`, and 4 parallel job names (`lint`, `typecheck`, `test`, `build`).
- `.github/workflows/codeql.yml` (lines 1–80) — Verified triggers (`push`/`pull_request` on `main`, weekly `23 4 * * 1`, `workflow_dispatch`), job name `Analyze (javascript-typescript)`, `security-extended`.
- `.github/workflows/preview-smoke.yml` (lines 1–60, 175–210) — Verified dual triggers (`repository_dispatch` `vercel.deployment.success` + `deployment_status`), project-scoped host regex `^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `smoke` commit status.
- `.github/workflows/release-please.yml` (lines 1–79) — Verified triggers (`push` on `main`, `workflow_dispatch`), `googleapis/release-please-action`, `GITHUB_TOKEN`.
- `src/lib/audit-engine.ts` (lines 20–55) — Verified 5-checker `Promise.all` (`VvtatChecker`, `LbChecker`, `WhoisChecker`, `SslChecker`, `WebScraper`) followed by `JarChecker.lookupEntity`.
- `src/lib/security.ts`, `src/lib/scraper.ts`, `src/lib/whois-checker.ts`, `src/lib/ssl-checker.ts`, `src/lib/sync-blacklist-auth.ts`, `src/lib/lb-checker.ts` — Verified exact exported class and constant symbol names (`Security.safeFetchText`, `Security.DEFAULT_TIMEOUT_MS`, `WhoisChecker.DEFAULT_TIMEOUT_MS`, `WhoisChecker.MAX_TIMEOUT_MS`, `SslChecker.DEFAULT_TIMEOUT_MS`, `SslChecker.MAX_TIMEOUT_MS`, `LbChecker`, `SyncBlacklistAuth`).
- `docs/decisions/002-public-repository-readiness-and-governance.md` (lines 20–28, 88–91) — Verified `PUBLIC` visibility, GitHub Security toggles, `Protect main` Ruleset (`~DEFAULT_BRANCH`, `actor_id: 5`, required checks, `release-please` `GITHUB_TOKEN` behavior).
- `.agents/commands/commit.md` (lines 31–92) — Commit conventions: `docs:` type produces no Pre-1.0 version bump; mandatory `Context:` section when `AGENTS.md` or `docs/` change.

**Target Documentation Files (to be edited):**
- `AGENTS.md` (lines 1–113) — Lines 3, 10, 21–29, 41–57, 68, 77, 95–108.
- `.github/copilot-instructions.md` (lines 1–7) — Line 3 pointer list.
- `docs/agents/stack.md` (lines 1–45) — Lines 8, 14, 26, 28–32.
- `docs/agents/security.md` (lines 1–42) — Lines 18, 30–35, 42.
- `docs/agents/conventions.md` (lines 1–54) — Lines 11, 26.
- `docs/agents/best-practices.md` (lines 1–77) — Lines 14–21.
- `docs/AUTOMATION_WORKFLOW.md` (lines 153–161) — Line 158.
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (lines 110–120, 158–180, 202–206, 245–262) — Lines 114, 159–165, 177–178, 202–205, 247–250.

### New Files to Create

- `docs/REPO_AND_HOSTING_CONFIG.md` — Authoritative live repository, ruleset, hosting, environment/secrets status, active workflows inventory, and fresh-repo reuse checklist (zero real secret values).

### Relevant Documentation YOU SHOULD READ THESE BEFORE IMPLEMENTING!

- `AGENTS.md` — Precedence rules, Boundaries, Git/PRs (`docs:` commit type, `Context:` footer), and layout index style.
- `docs/agents/planning.md` — Issue/PR linking conventions (`Closes #44`, branch naming).
- `.agents/commands/commit.md` — Commit body `Context:` format for AI context asset changes.

### Patterns to Follow

**1. Rule Tagging in `docs/agents/*.md`:**
Every rule bullet in `docs/agents/security.md`, `docs/agents/conventions.md`, and `docs/agents/best-practices.md` uses inline tags (`repo:`, `golden:`, or `overridden:`). Preserve this exact tagging convention on every edited bullet.

**2. Stable Symbol References (Never Brittle `#L...` Line Anchors):**
```markdown
- `repo:` **Strict Timeout Enforcement:** All outgoing HTTP/TLS requests MUST enforce timeouts <= 4000ms via `AbortController` or socket timeouts (`Security.safeFetchText` / `Security.DEFAULT_TIMEOUT_MS`, `WhoisChecker.DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS`, `SslChecker.DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS`) to prevent denial-of-service via slow responses.
```

**3. Verified 5-Checker `Promise.all` Pattern (`src/lib/audit-engine.ts:25-31`):**
```typescript
const [blacklistCheck, lbCheck, whoisInfo, sslInfo, scrapedData] = await Promise.all([
  Promise.resolve(VvtatChecker.isBlocked(rawDomain)),
  Promise.resolve(LbChecker.isFlagged(rawDomain)),
  WhoisChecker.checkDomain(rawDomain),
  SslChecker.checkCertificate(rawDomain),
  WebScraper.analyzeWebsite(normalizedUrl),
]);
```

**4. Documentation Boundary Model (4-Way Split):**
- `README.md` — Public human-facing documentation (features, setup, badges, licensing).
- `AGENTS.md` + `docs/agents/` — Reusable coding-agent rules, conventions, and safety floors (project-portable where possible).
- `docs/REPO_AND_HOSTING_CONFIG.md` — Live instance-specific GitHub, Vercel, env/secret status, and active CI workflow state.
- `docs/decisions/` — Historical Architecture Decision Records (ADRs; append-only / immutable historical context).

---

## IMPLEMENTATION PLAN

### Phase 1: Create Ops Inventory (`docs/REPO_AND_HOSTING_CONFIG.md`)

Author the authoritative human + agent operations inventory capturing all verified live repo, ruleset, Vercel hosting, env/secret status, workflow inventory, and fresh-repo template reuse details with zero real secrets.

**Tasks:**
- Create `docs/REPO_AND_HOSTING_CONFIG.md`.

### Phase 2: Separate Instance State & Align Navigation (`AGENTS.md`, `.github/copilot-instructions.md`, `docs/agents/stack.md`)

**Depends on:** Phase 1 (pointers reference the newly created `docs/REPO_AND_HOSTING_CONFIG.md`).

Move live hosting URL / Task `3.3` references out of reusable agent rules into pointers to `docs/REPO_AND_HOSTING_CONFIG.md`, document the 4-way doc boundary, add missing pointers/layout entries, and fix verified `AGENTS.md` and `docs/agents/stack.md` drifts.

**Tasks:**
- Update `AGENTS.md`.
- Update `.github/copilot-instructions.md`.
- Update `docs/agents/stack.md`.

### Phase 3: Fix Remaining Agent Helper, Automation & Roadmap Drifts

**Depends on:** Phase 1 (`security.md` and `AUTOMATION_WORKFLOW.md` link to `docs/REPO_AND_HOSTING_CONFIG.md`).
**Independent of:** Phase 2.

Clean up all remaining verified documentation drifts across `docs/agents/security.md`, `docs/agents/conventions.md`, `docs/agents/best-practices.md`, `docs/AUTOMATION_WORKFLOW.md`, and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`.

**Tasks:**
- Update `docs/agents/security.md`.
- Update `docs/agents/conventions.md`.
- Update `docs/agents/best-practices.md`.
- Update `docs/AUTOMATION_WORKFLOW.md`.
- Update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`.

### Phase 4: Verification & Scope Guard

**Depends on:** Phase 2 and Phase 3.

Run the full 4-command validation suite (`tsc`, `lint`, `test` 100% offline, `build`) plus an offline doc-integrity / secret-leak / allowed-files check to guarantee zero drift, zero leaks, and zero unintended file edits.

**Tasks:**
- Run automated doc-integrity & scope check (Agent-Runnable Verification).
- Run `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently verifiable.

### 1. CREATE `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**: Create `docs/REPO_AND_HOSTING_CONFIG.md` as a clean, scannable Markdown operations inventory (names, toggles, and configured status ONLY — **zero** real secret values, tokens, personal emails, or local OS paths) with these exact sections:
  1. **Header & Purpose:** State that this file is the live instance-specific operations inventory for `tommardev/eshop-trust-checker` (distinct from reusable rules in `AGENTS.md` + `docs/agents/` and historical records in `docs/decisions/`). Explicitly warn: **never store real secret values, API keys, or private emails here.**
  2. **`## 1. Repository & Governance`:** Table/bullets covering:
     - Repository slug: `tommardev/eshop-trust-checker`
     - Visibility: `PUBLIC`
     - Licensing: Dual-licensed — `AGPL-3.0-only` (`LICENSE`) + paid commercial terms (`COMMERCIAL_LICENSE.md`)
     - Community & disclosure files: `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`
     - Enabled GitHub Code Security features:
       - **Secret Scanning:** Enabled
       - **Push Protection:** Enabled
       - **Private Vulnerability Reporting:** Enabled
       - **Dependabot Vulnerability Alerts:** Enabled (`.github/dependabot.yml` scheduled update config pending in Issue `#16`)
     - GitHub Actions PR-creation permission: `Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests` — **Enabled** (required by `release-please.yml`).
  3. **`## 2. Branch Ruleset (Protect main)`:**
     - Ruleset name: `Protect main`
     - Target: `~DEFAULT_BRANCH` (`main`)
     - Protections: Block branch deletion; block force-push; require Pull Request before merging (`1` approval, dismiss stale reviews on new push, require conversation resolution); require branches to be up to date before merging.
     - Required status checks (`5` checks):
       - `lint` (`.github/workflows/ci.yml`)
       - `typecheck` (`.github/workflows/ci.yml`)
       - `test` (`.github/workflows/ci.yml`)
       - `build` (`.github/workflows/ci.yml`)
       - `Analyze (javascript-typescript)` (`.github/workflows/codeql.yml`)
       - *(Note: `smoke` commit status from `preview-smoke.yml` is currently informational / non-required.)*
     - Admin bypass: `RepositoryRole` **Repository Admin** (`actor_id: 5`, `bypass_mode: "always"`) — keeps solo-maintainer automation (Planner pushes to `main` and verified solo merges) unblocked while gating external contributors.
     - `release-please` `GITHUB_TOKEN` behavior: `.github/workflows/release-please.yml` uses the default `GITHUB_TOKEN`. Per GitHub's anti-recursion rule, PRs opened by `GITHUB_TOKEN` do not auto-trigger `on: pull_request` workflows; trigger checks by closing & reopening the Release PR (or pushing a human commit), or merge via Repository Admin bypass once `main` checks are green.
  4. **`## 3. Hosting & Deployments (Vercel)`:**
     - Integration: Official **Vercel GitHub App** connected to `tommardev/eshop-trust-checker` (tokenless; zero Vercel deploy tokens in GitHub Secrets; Roadmap Task `3.3` complete).
     - Production URL: `https://eshop-trust-checker.vercel.app`
     - Preview Deployments: Automatic per-PR Preview URLs enabled.
     - GitHub Event / Webhook Toggle State:
       - `repository_dispatch` (`vercel.deployment.success`): **ON**
       - `deployment_status`: **OFF** *(Note: `.github/workflows/preview-smoke.yml` supports both triggers so either event path works.)*
     - Deployment Protection & Bypass: Vercel Deployment Protection + **Protection Bypass for Automation** enabled; GitHub Actions sends `x-vercel-protection-bypass` (`VERCEL_AUTOMATION_BYPASS_SECRET`) **only** to validated project-scoped hosts matching `^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`.
     - Runtime Requirements: Node.js `>=22.18.0` (`package.json` `engines.node`; CI uses Node `24` LTS). API routes (`/api/check`, `/api/sync-blacklist`) explicitly declare `export const runtime = 'nodejs'` and `export const dynamic = 'force-dynamic'` because `src/lib/ssl-checker.ts` (`node:tls`) and `src/lib/security.ts` (`node:dns/promises`, `node:net`) require the Node.js serverless runtime (Edge runtime and static `output: 'export'` are unsupported).
  5. **`## 4. Environment Variables & Secrets Matrix`:** Markdown table with columns `Variable / Secret | Scope / Where Configured | Configured Status | Purpose & Source` covering:
     - `SYNC_BLACKLIST_SECRET` | Vercel Preview & Production env vars (optional in `.env.local`; empty placeholder in `.env.example`) | **Already configured** in Vercel Preview & Production | Optional fail-closed auth (`Authorization: Bearer` or `x-sync-blacklist-secret`) for `POST /api/sync-blacklist` (`SyncBlacklistAuth`, `src/app/api/sync-blacklist/route.ts`).
     - `VERCEL_AUTOMATION_BYPASS_SECRET` | GitHub Actions Repository Secrets (CI-only; comment-only in `.env.example`; not in `.env.local`) | **Already configured** in GitHub Repository Secrets | Allows `.github/workflows/preview-smoke.yml` to probe protected `eshop-trust-checker*.vercel.app` previews via `x-vercel-protection-bypass`.
     - `NEXT_PUBLIC_APP_VERSION` | Build-time injection via `next.config.mjs` (reads `package.json` `version`) | Automatic (no manual env var needed) | Exposes Pre-1.0 app version to UI/runtime via `getAppVersion()` (`src/lib/app-version.ts`).
     - `NEXT_TELEMETRY_DISABLED` | GitHub Actions CI env (`.github/workflows/ci.yml`) | Set to `'1'` in CI | Disables Next.js telemetry during CI runs.
     - `VERCEL` *(platform-provided)* | Set automatically to `'1'` by Vercel runtime | Automatic on Vercel | Checked by `src/app/api/sync-blacklist/route.ts` to log a warning if `SYNC_BLACKLIST_SECRET` is missing on Vercel.
     - `GITHUB_TOKEN` *(platform-provided)* | Built-in GitHub Actions token | Automatic in GitHub Actions | Used by `preview-smoke.yml` (publish `smoke` commit status) and `release-please.yml` (open Release PR / create release).
  6. **`## 5. Active Workflows Inventory`:** Markdown table with columns `Workflow File | Name | Triggers | Check / Status Name(s) | Required on main? | Purpose` covering all 4 workflows:
     - `.github/workflows/ci.yml` (`CI`): `pull_request` & `push` (`main`) | `lint`, `typecheck`, `test`, `build` | Yes (`4` checks) | Parallel ESLint, non-incremental TypeScript check, offline `node --test` suite, and Next.js production build (Node `24`).
     - `.github/workflows/codeql.yml` (`CodeQL`): `push` & `pull_request` (`main`), weekly schedule (`23 4 * * 1`), `workflow_dispatch` | `Analyze (javascript-typescript)` | Yes (`1` check) | Static security analysis (`security-extended` query suite) flagging SSRF, XSS, and injection patterns.
     - `.github/workflows/preview-smoke.yml` (`Preview Smoke Check`): `repository_dispatch` (`vercel.deployment.success`), `deployment_status` | `smoke` (commit status) | No (informational) | Post-deploy verification of `GET /` (`200`) and `POST /api/check` SSRF block (`400` JSON) with strict host allowlist.
     - `.github/workflows/release-please.yml` (`Release Please`): `push` (`main`), `workflow_dispatch` | `Release Please` | No | Pre-1.0 SemVer Release PR and git tag / GitHub Release automation (`release-please-config.json`).
  7. **`## 6. Fresh-Repo / Template Reuse Checklist`:** Concise numbered checklist of instance-specific touchpoints to update when bootstrapping a new repo from this project's patterns:
     1. `package.json`: update `name`, `description`, `homepage`, `repository.url`, and `license`.
     2. `docs/REPO_AND_HOSTING_CONFIG.md`: replace repo slug, live URL, ruleset details, workflow inventory, and env/secret statuses for the new project.
     3. `README.md`: update repository links, CI/CodeQL/License/Version badges, live app URL, and copyright notice.
     4. `COMMERCIAL_LICENSE.md` (and `LICENSE` / `SECURITY.md`): update copyright holder, license terms, and repository security links.
     5. `.github/workflows/preview-smoke.yml`: update the project-scoped Vercel host regex (`^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`) and matching test fixtures.
     6. External dashboard setup: connect Vercel GitHub App, configure `SYNC_BLACKLIST_SECRET` (Vercel) and `VERCEL_AUTOMATION_BYPASS_SECRET` (GitHub Actions Secrets), enable GitHub Code Security features, enable `Settings -> Actions -> General` PR creation, and create the `Protect main` Ruleset.
- **PATTERN**: Structured Markdown tables matching `docs/AUTOMATION_WORKFLOW.md` and `docs/decisions/002-public-repository-readiness-and-governance.md`.
- **IMPORTS**: None.
- **GOTCHA**: Zero real secret values, zero personal emails, zero local Windows/macOS user paths (`C:\Users\...`). Do NOT invent extra workflows (e.g., `pr-hygiene.yml` or `security.yml` do not exist yet — only list the 4 active workflows).
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/REPO_AND_HOSTING_CONFIG.md','utf8'); for (const s of ['tommardev/eshop-trust-checker','AGPL-3.0-only','Protect main','actor_id: 5','repository_dispatch','SYNC_BLACKLIST_SECRET','VERCEL_AUTOMATION_BYPASS_SECRET','NEXT_PUBLIC_APP_VERSION','NEXT_TELEMETRY_DISABLED','preview-smoke.yml','release-please.yml','Fresh-Repo']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('REPO_AND_HOSTING_CONFIG_OK');"`
- **SATISFIES**: AC #1

### 2. UPDATE `AGENTS.md`

- **IMPLEMENT**: Make surgical updates to `AGENTS.md` while keeping it lean (target ~115–125 lines; do NOT inline tables from `docs/REPO_AND_HOSTING_CONFIG.md`):
  1. **Line 3 (doc boundary tagline):** Expand line 3 into a concise 1–2 line boundary note covering all 4 documentation roles:
     - `README.md` = public human docs
     - `AGENTS.md` + `docs/agents/` = reusable coding-agent rules
     - `docs/REPO_AND_HOSTING_CONFIG.md` = live project/hosting state
     - `docs/decisions/` = historical ADRs
  2. **Line 10 (`**Hosting:**`):** Replace hardcoded URL & Task `3.3` status (`Vercel GitHub App already connected (https://eshop-trust-checker.vercel.app, automatic PR previews enabled; Roadmap Task 3.3 complete).`) with a concise reusable pointer:
     `**Hosting & Live Config:** See \`docs/REPO_AND_HOSTING_CONFIG.md\` for live repo governance, Vercel hosting/preview state, configured env/secrets status, and active workflows.`
  3. **`## Commands` (lines 21–29):**
     - Add `- Test: \`npm test\` (offline unit tests)`
     - Update Typecheck line to: `- Typecheck: \`npx tsc --noEmit --incremental false\` (clean CI/validation check; \`npx tsc --noEmit\` locally)`
  4. **`## Layout` (lines 45–50):** Under `docs/`, add:
     - `REPO_AND_HOSTING_CONFIG.md` — Live repo governance, hosting, secrets status, & workflows
     - `PR_CHECKS_AND_PREVIEW_ROADMAP.md` — CI/CD, preview, & security gates roadmap
     - `decisions/` — Historical architecture decision records (ADRs)
  5. **`## Conventions` (line 68):** Expand the representative static-class list to include all current `src/lib/` classes:
     `Classes with public static methods for checkers and helpers (\`AuditEngine\`, \`VvtatChecker\`, \`LbChecker\`, \`JarChecker\`, \`WebScraper\`, \`WhoisChecker\`, \`SslChecker\`, \`Security\`, \`SyncBlacklistAuth\`).`
  6. **`## Boundaries` (line 77):** Update `npx tsc --noEmit` to `npx tsc --noEmit --incremental false` for consistency with `## Commands` and CI.
  7. **`## Pointers` (lines 99–108):** Add 3 concise rows to the Pointers table:
     - `Live hosting, GitHub ruleset, workflows, or secret/env status` -> `` `docs/REPO_AND_HOSTING_CONFIG.md` ``
     - `CI/CD, preview, or security roadmap tasks` -> `` `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` ``
     - `Historical architecture & governance decisions (ADRs)` -> `` `docs/decisions/` ``
- **PATTERN**: Existing concise table and bullet format in `AGENTS.md`.
- **IMPORTS**: None.
- **GOTCHA**:
  - Keep `AGENTS.md` lean — do NOT copy tables from `docs/REPO_AND_HOSTING_CONFIG.md`.
  - Do NOT add `.agents/automations/` yet (tracked in Issue `#45`) and do NOT change the test-folder layout seam (`src/__tests__/`) into `tests/` yet (tracked in Issue `#43`).
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('AGENTS.md','utf8'); if (t.includes('Task \`3.3\`') || t.includes('eshop-trust-checker.vercel.app')) { console.error('Hardcoded hosting still present'); process.exit(1); } for (const s of ['REPO_AND_HOSTING_CONFIG.md','PR_CHECKS_AND_PREVIEW_ROADMAP.md','docs/decisions/','npm test','--incremental false','LbChecker','SslChecker','Security','SyncBlacklistAuth']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('AGENTS_MD_OK');"`
- **SATISFIES**: AC #2, AC #3

### 3. UPDATE `.github/copilot-instructions.md`

- **IMPLEMENT**: Update line 3 of `.github/copilot-instructions.md` so its pointers match `AGENTS.md`:
  - Include `planning` in the `docs/agents/` helper list (`planning, stack, conventions, best-practices, ui-ux, testing, security`).
  - Add concise pointer sentence for live instance state (`docs/REPO_AND_HOSTING_CONFIG.md`) and historical ADRs (`docs/decisions/`), keeping the file concise (~7–9 lines) and preserving lines 1, 5, and 7 ("Do not fork these rules into this file. Change `AGENTS.md` instead.").
- **PATTERN**: `.github/copilot-instructions.md:1-7`.
- **IMPORTS**: None.
- **GOTCHA**: Keep it ultra-short — do not duplicate rule details from `AGENTS.md`.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('.github/copilot-instructions.md','utf8'); for (const s of ['planning','REPO_AND_HOSTING_CONFIG.md','docs/decisions/']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('COPILOT_OK');"`
- **SATISFIES**: AC #2

### 4. UPDATE `docs/agents/stack.md`

- **IMPLEMENT**: Apply these 4 surgical fixes in `docs/agents/stack.md`:
  1. **Line 8 (`## Languages & Runtimes`):** Replace `- Target: ES5, DOM, DOM.Iterable, ESNext` with:
     - `- Target: \`es2020\`; lib: \`dom\`, \`dom.iterable\`, \`esnext\` (\`allowImportingTsExtensions: true\`, \`downlevelIteration: true\`)`
  2. **Line 14:** Rename `## Framework & UI (Planned / Configured)` to `## Framework & UI`.
  3. **Line 26 (`## Domain & Analysis Engines`):** Replace `Local static JSON cache in \`src/data/vvtat-blocked-cache.json\`` with:
     - `Local static JSON caches in \`src/data/\`: \`vvtat-blocked-cache.json\`, \`jar-entities-cache.json\`, and \`lb-flagged-cache.json\``
  4. **Lines 28–32 (`## Hosting & Deployment`):** Replace the hardcoded live platform/URL/Task `3.3` lines with reusable runtime constraints plus a pointer to `docs/REPO_AND_HOSTING_CONFIG.md`:
     - **Runtime Constraints:** Requires a Node.js serverless or container runtime (`export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`) because API routes depend on `node:tls`, `node:dns/promises`, and `node:net`. Edge runtime (`runtime = 'edge'`) and static export (`output: 'export'`) are unsupported.
     - **Live Deployment & Config Inventory:** See `docs/REPO_AND_HOSTING_CONFIG.md` for the connected hosting provider, live production URL, PR preview setup, configured secrets/env vars status, and active CI workflows (do not re-prompt for already-configured hosting or secrets).
- **PATTERN**: `docs/agents/stack.md:1-45` and `tsconfig.json:3-17`.
- **IMPORTS**: None.
- **GOTCHA**: Keep the existing `## Commands` section (lines 34–45) and note about `.agents/skills/piv-validate/SKILL.md` intact.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/agents/stack.md','utf8'); for (const bad of ['Target: ES5','(Planned / Configured)','Task \`3.3\`','eshop-trust-checker.vercel.app']) { if (t.includes(bad)) { console.error('Stale text:', bad); process.exit(1); } } for (const s of ['es2020','allowImportingTsExtensions','vvtat-blocked-cache.json','jar-entities-cache.json','lb-flagged-cache.json','REPO_AND_HOSTING_CONFIG.md','output: \'export\'']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('STACK_OK');"`
- **SATISFIES**: AC #2, AC #3

### 5. UPDATE `docs/agents/security.md`

- **IMPLEMENT**: Apply these 3 surgical fixes in `docs/agents/security.md`:
  1. **Line 18 (`Strict Timeout Enforcement`):** Replace brittle `#L...` line anchors (`src/lib/scraper.ts#L30-L31`, `src/lib/whois-checker.ts#L23-L24`) with stable symbol names:
     - ``- `repo:` **Strict Timeout Enforcement:** All outgoing HTTP and TLS requests MUST enforce timeouts <= 4000ms using `AbortController` or socket timeouts (`Security.safeFetchText` / `Security.DEFAULT_TIMEOUT_MS` in `src/lib/security.ts`, `WhoisChecker.DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS` in `src/lib/whois-checker.ts`, and `SslChecker.DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS` in `src/lib/ssl-checker.ts`) to prevent denial-of-service via slow target responses.``
  2. **Lines 30–35 (`## Secrets & API Credentials`):** Clarify the `.env.local` vs Vercel Env Vars vs GitHub Repository Secrets split:
     - Keep line 32 (`Never commit secrets...`) and line 34 (`Never log credentials...`).
     - Replace line 33 with clear scope boundaries:
       - ``- `repo:` Local overrides belong in `.env.local` (ignored by `.gitignore`); commit only empty placeholder names in `.env.example` (e.g., `SYNC_BLACKLIST_SECRET=`).``
       - ``- `repo:` Runtime hosting secrets (e.g., `SYNC_BLACKLIST_SECRET` for `SyncBlacklistAuth`) are configured in Vercel Preview/Production environment variables, while CI-only secrets (e.g., `VERCEL_AUTOMATION_BYPASS_SECRET`) live in GitHub Actions Repository Secrets — never in `.env.local`. See `docs/REPO_AND_HOSTING_CONFIG.md` for live configuration status.``
  3. **Line 42 (`Preview bypass secret safety`):** Update to reflect dual triggers and project-scoped Vercel host validation:
     - ``- `repo:` **Preview bypass secret safety:** In `.github/workflows/preview-smoke.yml` (triggered by `repository_dispatch` `vercel.deployment.success` or `deployment_status`), validate the resolved preview URL (`https://`, no userinfo/port, preview host allowlist) and restrict sending `x-vercel-protection-bypass` (`VERCEL_AUTOMATION_BYPASS_SECRET`) strictly to project-scoped Vercel hosts (`^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`).``
- **PATTERN**: Existing `repo:` / `golden:` bullet tagging in `docs/agents/security.md`.
- **IMPORTS**: None.
- **GOTCHA**: Do NOT add the `.agents/automations/` air-gap section here (owned by Issue `#45`). Ensure ZERO `#L\d+` anchors remain anywhere in `docs/agents/security.md`.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/agents/security.md','utf8'); if (/#L\d+/.test(t)) { console.error('Brittle line anchor remains'); process.exit(1); } for (const s of ['Security.safeFetchText','WhoisChecker.DEFAULT_TIMEOUT_MS','SslChecker.DEFAULT_TIMEOUT_MS','.env.example','SYNC_BLACKLIST_SECRET','VERCEL_AUTOMATION_BYPASS_SECRET','repository_dispatch','vercel.deployment.success','deployment_status','REPO_AND_HOSTING_CONFIG.md']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('SECURITY_OK');"`
- **SATISFIES**: AC #3

### 6. UPDATE `docs/agents/conventions.md`

- **IMPLEMENT**: Apply these 2 surgical fixes in `docs/agents/conventions.md`:
  1. **Line 11 (`## Naming and Layout`):** Update representative `src/lib/` class list:
     - ``- `repo:` PascalCase for classes (`AuditEngine`, `VvtatChecker`, `LbChecker`, `JarChecker`, `WebScraper`, `WhoisChecker`, `SslChecker`, `Security`, `SyncBlacklistAuth` in `src/lib/`).``
  2. **Line 26 (`## Errors and Fallbacks`):** Replace brittle `#L23-L30` line anchor (`src/lib/whois-checker.ts#L23-L30`) with stable symbol references:
     - ``- `repo:` Strict timeout bounds using `AbortController` / TLS socket timeouts (`WhoisChecker.DEFAULT_TIMEOUT_MS` 2500ms clamped 2500–4000ms, `SslChecker.DEFAULT_TIMEOUT_MS` 3000ms clamped 2500–4000ms, and `Security.safeFetchText` / `Security.DEFAULT_TIMEOUT_MS` 4000ms for `WebScraper` and `VvtatChecker`) to prevent request hanging.``
- **PATTERN**: Existing `repo:` bullet format in `docs/agents/conventions.md`.
- **IMPORTS**: None.
- **GOTCHA**: Ensure ZERO `#L\d+` anchors remain anywhere in `docs/agents/conventions.md`. Leave `## Versioning and Releases` and `## GitHub Actions Workflows` untouched.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/agents/conventions.md','utf8'); if (/#L\d+/.test(t)) { console.error('Brittle line anchor remains'); process.exit(1); } for (const s of ['LbChecker','SslChecker','Security','SyncBlacklistAuth','WhoisChecker.DEFAULT_TIMEOUT_MS','SslChecker.DEFAULT_TIMEOUT_MS','Security.safeFetchText']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('CONVENTIONS_OK');"`
- **SATISFIES**: AC #3

### 7. UPDATE `docs/agents/best-practices.md`

- **IMPLEMENT**: Replace lines 14–21 (the outdated 3-checker `Promise.all` snippet) with the verified 5-checker `Promise.all` from `src/lib/audit-engine.ts:25-31`:
  ```markdown
  - `repo:` `src/lib/audit-engine.ts` executes all 5 independent checkers concurrently using `Promise.all` (then runs `JarChecker.lookupEntity` using the scraped company code):
  ```typescript
  const [blacklistCheck, lbCheck, whoisInfo, sslInfo, scrapedData] = await Promise.all([
    Promise.resolve(VvtatChecker.isBlocked(rawDomain)),
    Promise.resolve(LbChecker.isFlagged(rawDomain)),
    WhoisChecker.checkDomain(rawDomain),
    SslChecker.checkCertificate(rawDomain),
    WebScraper.analyzeWebsite(normalizedUrl),
  ]);
  ```
  ```
- **PATTERN**: Exact code block from `src/lib/audit-engine.ts:25-31`.
- **IMPORTS**: None.
- **GOTCHA**: Do not modify unrelated sections (`Data Extraction & Scraping`, `Legal Entity Validation`, `TypeScript & Type Safety`).
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/agents/best-practices.md','utf8'); for (const s of ['LbChecker.isFlagged','SslChecker.checkCertificate','VvtatChecker.isBlocked','WhoisChecker.checkDomain','WebScraper.analyzeWebsite']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('BEST_PRACTICES_OK');"`
- **SATISFIES**: AC #3

### 8. UPDATE `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**: Update line 158 (`Repository Settings & #32 Ruleset Note`) from future tense to present tense and point to `docs/REPO_AND_HOSTING_CONFIG.md`:
  - Replace:
    `- **Repository Settings & \`#32\` Ruleset Note:** Enable \`Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests\`. Because PRs authored with the default \`GITHUB_TOKEN\` do not trigger \`on: pull_request\` workflows (preventing recursive runs), once \`#32\` enforces required status checks on \`main\`, either close & reopen the Release PR (or push an update as a human) to trigger CI checks, or configure a dedicated PAT/GitHub App token secret later.`
  - With:
    `- **Repository Settings & Active \`Protect main\` Ruleset Note:** \`Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests\` and the \`Protect main\` Ruleset (\`#32\`) are active (see \`docs/REPO_AND_HOSTING_CONFIG.md\`). Because PRs authored with the default \`GITHUB_TOKEN\` do not trigger \`on: pull_request\` workflows (preventing recursive runs), either close & reopen the Release PR (or push an update as a human) to trigger CI checks, merge via Repository Admin bypass once \`main\` is green, or configure a dedicated PAT/GitHub App token secret later.`
- **PATTERN**: Existing bullet style in `docs/AUTOMATION_WORKFLOW.md:153-160`.
- **IMPORTS**: None.
- **GOTCHA**: Do **NOT** touch cron schedules (`*/15`, `*/25`), Mermaid state diagram, or Sidecar 3 specs — those belong to Issue `#45`.
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/AUTOMATION_WORKFLOW.md','utf8'); if (t.includes('once \`#32\` enforces')) { console.error('Future tense remains'); process.exit(1); } if (!t.includes('docs/REPO_AND_HOSTING_CONFIG.md')) { console.error('Missing pointer'); process.exit(1); } console.log('AUTOMATION_WORKFLOW_OK');"`
- **SATISFIES**: AC #3

### 9. UPDATE `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`

- **IMPLEMENT**: Apply these 4 targeted accuracy fixes in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (do NOT change `[ ]` / `[x]` checkbox states of Phase 4/5/6 tasks — those stay unchecked for Issues `#16`–`#19`):
  1. **Line 114 (Phase 3 Hosting Choice table, Vercel row):** Change `Zero-config Next.js 14 App Router` -> `Zero-config Next.js 15 App Router`.
  2. **Lines 158–165 (Task `4.1`):** Clarify that GitHub Dependabot Vulnerability Alerts are **already enabled** (`HTTP 204`; see `docs/REPO_AND_HOSTING_CONFIG.md`), while `.github/dependabot.yml` (and verifying Dependabot security updates) remains pending (tracked in Issue `#16`). Keep Task `4.1` unchecked `[ ]`.
  3. **Lines 174–179 (Task `4.3`):** Clarify that `.env.example` (added in `#15`) and GitHub Secret Scanning + Push Protection are **already enabled** (see `docs/REPO_AND_HOSTING_CONFIG.md`), while adding PR-time Gitleaks in `.github/workflows/security.yml` remains optional/pending (tracked in Issue `#17`). Keep Task `4.3` unchecked `[ ]`.
  4. **Lines 202–205 (Task `5.2`):** Update title/steps from `Add .github/PULL_REQUEST_TEMPLATE.md` to `Update existing .github/PULL_REQUEST_TEMPLATE.md` (noting the file already exists and will be enhanced/aligned in Issue `#16` / `#45`). Keep Task `5.2` unchecked `[ ]`.
  5. **Line 247 (`## References`):** Add [`docs/REPO_AND_HOSTING_CONFIG.md`](REPO_AND_HOSTING_CONFIG.md) to the references list for discoverability.
- **PATTERN**: Existing checklist & link style in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`.
- **IMPORTS**: None.
- **GOTCHA**: Do NOT check off `4.1`, `4.2`, `4.3`, `5.1`, `5.2`, `5.3`, or `6.1`–`6.3`. Keep `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Iteration Log clean (optionally append a one-line row or leave Task Iteration Log strictly for roadmap task checkboxes; see `OPEN QUESTIONS / ASSUMPTIONS` #2).
- **VALIDATE**: `node -e "const fs=require('node:fs'); const t=fs.readFileSync('docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md','utf8'); if (t.includes('Next.js 14') || t.includes('currently disabled (\`404\`)') || t.includes('**5.2 Add')) { console.error('Stale roadmap text remains'); process.exit(1); } for (const s of ['Next.js 15','REPO_AND_HOSTING_CONFIG.md','**5.2 Update existing']) { if (!t.includes(s)) { console.error('Missing:', s); process.exit(1); } } console.log('ROADMAP_OK');"`
- **SATISFIES**: AC #3

### 10. VERIFY Full Validation Suite, Doc Integrity & Scope Guard

- **IMPLEMENT**: Run all 4 required validation commands plus the automated offline doc-integrity, secret-leak, and allowed-files check listed under **VALIDATION COMMANDS -> Agent-Runnable Verification** below. Confirm:
  - Only the 9 allowed documentation files were created/modified.
  - Zero real secrets, personal paths, or broken relative Markdown links exist in touched files.
  - All 4 validation commands exit `0` with `npm test` running 100% offline.
- **PATTERN**: `docs/agents/testing.md` validation standard.
- **IMPORTS**: None.
- **GOTCHA**: When committing, use `docs:` Conventional Commit prefix (no Pre-1.0 version bump) and include a `Context:` section listing the updated `AGENTS.md`, `.github/copilot-instructions.md`, and `docs/` files per `.agents/commands/commit.md`.
- **VALIDATE**: Run Levels 1–4 under `## VALIDATION COMMANDS`.
- **SATISFIES**: AC #4

---

## TESTING STRATEGY

### Unit Tests

This issue is a **strictly docs-only slice** — zero runtime code or test files are added or modified. Existing unit tests MUST continue passing unmodified via `npm test` (`node --test "src/**/*.test.ts" "src/**/*.spec.ts"`).

**Mandatory Offline Constraint:** All unit tests in this repository (`src/lib/__tests__/checkers.test.ts`, `sync-blacklist-auth.test.ts`, `preview-smoke-workflow.test.ts`, `ci-workflow.test.ts`, `codeql-workflow.test.ts`, `governance.test.ts`, `version.test.ts`) mock external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) so `npm test` executes deterministically offline in the sandbox with zero network calls. Because `governance.test.ts` and `version.test.ts` assert strict contracts on `README.md`, `COMMERCIAL_LICENSE.md`, `.env.example`, and workflow YAML files, running `npm test` also serves as an automated regression guard proving none of those protected files were accidentally altered.

### Integration Tests

Not applicable (no runtime code, API routes, or UI components change).

### Edge Cases

- **No secret/PII leakage:** `docs/REPO_AND_HOSTING_CONFIG.md` must contain ZERO real secret values, API keys, personal emails (`@gmail.com`, etc.), or local machine paths (`C:\Users\`, `/Users/`, `/home/`).
- **No brittle `#L...` anchors:** Neither `docs/agents/security.md` nor `docs/agents/conventions.md` may contain `#L<digits>` references after edits.
- **No unintended file modifications:** `git status --short` / `git diff --name-only` must touch ONLY the 9 scoped files (zero changes to `src/**`, `.github/workflows/**`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `README.md`, `LICENSE`, `SECURITY.md`, `COMMERCIAL_LICENSE.md`, `docs/decisions/**`).
- **Lean `AGENTS.md`:** `AGENTS.md` stays a concise index (< 150 lines) without inlined configuration tables.

---

## VALIDATION COMMANDS

Execute every command below to ensure zero regressions and 100% accuracy.

### Agent-Runnable Verification

#### Level 1: Typecheck & Lint

```bash
npx tsc --noEmit --incremental false
npm run lint
```

#### Level 2: Unit Tests (100% Offline, Mocked External Network/DNS/TLS/HTTP)

```bash
npm test
```

#### Level 3: Production Build

```bash
npm run build
```

#### Level 4: Automated Doc-Integrity, Secret-Leak & Scope Verification (Offline Node Probe)

Run this offline Node check to verify allowed file scope, zero brittle `#L` anchors, zero secret/path leaks, zero stale drift phrases, and valid file references:

```bash
node -e "
const fs = require('node:fs');
const path = require('node:path');

const mustExist = [
  'docs/REPO_AND_HOSTING_CONFIG.md',
  'AGENTS.md',
  '.github/copilot-instructions.md',
  'docs/agents/stack.md',
  'docs/agents/security.md',
  'docs/agents/conventions.md',
  'docs/agents/best-practices.md',
  'docs/AUTOMATION_WORKFLOW.md',
  'docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md',
];
for (const f of mustExist) {
  if (!fs.existsSync(f)) throw new Error('Missing file: ' + f);
}

const inv = fs.readFileSync('docs/REPO_AND_HOSTING_CONFIG.md', 'utf8');
if (/C:\\\\Users\\\\|\/Users\/|\/home\//i.test(inv)) throw new Error('OS user path leaked in REPO_AND_HOSTING_CONFIG.md');
if (/[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(inv)) {
  throw new Error('Possible personal email leaked in REPO_AND_HOSTING_CONFIG.md');
}

for (const f of ['docs/agents/security.md', 'docs/agents/conventions.md']) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/#L\d+/.test(txt)) throw new Error('Brittle #L anchor remains in ' + f);
}

const agents = fs.readFileSync('AGENTS.md', 'utf8');
if (agents.split(/\r?\n/).length > 150) throw new Error('AGENTS.md grew too long (>150 lines)');
if (agents.includes('eshop-trust-checker.vercel.app')) throw new Error('Hardcoded live URL remains in AGENTS.md');

const stack = fs.readFileSync('docs/agents/stack.md', 'utf8');
if (stack.includes('Target: ES5') || stack.includes('(Planned / Configured)')) throw new Error('Drift remains in stack.md');

const roadmap = fs.readFileSync('docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md', 'utf8');
if (roadmap.includes('Next.js 14') || roadmap.includes('currently disabled')) throw new Error('Drift remains in roadmap');

const auto = fs.readFileSync('docs/AUTOMATION_WORKFLOW.md', 'utf8');
if (auto.includes('once \`#32\` enforces')) throw new Error('Future-tense #32 drift remains in AUTOMATION_WORKFLOW.md');

console.log('DOC_INTEGRITY_AND_SAFETY_OK');
"
```

Also inspect changed files with `git status --short` and verify ONLY the 9 target documentation files appear (zero runtime/workflow/package/ADR/README edits).

### External / Manual Owner Steps

#### Before Merge

- **None** (no live GitHub settings, Vercel dashboard toggles, or secrets need to be changed for this PR; maintainer can optionally sanity-check `docs/REPO_AND_HOSTING_CONFIG.md` during PR review to confirm live Vercel webhook and protection statuses remain current).

#### After Merge

- **None** (no local automation sync script execution or external deployment toggle changes are required by `#44`).

---

## ACCEPTANCE CRITERIA

- [ ] **AC #1**: `docs/REPO_AND_HOSTING_CONFIG.md` exists (names, toggles, and status ONLY — zero real secret values) covering Repository & Governance, `Protect main` Ruleset (`~DEFAULT_BRANCH`, 5 required checks, `actor_id: 5` admin bypass, `release-please` `GITHUB_TOKEN` behavior), Hosting & Deployments (Vercel GitHub App, live URL, PR previews, `repository_dispatch` ON / `deployment_status` OFF, Deployment Protection & Bypass, Node.js runtime), Environment Variables & Secrets Matrix (`SYNC_BLACKLIST_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `NEXT_PUBLIC_APP_VERSION`, `NEXT_TELEMETRY_DISABLED`), Active Workflows Inventory (`ci.yml`, `codeql.yml`, `preview-smoke.yml`, `release-please.yml`), and Fresh-Repo / Template Reuse Checklist.
- [ ] **AC #2**: Live hosting URL and Task `3.3` status are removed from `AGENTS.md` and `docs/agents/stack.md` and replaced with pointers to `docs/REPO_AND_HOSTING_CONFIG.md` (keeping Node.js serverless runtime constraints in `stack.md`); `AGENTS.md` documents the 4-way doc boundary and lists `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `docs/decisions/` under `## Layout` and `## Pointers`; `.github/copilot-instructions.md` aligns its pointers with `AGENTS.md`.
- [ ] **AC #3**: All verified documentation drifts are fixed across `AGENTS.md` (`npm test`, `--incremental false`, updated `src/lib/` class list), `docs/agents/stack.md` (`es2020`, `allowImportingTsExtensions`, heading, 3 `src/data/` caches), `docs/agents/security.md` (dual preview triggers + project-scoped Vercel host validation, `.env.local` vs Vercel vs GitHub Secrets split, symbol names instead of `#L...`), `docs/agents/conventions.md` (symbol names instead of `#L...`, updated class list), `docs/agents/best-practices.md` (5-checker `Promise.all`), `docs/AUTOMATION_WORKFLOW.md` (present-tense active Ruleset pointing to `docs/REPO_AND_HOSTING_CONFIG.md`), and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`Next.js 15`, Tasks `4.1`, `4.3`, `5.2` clarifications).
- [ ] **AC #4**: All 4 validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) pass with zero errors, `npm test` runs 100% offline with mocked network/DNS/TLS/HTTP calls, zero out-of-scope files are modified, and the commit uses `docs:` type (no Pre-1.0 version bump) with a `Context:` section per `.agents/commands/commit.md`.

---

## COMPLETION CHECKLIST

- [ ] All tasks (1 through 10) completed in order
- [ ] Each task validation passed immediately
- [ ] `npx tsc --noEmit --incremental false` exits `0`
- [ ] `npm run lint` exits `0`
- [ ] `npm test` passes 100% offline with zero network calls
- [ ] `npm run build` exits `0`
- [ ] Offline doc-integrity, secret-leak, and allowed-files check passes
- [ ] Zero unintended edits to `src/**`, `.github/workflows/**`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `README.md`, `LICENSE`, `SECURITY.md`, `COMMERCIAL_LICENSE.md`, or `docs/decisions/**`
- [ ] Commit uses `docs:` type with a `Context:` body section per `.agents/commands/commit.md`

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Verified live Vercel dashboard toggle state:** Issue `#44` states that `SYNC_BLACKLIST_SECRET` (Vercel Preview & Production) and `VERCEL_AUTOMATION_BYPASS_SECRET` (GitHub Actions Repository Secrets) are already configured, and that Vercel webhooks have `repository_dispatch` ON and `deployment_status` OFF. This plan takes those issue-documented live dashboard facts as authoritative (zero live API calls are made to GitHub or Vercel during implementation). Confirm before merge if any dashboard toggle changed since Issue `#44` was opened.
2. **Assumed — `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Iteration Log left unchanged:** Because Issue `#44` cleans up roadmap text drifts rather than completing a numbered Roadmap Task (`4.1`–`6.3`), no new row is added to the roadmap Iteration Log (and Tasks `4.1`, `4.3`, `5.2` remain `[ ]` for Issues `#16`/`#17`). Confirm before execution if you also want a doc-sync note logged in the Iteration Log.
3. **Assumed — `AGENTS.md` test-seam path (`src/__tests__/`) left for Issue `#43`:** `AGENTS.md:64` currently mentions `src/__tests__/`. Updating test directory seams (`src/**/__tests__/` vs `tests/workflows/`, `tests/governance/`) is explicitly owned by Issue `#43`, so `#44` avoids colliding with `#43` on that line.
4. **Assumed — `docs/AUTOMATION_WORKFLOW.md` cron schedules left for Issue `#45`:** `docs/AUTOMATION_WORKFLOW.md` currently lists `*/15` and `*/25` for Sidecars 1 & 2. Updating schedules (`:10`, `:30`, `:50`) and adding Sidecar 3 is explicitly owned by Issue `#45`, so `#44` updates only line 158 (the `#32` Ruleset tense drift).

---

## NOTES (open canvas)

### Scoped File Matrix (Exact 9 Files)

| File | Action | Purpose |
| :--- | :--- | :--- |
| `docs/REPO_AND_HOSTING_CONFIG.md` | CREATE | Authoritative live repo, ruleset, Vercel, secrets-status, workflows, & reuse inventory |
| `AGENTS.md` | UPDATE | 4-way doc boundary, hosting pointer, `npm test`/`--incremental false`, layout/pointers, full class list |
| `.github/copilot-instructions.md` | UPDATE | Align pointers (`planning`, `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/decisions/`) |
| `docs/agents/stack.md` | UPDATE | `es2020` + `allowImportingTsExtensions`, heading, 3 caches, runtime constraints + hosting pointer |
| `docs/agents/security.md` | UPDATE | Symbol names (no `#L`), env/Vercel/GitHub Secrets split, dual-trigger + project-scoped Vercel bypass rule |
| `docs/agents/conventions.md` | UPDATE | Full `src/lib/` class list, symbol names (no `#L`) |
| `docs/agents/best-practices.md` | UPDATE | 5-checker `Promise.all` matching `src/lib/audit-engine.ts:25-31` |
| `docs/AUTOMATION_WORKFLOW.md` | UPDATE | Present-tense `#32` / `Protect main` Ruleset note pointing to `docs/REPO_AND_HOSTING_CONFIG.md` |
| `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` | UPDATE | `Next.js 15` fix, Tasks `4.1`/`4.3`/`5.2` accuracy clarifications, `REPO_AND_HOSTING_CONFIG.md` reference |

### Commit Message Template (for Implementation PR)

```text
docs(governance): add repo and hosting config inventory and clean up doc drifts

Separate live repository, ruleset, Vercel hosting, and configured secrets
status into docs/REPO_AND_HOSTING_CONFIG.md so AGENTS.md and docs/agents/
stay reusable, and fix verified documentation drifts against main.

Context:
- Added docs/REPO_AND_HOSTING_CONFIG.md ops inventory and reuse checklist
- Updated AGENTS.md and .github/copilot-instructions.md with 4-way doc boundary and pointers
- Synced docs/agents/{stack,security,conventions,best-practices}.md, docs/AUTOMATION_WORKFLOW.md, and docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md with verified codebase state

Closes #44
```

### Confidence Assessment

**Estimated Confidence Score for One-Pass Success:** `10 / 10`
- Every single ground-truth fact (workflows, `tsconfig.json`, `package.json`, `next.config.mjs`, `.env.example`, `src/lib/` classes & constants, `src/data/` caches, ADR-002, and test assertions) was audited directly against `main`.
- Pure docs-only slice with exact before/after targets, zero runtime risk, and explicit boundaries preventing conflicts with `#16`, `#43`, and `#45`.

---

## AMENDMENTS

*(Leave empty at creation; append dated entries if this plan changes after initial approval/execution.)*

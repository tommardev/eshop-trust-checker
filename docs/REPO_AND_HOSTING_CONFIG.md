# Repository & Hosting Configuration Inventory

This document is the authoritative live instance-specific operations inventory for `tommardev/eshop-trust-checker`. It separates live GitHub governance, branch rulesets, Vercel hosting settings, environment/secret status, and active CI/CD workflows from reusable coding-agent rules ([`AGENTS.md`](../AGENTS.md) and [`docs/agents/`](agents/)) and immutable historical Architecture Decision Records ([`docs/decisions/`](decisions/)).

> [!CAUTION]
> **Zero-Secrets Policy:** Record variable/secret **names**, **scopes**, and **configured status** ONLY. Never store real secret values, API keys, access tokens, personal email addresses, or local OS user paths in this file.

---

## 1. Repository & Governance

| Setting / Area | Configured State | Notes & References |
| :--- | :--- | :--- |
| **Repository Slug** | `tommardev/eshop-trust-checker` | Primary GitHub repository (`package.json` `repository.url`) |
| **Visibility** | `PUBLIC` | Flipped in Phase B of [`ADR-002`](decisions/002-public-repository-readiness-and-governance.md) |
| **Licensing** | Dual-licensed (`AGPL-3.0-only` + Paid Commercial) | Open-source license in [`LICENSE`](../LICENSE); commercial terms in [`COMMERCIAL_LICENSE.md`](../COMMERCIAL_LICENSE.md) |
| **Community & Disclosure Files** | Present | [`SECURITY.md`](../SECURITY.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md), `.github/ISSUE_TEMPLATE/` (`bug.yml`, `feature.yml`, `config.yml`), [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md), [`.github/CODEOWNERS`](../.github/CODEOWNERS), [`.github/dependabot.yml`](../.github/dependabot.yml) |
| **Secret Scanning** | Enabled | GitHub Code Security native protection for public repositories |
| **Push Protection** | Enabled | Blocks pushes containing supported secret patterns |
| **Private Vulnerability Reporting** | Enabled | Matches private disclosure workflow in [`SECURITY.md`](../SECURITY.md) |
| **Dependabot Vulnerability Alerts** | Enabled | Alerts active; [`.github/dependabot.yml`](../.github/dependabot.yml) runs weekly Monday `03:00 UTC` with grouped `npm` + `github-actions` `minor`/`patch` updates, `cooldown` windows (`npm`: 7d default/minor, 3d patch; `github-actions`: 7d default), `chore` + `scope` commit prefixes, global `npm` `semver-major` version-update ignore, Issue `#30` framework `versions` guards, and `@types/node` Node `24.x` LTS guard (`github-actions` majors remain enabled) |
| **GitHub Actions PR Creation** | Enabled | `Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests` (required by `.github/workflows/release-please.yml`) |

---

## 2. Branch Ruleset (Protect main)

| Property | Configured Value | Details |
| :--- | :--- | :--- |
| **Ruleset Name** | `Protect main` | Active GitHub repository ruleset |
| **Target Branch** | `~DEFAULT_BRANCH` (`main`) | Protects the default integration branch |
| **Branch Protections** | Enforced | Block branch deletion; block force-push; require Pull Request before merging (`1` approval, dismiss stale reviews on new push, require conversation resolution); require branches to be up to date before merging |
| **Required Status Checks (`7`)** | Enforced | `lint` (`.github/workflows/ci.yml`), `typecheck` (`.github/workflows/ci.yml`), `test` (`.github/workflows/ci.yml`), `build` (`.github/workflows/ci.yml`), `Analyze (javascript-typescript)` (`.github/workflows/codeql.yml`), `PR Hygiene` (`.github/workflows/pr-hygiene.yml`), `gitleaks` (`.github/workflows/security.yml`) |
| **Code Scanning Protection** | Enforced (Ruleset `28117663`, post-merge owner activation) | Native `Require code scanning results` (`code_scanning` rule): tool `CodeQL`, `alerts_threshold: errors`, `security_alerts_threshold: high_or_higher` |
| **Informational Checks** | Non-required | `audit` (`.github/workflows/security.yml`) and `smoke` commit status (`.github/workflows/preview-smoke.yml`) are currently informational / non-required |
| **Admin Bypass** | `RepositoryRole` **Repository Admin** (`actor_id: 5`, `bypass_mode: "always"`) | Keeps solo-maintainer automation (Planner pushes to `main` and verified solo merges) unblocked while gating external contributors |

### `release-please` `GITHUB_TOKEN` Behavior

`.github/workflows/release-please.yml` runs using the default `GITHUB_TOKEN`. Per GitHub's anti-recursion rule, Pull Requests opened or updated by `GITHUB_TOKEN` do **not** automatically trigger `on: pull_request` workflows (`ci.yml`, `codeql.yml`, `pr-hygiene.yml`). To pass required checks on a Release PR, close and reopen the Release PR (or push a human commit to the release branch), or merge via the **Repository Admin** (`actor_id: 5`) bypass once `main` checks are green.

---

## 3. Hosting & Deployments (Vercel)

| Setting | Configured State | Details |
| :--- | :--- | :--- |
| **GitHub Integration** | Official **Vercel GitHub App** | Connected to `tommardev/eshop-trust-checker` (tokenless; zero Vercel deploy tokens in GitHub Secrets; Roadmap Task `3.3` complete) |
| **Production URL** | `https://eshop-trust-checker.vercel.app` | Primary live deployment from `main` |
| **Preview Deployments** | Enabled | Automatic per-PR Preview URLs generated on Pull Requests |
| **Webhook: `repository_dispatch` (`vercel.deployment.success`)** | **ON** | Primary trigger path received by `.github/workflows/preview-smoke.yml` |
| **Webhook: `deployment_status`** | **OFF** | `.github/workflows/preview-smoke.yml` supports both `repository_dispatch` and `deployment_status` so either event path works |
| **Deployment Protection & Bypass** | Enabled | Vercel Deployment Protection + **Protection Bypass for Automation** enabled; `.github/workflows/preview-smoke.yml` sends `x-vercel-protection-bypass` (`VERCEL_AUTOMATION_BYPASS_SECRET`) **only** to validated project-scoped hosts matching `^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$` |
| **Runtime Requirements** | Node.js `24.x` LTS (aligned across `engines.node`, CI, Vercel, and `@types/node`) | Specified in `package.json` `engines.node`; API routes (`/api/check`, `/api/sync-blacklist`) explicitly declare `export const runtime = 'nodejs'` and `export const dynamic = 'force-dynamic'` because `src/lib/ssl-checker.ts` (`node:tls`) and `src/lib/security.ts` (`node:dns/promises`, `node:net`) require the Node.js serverless runtime (Edge runtime and static `output: 'export'` are unsupported) |

---

## 4. Environment Variables & Secrets Matrix

| Variable / Secret | Scope / Where Configured | Configured Status | Purpose & Source |
| :--- | :--- | :--- | :--- |
| `SYNC_BLACKLIST_SECRET` | Vercel Preview & Production env vars (optional in `.env.local`; empty placeholder in `.env.example`) | **Already configured** in Vercel Preview & Production | Optional fail-closed auth (`Authorization: Bearer` or `x-sync-blacklist-secret`) for `POST /api/sync-blacklist` (`SyncBlacklistAuth`, `src/app/api/sync-blacklist/route.ts`) |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | GitHub Actions Repository Secrets (CI-only; comment-only in `.env.example`; not in `.env.local`) | **Already configured** in GitHub Repository Secrets | Allows `.github/workflows/preview-smoke.yml` to probe protected `eshop-trust-checker*.vercel.app` previews via `x-vercel-protection-bypass` |
| `NEXT_PUBLIC_APP_VERSION` | Build-time injection via `next.config.mjs` (reads `package.json` `version`) | Automatic (no manual env var needed) | Exposes Pre-1.0 app version to UI/runtime via `getAppVersion()` (`src/lib/app-version.ts`) |
| `NEXT_TELEMETRY_DISABLED` | GitHub Actions CI env (`.github/workflows/ci.yml`) | Set to `'1'` in CI | Disables Next.js telemetry during CI runs |
| `VERCEL` *(platform-provided)* | Set automatically to `'1'` by Vercel runtime | Automatic on Vercel | Checked by `src/app/api/sync-blacklist/route.ts` to log a warning if `SYNC_BLACKLIST_SECRET` is missing on Vercel |
| `GITHUB_TOKEN` *(platform-provided)* | Built-in GitHub Actions token | Automatic in GitHub Actions | Used by `.github/workflows/preview-smoke.yml` (publish `smoke` commit status), `.github/workflows/release-please.yml` (open Release PR / create release), `.github/workflows/loc-badge.yml` (publish single-commit orphan `badges` branch on `push`/`workflow_dispatch`), `.github/workflows/security.yml` (read-only PR commit listing for Gitleaks scan), and `.github/workflows/codeql-alert-triage.yml` (read CodeQL alerts, maintain at most one rolling triage issue) |

---

## 5. Active Workflows Inventory

Only the 8 active workflows currently present in `.github/workflows/` are listed below:

| Workflow File | Name | Triggers | Check / Status Name(s) | Required on main? | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | `CI` | `pull_request` & `push` (`main`) | `lint`, `typecheck`, `test`, `build` | Yes (`4` checks) | Parallel ESLint, non-incremental TypeScript check, offline `node --test` suite, and Next.js production build (Node `24`) |
| [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml) | `CodeQL` | `push` & `pull_request` (`main`), weekly schedule (`23 4 * * 1`), `workflow_dispatch` | `Analyze (javascript-typescript)` | Yes (`1` check) | Static security analysis (`security-extended` query suite with `.github/codeql/codeql-config.yml` test-path exclusions) flagging SSRF, XSS, and injection patterns |
| [`.github/workflows/preview-smoke.yml`](../.github/workflows/preview-smoke.yml) | `Preview Smoke Check` | `repository_dispatch` (`vercel.deployment.success`), `deployment_status` | `smoke` (commit status) | No (informational) | Post-deploy verification of `GET /` (`200`) and `POST /api/check` SSRF block (`400` JSON) with strict host allowlist |
| [`.github/workflows/release-please.yml`](../.github/workflows/release-please.yml) | `Release Please` | `push` (`main`), `workflow_dispatch` | `Release Please` | No | Pre-1.0 SemVer Release PR and git tag / GitHub Release automation (`release-please-config.json`) |
| [`.github/workflows/loc-badge.yml`](../.github/workflows/loc-badge.yml) | `LOC & Agentic Metrics` | `push` & `pull_request` (`main`), `workflow_dispatch` | `Metrics Preview (PR)`, `Publish Metrics Badges` | No (informational) | Zero-dependency SLOC & agentic metrics summary on PRs (`contents: read`) and Shields.io badge JSON publishing to single-commit orphan `badges` branch on `main` (`contents: write`) |
| [`.github/workflows/pr-hygiene.yml`](../.github/workflows/pr-hygiene.yml) | `PR Hygiene` | `pull_request` (`opened`, `edited`, `synchronize`, `reopened`, `ready_for_review`) | `PR Hygiene` | Yes (`1` check) | Draft-PR-compatible Layer-3 PR hygiene check validating Conventional Commit PR titles, PR commit range (`validate-commit-msg.mjs`), PR-body `Context:` preservation, and Pre-1.0 manual version/changelog guards |
| [`.github/workflows/security.yml`](../.github/workflows/security.yml) | `Security` | `pull_request` & `push` (`main`), weekly schedule (`37 4 * * 1`), `workflow_dispatch` | `gitleaks`, `audit` | Yes (`1` check: `gitleaks`); `audit` informational | Parallel PR-time & scheduled Gitleaks secret scanning (`fetch-depth: 0`, `GITLEAKS_ENABLE_COMMENTS: 'false'`, root `.gitleaksignore` for 3 historical dummy test-fixture fingerprints) and `npm audit --audit-level=high` dependency vulnerability audit |
| [`.github/workflows/codeql-alert-triage.yml`](../.github/workflows/codeql-alert-triage.yml) | `CodeQL Alert Triage` | Weekly schedule (`53 4 * * 1`), `workflow_dispatch` | `Triage CodeQL Alerts` | No (scheduled automation) | Least-privilege weekly triage of open `CodeQL` alerts on `main` (`scripts/triage-codeql-alerts.mjs`), maintaining at most one rolling tracking issue |

---

## 6. Fresh-Repo / Template Reuse Checklist

When bootstrapping a new repository from this project's patterns and agent-rule templates, update these instance-specific touchpoints:

1. **`package.json`:** Update `name`, `description`, `homepage`, `repository.url`, and `license`.
2. **`docs/REPO_AND_HOSTING_CONFIG.md`:** Replace the repository slug, live URL, ruleset details, active workflow inventory, and environment/secret statuses for the new project.
3. **`README.md`:** Update repository links, CI/CodeQL/License/Version badges, live app URL, and copyright notice.
4. **`COMMERCIAL_LICENSE.md` (and `LICENSE` / `SECURITY.md`):** Update the copyright holder, license terms, and repository security links.
5. **`.github/workflows/preview-smoke.yml`:** Update the project-scoped Vercel host regex (`^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`) and matching test fixtures.
6. **External Dashboard Setup:** Connect the Vercel GitHub App, configure `SYNC_BLACKLIST_SECRET` (Vercel) and `VERCEL_AUTOMATION_BYPASS_SECRET` (GitHub Actions Repository Secrets), enable GitHub Code Security features (Secret Scanning, Push Protection, Private Vulnerability Reporting, Dependabot Alerts), enable `Settings -> Actions -> General` PR creation, and create the `Protect main` Ruleset.

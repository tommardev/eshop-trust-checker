# PR Checks, CI/CD & Preview Deployments Roadmap

Step-by-step, agent-iterable checklist to eliminate missing GitHub PR checks, fix repo CI blockers, add shareable Preview Deployments, and enforce security and quality gates.

> **Source context:** Audited against repository state (`main` at `ec8a225`), open PR `#11`, merged PR `#10`, `AGENTS.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/testing.md`, `docs/agents/security.md`, and `docs/agents/ui-ux.md`.

---

## How Agents Should Iterate on This File

1. Pick the **first unchecked** `[ ]` task in phase order (finish Phase 1 before enabling Phase 2 CI).
2. Read the files listed in that task plus the matching helper in `AGENTS.md` (`stack`, `testing`, `security`, `ui-ux`).
3. Keep changes surgical and atomic. Follow `AGENTS.md` boundaries (ask before adding npm packages; verify new packages with Sonatype MCP; use `gh` CLI only for GitHub).
4. **Automation coordination note:** Per `docs/AUTOMATION_WORKFLOW.md` (Core 1a), scheduled automations pause whenever any PR is open (`gh pr list --state open`). Merge or close each PR cleanly before expecting automations to resume.
5. Run the task's **Verify** checks, update `[ ]` to `[x]`, and append a one-line note in the **Iteration Log** at the bottom.

---

## Progress Overview

- **Phase 1:** Repo Gaps to Fix Before Enabling CI (`4` tasks)
- **Phase 2:** Core CI Quality Gates (`6` tasks)
- **Phase 3:** Preview Deployments for Live Sharing (`4` tasks)
- **Phase 4:** Security & Supply-Chain PR Checks (`4` tasks)
- **Phase 5:** Formatting, PR Governance & Enforcement (`4` tasks)
- **Phase 6:** UI, Accessibility & Coverage Gates (`3` tasks)

---

## Phase 1: Repo Gaps to Fix Before Enabling CI

Fix these mismatches first so GitHub Actions does not fail immediately or silently skip tests.

- [x] **1.1 Align Node.js runtime version across docs and `package.json`**
  - **Why:** `npm test` runs `node --test src/lib/__tests__/checkers.test.ts`, which imports `.ts` files directly (`tsconfig.json` `allowImportingTsExtensions: true`). Unflagged `.ts` execution requires Node `>= 22.18` (or Node `24` LTS), whereas `README.md` and `docs/agents/stack.md` list Node `18+ / 20+`.
  - **Files:** `package.json`, `README.md`, `docs/agents/stack.md`
  - **Steps:**
    1. Add `"engines": { "node": ">=22.18.0" }` to `package.json`.
    2. Update Node runtime requirements in `README.md` and `docs/agents/stack.md` to Node `22.18+` / `24 LTS` (and note `@types/node` alignment if upgraded later).
  - **Verify:** `node -v` satisfies `>= 22.18.0` and `npm test` exits `0`.

- [x] **1.2 Update `npm test` for multi-file test discovery**
  - **Why:** `package.json` (`scripts.test`) runs only a single file (`src/lib/__tests__/checkers.test.ts`). Any new `*.test.ts` or `*.spec.ts` files (per `AGENTS.md` and `docs/agents/testing.md`) will be skipped in CI.
  - **Files:** `package.json`, `docs/agents/testing.md`, `docs/agents/stack.md`
  - **Steps:**
    1. Update `package.json` `"test"` script to discover all test files cleanly on both Linux (`ubuntu-latest`) and Windows (`pwsh`), e.g. `node --test "src/**/*.test.ts"` (or a small Node helper script if shell globbing differs).
    2. Add `npm test` to the Commands section in `docs/agents/testing.md` and `docs/agents/stack.md`.
  - **Verify:** Run `npm test` locally and confirm all suites in `src/lib/__tests__/checkers.test.ts` execute and pass.

- [x] **1.3 Ensure all unit tests run deterministically offline**
  - **Why:** On `main`, `AuditEngine.analyze` tests in `src/lib/__tests__/checkers.test.ts` hit live external domains (`kalykla.lt`, `pigu.lt`) via WHOIS/RDAP, TLS, and HTTP scraping, which can flake or time out in CI. (PR `#11` addresses this with mocks.)
  - **Files:** `src/lib/__tests__/checkers.test.ts` (and optional `*.mock.ts` / `*.data.ts` fixtures per `docs/agents/testing.md`)
  - **Steps:**
    1. After PR `#11` merges (or if iterating beforehand), inspect `src/lib/__tests__/checkers.test.ts`.
    2. Mock `WhoisChecker.checkDomain`, `SslChecker.checkCertificate`, `WebScraper.analyzeWebsite`, and `fetch` in unit tests (using `node:test` `mock.method` and `try/finally` restore).
  - **Verify:** `npm test` passes with zero external network calls.

- [x] **1.4 Replace template placeholders in `piv-validate` skill**
  - **Why:** `.agents/skills/piv-validate/SKILL.md` still has `# REPLACE:` placeholders instead of this repo's real checks.
  - **Files:** `.agents/skills/piv-validate/SKILL.md` *(gitignored locally via `.gitignore`)*, `AGENTS.md` / `docs/agents/testing.md`
  - **Steps:**
    1. Update local `.agents/skills/piv-validate/SKILL.md` commands to run: `npm test`, `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm run build`.
    2. Ensure `docs/agents/testing.md` lists the exact same 4 commands so future repo clones stay aligned even when `.agents/skills/` is restored from `skills-lock.json`.
  - **Verify:** All 4 validation commands run cleanly and exit `0`.

---

## Phase 2: Core CI Quality Gates (`.github/workflows/ci.yml`)

Run the 4 repo-documented checks automatically on every PR to `main` and every push to `main`.

- [x] **2.1 Create `.github/workflows/ci.yml` skeleton**
  - **Files:** `.github/workflows/ci.yml`
  - **Steps:**
    1. Trigger on `pull_request` (`branches: [main]`) and `push` (`branches: [main]`).
    2. Add `permissions: { contents: read }` (least privilege), `timeout-minutes: 10` (or `15` for `build`) on every job, and `concurrency` (`group: ${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` so `main` runs are not cancelled).
    3. Pin **all** first- and third-party GitHub Actions to full 40-char commit SHAs (with `# vX.Y.Z` comments) across every workflow: use `actions/checkout` with `persist-credentials: false` and `actions/setup-node` with `node-version: '24'` (aligned with `engines.node: "24.x"` since PR `#69`) and `cache: 'npm'`, then `npm ci`.
  - **Verify:** YAML syntax is valid and workflow triggers on PR open/sync.

- [x] **2.2 Add `lint` job**
  - **Files:** `.github/workflows/ci.yml`
  - **Steps:** Run `npm run lint` (`eslint --ext .ts,.tsx src` with `.eslintrc.json`).
  - **Verify:** Job passes on `main` and fails when an intentional ESLint violation is tested.

- [x] **2.3 Add `typecheck` job**
  - **Files:** `.github/workflows/ci.yml`
  - **Steps:** Run `npx tsc --noEmit --incremental false`.
  - **Verify:** Job passes with `0` TypeScript errors.

- [x] **2.4 Add `test` job**
  - **Files:** `.github/workflows/ci.yml`
  - **Steps:** Run `npm test`.
  - **Verify:** Job executes all unit tests offline and exits `0`.

- [x] **2.5 Add `build` job**
  - **Files:** `.github/workflows/ci.yml`
  - **Steps:** Cache `.next/cache` (SHA-pinned `actions/cache`) and run `npm run build` (`next build`) to catch Next.js App Router, SSR, and bundling errors.
  - **Verify:** `.next` production build succeeds on `ubuntu-latest`.

- [x] **2.6 Verify all 4 CI checks on a live GitHub PR** *(Completed: verified green on PR `#38` — `lint`, `typecheck`, `test`, `build`)*
  - **Steps:** Open a PR with `.github/workflows/ci.yml`, run `gh pr checks`, and confirm `lint`, `typecheck`, `test`, and `build` all report `pass`.
  - **Verify:** `gh pr checks <pr-number>` shows 4 green checks.

---

## Phase 3: Preview Deployments (Shareable Running App on Every PR & `main`)

Give reviewers and stakeholders a live URL for every feature PR and `main` while issues are being built.

### Hosting Choice (Pick One Before Implementing)

| Option | Runtime Fit for This App | Pros | Cons / Watch-outs |
| :--- | :--- | :--- | :--- |
| **Vercel** *(Recommended)* | Full Node.js Serverless (`node:tls`, `node:dns/promises`, `node:net` supported) | Zero-config Next.js 15 App Router; automatic per-PR preview URLs + PR comment + GitHub Deployment status | Hobby plan has 10s serverless timeout (`AuditEngine` uses 2.5s–4s parallel timeouts, which fits); check Hobby commercial-use limits |
| **Netlify** | Next.js Runtime + Node.js Functions | Built-in Deploy Previews per PR; Netlify MCP already configured in workspace | Verify `node:tls` outbound port 443 socket behavior with `@netlify/plugin-nextjs` |
| **Cloud Run / Firebase App Hosting / Railway** | Persistent or container Node.js (`npm run start`) | No serverless timeout or socket quirks; keeps in-memory `VvtatChecker.blockedSet` warm | Needs custom GitHub Actions workflow for per-PR preview cleanup (except Railway/Firebase PR previews) |
| **GitHub Pages** *(Unsupported / Excluded)* | Static files only (`output: 'export'`) | Free for public static sites | **Not viable:** breaks `force-dynamic` API routes (`/api/check`, `/api/sync-blacklist`), `node:tls`, `node:dns/promises`, `node:net`, and has no native per-PR preview URLs |

- [x] **3.1 Verify Next.js production config and Node.js runtime compatibility**
  - **Why:** `src/lib/ssl-checker.ts` uses `node:tls` (`tls.connect` on port 443) and `src/lib/security.ts` uses `node:dns/promises` and `node:net`. Static export (`output: 'export'`) and Edge runtime (`runtime = 'edge'`) will break API routes.
  - **Files:** `next.config.mjs` (create only if needed), `src/app/api/check/route.ts`, `src/app/api/sync-blacklist/route.ts`
  - **Steps:**
    1. Keep API routes on default Node.js runtime (do not set `runtime = 'edge'` or `output: 'export'`).
    2. Test `npm run build` and `npm run start` locally, then hit `GET /` and `POST /api/check`.
  - **Verify:** Local production server renders `/` and returns JSON from `POST /api/check`.

- [x] **3.2 Protect unauthenticated / unthrottled endpoints on public previews**
  - **Why:** `POST /api/sync-blacklist` has no authentication, and `/api/check` does not have rate limiting yet (tracked in Issue `#6`). Sharing an unprotected public URL exposes outbound scraping/refresh endpoints.
  - **Files:** Deployment platform protection settings and/or `src/app/api/sync-blacklist/route.ts`
  - **Steps:**
    1. Enable platform preview protection (e.g. Vercel Deployment Protection / password or Netlify Visitor Access) before sharing URLs externally. If using Vercel Authentication, also enable **Protection Bypass for Automation** and save the secret in GitHub Actions as `VERCEL_AUTOMATION_BYPASS_SECRET` so `#15` smoke checks can reach previews.
    2. Gate `POST /api/sync-blacklist` behind an optional `SYNC_BLACKLIST_SECRET` header check (configured via hosting env vars + `.env.example`, never committed to git) until Issue `#6` rate limiting is merged.
  - **Verify:** Unauthorized callers cannot abuse `/api/sync-blacklist` on preview URLs.

- [x] **3.3 Connect hosting provider & PR preview workflow** *(Completed: Vercel GitHub App connected — live at `https://eshop-trust-checker.vercel.app`)*
  - **Files:** GitHub App integration (Vercel / Netlify — default) or `.github/workflows/preview.yml` (fallback CLI deploy only)
  - **Steps:**
    1. **Default (tokenless):** Connect `tommardev/eshop-trust-checker` via the official **Vercel** (recommended) or **Netlify** GitHub App so `main` and every PR auto-deploy via GitHub Deployments with **zero deploy tokens** stored in GitHub Secrets.
    2. **Fallback only:** If using CLI deploy via `.github/workflows/preview.yml` (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`), run after Phase 2 CI (`needs: [lint, typecheck, test, build]`) with SHA-pinned actions, minimal `permissions:`, and `timeout-minutes`.
    3. Verify preview builds update on PR commits and `main` updates the staging/production URL.
  - **Verify:** Opening/pushing to a PR creates a GitHub Deployment and a working `https://...` preview URL.

- [x] **3.4 Add automated preview smoke check (`#15`)**
  - **Files:** `.github/workflows/preview-smoke.yml`
  - **Steps:**
    1. Trigger on `deployment_status` (`if: github.event.deployment_status.state == 'success'`) with minimal `permissions: { deployments: read, statuses: write }`, `timeout-minutes: 5`, and SHA-pinned actions.
    2. Validate `deployment_status.target_url` (require `https://` and expected preview host allowlist, e.g. `*.vercel.app` / `*.netlify.app`) **before** sending the optional `x-vercel-protection-bypass: ${{ secrets.VERCEL_AUTOMATION_BYPASS_SECRET }}` header.
    3. Run a minimal smoke probe with short retry/backoff for DNS/TLS readiness: `GET <preview-url>/` returns HTTP `200`, and `POST <preview-url>/api/check` with `{"query":"http://127.0.0.1"}` returns HTTP `400` with an SSRF error JSON body (avoiding false passes from proxy `400`s).
    4. Publish a commit status (or check run) on `github.event.deployment.sha` if enforcing this smoke check as a required merge check in `5.4`.
  - **Verify:** Smoke check passes on a live PR preview URL and fails if the preview crashes or SSRF blocking regresses.

---

## Phase 4: Security & Supply-Chain PR Checks

Protect the repo against vulnerable packages, leaked secrets, and SSRF/XSS regressions.

- [x] **4.1 Add `.github/dependabot.yml` & verify Dependabot security updates**
  - **Status:** Implemented in Issue `#16` and hardened in Issue `#68` (PR `#69`) — `.github/dependabot.yml` configures weekly Monday `03:00 UTC` grouped `npm` and `github-actions` updates (`minor`/`patch` for both `security-updates` and `version-updates`, `open-pull-requests-limit: 5`, `chore` + `scope` commit prefixes, no `target-branch`), release `cooldown` windows (`npm`: 7d default/minor, 3d patch; `github-actions`: 7d default), a global `npm` `version-update:semver-major` ignore, an `@types/node` Node `24.x` LTS guard (`>= 25.0.0`), and major-version `ignore` guardrails protecting Next.js 15, React 18, and ESLint 8 until Issue `#30` (`github-actions` majors remain enabled). GitHub Dependabot Vulnerability Alerts are enabled (`HTTP 204`; see `docs/REPO_AND_HOSTING_CONFIG.md`).
  - **Files:** `.github/dependabot.yml`, `tests/governance/dependabot-and-codeowners.test.ts`
  - **Steps:**
    1. In GitHub **Settings -> Code security**, confirm **Dependabot alerts** (already enabled) and **Dependabot security updates** are enabled.
    2. Create `.github/dependabot.yml` with weekly grouped updates for `npm` (`directory: "/"`) and `github-actions` (`open-pull-requests-limit: 5`).
    3. Note: Keep `docs/AUTOMATION_WORKFLOW.md` Core 1a in mind—Dependabot PRs count as open PRs and pause issue automations until merged or closed.
  - **Verify:** Offline contract tests in `tests/governance/dependabot-and-codeowners.test.ts` pass and Dependabot alerts show enabled (`gh api repos/tommardev/eshop-trust-checker/vulnerability-alerts`).

- [x] **4.2 Add dependency vulnerability audit gate (`npm audit`)**
  - **Status:** Implemented in Issue `#17` — the `audit` job in `.github/workflows/security.yml` runs `npm ci --ignore-scripts` and `npm audit --audit-level=high` on `pull_request` (`main`, Draft-PR compatible), `push` (`main`), weekly schedule (`37 4 * * 1`), and `workflow_dispatch` with minimal `permissions: { contents: read }`, `timeout-minutes: 10`, 40-char SHA-pinned `actions/checkout` (`persist-credentials: false`) and `actions/setup-node` (Node `24`, `cache: 'npm'`), and an `if: always()` `$GITHUB_STEP_SUMMARY` table (`0` baseline high/critical advisories).
  - **Files:** `.github/workflows/security.yml`, `tests/workflows/security-workflow.test.ts`
  - **Steps:**
    1. Run `npm audit --audit-level=high` locally first to confirm zero baseline high/critical vulnerabilities (use Sonatype MCP if any package needs upgrading).
    2. Add an `audit` job running `npm audit --audit-level=high` on PRs and weekly schedule, using minimal `permissions: { contents: read }`, `timeout-minutes: 10`, SHA-pinned actions, and `persist-credentials: false`.
  - **Verify:** `audit` job passes cleanly on `main`.

- [x] **4.3 Add optional PR-time secret scanning (`Gitleaks`)**
  - **Status:** Implemented in Issue `#17` — `.github/workflows/security.yml` adds the parallel `gitleaks` job (`gitleaks/gitleaks-action@v3.0.0`, `fetch-depth: 0`, `GITHUB_TOKEN`, read-only `contents: read` + `pull-requests: read`, `GITLEAKS_ENABLE_COMMENTS: 'false'`, no `GITLEAKS_LICENSE`, `timeout-minutes: 10`, and `if: always()` `$GITHUB_STEP_SUMMARY`) alongside GitHub's native Secret Scanning, Push Protection, and empty `.env.example` (added in `#15`).
  - **Files:** `.github/workflows/security.yml`, `tests/workflows/security-workflow.test.ts`
  - **Steps:**
    1. Add an optional PR-time Gitleaks check (`gitleaks/gitleaks-action` and `actions/checkout` pinned to 40-char commit SHAs, with `fetch-depth: 0`, `persist-credentials: false`, `permissions: { contents: read }`, `timeout-minutes: 10`, and `GITHUB_TOKEN`) to complement GitHub's already-enabled Secret Scanning and Push Protection.
    2. Keep `.env.example` limited to empty variable names only (zero real secrets).
  - **Verify:** Workflow fails if a dummy test secret pattern is tested locally/in a branch and passes cleanly on `main`.

- [x] **4.4 Add static security analysis (CodeQL)**
  - **Files:** `.github/workflows/codeql.yml`
  - **Steps:**
    1. Check GitHub plan support first (CodeQL on private repos may require public visibility or GitHub Code Security / GHAS).
    2. If supported, add `.github/workflows/codeql.yml` using SHA-pinned `actions/checkout` (`persist-credentials: false`) and `github/codeql-action/init` + `analyze` with minimal `permissions: { contents: read, security-events: write }`, `timeout-minutes: 20`, `languages: javascript-typescript`, and `queries: security-extended` (flags SSRF, XSS/`dangerouslySetInnerHTML`, and injection).
  - **Verify:** CodeQL workflow runs on PRs and `main` without configuration errors (or record plan limitation if deferred until repo goes public).

---

## Phase 5: Formatting, PR Governance & Enforcement

Standardize code style, PR metadata, and merge rules.

- [ ] **5.1 Add Prettier formatting script and PR check**
  - **Files:** `package.json`, `.prettierrc`, `.prettierignore`, `.github/workflows/ci.yml`
  - **Steps:**
    1. Before adding `prettier`, check its latest secure version and trust score via **Sonatype MCP** (per `AGENTS.md`).
    2. Pin exact `"prettier"` version in `devDependencies`, add `"format": "prettier --write ."` and `"format:check": "prettier --check ."` scripts to `package.json`.
    3. Format existing files in a dedicated `style:` commit so PR diffs stay clean, then add `npm run format:check` to CI.
  - **Verify:** `npm run format:check` exits `0`.

- [x] **5.2 Update existing `.github/PULL_REQUEST_TEMPLATE.md`**
  - **Status:** Implemented in Issue `#16` (building on Issue `#45` 7-heading evidence-first contract) — added `## Context (AI Layer & Docs)` with standalone `Context:` line for squash-merge preservation, `## AI Assistance Disclosure` (evidence-first bullets, zero `- [ ]` checkboxes), and offline-mock / Preview URL / SSRF reviewer prompts; aligned Sidecar 2's `.gh-pr-body.md` prompt in `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`.
  - **Files:** `.github/PULL_REQUEST_TEMPLATE.md`, `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`, `tests/governance/automations-templates.test.ts`
  - **Steps:** Update the existing template to include `## Context (AI Layer & Docs)`, `## AI Assistance Disclosure`, Security/SSRF reviewer cues, and Offline Test Mock / Preview URL evidence prompts alongside Summary, Linked Issue (`Closes #`), and Automated Validation (`lint`, `tsc`, `test`, `build`) with zero `- [ ]` checkboxes.
  - **Verify:** Offline assertions in `tests/governance/automations-templates.test.ts` pass and opening a new PR auto-populates the updated template.

- [x] **5.3 Add `.github/CODEOWNERS` and Conventional PR Title check**
  - **Status:** Implemented in Issue `#16` — added `.github/CODEOWNERS` (`* @tommardev`) and Draft-PR-compatible Layer-3 CI enforcement via zero-dependency `scripts/validate-pr-hygiene.mjs` (reusing `scripts/validate-commit-msg.mjs`) + `.github/workflows/pr-hygiene.yml` (enforcing Conventional Commit PR titles, commit-range validation, PR-body `Context:` preservation, and Pre-1.0 `"version"` / `CHANGELOG.md` protection, with spoof-proof `release-please` and `dependabot[bot]` handling).
  - **Files:** `.github/CODEOWNERS`, `scripts/validate-pr-hygiene.mjs`, `.github/workflows/pr-hygiene.yml`, `tests/workflows/pr-hygiene-workflow.test.ts`, `tests/governance/pr-hygiene-validator.test.ts`, `tests/governance/dependabot-and-codeowners.test.ts`
  - **Steps:**
    1. Add `.github/CODEOWNERS` assigning review ownership (`* @tommardev`).
    2. Add `scripts/validate-pr-hygiene.mjs` and `.github/workflows/pr-hygiene.yml` (pinned to 40-char commit SHAs, `permissions: { contents: read, pull-requests: read }`, `timeout-minutes: 5`, `if: always()` `$GITHUB_STEP_SUMMARY`) enforcing Conventional Commit prefixes (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`, `perf`, `style`) and Layer-3 PR hygiene matching `AGENTS.md`.
  - **Verify:** Offline unit, CLI (`os.tmpdir()`), and workflow YAML contract tests pass; non-conventional PR titles, `--no-verify` commits, missing `Context:`, and manual version/changelog edits fail the check.

- [x] **5.4 Enforce Branch Protection / Ruleset on `main`**
  - **Status:** Repository is `PUBLIC` and the `Protect main` Ruleset (`28117663`) is active with Repository Admin bypass (`actor_id: 5`), PR review (`1` approval, dismiss stale reviews, conversation resolution), up-to-date required checks (`7`: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`, `PR Hygiene`, `gitleaks`), and blocked force-push/deletion (`audit` and `smoke` remain informational).
  - **Steps:**
    1. Once the repository becomes public or is upgraded to GitHub Pro, create a Ruleset on `main`.
    2. Require: PR before merging (`>= 1` approval), up-to-date branch, conversation resolution, no force-push, and passing status checks (`lint`, `typecheck`, `test`, `build`, `audit`, `smoke` if added).
  - **Verify:** `gh api repos/tommardev/eshop-trust-checker/branches/main` shows `"protected": true` (or ruleset active).

---

## Phase 6: Future UI, Accessibility & Coverage Checks (After Issues #4–#9)

Add these once UI components (`#7`, `#8`), `/api/check` (`#6`), and test suite (`#9`) are implemented.

- [ ] **6.1 Add API route integration & rate-limit tests**
  - **Files:** `src/app/api/check/__tests__/route.test.ts` (or `src/__tests__/`)
  - **Steps:** Verify `400` on invalid/SSRF URLs, `429` on rate-limit bursts (Issue `#6`), and `200` with mocked `AuditEngine`.
  - **Verify:** Included in `npm test` and green in CI.

- [ ] **6.2 Add Playwright + axe-core / Lighthouse CI accessibility check**
  - **Why:** `docs/agents/ui-ux.md` sets WCAG 2.2 AA as a non-negotiable floor (semantic HTML, 4.5:1 contrast, keyboard focus rings, `prefers-reduced-motion`).
  - **Files:** `.github/workflows/ui-quality.yml`
  - **Steps:** Run automated Playwright/axe-core or Lighthouse CI against the Phase 3 Preview URL (or local `npm run start` in CI) on UI-touching PRs, using SHA-pinned actions, `persist-credentials: false`, minimal `permissions: { contents: read }`, and `timeout-minutes: 15`.
  - **Verify:** Zero critical/serious axe-core WCAG 2.2 AA violations.

- [ ] **6.3 Add test coverage reporting**
  - **Files:** `package.json`, `.github/workflows/ci.yml`
  - **Steps:** Add `"test:coverage"` script (using `node --test --experimental-test-coverage` or chosen test runner) and publish summary to `$GITHUB_STEP_SUMMARY`.
  - **Verify:** Coverage summary appears on PR checks without breaking offline execution.

---

## References

- **Repo instructions & helpers:** [`AGENTS.md`](../AGENTS.md), [`docs/agents/stack.md`](agents/stack.md), [`docs/agents/testing.md`](agents/testing.md), [`docs/agents/security.md`](agents/security.md), [`docs/agents/ui-ux.md`](agents/ui-ux.md)
- **Live repo & hosting config inventory:** [`docs/REPO_AND_HOSTING_CONFIG.md`](REPO_AND_HOSTING_CONFIG.md)
- **Automation & single-PR rules:** [`docs/AUTOMATION_WORKFLOW.md`](AUTOMATION_WORKFLOW.md)
- **Runtime & config files:** [`package.json`](../package.json), [`tsconfig.json`](../tsconfig.json), [`.eslintrc.json`](../.eslintrc.json), [`src/lib/ssl-checker.ts`](../src/lib/ssl-checker.ts), [`src/lib/security.ts`](../src/lib/security.ts), [`src/app/api/check/route.ts`](../src/app/api/check/route.ts), [`src/app/api/sync-blacklist/route.ts`](../src/app/api/sync-blacklist/route.ts)

---

## Iteration Log

| Date | Task ID | Branch / PR | Result / Notes |
| :--- | :--- | :--- | :--- |
| _YYYY-MM-DD_ | _e.g. 1.1_ | _branch or PR #_ | _Summary of verification and remaining notes_ |
| 2026-11-19 | 1.1–1.4 | `feat/issue-13-ci-prep` (Issue #13) | Aligned `engines.node` (`>=22.18.0`), multi-file `npm test` globs (`src/**/*.test.ts` / `src/**/*.spec.ts`), validation docs (`README.md`, `stack.md`, `testing.md`), and offline mock checks; verified on Node `v24.20.0` (`npm test`: 100/100 pass, `tsc`, `lint`, `build`). |
| 2026-11-23 | 3.3 | Manual / Vercel | Connected Vercel GitHub App (`https://eshop-trust-checker.vercel.app`) with automatic PR previews; recorded in `docs/agents/stack.md` and commented on Issue #15. |
| 2026-11-25 | 2.1–2.5 | `feat/issue-14-core-ci-workflow` (Issue #14) | Added `.github/workflows/ci.yml` with 40-char SHA-pinned `node24` actions, parallel `lint`/`typecheck`/`test`/`build` jobs, `.next/cache`, `$GITHUB_STEP_SUMMARY`, and offline `ci-workflow.test.ts`; Task `2.6` pending live PR check run. |
| 2026-11-25 | 2.6, 4.4, 5.4 | `feat/issue-32-codeql-security-ruleset` (Issue #32) | Verified Core CI checks (`lint`, `typecheck`, `test`, `build`) green on PR `#38`; added hardened `.github/workflows/codeql.yml` (`javascript-typescript`, `security-extended`) with offline `codeql-workflow.test.ts` and live `CI`/`CodeQL` README badges; enabled Secret Scanning, Push Protection, Private Vulnerability Reporting, and active `Protect main` Ruleset (Repository Admin bypass `actor_id: 5`). |
| 2026-11-26 | 3.1, 3.2, 3.4 | `feat/issue-15-preview-runtime-sync-guard-and-smoke-check` (Issue #15) | Locked `/api/check` and `/api/sync-blacklist` to `runtime = 'nodejs'`, added fail-closed `SYNC_BLACKLIST_SECRET` auth guard (`SyncBlacklistAuth`, `.env.example`), created hardened `.github/workflows/preview-smoke.yml` with dual `repository_dispatch` (`vercel.deployment.success`) + `deployment_status` trigger support, project-scoped Vercel bypass guard, and `commit-status` / Markdown summary hardening; verified with offline auth/smoke unit tests plus local `next start` probe. |
| 2026-12-04 | 4.1, 5.2, 5.3 | `feat/issue-16-dependabot-pr-template-codeowners-and-pr-hygiene` (Issue #16) | Added `.github/dependabot.yml` (weekly grouped `npm` + `github-actions` `minor`/`patch` updates with `chore` + `scope` prefixes and Next 15 / React 18 / ESLint 8 major-version ignores), `.github/CODEOWNERS` (`* @tommardev`), evidence-first `## Context (AI Layer & Docs)` + `## AI Assistance Disclosure` PR template & Sidecar 2 alignment, zero-dependency Layer-3 `scripts/validate-pr-hygiene.mjs` + Draft-PR-compatible `.github/workflows/pr-hygiene.yml`, and offline workflow/validator/governance tests. |
| 2026-12-15 | 1.1, 2.1, 4.1 | PR #69 (Issue #68) | Hardened `.github/dependabot.yml` (`03:00 UTC` Monday schedule, `npm`/`github-actions` `cooldown` windows, global `npm` `version-update:semver-major` ignore, `@types/node` `>= 25.0.0` guard) and unified Node `24.x` LTS (`engines.node: "24.x"`, `@types/node` `^24.19.5`); replaced hardcoded `actions/setup-node` SHA test assertion in `preview-smoke-workflow.test.ts` with a 40-char SHA + SemVer regex. |
| 2026-12-16 | 5.4 | Issue #76 | Promoted `PR Hygiene` to the 6th required status check on `Protect main` Ruleset `28117663` (`docs/REPO_AND_HOSTING_CONFIG.md`, `tests/workflows/pr-hygiene-workflow.test.ts`), and synced Antigravity `2.41.1` 6-element automation templates, flexible `Preamble & Operating Rules`, and Pointer-to-SSOT prompts/docs. |
| 2026-12-21 | 4.2, 4.3 | `feat/issue-17-security-gitleaks-and-npm-audit-workflow` (Issue #17) | Added hardened `.github/workflows/security.yml` (`Security`) with parallel `gitleaks` (`gitleaks/gitleaks-action@v3.0.0`, `fetch-depth: 0`, read-only `contents: read` + `pull-requests: read`, `GITLEAKS_ENABLE_COMMENTS: 'false'`, no `GITLEAKS_LICENSE`) and `audit` (`npm ci --ignore-scripts`, `npm audit --audit-level=high`, `contents: read`) jobs, `if: always()` `$GITHUB_STEP_SUMMARY` tables, offline `tests/workflows/security-workflow.test.ts`, live `Security` badge in `README.md`, and `docs/REPO_AND_HOSTING_CONFIG.md` sync. |
| 2026-12-21 | 5.4 | `chore/issue-90-docs-ssot-and-gitleaks-promotion` (Issue #90) | Removed hardcoded patch versions in `AGENTS.md`, `docs/agents/stack.md`, and `README.md` (`package.json` SSOT); added `.gitleaksignore` for 3 verified historical dummy test-fixture fingerprints in `f1ef998`; promoted `gitleaks` to the 7th required status check on `Protect main` Ruleset `28117663` (keeping `audit` informational) and synced docs + workflow contract tests. |
| 2026-12-21 | 4.4, 5.4 | `fix/issue-92-codeql-alert-remediation-config-ruleset-and-triage` (Issue #92) | Remediated baseline CodeQL Alert `#1` (`js/polynomial-redos` linear-time dot trimming in `src/lib/vvtat-checker.ts`) and hardened Alert `#3` (`js/request-forgery` manual SSRF-validated redirects with `MAX_REDIRECTS = 5`, body cancellation, and shared `AbortController` in `src/lib/security.ts`); added `.github/codeql/codeql-config.yml` test-path exclusions (Alerts `#5`–`#7`) wired into `.github/workflows/codeql.yml`; added weekly least-privilege `scripts/triage-codeql-alerts.mjs` + `.github/workflows/codeql-alert-triage.yml` (`8` active workflows) with offline unit & contract tests; documented Alert `#2` (`won't fix` TLS inspection rationale) and Ruleset `28117663` native `code_scanning` merge gate (`CodeQL`, `errors`, `high_or_higher`) in `docs/REPO_AND_HOSTING_CONFIG.md` and PR Manual Owner Actions. |

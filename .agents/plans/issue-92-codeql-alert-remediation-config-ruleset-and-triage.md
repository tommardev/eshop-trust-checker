# Feature: Remediate Baseline CodeQL Alerts, Add CodeQL Config, Ruleset Gate, and Weekly Alert Triage (Issue #92)

The following plan is designed for autonomous one-pass execution against GitHub Issue `#92` (`security: remediate baseline CodeQL alerts, add config, ruleset gate, and weekly alert triage`). Validate all referenced paths, patterns, and tests before editing, and execute each task strictly in order from top to bottom.

**Pay special attention to:**
- **Zero new npm dependencies:** `scripts/triage-codeql-alerts.mjs` must use Node `24.x` built-ins only (`node:crypto`, `node:fs`, `node:path`, `node:url`, global `fetch`, `AbortController`).
- **100% offline deterministic tests:** Every unit and contract test must mock `fetch`, `Security.validateHostname`, and filesystem temp dirs per `docs/agents/testing.md` so `npm test` makes zero live network, DNS, or GitHub API calls.
- **Fail-closed label hygiene:** Neither `scripts/triage-codeql-alerts.mjs` nor any workflow may call `POST /repos/{owner}/{repo}/labels` or `gh label create`. Always verify label existence via `GET /repos/{owner}/{repo}/labels` before `POST /repos/{owner}/{repo}/issues`, and never send `labels` in `PATCH /repos/{owner}/{repo}/issues/{number}` so active autonomous lifecycle labels (`planning-in-progress`, `plan-ready`, `in-progress`, `implemented`, `review-in-progress`, `automation-failed`) are preserved untouched.
- **Preserve existing `codeql.yml` and `docs/REPO_AND_HOSTING_CONFIG.md` contract invariants:** Keep `queries: security-extended`, single `analyze` job, 40-char SHA-pinned actions with `# vX.Y.Z`, minimal `permissions`, `Required Status Checks (`7`)` in Section 2 (native `code_scanning` is a separate Ruleset rule, not an 8th status check), and update Section 5 + `tests/workflows/security-workflow.test.ts` from `7` to `8` active workflows.
- **Pre-1.0 versioning freeze:** Never manually edit `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Live GitHub governance actions belong in Tier 2 (`Manual Owner Actions`):** Do not attempt live `gh api` mutations on Code Scanning Alert `#2` or `Protect main` Ruleset `28117663` from the autonomous implementer worktree; carry them verbatim into the PR's `## Manual Owner Actions` section.
- **Recommended branch & PR naming:** Branch `fix/issue-92-codeql-alert-remediation-config-ruleset-and-triage`; PR title `fix(security): remediate baseline CodeQL alerts and add triage workflow` (no `(#92)` in title; include `Closes #92` in body).

---

## Feature Description

Remediate the baseline GitHub Code Scanning (`CodeQL`) findings on `main`, eliminate test-file false positives via a dedicated `.github/codeql/codeql-config.yml`, introduce a weekly least-privilege CodeQL alert triage script (`scripts/triage-codeql-alerts.mjs`) and GitHub Actions workflow (`.github/workflows/codeql-alert-triage.yml`) that maintains at most one rolling triage issue on `main`, document native Code Scanning merge protection on the `Protect main` ruleset (`28117663`), and lock all invariants with 100% offline unit and workflow/governance contract tests.

## User Story

As a repository maintainer and security-conscious consumer of `eshop-trust-checker`
I want baseline CodeQL vulnerabilities remediated, test false positives filtered out, native Code Scanning merge protection enforced on `main`, and new `main` CodeQL alerts automatically triaged into a single rolling issue
So that real SSRF/ReDoS risks are fixed at the source, PRs cannot silently introduce high/critical security alerts, and newly discovered rule findings enter the autonomous planning backlog without alert fatigue.

## Problem Statement

1. **Alert `#1` (`js/polynomial-redos`):** `src/lib/vvtat-checker.ts:49` uses `cleaned.replace(/\.+$/, '')` to strip trailing dots from untrusted user URLs/domains, which CodeQL flags for quadratic backtracking on crafted dot-heavy inputs.
2. **Alert `#3` (`js/request-forgery`):** `src/lib/security.ts:198` (`Security.safeFetchText`) validates only the initial hostname before calling `fetch()` with default `redirect: 'follow'`. A malicious public host can redirect (`301`/`302`/`303`/`307`/`308`) to `127.0.0.1`, `169.254.169.254`, private RFC 1918 IPs, or disallowed schemes (`file:`, `ftp:`), bypassing `validateHostname()`.
3. **Alerts `#5`, `#6`, `#7` (test noise):** `.github/workflows/codeql.yml` scans `tests/` and `src/**/__tests__/` test fixtures without a `paths-ignore` config file, generating false-positive findings on test fixtures.
4. **Alert `#2` (`js/disabling-certificate-validation`):** `src/lib/ssl-checker.ts:517` intentionally sets `rejectUnauthorized: false` so `SslChecker` can inspect and report expired/self-signed peer certificates instead of crashing on TLS handshake errors (`socket.authorized` is explicitly checked and penalized in `evaluateCertificate()`). It requires an explicit `won't fix` dismissal with security rationale.
5. **No merge-blocking Code Scanning rule or ongoing `main` alert triage:** `Protect main` (`28117663`) checks that the `Analyze (javascript-typescript)` workflow completes, but does not enforce native Code Scanning severity thresholds (`alerts_threshold: errors`, `security_alerts_threshold: high_or_higher`), and new weekly CodeQL query-pack findings on `main` do not automatically open a tracking issue.

## Solution Statement

1. Replace the regex trailing-dot strip in `VvtatChecker.normalizeDomain()` with an $O(n)$ backwards index loop (`charCodeAt === 46` + single `slice()`).
2. Harden `Security.safeFetchText()` with `MAX_REDIRECTS = 5`, `redirect: 'manual'`, per-hop scheme (`http:`/`https:`) + `validateHostname()` SSRF re-validation, redirect response body cancellation (`response.body?.cancel()`), and a single shared `AbortController` timeout across all redirect hops.
3. Add `.github/codeql/codeql-config.yml` ignoring test directories/files (`tests`, `**/__tests__`, `**/*.test.ts`, `**/*.spec.ts`, `**/*.test.js`, `**/*.spec.js`) and wire `config-file: ./.github/codeql/codeql-config.yml` into `.github/workflows/codeql.yml` alongside `queries: security-extended`.
4. Add zero-dependency `scripts/triage-codeql-alerts.mjs` and `.github/workflows/codeql-alert-triage.yml` (`schedule: '53 4 * * 1'`, `workflow_dispatch`) to query open `CodeQL` alerts on `main`, maintain at most one rolling issue (`<!-- codeql-alert-triage -->`) using SHA-256 alert fingerprinting, fail-closed label verification, in-place body updates that never overwrite lifecycle labels, auto-close on `0` alerts, and an `if: always()` `$GITHUB_STEP_SUMMARY`.
5. Cover all changes with offline unit tests (`src/lib/__tests__/checkers.test.ts`, `tests/governance/codeql-alert-triage.test.ts`) and workflow contract tests (`tests/workflows/codeql-workflow.test.ts`, `tests/workflows/security-workflow.test.ts`, `tests/workflows/codeql-alert-triage-workflow.test.ts`), update `docs/REPO_AND_HOSTING_CONFIG.md` and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and document exact manual owner commands for dismissing Alert `#2` and enabling the `code_scanning` rule on Ruleset `28117663`.

## Out of Scope / Non-Goals

- **Not included:** Enabling GitHub Copilot Autofix (explicitly skipped by maintainer).
- **Not included:** Modifying local Antigravity automation templates or runbooks (`.agents/automations/**`). No `sync-automations.ps1` owner step is needed.
- **Not changing:** `AuditEngine` scoring thresholds, `SslChecker` TLS inspection logic (`src/lib/ssl-checker.ts`), or public `/api/check` response schemas.
- **Not changing:** `package.json` dependencies or version files (`package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`).
- **Not changing:** The 7 existing Required Status Checks in `Protect main` (`lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`, `PR Hygiene`, `gitleaks`).

## Feature Metadata

- **Feature Type:** Bug Fix / Security Enhancement / CI Governance Automation
- **Estimated Complexity:** Medium
- **Primary Systems Affected:** `src/lib/vvtat-checker.ts`, `src/lib/security.ts`, `.github/codeql/codeql-config.yml`, `.github/workflows/codeql.yml`, `.github/workflows/codeql-alert-triage.yml`, `scripts/triage-codeql-alerts.mjs`, `src/lib/__tests__/checkers.test.ts`, `tests/workflows/*`, `tests/governance/*`, `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`
- **Dependencies:** None (zero external npm packages; Node `24.x` built-ins only)

## Related Work

- **Implements:** GitHub Issue `#92` (`security: remediate baseline CodeQL alerts, add config, ruleset gate, and weekly alert triage`)
- **Back-references:**
  - `.agents/plans/issue-32-codeql-security-ruleset.md` — Created `.github/workflows/codeql.yml`, `tests/workflows/codeql-workflow.test.ts`, and `Protect main` Ruleset `28117663`.
  - `.agents/plans/issue-17-security-gitleaks-and-npm-audit-workflow.md` — Established `tests/workflows/security-workflow.test.ts` and `docs/REPO_AND_HOSTING_CONFIG.md` Section 2/5 assertions.
  - `.agents/plans/issue-43-extract-workflow-yaml-helpers-and-tests-dir.md` — Established `tests/helpers/workflow-yaml.ts` and the `tests/workflows/` + `tests/governance/` split.
  - `.agents/plans/issue-49-local-sloc-agentic-metrics-workflow-and-badges.md` — Established zero-dependency `scripts/*.mjs` ESM structure, JSDoc typing, `isDirectExecution()`, and `tests/governance/*.test.ts` testing conventions.
- **Forward-references:** (none yet)

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ BEFORE IMPLEMENTING)

- `src/lib/vvtat-checker.ts` (lines 12-52) — Contains `VvtatChecker.normalizeDomain()` and line 49 (`cleaned.replace(/\.+$/, '')`) flagged by CodeQL Alert `#1` (`js/polynomial-redos`).
- `src/lib/security.ts` (lines 5-8, 128-260) — Contains `Security.MAX_PAYLOAD_BYTES`, `Security.DEFAULT_TIMEOUT_MS`, `Security.validateHostname()`, and `Security.safeFetchText()` flagged by CodeQL Alert `#3` (`js/request-forgery`).
- `src/lib/ssl-checker.ts` (lines 510-534) — Context for Alert `#2` (`rejectUnauthorized: false` at line 517, explicitly paired with `socket.authorized` inspection in `evaluateCertificate()`). Do not modify; reference only in dismissal rationale.
- `src/lib/scraper.ts` (lines 32-45) and `src/lib/vvtat-checker.ts` (lines 90-100) — Callers of `Security.safeFetchText()`; confirm `{ ok, status, text }` return contract remains 100% compatible.
- `src/lib/__tests__/checkers.test.ts` (lines 88-109, 435-501, 960-1080) — Existing `VvtatChecker.normalizeDomain`, `Security` SSRF, and `t.mock.method(globalThis, 'fetch', ...)` + `t.mock.timers` offline testing patterns.
- `.github/workflows/codeql.yml` (lines 1-80) — Existing CodeQL workflow (`init` at lines 46-53, `Summarize run` at lines 60-80).
- `tests/helpers/workflow-yaml.ts` (lines 1-338) — Shared YAML/workflow assertion helpers (`SHA_PINNED_USES_REGEX`, `extractIndentedBlock`, `extractJobs`, `extractJobSteps`, `extractUsesLines`, `extractRunBlocks`, `readRepoText`, `resolveRepoPath`, `splitLines`).
- `tests/workflows/codeql-workflow.test.ts` (lines 1-334) — Existing CodeQL workflow contract tests (especially `initWith` checks at lines 262-276 and summary checks at lines 287-333).
- `tests/workflows/security-workflow.test.ts` (lines 395-455) — Contains `Required Status Checks (\`7\`)` assertion (line 412) and `Only the 7 active workflows` assertion (line 429) that MUST be updated to `8` when adding `.github/workflows/codeql-alert-triage.yml`.
- `tests/workflows/pr-hygiene-workflow.test.ts` (lines 235-245) — Also asserts `Required Status Checks (\`7\`)` in `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (must remain `7`).
- `scripts/validate-pr-hygiene.mjs` (lines 1-80, 490-510, 700-824) — Canonical zero-dependency `.mjs` script pattern: JSDoc types, `escapeMarkdownInline`, `runCli(argv, env)`, and Windows/POSIX `isDirectExecution()` guard.
- `tests/governance/pr-hygiene-validator.test.ts` — Canonical offline governance script test pattern importing directly from `../../scripts/*.mjs` plus `spawnSync(process.execPath, ...)` CLI tests.
- `docs/REPO_AND_HOSTING_CONFIG.md` (lines 26-40, 66, 70-84) — Live ruleset inventory (Section 2), `GITHUB_TOKEN` scope (Section 4), and Active Workflows Inventory (Section 5).
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (lines 183-188, 218-224, 258-272) — Roadmap Phase 4/5 notes and Iteration Log table.
- `tsconfig.json` (lines 1-29) — Uses `"allowJs": true` and `"strict": true`; JSDoc annotations in `scripts/triage-codeql-alerts.mjs` must typecheck cleanly when imported by `tests/governance/codeql-alert-triage.test.ts`.

### New Files to Create

- `.github/codeql/codeql-config.yml` — CodeQL custom configuration excluding test directories and test files (`paths-ignore`).
- `scripts/triage-codeql-alerts.mjs` — Zero-dependency ESM script for weekly GitHub CodeQL alert triage (`main` branch).
- `.github/workflows/codeql-alert-triage.yml` — Least-privilege scheduled + `workflow_dispatch` GitHub Actions workflow invoking `scripts/triage-codeql-alerts.mjs`.
- `tests/workflows/codeql-alert-triage-workflow.test.ts` — Offline workflow contract test verifying hardening invariants and `docs/REPO_AND_HOSTING_CONFIG.md` sync.
- `tests/governance/codeql-alert-triage.test.ts` — Offline unit and CLI tests for `scripts/triage-codeql-alerts.mjs`.

### Relevant Documentation (READ BEFORE IMPLEMENTING)

- `docs/agents/testing.md` — Offline unit-test mocking rules, `tests/` explicit `.ts`/`.mjs` relative import requirement, and the 4 standard validation commands.
- `docs/agents/security.md` — SSRF boundary rules, strict HTTP timeouts, 40-char SHA-pinned GitHub Actions, `persist-credentials: false`, least-privilege `permissions`, and job `timeout-minutes`.
- `docs/agents/conventions.md` — Static helper class conventions, `$GITHUB_STEP_SUMMARY` `if: always()` + `env:` pattern, and Pre-1.0 SemVer freeze.
- `docs/agents/planning.md` — Label catalog (never create labels), 2-tier verification split, and PR body contract (`.github/PULL_REQUEST_TEMPLATE.md`).
- [GitHub Docs: Custom configuration files for CodeQL (`paths-ignore`)](https://docs.github.com/en/code-security/reference/code-scanning/workflow-configuration-options#specifying-directories-to-scan) — Quotes required around glob patterns containing `*`; `**` only at start/end or surrounded by `/`; `config-file` in `github/codeql-action/init` composes with `queries: security-extended` when the config file does not override `queries`.
- [GitHub Docs: REST API — List code scanning alerts for a repository](https://docs.github.com/en/rest/code-scanning/code-scanning#list-code-scanning-alerts-for-a-repository) — `GET /repos/{owner}/{repo}/code-scanning/alerts?state=open&tool_name=CodeQL&ref=refs/heads/main&per_page=100` (`security-events: read`).
- [GitHub Docs: REST API — Update a repository ruleset (`code_scanning` rule)](https://docs.github.com/en/rest/repos/rules#update-a-repository-ruleset) — `type: "code_scanning"` with `parameters.code_scanning_tools: [{ tool: "CodeQL", alerts_threshold: "errors", security_alerts_threshold: "high_or_higher" }]`.

### Patterns to Follow

**Exact Verified 40-char SHA-Pinned Actions Already in This Repo:**
```yaml
actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
github/codeql-action/init@819595899d1cfe1cc8699600736abce75d59edb3 # v4.39.6
github/codeql-action/analyze@819595899d1cfe1cc8699600736abce75d59edb3 # v4.39.6
```

**Windows + POSIX `isDirectExecution()` Pattern (from `scripts/validate-pr-hygiene.mjs:795-824`):**
```javascript
function isDirectExecution() {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  const resolveCanonical = (target) => {
    try {
      return realpathSync(target);
    } catch {
      return path.resolve(target);
    }
  };
  const entryPath = resolveCanonical(argv1);
  const modulePath = resolveCanonical(fileURLToPath(import.meta.url));
  if (process.platform === 'win32') {
    return entryPath.toLowerCase() === modulePath.toLowerCase();
  }
  return entryPath === modulePath;
}
```

**Workflow `$GITHUB_STEP_SUMMARY` Pattern (from `.github/workflows/codeql.yml:60-80`):**
- Always `if: always()`.
- Pass every `${{ ... }}` expression via `env:`. Never interpolate `${{` inside `run:`.
- Write Markdown with `| tee -a "$GITHUB_STEP_SUMMARY"`.

**Native `node --test` Imports Under `tests/`:**
- Always include explicit `.ts` / `.mjs` extensions on relative imports (`../helpers/workflow-yaml.ts`, `../../scripts/triage-codeql-alerts.mjs`). Never use `@/*`.

---

## IMPLEMENTATION PLAN

### Phase 1: Application Security Remediation (Alerts `#1` & `#3`) & Offline Unit Tests

**Tasks:**
1. Replace polynomial-ReDoS regex in `VvtatChecker.normalizeDomain()` (`src/lib/vvtat-checker.ts`) with a linear-time trailing-dot trimmer.
2. Harden `Security.safeFetchText()` (`src/lib/security.ts`) with manual redirect handling (`MAX_REDIRECTS = 5`), per-hop scheme + `validateHostname()` SSRF validation, redirect body cancellation, and single shared `AbortController` timeout.
3. Add offline unit tests for both fixes in `src/lib/__tests__/checkers.test.ts`.

### Phase 2: CodeQL Configuration & Workflow Integration (Alerts `#5`, `#6`, `#7`)

**Independent of:** Phase 1 (can be verified in parallel conceptually, executed sequentially here).

**Tasks:**
1. Create `.github/codeql/codeql-config.yml` with `paths-ignore` for test directories and files.
2. Wire `config-file: ./.github/codeql/codeql-config.yml` into `.github/workflows/codeql.yml` while keeping `queries: security-extended` and all hardening invariants intact.
3. Extend `tests/workflows/codeql-workflow.test.ts` to validate `.github/codeql/codeql-config.yml` and the `config-file` wiring.

### Phase 3: Weekly CodeQL Alert Triage Script & Workflow (Option A)

**Independent of:** Phase 1 & Phase 2.

**Tasks:**
1. Create zero-dependency `scripts/triage-codeql-alerts.mjs` with full JSDoc types, strict `AbortController` timeouts, pagination, deterministic SHA-256 fingerprinting, fail-closed label verification, lifecycle-label-safe in-place body updates, auto-close on 0 alerts, `--dry-run`, and Markdown summary generation.
2. Create `.github/workflows/codeql-alert-triage.yml` (`schedule: '53 4 * * 1'`, `workflow_dispatch`, least-privilege permissions, SHA-pinned actions, `if: always()` `$GITHUB_STEP_SUMMARY`).
3. Create offline tests in `tests/governance/codeql-alert-triage.test.ts` and `tests/workflows/codeql-alert-triage-workflow.test.ts`.

### Phase 4: Documentation Sync, Contract Alignment & Full Validation

**Depends on:** Phases 1–3.

**Tasks:**
1. Update `docs/REPO_AND_HOSTING_CONFIG.md` (Section 2 Code Scanning merge protection row, Section 4 `GITHUB_TOKEN` scope, Section 5 `8 active workflows` + `codeql.yml` note + `codeql-alert-triage.yml` row).
2. Update `tests/workflows/security-workflow.test.ts` line 429 (`7` -> `8` active workflows).
3. Update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Iteration Log with Issue `#92`.
4. Run all 4 standard validation commands (`tsc`, `lint`, `test`, `build`) plus offline CLI smoke checks.

---

## STEP-BY-STEP TASKS

Execute every task in order, top to bottom.

### 1. UPDATE `src/lib/vvtat-checker.ts`

- **IMPLEMENT**: Replace line 49 (`cleaned = cleaned.replace(/\.+$/, '');`) inside `VvtatChecker.normalizeDomain()` with an $O(n)$ backwards scan:
  ```ts
  // Pašaliname galinius taškus (pvz. pigu.lt. -> pigu.lt) tiesiniu laiku (be ReDoS)
  let end = cleaned.length;
  while (end > 0 && cleaned.charCodeAt(end - 1) === 46 /* '.' */) {
    end -= 1;
  }
  if (end < cleaned.length) {
    cleaned = cleaned.slice(0, end);
  }
  ```
- **PATTERN**: `src/lib/vvtat-checker.ts:12-52` (keep all other normalization steps, Lithuanian comments, and return semantics unchanged).
- **IMPORTS**: No import changes.
- **GOTCHA**: Preserve empty-string handling when input consists solely of dots (e.g., `'....'` -> `''`, `end` reaches `0`, `cleaned.slice(0, 0)` returns `''`). Do not introduce any replacement regex with unbounded quantifiers (`+` or `*`).
- **VALIDATE**: `node --test src/lib/__tests__/checkers.test.ts`
- **SATISFIES**: AC #1

### 2. UPDATE `src/lib/security.ts`

- **IMPLEMENT**:
  1. Add `public static readonly MAX_REDIRECTS = 5;` next to `MAX_PAYLOAD_BYTES` and `DEFAULT_TIMEOUT_MS` (lines 6-7).
  2. Add a private static helper `private static readonly REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);` (or helper method).
  3. Refactor `Security.safeFetchText(urlStr, options)` (lines 171-259) to:
     - Parse initial `urlStr` via `new URL(urlStr)` (invalid URL -> `{ ok: false, status: 400, text: '' }`).
     - Validate initial protocol (`http:` or `https:` -> else `{ ok: false, status: 400, text: '' }`).
     - Create **one** `const controller = new AbortController();` and **one** `const timer = setTimeout(() => controller.abort(), timeoutMs);` shared across all redirect hops, cleaned up in `finally { clearTimeout(timer); }`.
     - Loop `for (let redirectCount = 0; ; redirectCount += 1)`:
       - Re-verify `currentUrl.protocol === 'http:' || currentUrl.protocol === 'https:'` (else `{ ok: false, status: 400, text: '' }`).
       - If `controller.signal.aborted`, return `{ ok: false, status: 504, text: '' }`.
       - Validate `const hostCheck = await this.validateHostname(currentUrl.hostname);`. If `!hostCheck.safe`, return `{ ok: false, status: 403, text: hostCheck.reason || 'SSRF apsauga' }`.
       - Check `if (controller.signal.aborted)` again right after `await this.validateHostname(...)` (return `{ ok: false, status: 504, text: '' }`).
       - Issue `fetch(currentUrl.toString(), { headers: { ... }, redirect: 'manual', signal: controller.signal })`.
       - If `this.REDIRECT_STATUSES.has(response.status)`:
         - Read `const location = response.headers.get('location');`
         - Cancel the redirect response body cleanly (`await response.body?.cancel().catch(() => {});`) so sockets/streams are released before the next hop or early return.
         - If `!location`: return `{ ok: false, status: response.status, text: '' }`.
         - If `redirectCount >= this.MAX_REDIRECTS`: return `{ ok: false, status: 508, text: 'Viršytas maksimalus nukreipimų skaičius.' }`.
         - Resolve `const nextUrl = new URL(location, currentUrl);` inside `try/catch` (malformed `Location` -> `{ ok: false, status: 400, text: '' }`).
         - Immediately check `nextUrl.protocol === 'http:' || nextUrl.protocol === 'https:'` (else `{ ok: false, status: 400, text: '' }`).
         - Set `currentUrl = nextUrl;` and `continue;` (so the next iteration validates `nextUrl.hostname` via `validateHostname()` before calling `fetch`).
       - Otherwise (non-redirect final response):
         - Preserve existing `content-length > maxBytes` check (add `await response.body?.cancel().catch(() => {});` before returning `413`).
         - Preserve existing `!response.body` fallback and streamed `reader` `maxBytes` reading logic unchanged.
- **PATTERN**: `src/lib/security.ts:171-259`, `src/lib/whois-checker.ts:264-284` (`AbortController` timeout cleanup).
- **IMPORTS**: No new imports required.
- **GOTCHA**:
  - Do NOT follow redirects automatically (`redirect: 'manual'` is mandatory).
  - Always cancel `response.body` on redirect responses (and on `413`) with `.catch(() => {})` because undici/Node fetch keeps sockets open if a response body is neither consumed nor cancelled, and `cancel()` can reject if already disturbed/locked.
  - Keep the initial invalid-URL (`400`), disallowed-scheme (`400`), and SSRF-blocked (`403`) status codes identical to pre-existing behavior (note: returning `403` when `validateHostname()` fails on initial hop or redirect hop without swallowing into `catch -> 504`).
  - Handle `new URL(location, currentUrl)` relative redirects (e.g., `Location: /checkout` or `Location: //169.254.169.254/latest/meta-data/` — protocol-relative `//169.254.169.254/...` resolves to `http(s)://169.254.169.254/...` and MUST be caught by `validateHostname()` on the next loop iteration!).
- **VALIDATE**: `node --test src/lib/__tests__/checkers.test.ts`
- **SATISFIES**: AC #2

### 3. UPDATE `src/lib/__tests__/checkers.test.ts`

- **IMPLEMENT**:
  1. Inside `describe('VvtatChecker.normalizeDomain', ...)` -> `describe('whitespace and edge case handling', ...)` (after line 107), add tests for:
     - Multiple trailing dots (`'pigu.lt....'` -> `'pigu.lt'`) and all-dots (`'....'` -> `''`).
     - Long trailing-dot and adversarial ReDoS inputs (`'pigu.lt' + '.'.repeat(50_000)` -> `'pigu.lt'`, and `'a' + '.'.repeat(50_000) + 'b'` -> `'a' + '.'.repeat(50_000) + 'b'`), asserting both exact output and fast linear execution (e.g., completes well under 100ms).
  2. Add a new `describe('Security.safeFetchText (redirect SSRF hardening)', ...)` suite (after `Security.isSafeInputTarget & Security.validateInputTarget`, around line 502) using `t.mock.method(Security, 'validateHostname', ...)` and `t.mock.method(globalThis, 'fetch', ...)` (zero live network/DNS calls):
     - **Safe multi-hop redirects (relative + public cross-host):** Verify `redirect: 'manual'` is passed on every call, `validateHostname()` is called for each hop, redirect response bodies have `cancel()` called, and the final `200` body is returned.
     - **Redirect to private/loopback/metadata IP SSRF block:** Initial public host returns `302` with `Location: http://169.254.169.254/latest/meta-data/` (and a second case with protocol-relative `//127.0.0.1/admin`); `validateHostname()` rejects the redirect target (`{ safe: false, reason: '...SSRF apsauga...' }`); assert `{ ok: false, status: 403 }`, redirect body cancelled, and `fetch` was only called once (never called for the private IP).
     - **Disallowed redirect schemes:** Initial public host returns `302` with `Location: file:///etc/passwd` (and `ftp://example.lt/a`); assert `{ ok: false, status: 400 }`, redirect body cancelled, and `fetch` was only called once.
     - **Redirect-loop limit (`MAX_REDIRECTS = 5`):**
       - Exactly 5 redirects followed by `200` succeeds (`ok: true`, `status: 200`, 6 `fetch` calls total).
       - 6th redirect (loop) stops with `{ ok: false, status: 508 }`, cancels all 6 redirect bodies, and makes exactly 6 `fetch` calls (`0..5`).
     - **Single shared `AbortController` timeout across hops:** Verify every hop's `init?.signal` is strictly equal (`===`) to the first hop's `AbortSignal`, and use `t.mock.timers.enable({ apis: ['setTimeout'] })` (mirroring lines 1055-1079) to verify that when the single timer fires mid-chain (e.g., on hop 2), `safeFetchText` aborts and returns `{ ok: false, status: 504, text: '' }`.
- **PATTERN**: `src/lib/__tests__/checkers.test.ts:960-1080` (`t.mock.method`, `t.mock.timers`, `t.after(() => t.mock.timers.reset())`).
- **IMPORTS**: Existing imports in `checkers.test.ts` already include `Security`, `VvtatChecker`, `describe`, `it`, `assert`.
- **GOTCHA**: When creating mock redirect `Response` objects with inspectable `body.cancel()`, construct a `ReadableStream` with a `cancel()` callback or mock response object with `body: { cancel: async () => { cancelledCount += 1; } }` so you can assert cancellation deterministically without stream-locking surprises. Always reset `t.mock.timers.reset()` in `t.after(...)`.
- **VALIDATE**: `node --test src/lib/__tests__/checkers.test.ts`
- **SATISFIES**: AC #1, AC #2

### 4. CREATE `.github/codeql/codeql-config.yml`

- **IMPLEMENT**: Create `.github/codeql/codeql-config.yml` with spaces only (no tabs):
  ```yaml
  name: "EShop Trust Checker CodeQL Config"

  paths-ignore:
    - tests
    - "**/__tests__"
    - "**/*.test.ts"
    - "**/*.spec.ts"
    - "**/*.test.js"
    - "**/*.spec.js"
  ```
- **PATTERN**: [GitHub Docs: CodeQL `paths-ignore`](https://docs.github.com/en/code-security/reference/code-scanning/workflow-configuration-options#specifying-directories-to-scan).
- **IMPORTS**: N/A (YAML config).
- **GOTCHA**: Do NOT set `disable-default-queries: true` or `queries:` in `codeql-config.yml` — leaving `queries: security-extended` in `.github/workflows/codeql.yml` preserves the existing `codeql-workflow.test.ts` contract and runs the `security-extended` suite on all non-test source files (`src/` and `scripts/`). Quote every entry containing `*`.
- **VALIDATE**: Verified by `tests/workflows/codeql-workflow.test.ts` in Task 6.
- **SATISFIES**: AC #3

### 5. UPDATE `.github/workflows/codeql.yml`

- **IMPLEMENT**:
  1. In the `Initialize CodeQL` (`id: init`) step (lines 46-53), add `config-file: ./.github/codeql/codeql-config.yml` right after `queries: security-extended`:
     ```yaml
      - name: Initialize CodeQL
        id: init
        uses: github/codeql-action/init@819595899d1cfe1cc8699600736abce75d59edb3 # v4.39.6
        with:
          languages: ${{ matrix.language }}
          build-mode: ${{ matrix.build-mode }}
          queries: security-extended
          config-file: ./.github/codeql/codeql-config.yml
     ```
  2. Optionally add `echo "| Config file | \`./.github/codeql/codeql-config.yml\` |"` to the `Summarize run` table (literal text only, zero `${{` inside `run:`).
- **PATTERN**: `.github/workflows/codeql.yml:46-80`.
- **IMPORTS**: N/A.
- **GOTCHA**: Do NOT change job name (`Analyze (${{ matrix.language }})`), `permissions`, `timeout-minutes: 20`, SHA pins, `queries: security-extended`, or add a second `run:` block — all are strictly asserted by `tests/workflows/codeql-workflow.test.ts`.
- **VALIDATE**: `node --test tests/workflows/codeql-workflow.test.ts`
- **SATISFIES**: AC #3

### 6. UPDATE `tests/workflows/codeql-workflow.test.ts`

- **IMPLEMENT**:
  1. Add `const CODEQL_CONFIG_RELATIVE_PATH = '.github/codeql/codeql-config.yml';` and `CODEQL_CONFIG_PATH = resolveRepoPath(CODEQL_CONFIG_RELATIVE_PATH)`.
  2. Inside the `configures checkout persist-credentials: false, security-extended queries, and language category in order` test (around line 276), assert that `initWith` includes `config-file: ./.github/codeql/codeql-config.yml`.
  3. Add a dedicated `it(...)` test asserting `.github/codeql/codeql-config.yml` exists, contains no tabs, does not set `disable-default-queries`, and includes a `paths-ignore:` block listing all 6 required test exclusions: `tests`, `**/__tests__`, `**/*.test.ts`, `**/*.spec.ts`, `**/*.test.js`, `**/*.spec.js`.
- **PATTERN**: `tests/workflows/codeql-workflow.test.ts:229-285` and `tests/helpers/workflow-yaml.ts` (`extractIndentedBlock`, `readRepoText`, `splitLines`).
- **IMPORTS**: Existing imports in `tests/workflows/codeql-workflow.test.ts`.
- **GOTCHA**: Handle both single-quoted and double-quoted YAML entries in `paths-ignore` assertions (e.g., strip matching outer `'` or `"` quotes after `- `).
- **VALIDATE**: `node --test tests/workflows/codeql-workflow.test.ts`
- **SATISFIES**: AC #3, AC #5

### 7. CREATE `scripts/triage-codeql-alerts.mjs`

- **IMPLEMENT**: Create a zero-dependency ESM module (`scripts/triage-codeql-alerts.mjs`) with complete JSDoc `@typedef` / `@param` / `@returns` annotations (so `tsc` with `allowJs: true` + `strict: true` passes cleanly) exporting:
  - **Constants:**
    - `TRIAGE_MARKER = '<!-- codeql-alert-triage -->'`
    - `FINGERPRINT_PREFIX = '<!-- codeql-triage-fingerprint:'`
    - `FINGERPRINT_REGEX = /<!--\s*codeql-triage-fingerprint:([0-9a-f]{64})\s*-->/`
    - `DEFAULT_BRANCH = 'main'`
    - `DEFAULT_TOOL_NAME = 'CodeQL'`
    - `DEFAULT_TIMEOUT_MS = 10_000`
    - `MAX_TIMEOUT_MS = 30_000`
    - `MAX_PAGES = 10`
    - `GITHUB_API_BASE = 'https://api.github.com'`
    - `ISSUE_TITLE = 'security: remediate open CodeQL alerts on main'`
    - `BASE_LABELS = ['bug', 'ready-for-plan']`
    - `PRIORITY_LABEL = 'priority'`
  - **Validation & Sanitization Helpers:**
    - `validateRepositorySlug(repository)` — validates `/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/`.
    - `validateBranchName(branch)` — validates `/^[A-Za-z0-9._/-]+$/` (no `..`, no whitespace).
    - `redactSecret(text, secret)` — replaces any occurrence of non-empty `secret` with `[REDACTED]`.
    - `escapeMarkdownInline(value)` — escapes `\`, `` ` ``, `*`, `_`, `[`, `]`, `<`, `>`, `|` and normalizes newlines so untrusted alert fields cannot break Markdown tables or inject HTML.
  - **Pure Alert & Fingerprint Helpers:**
    - `normalizeAlert(raw)` — extracts `{ number, ruleId, severity, path, startLine, htmlUrl, description }` using `raw.rule?.security_severity_level || raw.rule?.severity || 'unknown'` normalized lowercase.
    - `sortAlerts(alerts)` — deterministic sort by severity rank (`critical: 0, high: 1, medium: 2, low: 3, error: 4, warning: 5, note: 6, unknown: 7`) then ascending `number`.
    - `hasHighOrCriticalAlerts(alerts)` — returns `true` if any alert has `severity === 'critical' || severity === 'high'`.
    - `computeAlertFingerprint(alerts)` — `createHash('sha256')` over `JSON.stringify` of sorted `{ number, ruleId, severity, path, startLine }`.
    - `extractFingerprint(body)` — matches `FINGERPRINT_REGEX` and returns the 64-char hex digest or `null`.
    - `computeDesiredLabels(alerts, existingRepoLabelNames)` — builds `['bug', 'ready-for-plan']` plus `'priority'` when `hasHighOrCriticalAlerts(alerts)`, then intersects case-insensitively with `existingRepoLabelNames` (returning exact repo casing for verified labels and a `missingLabels` list — fail-closed, never creating labels).
    - `renderTriageIssueBody({ alerts, fingerprint, branch, repository })` — renders an AI-ready issue body containing:
      - `<!-- codeql-alert-triage -->`
      - `<!-- codeql-triage-fingerprint:<fingerprint> -->`
      - `## Goal`, severity count summary, Markdown table of alerts (`Alert`, `Severity`, `Rule`, `Location`), `## Acceptance Criteria`, `## Constraints` (reminding zero new deps, offline tests, no label creation), and `## Out of Scope`.
    - `renderRunSummary({ repository, branch, action, openAlertsCount, highOrCriticalCount, issueNumber, issueUrl, appliedLabels, missingLabels, dryRun, fingerprint })` — renders a concise Markdown table for `$GITHUB_STEP_SUMMARY` and stdout.
  - **GitHub REST API Client Helpers (with strict `AbortController` timeout + pagination):**
    - `parseNextLink(linkHeader)` — extracts `rel="next"` URL and verifies it starts with `${apiBase}/` (prevents following cross-origin `Link` redirects).
    - `githubRequestJson(url, { token, method, body, timeoutMs, fetchImpl })` — wraps `fetchImpl` with `AbortController` + `setTimeout(..., timeoutMs)` (cleared in `finally`), sets `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, `Authorization: Bearer ${token}`, `User-Agent: eshop-trust-checker-codeql-triage`, `redirect: 'manual'`, checks `response.ok`, and redacts `token` in thrown errors.
    - `fetchAllPages(initialUrl, opts)` — paginates via `parseNextLink` up to `MAX_PAGES`.
  - **Core Orchestrator `triageCodeqlAlerts(options)`:**
    - Accepts `{ repository, token, branch = 'main', toolName = 'CodeQL', dryRun = false, timeoutMs = DEFAULT_TIMEOUT_MS, apiBase = GITHUB_API_BASE, fetchImpl = globalThis.fetch }`.
    - Steps:
      1. Validate `repository`, `branch`, and non-empty `token`.
      2. Fetch open CodeQL alerts on `ref=refs/heads/${branch}` (`GET /repos/${owner}/${repo}/code-scanning/alerts?state=open&tool_name=${encodeURIComponent(toolName)}&ref=${encodeURIComponent('refs/heads/' + branch)}&per_page=100`). Normalize and sort alerts; compute `fingerprint`.
      3. Fetch open repo issues (`GET /repos/${owner}/${repo}/issues?state=open&per_page=100`), filter out PRs (`!item.pull_request`), find issues whose `body` contains `TRIAGE_MARKER`, sort ascending by `number`, and select `existingIssue = matching[0] ?? null`.
      4. Branch on `(alerts.length, existingIssue)`:
         - **Case A (`alerts.length === 0 && !existingIssue`):** Return `{ action: 'noop', ... }` (no mutating requests).
         - **Case B (`alerts.length === 0 && existingIssue`):** Unless `dryRun`, post closing comment via `POST /repos/${owner}/${repo}/issues/${existingIssue.number}/comments` and close issue via `PATCH /repos/${owner}/${repo}/issues/${existingIssue.number}` with `{ state: 'closed', state_reason: 'completed' }` (do NOT pass `labels`). Return `{ action: 'closed', ... }`.
         - **Case C (`alerts.length > 0 && !existingIssue`):** Fetch existing repo labels via `GET /repos/${owner}/${repo}/labels?per_page=100`, compute verified `{ appliedLabels, missingLabels }`, render issue body, and unless `dryRun`, call `POST /repos/${owner}/${repo}/issues` with `{ title: ISSUE_TITLE, body, ...(appliedLabels.length > 0 ? { labels: appliedLabels } : {}) }`. Return `{ action: 'created', ... }`.
         - **Case D (`alerts.length > 0 && existingIssue`):** Compare `extractFingerprint(existingIssue.body)` with `fingerprint`.
           - If identical: return `{ action: 'unchanged', ... }` (zero mutating requests).
           - If different: render updated body and, unless `dryRun`, call `PATCH /repos/${owner}/${repo}/issues/${existingIssue.number}` with `{ body }` **only** (never pass `labels` so lifecycle labels are preserved). Return `{ action: 'updated', ... }`.
      5. Always include `summaryMarkdown` in the return object.
  - **CLI Entry `runCli(argv = process.argv.slice(2), env = process.env, deps = {})`:**
    - Supports flags: `--repo <owner/repo>`, `--branch <name>`, `--summary-file <path>`, `--timeout-ms <ms>`, `--dry-run`, `--help`.
    - Reads defaults from `env.GITHUB_REPOSITORY`, `env.GITHUB_TOKEN`, `env.TARGET_BRANCH`, `env.SUMMARY_FILE`, `env.DRY_RUN`.
    - Writes `summaryMarkdown` to `--summary-file` (if provided) and prints to stdout.
    - Returns exit code `0` on success, `1` on error (printing redacted error message to stderr).
  - **Direct Execution Guard:** `if (isDirectExecution()) { runCli().then((code) => { process.exitCode = code; }); }` (note: `runCli` is async!).
- **PATTERN**: `scripts/validate-pr-hygiene.mjs:492-499,701-824` and `scripts/count-sloc.mjs:1373-1466`.
- **IMPORTS**: `node:crypto`, `node:fs`, `node:path`, `node:url`.
- **GOTCHA**:
  - Never call `POST /repos/{owner}/{repo}/labels`. Always query `GET /repos/{owner}/{repo}/labels` before `POST /repos/{owner}/{repo}/issues` so GitHub does not implicitly auto-create missing labels.
  - On `PATCH /repos/{owner}/{repo}/issues/{number}`, send ONLY `{ body }` (update) or `{ state: 'closed', state_reason: 'completed' }` (close) — never include `labels`.
  - When `isDirectExecution()` invokes async `runCli()`, attach `.catch(...)` so an unhandled rejection cannot crash without redacting `GITHUB_TOKEN` or setting non-zero `process.exitCode`.
  - Use `redirect: 'manual'` on outbound GitHub API requests too so token headers can never be forwarded to an unexpected redirect host.
  - Remember `tsconfig.json` has `strict: true` and `allowJs: true` — annotate all parameters and return types cleanly in JSDoc so `tsc` has zero implicit-any errors when `tests/governance/codeql-alert-triage.test.ts` imports the `.mjs` module.
- **VALIDATE**: `node scripts/triage-codeql-alerts.mjs --help`
- **SATISFIES**: AC #4

### 8. CREATE `.github/workflows/codeql-alert-triage.yml`

- **IMPLEMENT**: Create `.github/workflows/codeql-alert-triage.yml` (spaces only, no tabs):
  ```yaml
  # Weekly least-privilege CodeQL alert triage on main (Issue #92).
  # Queries open CodeQL alerts on main and maintains at most one rolling tracking issue.
  name: CodeQL Alert Triage

  on:
    schedule:
      - cron: '53 4 * * 1'
    workflow_dispatch: {}

  permissions: {}

  concurrency:
    group: ${{ github.workflow }}-${{ github.ref }}
    cancel-in-progress: false

  jobs:
    triage:
      name: Triage CodeQL Alerts
      runs-on: ubuntu-latest
      timeout-minutes: 5
      permissions:
        contents: read
        security-events: read
        issues: write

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
            node-version: 24

        - name: Triage open CodeQL alerts
          id: triage
          env:
            GITHUB_TOKEN: ${{ github.token }}
            GITHUB_REPOSITORY: ${{ github.repository }}
            TARGET_BRANCH: main
            SUMMARY_FILE: ${{ runner.temp }}/codeql-triage-summary.md
          run: |
            node scripts/triage-codeql-alerts.mjs --summary-file "$SUMMARY_FILE"

        - name: Summarize run
          if: always()
          env:
            EVENT_NAME: ${{ github.event_name }}
            TRIAGE_OUTCOME: ${{ steps.triage.outcome }}
            SUMMARY_FILE: ${{ runner.temp }}/codeql-triage-summary.md
          run: |
            {
              echo "### CodeQL Alert Triage Summary"
              echo ""
              echo "| Field | Value |"
              echo "| --- | --- |"
              echo "| Trigger | \`${EVENT_NAME}\` |"
              echo "| Triage step | \`${TRIAGE_OUTCOME:-skipped}\` |"
              if [ -f "$SUMMARY_FILE" ]; then
                echo ""
                cat "$SUMMARY_FILE"
              fi
            } | tee -a "$GITHUB_STEP_SUMMARY"
  ```
- **PATTERN**: `.github/workflows/codeql.yml:1-80` and `.github/workflows/security.yml`.
- **IMPORTS**: N/A.
- **GOTCHA**:
  - Top-level `permissions: {}` must be inline empty mapping `{}`.
  - Job-level permissions must be strictly `contents: read`, `security-events: read`, `issues: write` (no `contents: write`, no `write-all`).
  - Zero `${{` inside any `run:` block; pass all expressions via `env:`.
  - Use exact 40-char SHA pins matching the rest of `.github/workflows/`.
- **VALIDATE**: Verified by `tests/workflows/codeql-alert-triage-workflow.test.ts` in Task 9.
- **SATISFIES**: AC #4

### 9. CREATE `tests/workflows/codeql-alert-triage-workflow.test.ts`

- **IMPLEMENT**: Create offline workflow contract test suite using `../helpers/workflow-yaml.ts` asserting:
  1. `.github/workflows/codeql-alert-triage.yml` exists, contains no tabs, names `CodeQL Alert Triage`, triggers on `schedule` cron `'53 4 * * 1'` and `workflow_dispatch`, and never uses `pull_request_target`.
  2. Top-level `permissions: {}`, no `write-all`, no `contents: write`, `concurrency.cancel-in-progress: false`.
  3. Single `triage` job on `ubuntu-latest`, `timeout-minutes: 5`, job-level permissions strictly `['contents: read', 'issues: write', 'security-events: read']`.
  4. All `uses:` lines match `SHA_PINNED_USES_REGEX` (`actions/checkout` with `persist-credentials: false`, `actions/setup-node` with `node-version: 24`).
  5. Triage step invokes `node scripts/triage-codeql-alerts.mjs` and passes `GITHUB_TOKEN`, `GITHUB_REPOSITORY`, `SUMMARY_FILE` via `env:`.
  6. `Summarize run` step sets `if: always()`, passes `${{ ... }}` via `env:`, writes to `$GITHUB_STEP_SUMMARY`, and zero `run:` blocks contain inline `${{`.
  7. `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 documents native Code Scanning merge protection (`CodeQL`, `errors`, `high_or_higher`) and Section 5 lists `.github/workflows/codeql-alert-triage.yml` among `8 active workflows`.
- **PATTERN**: `tests/workflows/codeql-workflow.test.ts:1-334` and `tests/workflows/security-workflow.test.ts:395-455`.
- **IMPORTS**: Explicit `.ts` extension (`../helpers/workflow-yaml.ts`), `node:test`, `node:assert/strict`, `node:fs`.
- **GOTCHA**: Keep relative imports with explicit `.ts` extension so native `node --test` runs cleanly without loaders.
- **VALIDATE**: `node --test tests/workflows/codeql-alert-triage-workflow.test.ts` (will pass once Task 11 updates `docs/REPO_AND_HOSTING_CONFIG.md`).
- **SATISFIES**: AC #4, AC #5

### 10. CREATE `tests/governance/codeql-alert-triage.test.ts`

- **IMPLEMENT**: Create a 100% offline test suite importing from `../../scripts/triage-codeql-alerts.mjs` covering:
  1. **Fingerprint & sorting determinism:** Same alert set in different orders yields identical sorted order and SHA-256 fingerprint; changing an alert line/rule/number changes the fingerprint.
  2. **Create new tracking issue (high/critical alerts present):** Mocks `fetchImpl` returning 2 open alerts (1 `high`, 1 `medium`), `[]` open issues, and repo labels `['bug', 'ready-for-plan', 'priority']`. Asserts:
     - `action === 'created'`, `POST /repos/.../issues` called once with `labels: ['bug', 'ready-for-plan', 'priority']`.
     - Body includes `<!-- codeql-alert-triage -->` and `<!-- codeql-triage-fingerprint:<64-hex> -->`.
     - Zero calls to `POST .../labels`.
  3. **Create new tracking issue (medium/low only + missing label fail-closed):** Mocks repo labels `['bug']` (missing `ready-for-plan`) and 1 `medium` alert. Asserts `priority` is NOT requested, `appliedLabels` is `['bug']` (fail-closed to verified existing labels), `missingLabels` records `['ready-for-plan']`, and zero `POST .../labels` calls occur.
  4. **In-place update on fingerprint change preserves lifecycle labels:** Mocks existing open issue `#99` containing `<!-- codeql-alert-triage -->` with an old fingerprint and active labels `['bug', 'planning-in-progress']`. Asserts `PATCH /repos/.../issues/99` is called with ONLY `{ body }` (`'labels' in patchPayload === false`).
  5. **No-op when fingerprint unchanged:** Mocks existing open issue `#99` whose body already contains the matching current fingerprint. Asserts `action === 'unchanged'` and zero `POST`/`PATCH` calls.
  6. **Auto-close when open alerts drop to `0`:** Mocks `0` open alerts and existing open issue `#99` with `<!-- codeql-alert-triage -->`. Asserts `POST /repos/.../issues/99/comments` and `PATCH /repos/.../issues/99` (`{ state: 'closed', state_reason: 'completed' }`, no `labels`) are called, and `action === 'closed'`.
  7. **No-op when `0` alerts and no existing issue:** Asserts `action === 'noop'` and zero `POST`/`PATCH` calls.
  8. **Pagination via `Link` header + PR filtering:** Mocks 2 pages of open issues (page 1 has a PR with the marker which must be ignored; page 2 has the real issue) and 2 pages of alerts; asserts all pages are merged and cross-origin `Link` headers are rejected.
  9. **Timeout & secret redaction + `--dry-run`:** Verifies `AbortController` timeout aborts slow mock fetch, error messages never leak `GITHUB_TOKEN`, and `dryRun: true` performs zero `POST`/`PATCH` calls while returning `summaryMarkdown`.
  10. **CLI subprocess check (offline):** Uses `spawnSync(process.execPath, [SCRIPT_PATH, '--help'])` (exit `0`) and missing-token invocation (exit `1`, clean error without leaking secrets, zero network calls).
- **PATTERN**: `tests/governance/pr-hygiene-validator.test.ts` and `tests/governance/count-sloc.test.ts`.
- **IMPORTS**: Explicit `.mjs` extension (`../../scripts/triage-codeql-alerts.mjs`), `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, `node:os`, `node:path`.
- **GOTCHA**: Never allow tests to reach `api.github.com`; always pass an explicit `fetchImpl` mock to `triageCodeqlAlerts()` and never pass a real `GITHUB_TOKEN` in CLI tests. Clean up any `mkdtempSync` summary-file temp dirs in `try ... finally`.
- **VALIDATE**: `node --test tests/governance/codeql-alert-triage.test.ts`
- **SATISFIES**: AC #4, AC #5

### 11. UPDATE `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**:
  1. **Section 2 (`## 2. Branch Ruleset (Protect main)`, lines 28-36):**
     - Keep `**Required Status Checks (`7`)**` and `\`gitleaks\`` untouched (asserted by `security-workflow.test.ts` and `pr-hygiene-workflow.test.ts`).
     - Add a new table row right after `**Required Status Checks (`7`)**` (or `**Informational Checks**`):
       `| **Code Scanning Protection** | Enforced (Ruleset \`28117663\`, post-merge owner activation) | Native \`Require code scanning results\` (\`code_scanning\` rule): tool \`CodeQL\`, \`alerts_threshold: errors\`, \`security_alerts_threshold: high_or_higher\` |`
       *(Note: keeps phrasing accurate and verifiable by contract tests; once the owner runs the Tier 2 activation command post-merge, the state matches live GitHub.)*
  2. **Section 4 (`GITHUB_TOKEN` row, line 66):** Add `.github/workflows/codeql-alert-triage.yml` (read CodeQL alerts, maintain at most one rolling triage issue).
  3. **Section 5 (`## 5. Active Workflows Inventory`, lines 70-83):**
     - Line 72: Change `Only the 7 active workflows currently present in \`.github/workflows/\` are listed below:` to `Only the 8 active workflows currently present in \`.github/workflows/\` are listed below:`.
     - Line 77 (`.github/workflows/codeql.yml` row): Mention `.github/codeql/codeql-config.yml` test-path exclusions alongside `security-extended`.
     - Append new table row for `.github/workflows/codeql-alert-triage.yml`:
       `| [\`.github/workflows/codeql-alert-triage.yml\`](../.github/workflows/codeql-alert-triage.yml) | \`CodeQL Alert Triage\` | Weekly schedule (\`53 4 * * 1\`), \`workflow_dispatch\` | \`Triage CodeQL Alerts\` | No (scheduled automation) | Least-privilege weekly triage of open \`CodeQL\` alerts on \`main\` (\`scripts/triage-codeql-alerts.mjs\`), maintaining at most one rolling tracking issue |`
- **PATTERN**: `docs/REPO_AND_HOSTING_CONFIG.md:26-84`.
- **IMPORTS**: N/A.
- **GOTCHA**: Preserve exact substrings asserted by `tests/workflows/security-workflow.test.ts` (`Required Status Checks (\`7\`)`, `\`gitleaks\``, `.github/workflows/security.yml` row format) and `tests/workflows/pr-hygiene-workflow.test.ts`. Never write real tokens, emails, or personal OS paths into this file.
- **VALIDATE**: `node --test tests/workflows/codeql-alert-triage-workflow.test.ts tests/workflows/pr-hygiene-workflow.test.ts`
- **SATISFIES**: AC #5

### 12. UPDATE `tests/workflows/security-workflow.test.ts`

- **IMPLEMENT**: Update line 428-431 from `7 active workflows` to `8 active workflows`:
  ```ts
    assert.ok(
      section5Text.includes('Only the 8 active workflows currently present in `.github/workflows/`'),
      'Section 5 Active Workflows Inventory must reflect 8 active workflows',
    );
  ```
- **PATTERN**: `tests/workflows/security-workflow.test.ts:427-431`.
- **IMPORTS**: No changes.
- **GOTCHA**: Do not modify any other assertion in `security-workflow.test.ts` (keep `Required Status Checks (\`7\`)` at line 412 intact).
- **VALIDATE**: `node --test tests/workflows/security-workflow.test.ts`
- **SATISFIES**: AC #5

### 13. UPDATE `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`

- **IMPLEMENT**: Append a new Iteration Log row at the bottom of `## Iteration Log` (after line 272) recording Issue `#92`:
  - Remediated baseline CodeQL Alert `#1` (`js/polynomial-redos` in `src/lib/vvtat-checker.ts`) and hardened Alert `#3` (`js/request-forgery` manual SSRF-validated redirects in `src/lib/security.ts`).
  - Added `.github/codeql/codeql-config.yml` test-path exclusions (Alerts `#5`–`#7`) wired into `.github/workflows/codeql.yml`.
  - Added weekly least-privilege `scripts/triage-codeql-alerts.mjs` + `.github/workflows/codeql-alert-triage.yml` (`8` active workflows) with offline unit & contract tests.
  - Documented Alert `#2` (`won't fix` TLS inspection rationale) and Ruleset `28117663` native `code_scanning` merge gate (`CodeQL`, `errors`, `high_or_higher`) in `docs/REPO_AND_HOSTING_CONFIG.md` and PR Manual Owner Actions.
- **PATTERN**: `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md:260-272`.
- **IMPORTS**: N/A.
- **GOTCHA**: Keep table columns aligned (`| Date | Task ID | Branch / PR | Result / Notes |`).
- **VALIDATE**: `npm test`
- **SATISFIES**: AC #5

---

## TESTING STRATEGY

### Unit Tests (100% Offline per `docs/agents/testing.md`)

- **`src/lib/__tests__/checkers.test.ts`:**
  - `VvtatChecker.normalizeDomain`: single/multiple/all-dot inputs and 50,000-dot adversarial ReDoS regression inputs (linear runtime).
  - `Security.safeFetchText`: mocked `Security.validateHostname` and `globalThis.fetch` covering safe relative/cross-host redirects, redirect-to-private-IP/loopback/metadata SSRF blocks (`403`), protocol-relative SSRF redirects (`//127.0.0.1`), disallowed redirect schemes (`400`), `MAX_REDIRECTS` (`5`) pass vs. 6th-hop loop block (`508`), redirect body cancellation verification, and shared single `AbortController` timeout across hops (`t.mock.timers`, returning `504`).
- **`tests/governance/codeql-alert-triage.test.ts`:**
  - Direct unit tests of exported functions from `scripts/triage-codeql-alerts.mjs` with injected `fetchImpl` mock covering alert normalization, deterministic sorting/fingerprinting, create (with and without `priority`), fail-closed label intersection (never calling `POST /labels`), in-place body update without sending `labels`, unchanged no-op, auto-close on `0` alerts, pagination, cross-origin `Link` rejection, `AbortController` timeout, token redaction, `--dry-run`, Markdown summary file writing, and offline CLI `--help` / missing-token checks.

### Contract & Workflow Tests (100% Offline)

- **`tests/workflows/codeql-workflow.test.ts`:** Verifies `.github/codeql/codeql-config.yml` test exclusions and `.github/workflows/codeql.yml` `config-file` wiring alongside all existing hardening invariants.
- **`tests/workflows/codeql-alert-triage-workflow.test.ts`:** Verifies `.github/workflows/codeql-alert-triage.yml` triggers, cron `'53 4 * * 1'`, permissions, SHA pins, `timeout-minutes: 5`, `if: always()` `$GITHUB_STEP_SUMMARY` via `env:`, and `docs/REPO_AND_HOSTING_CONFIG.md` Section 2/5 alignment.
- **`tests/workflows/security-workflow.test.ts`:** Verifies updated `8 active workflows` count and preserved `7` Required Status Checks.

### Edge Cases Covered

- All-dot domain (`'....'`) -> `''` in `VvtatChecker.normalizeDomain`.
- Redirect `302` with missing `Location` header or malformed `Location` header -> clean non-throwing `{ ok: false }` return + cancelled body.
- Protocol-relative redirect `Location: //169.254.169.254/latest/meta-data/` -> resolved against `currentUrl` and blocked by `validateHostname()`.
- Pull Request containing `<!-- codeql-alert-triage -->` in PR body -> ignored when scanning `/issues` (`!item.pull_request`).
- Multiple existing triage issues -> deterministic selection of lowest issue number without creating another duplicate.
- Missing expected labels in repo -> fail-closed to verified existing labels, zero `POST /labels` calls.
- Active autonomous lifecycle labels (`planning-in-progress`, `plan-ready`, `in-progress`, `review-in-progress`) on an existing triage issue -> preserved across in-place body updates because `PATCH` omits `labels`.

---

## VALIDATION COMMANDS & 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

Execute all 4 standard validation commands from `AGENTS.md` and `docs/agents/testing.md` (zero errors allowed):

1. **TypeScript Typecheck:**
   ```bash
   npx tsc --noEmit --incremental false
   ```
2. **ESLint (`src` and `tests`):**
   ```bash
   npm run lint
   ```
3. **Offline Unit & Contract Test Suite:**
   ```bash
   npm test
   ```
4. **Production Next.js Build:**
   ```bash
   npm run build
   ```
5. **Local Offline Script Probe:**
   ```bash
   node scripts/triage-codeql-alerts.mjs --help
   ```

### Tier 2: External / Manual Owner Steps

Carry the following steps verbatim into the PR's `## Manual Owner Actions` section. *(Note: `.agents/automations/**` is untouched by this PR, so `pwsh -File .agents/automations/antigravity/sync-automations.ps1` is NOT required.)*

#### Before Merge

- **Dismiss intentional TLS inspection CodeQL Alert `#2` (`src/lib/ssl-checker.ts:517`, `js/disabling-certificate-validation`):**
  ```bash
  gh api --method PATCH repos/tommardev/eshop-trust-checker/code-scanning/alerts/2 -f state=dismissed -f dismissed_reason="won't fix" -f dismissed_comment="Intentional TLS certificate inspection: SslChecker connects with rejectUnauthorized: false solely to read peer certificate metadata (issuer, validity window, protocol) for expired or self-signed e-shop certificates, then explicitly checks socket.authorized and penalizes unauthorized/expired/self-signed certs in evaluateCertificate() and AuditEngine."
  ```
- Verify the PR's `CodeQL` (`Analyze (javascript-typescript)`) check passes cleanly with `.github/codeql/codeql-config.yml` active and confirms Alerts `#1`, `#5`, `#6`, and `#7` are resolved (and review Alert `#3` status on the PR scan).

#### After Merge

- **1. Verify clean `CodeQL` scan on `main`:** Wait for the post-merge `CodeQL` workflow run on `main` to finish and confirm open `CodeQL` alerts are `0` (or verify whether Alert `#3` requires a `won't fix` dismissal if CodeQL still flags dynamic-URL `fetch()` despite `validateHostname()` + manual redirect validation):
  ```bash
  gh api "repos/tommardev/eshop-trust-checker/code-scanning/alerts?state=open&tool_name=CodeQL&ref=refs/heads/main"
  ```
- **2. Enable native `Require code scanning results` (`code_scanning` rule) in `Protect main` Ruleset `28117663`:**
  - Either in GitHub UI (`Settings -> Rules -> Rulesets -> Protect main -> Require code scanning results -> Add tool: CodeQL -> Alerts: Errors, Security alerts: High or higher`), **OR** via `gh api`: fetch current ruleset `gh api repos/tommardev/eshop-trust-checker/rulesets/28117663`, append the following rule object to `rules` (preserving all existing `rules`, `bypass_actors`, and `conditions`), and `PUT repos/tommardev/eshop-trust-checker/rulesets/28117663`:
    ```json
    {
      "type": "code_scanning",
      "parameters": {
        "code_scanning_tools": [
          {
            "tool": "CodeQL",
            "alerts_threshold": "errors",
            "security_alerts_threshold": "high_or_higher"
          }
        ]
      }
    }
    ```
- **3. *(Optional)* Trigger `CodeQL Alert Triage` manually to verify live end-to-end execution:**
  ```bash
  gh workflow run codeql-alert-triage.yml
  ```
  Confirm the run succeeds, writes the Markdown table to `$GITHUB_STEP_SUMMARY`, and performs a clean `noop` when open `main` CodeQL alerts are `0`.

---

## ACCEPTANCE CRITERIA

- [ ] **AC #1:** `VvtatChecker.normalizeDomain()` strips trailing dots in linear time without regex ReDoS, and offline unit tests in `src/lib/__tests__/checkers.test.ts` cover long trailing-dot inputs.
- [ ] **AC #2:** `Security.safeFetchText()` uses `redirect: 'manual'`, follows at most `MAX_REDIRECTS` (`5`) hops while re-validating every hop's scheme (`http:`/`https:`) and hostname via `validateHostname()`, cancels redirect response bodies, and shares one `AbortController` timeout across hops; offline unit tests cover safe redirects, private-IP SSRF redirect blocks, disallowed redirect schemes, redirect-loop limits, and shared timeout aborts.
- [ ] **AC #3:** `.github/codeql/codeql-config.yml` ignores `tests`, `**/__tests__`, `**/*.test.ts`, `**/*.spec.ts`, `**/*.test.js`, `**/*.spec.js`, and `.github/workflows/codeql.yml` wires `config-file: ./.github/codeql/codeql-config.yml` while preserving `queries: security-extended` and all existing workflow invariants.
- [ ] **AC #4:** Zero-dependency `scripts/triage-codeql-alerts.mjs` and `.github/workflows/codeql-alert-triage.yml` (`schedule: '53 4 * * 1'`, `workflow_dispatch`, top-level `permissions: {}`, job-level `contents: read`, `security-events: read`, `issues: write`, `timeout-minutes: 5`, 40-char SHA pins, `persist-credentials: false`, `if: always()` `$GITHUB_STEP_SUMMARY` via `env:`) implement deterministic fingerprinting, fail-closed verified labels (`bug`, `ready-for-plan`, + `priority` on critical/high), lifecycle-label-safe in-place body updates, and auto-closing on `0` alerts.
- [ ] **AC #5:** `docs/REPO_AND_HOSTING_CONFIG.md` (Section 2 Code Scanning rule + Section 5 `8 active workflows`), `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (Iteration Log), `tests/workflows/codeql-workflow.test.ts`, `tests/workflows/security-workflow.test.ts`, `tests/workflows/codeql-alert-triage-workflow.test.ts`, and `tests/governance/codeql-alert-triage.test.ts` are updated/added and 100% offline.
- [ ] **AC #6:** Exact live GitHub governance actions (dismiss Alert `#2` as `won't fix` with TLS inspection rationale; enable `code_scanning` rule `CodeQL` / `errors` / `high_or_higher` in `Protect main` Ruleset `28117663`) are documented as Tier 2 Manual Owner Actions and verified post-merge.
- [ ] **AC #7:** All 4 validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) pass with zero errors.

---

## COMPLETION CHECKLIST

- [ ] All 13 step-by-step tasks completed in order
- [ ] `npx tsc --noEmit --incremental false` passes with zero errors
- [ ] `npm run lint` passes with zero errors/warnings
- [ ] `npm test` passes 100% offline with zero network calls
- [ ] `npm run build` succeeds cleanly
- [ ] No version/changelog files (`package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`) manually edited
- [ ] No `.agents/automations/**` files modified
- [ ] PR body follows `.github/PULL_REQUEST_TEMPLATE.md` including `Closes #92`, `Context:` bullets (since `docs/` changed), concrete validation evidence, and `## Manual Owner Actions` for Alert `#2` and Ruleset `28117663`

---

## OPEN QUESTIONS / ASSUMPTIONS

- **Decided — HTTP status code for redirect-loop limit exceeded in `Security.safeFetchText()`:** Returns `{ ok: false, status: 508, text: 'Viršytas maksimalus nukreipimų skaičius.' }` (HTTP `508 Loop Detected`), cleanly distinguishing redirect-limit exhaustion from invalid URL/scheme (`400`), SSRF blocks (`403`), oversized payload (`413`), and network/timeout errors (`504`). All callers (`WebScraper`, `VvtatChecker`) inspect `result.ok && result.text`, so this is 100% backwards-compatible.
- **Decided — Preserving lifecycle labels on existing triage issue updates:** When an existing open triage issue's fingerprint changes, `scripts/triage-codeql-alerts.mjs` sends `PATCH /issues/{number}` with `{ body }` **only** (never `labels`), strictly honoring AC #4 ("updating body in-place only on fingerprint change without overwriting lifecycle labels"). Even if severity later escalates on an already-open issue, we do not mutate `labels` via `PATCH` to eliminate any race with autonomous lifecycle labels; maintainers/planners see the updated severity table at the top of the issue body.
- **Assumed — CodeQL Alert `#3` (`js/request-forgery`) static taint behavior:** Because `Security.safeFetchText()` intentionally fetches arbitrary user-submitted e-shop URLs (guarded by `validateHostname()` + manual per-hop redirect SSRF validation), CodeQL's static taint tracker may still consider `fetch(currentUrl.toString())` tainted unless it recognizes a static host allowlist. Hardening `safeFetchText()` closes the actual SSRF redirect-bypass risk; if CodeQL still keeps Alert `#3` open after merge, the maintainer can inspect the post-merge CodeQL scan (Tier 2 After Merge step 1) and decide whether to dismiss `#3` as `won't fix` / mitigated or add a follow-up issue.
- **Decided — Live GitHub governance timing (Alert `#2` & Ruleset `28117663`):** Autonomous implementers do not hold admin write grants for Code Scanning alert dismissal or Repository Ruleset edits. Alert `#2` dismissal and Ruleset `28117663` `code_scanning` activation are placed in Tier 2 (`Manual Owner Actions`), with Ruleset activation sequenced cleanly **After Merge** (once `main` has a green CodeQL run with `.github/codeql/codeql-config.yml` active).
- **Decided — `Required Status Checks (7)` unchanged in `docs/REPO_AND_HOSTING_CONFIG.md`:** GitHub's `Require code scanning results` (`code_scanning`) is a separate native Ruleset rule alongside `required_status_checks`, so the `7` required status checks (`lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`, `PR Hygiene`, `gitleaks`) remain unchanged and existing assertions in `security-workflow.test.ts` and `pr-hygiene-workflow.test.ts` remain green.

---

## NOTES (open canvas)

- **Why `schedule: '53 4 * * 1'`:** `.github/workflows/codeql.yml` runs weekly on Mondays at `23 4 * * 1` (`04:23 UTC`), and `.github/workflows/security.yml` runs at `37 4 * * 1` (`04:37 UTC`). Running `codeql-alert-triage.yml` at `53 4 * * 1` (`04:53 UTC`) gives the Monday `CodeQL` scan 30 minutes to complete and upload SARIF results before triage queries `main` alerts.
- **Why `GET /repos/{owner}/{repo}/labels` before `POST /repos/{owner}/{repo}/issues`:** GitHub's `POST /issues` endpoint can silently auto-create nonexistent labels when called by a token with `issues: write`. Pre-fetching existing repository labels and intersecting desired labels against the verified set makes the fail-closed guarantee deterministic and verifiable in offline tests.
- **Why `tests/workflows/security-workflow.test.ts` is in scope:** Line 429 of `security-workflow.test.ts` asserts the exact string `'Only the 7 active workflows currently present in \`.github/workflows/\`'`. Updating `docs/REPO_AND_HOSTING_CONFIG.md` Section 5 to `8 active workflows` requires updating that single assertion in the same PR.

## AMENDMENTS

*(None yet — append dated entries here if scope or decisions change during execution.)*

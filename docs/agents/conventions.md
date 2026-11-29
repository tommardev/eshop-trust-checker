# Conventions

How new code should look and where it plugs in. Read this before adding a module, route, audit check, or parser.

## Precedence

`repo:` paths below are this project's standard. `golden:` items apply only where the project is silent and do not fight the formatter, compiler, or existing files.

## Naming and Layout

- `repo:` PascalCase for classes (`AuditEngine`, `VvtatChecker`, `LbChecker`, `JarChecker`, `WebScraper`, `WhoisChecker`, `SslChecker`, `Security`, `SyncBlacklistAuth` in `src/lib/`).
- `repo:` Kebab-case for module files (`src/lib/audit-engine.ts`, `src/lib/vvtat-checker.ts`).
- `repo:` Static helper classes with public static methods for domain check engines (`VvtatChecker.isBlocked()`, `JarChecker.validateCompanyCodeFormat()`).
- `repo:` TypeScript interfaces and types in `src/types/audit.ts` (`TrustAuditResult`, `AuditCheckItem`, `LegalEntityInfo`, `DomainSecurityInfo`).
- `repo:` Lithuanian telephone standards: national prefix transitioned from legacy `8` to `0` / `+370`. The audit engine penalizes `-10` points for legacy `8`-only contact numbers as a signal of stale/unmaintained websites.

## Imports

- `repo:` Imports at module top (`src/lib/audit-engine.ts`).
- `repo:` Path alias `@/*` maps to `./src/*` (`tsconfig.json`).
- `golden:` No inline dynamic imports unless handling an explicit circular dependency or heavy server-only optional dependency.

## Errors and Fallbacks

- `repo:` Resilience over failure: checkers catch network errors / timeouts and return fallback objects rather than throwing uncaught exceptions to `AuditEngine` (`src/lib/whois-checker.ts`, `src/lib/scraper.ts`).
- `repo:` Strict timeout bounds using `AbortController` / TLS socket timeouts (`WhoisChecker.normalizeOptions` (`DEFAULT_TIMEOUT_MS` 2500ms clamped 2500–4000ms in `src/lib/whois-checker.ts`), `SslChecker.normalizeOptions` (`DEFAULT_TIMEOUT_MS` 3000ms clamped 2500–4000ms in `src/lib/ssl-checker.ts`), and `Security.safeFetchText` / `Security.DEFAULT_TIMEOUT_MS` 4000ms for `WebScraper` and `VvtatChecker`) to prevent request hanging.
- `golden:` Do not swallow errors silently without logging or assigning a structured audit status (`status: 'WARN' | 'FAIL' | 'INFO'`). Never log secrets or raw PII.

## Where New Code Goes

- **Audit logic & checkers:** `src/lib/<name>-checker.ts` (e.g. `lb-checker.ts`, `ssl-checker.ts`).
- **Data schemas & types:** `src/types/audit.ts` (or domain-specific types in `src/types/`).
- **Official datasets / caches:** `src/data/` (JSON registries, static lists).
- **API routes:** `src/app/api/<route>/route.ts` (Next.js App Router).
- **UI Components:** `src/components/` (reusable UI elements, audit cards, search bar).
- **Pages / Views:** `src/app/` (page routes, layouts).

## Public Surfaces

- `repo:` `AuditEngine.analyze(inputQuery: string): Promise<TrustAuditResult>` is the single entry point orchestrator for auditing.
- `golden:` Keep the public surface small; do not leak scraper internals or raw HTML into client responses (Hyrum's Law).

## Versioning and Releases

- `repo:` Application versioning follows Pre-1.0 SemVer (`0.MINOR.PATCH`) managed exclusively by `release-please` (`release-please-config.json`, `.release-please-manifest.json`).
- `repo:` Never manually bump `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or hand-edit `CHANGELOG.md` in feature/fix PRs.
- `repo:` Conventional Commit SemVer impact under Pre-1.0: `feat:` and `fix:` produce a PATCH bump; `chore:`, `docs:`, `ci:`, `test:`, `refactor:`, `perf:`, and `style:` produce no bump; `!` and `BREAKING CHANGE:` footers are forbidden unless explicitly requested by a human.
- `repo:` UI and runtime version display must use `getAppVersion()` (`src/lib/app-version.ts`) backed by build-time `NEXT_PUBLIC_APP_VERSION` in `next.config.mjs` (never `process.env.npm_package_version`).

## GitHub Actions Workflows

- `repo:` Every workflow created or modified under `.github/workflows/` must include a concise `if: always()` summary step that writes a short Markdown summary to `$GITHUB_STEP_SUMMARY` (and echoes to stdout, e.g. via `tee -a "$GITHUB_STEP_SUMMARY"`) — see GitHub Docs: [Adding a job summary](https://docs.github.com/actions/using-workflows/workflow-commands-for-github-actions#adding-a-job-summary).
- `repo:` Keep the summary brief and scannable (small Markdown table or 3–5 bullets): trigger/mode, step outcome, and what was actually executed vs. skipped (and why). Canonical example: `.github/workflows/release-please.yml`.
- `golden:` Always pass `${{ ... }}` expressions into the summary step via `env:` variables — never interpolate untrusted context or step outputs directly inside `run:` shell scripts.

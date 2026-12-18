# Security & Safety

Security requirements and boundary constraints for `eshop-trust-checker`.

## Precedence

OWASP Top 10 standards (`golden:`) and strict input validation rules are non-negotiable safety floors. They are never overridden by habits or shortcuts.

## SSRF & Network Boundary Protection

Because this application fetches external web pages submitted by untrusted users:

- `golden:` **Never fetch private or loopback IP addresses (SSRF prevention).** Before issuing HTTP requests in scrapers or RDAP clients, ensure the target hostname does not resolve to:
  - Loopback (`127.0.0.0/8`, `::1`, `localhost`)
  - Private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`)
  - Cloud metadata endpoints (`169.254.169.254`)
  - Link-local and non-routable addresses
- `repo:` **Strict Timeout Enforcement:** All outgoing HTTP and TLS requests MUST enforce timeouts <= 4000ms using `AbortController` or socket timeouts (`Security.safeFetchText` / `Security.DEFAULT_TIMEOUT_MS` in `src/lib/security.ts`, `WhoisChecker.normalizeOptions` (`DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS` in `src/lib/whois-checker.ts`), and `SslChecker.normalizeOptions` (`DEFAULT_TIMEOUT_MS` / `MAX_TIMEOUT_MS` in `src/lib/ssl-checker.ts`)) to prevent denial-of-service via slow target responses.
- `golden:` **Payload Size Limits:** Limit incoming response body size (max 2MB) when scraping to avoid memory exhaustion from hostile target servers.

## Input Sanitization & URL Normalization

- `repo:` `VvtatChecker.normalizeDomain(input)` strips protocol, credentials, path, and port before querying domain registries.
- `golden:` Never pass user-supplied URL strings directly into shell commands or unsafe execution contexts.

## XSS & Output Encoding

- `golden:` Scraped web content (titles, snippets, company details) is untrusted data. When rendering in React, rely on standard JSX escaping. Never use `dangerouslySetInnerHTML` with scraped strings.

## Secrets & API Credentials

- `golden:` Never commit secrets, API keys, or private tokens to the git repository.
- `repo:` Local overrides belong in `.env.local` (ignored by `.gitignore`); commit only empty placeholder names in `.env.example` (e.g., `SYNC_BLACKLIST_SECRET=`).
- `repo:` Runtime hosting secrets (e.g., `SYNC_BLACKLIST_SECRET` for `SyncBlacklistAuth`) are configured in Vercel Preview/Production environment variables, while CI-only secrets (e.g., `VERCEL_AUTOMATION_BYPASS_SECRET`) live in GitHub Actions Repository Secrets — never in `.env.local`. See `docs/REPO_AND_HOSTING_CONFIG.md` for live configuration status.
- `golden:` Never log credentials, API tokens, or personal data.

## CI/CD Workflow Hardening (GitHub Actions)

- `golden:` **Pin all GitHub Actions to full 40-char commit SHAs** (with `# vX.Y.Z` version comments) across every workflow — never rely on mutable tags (`@v4`, `@main`).
- `golden:` **Least-privilege `permissions:`** at the workflow or job level (e.g. `contents: read`; grant `statuses: write` or `security-events: write` only where required).
- `golden:` **Checkout safety:** Set `persist-credentials: false` on `actions/checkout` and never run `pull_request_target` on untrusted PR code.
- `golden:` **Job timeouts:** Set explicit `timeout-minutes` on every job (e.g. `5`–`15` min) to prevent hung builds or probes.
- `repo:` **Preview bypass secret safety:** In `.github/workflows/preview-smoke.yml` (triggered by `repository_dispatch` `vercel.deployment.success` or `deployment_status`), validate the resolved preview URL (`https://`, no userinfo/port, preview host allowlist) and restrict sending `x-vercel-protection-bypass` (`VERCEL_AUTOMATION_BYPASS_SECRET`) strictly to project-scoped Vercel hosts (`^eshop-trust-checker(?:-[a-z0-9-]+)?\.vercel\.app$`).

## Local Automation Configs & Human Air-Gap

- `repo:` **Git-template + human air-gap boundary:** Version-controlled templates and runbooks under `.agents/automations/` (`.agents/automations/antigravity/*/automation.template.json` and `.agents/automations/runbooks/*.md`) are the sole source of truth that coding agents may edit via PRs.
- `repo:` **Zero permission self-escalation:** Autonomous agents must **never** write directly to Antigravity's live runtime sidecar directory (`~/.gemini/config/sidecars/`) or `~/.gemini/config/config.json`, nor invoke `sync-automations.ps1` against the live config directory. Only the human maintainer reviews the PR diff (especially `access_grants`) and runs `pwsh -File .agents/automations/antigravity/sync-automations.ps1` locally after merge.
- `repo:` **Sanitization hygiene:** Templates, runbooks, and sync scripts must never commit personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`), local workspace paths, or `projectId`; all environment-specific values must be injected at sync time via placeholders (`${REPO_PATH}`, `${MODEL}`, `${CRON}`).
- `golden:` **Least-privilege review grants:** Autonomous PR Review & Fix automation (`automation-pr-review-and-fix`) must never hold `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh label create`, `npm install`, bare `git push`, or bare `git -C` grants.

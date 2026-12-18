# Harness-Agnostic Automations

This directory is the **version-controlled Git source of truth** for local autonomous workflow templates and sync scripts for `eshop-trust-checker`.

---

## Layout

Automations are organized by harness under `.agents/automations/<harness>/` so additional harnesses can be added later without renaming existing paths:

```text
.agents/automations/
  README.md                                                                   This overview & air-gap sync guide
  antigravity/                                                                Active: Antigravity scheduled sidecars
    sync-automations.ps1                                                      PowerShell 7 local sync script (human-run)
    github-issue-implementation-plan-generator/sidecar.template.json          Sidecar 1 (:10 Planner)
    plan-ready-issue-implementer/sidecar.template.json                        Sidecar 2 (:30 Implementer)
    pr-review-and-fix/sidecar.template.json                                   Sidecar 3 (:50 Reviewer & Fixer)
  # Future harnesses (extensible without renaming):
  # claude/
  # codex/
```

---

## Antigravity Automation Inventory

All schedules default to `Europe/Vilnius` and run cooperatively on staggered hourly ticks:

| Sidecar ID | Display Name | Schedule | Role | Default Model |
| :--- | :--- | :--- | :--- | :--- |
| `github-issue-implementation-plan-generator` | `gh-auto-Issue-Plan-Create-For-Implement` | `:10` (`10 * * * *`) | Planner — writes `.agents/plans/issue-<N>-<slug>.md` with 2-tier verification | `gemini-4-neon-high` |
| `plan-ready-issue-implementer` | `gh-auto-Issue-Implement-Plan-Ready` | `:30` (`30 * * * *`) | Implementer — executes plan phases in an isolated worktree and opens a Draft PR | `gemini-4-neon-medium` |
| `pr-review-and-fix` | `gh-auto-PR-Review-And-Fix` | `:50` (`50 * * * *`) | Reviewer & Fixer — reviews Draft PR after CI completes, applies at most 1 surgical fix pass, and promotes via `gh pr ready` (or fails closed) | `gemini-4-neon-high` (override via `-Sidecar3Model`) |

---

## Template Placeholders & Sanitization Policy

Every `sidecar.template.json` file is parameterized exclusively with these three placeholders:

| Placeholder | Description | Example Rendered Value |
| :--- | :--- | :--- |
| `${REPO_PATH}` | Forward-slash absolute path to the local repository root | `<repo-root>` |
| `${MODEL}` | Antigravity model ID for the sidecar | `gemini-4-neon-high` |
| `${CRON}` | Full schedule expression (`CRON_TZ=<IANA> <5-field cron>`) | `CRON_TZ=Europe/Vilnius 10 * * * *` |

**Antigravity `2.41.1` Native 6-Element `args` Shape:** Each template uses `["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]` with no `language_server.exe` path so Instructions, Schedule, and Model remain directly editable in the Antigravity Automations dashboard.

**Strict Sanitization Rule:** Zero personal OS usernames (`C:\Users\<username>`, `/Users/<username>`, `/home/<username>`), hardcoded local workspace paths, or `projectId` values are permitted anywhere in `.agents/automations/`.

---

## Human Air-Gap Sync Workflow

To prevent **permission self-escalation**, autonomous coding agents may **only** edit sanitized templates inside `.agents/automations/` via Pull Requests. Agents must **never** write directly to `~/.gemini/config/sidecars/` or `~/.gemini/config/config.json`, nor execute `sync-automations.ps1` against the live `~/.gemini/config/` directory.

Only the human maintainer reviews the PR diff (especially `access_grants`) and applies merged template changes locally:

### Post-Merge Sync Command

Run from the repository root on `main` after merging:

```powershell
pwsh -File .agents/automations/antigravity/sync-automations.ps1
```

### Optional Parameters

| Flag | Default | Purpose |
| :--- | :--- | :--- |
| `-TargetDir` | `~/.gemini/config/sidecars` | Live Antigravity sidecars directory |
| `-ConfigPath` | `~/.gemini/config/config.json` | Live Antigravity user config file (`enabled` + preserved `projectId`) |
| `-RepoPath` | Auto-detected repo root | Override forward-slash repository path injected into `${REPO_PATH}` |
| `-Sidecar1Model` | `gemini-4-neon-high` | Override model used by `github-issue-implementation-plan-generator` |
| `-Sidecar2Model` | `gemini-4-neon-medium` | Override model used by `plan-ready-issue-implementer` |
| `-Sidecar3Model` | `gemini-4-neon-high` | Override independent model used by `pr-review-and-fix` |
| `-CronZone` | `Europe/Vilnius` | Override IANA timezone injected into `${CRON}` (`CRON_TZ=<IANA>`) |
| `-SkipEnableInConfig` | `$false` | Render `sidecar.json` files without modifying `config.json` |

### Backups & Validation

- Before overwriting any existing live `sidecar.json` or `config.json`, `sync-automations.ps1` writes a timestamped backup to a **sibling** directory (`~/.gemini/config/sidecars-backups/<yyyyMMdd-HHmmss>/`) outside `$TargetDir` so Antigravity's sidecar scanner never loads backed-up configs.
- Placeholders are expanded via JSON object traversal (safe for Windows backslashes) and every rendered file is re-read and validated with `ConvertFrom-Json`.
- Existing local `projectId` values in `config.json` are preserved untouched and inherited by newly added sidecars (such as `pr-review-and-fix`).

### PR Requirement

PR body and post-merge owner-action requirements for changes under `.agents/automations/**` are governed by [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) (see `## Manual Owner Actions` -> `### After Merge`).

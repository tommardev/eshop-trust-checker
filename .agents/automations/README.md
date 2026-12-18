# Harness-Agnostic Automations

This directory is the **version-controlled Git source of truth** for autonomous workflow runbooks, harness templates, and local sync scripts for `eshop-trust-checker`.

---

## Layout

Shared workflow instructions live as readable Markdown runbooks under `.agents/automations/runbooks/`, while harness-specific templates and sync adapters live under `.agents/automations/<harness>/` so additional harnesses can be added without renaming existing paths:

```text
.agents/automations/
  README.md                                                                   This overview, runbook architecture & air-gap sync guide
  runbooks/                                                                   Harness-agnostic Markdown runbooks (read from trusted ${REPO_PATH})
    _shared.md                                                                Shared preamble, subagent/output rules, safety & sandbox conventions
    issue-planner.md                                                          Issue Planner workflow (Steps 1-6)
    issue-implementer.md                                                      Issue Implementer workflow (Steps 1-7)
    pr-review-and-fix.md                                                      PR Review & Fix workflow (Steps 1-6)
  antigravity/                                                                Active: Antigravity scheduled automation templates
    sync-automations.ps1                                                      PowerShell 7 local sync script (human-run)
    automation-issue-planner/automation.template.json                         Issue Planner (:10)
    automation-issue-implementer/automation.template.json                     Issue Implementer (:30)
    automation-pr-review-and-fix/automation.template.json                     PR Review & Fix (:50)
  # Future harnesses (extensible without renaming):
  # claude/
  # codex/
```

---

## Antigravity Automation Inventory

All schedules default to `Europe/Vilnius` and run cooperatively on staggered hourly ticks:

| Automation ID | Display Name | Schedule | Role | Runbook | Default Model |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `automation-issue-planner` | `Automation: Issue Planner` | `:10` (`10 * * * *`) | Planner — writes `.agents/plans/issue-<N>-<slug>.md` with 2-tier verification | [`.agents/automations/runbooks/issue-planner.md`](./runbooks/issue-planner.md) | `gemini-4-neon-high` (override via `-PlannerModel`) |
| `automation-issue-implementer` | `Automation: Issue Implementer` | `:30` (`30 * * * *`) | Implementer — executes plan phases in an isolated worktree and opens a Draft PR | [`.agents/automations/runbooks/issue-implementer.md`](./runbooks/issue-implementer.md) | `gemini-4-neon-medium` (override via `-ImplementerModel`) |
| `automation-pr-review-and-fix` | `Automation: PR Review & Fix` | `:50` (`50 * * * *`) | Reviewer & Fixer — reviews Draft PR after required CI checks complete, applies at most 1 surgical fix pass, and promotes via `gh pr ready` (or fails closed) | [`.agents/automations/runbooks/pr-review-and-fix.md`](./runbooks/pr-review-and-fix.md) | `gemini-4-neon-high` (override via `-ReviewerModel`) |

---

## Thin-Trigger Runbooks & Antigravity Runtime Adapter Boundary

- **Thin triggers (`args[5]`):** Each `automation.template.json` holds only a concise role prompt, command-line safety guard, and explicit `read_file` instruction pointing to `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and its role runbook (always read from `${REPO_PATH}`, never from a PR worktree).
- **Antigravity runtime adapter boundary:** Repository runbooks, templates, and documentation use clean `"automation"` naming. Antigravity's local runtime scanner expects `~/.gemini/config/sidecars/<id>/sidecar.json` and the `"sidecars"` dictionary key inside `~/.gemini/config/config.json`; `sync-automations.ps1` handles that runtime adapter mapping automatically during local sync.

---

## Template Placeholders & Sanitization Policy

Every `automation.template.json` file is parameterized exclusively with these three placeholders:

| Placeholder | Description | Example Rendered Value |
| :--- | :--- | :--- |
| `${REPO_PATH}` | Forward-slash absolute path to the local repository root | `<repo-root>` |
| `${MODEL}` | Antigravity model ID for the automation | `gemini-4-neon-high` |
| `${CRON}` | Full schedule expression (`CRON_TZ=<IANA> <5-field cron>`) | `CRON_TZ=Europe/Vilnius 10 * * * *` |

**Antigravity `2.41.1` Native 6-Element `args` Shape:** Each template uses `["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<thin-trigger>"]` with no `language_server.exe` path so Instructions, Schedule, and Model remain directly editable in the Antigravity Automations dashboard.

**Strict Sanitization Rule:** Zero personal OS usernames (`C:\Users\<username>`, `/Users/<username>`, `/home/<username>`), hardcoded local workspace paths, or `projectId` values are permitted anywhere in `.agents/automations/` (including `runbooks/*.md`).

---

## Human Air-Gap Sync Workflow

To prevent **permission self-escalation**, autonomous coding agents may **only** edit sanitized templates and runbooks inside `.agents/automations/` via Pull Requests. Agents must **never** write directly to Antigravity's live `~/.gemini/config/sidecars/` or `~/.gemini/config/config.json`, nor execute `sync-automations.ps1` against the live `~/.gemini/config/` directory.

Only the human maintainer reviews the PR diff (especially `access_grants`) and applies merged template changes locally:

### Post-Merge Sync Command

Run from the repository root on `main` after merging:

```powershell
pwsh -File .agents/automations/antigravity/sync-automations.ps1
```

### Optional Parameters

| Flag | Default | Purpose |
| :--- | :--- | :--- |
| `-TargetDir` | `~/.gemini/config/sidecars` | Live Antigravity runtime directory where each `<id>/sidecar.json` is rendered |
| `-ConfigPath` | `~/.gemini/config/config.json` | Live Antigravity user config file (`enabled` state + preserved `projectId`) |
| `-RepoPath` | Auto-detected repo root | Override forward-slash repository path injected into `${REPO_PATH}` |
| `-PlannerModel` | `gemini-4-neon-high` | Override model used by `automation-issue-planner` |
| `-ImplementerModel` | `gemini-4-neon-medium` | Override model used by `automation-issue-implementer` |
| `-ReviewerModel` | `gemini-4-neon-high` | Override independent model used by `automation-pr-review-and-fix` |
| `-CronZone` | `Europe/Vilnius` | Override IANA timezone injected into `${CRON}` (`CRON_TZ=<IANA>`) |
| `-DisableAll` | `$false` | Force `enabled: false` on all 3 repo automations in `config.json` without touching unrelated entries |
| `-SkipConfigSync` | `$false` | Render local `sidecar.json` files without reading, backing up, or modifying `config.json` |

### State Preservation, Backups & Validation

- **Safe default-disabled `enabled` state:** `sync-automations.ps1` preserves each automation's existing boolean `enabled` value in `config.json` unchanged (unless `-DisableAll` is passed) and initializes new or missing entries to `enabled: false` — it never auto-enables automations.
- **Sibling backup directory:** Before overwriting any existing live `sidecar.json` or `config.json`, `sync-automations.ps1` writes a timestamped backup to a **sibling** directory (`~/.gemini/config/automations-backups/<yyyyMMdd-HHmmss>/`) outside `$TargetDir` so Antigravity's runtime scanner never loads backed-up configs.
- **Placeholder & JSON validation:** Placeholders are expanded via JSON object traversal (safe for Windows backslashes) and every rendered file is re-read and validated with `ConvertFrom-Json`.
- **Broad `projectId` inheritance:** Existing `projectId` values are scanned across the current automation IDs first and then across remaining keys in `config.json`'s `"sidecars"` map (covering legacy IDs prior to cutover cleanup) so newly synced automations inherit the project binding automatically.
- **End-of-run summary:** Every run prints each automation's ID, model, resulting `enabled` state (`true`, `false`, or `skipped`), and `projectId` binding status (`bound`, `unbound`, or `skipped`).

### One-Time Cutover Cleanup

When migrating locally from the legacy automations:

1. Run `pwsh -File .agents/automations/antigravity/sync-automations.ps1` from `main`.
2. Confirm the end-of-run summary lists `automation-issue-planner`, `automation-issue-implementer`, and `automation-pr-review-and-fix` with `enabled=false` and inherited `projectId=bound` (or bind the project once in the Antigravity Automations UI if `unbound`).
3. Delete the 3 legacy automations in the Antigravity Automations UI so duplicate schedules do not run alongside the new ones:
   - `gh-auto-Issue-Plan-Create-For-Implement` (`github-issue-implementation-plan-generator`)
   - `gh-auto-Issue-Implement-Plan-Ready` (`plan-ready-issue-implementer`)
   - `gh-auto-PR-Review-And-Fix` (`pr-review-and-fix`)
4. Inspect `Automation: Issue Planner`, `Automation: Issue Implementer`, and `Automation: PR Review & Fix` in the Antigravity Automations UI and enable them when ready.

### PR Requirement

PR body and post-merge owner-action requirements for changes under `.agents/automations/**` are governed by [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) (see `## Manual Owner Actions` -> `### After Merge`).

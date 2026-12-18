# Feature: Thin-Trigger Markdown Runbooks, Automation Naming Cutover, and Safe State-Preserving Sync (Issue #80)

The following plan is complete and self-contained for one-pass execution by an autonomous implementation agent. Validate codebase file contents and line references before editing, and execute phases strictly in order so `npx tsc`, `npm run lint`, and `npm test` remain green after every phase.

Pay special attention to:
- **Zero grant weakening or expansion:** Preserve `agent_permissions.workspace_uris` (`["file:///${REPO_PATH}"]`) and every single `agent_permissions.access_grants` entry verbatim across all 3 templates (`automation-issue-planner`, `automation-issue-implementer`, `automation-pr-review-and-fix`). `read_file(${REPO_PATH})` already grants read access to `.agents/automations/runbooks/*.md`.
- **Trusted-root runbook security rule:** Thin triggers must instruct agents to read `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and `${REPO_PATH}/.agents/automations/runbooks/<role>.md` using `read_file` from the trusted workspace root `${REPO_PATH}` — **never** from a PR worktree (`worktrees/...`) — so an untrusted PR diff cannot alter the reviewer's own instructions.
- **Human air-gap boundary (`AGENTS.md` / `docs/agents/security.md`):** Edit only version-controlled files inside the repository worktree. Never read, modify, or sync live `~/.gemini/config/` files directly from an agent session.
- **Never auto-enable automations:** `sync-automations.ps1` must preserve each automation's existing boolean `enabled` state in `$ConfigPath` and default missing/new entries to `$false` (`enabled: false`).
- **Antigravity runtime adapter boundary:** Keep `"sidecar"` strictly at the Antigravity runtime adapter boundary (`$TargetDir` default `~/.gemini/config/sidecars`, rendered output filename `sidecar.json`, live `config.json` `"sidecars"` key) plus concise adapter notes in `.agents/automations/README.md` and `docs/AUTOMATION_WORKFLOW.md`.

---

## Feature Description

Refactor the repository's autonomous workflow layer under `.agents/automations/` across three cohesive improvements:
1. **Thin-Trigger + Markdown Runbook Architecture:** Extract shared unattended-execution rules, subagent/output preferences, and per-automation workflows out of monolithic single-line JSON strings into four readable, harness-agnostic Markdown runbooks under `.agents/automations/runbooks/` (`_shared.md`, `issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`). Replace duplicated repo-wide policies with SSOT pointers to `AGENTS.md`, `docs/agents/*.md`, `.agents/commands/commit.md`, and `.github/PULL_REQUEST_TEMPLATE.md`, and slim each Antigravity template's `args[5]` prompt to a concise thin trigger.
2. **Fresh Clean Naming Cutover (`sidecar` → `automation`):** Replace the 3 legacy `sidecar.template.json` folders with 3 cleanly named `automation-*/automation.template.json` folders (`Automation: Issue Planner`, `Automation: Issue Implementer`, `Automation: PR Review & Fix`), update active repository references and PR review idempotency markers (`<!-- automation-review-v1: ... -->` with backward-compatible read detection for legacy `<!-- sidecar-review-v1:`), and align `scripts/count-sloc.mjs` and `tests/governance/*.test.ts`.
3. **Safe State-Preserving `sync-automations.ps1`:** Rename model parameters (`-PlannerModel`, `-ImplementerModel`, `-ReviewerModel`) and backup folder (`automations-backups`), preserve each automation's existing boolean `enabled` state while defaulting new entries to `$false`, replace `-SkipEnableInConfig` with `-DisableAll` and `-SkipConfigSync`, allow `projectId` inheritance from any existing entry in `$config['sidecars']` (including legacy IDs prior to owner cleanup), and print a structured end-of-run summary.

---

## User Story

As a repository maintainer operating scheduled autonomous workflows on `eshop-trust-checker`
I want readable harness-agnostic Markdown runbooks, clean role-based automation naming, and a safe state-preserving sync script that defaults new automations to disabled
So that automation workflows stay DRY and easy to evolve without editing escaped JSON strings, naming is vendor-neutral outside the Antigravity adapter boundary, and local syncs never unexpectedly auto-enable automations or lose `projectId` bindings.

---

## Problem Statement

1. **Monolithic, duplicated JSON prompts:** All three templates currently embed ~4–7 KB of escaped single-line prompt prose in `args[5]`, repeating shared preamble/safety rules verbatim across 3 files and re-stating rules already maintained in `AGENTS.md`, `docs/agents/*.md`, `.agents/commands/commit.md`, and `.github/PULL_REQUEST_TEMPLATE.md`.
2. **Antigravity-internal naming leakage:** Active docs, workflow comments, template folders, display names, SLOC regexes, and governance tests use Antigravity's internal `"sidecar"` term (`Sidecar 1/2/3`, `sidecar.template.json`, `<!-- sidecar-review-v1:`), leaking runtime jargon into harness-agnostic repo layers.
3. **Unsafe sync script defaults:** `sync-automations.ps1` currently sets `$entry['enabled'] = $true` unconditionally on every run (overwriting local disable toggles and violating Antigravity's safe default-disabled policy), only inspects its own hardcoded IDs for `projectId` inheritance (which breaks inheritance on a fresh ID cutover), and uses legacy `-Sidecar1/2/3Model`, `-SkipEnableInConfig`, and `sidecars-backups` names.

---

## Solution Statement

- Create `.agents/automations/runbooks/` containing `_shared.md`, `issue-planner.md`, `issue-implementer.md`, and `pr-review-and-fix.md`, consolidating shared unattended rules + flexible preamble/output rules into `_shared.md` (single source of truth without bloating `AGENTS.md` for interactive sessions) and referencing repo SSOTs (`AGENTS.md`, `docs/agents/*.md`, `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/REPO_AND_HOSTING_CONFIG.md`) instead of duplicating rules.
- Replace the 3 legacy folders under `.agents/automations/antigravity/` with:
  - `automation-issue-planner/automation.template.json` (`display_name`: `"Automation: Issue Planner"`)
  - `automation-issue-implementer/automation.template.json` (`display_name`: `"Automation: Issue Implementer"`)
  - `automation-pr-review-and-fix/automation.template.json` (`display_name`: `"Automation: PR Review & Fix"`)
  each keeping the native Antigravity `2.41.1` 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<thin-trigger>"]`) and exact verbatim `agent_permissions`.
- Update `sync-automations.ps1` to read `automation.template.json`, write `<TargetDir>/<id>/sidecar.json` (adapter boundary), back up into `automations-backups`, accept `-PlannerModel`/`-ImplementerModel`/`-ReviewerModel`/`-DisableAll`/`-SkipConfigSync`, preserve boolean `enabled` (default `$false`), inherit `projectId` from current IDs first and then any remaining key in `$config['sidecars']`, and emit an end-of-run summary table.
- Update `scripts/count-sloc.mjs`, all active docs/workflow comments, and `tests/governance/{automations-templates,commit-msg-validator,count-sloc}.test.ts` in two cleanly green phases.

---

## Out of Scope / Non-Goals

- Not included: Rewriting historical implementation plans (`.agents/plans/issue-*.md`) or accepted ADRs (`docs/decisions/001-*.md`, `docs/decisions/002-*.md`).
- Not included: Modifying live `~/.gemini/config/` files, running `sync-automations.ps1` against live `~/.gemini/config/`, or deleting the owner's legacy local automations directly (manual post-merge owner action).
- Not included: Planner `skip-automation` label filter / monthly Stack Health workflow (Issue `#75`) or `chore(plan)` commit prefix / `release-please` changelog-sections (Issue `#61`).
- Not changing: Core e-shop audit engine or UI code under `src/`.
- Not changing: `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md` (Pre-1.0 versioning boundary).
- Not changing: Least-privilege `agent_permissions.access_grants` boundaries on any of the 3 automation templates.

---

## Feature Metadata

- **Feature Type**: Refactor / Enhancement / Governance & Documentation Cutover
- **Estimated Complexity**: Medium-High (broad multi-file cutover across runbooks, templates, PowerShell sync script, SLOC counter, active docs, workflow comments, and 3 governance test suites)
- **Primary Systems Affected**: `.agents/automations/**`, `scripts/count-sloc.mjs`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/{planning,security}.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, `.agents/commands/commit.md`, `.github/workflows/{pr-hygiene,release-please}.yml`, `tests/governance/{automations-templates,commit-msg-validator,count-sloc}.test.ts`
- **Dependencies**: None (zero new npm packages; zero external services; soft coordination with open issues `#61` and `#75` which should target `.agents/automations/runbooks/issue-planner.md` if merged after `#80`)

---

## Related Work

**Implements**: Issue `#80` (`chore(automations): thin-trigger markdown runbooks, automation naming cutover, and safe state-preserving sync`)

**Back-references**:
- `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` — Original harness-agnostic automation templates, `sync-automations.ps1`, and `tests/governance/automations-templates.test.ts` harness.
- `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` — Structured `-F .gh-commit-body.md` and `Context:` handoff + `tests/governance/commit-msg-validator.test.ts`.
- `.agents/plans/issue-49-local-sloc-agentic-metrics-workflow-and-badges.md` — `scripts/count-sloc.mjs` (`AUTOMATION_TEMPLATE_REGEX`) and `tests/governance/count-sloc.test.ts`.
- `.agents/plans/issue-76-antigravity-2-41-1-automations-ssot-and-pr-hygiene-sync.md` — Native Antigravity `2.41.1` 6-element `args` shape, flexible preamble, and SSOT pointers.

**Forward-references**:
- Issue `#61` (`release-please` changelog-sections & `chore(plan)` planner commits) — will update `.agents/commands/commit.md` and `.agents/automations/runbooks/issue-planner.md` once `#80` lands.
- Issue `#75` (`skip-automation` label filter & monthly Stack Health workflow) — will update `.agents/automations/runbooks/issue-planner.md` once `#80` lands.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ BEFORE IMPLEMENTING)

- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (`L1-40`) — Source of exact Issue Planner steps (1–6) and verbatim 19 `access_grants`.
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (`L1-61`) — Source of exact Issue Implementer steps (1–7) and verbatim 40 `access_grants`.
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (`L1-51`) — Source of exact PR Review & Fix steps (1–6) and verbatim 30 `access_grants`.
- `.agents/automations/antigravity/sync-automations.ps1` (`L1-239`) — PowerShell 7 sync script (parameters `L3-13`, `$automations` `L105-121`, backup `L123-151`, rendering `L153-176`, `config.json` sync `L178-239`).
- `.agents/automations/README.md` (`L1-89`) — Automations layout, inventory table, placeholders, sync workflow, and parameter documentation.
- `scripts/count-sloc.mjs` (`L46-50`, `L797-851`, `L1177`) — `AUTOMATION_TEMPLATE_REGEX` (`L49`), `countAgenticLayer` (`L835-837`), and Markdown summary label (`L1177`).
- `tests/governance/automations-templates.test.ts` (`L1-985`) — All 11 automation contract tests (symbols `L8-54`, helpers `L56-151`, tests `L153-985`).
- `tests/governance/count-sloc.test.ts` (`L190-196`, `L235-238`, `L288-322`) — SLOC classification and `agenticLayer.automations` counting fixture (`L292`, `L319`).
- `tests/governance/commit-msg-validator.test.ts` (`L92`, `L259-285`, `L608-638`) — Commit validator tests referencing `Sidecar 1` (`L259`, `L273-284`), `sidecar` (`L608`), and required tokens in `docs/AUTOMATION_WORKFLOW.md` (`L624-637`).
- `docs/AUTOMATION_WORKFLOW.md` (`L1-255`) — Single source of truth for autonomous lifecycle, state machine, concurrency guards, role specifications, and operations.
- `docs/agents/planning.md` (`L1-58`) — References `Planner sidecar` at `L19`, `L37`, `L38`.
- `docs/agents/security.md` (`L45-50`) — `Local Automation Configs & Human Air-Gap` (`sidecar.template.json` at `L47`, `~/.gemini/config/sidecars/` adapter path at `L48`, `pr-review-and-fix` at `L50`).
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`L14`, `L164`, `L204-205`, `L267`) — Active coordination notes (`L14`, `L164`) and historical completed notes (`L204-205`, `L267`).
- `.agents/commands/commit.md` (`L57-63`) — Reserved / Workflow Commit Prefixes table (`L62` references `Sidecar 3's Crash Guard`).
- `.github/workflows/pr-hygiene.yml` (`L1-6`) — Header comment (`L5` mentions `Sidecar 2/3`).
- `.github/workflows/release-please.yml` (`L1-8`) — Header comment (`L5` mentions `autonomous sidecars`).
- `.github/PULL_REQUEST_TEMPLATE.md` (`L1-52`) — SSOT PR body contract (no `sidecar` references; read to confirm alignment with runbook pointers).
- `AGENTS.md` (`L1-130`) — Repo boundaries, commands, seams, and doc pointers.

### New Files to Create

- `.agents/automations/runbooks/_shared.md` — Harness-agnostic shared unattended-execution contract (flexible preamble & subagent/output rules, concurrency/unattended execution, command-line safety rule, Windows sandbox/`BypassSandbox` rules, worktree validation invocation pattern, trusted-root read rule, and SSOT pointers).
- `.agents/automations/runbooks/issue-planner.md` — Role-specific Steps 1–6 for Issue Planner automation.
- `.agents/automations/runbooks/issue-implementer.md` — Role-specific Steps 1–7 for Issue Implementer automation.
- `.agents/automations/runbooks/pr-review-and-fix.md` — Role-specific Steps 1–6 for PR Review & Fix automation (including dual-marker check for `<!-- automation-review-v1:` and legacy `<!-- sidecar-review-v1:`).
- `.agents/automations/antigravity/automation-issue-planner/automation.template.json` — Thin-trigger Antigravity template (`display_name`: `Automation: Issue Planner`) with verbatim Issue Planner `access_grants`.
- `.agents/automations/antigravity/automation-issue-implementer/automation.template.json` — Thin-trigger Antigravity template (`display_name`: `Automation: Issue Implementer`) with verbatim Issue Implementer `access_grants`.
- `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` — Thin-trigger Antigravity template (`display_name`: `Automation: PR Review & Fix`) with verbatim PR Review & Fix `access_grants`.

### Legacy Files / Folders to Remove

- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (and empty parent directory)
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (and empty parent directory)
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (and empty parent directory)

### Relevant Documentation (READ BEFORE IMPLEMENTING)

- `AGENTS.md` — Repo precedence, boundaries (human air-gap, Pre-1.0 SemVer, offline tests, `Context:` commit rule).
- `docs/agents/planning.md` — Issue/plan/PR contracts and 2-tier verification rule.
- `docs/agents/conventions.md` — Repo naming, doc boundaries, workflow summary conventions, and governance test conventions.
- `docs/agents/testing.md` — Offline `node --test` execution and zero-network mocking rules.
- `docs/agents/security.md` — Local automation air-gap, sanitization hygiene, and least-privilege review grants.

### Patterns to Follow

**1. Thin-Trigger Antigravity Template Shape (`automation.template.json`):**
```json
{
  "builtin": "schedule",
  "restart_policy": "always",
  "args": [
    "${CRON}",
    "agentapi",
    "new-conversation",
    "--model=${MODEL}",
    "--",
    "You are the autonomous <role> agent for the repository at ${REPO_PATH}.\n\nCRITICAL COMMAND-LINE SAFETY RULE: execute every shell command as a single standalone command (never chain with &&, ;, ||, or pipes), never include backticks, $, $(...), {...}, <(...), or multi-line strings in command arguments, and execute all runbook steps strictly in order without stopping for user input.\n\nBefore running any shell command, use read_file to read ${REPO_PATH}/.agents/automations/runbooks/_shared.md and ${REPO_PATH}/.agents/automations/runbooks/<role>.md (always from ${REPO_PATH}, never from a PR worktree), then execute the runbook end to end."
  ],
  "description": "<concise schedule & role summary without 'Sidecar'>",
  "display_name": "<Automation: Issue Planner | Automation: Issue Implementer | Automation: PR Review & Fix>",
  "agent_permissions": {
    "workspace_uris": [
      "file:///${REPO_PATH}"
    ],
    "access_grants": [
      "...verbatim unchanged grants from the corresponding legacy template..."
    ]
  }
}
```
*Note on Reviewer thin-trigger:* Include one concise extra guard clause or ensure `_shared.md` + `pr-review-and-fix.md` is read from `${REPO_PATH}` before any command; keep the thin trigger concise (`<= 900` chars) with zero duplicated workflow prose.

**2. Safe State-Preserving `sync-automations.ps1` Pattern:**
- Parameters:
  - `$TargetDir = (Join-Path $HOME '.gemini' 'config' 'sidecars')` *(Antigravity runtime adapter directory)*
  - `$ConfigPath = (Join-Path $HOME '.gemini' 'config' 'config.json')`
  - `$RepoPath = ''`
  - `$PlannerModel = 'gemini-4-neon-high'`
  - `$ImplementerModel = 'gemini-4-neon-medium'`
  - `$ReviewerModel = 'gemini-4-neon-high'`
  - `$CronZone = 'Europe/Vilnius'`
  - `[switch]$DisableAll`
  - `[switch]$SkipConfigSync`
- `$automations` IDs: `'automation-issue-planner'` (`:10`), `'automation-issue-implementer'` (`:30`), `'automation-pr-review-and-fix'` (`:50`).
- Backup folder: `Join-Path $targetParent 'automations-backups' $timestamp` (sibling outside `$TargetDir`). Back up existing `<TargetDir>/<id>/sidecar.json` and, when `-not $SkipConfigSync`, `$ConfigPath`.
- Template read/write: read `Join-Path $PSScriptRoot $auto.Id 'automation.template.json'`, expand `${REPO_PATH}`, `${MODEL}`, `${CRON}`, write UTF-8 no-BOM to `Join-Path $TargetDir $auto.Id 'sidecar.json'`, re-read with `ConvertFrom-Json`.
- `projectId` inheritance order (when `-not $SkipConfigSync`):
  1. Check current `$automations | ForEach-Object { $_.Id }` entries in `$sidecarsMap` first for a non-whitespace `projectId`.
  2. If none found yet, scan all remaining keys in `$sidecarsMap.Keys | Sort-Object` (which naturally covers legacy IDs before owner cleanup) for the first non-whitespace `projectId`.
- Safe `enabled` state preservation (NEVER auto-enable):
  ```powershell
  if ($DisableAll) {
      $entry['enabled'] = $false
  } elseif (-not ($entry.Contains('enabled') -and ($entry['enabled'] -is [bool]))) {
      $entry['enabled'] = $false
  }
  ```
- End-of-run summary printed unconditionally for all 3 automations:
  - Shows each automation's `Id`, `Model`, and resulting `enabled` state (`true`, `false`, or `skipped` when `-SkipConfigSync`), plus `projectId` status (`bound`, `unbound`, or `skipped`).

**3. Governance Test Pattern (`tests/governance/*.test.ts`):**
- Strictly offline `node:test` + `node:assert/strict` + `node:fs` (zero network calls, zero touches to `~/.gemini/config/`, relative imports with explicit `.ts`/`.mjs` extensions).

---

## IMPLEMENTATION PLAN

> **Sequencing invariant for Issue Implementer:** Because the implementer runs `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm test` after **every** phase, Phase 1 lands the runbooks, fresh thin-trigger templates (removing legacy `sidecar.template.json` folders), safe `sync-automations.ps1`, `.agents/automations/README.md`, `scripts/count-sloc.mjs`, and the matching `tests/governance/automations-templates.test.ts` + `tests/governance/count-sloc.test.ts` updates together so `npm test` stays 100% green at the Phase 1 boundary. Phase 2 updates all remaining active documentation, commit command, workflow comments, and `tests/governance/commit-msg-validator.test.ts`, then runs the full 4-gate validation (`tsc`, `lint`, `test`, `build`) plus Agent-Runnable Verification probes.

### Phase 1: Markdown Runbooks, Thin-Trigger Templates, Safe `sync-automations.ps1`, `count-sloc.mjs`, & Governance Contract Tests

Build the harness-agnostic runbooks, perform the clean template naming cutover, upgrade `sync-automations.ps1` to preserve `enabled` state safely, update `scripts/count-sloc.mjs`, and align `.agents/automations/README.md`, `tests/governance/automations-templates.test.ts`, and `tests/governance/count-sloc.test.ts`.

**Tasks:**
1. Create `.agents/automations/runbooks/_shared.md` (shared unattended execution rules, flexible preamble/output rules, command-line safety, sandbox rules, worktree validation commands, trusted-root read rule, and SSOT pointers).
2. Create `.agents/automations/runbooks/issue-planner.md` (Steps 1–6, referencing repo SSOTs instead of duplicating repo-wide rules).
3. Create `.agents/automations/runbooks/issue-implementer.md` (Steps 1–7, referencing repo SSOTs instead of duplicating repo-wide rules).
4. Create `.agents/automations/runbooks/pr-review-and-fix.md` (Steps 1–6, updated `<!-- automation-review-v1:` marker with legacy `<!-- sidecar-review-v1:` backward-compatible read guard, referencing repo SSOTs).
5. Create the 3 fresh thin-trigger `automation.template.json` files (`automation-issue-planner`, `automation-issue-implementer`, `automation-pr-review-and-fix`) with verbatim `agent_permissions`, and remove the 3 legacy `*/sidecar.template.json` folders.
6. Update `.agents/automations/antigravity/sync-automations.ps1` with new parameters, `automations-backups`, `automation.template.json` source, state-preserving `enabled` (default `$false`), broad `$config['sidecars']` `projectId` inheritance, and end-of-run summary.
7. Update `.agents/automations/README.md` with the runbooks layout, fresh automation inventory, Antigravity runtime adapter note, updated sync flags, and safe default-disabled sync documentation.
8. Update `scripts/count-sloc.mjs` (`AUTOMATION_TEMPLATE_REGEX` → `automation.template.json`) and `tests/governance/count-sloc.test.ts`.
9. Update `tests/governance/automations-templates.test.ts` (rename symbols `AutomationTemplate` / `AutomationAgentPermissions` / `planner` / `implementer` / `reviewer`, assert thin triggers + runbook invariants + runbook sanitization + dual-marker compatibility + new `sync-automations.ps1` contract + all unchanged grant simulations).

### Phase 2: Active Docs, Workflow Comments, Commit Command & Commit-Validator Test Alignment

**Depends on:** Phase 1 (docs and workflow comments reference the exact runbook paths, automation IDs, display names, markers, and sync flags landed in Phase 1).

Update all remaining active repository documentation, `.agents/commands/commit.md`, `.github/workflows/{pr-hygiene,release-please}.yml` header comments, and `tests/governance/commit-msg-validator.test.ts`, then run the full 4-gate validation and Agent-Runnable Verification.

**Tasks:**
10. Update `docs/AUTOMATION_WORKFLOW.md` (rename `Sidecar 1/2/3` → role-based automation names, document `.agents/automations/runbooks/` + thin-trigger architecture + Antigravity runtime adapter note, update `<!-- automation-review-v1:` marker with legacy read note, update sync script flags & safe default-disabled policy, while preserving all 6 commit-hygiene tokens required by `commit-msg-validator.test.ts`).
11. Update `docs/agents/planning.md`, `docs/agents/security.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `.agents/commands/commit.md`.
12. Update header comments in `.github/workflows/pr-hygiene.yml` (`L5`) and `.github/workflows/release-please.yml` (`L5`).
13. Update active test labels/variables in `tests/governance/commit-msg-validator.test.ts` (keeping verbatim historical fixture `FIXTURE_913B495` and `.agents/plans/issue-48-...` path untouched).

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently testable.

### 1. CREATE `.agents/automations/runbooks/_shared.md`

- **IMPLEMENT**: Create the harness-agnostic shared unattended-execution runbook containing:
  - **Preamble & Operating Rules** (single repo SSOT for unattended automation sessions):
    - When to use subagents (keep main context lean, deeper processing/reasoning/review/analysis/implementation, coordinating/orchestrating tasks).
    - Active model/tier selection per subagent (choose by purpose, complexity, and task instead of defaulting to `inherit`: `pro`/`high`/`opus` for deep reasoning/implementation/review/research; `inherit` when current fits; `flash`/`flash_lite`/`haiku`/`mini` when clearly sufficient; include a brief `Note:` stating the model code/name/ID or platform tier used, or `"unknown"` if unavailable).
    - `Output Style`: concise, clear, plain sentences; add clarifying `References`, `Navigation Steps` (tagged required/optional/auto), or bullets/steps when helpful.
  - **Concurrency & Unattended Execution**:
    - If any automation or session is already in progress for this repository, stop immediately and exit cleanly.
    - Execute role runbook steps strictly in order without stopping for user input.
  - **Trusted-Root Runbook Security Rule**:
    - Always read runbooks from `${REPO_PATH}/.agents/automations/runbooks/` via `read_file` — never from `worktrees/...` — so an untrusted PR diff cannot alter automation instructions.
  - **CRITICAL COMMAND-LINE SAFETY RULE**:
    - Execute every shell command as a single standalone command (never chain with `&&`, `;`, `||`, or pipes).
    - Never include backticks, `$`, `$(...)`, `{...}`, `<(...)`, or multi-line strings in command arguments.
    - Write multi-line markdown payloads (commits, PR bodies, comments) via `write_file` to gitignored `.gh-*-body.md` files (`.gitignore` covers `.gh-*-body.md`).
    - Never pass `--search` to `gh pr list` or `gh issue list` (always inspect JSON snapshots).
    - Never run `gh label create` (all labels are pre-created in GitHub).
    - Never pass `--no-verify` to `git commit`.
  - **Windows Sandbox & `BypassSandbox` Conventions**:
    - `gh` network calls and `git pull` / `git fetch` / `git push` → `BypassSandbox: true`.
    - Read-only `git` commands (`symbolic-ref`, `status`, `ls-files`, `diff`, `log`, `rev-parse`, `worktree list`) → `BypassSandbox: false`.
    - `.git` / `.git/worktrees` mutations (`git checkout`, `git add`, `git commit`, `git worktree add/remove`) → try `BypassSandbox: false` first; on Windows sandbox `.git` permission denial, retry with `BypassSandbox: true` using the exact same `toolSummary`.
    - `npm run build` in worktrees → try `BypassSandbox: false` first; if stalled `>45s` or hitting Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the exact same `toolSummary`.
  - **Worktree Validation Invocation Pattern** (no `cd`, no chaining):
    - `npx tsc -p <worktree>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
    - `npm --prefix <worktree> run lint` (`BypassSandbox: false`)
    - `npm --prefix <worktree> test` (`BypassSandbox: false`)
    - `npm --prefix <worktree> run build` (sandbox first, `>45s` / `.next` EPERM `BypassSandbox: true` fallback)
  - **Repository SSOT Pointers** (read on demand; do not duplicate rules in runbooks):
    - `AGENTS.md` — Repo boundaries, `Ask first` boundaries, Pre-1.0 SemVer & version/changelog freeze, human air-gap.
    - `docs/agents/testing.md` — Offline unit-test mocking rules and the 4 standard validation commands.
    - `docs/agents/planning.md` — Label catalog, 2-tier verification split, branch/PR naming conventions.
    - `.agents/commands/commit.md` — Conventional Commits, `-F .gh-commit-body.md`, standalone `Context:` bullets, and Reserved / Workflow Commit Prefixes table.
    - `.github/PULL_REQUEST_TEMPLATE.md` — Standardized PR body SSOT (including `## Manual Owner Actions` -> `### After Merge` sync-script reminder).
    - `docs/REPO_AND_HOSTING_CONFIG.md` (Section 2) — Live required `Protect main` status checks.
- **PATTERN**: Existing shared preamble/safety rules in `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json:10` and `docs/AUTOMATION_WORKFLOW.md:86-93`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Include zero personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`), zero `projectId` strings, zero `WhoisChecker` hardcoding, and zero harness-specific subagent syntax (`invoke_subagent`, `TypeName:`, `Workspace:`, `Model: "flash"`).
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('.agents/automations/runbooks/_shared.md','utf8'); for(const t of ['Preamble & Operating Rules','CRITICAL COMMAND-LINE SAFETY RULE','AGENTS.md','docs/agents/testing.md','.agents/commands/commit.md','.github/PULL_REQUEST_TEMPLATE.md']) if(!s.includes(t)) process.exit(1);"`
- **SATISFIES**: AC #1 (shared runbook + SSOT pointers + centralized subagent/output rules)

### 2. CREATE `.agents/automations/runbooks/issue-planner.md`

- **IMPLEMENT**: Extract the role-specific Steps 1–6 for **Issue Planner** (`automation-issue-planner`) into clean, readable Markdown, referencing `_shared.md` and repo SSOTs instead of duplicating repo-wide rules:
  - **Role & Hard Safety Rules**: Never use `git -C` with `BypassSandbox: true`; write commit bodies only to `.agents/plans/.gh-commit-body.md`.
  - **Step 1 — Pre-flight Guards**: `gh pr list --state open --json number,title,url --limit 10` (exit with `Guard: Open PR exists. Skipping.` if non-empty); `gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url` (exit with `Guard: Active pipeline lock or queued plan-ready issue exists. Skipping.` if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `implemented`, or `plan-ready`).
  - **Step 2 — Ensure Clean `main`, Sync & Select Next Unplanned Issue**: Strict 4-tier priority queue (`priority` + `ready-for-plan`, `priority`, `ready-for-plan`, remaining open unplanned; tie-break lowest number / earliest `createdAt`); unconditional `git symbolic-ref --short HEAD` + `git status -s` (stop cleanly if dirty, even on `main`); `git checkout main` if needed; `git pull --ff-only`; `git ls-files .agents/plans` (if `.agents/plans/issue-<number>-*.md` already exists, swap to `plan-ready` removing `ready-for-plan` and exit cleanly).
  - **Step 3 — Claim Issue Early**: `gh issue edit <number> --add-label "planning-in-progress"` (`BypassSandbox: true`).
  - **Step 4 — Generate Implementation Plan**: Read `.agents/skills/piv-plan-implementation/SKILL.md`, `AGENTS.md`, relevant `docs/agents/*.md`, affected modules, and existing tests; write `.agents/plans/issue-<number>-<kebab-slug>.md` with `OPEN QUESTIONS / ASSUMPTIONS`, requiring offline mocking per `docs/agents/testing.md`, the 4 standard validations from `AGENTS.md`/`docs/agents/testing.md`, and the 2-tier verification split per `docs/agents/planning.md` (`Agent-Runnable Verification` vs `External / Manual Owner Steps`: `Before Merge` / `After Merge` or `None`, noting `.agents/automations/**` sync reminder per `.github/PULL_REQUEST_TEMPLATE.md`).
  - **Step 5 — Stage, Commit, and Push Plan**: Write commit message to `.agents/plans/.gh-commit-body.md` following `.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table); run `git add .agents/plans/issue-<number>-<kebab-slug>.md`, `git commit -F .agents/plans/.gh-commit-body.md`, and `git push origin main` as separate commands. On unrecoverable error in Steps 4–5: swap `planning-in-progress` → `automation-failed`, post plain single-line `gh issue comment <number> --body "..."`, exit.
  - **Step 6 — Release Lock & Announce**: `gh issue edit <number> --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"` and plain single-line confirmation comment `gh issue comment <number> --body "Implementation plan committed to .agents/plans/issue-<number>-<kebab-slug>.md and issue marked plan-ready."`.
- **PATTERN**: `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json:10`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep exact command shapes that match the Issue Planner's `access_grants` (`git commit -F .agents/plans/.gh-commit-body.md`, `git push origin main`, plain single-line `gh issue comment <number> --body "..."` with no backticks or `$`). Do NOT duplicate repo-wide validation/commit/PR prose that lives in `AGENTS.md`, `docs/agents/*.md`, or `.agents/commands/commit.md`. Zero `Sidecar` wording and zero `WhoisChecker`.
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/runbooks/issue-planner.md','utf8'); for(const t of ['git symbolic-ref --short HEAD','git status -s','git commit -F .agents/plans/.gh-commit-body.md','git push origin main','Agent-Runnable Verification','External / Manual Owner Steps']) if(!s.includes(t)) process.exit(1);"`
- **SATISFIES**: AC #1 (role runbook + DRY SSOT pointers), AC #2 (automation naming)

### 3. CREATE `.agents/automations/runbooks/issue-implementer.md`

- **IMPLEMENT**: Extract the role-specific Steps 1–7 for **Issue Implementer** (`automation-issue-implementer`) into clean Markdown, referencing `_shared.md` and repo SSOTs:
  - **Role & Hard Safety Rules**: Never use `git -C` for `git push`; use `git -C worktrees/issue-<NUMBER>-<slug>` ONLY for granted worktree operations (`status`, `status -s`, `diff`, `diff --stat`, `log`, `add -A`, `commit -F .gh-commit-body.md`); write commit/PR/comment payloads to `worktrees/issue-<NUMBER>-<slug>/.gh-{commit,pr,fail,done}-body.md`; **do NOT run `piv-review-changes`** (independent automated review runs in the PR Review & Fix automation).
  - **Step 1 — Pre-flight Guards**: Core 1a open-PR guard; Core 1b lock guard (`automation-failed`, `in-progress`, `planning-in-progress`, `implemented`); Core 2 require `plan-ready` (prefer `priority`, tie-break lowest number / earliest `createdAt` → `<NUMBER>`).
  - **Step 2 — Claim Issue Early**: `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"`.
  - **Step 3 — Ensure Clean `main`, Sync & Load Plan**: `git symbolic-ref --short HEAD` + `git status -s` (if dirty: single-line failure comment, swap `in-progress` → `automation-failed`, stop); `git checkout main` if needed; `git pull --ff-only`; read `AGENTS.md` and `.agents/plans/issue-<NUMBER>-*.md` (if missing: single-line comment, swap to `automation-failed`, exit).
  - **Step 4 — Isolated Worktree & Branch**: Branch `(?:feat|fix)/issue-<NUMBER>-<slug>`, `git worktree prune`, `git worktree add -B <branch> worktrees/issue-<NUMBER>-<slug> main`.
  - **Step 5 — Sequential Phase Execution**: Execute Phases 1..N sequentially inside `worktrees/issue-<NUMBER>-<slug>` with compact phase summaries and offline unit-test mocks per `docs/agents/testing.md`; run per-phase `tsc`, `lint`, and `test` using `_shared.md`'s worktree validation pattern (and `build` on the final phase); wait for Phase K before Phase K+1; do NOT run `piv-review-changes`. On unrecoverable failure: write `.gh-fail-body.md`, `gh issue comment <NUMBER> --body-file ...`, swap `in-progress` → `automation-failed`, `git worktree remove --force worktrees/issue-<NUMBER>-<slug>`, stop.
  - **Step 6 — Stage, Commit, Push, and Open Draft PR**: Write `.gh-commit-body.md` per `.agents/commands/commit.md`; stage & commit via `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md`. After committing, read `.github/PULL_REQUEST_TEMPLATE.md` (including HTML comments) as SSOT and write `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` applying Implementer runtime bindings: `Closes #<NUMBER>` under `## Linked Issue`, carrying forward external steps from the plan's `External / Manual Owner Steps` into `## Manual Owner Actions`, and recording autonomous Issue Implementer execution + local verification results (without claiming human review yet) under `## AI Assistance Disclosure`. Push from repo root (`git push -u origin <branch>`, NO `-C`) and open Draft PR (`gh pr create --draft --base main --head <branch> --title "<type>: <sanitized title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`, omitting `(#<NUMBER>)` from title). On push or PR-creation failure: write `.gh-fail-body.md`, post comment via `--body-file`, swap `in-progress` → `automation-failed`, remove worktree with `--force`, stop.
  - **Step 7 — Complete & Clean Up**: `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "implemented"`, write Draft PR URL note to `.gh-done-body.md`, post via `gh issue comment <NUMBER> --body-file ...`, and remove worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>`.
- **PATTERN**: `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json:10`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep exact worktree paths and command shapes matching Implementer `access_grants`; do NOT reference `sync-automations.ps1` directly inside the Implementer runbook (that reminder lives in `.github/PULL_REQUEST_TEMPLATE.md` SSOT and the issue plan's `External / Manual Owner Steps`, preserving the existing governance invariant that Implementer doesn't invoke `sync-automations.ps1`). Zero `Sidecar` wording and zero `WhoisChecker`.
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/runbooks/issue-implementer.md','utf8'); for(const t of ['gh pr create --draft','.github/PULL_REQUEST_TEMPLATE.md','piv-review-changes','.gh-fail-body.md','commit -F .gh-commit-body.md']) if(!s.includes(t)) process.exit(1);"`
- **SATISFIES**: AC #1 (role runbook + DRY SSOT pointers), AC #2 (automation naming)

### 4. CREATE `.agents/automations/runbooks/pr-review-and-fix.md`

- **IMPLEMENT**: Extract the role-specific Steps 1–6 for **PR Review & Fix** (`automation-pr-review-and-fix`) into clean Markdown, referencing `_shared.md` and repo SSOTs, and upgrading the idempotency marker:
  - **Hard Prohibitions**: NEVER run `gh pr checkout`, NEVER write `.claude/code-reviews/`, NEVER call `gh pr review` (GitHub rejects self-reviews with HTTP 422), NEVER call `gh pr merge`, NEVER call `gh issue create`, NEVER call `gh label create`, NEVER run `npm install`, NEVER use `git -C` for `git push` or `--force`.
  - **Step 1 — Strict Target-PR Gate**:
    - `gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10` → require `isDraft === true`, `baseRefName === "main"`, `headRefName` matching `^(feat|fix)/issue-[0-9]+-`; extract `<PR>` and `<ISSUE_NUM>`. Exit cleanly if none match (skips ready PRs and `release-please` PRs).
    - `gh issue list --state open --limit 100 --json number,title,labels,url` → exit cleanly if any open issue has `automation-failed`, `in-progress`, or `planning-in-progress`, or if `#<ISSUE_NUM>` is not open with label `implemented`.
    - `git worktree list --porcelain` → exit cleanly if any active worktree under `worktrees/` exists.
    - `gh pr view <PR> --json comments,headRefOid,mergeable` → **dual-marker idempotency check**: exit cleanly if any PR comment already contains `<!-- automation-review-v1:` **or** legacy `<!-- sidecar-review-v1:`. Capture `<HEAD_SHA>` from `headRefOid`.
    - Inspect `mergeable`: `UNKNOWN` → exit cleanly to retry next tick; `CONFLICTING` → fail closed (`git fetch origin <headRefName>`, `git worktree prune`, `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>`, write blocking `.gh-review-body.md` containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`, post via `gh pr comment <PR> --body-file ...`, `gh issue edit <ISSUE_NUM> --add-label "automation-failed"`, remove worktree with `--force`, exit).
  - **Step 2 — CI-Aware Gate**: Read required `Protect main` status checks from `docs/REPO_AND_HOSTING_CONFIG.md` Section 2; check via `gh pr checks <PR>` (or `statusCheckRollup`); exit cleanly if any required check is pending/queued/in-progress; record failed required checks as verified High/Critical findings for Step 4; do NOT wait on or blindly block on informational `smoke` (note already-`FAILED` `smoke` under `Human Triage` and fix only if root cause is clearly inside PR diff).
  - **Step 3 — Isolated Worktree, Crash Guard & Gitignore Safety**: `git fetch origin main`, `git fetch origin <headRefName>`, `git worktree prune`, `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>`. Crash Guard: `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s`; if any subject starts with `fix(review):`, fail closed (`<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`, `automation-failed` on `#<ISSUE_NUM>`, remove worktree, exit). Write review/commit markdown only to `worktrees/review-pr-<PR>/.gh-review-body.md` and `.gh-commit-body.md`; always remove worktree with `--force` on both success and failure paths.
  - **Step 4 — Structured Review & 3-Tier Severity Merge Bar**: Read `AGENTS.md`, relevant `docs/agents/*.md`, `.agents/plans/issue-<ISSUE_NUM>-*.md`, `.agents/skills/piv-review-pr/SKILL.md`, and `.agents/skills/piv-fix-review-findings/SKILL.md` (overriding interactive pauses, `gh pr checkout`, `.claude/code-reviews/`, `gh issue create`, `gh pr review`). Capture diff (`gh pr diff <PR>` / `git -C worktrees/review-pr-<PR> diff origin/main...HEAD`), run clean-context read-only review returning severity-ranked `file:line` findings before any single surgical fix pass. 3 tiers: **Auto-Fix** (max 1 pass committed as `fix(review): <concise summary>`: verified Critical/High including failing required CI checks + surgical low-risk in-scope Medium + unit tests per `docs/agents/testing.md`); **Human Triage** (PR comment only, never `gh issue create`: out-of-scope Medium, untouched files, external `smoke`, plan tradeoffs, `AGENTS.md` `Ask first` boundaries); **Drop** (Low/Nits).
  - **Step 5 — Post-Fix Diff Hygiene & 4 Validations**: If edits were applied in Step 4 (fixes legacy `"Step 5"` typo), inspect `git -C worktrees/review-pr-<PR> diff` and `status -s` and reject newly introduced `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `.skip` / `it.skip` / `describe.skip`, or prohibited edits to version/changelog files per `AGENTS.md`; run all 4 validations targeting `worktrees/review-pr-<PR>` per `_shared.md`; if clean & green, write `.gh-commit-body.md` per `.agents/commands/commit.md` (retaining `fix(review):` prefix for Step 3 Crash Guard), stage (`add -A`), commit (`commit -F .gh-commit-body.md`), push from repo root (`git push origin <headRefName>`, NO `-C`, NO `--force`), and refresh `<HEAD_SHA>` via `git -C worktrees/review-pr-<PR> rev-parse HEAD`. If zero edits were made AND Step 2 required CI checks already passed on exact `headRefOid`, skip redundant local re-run; otherwise run all 4 validations before promoting.
  - **Step 6 — Fail-Closed vs. Ready Promotion (GitHub Self-Review Rule)**: Emit standard marker `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=<ready|fixed-ready|blocked> -->`. Fail-Closed (`outcome=blocked`): do NOT push broken edits, do NOT call `gh pr ready`, post blocking `.gh-review-body.md`, `gh issue edit <ISSUE_NUM> --add-label "automation-failed"`, remove worktree with `--force`. Clean Pass (`outcome=ready` or `outcome=fixed-ready` with refreshed `<HEAD_SHA>`): post concise review summary via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md`, promote via `gh pr ready <PR>`, remove worktree with `--force`.
- **PATTERN**: `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json:10`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Must explicitly include BOTH `<!-- automation-review-v1:` (new emitted + checked marker) AND `<!-- sidecar-review-v1:` (legacy checked-only marker in Step 1) per AC #2. Keep every `NEVER ...` rule and exact `access_grants`-compatible command shape intact.
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/runbooks/pr-review-and-fix.md','utf8'); for(const t of ['<!-- automation-review-v1:','<!-- sidecar-review-v1:','fix(review):','docs/REPO_AND_HOSTING_CONFIG.md','gh pr ready','HTTP 422','CONFLICTING']) if(!s.includes(t)) process.exit(1);"`
- **SATISFIES**: AC #1 (role runbook), AC #2 (dual idempotency marker + automation naming)

### 5. CREATE Fresh Thin-Trigger `automation.template.json` Files & REMOVE Legacy `sidecar.template.json` Folders

- **IMPLEMENT**:
  - Create the 3 fresh thin-trigger JSON templates following Pattern 1 above:
    1. `.agents/automations/antigravity/automation-issue-planner/automation.template.json`:
       - `display_name`: `"Automation: Issue Planner"`
       - `description`: `"Every 10th minute of the hour (Europe/Vilnius), checks pre-flight guards, claims the next unplanned GitHub issue with planning-in-progress, writes a one-pass implementation plan with 2-tier verification to .agents/plans/, commits and pushes to main, and swaps to plan-ready."`
       - `args[5]`: thin trigger pointing to `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and `${REPO_PATH}/.agents/automations/runbooks/issue-planner.md`.
       - `agent_permissions`: **exact verbatim copy** of `github-issue-implementation-plan-generator/sidecar.template.json:14-39` (19 `access_grants`).
    2. `.agents/automations/antigravity/automation-issue-implementer/automation.template.json`:
       - `display_name`: `"Automation: Issue Implementer"`
       - `description`: `"Every 30th minute of the hour (Europe/Vilnius), checks pre-flight guards, claims the next plan-ready issue as in-progress, executes plan phases sequentially in an isolated worktree, opens a Draft PR with the standardized evidence-first PR body for automated PR review, and relabels implemented."`
       - `args[5]`: thin trigger pointing to `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and `${REPO_PATH}/.agents/automations/runbooks/issue-implementer.md`.
       - `agent_permissions`: **exact verbatim copy** of `plan-ready-issue-implementer/sidecar.template.json:14-60` (40 `access_grants`).
    3. `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json`:
       - `display_name`: `"Automation: PR Review & Fix"`
       - `description`: `"Every 50th minute of the hour (Europe/Vilnius), reviews the active automation Draft PR in an isolated worktree after required CI checks complete, applies at most one surgical fix pass for verified Critical/High/in-scope Medium issues, posts a structured review comment with idempotency marker, and promotes passing PRs via gh pr ready (or fails closed to Draft + automation-failed)."`
       - `args[5]`: thin trigger pointing to `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and `${REPO_PATH}/.agents/automations/runbooks/pr-review-and-fix.md`.
       - `agent_permissions`: **exact verbatim copy** of `pr-review-and-fix/sidecar.template.json:14-50` (30 `access_grants`).
  - Remove the 3 legacy folders & files completely:
    - `.agents/automations/antigravity/github-issue-implementation-plan-generator/`
    - `.agents/automations/antigravity/plan-ready-issue-implementer/`
    - `.agents/automations/antigravity/pr-review-and-fix/`
- **PATTERN**: Existing templates `sidecar.template.json` (`L1-61`) and Pattern 1 above.
- **IMPORTS**: N/A (JSON)
- **GOTCHA**: Diff the `agent_permissions` blocks against the legacy files before deleting them to guarantee **0 byte drift** in `workspace_uris` and `access_grants`. Verify each `args[5]` explicitly says `read_file` and `always from ${REPO_PATH}, never from a PR worktree`, contains zero `Sidecar` / `sidecar` wording, and stays strictly concise (`< 900` chars).
- **VALIDATE**: `node -e "const fs=require('fs'); for(const [id,dn,rb] of [['automation-issue-planner','Automation: Issue Planner','issue-planner.md'],['automation-issue-implementer','Automation: Issue Implementer','issue-implementer.md'],['automation-pr-review-and-fix','Automation: PR Review & Fix','pr-review-and-fix.md']]){const j=JSON.parse(fs.readFileSync('.agents/automations/antigravity/'+id+'/automation.template.json','utf8')); if(j.display_name!==dn||j.args.length!==6||j.args[5].length>900||!j.args[5].includes('_shared.md')||!j.args[5].includes(rb)) process.exit(1);}"`
- **SATISFIES**: AC #1 (thin trigger), AC #2 (3 fresh `automation.template.json` folders & display names)

### 6. UPDATE `.agents/automations/antigravity/sync-automations.ps1`

- **IMPLEMENT**: Refactor `sync-automations.ps1` (`L1-239`) with:
  - **Parameters (`L3-13`):**
    - Keep `$TargetDir = (Join-Path $HOME '.gemini' 'config' 'sidecars')` (Antigravity adapter path), `$ConfigPath = (Join-Path $HOME '.gemini' 'config' 'config.json')`, `$RepoPath = ''`, `$CronZone = 'Europe/Vilnius'`.
    - Rename `$Sidecar1Model` → `$PlannerModel = 'gemini-4-neon-high'`, `$Sidecar2Model` → `$ImplementerModel = 'gemini-4-neon-medium'`, `$Sidecar3Model` → `$ReviewerModel = 'gemini-4-neon-high'`.
    - Replace `[switch]$SkipEnableInConfig` with `[switch]$DisableAll` and `[switch]$SkipConfigSync`.
  - **Automation table (`L105-121`):** Update IDs to `'automation-issue-planner'` (`$PlannerModel`, `:10`), `'automation-issue-implementer'` (`$ImplementerModel`, `:30`), `'automation-pr-review-and-fix'` (`$ReviewerModel`, `:50`).
  - **Backup directory (`L123-151`):**
    - Rename `'sidecars-backups'` → `'automations-backups'`.
    - Back up existing `Join-Path $TargetDir $auto.Id 'sidecar.json'` (Antigravity runtime filename) and, when `-not $SkipConfigSync -and (Test-Path -LiteralPath $ConfigPath)`, back up `$ConfigPath`.
  - **Template render (`L153-176`):**
    - Read `Join-Path $PSScriptRoot $auto.Id 'automation.template.json'`.
    - Keep 3-placeholder expansion (`${REPO_PATH}`, `${MODEL}`, `${CRON}`), UTF-8 no-BOM write to `Join-Path $TargetDir $auto.Id 'sidecar.json'`, and JSON re-read validation.
  - **Safe state-preserving `config.json` sync (`L178-239`):**
    - Guard block with `if (-not $SkipConfigSync)`.
    - Keep Antigravity's `$config['sidecars']` dictionary key (runtime adapter boundary).
    - **Broad `projectId` inheritance:** First scan `$automations | ForEach-Object { $_.Id }` in `$sidecarsMap`; if still empty, scan all remaining keys in `($sidecarsMap.Keys | Sort-Object)` so any existing bound entry in `$config['sidecars']` (including legacy IDs before owner cleanup) provides `$inheritedProjectId`.
    - **State-preserving `enabled` (default `$false`):**
      - If `$DisableAll`: set `$entry['enabled'] = $false`.
      - Else if `$entry.Contains('enabled') -and ($entry['enabled'] -is [bool])`: preserve `$entry['enabled']` unchanged.
      - Else (new or non-boolean entry): set `$entry['enabled'] = $false`.
    - Track `$summaryRows` (Id, Model, Enabled, ProjectId) for every synced automation (when `-SkipConfigSync`, record `Enabled = 'skipped'` and `ProjectId = 'skipped'`).
    - Update missing-`projectId` warning text to `"The following synced automations do not yet have a projectId bound: ..."` (removing `"enabled sidecars"`).
  - **End-of-run summary:** Print a concise summary listing each automation's `Id`, `Model`, and resulting `enabled` state (`true` / `false` / `skipped`), plus `projectId` binding status.
- **PATTERN**: `.agents/automations/antigravity/sync-automations.ps1:1-239`
- **IMPORTS**: N/A (PowerShell 7 `#Requires -Version 7.0`, `Set-StrictMode -Version Latest`)
- **GOTCHA**:
  - Do NOT leave `$entry['enabled'] = $true` anywhere in the script (never auto-enable!).
  - Under `Set-StrictMode -Version Latest`, guard empty `$sidecarsMap.Keys` before iterating or sorting, and avoid indexing missing hashtable keys without `.Contains(...)`.
  - Keep `"sidecar"` strictly limited to the Antigravity runtime adapter boundary (`$TargetDir` default, rendered `sidecar.json`, `$config['sidecars']`).
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/antigravity/sync-automations.ps1','utf8'); for(const t of ['$PlannerModel','$ImplementerModel','$ReviewerModel','$DisableAll','$SkipConfigSync','automations-backups','automation.template.json','automation-issue-planner','automation-issue-implementer','automation-pr-review-and-fix']) if(!s.includes(t)) process.exit(1); for(const f of ['$Sidecar1Model','$Sidecar2Model','$Sidecar3Model','$SkipEnableInConfig','sidecars-backups','sidecar.template.json',\"['enabled'] = $true\"]) if(s.includes(f)) process.exit(1);"`
- **SATISFIES**: AC #2 (adapter boundary + template filename), AC #3 (safe state-preserving sync, new params, broad `projectId` inheritance, summary)

### 7. UPDATE `.agents/automations/README.md`

- **IMPLEMENT**: Update `.agents/automations/README.md` (`L1-89`) to document:
  - Updated directory tree under `## Layout`: `.agents/automations/runbooks/` (`_shared.md`, `issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`) and `.agents/automations/antigravity/automation-{issue-planner,issue-implementer,pr-review-and-fix}/automation.template.json`.
  - Updated `## Antigravity Automation Inventory` table (`Automation ID`, `Display Name`, `Schedule`, `Role`, `Runbook`, `Default Model`).
  - Concise **Antigravity Runtime Adapter Note** explaining why the local sync target (`~/.gemini/config/sidecars/<id>/sidecar.json` and `config.json`'s `"sidecars"` key) retains Antigravity's runtime `"sidecar"` schema name while repo templates, runbooks, and docs use `"automation"`.
  - Updated `## Human Air-Gap Sync Workflow`: `-PlannerModel`, `-ImplementerModel`, `-ReviewerModel`, `-DisableAll`, `-SkipConfigSync`, `automations-backups`, state-preserving `enabled` behavior (new entries default to `false` / disabled), `projectId` inheritance, and one-time cutover cleanup instructions (removing legacy automations in the Antigravity UI).
- **PATTERN**: `.agents/automations/README.md:1-89`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Zero personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`) or real `projectId` values (checked by `tests/governance/automations-templates.test.ts` Test 3).
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/README.md','utf8'); for(const t of ['runbooks/_shared.md','automation-issue-planner','Automation: Issue Planner','-PlannerModel','-DisableAll','-SkipConfigSync','automations-backups']) if(!s.includes(t)) process.exit(1);"`
- **SATISFIES**: AC #1 (runbook docs), AC #2 (naming cutover + adapter note), AC #3 (sync script docs)

### 8. UPDATE `scripts/count-sloc.mjs` and `tests/governance/count-sloc.test.ts`

- **IMPLEMENT**:
  - In `scripts/count-sloc.mjs` (`L49`): update `AUTOMATION_TEMPLATE_REGEX` from `/^\.agents\/automations\/.+sidecar\.template\.json$/i` to `/^\.agents\/automations\/.+automation\.template\.json$/i`.
  - In `tests/governance/count-sloc.test.ts` (`L292`): update synthetic fixture path from `'.agents/automations/antigravity/daily.sidecar.template.json'` to `'.agents/automations/antigravity/automation-daily/automation.template.json'`, and verify `.agents/automations/runbooks/_shared.md` (if added to a test case or checked separately) classifies as `docsAgents` without inflating `agenticLayer.automations` (and legacy `sidecar.template.json` is not counted as an automation template). Adjust `metrics.categories.docsAgents.files` count if adding fixture files to the existing test, or add a dedicated focused `it(...)` test so existing assertions stay crystal-clear.
- **PATTERN**: `scripts/count-sloc.mjs:46-50` and `tests/governance/count-sloc.test.ts:285-325`
- **IMPORTS**: Existing imports unchanged.
- **GOTCHA**: Keep `metrics.agenticLayer.automations` counting strictly the 3 `automation.template.json` files (not the 4 runbook `.md` files), so the repo's SLOC report accurately shows `Automation Templates (.agents/automations/): 3`.
- **VALIDATE**: `node --test tests/governance/count-sloc.test.ts`
- **SATISFIES**: AC #2 (`scripts/count-sloc.mjs` and `tests/governance/count-sloc.test.ts`)

### 9. UPDATE `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**: Refactor `tests/governance/automations-templates.test.ts` (`L1-985`) to match the thin-trigger + runbooks + naming cutover + safe sync contract while preserving 100% of security and grant rigor:
  - **Rename types & symbols:** `SidecarAgentPermissions` → `AutomationAgentPermissions`, `SidecarTemplate` → `AutomationTemplate`, `straySidecars` → `strayRenderedConfigs`, `sidecar1Allowed/Rejected` → `plannerAllowed/Rejected`, `sidecar2Allowed/Rejected` → `implementerAllowed/Rejected`, `sidecar3Allowed/Rejected` → `reviewerAllowed/Rejected`, test descriptions from `Sidecar 1/2/3` → `Issue Planner` / `Issue Implementer` / `PR Review & Fix`.
  - **Test 1 (`L154-171`, expected files & stray check):** Update `EXPECTED_AUTOMATION_FILES` to include `.agents/automations/README.md`, `.agents/automations/antigravity/sync-automations.ps1`, all 4 runbooks under `.agents/automations/runbooks/` (`_shared.md`, `issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`), and the 3 new `automation-*/automation.template.json` files. Assert zero stray `sidecar.json` AND zero legacy `sidecar.template.json` files exist under `.agents/automations/antigravity/`.
  - **Test 2 (`L173-229`, Antigravity schedule schema):** Verify all `automation.template.json` files match exact `display_name`s (`Automation: Issue Planner`, `Automation: Issue Implementer`, `Automation: PR Review & Fix`), 6-element `args`, `workspace_uris`, non-empty `access_grants`, and zero `${LANGUAGE_SERVER_EXE}`.
  - **Test 3 (`L231-269`, sanitization hygiene):** Scan all `automation.template.json` files, `.agents/automations/README.md`, `sync-automations.ps1`, **and all `.agents/automations/runbooks/*.md` files** for forbidden personal OS paths and `projectId` leaks.
  - **Tests 4–6 (`L271-588`, role contracts & least-privilege grants):**
    - Assert each template's `args[5]` is a concise thin trigger (`<= 1200` chars) that points to `${REPO_PATH}/.agents/automations/runbooks/_shared.md` and its own role runbook (`issue-planner.md` / `issue-implementer.md` / `pr-review-and-fix.md`), enforces reading via `read_file` from `${REPO_PATH}` (never a PR worktree), includes `CRITICAL COMMAND-LINE SAFETY RULE` and `without stopping for user input`, and contains zero `Sidecar` references.
    - Assert role-specific high-signal workflow invariants against the corresponding runbook files (`_shared.md` + `issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`), including:
      - Planner runbook: dirty-tree stop, `git commit -F .agents/plans/.gh-commit-body.md`, `git push origin main`, `Agent-Runnable Verification`, `External / Manual Owner Steps`, SSOT pointers (`docs/agents/testing.md`, `.agents/commands/commit.md`), zero `WhoisChecker`.
      - Implementer runbook: `gh pr create --draft`, `.github/PULL_REQUEST_TEMPLATE.md` SSOT pointer, `/do not run piv-review-changes/i`, `.gh-fail-body.md`, `commit -F .gh-commit-body.md`, zero `WhoisChecker`, zero direct `sync-automations.ps1` invocation.
      - Reviewer runbook: BOTH `<!-- automation-review-v1:` AND legacy `<!-- sidecar-review-v1:` (dual-marker compatibility), `docs/REPO_AND_HOSTING_CONFIG.md`, `fix(review):`, `CONFLICTING`, `gh pr ready`, all 7 `/never\b[^.]*.../i` prohibitions, zero `WhoisChecker`.
    - Keep **every single** `access_grants` requirement and exclusion assertion intact across all 3 templates!
  - **Tests 7–8 (`L590-828`, global grant safety & dual-regex command simulation):** Keep 100% of grant regex hygiene and POSIX/Windows dual-semantics simulation tests intact (using updated template paths and `planner`/`implementer`/`reviewer` variable names; update sample commit title strings at `L731-732`, `L740` from `'harden sidecar templates'` to `'harden automation templates'`).
  - **Test 9 (`L830-876`, `sync-automations.ps1` static contract):**
    - Require: `#Requires -Version 7.0`, `$TargetDir`, `$ConfigPath`, `$RepoPath`, `$PlannerModel`, `$ImplementerModel`, `$ReviewerModel`, `$CronZone`, `$DisableAll`, `$SkipConfigSync`, `ToLowerInvariant()`, `GetUnresolvedProviderPathFromPSPath($TargetDir)`, `ConvertFrom-Json`, `automations-backups`, `automation.template.json`, `automation-issue-planner`, `automation-issue-implementer`, `automation-pr-review-and-fix`, `projectId`, `$sidecarsMap.Keys`, `${REPO_PATH}`, `${MODEL}`, `${CRON}`, `\\$\\{(REPO_PATH|MODEL|CRON)\\}`, and safe default-disabled logic (`$entry['enabled'] = $false`, `-is [bool]`).
    - Forbid legacy & unsafe tokens: `Resolve-LanguageServerExe`, `$LanguageServerExe`, `ANTIGRAVITY_LANGUAGE_SERVER_EXE`, `LANGUAGE_SERVER_EXE`, `$Sidecar1Model`, `$Sidecar2Model`, `$Sidecar3Model`, `$SkipEnableInConfig`, `sidecars-backups`, `sidecar.template.json`, `$entry['enabled'] = $true`.
  - **Test 10 (`L878-938`, `.github/PULL_REQUEST_TEMPLATE.md`):** Keep intact.
  - **Test 11 (`L940-984`, shared preamble & harness-agnostic checks):** Assert shared preamble/output-style/safety tokens in `.agents/automations/runbooks/_shared.md`, assert zero hardcoded harness subagent plumbing (`invoke_subagent`, `TypeName:`, `Workspace:`, `Model: "..."`) across **both** all 3 `automation.template.json` files and all 4 `.agents/automations/runbooks/*.md` files, and assert zero `${LANGUAGE_SERVER_EXE}` regressions.
- **PATTERN**: `tests/governance/automations-templates.test.ts:1-985`
- **IMPORTS**: Existing `node:assert/strict`, `node:fs`, `node:path`, `node:test` imports unchanged.
- **GOTCHA**: Run `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm test` right after Task 9 to prove the Phase 1 boundary is 100% green before moving to Phase 2.
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1, AC #2, AC #3 (complete offline contract verification)

### 10. UPDATE `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**: Update `docs/AUTOMATION_WORKFLOW.md` (`L1-255`) for the thin-trigger + runbook architecture, clean `automation` naming, dual idempotency marker, and safe `sync-automations.ps1`:
  - Replace `Sidecar 1` / `Sidecar 2` / `Sidecar 3` / `sidecars` / `sidecar` with role-based automation names (`Issue Planner`, `Issue Implementer`, `PR Review & Fix`, `automations`) across Sections 1–5, including the Mermaid state diagram (`L17-35`), concurrency table (`L57-64`), label catalog (`L72-80`), Section 4 specifications (`L84-221`), and Section 5 operations (`L225-255`).
  - Document the **Thin-Trigger + Markdown Runbook Architecture** (`.agents/automations/runbooks/{_shared,issue-planner,issue-implementer,pr-review-and-fix}.md`, trusted-root read rule, and SSOT pointers) and the **Antigravity Runtime Adapter Note** (explaining why `~/.gemini/config/sidecars/<id>/sidecar.json` and `config.json`'s `"sidecars"` key remain at the Antigravity adapter boundary).
  - Update automation IDs (`automation-issue-planner`, `automation-issue-implementer`, `automation-pr-review-and-fix`), template filenames (`automation.template.json`), display names (`Automation: Issue Planner`, `Automation: Issue Implementer`, `Automation: PR Review & Fix`), and sync parameters (`-PlannerModel`, `-ImplementerModel`, `-ReviewerModel`, `-DisableAll`, `-SkipConfigSync`, `automations-backups`, default `enabled: false` preservation).
  - Update PR review idempotency marker references (`L62`, `L182`, `L185`, `L195`, `L215`, `L218`, `L229`, `L233`) from `<!-- sidecar-review-v1:` to `<!-- automation-review-v1:` while explicitly documenting backward-compatible read detection of legacy `<!-- sidecar-review-v1:` comments.
- **PATTERN**: `docs/AUTOMATION_WORKFLOW.md:1-255`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: `tests/governance/commit-msg-validator.test.ts:624-637` asserts that `docs/AUTOMATION_WORKFLOW.md` contains all 6 of these exact tokens — **MUST PRESERVE ALL 6**:
  1. `.agents/plans/.gh-commit-body.md`
  2. `git commit -F .agents/plans/.gh-commit-body.md`
  3. `commit -F .gh-commit-body.md`
  4. `scripts/validate-commit-msg.mjs`
  5. `sync-automations.ps1`
  6. `npm run hooks:install`
- **VALIDATE**: `node --test tests/governance/commit-msg-validator.test.ts`
- **SATISFIES**: AC #1, AC #2, AC #3 (architecture & operations SSOT doc sync)

### 11. UPDATE `docs/agents/planning.md`, `docs/agents/security.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `.agents/commands/commit.md`

- **IMPLEMENT**:
  - `docs/agents/planning.md` (`L19`, `L37`, `L38`): rename `autonomous planner sidecar` / `Planner sidecar` → `Issue Planner automation`.
  - `docs/agents/security.md` (`L47-50`):
    - `L47`: `.agents/automations/` (`automation.template.json` templates and `.agents/automations/runbooks/*.md` runbooks).
    - `L48`: retain `~/.gemini/config/sidecars/` explicitly labeled as Antigravity's live runtime sidecar directory + `~/.gemini/config/config.json`.
    - `L50`: rename `Autonomous PR review sidecars (pr-review-and-fix)` → `Autonomous PR Review & Fix automation (automation-pr-review-and-fix)`.
  - `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`:
    - `L14`: rename `**Sidecar coordination note:**` and `scheduled automation sidecars` / `sidecars` → `**Automation coordination note:**` and `scheduled automations` / `automations`.
    - `L164`: rename `pause issue sidecars` → `pause issue automations`.
    - Leave historical completed task notes (`L204-205`, `L267`) accurate to what merged in Issue `#16`/`#76` (or add a brief parenthetical `superseded by Issue #80` only if needed; avoid rewriting historical facts).
  - `.agents/commands/commit.md` (`L62`): rename `Sidecar 3's Crash Guard` → `PR Review & Fix automation's Crash Guard`.
- **PATTERN**: Exact lines noted in `CONTEXT REFERENCES` above.
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Do not modify any historical file in `.agents/plans/` or `docs/decisions/`. Keep `.agents/commands/commit.md`'s Reserved / Workflow Commit Prefixes table intact (`docs(plan):` and `fix(review):` rows unchanged).
- **VALIDATE**: `node -e "const fs=require('fs'); for(const [p,f] of [['docs/agents/planning.md',/sidecar/i],['.agents/commands/commit.md',/sidecar/i]]) if(f.test(fs.readFileSync(p,'utf8'))) process.exit(1);"`
- **SATISFIES**: AC #2 (active doc & command naming cutover)

### 12. UPDATE `.github/workflows/pr-hygiene.yml` and `.github/workflows/release-please.yml`

- **IMPLEMENT**:
  - `.github/workflows/pr-hygiene.yml` (`L5`): update comment `# changelog guards. Runs on Draft PRs so Sidecar 2/3 can verify checks early.` → `# changelog guards. Runs on Draft PRs so Issue Implementer and PR Review & Fix automations can verify checks early.`
  - `.github/workflows/release-please.yml` (`L5`): update comment `# - Core 1a intentionally pauses autonomous sidecars while a Release PR is open so a` → `# - Core 1a intentionally pauses autonomous issue automations while a Release PR is open so a`
- **PATTERN**: `.github/workflows/pr-hygiene.yml:1-6` and `.github/workflows/release-please.yml:1-8`
- **IMPORTS**: N/A (YAML comments only)
- **GOTCHA**: Comment-only edits — do NOT touch triggers, permissions, pinned SHAs, job names, or `$GITHUB_STEP_SUMMARY` steps!
- **VALIDATE**: `node --test tests/workflows/pr-hygiene-workflow.test.ts`
- **SATISFIES**: AC #2 (workflow comment naming cutover)

### 13. UPDATE `tests/governance/commit-msg-validator.test.ts`

- **IMPLEMENT**:
  - `L259`: update test title from `'enforces subject hygiene while allowing Sidecar 1 unparenthesized issue #N references'` → `'enforces subject hygiene while allowing Issue Planner unparenthesized issue #N references'`.
  - `L273-284`: rename local variable `sidecar1Valid` → `plannerValid` and body text `'...and sidecar -F handoff.'` → `'...and automation -F handoff.'` (keep `stagedFiles: ['.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md']` as a historical path fixture).
  - `L608`: update test title from `'AGENTS.md and docs/AUTOMATION_WORKFLOW.md document all 9 tags, hooks, and sidecar commit -F handoff'` → `'AGENTS.md and docs/AUTOMATION_WORKFLOW.md document all 9 tags, hooks, and automation commit -F handoff'`.
  - Leave `FIXTURE_913B495` (`L92`) untouched because it is a verbatim historical commit message fixture from commit `913b495`.
- **PATTERN**: `tests/governance/commit-msg-validator.test.ts:259-285` and `L608-638`
- **IMPORTS**: Existing imports unchanged.
- **GOTCHA**: Preserve all assertions at `L609-638`.
- **VALIDATE**: `node --test tests/governance/commit-msg-validator.test.ts`
- **SATISFIES**: AC #2 (`tests/governance/commit-msg-validator.test.ts` naming cutover)

---

## TESTING STRATEGY

All automated tests run strictly offline under `npm test` (`node --test` on Node 24 LTS) following `docs/agents/testing.md`:
- Zero live network calls, zero GitHub API calls, and zero reads/writes against live `~/.gemini/config/`.
- All new and updated governance tests use pure `node:fs` / `node:path` / `node:assert/strict` / `node:test` static contract assertions and deterministic in-memory fixtures.

### Unit / Governance Contract Tests
1. **`tests/governance/automations-templates.test.ts`:**
   - Verifies exact file inventory (4 runbooks + 3 `automation.template.json` + `README.md` + `sync-automations.ps1`) and zero stray `sidecar.json` or legacy `sidecar.template.json` files.
   - Validates Antigravity `2.41.1` 6-element `args` schema, exact new `display_name`s, and thin-trigger bounds + trusted-root `read_file` runbook pointers.
   - Enforces zero personal OS paths and zero `projectId` leaks across templates, runbooks, `README.md`, and `sync-automations.ps1`.
   - Verifies role workflow invariants in runbooks (including dual `<!-- automation-review-v1:` + legacy `<!-- sidecar-review-v1:` check in `pr-review-and-fix.md`), zero `WhoisChecker`, and zero hardcoded harness subagent syntax across templates and runbooks.
   - Preserves 100% of least-privilege `access_grants` checks and POSIX + Windows dual-semantics command grant simulations.
   - Verifies `sync-automations.ps1` static contract (new params, `automations-backups`, `automation.template.json`, default-disabled state preservation, broad `$sidecarsMap.Keys` `projectId` inheritance, absence of legacy params and `$entry['enabled'] = $true`).
2. **`tests/governance/count-sloc.test.ts`:**
   - Verifies `AUTOMATION_TEMPLATE_REGEX` matches `automation.template.json`, ignores legacy `sidecar.template.json` and `.agents/automations/runbooks/*.md`, and keeps runbooks classified under `docsAgents`.
3. **`tests/governance/commit-msg-validator.test.ts`:**
   - Verifies `docs/AUTOMATION_WORKFLOW.md` retains all 6 required commit-hygiene tokens and active test names use role-based automation naming.

### Edge Cases Covered
- Existing `config.json` with `enabled: true` on a re-sync → preserved as `true` (unless `-DisableAll` is passed).
- Existing `config.json` with `enabled: false` on a re-sync → preserved as `false`.
- Fresh `config.json` or new automation key missing `enabled` → initialized to `enabled: false` (never auto-enabled).
- Existing `config.json` containing only legacy automation keys with a `projectId` → inherited automatically by all 3 fresh `automation-*` entries.
- `-DisableAll` → forces `enabled: false` on all 3 repo automations without mutating unrelated entries in `$config['sidecars']`.
- `-SkipConfigSync` → skips reading, backing up, and modifying `$ConfigPath`, while still printing the end-of-run summary cleanly.
- In-flight Draft PR carrying a legacy `<!-- sidecar-review-v1:` comment → recognized and skipped by `pr-review-and-fix.md` without double-reviewing.

---

## VALIDATION COMMANDS & 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

Execute all 4 standard repo validation commands (from worktree root via `--prefix` / `-p` during automated implementation, or repo root locally):

```bash
npx tsc --noEmit --incremental false
npm run lint
npm test
npm run build
```

Additional local offline probes (strictly read-only or isolated inside a throwaway temp directory — **NEVER** touching live `~/.gemini/config/`):
1. **Isolated temp-directory `sync-automations.ps1` behavioral smoke probe** (if `pwsh` is available in the execution environment; uses `$env:TEMP` only and cleans up immediately):
   - Seed a throwaway temp `config.json` containing a legacy key `github-issue-implementation-plan-generator` with `projectId: "proj-test-123"` and `enabled: true`, plus `automation-issue-planner` absent.
   - Run `sync-automations.ps1` pointing `-TargetDir` and `-ConfigPath` to the temp dir; assert:
     - All 3 `sidecar.json` files render valid JSON with zero unexpanded `${...}` placeholders.
     - All 3 new entries in temp `config.json` inherit `projectId: "proj-test-123"` AND default to `enabled: false`.
   - Re-run after setting `automation-issue-planner.enabled = $true` in temp `config.json`; assert `enabled: true` is preserved while the other 2 remain `false`, and an `automations-backups/<timestamp>` folder is created.
   - Re-run with `-DisableAll`; assert all 3 become `enabled: false`.
   - Re-run with `-SkipConfigSync`; assert temp `config.json` timestamp/content is untouched.
   - Delete the throwaway temp directory.
2. **Active-file `sidecar` audit probe:** Verify remaining occurrences of `sidecar` outside `.agents/plans/` and `docs/decisions/` exist strictly at the Antigravity runtime adapter boundary (`sync-automations.ps1` adapter paths/keys, adapter notes in `.agents/automations/README.md` / `docs/AUTOMATION_WORKFLOW.md` / `docs/agents/security.md`, backward-compatible `<!-- sidecar-review-v1:` read guard in `pr-review-and-fix.md`, historical completed log lines in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and verbatim historical fixture `FIXTURE_913B495` in `tests/governance/commit-msg-validator.test.ts`).

### Tier 2: External / Manual Owner Steps

#### Before Merge
- Review the PR diff carefully, confirming:
  - `agent_permissions.access_grants` across all 3 `automation.template.json` files are byte-for-byte unchanged from the legacy templates.
  - `sync-automations.ps1` defaults missing/new entries to `enabled: false` and never auto-enables automations.
  - All 6 required `Protect main` GitHub Actions status checks are green.

#### After Merge
1. Run the local automation sync script from the repository root:
   ```powershell
   pwsh -File .agents/automations/antigravity/sync-automations.ps1
   ```
2. Verify the end-of-run summary confirms all 3 fresh automations (`automation-issue-planner`, `automation-issue-implementer`, `automation-pr-review-and-fix`) synced with `enabled: false` and inherited `projectId` (or bind the project once in the Antigravity Automations UI if unbound).
3. Delete the 3 legacy automations in the Antigravity Automations UI (so duplicate legacy schedules do not run alongside the new ones):
   - `gh-auto-Issue-Plan-Create-For-Implement` (`github-issue-implementation-plan-generator`)
   - `gh-auto-Issue-Implement-Plan-Ready` (`plan-ready-issue-implementer`)
   - `gh-auto-PR-Review-And-Fix` (`pr-review-and-fix`)
4. Inspect the 3 fresh automations in the Antigravity Automations UI (`Automation: Issue Planner`, `Automation: Issue Implementer`, `Automation: PR Review & Fix`), verify their schedules, models, and project bindings, and enable them when ready.

---

## ACCEPTANCE CRITERIA

### 1. Thin-Trigger + Markdown Runbook Architecture
- [ ] Shared unattended-execution rules and per-automation workflows extracted into `.agents/automations/runbooks/` (`_shared.md`, `issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`).
- [ ] Duplicated repo-wide rules removed from automation prompts and replaced with SSOT pointers to `AGENTS.md`, `docs/agents/*.md`, `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and `docs/REPO_AND_HOSTING_CONFIG.md`.
- [ ] Each Antigravity template's `args[5]` slimmed to a concise thin trigger (role + 1-sentence command-safety guard + explicit `read_file` instruction for `_shared.md` and its role runbook from `${REPO_PATH}` before running any shell command).
- [ ] Shared subagent/output preferences live in one place (`.agents/automations/runbooks/_shared.md`) instead of repeating verbatim across all 3 templates.

### 2. Fresh Clean Naming Cutover (`sidecar` → `automation`)
- [ ] Legacy 3 template folders replaced with `automation-issue-planner/automation.template.json` (`Automation: Issue Planner`), `automation-issue-implementer/automation.template.json` (`Automation: Issue Implementer`), and `automation-pr-review-and-fix/automation.template.json` (`Automation: PR Review & Fix`).
- [ ] Active repo references renamed across `.agents/automations/README.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `docs/agents/security.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, `.agents/commands/commit.md`, `.github/workflows/pr-hygiene.yml`, and `.github/workflows/release-please.yml`.
- [ ] `"sidecar"` kept strictly at the Antigravity runtime adapter boundary (`$TargetDir`, `sidecar.json`, `config.json` `"sidecars"` key) plus concise adapter notes in `.agents/automations/README.md` and `docs/AUTOMATION_WORKFLOW.md`.
- [ ] PR review idempotency marker updated to `<!-- automation-review-v1: ... -->` while checking both `<!-- automation-review-v1:` and legacy `<!-- sidecar-review-v1:` on existing PR comments.
- [ ] `scripts/count-sloc.mjs` (`AUTOMATION_TEMPLATE_REGEX`) and `tests/governance/*.test.ts` updated for `automation.template.json`, runbooks, and renamed test symbols (`AutomationTemplate`, `AutomationAgentPermissions`, `planner` / `implementer` / `reviewer`).

### 3. Safe State-Preserving `sync-automations.ps1`
- [ ] Parameters renamed to `-PlannerModel`, `-ImplementerModel`, `-ReviewerModel`, and backup directory renamed to `automations-backups`.
- [ ] Existing boolean `enabled` state in `$ConfigPath` preserved; new/missing entries default to `$false` (never auto-enabled).
- [ ] `-SkipEnableInConfig` replaced with `-DisableAll` and `-SkipConfigSync`.
- [ ] `projectId` inheritance scans current automation IDs first and then any remaining existing entry in `$config['sidecars']` (covering legacy IDs before owner cleanup).
- [ ] End-of-run summary prints each automation's ID, model, and resulting `enabled` state (`true` / `false` / `skipped`), and PR `## Manual Owner Actions` -> `### After Merge` documents full post-merge cutover steps.

### 4. Quality Gates
- [ ] `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` all pass with zero errors.
- [ ] Zero personal OS paths, zero `projectId` leaks, zero `access_grants` regressions, and zero edits to live `~/.gemini/config/` or Pre-1.0 version/changelog files.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 tasks (1–9) completed in order and `tsc`, `lint`, `test` passed at Phase 1 boundary.
- [ ] Phase 2 tasks (10–13) completed in order.
- [ ] All 4 standard validation commands (`tsc`, `lint`, `test`, `build`) passed with zero errors.
- [ ] Isolated temp-directory `sync-automations.ps1` probe and active-file `sidecar` audit completed cleanly.
- [ ] PR body follows `.github/PULL_REQUEST_TEMPLATE.md`, includes `Closes #80`, standalone `Context:` bullets, and complete `### After Merge` cutover instructions (`sync-automations.ps1`, delete 3 legacy automations in Antigravity UI, verify bindings, enable when ready).

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Centralize shared automation subagent/output rules in `.agents/automations/runbooks/_shared.md` (not `AGENTS.md`):** Issue `#80` AC #1 allows either `AGENTS.md` or `_shared.md`. Keeping them in `_shared.md` avoids bloating `AGENTS.md` (which loads into every interactive session that already receives user-global preferences) while still keeping a single SSOT for all 3 automations. If the maintainer later wants them enforced in interactive sessions too, moving that short block to `AGENTS.md` is a trivial follow-up.
2. **Assumed — `projectId` inheritance scans current repo automation IDs first, then all remaining keys in `$config['sidecars']` sorted deterministically:** This satisfies AC #3 without hardcoding dead legacy IDs in `sync-automations.ps1`. If the maintainer's `~/.gemini/config/config.json` contains automations from multiple repositories, the owner verifies the inherited project binding in the Antigravity UI after sync (already part of the `After Merge` steps).
3. **Assumed — Preserve historical facts in `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`L204-205`, `L267`) and `FIXTURE_913B495` in `tests/governance/commit-msg-validator.test.ts` (`L92`):** Only active coordination guidance (`L14`, `L164`) and active test labels/variables (`L259`, `L273-284`, `L608`) are renamed; historical records of past commits/issues remain truthful.
4. **Assumed — `agenticLayer.automations` in `scripts/count-sloc.mjs` continues counting only the 3 `automation.template.json` files (not the 4 runbook `.md` files):** Runbooks are counted in `docsAgents` SLOC/files alongside other `.agents/**/*.md` files, keeping the `Automation Templates (.agents/automations/)` metric strictly `3`.

---

## NOTES (open canvas)

- **Security win from trusted-root runbook reads:** Moving prompts from `sidecar.json` into `.agents/automations/runbooks/*.md` introduces one subtle threat model change for `automation-pr-review-and-fix`: if a reviewer read runbooks from inside `worktrees/review-pr-<PR>/`, a malicious PR could weaken its own review rules. Explicitly pinning `${REPO_PATH}/.agents/automations/runbooks/` in the thin trigger AND keeping `access_grants` unchanged as the hard harness sandbox completely neutralizes this risk.
- **Zero-regression sequencing with `#61` and `#75`:** Once `#80` merges, open issues `#61` (`chore(plan)`) and `#75` (`skip-automation`) become clean Markdown edits to `.agents/automations/runbooks/issue-planner.md` instead of painful escaped-JSON edits.
- **Estimated confidence score for one-pass execution:** `9.5/10` — every file, line number, grant, regex, and governance test assertion has been verified directly against `main`.

---

## AMENDMENTS

- (none yet)

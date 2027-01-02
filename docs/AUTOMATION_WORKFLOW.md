# Autonomous Issue Planning & Implementation Workflow

This document serves as the single source of truth for the autonomous issue lifecycle, scheduled automations, label state machines, concurrency guards, Draft-PR review handoff, and single-PR pipeline policies for `eshop-trust-checker`.

---

## 1. High-Level Architecture & Lifecycle

The automation architecture consists of **three cooperative background automations** operating on staggered hourly schedules (`Europe/Vilnius`) via Antigravity:

1. **`Automation: Issue Planner`** (`automation-issue-planner`, `:10`, Planner): Scans for open unplanned GitHub issues, verifies project constraints and skills, writes a one-pass implementation plan with a 2-tier verification split to `.agents/plans/`, commits and pushes to `main`, and marks the issue `plan-ready`.
2. **`Automation: Issue Implementer`** (`automation-issue-implementer`, `:30`, Implementer): Picks the next `plan-ready` issue, sets up an isolated git worktree, executes all plan phases sequentially (delegating per the shared Preamble in `.agents/automations/runbooks/_shared.md` as needed), validates each phase, commits changes, opens a **Draft Pull Request** using the standardized evidence-first PR body, and marks the issue `implemented`.
3. **`Automation: PR Review & Fix`** (`automation-pr-review-and-fix`, `:50`, Reviewer & Fixer): Runs on an independent model, inspects the active automation Draft PR once required CI checks finish, applies at most one surgical fix pass for verified Critical/High and in-scope Medium issues in an isolated review worktree, posts a structured review comment with an idempotency marker, and promotes passing PRs via `gh pr ready` (or fails closed, keeping the PR as Draft and tagging the linked issue `automation-failed`).

### Issue & Draft-PR State Machine

```mermaid
stateDiagram-v2
    [*] --> Unplanned: User opens issue
    Unplanned --> PlanningInProgress: Issue Planner claims issue
    PlanningInProgress --> PlanReady: Plan committed to main
    PlanningInProgress --> AutomationFailed: Planner error
    PlanReady --> InProgress: Issue Implementer claims issue and creates worktree
    InProgress --> DraftPR: Phases validated and Draft PR opened
    InProgress --> AutomationFailed: Subagent or validation failure
    DraftPR --> AutomationFailed: Pre-claim CONFLICTING adds automation-failed
    DraftPR --> ReviewAndFix: Required CI checks finish and PR Review & Fix claims review-in-progress
    ReviewAndFix --> ReadyForReview: Clean or 1 fix pass green, gh pr ready, release review-in-progress
    ReviewAndFix --> AutomationFailed: Post-claim fail-closed swaps review-in-progress to automation-failed
    ReviewAndFix --> DraftPR: Human clears stale review-in-progress after crash
    ReadyForReview --> Merged: Human reviews and merges into main
    Merged --> Closed: Linked issue closed via Closes
    AutomationFailed --> PlanReady: Human fixes plan and re-labels
    AutomationFailed --> Unplanned: Human removes failed label
    AutomationFailed --> DraftPR: Human fixes Draft PR and removes failed label
    Closed --> [*]
```

### Thin-Trigger + Markdown Runbook Architecture

- **Harness-agnostic runbooks:** Shared unattended-execution rules and per-role workflows live as readable Markdown runbooks under `.agents/automations/runbooks/`:
  - `.agents/automations/runbooks/_shared.md` — shared preamble, subagent/output rules, command-line safety, and Windows sandbox conventions.
  - `.agents/automations/runbooks/issue-planner.md` — Issue Planner workflow (Steps 1–6).
  - `.agents/automations/runbooks/issue-implementer.md` — Issue Implementer workflow (Steps 1–7).
  - `.agents/automations/runbooks/pr-review-and-fix.md` — PR Review & Fix workflow (Steps 1–6).
- **Thin triggers (`args[5]`):** Each `.agents/automations/antigravity/<id>/automation.template.json` holds only a concise thin trigger (role + 1-sentence command-line safety guard + explicit `read_file` instruction) instead of duplicating long prose inside escaped JSON strings.
- **Trusted-root read rule:** Every automation MUST read `.agents/automations/runbooks/_shared.md` and its own role runbook from `${REPO_PATH}` via `read_file` before running any shell command — **never** from a PR branch or worktree (`worktrees/review-pr-<PR>`), so an untrusted PR diff cannot alter its own review rules.
- **SSOT pointers:** Runbooks reference existing repository SSOT documents (`AGENTS.md`, `docs/agents/*.md`, `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/REPO_AND_HOSTING_CONFIG.md`) rather than duplicating repo-wide rules.

### Git Source of Truth, Antigravity Runtime Adapter & Human Air-Gap

- **Version-controlled templates & runbooks:** `.agents/automations/` is the sole Git source of truth for harness-agnostic Markdown runbooks (`.agents/automations/runbooks/*.md`), Antigravity automation templates (`.agents/automations/antigravity/<id>/automation.template.json`), and the local sync script (`.agents/automations/antigravity/sync-automations.ps1`).
- **Antigravity Runtime Adapter Note:** Repository runbooks, templates, and documentation use clean `"automation"` naming. Antigravity's local runtime scanner expects rendered configs at `~/.gemini/config/sidecars/<id>/sidecar.json` and stores per-automation metadata under the `"sidecars"` dictionary key inside `~/.gemini/config/config.json`; `sync-automations.ps1` bridges that adapter boundary automatically during local sync (writing timestamped backups to sibling `~/.gemini/config/automations-backups/<yyyyMMdd-HHmmss>/` and preserving existing boolean `enabled` states while defaulting new/missing entries to `enabled: false`).
- **Human air-gap boundary:** Autonomous coding agents may **only** edit sanitized templates and runbooks inside `.agents/automations/` via Pull Requests. Agents must **never** write directly to live `~/.gemini/config/sidecars/` or `~/.gemini/config/config.json`, nor run `sync-automations.ps1` against the live `~/.gemini/config/` directory (prevents permission self-escalation).
- **Post-merge owner sync rule:** Any PR that modifies files under `.agents/automations/` **must** include running the local sync script under `## Manual Owner Actions` -> `### After Merge`:
  `pwsh -File .agents/automations/antigravity/sync-automations.ps1`

---

## 2. Guardrails & Concurrency Controls

### The Duplicate Run Problem & Root Cause
In earlier iterations, duplicate runs occurred (e.g. two planner sessions within 7 minutes) due to two flaws:
1. **Cron cadence shorter than task duration**: Tight cadences triggered a second job before the first finished (planning takes 5–8 minutes; implementation takes 15–25 minutes; review and fix takes 5–12 minutes). Staggered hourly slots (`:10`, `:30`, `:50`) eliminate overlapping ticks.
2. **Lack of global and repository-wide guards**: If run 1 was actively planning Issue A, run 2 started, saw Issue B was also open, and began planning Issue B in parallel. This produced overlapping work, git push collisions on `main`, and uncoordinated branch creation.

### Enforced Concurrency Rules

All three automations enforce a strict **Pre-flight Guard Check** executed from a single open-PR check and single open-issue JSON snapshot (`--state open --limit 100`, avoiding GitHub `--search` AND-query pitfalls and search-index lag) before performing any work:

| Guard Check | Issue Planner (`automation-issue-planner`) | Issue Implementer (`automation-issue-implementer`) | PR Review & Fix (`automation-pr-review-and-fix`) | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **Core 1a: Open PR Check** | **BLOCKS** if any PR is open (`gh pr list --state open`) | **BLOCKS** if any PR is open (`gh pr list --state open`) | **REQUIRES** a matching open **Draft** PR (`isDraft === true`, `baseRefName === "main"`, `headRefName` matches `^(feat\|fix)/issue-[0-9]+-`); `mergeable === "UNKNOWN"` exits cleanly to retry next tick, while `mergeable === "CONFLICTING"` fails closed (posts blocking PR comment + tags issue `automation-failed`) | Enforces **Single Active PR per repo** while routing only eligible automation Draft PRs to PR Review & Fix (skips ready PRs and `release-please` PRs) and preventing silent deadlocks on merge conflicts. |
| **Core 1b: Open Issue Lock Check** | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented` | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented` | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `review-in-progress`; **REQUIRES** linked issue open + `implemented` | Pauses the pipeline on failures or active work; ensures PR Review & Fix only reviews an implemented issue's Draft PR without overlapping runs. |
| **Core 2: `plan-ready` Queue Check** | **BLOCKS** if any open issue already has `plan-ready` | **REQUIRES** at least one open issue with `plan-ready` (exits cleanly if none) | N/A (gated by Draft PR + `implemented`) | Prevents planning ahead/drift while allowing Issue Implementer to consume the single `plan-ready` issue. |
| **Idempotency Marker & Crash Guard** | N/A | N/A | **BLOCKS** (exits cleanly) if any PR comment already contains `<!-- automation-review-v1:` (or legacy `<!-- sidecar-review-v1:` for backward-compatible in-flight Draft PR detection); **FAILS CLOSED** if `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s` already contains a `fix(review):` commit | Prevents infinite re-review or repeated fix-commit loops on the same PR even after a mid-run crash or cutover. |
| **CI-Aware Gate** | N/A | N/A | Reads the required `Protect main` status checks defined in `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (currently 6 checks including `PR Hygiene`) and checks `gh pr checks <PR>`; exits cleanly if pending/running, treats failures as High/Critical; does not wait on or blindly block on informational `smoke` (notes already-`FAILED` `smoke` under `Human Triage`) | Avoids reviewing before required CI completes and feeds concrete CI failures into the single fix pass without blocking on non-required preview checks. |
| **Worktree Isolation** | N/A (writes plan directly to `main`; stops cleanly if working tree is dirty) | Creates `worktrees/issue-<NUM>-<slug>` off clean `main` (`-B` resets stale local branches) | Verifies no active `worktrees/*` exists (`git worktree list --porcelain`); fetches `origin main` + `origin <headRefName>` and creates `worktrees/review-pr-<PR>` off `origin/<headRefName>` | Ensures main working tree stays untouched and prevents concurrent worktree collisions; cleaned up on both success and failure. |

---

## 3. Label Catalog (One-Time Setup)

All 12 workflow labels are pre-created in the GitHub repository (see [`docs/agents/planning.md`](agents/planning.md) for the additional 16 pre-created `Type`, `Effort`, and `Area` triage labels). **Automations must never attempt to create labels (`gh label create`) or require permissions to create labels.** CodeQL triage assigns `priority/P*` on issue creation and monotonically escalates lower `priority/P*` labels on existing open tracking issues via targeted issue-label endpoints (`POST`/`DELETE /issues/{n}/labels`, omitting `labels` on `PATCH /issues/{n}` and never creating repo labels) so active lifecycle locks are preserved.

| Label | Color | Description | Owner / Transition |
| :--- | :--- | :--- | :--- |
| `priority/P0` | `#b60205` | Critical priority: active security vulnerability, broken `main`, or urgent blocker. | Human / Issue triage / CodeQL triage (`critical`) |
| `priority/P1` | `#d93f0b` | High priority: next-up security hardening, core MVP, or important fix. | Human / Issue triage / CodeQL triage (`high`) |
| `priority/P2` | `#fbca04` | Medium priority: standard planned backlog and improvements. | Human / Issue triage / CodeQL triage (`medium`/other) |
| `priority/P3` | `#0e8a16` | Low priority: deferred upgrades or nice-to-have maintenance. | Human / Issue triage |
| `ready-for-plan` | `#1d76db` | Readiness tie-breaker within a priority tier (and optional future ADR-001 Option B gate). | Human / Issue triage / CodeQL triage; removed when plan pushed |
| `skip-automation` | `#cfd3d7` | Opt-out: excludes an issue (e.g., rolling dashboards or parked drafts) from Issue Planner pickup. | Human / Automated dashboards |
| `planning-in-progress` | `#fbca04` | Mutual exclusion lock indicating a plan is being written. | Set by Issue Planner; removed when plan pushed |
| `plan-ready` | `#0e8a16` | Implementation plan committed and ready for execution. | Set by Issue Planner; consumed by Issue Implementer |
| `in-progress` | `#fbca04` | Mutual exclusion lock indicating implementation is underway. | Set by Issue Implementer; removed on Draft PR creation |
| `implemented` | `#0e8a16` | Automated implementation complete; Draft or Ready PR open. | Set by Issue Implementer upon `gh pr create --draft`; read as entry gate by PR Review & Fix; cleared when PR merges and closes issue |
| `review-in-progress` | `#fbca04` | Automated PR review and fix in progress. | Set by PR Review & Fix after Step 1 + Step 2 CI-Aware Gate pass; removed on `gh pr ready` or swapped to `automation-failed` on post-claim fail-closed block |
| `automation-failed` | `#d93f0b` | Automated planning, implementation, or PR review encountered an error or fail-closed block. | Set by Issue Planner, Issue Implementer, or PR Review & Fix on error/fail-closed block (never creates labels) |

---

## 4. Automation Specifications

### Shared Preamble & Subagent Delegation Rules
All three Antigravity templates use the native Antigravity `2.41.1` 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<thin-trigger>"]`) parameterized strictly with three placeholders (`${REPO_PATH}`, `${MODEL}`, `${CRON}`). Omitting `language_server.exe` keeps Instructions, Schedule, and Model directly editable in the Antigravity Automations UI.

All three automations share a single source of truth for `Preamble & Operating Rules` in `.agents/automations/runbooks/_shared.md`:
- **Decide when to use subagents**: Use subagents to avoid bloating the main context, when complexity requires deeper processing/reasoning/review/analysis/implementation, or to coordinate/orchestrate agent tasks.
- **Decide the model for each subagent**: Choose by purpose, complexity, and task — actively select the model or tier that fits instead of defaulting to `inherit` (higher/stronger model or tier such as `pro` / `high` / `opus` for deeper reasoning, complex implementation, review, or research; `inherit` when the current model fits well; lower/faster model or tier such as `flash` / `flash_lite` / `haiku` / `mini` when clearly sufficient for an acceptable, correct outcome). When reporting subagent work or when completing answers, include a brief Note stating the model code/name/ID or platform tier used (or `"unknown"` if unavailable).
- **Output Style**: Concise, clear, plain sentences instead of overly complex or wordy answers, adding clarifying `References`, `Navigation Steps` (tagged as required/optional/auto), or other helpful details (bullet points, steps) when helpful.

### Issue Planner: `Automation: Issue Planner`
- **Automation ID / Folder**: `automation-issue-planner` (`display_name`: `Automation: Issue Planner`)
- **Git Template**: `.agents/automations/antigravity/automation-issue-planner/automation.template.json`
- **Runbook**: `.agents/automations/runbooks/issue-planner.md` (with `_shared.md`)
- **Synced Local Location (Antigravity adapter)**: `~/.gemini/config/sidecars/automation-issue-planner/sidecar.json`
- **Default Model**: `gemini-4-neon-high` (override at sync time via `-PlannerModel`)
- **Schedule**: `CRON_TZ=Europe/Vilnius 10 * * * *` (Hourly at `:10`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: If any open issue already has `plan-ready`, exit immediately.
  2. **Ensure Clean `main`, Sync & Select Next Issue**:
     - From the Step 1 snapshot, exclude any open issue carrying `skip-automation`, then pick the single next eligible open unplanned issue using strict priority order (`priority/P0` → `priority/P1` → `priority/P2` → `priority/P3` → unlabeled; within the highest non-empty tier, prefer `ready-for-plan`, then lowest issue number / earliest `createdAt`). If none, exit cleanly.
     - Unconditionally run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`). If the working tree is dirty (even when already on `main`), stop and report cleanly without switching branches, pulling, or claiming.
     - If not on `main` and the working tree is clean, run `git checkout main` (try sandbox first; `BypassSandbox: true` fallback if `.git` denies permission), then run `git pull --ff-only` (`BypassSandbox: true`).
     - Run `git ls-files .agents/plans`: if `.agents/plans/issue-<number>-*.md` already exists on disk, add `plan-ready` (removing `ready-for-plan`) and exit immediately.
  3. **Claim Issue Early**:
     - Immediately run `gh issue edit <number> --add-label "planning-in-progress"` before reading skills or inspecting the codebase.
  4. **Generate Plan**:
     - Read `.agents/skills/piv-plan-implementation/SKILL.md` and `AGENTS.md`.
     - Inspect affected modules, existing tests, and relevant `docs/agents/*.md` files (delegating per `_shared.md` `Preamble & Operating Rules` as needed), then synthesize and write `.agents/plans/issue-<number>-<slug>.md` with:
       - Offline unit-test mocking requirements per `docs/agents/testing.md`,
       - Full validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`),
       - **2-Tier Verification Split**: separate `Agent-Runnable Verification` (local CLI checks, offline probes, DevTools checks) from `External / Manual Owner Steps` (`Before Merge` / `After Merge`, or `None`); if the plan touches `.agents/automations/**`, explicitly list `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `After Merge`.
  5. **Commit & Push**:
     - Write a structured commit message following `.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table for implementation plan commits) to `.agents/plans/.gh-commit-body.md` (gitignored via `.gh-*-body.md`, inside the existing `write_file(${REPO_PATH}/.agents/plans)` grant).
     - `git add .agents/plans/issue-<number>-<slug>.md` and `git commit -F .agents/plans/.gh-commit-body.md` (separate commands; try sandbox first, `BypassSandbox: true` fallback if `.git` denies access; never `--no-verify`).
     - `git push origin main` (`BypassSandbox: true`, regex-scoped to `origin main`). On failure, swap `planning-in-progress` to `automation-failed` (`BypassSandbox: true`) and post a plain single-line comment (`BypassSandbox: true`).
  6. **Release Lock & Announce**:
     - `gh issue edit <number> --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"` (`BypassSandbox: true`)
     - Post plain single-line confirmation comment (`BypassSandbox: true`, no backticks, `$`, or chaining).

### Issue Implementer: `Automation: Issue Implementer`
- **Automation ID / Folder**: `automation-issue-implementer` (`display_name`: `Automation: Issue Implementer`)
- **Git Template**: `.agents/automations/antigravity/automation-issue-implementer/automation.template.json`
- **Runbook**: `.agents/automations/runbooks/issue-implementer.md` (with `_shared.md`)
- **Synced Local Location (Antigravity adapter)**: `~/.gemini/config/sidecars/automation-issue-implementer/sidecar.json`
- **Default Model**: `gemini-4-neon-high` (override at sync time via `-ImplementerModel`)
- **Schedule**: `CRON_TZ=Europe/Vilnius 30 * * * *` (Hourly at `:30`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,url,createdAt,labels,body,comments`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: Filter the snapshot for `plan-ready`. If no open issue has `plan-ready`, exit cleanly. Prefer `plan-ready` issues in strict priority order (`priority/P0` → `priority/P1` → `priority/P2` → `priority/P3` → unlabeled); within the highest tier, break ties by lowest issue number / earliest `createdAt` to pick `<NUMBER>`.
  2. **Claim Issue Early**:
     - Immediately swap `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"` before reading `AGENTS.md`, plan files, or pulling `main`.
  3. **Ensure Clean `main`, Sync Main & Load Plan**:
     - Run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`). If the working tree is dirty, post a single-line failure comment (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), and stop.
     - If not on `main` and clean, switch with `git checkout main` (sandbox first; `BypassSandbox: true` fallback if `.git` denies permission).
     - `git pull --ff-only` (`BypassSandbox: true`) on `main`, read `AGENTS.md`, and parse `.agents/plans/issue-<NUMBER>-*.md`. If missing, post a plain single-line comment (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), and abort.
  4. **Prepare Worktree**:
     - Derive branch matching `(?:feat|fix)/issue-<NUMBER>-<slug>` (`feat/issue-...` or `fix/issue-...` for bug fixes).
     - Run `git worktree prune` and `git worktree add -B <branch> worktrees/issue-<NUMBER>-<slug> main` (try `BypassSandbox: false` first; on Windows sandbox `Permission denied` on `.git/worktrees`, retry with `BypassSandbox: true` using the same `toolSummary`).
  5. **Sequential Phase Execution (No `piv-review-changes`)**:
     - For each Phase 1..N:
       - Execute phases sequentially, editing exclusively inside the shared worktree `worktrees/issue-<NUMBER>-<slug>` (delegating per `_shared.md` `Preamble & Operating Rules` as needed and keeping main context lean with compact phase summaries: files changed, key decisions, test notes).
       - Follow the offline unit-test mocking rules in `docs/agents/testing.md` so tests pass deterministically offline.
       - Run validation from workspace root WITHOUT `cd` or chaining: `npx tsc -p worktrees/issue-<NUMBER>-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`), `npm --prefix worktrees/issue-<NUMBER>-<slug> run lint` (`BypassSandbox: false`), and `npm --prefix worktrees/issue-<NUMBER>-<slug> test` (`BypassSandbox: false`); on the final phase also run `npm --prefix worktrees/issue-<NUMBER>-<slug> run build` (try `BypassSandbox: false` first; if the build stalls for `>45s` or hits Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the same `toolSummary`). Wait for completion before Phase K+1.
       - **Do NOT run `piv-review-changes`** inside Issue Implementer; independent automated review is performed by PR Review & Fix on the Draft PR.
       - On failure, write details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file ...` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), remove worktree with `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (sandbox first, `BypassSandbox: true` fallback), and stop.
  6. **Commit, Push & Open Draft PR (Standardized Evidence-First PR Body)**:
     - Write a structured commit message to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` (gitignored via `.gh-*-body.md`) following `.agents/commands/commit.md`.
     - Stage & commit in worktree using worktree-scoped `git -C` grants: `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md` (try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies worktree `chdir`/`.git` access; never `--no-verify`).
     - Write the PR body to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (after commit so it is not committed) by reading `.github/PULL_REQUEST_TEMPLATE.md` (including all HTML guidance comments) as SSOT and mirroring its exact headings and rules, applying Issue Implementer's runtime bindings: `Closes #<NUMBER>` under `## Linked Issue`, carrying forward any external steps from the plan's `External / Manual Owner Steps` into `## Manual Owner Actions`, and recording autonomous Issue Implementer implementation plus local verification results (without claiming human review yet) under `## AI Assistance Disclosure`.
     - Push from main workspace root with `BypassSandbox: true` (no `-C` flag; regex-gated to `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`): `git push -u origin <branch>`.
     - Open **Draft PR** (regex-gated to `--draft`, `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`): `gh pr create --draft --base main --head <branch> --title "<type>: <sanitized title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (no `(#<NUMBER>)` in title — GitHub squash-merge appends `(#<PR_NUMBER>)` automatically).
     - On push or PR-creation failure: write details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), remove the worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>`, and stop.
  7. **Complete & Clean Up**:
     - `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "implemented"` (`BypassSandbox: true`).
     - Write comment to `worktrees/issue-<NUMBER>-<slug>/.gh-done-body.md` with the Draft PR URL and run `gh issue comment <NUMBER> --body-file ...` (`BypassSandbox: true`).
     - Remove worktree: `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies `.git/worktrees`).

### PR Review & Fix: `Automation: PR Review & Fix`
- **Automation ID / Folder**: `automation-pr-review-and-fix` (`display_name`: `Automation: PR Review & Fix`)
- **Git Template**: `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json`
- **Runbook**: `.agents/automations/runbooks/pr-review-and-fix.md` (with `_shared.md`)
- **Synced Local Location (Antigravity adapter)**: `~/.gemini/config/sidecars/automation-pr-review-and-fix/sidecar.json`
- **Default Model**: `gemini-4-carbon-high` (independent from Issue Implementer's `gemini-4-neon-high`; override at sync time via `-ReviewerModel`)
- **Schedule**: `CRON_TZ=Europe/Vilnius 50 * * * *` (Hourly at `:50`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Target-PR Gate**:
     - Run `gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10` (`BypassSandbox: true`).
     - Require an open PR with `isDraft === true`, `baseRefName === "main"`, and `headRefName` matching `^(feat|fix)/issue-[0-9]+-`. Extract `<PR>` and `<ISSUE_NUM>` (from `headRefName` / `Closes #<N>`). Exit cleanly if no Draft PR matches (skips ready PRs and `release-please` PRs).
     - Run `gh issue list --state open --limit 100 --json number,title,labels,url` (`BypassSandbox: true`): exit cleanly if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `review-in-progress`, or if linked issue `#<ISSUE_NUM>` is not open with label `implemented`.
     - Run `git worktree list --porcelain` (`BypassSandbox: false`): exit cleanly if any active worktree under `worktrees/` already exists (avoids concurrent worktree collision).
     - Run `gh pr view <PR> --json comments,headRefOid,mergeable` (`BypassSandbox: true`): exit cleanly if any PR comment already contains `<!-- automation-review-v1:` **or** legacy `<!-- sidecar-review-v1:` (dual idempotency marker check prevents re-review loops across cutover). Capture `<HEAD_SHA>` from `headRefOid`.
     - Inspect `mergeable`:
       - If `mergeable === "UNKNOWN"`, exit cleanly to retry on the next tick.
       - If `mergeable === "CONFLICTING"`, fail closed pre-claim (do NOT silently deadlock; `review-in-progress` is not yet claimed): fetch `origin <headRefName>`, create `worktrees/review-pr-<PR>` off `origin/<headRefName>`, write a blocking review comment containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->` to `worktrees/review-pr-<PR>/.gh-review-body.md`, post via `gh pr comment <PR> --body-file ...`, add `automation-failed` to `#<ISSUE_NUM>` (`gh issue edit <ISSUE_NUM> --add-label "automation-failed"` without removing `review-in-progress`), remove `worktrees/review-pr-<PR>` with `--force`, and exit.
  2. **CI-Aware Gate & Claim Lock**:
     - Read the active required `Protect main` status checks from `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (currently 6 checks including `PR Hygiene`, so future required checks are respected automatically) and check them via `gh pr checks <PR>` (or `statusCheckRollup` via `gh pr view <PR> --json statusCheckRollup`, `BypassSandbox: true`).
     - If any required check is pending, queued, or in progress, exit cleanly and retry on the next tick.
     - If any required check has failed, record the failure(s) as verified High/Critical findings to investigate in Step 4.
     - Do **not** wait on or blindly block on informational `smoke`; if `smoke` is already `FAILED`, note it under `Human Triage` (and only fix if the root cause is clearly inside the PR diff).
     - **Claim Review Lock:** Immediately after Step 1 and Step 2 pass (no required checks pending), run `gh issue edit <ISSUE_NUM> --add-label "review-in-progress"` (`BypassSandbox: true`; never run `gh label create`).
  3. **Isolated Worktree, Crash Guard & Gitignore Safety**:
     - **NEVER run `gh pr checkout`** (mutates the main working tree).
     - **NEVER write `.claude/code-reviews/`** (not gitignored).
     - Run `git fetch origin main` (`BypassSandbox: true`) and `git fetch origin <headRefName>` (`BypassSandbox: true`) as separate commands, then `git worktree prune`, then `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>` (sandbox first; `BypassSandbox: true` fallback on Windows `.git/worktrees` permission denial).
     - **Crash Guard**: Run `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s` (`BypassSandbox: false`). If any commit subject starts with `fix(review):`, do **not** run a second fix pass — post a fail-closed blocking PR comment (`<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`), swap `review-in-progress` to `automation-failed` (`gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"`), remove `worktrees/review-pr-<PR>` with `--force`, and exit.
     - Write all review comment bodies exclusively to `worktrees/review-pr-<PR>/.gh-review-body.md` (gitignored).
     - Always remove `worktrees/review-pr-<PR>` via `git worktree remove --force worktrees/review-pr-<PR>` on **both** success and failure paths.
  4. **Structured Review & 3-Tier Severity Merge Bar (`piv-review-pr` + `piv-fix-review-findings` adapted for unattended mode)**:
     - Read `AGENTS.md`, relevant `docs/agents/*.md`, linked `.agents/plans/issue-<ISSUE_NUM>-*.md`, `.agents/skills/piv-review-pr/SKILL.md`, and `.agents/skills/piv-fix-review-findings/SKILL.md` — explicitly overriding interactive prompts, `gh pr checkout`, `.claude/code-reviews/`, `gh issue create`, and `gh pr review`.
     - Capture the diff via `gh pr diff <PR>` (`BypassSandbox: true`) and/or `git -C worktrees/review-pr-<PR> diff origin/main...HEAD` (`BypassSandbox: false`), then run a clean-context, read-only review of the diff and changed files inside `worktrees/review-pr-<PR>` (returning severity-ranked `file:line` findings) before applying any single surgical fix pass in the worktree.
     - Classify every finding into three tiers:
       - **Auto-Fix** (max 1 surgical `fix(review): <concise summary>` pass): verified Critical and High defects (with concrete reachable trigger/evidence, including in-scope failing required CI checks) and surgical, low-risk, in-scope Medium issues directly in changed files, **plus** up to **1–3 objective, mechanical, zero-risk Low fixes strictly in changed lines** (dead code or unused imports/variables/helpers introduced by the PR, typos in user-facing copy/docs/comments in the diff, stale comments/JSDoc contradicting the newly changed code, or trivial deterministic cleanup with zero behavior change) **only as piggyback when a `fix(review):` commit is already being made** (never create a standalone fix commit or trigger a full CI re-run solely for Low/Nits on an otherwise clean, CI-green PR); add or update unit tests following the offline mocking rules in `docs/agents/testing.md`.
       - **Human Triage** (PR comment only — NEVER `gh issue create`): out-of-scope Medium items, untouched files, informational `smoke` failures outside the PR diff, plan tradeoffs, or anything touching `AGENTS.md` `"Ask first"` boundaries (new npm dependencies, database migrations, scoring thresholds, public API schemas), **plus** at most **2 non-blocking `Nit:` notes** when an otherwise clean, CI-green PR has high-value objective Low items (e.g., user-facing/doc typo or dead code) intentionally not auto-committed to avoid CI churn.
       - **Drop (Always)**: subjective style or naming preferences, formatting not enforced by ESLint, speculative abstractions/refactors, and edits to untouched lines or files.
  5. **Post-Fix Diff Hygiene & Fail-Closed Validation**:
     - If edits were applied in Step 4:
       - Inspect `git -C worktrees/review-pr-<PR> diff` and `git -C worktrees/review-pr-<PR> status -s` and reject any newly introduced `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, deleted/skipped tests (`.skip`, `it.skip`, `describe.skip`), or prohibited edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
       - Run all 4 local validations targeting `worktrees/review-pr-<PR>` before pushing:
         1. `npx tsc -p worktrees/review-pr-<PR>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
         2. `npm --prefix worktrees/review-pr-<PR> run lint` (`BypassSandbox: false`)
         3. `npm --prefix worktrees/review-pr-<PR> test` (`BypassSandbox: false`)
         4. `npm --prefix worktrees/review-pr-<PR> run build` (try `BypassSandbox: false` first; if the build stalls for `>45s` or hits Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the same `toolSummary`)
       - If diff hygiene is clean and all 4 validations pass: write a structured commit message to `worktrees/review-pr-<PR>/.gh-commit-body.md` following `.agents/commands/commit.md` (keeping the canonical `fix(review): <sanitized summary>` prefix so Step 3's Crash Guard `log origin/main..HEAD --format=%s` continues to match), stage (`git -C worktrees/review-pr-<PR> add -A`, sandbox first / `BypassSandbox: true` fallback), commit (`git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md`, sandbox first / `BypassSandbox: true` fallback; never `--no-verify`), push from workspace root (`git push origin <headRefName>`, `BypassSandbox: true`, NO `-C`, NO `--force`), and refresh `<HEAD_SHA>` via `git -C worktrees/review-pr-<PR> rev-parse HEAD`.
     - If zero edits were made AND Step 2 required CI checks already passed on the exact `headRefOid`, skip redundant local re-run of the 4 validations; otherwise run all 4 validations before promoting.
     - **Fail-Closed Rule:** If any Critical or unfixed High issue remains, diff hygiene fails, or any of the 4 validations fails, do **not** push broken edits and do **not** call `gh pr ready`. Keep the PR as Draft, post the structured blocking comment (`<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`), swap `review-in-progress` to `automation-failed` (`gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"`), and remove `worktrees/review-pr-<PR>` with `--force`.
  6. **GitHub Self-Review Rule & Promotion**:
     - **NEVER call `gh pr review --approve` or `gh pr review --request-changes`** — GitHub rejects self-reviews on PRs authored by the same authenticated account with **HTTP 422**.
     - Standard idempotency marker: `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=<ready|fixed-ready|blocked> -->` (read-side detection also recognizes legacy `<!-- sidecar-review-v1:` comments on in-flight Draft PRs).
     - On a clean pass (zero remaining Critical/High, clean diff hygiene, validations green): write the concise review summary with `outcome=ready` (no fix commit) or `outcome=fixed-ready` (1 fix commit pushed with refreshed `<HEAD_SHA>`) to `worktrees/review-pr-<PR>/.gh-review-body.md`, post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md`, promote via `gh pr ready <PR>`, release the review lock via `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"` (keeping `implemented` + native Ready PR as SSOT), and remove `worktrees/review-pr-<PR>` with `--force`.
- **Future PR Workflow Compatibility Note (`#16` / `#17`)**:
  - Any future PR workflows (such as `pr-hygiene.yml` in Issue `#16` or `security.yml` in Issue `#17`) **must** run on Draft PRs (standard `on: pull_request`) or explicitly include `ready_for_review` in `pull_request.types` so required status checks trigger cleanly across the Draft -> Ready handoff.

---

## 5. Operations & Troubleshooting

### Safe Local Sync (`sync-automations.ps1`)
- Run from repository root after merging template changes:
  `pwsh -File .agents/automations/antigravity/sync-automations.ps1`
- Supported flags: `-PlannerModel`, `-ImplementerModel`, `-ReviewerModel`, `-CronZone`, `-DisableAll` (forces `enabled: false` on all 3 repo automations without touching unrelated entries), `-SkipConfigSync` (renders local `sidecar.json` files without touching `config.json`), `-TargetDir`, `-ConfigPath`, and `-RepoPath`.
- **State preservation & backups:** Existing boolean `enabled` states in `config.json` are preserved unchanged; new or missing automation entries default to `enabled: false` (never auto-enabled). Pre-overwrite backups are written to sibling `~/.gemini/config/automations-backups/<yyyyMMdd-HHmmss>/`.

### Handling a Failed Run (`automation-failed`)
If Issue Planner, Issue Implementer, or PR Review & Fix encounters an unrecoverable error or fail-closed review block:
1. For Issue Planner and Issue Implementer, the linked issue is tagged `automation-failed` with an explanatory issue comment. For PR Review & Fix, the PR remains a Draft with a blocking `<!-- automation-review-v1: ... pass=1 outcome=blocked -->` review comment on the PR and the linked issue is tagged `automation-failed` (PR Review & Fix intentionally holds no `gh issue comment` grant).
2. Any temporary worktree (`worktrees/issue-<NUM>-<slug>` or `worktrees/review-pr-<PR>`) is cleaned up automatically.
3. **Recovery**:
   - **Issue Planner / Issue Implementer failure (no Draft PR open):** Inspect the issue comments, adjust the plan file or codebase directly, remove `automation-failed`, and add `plan-ready` (or leave unplanned) to retry.
   - **PR Review & Fix failure (Draft PR open):** Inspect the blocking PR comment, push the manual fix to the PR branch, verify required CI checks are green, remove `automation-failed` from the linked issue, and either promote the PR manually (`gh pr ready <PR>`) or clear the old `<!-- automation-review-v1:` (or legacy `<!-- sidecar-review-v1:`) comment if you want PR Review & Fix to re-review on the next `:50` tick.
   - **Stale `review-in-progress` lock after an interrupted/crashed PR Review & Fix run:** Confirm no active review session or local `worktrees/review-pr-<PR>` worktree remains (remove any stale worktree via `git worktree remove --force worktrees/review-pr-<PR>`), check whether a `fix(review):` commit or `<!-- automation-review-v1:` PR comment already landed, then remove `review-in-progress` from the linked issue (`gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"`) so the next `:50` tick or manual promotion can proceed.

### Human Review & Merging PRs (Draft -> Ready Handoff)
- Once Issue Implementer opens a Draft PR, Issue Planner and Issue Implementer pause automatically (Core 1a).
- After required CI checks complete, PR Review & Fix reviews the Draft PR at `:50`, applies at most one verified fix pass if needed, posts its review summary comment, and promotes the PR via `gh pr ready`.
- A human maintainer reviews the Ready PR (focusing on `## Reviewer Focus (Critical / High)` and PR Review & Fix's `Human Triage` notes), completes any `## Manual Owner Actions` (`Before Merge`), merges the PR into `main` (closing the linked issue), and completes any `After Merge` actions (such as running `pwsh -File .agents/automations/antigravity/sync-automations.ps1` if `.agents/automations/` changed).
- Once the PR is merged/closed, the next scheduled Issue Planner (`:10`) / Issue Implementer (`:30`) tick resumes the pipeline for the next issue.

### Release Automation Coexistence (release-please)
- **Auto-Open Release PR on `push`:** `.github/workflows/release-please.yml` runs `googleapis/release-please-action` on every `push` to `main` (and manual `workflow_dispatch`) without `skip-github-pull-request`. Whenever releasable `feat:`/`fix:` commits land on `main`, it automatically opens or updates a single `chore(main): release 0.X.Y` PR updating `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, and `README.md`.
- **Intentional Core 1a Coordination Gate:** Core 1a (`gh pr list --state open`) intentionally does **not** exempt Release PRs. While a Release PR is open, Issue Planner and Issue Implementer automations pause (and PR Review & Fix skips it because it is not a `^(feat|fix)/issue-` Draft PR) so a human can review and merge the release quickly before the next issue starts; merging the Release PR triggers `push` on `main` to create the `v0.X.Y` git tag and GitHub Release, and automations resume automatically.
- **Verified Wave-Bump Procedure (`0.2.0`, `0.3.0`, `0.5.0`):** Because `release-please-action` ignores the `release-as` action input in manifest mode, push an empty commit on `main` (which automatically opens or updates the Release PR):
  `git commit --allow-empty -m "chore: release 0.2.0" -m "Release-As: 0.2.0"`
- **Repository Settings & Active `Protect main` Ruleset Note:** `Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests` and the `Protect main` Ruleset (`#32`) are active (see `docs/REPO_AND_HOSTING_CONFIG.md`). Because PRs authored with the default `GITHUB_TOKEN` do not trigger `on: pull_request` workflows (preventing recursive runs), either close & reopen the Release PR (or push an update as a human) to trigger CI checks, merge via Repository Admin bypass once `main` is green, or configure a dedicated PAT/GitHub App token secret later.
- **Commit Context & Hook Enforcement Reminder:** Follow `.agents/commands/commit.md` for all commit formatting, reserved prefixes, and conditional `Context:` rules, enforced locally by `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`). All three automations write multi-line messages to gitignored `.gh-commit-body.md` files and commit via `commit -F`.
- **Release PR Safety & Changelog Links:** Never push manual non-release edits to the bot-managed `release-please--branches--main--...` branch (`release-please` overwrites it on the next `main` push). Note that `release-please`'s `default` changelog turns every `#N` reference into `/issues/N` (works directly for issues, but GitHub's SPA UI can show "Unable to load page" on `/issues/<pr>` until hovered or reloaded; use `"changelog-type": "github"` in `release-please-config.json` if you want native `/pull/<pr>` links). Keeping `(#<issue>)` out of PR titles avoids duplicate `([#issue]) ([#pr])` entries in `CHANGELOG.md`.

### Access Grants & Windows Sandbox Notes
- **Global Least-Privilege Rules:** No automation template requests or requires `gh label create`, `gh pr merge`, `command(*)`, `read_file(*)`, `write_file(*)`, or `mcp(*)`. Issue Planner omits unused `command(gh api)`, restricts `git commit` to `command(regex:git commit -F \.agents/plans/\.gh-commit-body\.md)`, and restricts `git push` to `command(regex:git push origin main)`. Issue Implementer restricts `gh pr create` to `--draft`, `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`, restricts `git push` to `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, removes bare `command(git commit)`, and replaces bare `command(git -C)` with worktree-scoped `git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+` regex grants (including `commit -F \.gh-commit-body\.md`).
- **PR Review & Fix (`automation-pr-review-and-fix`) Forbidden-Grant Exclusions:** PR Review & Fix must **never** hold `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh issue comment`, `gh label create`, `npm install`, bare `command(gh issue edit)`, bare `command(git push)`, bare `command(git -C)`, or root `git` mutation commands. Its `gh issue edit` access is restricted to 4 narrowly scoped `gh issue edit <N>` label-transition regex grants (`--add-label "?automation-failed"?`, `--add-label "?review-in-progress"?`, `--remove-label "?review-in-progress"?`, and `--remove-label "?review-in-progress"? --add-label "?automation-failed"?`). Its write scope is restricted to `write_file(${REPO_PATH}/worktrees)`, its `git -C` commands are token-clean regex grants scoped to `worktrees/review-pr-[0-9]+` (including `commit -F \.gh-commit-body\.md`, with runbook-enforced `fix(review):` first-line prefix for the Step 3 Crash Guard), its `git push` is regex-scoped to `origin (?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and it includes read-only Context7 and Exa MCP grants.
- **Post-Merge Hook Activation Order:** When activating `.githooks/commit-msg` alongside automation `commit -F` updates, always run `pwsh -File .agents/automations/antigravity/sync-automations.ps1` **FIRST** and `npm run hooks:install` **SECOND** so live automations never deadlock on single-line `-m` commits.
- **Windows Sandbox & Worktrees**: Creating a worktree writes inside `.git/worktrees`, which Windows sandbox denies by default; creating/removing/committing in `worktrees/` and running `next build` inside it may require `BypassSandbox: true` fallback (already covered by `access_grants`), while `npx tsc ... --incremental false`, `npm --prefix worktrees/... run lint` (`eslint --ext .ts,.tsx src`), and `npm --prefix worktrees/... test` run cleanly inside `BypassSandbox: false`.
- **Permission Precedence**: Antigravity evaluates `Deny > Ask > Allow`. Global/project `Ask` or `Deny` rules (and `Non-Workspace File Access` for `~/.gemini/config/sidecars/`) override `Allow` rules and cause interactive prompts or denials across sessions.

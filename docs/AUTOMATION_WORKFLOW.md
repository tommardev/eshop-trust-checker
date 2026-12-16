# Autonomous Issue Planning & Implementation Workflow

This document serves as the single source of truth for the autonomous issue lifecycle, scheduling sidecars, label state machines, concurrency guards, Draft-PR review handoff, and single-PR pipeline policies for `eshop-trust-checker`.

---

## 1. High-Level Architecture & Lifecycle

The automation architecture consists of **three cooperative background sidecars** operating on staggered hourly schedules (`Europe/Vilnius`) via Antigravity:

1. **`gh-auto-Issue-Plan-Create-For-Implement`** (`:10`, Planner): Scans for open unplanned GitHub issues, verifies project constraints and skills, writes a one-pass implementation plan with a 2-tier verification split to `.agents/plans/`, commits and pushes to `main`, and marks the issue `plan-ready`.
2. **`gh-auto-Issue-Implement-Plan-Ready`** (`:30`, Implementer): Picks the next `plan-ready` issue, sets up an isolated git worktree, executes all plan phases sequentially via dedicated subagents, validates each phase, commits changes, opens a **Draft Pull Request** using the standardized evidence-first PR body, and marks the issue `implemented`.
3. **`gh-auto-PR-Review-And-Fix`** (`:50`, Reviewer & Fixer): Runs on an independent model, inspects the active automation Draft PR once required CI checks finish, applies at most one surgical fix pass for verified Critical/High and in-scope Medium issues in an isolated review worktree, posts a structured review comment with an idempotency marker, and promotes passing PRs via `gh pr ready` (or fails closed, keeping the PR as Draft and tagging the linked issue `automation-failed`).

### Issue & Draft-PR State Machine

```mermaid
stateDiagram-v2
    [*] --> Unplanned: User opens issue
    Unplanned --> PlanningInProgress: Sidecar 1 claims issue
    PlanningInProgress --> PlanReady: Plan committed to main
    PlanningInProgress --> AutomationFailed: Planner error
    PlanReady --> InProgress: Sidecar 2 claims issue and creates worktree
    InProgress --> DraftPR: Phases validated and Draft PR opened
    InProgress --> AutomationFailed: Subagent or validation failure
    DraftPR --> ReviewAndFix: Required CI checks finish and Sidecar 3 starts
    ReviewAndFix --> ReadyForReview: Clean or 1 fix pass green and gh pr ready
    ReviewAndFix --> AutomationFailed: Fail-closed stays Draft with automation-failed
    ReadyForReview --> Merged: Human reviews and merges into main
    Merged --> Closed: Linked issue closed via Closes
    AutomationFailed --> PlanReady: Human fixes plan and re-labels
    AutomationFailed --> Unplanned: Human removes failed label
    AutomationFailed --> DraftPR: Human fixes Draft PR and removes failed label
    Closed --> [*]
```

### Git Source of Truth & Human Air-Gap

- **Version-controlled templates:** `.agents/automations/antigravity/` (inside the harness-agnostic `.agents/automations/` layout) is the sole Git source of truth for Antigravity sidecar definitions (`sidecar.template.json`) and the local sync script (`sync-automations.ps1`).
- **Human air-gap boundary:** Autonomous coding agents may **only** edit sanitized templates inside `.agents/automations/` via Pull Requests. Agents must **never** write directly to live `~/.gemini/config/sidecars/` or `~/.gemini/config/config.json`, nor run `sync-automations.ps1` against the live `~/.gemini/config/` directory (prevents permission self-escalation).
- **Post-merge owner sync rule:** Any PR that modifies files under `.agents/automations/` **must** include running the local sync script under `## Manual Owner Actions` -> `After Merge`:
  `pwsh -File .agents/automations/antigravity/sync-automations.ps1`

---

## 2. Guardrails & Concurrency Controls

### The Duplicate Run Problem & Root Cause
In earlier iterations, duplicate runs occurred (e.g. two planner sessions within 7 minutes) due to two flaws:
1. **Cron cadence shorter than task duration**: Tight cadences triggered a second job before the first finished (planning takes 5–8 minutes; implementation takes 15–25 minutes; review and fix takes 5–12 minutes). Staggered hourly slots (`:10`, `:30`, `:50`) eliminate overlapping ticks.
2. **Lack of global and repository-wide guards**: If run 1 was actively planning Issue A, run 2 started, saw Issue B was also open, and began planning Issue B in parallel. This produced overlapping work, git push collisions on `main`, and uncoordinated branch creation.

### Enforced Concurrency Rules

All three automations enforce a strict **Pre-flight Guard Check** executed from a single open-PR check and single open-issue JSON snapshot (`--state open --limit 100`, avoiding GitHub `--search` AND-query pitfalls and search-index lag) before performing any work:

| Guard Check | Planner (`github-issue-implementation-plan-generator`) | Implementer (`plan-ready-issue-implementer`) | Reviewer & Fixer (`pr-review-and-fix`) | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **Core 1a: Open PR Check** | **BLOCKS** if any PR is open (`gh pr list --state open`) | **BLOCKS** if any PR is open (`gh pr list --state open`) | **REQUIRES** a matching open **Draft** PR (`isDraft === true`, `baseRefName === "main"`, `headRefName` matches `^(feat\|fix)/issue-[0-9]+-`); `mergeable === "UNKNOWN"` exits cleanly to retry next tick, while `mergeable === "CONFLICTING"` fails closed (posts blocking PR comment + tags issue `automation-failed`) | Enforces **Single Active PR per repo** while routing only eligible automation Draft PRs to Sidecar 3 (skips ready PRs and `release-please` PRs) and preventing silent deadlocks on merge conflicts. |
| **Core 1b: Open Issue Lock Check** | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented` | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented` | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, or `planning-in-progress`; **REQUIRES** linked issue open + `implemented` | Pauses the pipeline on failures or active work; ensures Sidecar 3 only reviews an implemented issue's Draft PR. |
| **Core 2: `plan-ready` Queue Check** | **BLOCKS** if any open issue already has `plan-ready` | **REQUIRES** at least one open issue with `plan-ready` (exits cleanly if none) | N/A (gated by Draft PR + `implemented`) | Prevents planning ahead/drift while allowing Implementer to consume the single `plan-ready` issue. |
| **Idempotency Marker & Crash Guard** | N/A | N/A | **BLOCKS** (exits cleanly) if any PR comment already contains `<!-- sidecar-review-v1:`; **FAILS CLOSED** if `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s` already contains a `fix(review):` commit | Prevents infinite re-review or repeated fix-commit loops on the same PR even after a mid-run crash. |
| **CI-Aware Gate** | N/A | N/A | Reads the required `Protect main` status checks defined in `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (currently 6 checks including `PR Hygiene`) and checks `gh pr checks <PR>`; exits cleanly if pending/running, treats failures as High/Critical; does not wait on or blindly block on informational `smoke` (notes already-`FAILED` `smoke` under `Human Triage`) | Avoids reviewing before required CI completes and feeds concrete CI failures into the single fix pass without blocking on non-required preview checks. |
| **Worktree Isolation** | N/A (writes plan directly to `main`; stops cleanly if working tree is dirty) | Creates `worktrees/issue-<NUM>-<slug>` off clean `main` (`-B` resets stale local branches) | Verifies no active `worktrees/*` exists (`git worktree list --porcelain`); fetches `origin main` + `origin <headRefName>` and creates `worktrees/review-pr-<PR>` off `origin/<headRefName>` | Ensures main working tree stays untouched and prevents concurrent worktree collisions; cleaned up on both success and failure. |

---

## 3. Label Catalog (One-Time Setup)

All 7 labels are pre-created in the GitHub repository. **Automations must never attempt to create labels (`gh label create`) or require permissions to create labels.**

| Label | Color | Description | Owner / Transition |
| :--- | :--- | :--- | :--- |
| `priority` | `#b60205` | High-priority issue selected ahead of regular backlog (ordered by lowest issue number). | Human / Issue triage |
| `ready-for-plan` | `#1d76db` | Optional manual trigger to prioritize an issue for planning. | Human / Issue triage |
| `planning-in-progress` | `#fbca04` | Mutual exclusion lock indicating a plan is being written. | Set by Sidecar 1 (Planner); removed when plan pushed |
| `plan-ready` | `#0e8a16` | Implementation plan committed and ready for execution. | Set by Sidecar 1 (Planner); consumed by Sidecar 2 (Implementer) |
| `in-progress` | `#fbca04` | Mutual exclusion lock indicating implementation is underway. | Set by Sidecar 2 (Implementer); removed on Draft PR creation |
| `implemented` | `#0e8a16` | Automated implementation complete; Draft PR opened and linked. | Set by Sidecar 2 (Implementer) upon `gh pr create --draft`; read as entry gate by Sidecar 3 (Reviewer & Fixer); cleared when PR merges and closes issue |
| `automation-failed` | `#d93f0b` | Automated execution encountered an unrecoverable error or fail-closed review block. | Set by Sidecar 1, Sidecar 2, or Sidecar 3 on error/fail-closed block (never creates labels) |

---

## 4. Automation Specifications

### Shared Preamble & Subagent Delegation Rules
All three sidecar templates use the native Antigravity `2.41.1` 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`) parameterized strictly with three placeholders (`${REPO_PATH}`, `${MODEL}`, `${CRON}`). Omitting `language_server.exe` keeps Instructions, Schedule, and Model directly editable in the Antigravity Automations UI.

All three sidecar prompts share the same flexible `Preamble & Operating Rules` block:
- **Decide when to use subagents**: Use subagents to avoid bloating the main context, when complexity requires deeper processing/reasoning/review/analysis/implementation, or to coordinate/orchestrate agent tasks.
- **Decide the model for each subagent**: Choose by purpose, complexity, and task — use a higher (or `inherit`) model for higher-level implementation, reasoning, or research, and delegate simpler tasks to lighter models that can handle them cleanly. When available, include a Note (or `TypeName`, `Title`, or `Description`) stating the subagent model code name/ID (for example, `"gemini-neon-medium"`, `"gemini-hydrogen-xhigh"`, or `"notAvailable"`).
- **Output Style**: Concise, clear, plain sentences instead of overly complex or wordy answers, adding clarifying `References` or `Navigation Steps` (tagged as required/optional/auto) when helpful.

### Sidecar 1: `gh-auto-Issue-Plan-Create-For-Implement`
- **Sidecar ID / Folder**: `github-issue-implementation-plan-generator` (`display_name`: `gh-auto-Issue-Plan-Create-For-Implement`)
- **Git Template**: `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`
- **Synced Local Location**: `~/.gemini/config/sidecars/github-issue-implementation-plan-generator/sidecar.json`
- **Default Model**: `gemini-4-neon-high`
- **Schedule**: `CRON_TZ=Europe/Vilnius 10 * * * *` (Hourly at `:10`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: If any open issue already has `plan-ready`, exit immediately.
  2. **Ensure Clean `main`, Sync & Select Next Issue**:
     - Pick the single oldest open issue from the Step 1 snapshot using strict priority tiers (`priority` + `ready-for-plan`, then `priority`, then `ready-for-plan`, then any open unplanned issue; lowest issue number / earliest `createdAt` wins within the highest tier). If none, exit cleanly.
     - Unconditionally run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`). If the working tree is dirty (even when already on `main`), stop and report cleanly without switching branches, pulling, or claiming.
     - If not on `main` and the working tree is clean, run `git checkout main` (try sandbox first; `BypassSandbox: true` fallback if `.git` denies permission), then run `git pull --ff-only` (`BypassSandbox: true`).
     - Run `git ls-files .agents/plans`: if `.agents/plans/issue-<number>-*.md` already exists on disk, add `plan-ready` (removing `ready-for-plan`) and exit immediately.
  3. **Claim Issue Early**:
     - Immediately run `gh issue edit <number> --add-label "planning-in-progress"` before reading skills or inspecting the codebase.
  4. **Generate Plan**:
     - Read `.agents/skills/piv-plan-implementation/SKILL.md` and `AGENTS.md`.
     - Use 1–2 parallel `invoke_subagent` calls (`TypeName: "research"`, `Model: "flash"`) to inspect affected modules, existing tests, and relevant `docs/agents/*.md` files, then synthesize and write `.agents/plans/issue-<number>-<slug>.md` in the main thread with:
       - Offline unit-test mocking requirements (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`),
       - Full validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`),
       - **2-Tier Verification Split**: separate `Agent-Runnable Verification` (local CLI checks, offline probes, DevTools checks) from `External / Manual Owner Steps` (`Before Merge` / `After Merge`, or `None`); if the plan touches `.agents/automations/**`, explicitly list `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `After Merge`.
  5. **Commit & Push**:
     - Write a structured commit message (header `docs(plan): add implementation plan for issue #<number>`, blank line + concise plan summary >=30 non-whitespace chars, blank line + standalone `Context:` with `- ...` bullet) to `.agents/plans/.gh-commit-body.md` (gitignored via `.gh-*-body.md`, inside the existing `write_file(${REPO_PATH}/.agents/plans)` grant).
     - `git add .agents/plans/issue-<number>-<slug>.md` and `git commit -F .agents/plans/.gh-commit-body.md` (separate commands; try sandbox first, `BypassSandbox: true` fallback if `.git` denies access; never `--no-verify`).
     - `git push origin main` (`BypassSandbox: true`, regex-scoped to `origin main`). On failure, swap `planning-in-progress` to `automation-failed` (`BypassSandbox: true`) and post a plain single-line comment (`BypassSandbox: true`).
  6. **Release Lock & Announce**:
     - `gh issue edit <number> --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"` (`BypassSandbox: true`)
     - Post plain single-line confirmation comment (`BypassSandbox: true`, no backticks, `$`, or chaining).

### Sidecar 2: `gh-auto-Issue-Implement-Plan-Ready`
- **Sidecar ID / Folder**: `plan-ready-issue-implementer` (`display_name`: `gh-auto-Issue-Implement-Plan-Ready`)
- **Git Template**: `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`
- **Synced Local Location**: `~/.gemini/config/sidecars/plan-ready-issue-implementer/sidecar.json`
- **Default Model**: `gemini-4-neon-medium`
- **Schedule**: `CRON_TZ=Europe/Vilnius 30 * * * *` (Hourly at `:30`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,url,createdAt,labels,body,comments`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: Filter the snapshot for `plan-ready`. If no open issue has `plan-ready`, exit cleanly. Prefer `plan-ready` issues also labeled `priority` first; within the selected tier, pick the single oldest `plan-ready` issue `<NUMBER>`.
  2. **Claim Issue Early**:
     - Immediately swap `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"` before reading `AGENTS.md`, plan files, or pulling `main`.
  3. **Ensure Clean `main`, Sync Main & Load Plan**:
     - Run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`). If the working tree is dirty, post a single-line failure comment (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), and stop.
     - If not on `main` and clean, switch with `git checkout main` (sandbox first; `BypassSandbox: true` fallback if `.git` denies permission).
     - `git pull --ff-only` (`BypassSandbox: true`) on `main`, read `AGENTS.md`, and parse `.agents/plans/issue-<NUMBER>-*.md`. If missing, post a plain single-line comment (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), and abort.
  4. **Prepare Worktree**:
     - Derive branch matching `(?:feat|fix)/issue-<NUMBER>-<slug>` (`feat/issue-...` or `fix/issue-...` for bug fixes).
     - Run `git worktree prune` and `git worktree add -B <branch> worktrees/issue-<NUMBER>-<slug> main` (try `BypassSandbox: false` first; on Windows sandbox `Permission denied` on `.git/worktrees`, retry with `BypassSandbox: true` using the same `toolSummary`).
  5. **Sequential Phase Subagents (No `piv-review-changes`)**:
     - For each Phase 1..N:
       - Launch dedicated subagent via `invoke_subagent` (`TypeName: "self"`, `Model: "inherit"`, `Workspace: "inherit"`, `Role: "Phase K Implementation Agent"`) targeting `worktrees/issue-<NUMBER>-<slug>`, instructing it to return only a compact bullet summary (files changed, key decisions, test notes) and using `TypeName: "research"` (`Model: "flash"`) for large read-only lookups.
       - Mock external network/DNS/TLS/HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) in unit tests so tests pass offline.
       - Run validation from workspace root WITHOUT `cd` or chaining: `npx tsc -p worktrees/issue-<NUMBER>-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`), `npm --prefix worktrees/issue-<NUMBER>-<slug> run lint` (`BypassSandbox: false`), and `npm --prefix worktrees/issue-<NUMBER>-<slug> test` (`BypassSandbox: false`); on the final phase also run `npm --prefix worktrees/issue-<NUMBER>-<slug> run build` (try `BypassSandbox: false` first; if the build stalls for `>45s` or hits Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the same `toolSummary`). Wait for completion before Phase K+1.
       - **Do NOT run `piv-review-changes`** inside Sidecar 2; independent automated review is performed by Sidecar 3 on the Draft PR.
       - On failure, write details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file ...` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), remove worktree with `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (sandbox first, `BypassSandbox: true` fallback), and stop.
  6. **Commit, Push & Open Draft PR (Standardized Evidence-First PR Body)**:
     - Write a structured commit message to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` (gitignored via `.gh-*-body.md`): header `<type>: <sanitized summary>` (choosing `<type>` from `feat`, `fix`, `ci`, `chore`, `docs`, `refactor`, `test`, `perf`, or `style`; 10–72 chars; omit `(#<NUMBER>)` / `(Closes #<NUMBER>)` from the subject so squash-merge + `release-please` don't duplicate references; forbid `!`, `BREAKING CHANGE:`, `Release-As:`), blank line + concise why/what bullets (>=30 non-whitespace chars), and blank line + standalone `Context:` with `- ...` bullets whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/`.
     - Stage & commit in worktree using worktree-scoped `git -C` grants: `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md` (try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies worktree `chdir`/`.git` access; never `--no-verify`).
     - Write standardized evidence-first PR body to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (after commit so it is not committed) by reading `.github/PULL_REQUEST_TEMPLATE.md` as SSOT and mirroring its exact headings and structure, applying automation-specific overrides: `Closes #<NUMBER>` under `## Linked Issue`, concrete `Context:` bullets under `## Context (AI Layer & Docs)` whenever `AGENTS.md`/`docs/`/`.agents/` changed (or `- None` otherwise), actual validation commands and concrete pass counts/results (zero static `- [ ]` checkboxes), `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge` whenever `.agents/automations/` changed, and concise evidence-first AI assistance notes.
     - Push from main workspace root with `BypassSandbox: true` (no `-C` flag; regex-gated to `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`): `git push -u origin <branch>`.
     - Open **Draft PR** (regex-gated to `--draft`, `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`): `gh pr create --draft --base main --head <branch> --title "<type>: <sanitized title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (no `(#<NUMBER>)` in title — GitHub squash-merge appends `(#<PR_NUMBER>)` automatically).
     - On push or PR-creation failure: write details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), remove the worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>`, and stop.
  7. **Complete & Clean Up**:
     - `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "implemented"` (`BypassSandbox: true`).
     - Write comment to `worktrees/issue-<NUMBER>-<slug>/.gh-done-body.md` with the Draft PR URL and run `gh issue comment <NUMBER> --body-file ...` (`BypassSandbox: true`).
     - Remove worktree: `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies `.git/worktrees`).

### Sidecar 3: `gh-auto-PR-Review-And-Fix`
- **Sidecar ID / Folder**: `pr-review-and-fix` (`display_name`: `gh-auto-PR-Review-And-Fix`)
- **Git Template**: `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`
- **Synced Local Location**: `~/.gemini/config/sidecars/pr-review-and-fix/sidecar.json`
- **Default Model**: `gemini-4-neon-high` (independent from Sidecar 2's `gemini-4-neon-medium`; override at sync time via `-Sidecar3Model`)
- **Schedule**: `CRON_TZ=Europe/Vilnius 50 * * * *` (Hourly at `:50`)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Target-PR Gate**:
     - Run `gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10` (`BypassSandbox: true`).
     - Require an open PR with `isDraft === true`, `baseRefName === "main"`, and `headRefName` matching `^(feat|fix)/issue-[0-9]+-`. Extract `<PR>` and `<ISSUE_NUM>` (from `headRefName` / `Closes #<N>`). Exit cleanly if no Draft PR matches (skips ready PRs and `release-please` PRs).
     - Run `gh issue list --state open --limit 100 --json number,title,labels,url` (`BypassSandbox: true`): exit cleanly if any open issue has `automation-failed`, `in-progress`, or `planning-in-progress`, or if linked issue `#<ISSUE_NUM>` is not open with label `implemented`.
     - Run `git worktree list --porcelain` (`BypassSandbox: false`): exit cleanly if any active worktree under `worktrees/` already exists (avoids concurrent worktree collision).
     - Run `gh pr view <PR> --json comments,headRefOid,mergeable` (`BypassSandbox: true`): exit cleanly if any PR comment already contains `<!-- sidecar-review-v1:` (idempotency marker prevents re-review loops). Capture `<HEAD_SHA>` from `headRefOid`.
     - Inspect `mergeable`:
       - If `mergeable === "UNKNOWN"`, exit cleanly to retry on the next tick.
       - If `mergeable === "CONFLICTING"`, fail closed (do NOT silently deadlock): fetch `origin <headRefName>`, create `worktrees/review-pr-<PR>` off `origin/<headRefName>`, write a blocking review comment containing `<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->` to `worktrees/review-pr-<PR>/.gh-review-body.md`, post via `gh pr comment <PR> --body-file ...`, add `automation-failed` to `#<ISSUE_NUM>`, remove `worktrees/review-pr-<PR>` with `--force`, and exit.
  2. **CI-Aware Gate**:
     - Read the active required `Protect main` status checks from `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (currently 6 checks including `PR Hygiene`, so future required checks are respected automatically) and check them via `gh pr checks <PR>` (or `statusCheckRollup` via `gh pr view <PR> --json statusCheckRollup`, `BypassSandbox: true`).
     - If any required check is pending, queued, or in progress, exit cleanly and retry on the next tick.
     - If any required check has failed, record the failure(s) as verified High/Critical findings to investigate in Step 4.
     - Do **not** wait on or blindly block on informational `smoke`; if `smoke` is already `FAILED`, note it under `Human Triage` (and only fix if the root cause is clearly inside the PR diff).
  3. **Isolated Worktree, Crash Guard & Gitignore Safety**:
     - **NEVER run `gh pr checkout`** (mutates the main working tree).
     - **NEVER write `.claude/code-reviews/`** (not gitignored).
     - Run `git fetch origin main` (`BypassSandbox: true`) and `git fetch origin <headRefName>` (`BypassSandbox: true`) as separate commands, then `git worktree prune`, then `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>` (sandbox first; `BypassSandbox: true` fallback on Windows `.git/worktrees` permission denial).
     - **Crash Guard**: Run `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s` (`BypassSandbox: false`). If any commit subject starts with `fix(review):`, do **not** run a second fix pass — post a fail-closed blocking PR comment (`<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`), add `automation-failed` to `#<ISSUE_NUM>`, remove `worktrees/review-pr-<PR>` with `--force`, and exit.
     - Write all review comment bodies exclusively to `worktrees/review-pr-<PR>/.gh-review-body.md` (gitignored).
     - Always remove `worktrees/review-pr-<PR>` via `git worktree remove --force worktrees/review-pr-<PR>` on **both** success and failure paths.
  4. **Structured Review & 3-Tier Severity Merge Bar (`piv-review-pr` + `piv-fix-review-findings` adapted for unattended mode)**:
     - Read `AGENTS.md`, relevant `docs/agents/*.md`, linked `.agents/plans/issue-<ISSUE_NUM>-*.md`, `.agents/skills/piv-review-pr/SKILL.md`, and `.agents/skills/piv-fix-review-findings/SKILL.md` — explicitly overriding interactive prompts, `gh pr checkout`, `.claude/code-reviews/`, `gh issue create`, and `gh pr review`.
     - Capture the diff via `gh pr diff <PR>` (`BypassSandbox: true`) and/or `git -C worktrees/review-pr-<PR> diff origin/main...HEAD` (`BypassSandbox: false`), then delegate the read-only diff and changed-file audit inside `worktrees/review-pr-<PR>` to a clean-context subagent via `invoke_subagent` (`TypeName: "research"`, `Model: "inherit"`, `Role: "Fresh-Eyes PR Reviewer"`) returning severity-ranked `file:line` findings before applying any single surgical fix pass in the worktree.
     - Classify every finding into three tiers:
       - **Auto-Fix (100%, max 1 fix pass committed as `fix(review): <concise summary>`):** Verified **Critical** and **High** defects (with concrete reachable trigger/evidence, including in-scope failing required CI checks) plus surgical, low-risk, in-scope **Medium** issues directly in changed files. Add or update unit tests (strictly mocking external network/DNS/TLS/HTTP calls) proving each fix.
       - **Human Triage (PR comment only — NEVER `gh issue create`):** Out-of-scope Medium items, untouched files, informational `smoke` failures outside the PR diff, plan tradeoffs, or anything touching `AGENTS.md` `"Ask first"` boundaries (new npm dependencies, database migrations, scoring thresholds, public API schemas).
       - **Drop:** Low / Nits (style preferences, speculative refactors).
  5. **Post-Fix Diff Hygiene & Fail-Closed Validation**:
     - If edits were applied in Step 5:
       - Inspect `git -C worktrees/review-pr-<PR> diff` and `git -C worktrees/review-pr-<PR> status -s` and reject any newly introduced `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, deleted/skipped tests (`.skip`, `it.skip`, `describe.skip`), or prohibited edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
       - Run all 4 local validations targeting `worktrees/review-pr-<PR>` before pushing:
         1. `npx tsc -p worktrees/review-pr-<PR>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
         2. `npm --prefix worktrees/review-pr-<PR> run lint` (`BypassSandbox: false`)
         3. `npm --prefix worktrees/review-pr-<PR> test` (`BypassSandbox: false`)
         4. `npm --prefix worktrees/review-pr-<PR> run build` (try `BypassSandbox: false` first; if the build stalls for `>45s` or hits Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the same `toolSummary`)
       - If diff hygiene is clean and all 4 validations pass: write a structured commit message to `worktrees/review-pr-<PR>/.gh-commit-body.md` (keeping line 1 prefixed `fix(review): <sanitized summary>` so Step 3's Crash Guard `log origin/main..HEAD --format=%s` continues to match, plus concise finding/fix bullets >=30 non-whitespace chars and standalone `Context:` with `- ...` bullets whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/`), stage (`git -C worktrees/review-pr-<PR> add -A`, sandbox first / `BypassSandbox: true` fallback), commit (`git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md`, sandbox first / `BypassSandbox: true` fallback; never `--no-verify`), push from workspace root (`git push origin <headRefName>`, `BypassSandbox: true`, NO `-C`, NO `--force`), and refresh `<HEAD_SHA>` via `git -C worktrees/review-pr-<PR> rev-parse HEAD`.
     - If zero edits were made AND Step 2 required CI checks already passed on the exact `headRefOid`, skip redundant local re-run of the 4 validations; otherwise run all 4 validations before promoting.
     - **Fail-Closed Rule:** If any Critical or unfixed High issue remains, diff hygiene fails, or any of the 4 validations fails, do **not** push broken edits and do **not** call `gh pr ready`. Keep the PR as Draft, post the structured blocking comment (`<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->`), add `automation-failed` to linked issue `#<ISSUE_NUM>`, and remove `worktrees/review-pr-<PR>` with `--force`.
  6. **GitHub Self-Review Rule & Promotion**:
     - **NEVER call `gh pr review --approve` or `gh pr review --request-changes`** — GitHub rejects self-reviews on PRs authored by the same authenticated account with **HTTP 422**.
     - Standard idempotency marker: `<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=<ready|fixed-ready|blocked> -->`.
     - On a clean pass (zero remaining Critical/High, clean diff hygiene, validations green): write the concise review summary with `outcome=ready` (no fix commit) or `outcome=fixed-ready` (1 fix commit pushed with refreshed `<HEAD_SHA>`) to `worktrees/review-pr-<PR>/.gh-review-body.md`, post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md`, promote via `gh pr ready <PR>`, and remove `worktrees/review-pr-<PR>` with `--force`.
- **Future PR Workflow Compatibility Note (`#16` / `#17`)**:
  - Any future PR workflows (such as `pr-hygiene.yml` in Issue `#16` or `security.yml` in Issue `#17`) **must** run on Draft PRs (standard `on: pull_request`) or explicitly include `ready_for_review` in `pull_request.types` so required status checks trigger cleanly across the Draft -> Ready handoff.

---

## 5. Operations & Troubleshooting

### Handling a Failed Run (`automation-failed`)
If Sidecar 1, Sidecar 2, or Sidecar 3 encounters an unrecoverable error or fail-closed review block:
1. For Sidecar 1 and Sidecar 2, the linked issue is tagged `automation-failed` with an explanatory issue comment. For Sidecar 3, the PR remains a Draft with a blocking `<!-- sidecar-review-v1: ... pass=1 outcome=blocked -->` review comment on the PR and the linked issue is tagged `automation-failed` (Sidecar 3 intentionally holds no `gh issue comment` grant).
2. Any temporary worktree (`worktrees/issue-<NUM>-<slug>` or `worktrees/review-pr-<PR>`) is cleaned up automatically.
3. **Recovery**:
   - **Planner / Implementer failure (no Draft PR open):** Inspect the issue comments, adjust the plan file or codebase directly, remove `automation-failed`, and add `plan-ready` (or leave unplanned) to retry.
   - **Sidecar 3 review failure (Draft PR open):** Inspect the blocking PR comment, push the manual fix to the PR branch, verify required CI checks are green, remove `automation-failed` from the linked issue, and either promote the PR manually (`gh pr ready <PR>`) or clear the old `<!-- sidecar-review-v1:` comment if you want Sidecar 3 to re-review on the next `:50` tick.

### Human Review & Merging PRs (Draft -> Ready Handoff)
- Once Sidecar 2 opens a Draft PR, Sidecar 1 and Sidecar 2 pause automatically (Core 1a).
- After required CI checks complete, Sidecar 3 reviews the Draft PR at `:50`, applies at most one verified fix pass if needed, posts its review summary comment, and promotes the PR via `gh pr ready`.
- A human maintainer reviews the Ready PR (focusing on `## Reviewer Focus (Critical / High)` and Sidecar 3's `Human Triage` notes), completes any `## Manual Owner Actions` (`Before Merge`), merges the PR into `main` (closing the linked issue), and completes any `After Merge` actions (such as running `pwsh -File .agents/automations/antigravity/sync-automations.ps1` if `.agents/automations/` changed).
- Once the PR is merged/closed, the next scheduled Sidecar 1 (`:10`) / Sidecar 2 (`:30`) tick resumes the pipeline for the next issue.

### Release Automation Coexistence (release-please)
- **Auto-Open Release PR on `push`:** `.github/workflows/release-please.yml` runs `googleapis/release-please-action` on every `push` to `main` (and manual `workflow_dispatch`) without `skip-github-pull-request`. Whenever releasable `feat:`/`fix:` commits land on `main`, it automatically opens or updates a single `chore(main): release 0.X.Y` PR updating `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, and `README.md`.
- **Intentional Core 1a Coordination Gate:** Core 1a (`gh pr list --state open`) intentionally does **not** exempt Release PRs. While a Release PR is open, Planner and Implementer sidecars pause (and Sidecar 3 skips it because it is not a `^(feat|fix)/issue-` Draft PR) so a human can review and merge the release quickly before the next issue starts; merging the Release PR triggers `push` on `main` to create the `v0.X.Y` git tag and GitHub Release, and sidecars resume automatically.
- **Verified Wave-Bump Procedure (`0.2.0`, `0.3.0`, `0.5.0`):** Because `release-please-action` ignores the `release-as` action input in manifest mode, push an empty commit on `main` (which automatically opens or updates the Release PR):
  `git commit --allow-empty -m "chore: release 0.2.0" -m "Release-As: 0.2.0"`
- **Repository Settings & Active `Protect main` Ruleset Note:** `Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests` and the `Protect main` Ruleset (`#32`) are active (see `docs/REPO_AND_HOSTING_CONFIG.md`). Because PRs authored with the default `GITHUB_TOKEN` do not trigger `on: pull_request` workflows (preventing recursive runs), either close & reopen the Release PR (or push an update as a human) to trigger CI checks, merge via Repository Admin bypass once `main` is green, or configure a dedicated PAT/GitHub App token secret later.
- **Commit Context & Hook Enforcement Reminder:** Include a non-empty WHY/WHAT body (>=30 non-whitespace chars) and a standalone `Context:` heading with `- ...` bullets whenever `AGENTS.md`, `docs/`, or `.agents/` files change (per `.agents/commands/commit.md`), enforced locally by `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`). All three sidecars write multi-line messages to gitignored `.gh-commit-body.md` files and commit via `commit -F`.
- **Release PR Safety & Changelog Links:** Never push manual non-release edits to the bot-managed `release-please--branches--main--...` branch (`release-please` overwrites it on the next `main` push). Note that `release-please`'s `default` changelog turns every `#N` reference into `/issues/N` (works directly for issues, but GitHub's SPA UI can show "Unable to load page" on `/issues/<pr>` until hovered or reloaded; use `"changelog-type": "github"` in `release-please-config.json` if you want native `/pull/<pr>` links). Keeping `(#<issue>)` out of PR titles avoids duplicate `([#issue]) ([#pr])` entries in `CHANGELOG.md`.

### Access Grants & Windows Sandbox Notes
- **Global Least-Privilege Rules:** No sidecar template requests or requires `gh label create`, `gh pr merge`, `command(*)`, `read_file(*)`, `write_file(*)`, or `mcp(*)`. Sidecar 1 omits unused `command(gh api)`, restricts `git commit` to `command(regex:git commit -F \.agents/plans/\.gh-commit-body\.md)`, and restricts `git push` to `command(regex:git push origin main)`. Sidecar 2 restricts `gh pr create` to `--draft`, `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`, restricts `git push` to `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, removes bare `command(git commit)`, and replaces bare `command(git -C)` with worktree-scoped `git -C worktrees/issue-[0-9]+-[A-Za-z0-9._-]+` regex grants (including `commit -F \.gh-commit-body\.md`).
- **Sidecar 3 (`pr-review-and-fix`) Forbidden-Grant Exclusions:** Sidecar 3 must **never** hold `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh issue comment`, `gh label create`, `npm install`, bare `command(git push)`, bare `command(git -C)`, or root `git` mutation commands. Its write scope is restricted to `write_file(${REPO_PATH}/worktrees)`, its `git -C` commands are token-clean regex grants scoped to `worktrees/review-pr-[0-9]+` (including `commit -F \.gh-commit-body\.md`, with prompt-enforced `fix(review):` first-line prefix for the Step 3 Crash Guard), its `git push` is regex-scoped to `origin (?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, and it includes read-only Context7 and Exa MCP grants.
- **Post-Merge Hook Activation Order:** When activating `.githooks/commit-msg` alongside sidecar `commit -F` updates, always run `pwsh -File .agents/automations/antigravity/sync-automations.ps1` **FIRST** and `npm run hooks:install` **SECOND** so live sidecars never deadlock on single-line `-m` commits.
- **Windows Sandbox & Worktrees**: Creating a worktree writes inside `.git/worktrees`, which Windows sandbox denies by default; creating/removing/committing in `worktrees/` and running `next build` inside it may require `BypassSandbox: true` fallback (already covered by `access_grants`), while `npx tsc ... --incremental false`, `npm --prefix worktrees/... run lint` (`eslint --ext .ts,.tsx src`), and `npm --prefix worktrees/... test` run cleanly inside `BypassSandbox: false`.
- **Permission Precedence**: Antigravity evaluates `Deny > Ask > Allow`. Global/project `Ask` or `Deny` rules (and `Non-Workspace File Access` for `~/.gemini/config/sidecars/`) override `Allow` rules and cause interactive prompts or denials across sessions.

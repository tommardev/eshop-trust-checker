# Autonomous Issue Planning & Implementation Workflow

This document serves as the single source of truth for the autonomous issue lifecycle, scheduling sidecars, label state machines, concurrency guards, and single-PR pipeline policies for `eshop-trust-checker`.

---

## 1. High-Level Architecture & Lifecycle

The automation architecture consists of two cooperative background sidecars operating on scheduled intervals via Antigravity:

1. **`gh-auto-Issue-Plan-Create-For-Implement`** (Planner): Scans for open unplanned GitHub issues, verifies project constraints and skills, writes an exhaustive implementation plan to `.agents/plans/`, commits and pushes to `main`, and marks the issue `plan-ready`.
2. **`gh-auto-Issue-Implement-Plan-Ready`** (Implementer): Picks the next `plan-ready` issue, sets up an isolated git worktree, executes all plan phases sequentially via dedicated subagents, validates each phase, commits changes, opens a Pull Request on GitHub, and marks the issue `implemented`.

### Issue State Machine

```mermaid
stateDiagram-v2
    [*] --> Unplanned: User opens issue
    Unplanned --> PlanningInProgress: Planner claims issue
    PlanningInProgress --> PlanReady: Plan committed to .agents/plans/
    PlanningInProgress --> AutomationFailed: Planner error
    PlanReady --> InProgress: Implementer claims issue & creates worktree
    InProgress --> Implemented: Phases validated & PR opened
    InProgress --> AutomationFailed: Subagent / validation failure
    Implemented --> Closed: PR reviewed and merged into main
    AutomationFailed --> PlanReady: Human fixes plan & re-labels
    AutomationFailed --> Unplanned: Human removes failed label
    Closed --> [*]
```

---

## 2. Guardrails & Concurrency Controls

### The Duplicate Run Problem & Root Cause
In earlier iterations, duplicate runs occurred (e.g. two planner sessions within 7 minutes) due to two flaws:
1. **Cron cadence shorter than task duration**: Fixed cadences (e.g. 5m / 11m) triggered a second job before the first finished (planning takes 5–8 minutes; implementation takes 15–25 minutes).
2. **Lack of global and repository-wide guards**: If run 1 was actively planning Issue A, run 2 started, saw Issue B was also open, and began planning Issue B in parallel. This produced overlapping work, git push collisions on `main`, and uncoordinated branch creation.

### Enforced Concurrency Rules

Both automations now follow a strict **Pre-flight Guard Check** executed from a single open-PR check and single open-issue JSON snapshot (`--state open --limit 100`, avoiding GitHub `--search` AND-query pitfalls and search-index lag) before performing any work:

| Guard Check | Planner (`plan-generator`) | Implementer (`issue-implementer`) | Rationale |
| :--- | :--- | :--- | :--- |
| **Core 1a: Open PR Check** | **BLOCKS** if any PR is open (`gh pr list --state open`) | **BLOCKS** if any PR is open (`gh pr list --state open`) | Enforces **Single Active PR per repo**, including manual/human PRs that lack issue labels. |
| **Core 1b: Open Issue Lock Check** | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented` | **BLOCKS** if any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented` | Pauses the entire pipeline on failures or active/implemented open work (scoped to `--state open` so closed issues do not block). |
| **Core 2: `plan-ready` Queue Check** | **BLOCKS** if any open issue already has `plan-ready` | **REQUIRES** at least one open issue with `plan-ready` (exits cleanly if none) | Prevents planning ahead/drift while allowing Implementer to consume the single `plan-ready` issue. |
| **Worktree Isolation** | N/A (writes plan directly to `main`) | Creates `worktrees/issue-<NUM>-<slug>` off clean `main` (`-B` resets stale local branches) | Ensures working tree is isolated; clean teardown on finish or error. |

---

## 3. Label Catalog (One-Time Setup)

All labels are pre-created in the GitHub repository. **Automations must never attempt to create labels (`gh label create`) or require permissions to create labels.**

| Label | Color | Description | Owner / Transition |
| :--- | :--- | :--- | :--- |
| `priority` | `#b60205` | High-priority issue selected ahead of regular backlog (ordered by lowest issue number). | Human / Issue triage |
| `ready-for-plan` | `#1d76db` | Optional manual trigger to prioritize an issue for planning. | Human / Issue triage |
| `planning-in-progress` | `#fbca04` | Mutual exclusion lock indicating a plan is being written. | Set by Planner; removed when plan pushed |
| `plan-ready` | `#0e8a16` | Implementation plan committed and ready for execution. | Set by Planner; consumed by Implementer |
| `in-progress` | `#fbca04` | Mutual exclusion lock indicating implementation is underway. | Set by Implementer; removed on PR creation |
| `implemented` | `#0e8a16` | Automated implementation complete; PR opened and linked. | Set by Implementer upon `gh pr create` |
| `automation-failed` | `#d93f0b` | Automated execution encountered an unrecoverable error. | Set by either sidecar on error |

---

## 4. Automation Specifications

### Sidecar 1: `gh-auto-Issue-Plan-Create-For-Implement`
- **Sidecar ID / Folder**: `github-issue-implementation-plan-generator` (`display_name`: `gh-auto-Issue-Plan-Create-For-Implement`)
- **Location**: `~/.gemini/config/sidecars/github-issue-implementation-plan-generator/sidecar.json`
- **Model**: `gemini-4-neon-high`
- **Schedule**: `CRON_TZ=Europe/Vilnius */15 * * * *` (Every 15 minutes)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: If any open issue already has `plan-ready`, exit immediately.
  2. **Ensure `main` & Select Next Issue**:
     - Pick the single oldest open issue from the Step 1 snapshot using strict priority tiers (`priority` + `ready-for-plan`, then `priority`, then `ready-for-plan`, then any open unplanned issue; lowest issue number / earliest `createdAt` wins within the highest tier). If none, exit cleanly.
     - Check `git symbolic-ref --short HEAD`: if not on `main` and `git status -s` is clean, run `git checkout main` (try sandbox first; `BypassSandbox: true` fallback if `.git` denies permission).
     - Run `git ls-files .agents/plans`: if `.agents/plans/issue-<number>-*.md` already exists on disk, add `plan-ready` (removing `ready-for-plan`) and exit immediately.
  3. **Claim Issue Early**:
     - Immediately run `gh issue edit <number> --add-label "planning-in-progress"` before reading skills or inspecting the codebase.
  4. **Sync Main & Generate Plan**:
     - `git pull --ff-only` (`BypassSandbox: true`) on `main`.
     - Read `piv-plan-implementation/SKILL.md` and `AGENTS.md`.
     - Inspect codebase structure and write `.agents/plans/issue-<number>-<slug>.md`, requiring offline network mocks in unit tests and validation via `npx tsc --noEmit --incremental false`, `npm test`, `npm run lint`, and `npm run build`.
  5. **Commit & Push**:
     - `git add .agents/plans/issue-<number>-<slug>.md` and `git commit -m "docs(plan): add implementation plan for issue #<number>"` (separate commands; try sandbox first, `BypassSandbox: true` fallback if `.git` denies access).
     - `git push` (`BypassSandbox: true`). On failure, swap `planning-in-progress` to `automation-failed` and post a plain single-line comment.
  6. **Release Lock & Announce**:
     - `gh issue edit <number> --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"`
     - Post plain single-line confirmation comment (no backticks, `$`, or chaining).

### Sidecar 2: `gh-auto-Issue-Implement-Plan-Ready`
- **Sidecar ID / Folder**: `plan-ready-issue-implementer` (`display_name`: `gh-auto-Issue-Implement-Plan-Ready`)
- **Location**: `~/.gemini/config/sidecars/plan-ready-issue-implementer/sidecar.json`
- **Model**: `gemini-4-hydrogen-xhigh`
- **Schedule**: `CRON_TZ=Europe/Vilnius */25 * * * *` (Every 25 minutes)
- **Restart Policy**: `always`
- **Execution Flow**:
  1. **Pre-flight Guard Check (Core 1 + Core 2)**:
     - Check `gh pr list --state open --json number,title,url --limit 10`: If any open PR exists, exit immediately.
     - Fetch `gh issue list --state open --limit 100 --json number,title,url,createdAt,labels,body,comments`:
       - **Core 1b**: If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, or `implemented`, exit immediately.
       - **Core 2**: Filter the snapshot for `plan-ready`. If no open issue has `plan-ready`, exit cleanly. Prefer `plan-ready` issues also labeled `priority` first; within the selected tier, pick the single oldest `plan-ready` issue `<NUMBER>`.
  2. **Claim Issue Early**:
     - Immediately swap `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"` before reading `AGENTS.md`, plan files, or pulling `main`.
  3. **Ensure `main`, Sync Main & Load Plan**:
     - Check `git symbolic-ref --short HEAD`: if not on `main` and `git status -s` is clean, switch with `git checkout main` (sandbox first; `BypassSandbox: true` fallback if `.git` denies permission).
     - `git pull --ff-only` (`BypassSandbox: true`) on `main`, read `AGENTS.md`, and parse `.agents/plans/issue-<NUMBER>-*.md`. If missing, post plain-text comment, swap `in-progress` to `automation-failed`, and abort.
  4. **Prepare Worktree**:
     - Run `git worktree prune` and `git worktree add -B feat/issue-<NUMBER>-<slug> worktrees/issue-<NUMBER>-<slug> main` (try `BypassSandbox: false` first; on Windows sandbox `Permission denied` on `.git/worktrees`, retry with `BypassSandbox: true` using the same `toolSummary`).
  5. **Sequential Phase Subagents**:
     - For each Phase 1..N:
       - Launch dedicated `self` subagent targeting `worktrees/issue-<NUMBER>-<slug>`.
       - Mock external network/DNS/TLS/HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) in unit tests so tests pass offline.
       - Run validation from workspace root WITHOUT `cd` or chaining: `npx tsc -p worktrees/issue-<NUMBER>-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`) and `npm --prefix worktrees/issue-<NUMBER>-<slug> test` (`BypassSandbox: false`); on the final phase also run `npm --prefix worktrees/issue-<NUMBER>-<slug> run lint` (`BypassSandbox: false`) and `npm --prefix worktrees/issue-<NUMBER>-<slug> run build` (sandbox first, `BypassSandbox: true` fallback on Windows `.next` `EPERM`/hang). Wait for completion before Phase K+1.
       - On failure, write details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file ...`, swap `in-progress` to `automation-failed`, remove worktree `--force` (sandbox first, `BypassSandbox: true` fallback), and stop.
  6. **Commit, Push & Open PR**:
     - Stage & commit in worktree: `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -m "<type>: <sanitized summary>"` (choose `<type>` matching the issue/plan: `feat`, `fix`, `ci`, `chore`, `docs`, `refactor`, or `test`; omit `(#<NUMBER>)` / `(Closes #<NUMBER>)` from the subject so squash-merge + `release-please` don't duplicate references; try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies worktree `chdir`/`.git` access).
     - Write PR body (including `Closes #<NUMBER>`) to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (after commit so it is not committed).
     - Push from main workspace root with `BypassSandbox: true` (no `-C` flag): `git push -u origin feat/issue-<NUMBER>-<slug>`.
     - Run `gh pr create --base main --head feat/issue-<NUMBER>-<slug> --title "<type>: <sanitized title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (no `(#<NUMBER>)` in title — GitHub squash-merge appends `(#<PR_NUMBER>)` automatically).
  7. **Complete & Clean Up**:
     - `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "implemented"`.
     - Write comment to `worktrees/issue-<NUMBER>-<slug>/.gh-done-body.md` and run `gh issue comment <NUMBER> --body-file ...`.
     - Remove worktree: `git worktree remove worktrees/issue-<NUMBER>-<slug> --force` (try sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies `.git/worktrees`).

---

## 5. Operations & Troubleshooting

### Handling a Failed Run (`automation-failed`)
If a run encounters a compilation or execution failure:
1. The issue is tagged `automation-failed` with an explanatory comment.
2. The worktree is cleaned up automatically.
3. **Recovery**:
   - Inspect the issue comments to see the failure log.
   - Adjust the plan file or codebase directly.
   - Remove `automation-failed` and add `plan-ready` to retry implementation.

### Human Review & Merging PRs
- Once a PR is opened, both automations pause automatically.
- After a human reviews, validates, and merges the PR into `main` (closing the PR), the next scheduled run resumes the pipeline for the next issue.
- If a PR requires manual tweaks, commit to the PR branch directly before merging.

### Release Automation Coexistence (release-please)
- **Auto-Open Release PR on `push`:** `.github/workflows/release-please.yml` runs `googleapis/release-please-action` on every `push` to `main` (and manual `workflow_dispatch`) without `skip-github-pull-request`. Whenever releasable `feat:`/`fix:` commits land on `main`, it automatically opens or updates a single `chore(main): release 0.X.Y` PR updating `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, and `README.md`.
- **Intentional Core 1a Coordination Gate:** Core 1a (`gh pr list --state open`) intentionally does **not** exempt Release PRs. While a Release PR is open, Planner and Implementer sidecars pause so a human can review and merge the release quickly before the next issue starts; merging the Release PR triggers `push` on `main` to create the `v0.X.Y` git tag and GitHub Release, and sidecars resume automatically.
- **Verified Wave-Bump Procedure (`0.2.0`, `0.3.0`, `0.5.0`):** Because `release-please-action` ignores the `release-as` action input in manifest mode, push an empty commit on `main` (which automatically opens or updates the Release PR):
  `git commit --allow-empty -m "chore: release 0.2.0" -m "Release-As: 0.2.0"`
- **Repository Settings & Active `Protect main` Ruleset Note:** `Settings -> Actions -> General -> Allow GitHub Actions to create and approve pull requests` and the `Protect main` Ruleset (`#32`) are active (see `docs/REPO_AND_HOSTING_CONFIG.md`). Because PRs authored with the default `GITHUB_TOKEN` do not trigger `on: pull_request` workflows (preventing recursive runs), either close & reopen the Release PR (or push an update as a human) to trigger CI checks, merge via Repository Admin bypass once `main` is green, or configure a dedicated PAT/GitHub App token secret later.
- **Commit Context Reminder:** Include a `Context:` block in commit messages whenever `AGENTS.md`, `docs/`, or `.agents/` files change (per `.agents/commands/commit.md`).
- **Release PR Safety & Changelog Links:** Never push manual non-release edits to the bot-managed `release-please--branches--main--...` branch (`release-please` overwrites it on the next `main` push). Note that `release-please`'s `default` changelog turns every `#N` reference into `/issues/N` (works directly for issues, but GitHub's SPA UI can show "Unable to load page" on `/issues/<pr>` until hovered or reloaded; use `"changelog-type": "github"` in `release-please-config.json` if you want native `/pull/<pr>` links). Keeping `(#<issue>)` out of PR titles avoids duplicate `([#issue]) ([#pr])` entries in `CHANGELOG.md`.

### Access Grants & Windows Sandbox Notes
- Neither sidecar requests or requires `command(gh label create)`. All required access grants are strictly scoped to `gh issue`, `gh pr`, `git`, `npx tsc`, `npm test`, `npm run lint`, `npm run build`, `command(regex:npm --prefix (?:[^ ]*/)?worktrees/[^/ ]+ (test|run build|run lint))`, and local workspace operations.
- **Windows Sandbox & Worktrees**: Creating a worktree writes inside `.git/worktrees`, which Windows sandbox denies by default; creating/removing/committing in `worktrees/` and running `next build` inside it may require `BypassSandbox: true` fallback (already covered by `access_grants`), while `npx tsc ... --incremental false`, `npm --prefix worktrees/... run lint` (`eslint --ext .ts,.tsx src`), and `npm --prefix worktrees/... test` run cleanly inside `BypassSandbox: false`.
- **Permission Precedence**: Antigravity evaluates `Deny > Ask > Allow`. Global/project `Ask` or `Deny` rules (and `Non-Workspace File Access` for `~/.gemini/config/sidecars/`) override `Allow` rules and cause interactive prompts or denials across sessions.

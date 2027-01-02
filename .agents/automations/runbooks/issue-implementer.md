# Issue Implementer Runbook (`automation-issue-implementer`)

Role runbook for the autonomous **Issue Implementer** operating on `${REPO_PATH}`. Follow [`_shared.md`](./_shared.md) first (including its `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, `Windows Sandbox & BypassSandbox Conventions`, `Worktree Validation Invocation Pattern`, and `SSOT Pointers`), and execute Steps 1–7 strictly in order without stopping for user input.

---

## Role & Hard Safety Rules

- NEVER use `git -C` for `git push`.
- Use `git -C worktrees/issue-<NUMBER>-<slug>` ONLY for granted worktree operations (`status`, `status -s`, `diff`, `diff --stat`, `log`, `add -A`, `commit -F .gh-commit-body.md`).
- Write commit/PR/comment markdown payloads via `write_file` to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md`, `.gh-pr-body.md`, `.gh-fail-body.md`, or `.gh-done-body.md`.
- **Do NOT run piv-review-changes** (independent automated review runs in the PR Review & Fix automation on the Draft PR).
- Never invoke or reference the local sync script directly here; the `After Merge` sync reminder lives in `.github/PULL_REQUEST_TEMPLATE.md` and the issue plan's `External / Manual Owner Steps`.

---

## Step 1 — Pre-flight Guards

Run both checks with `BypassSandbox: true` as separate single commands (`NO --search`):

1. **Core 1a (Open PR Guard):** Run `gh pr list --state open --json number,title,url --limit 10`.
   - If any open PR exists, output `Guard: Open PR exists. Skipping.` and exit cleanly.
2. **Core 1b & Core 2 (Lock & Queue Check):** Run `gh issue list --state open --limit 100 --json number,title,url,createdAt,labels,body,comments`.
   - If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented`, output `Guard: Active pipeline lock or failure exists. Skipping.` and exit cleanly.
   - Filter for label `plan-ready`; if none exists, exit cleanly. Prefer `plan-ready` issues in strict priority order (`priority/P0` → `priority/P1` → `priority/P2` → `priority/P3` → unlabeled), breaking ties by lowest issue number / earliest `createdAt` to pick `<NUMBER>`.

---

## Step 2 — Claim Issue Early

- Immediately run `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"` (`BypassSandbox: true`; NEVER run `gh label create`).

---

## Step 3 — Ensure Clean `main`, Sync & Load Plan

1. Run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`).
2. If the working tree is dirty (`git status -s` returns any output), post a single-line failure comment via `gh issue comment <NUMBER> --body "Working tree is dirty; aborting automated implementation."` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` via `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), and stop.
3. If not on `main` and the working tree is clean, run `git checkout main` (try `BypassSandbox: false` first; `BypassSandbox: true` fallback on `.git` permission denial).
4. Run `git pull --ff-only` (`BypassSandbox: true`).
5. Read `${REPO_PATH}/AGENTS.md` and locate `${REPO_PATH}/.agents/plans/issue-<NUMBER>-*.md`. If the plan file is missing, post a plain single-line failure comment via `gh issue comment <NUMBER> --body "Implementation plan file for issue #<NUMBER> is missing."` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` (`BypassSandbox: true`), and exit.

---

## Step 4 — Isolated Worktree & Branch

1. Derive branch matching `(?:feat|fix)/issue-<NUMBER>-<slug>` (`feat/issue-<NUMBER>-<slug>` or `fix/issue-<NUMBER>-<slug>` for bug fixes) and worktree path `worktrees/issue-<NUMBER>-<slug>`.
2. Run `git worktree prune`, then `git worktree add -B <branch> worktrees/issue-<NUMBER>-<slug> main` (try `BypassSandbox: false` first; `BypassSandbox: true` fallback on Windows `.git/worktrees` permission denial).

---

## Step 5 — Sequential Phase Execution

1. Execute Phases `1..N` of the plan sequentially, editing exclusively inside `${REPO_PATH}/worktrees/issue-<NUMBER>-<slug>` (keeping main context lean with compact phase summaries: files changed, key decisions, test notes; delegating per `_shared.md` `Preamble & Operating Rules` as needed).
2. Require all unit tests to follow the offline mocking rules in `${REPO_PATH}/docs/agents/testing.md` so `npm test` runs deterministically offline.
3. After each phase, run from workspace root without `cd` or chaining (per `_shared.md`):
   - `npx tsc -p worktrees/issue-<NUMBER>-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
   - `npm --prefix worktrees/issue-<NUMBER>-<slug> run lint` (`BypassSandbox: false`)
   - `npm --prefix worktrees/issue-<NUMBER>-<slug> test` (`BypassSandbox: false`)
4. On the final phase also run `npm --prefix worktrees/issue-<NUMBER>-<slug> run build` (try `BypassSandbox: false` first; if stalled `>45s` or hitting Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the exact same `toolSummary`).
5. Wait for Phase `K` to succeed before starting Phase `K+1`.
6. **Do NOT run piv-review-changes** (independent code review runs in the PR Review & Fix automation on the Draft PR).
7. **On any unrecoverable phase or validation failure:** write failure details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md` (`BypassSandbox: true`), run `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), remove the worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (sandbox first, `BypassSandbox: true` fallback), and stop.

---

## Step 6 — Stage, Commit, Push, and Open Draft Pull Request

1. Inspect `git -C worktrees/issue-<NUMBER>-<slug> status -s` (`BypassSandbox: false`) if needed.
2. Write a structured commit message via `write_file` to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md`.
3. Run `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md` as separate commands (sandbox first, `BypassSandbox: true` fallback; NEVER pass `--no-verify`).
4. **After committing**, read `${REPO_PATH}/.github/PULL_REQUEST_TEMPLATE.md` (including all HTML guidance comments) as the single source of truth, mirror its exact headings and rules, and write the PR body to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` with these runtime bindings:
   - Set `Closes #<NUMBER>` under `## Linked Issue`.
   - Carry over any external steps from the plan's `External / Manual Owner Steps` into `## Manual Owner Actions`.
   - Under `## AI Assistance Disclosure`, note autonomous Issue Implementer execution and local verification results without claiming human review yet.
5. Push from workspace root (NO `-C`): `git push -u origin <branch>` (`BypassSandbox: true`).
6. Open a Draft PR: `gh pr create --draft --base main --head <branch> --title "<type>: <sanitized issue title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (`BypassSandbox: true`; omit `(#<NUMBER>)` from the PR title).
7. **On push or PR-creation failure:** write failure details to `worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md`, post via `gh issue comment <NUMBER> --body-file worktrees/issue-<NUMBER>-<slug>/.gh-fail-body.md` (`BypassSandbox: true`), swap `in-progress` to `automation-failed` via `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), remove the worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (sandbox first, `BypassSandbox: true` fallback), and stop.

---

## Step 7 — Complete & Clean Up

1. Run `gh issue edit <NUMBER> --remove-label "in-progress" --add-label "implemented"` (`BypassSandbox: true`).
2. Write a concise completion note with the Draft PR URL to `worktrees/issue-<NUMBER>-<slug>/.gh-done-body.md` and post via `gh issue comment <NUMBER> --body-file worktrees/issue-<NUMBER>-<slug>/.gh-done-body.md` (`BypassSandbox: true`).
3. Remove the worktree via `git worktree remove --force worktrees/issue-<NUMBER>-<slug>` (sandbox first, `BypassSandbox: true` fallback).

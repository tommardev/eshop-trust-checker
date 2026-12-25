# Issue Planner Runbook (`automation-issue-planner`)

Role runbook for the autonomous **Issue Planner** operating on `${REPO_PATH}`. Follow [`_shared.md`](./_shared.md) first (including its `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, and `SSOT Pointers`), and execute Steps 1–6 strictly in order without stopping for user input.

---

## Role & Hard Safety Rules

- Never use `git -C` with `BypassSandbox: true`.
- Write commit message payloads only via `write_file` to `${REPO_PATH}/.agents/plans/.gh-commit-body.md`.
- Never pass `--search` to `gh pr list` or `gh issue list`, never run `gh label create`, and never pass `--no-verify` to `git commit`.

---

## Step 1 — Pre-flight Guards

Run both checks with `BypassSandbox: true` as separate single commands (`NO --search`):

1. **Core 1a (Open PR Guard):** Run `gh pr list --state open --json number,title,url --limit 10`.
   - If any open PR exists, output `Guard: Open PR exists. Skipping.` and exit cleanly.
2. **Core 1b & Core 2 (Active Lock / Queued Plan Guard):** Run `gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url`.
   - If any open issue carries `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, `implemented`, or `plan-ready`, output `Guard: Active pipeline lock or queued plan-ready issue exists. Skipping.` and exit cleanly.

---

## Step 2 — Ensure Clean `main`, Sync & Select Next Unplanned Issue

1. From the Step 1 snapshot, exclude any open issue carrying `skip-automation`, then pick the single next eligible open unplanned issue using strict priority order:
   1. `priority/P0`
   2. `priority/P1`
   3. `priority/P2`
   4. `priority/P3`
   5. Unlabeled (no `priority/P*` label)
   Within the highest non-empty tier, prefer issues carrying `ready-for-plan`, then break remaining ties by lowest issue number / earliest `createdAt`. If none exists, exit cleanly.
2. Unconditionally run `git symbolic-ref --short HEAD` (`BypassSandbox: false`) and `git status -s` (`BypassSandbox: false`).
3. If the working tree is dirty (`git status -s` returns any output, even when already on `main`), stop and report cleanly without switching branches, pulling, or claiming.
4. If not on `main` and the working tree is clean, run `git checkout main` (try `BypassSandbox: false` first; `BypassSandbox: true` fallback on `.git` permission denial).
5. Run `git pull --ff-only` (`BypassSandbox: true`).
6. Run `git ls-files .agents/plans` (`BypassSandbox: false`): if `.agents/plans/issue-<number>-*.md` already exists, run `gh issue edit <number> --add-label "plan-ready" --remove-label "ready-for-plan"` (`BypassSandbox: true`) and exit cleanly.

---

## Step 3 — Claim Issue Early

- Immediately run `gh issue edit <number> --add-label "planning-in-progress"` (`BypassSandbox: true`; NEVER run `gh label create`).

---

## Step 4 — Generate Implementation Plan

1. Read `${REPO_PATH}/.agents/skills/piv-plan-implementation/SKILL.md` and `${REPO_PATH}/AGENTS.md`.
2. Inspect affected modules, existing tests, and relevant `${REPO_PATH}/docs/agents/*.md` files (delegating per `_shared.md` `Preamble & Operating Rules` as needed).
3. Synthesize a complete, one-pass implementation plan and write it to `${REPO_PATH}/.agents/plans/issue-<number>-<kebab-slug>.md`, including an `OPEN QUESTIONS / ASSUMPTIONS` section.
4. Explicitly require in the plan:
   - All unit tests follow the offline mocking rules in `${REPO_PATH}/docs/agents/testing.md` so `npm test` runs deterministically offline in sandbox.
   - Full validation uses the 4 standard commands from `AGENTS.md` and `docs/agents/testing.md`: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.
   - A 2-tier verification split per `${REPO_PATH}/docs/agents/planning.md` separating `Agent-Runnable Verification` (local probes, CLI checks, DevTools checks) from `External / Manual Owner Steps` (`Before Merge` / `After Merge`, or `None`); if the plan touches `.agents/automations/**`, explicitly list `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `After Merge` (per `${REPO_PATH}/.github/PULL_REQUEST_TEMPLATE.md`).

---

## Step 5 — Stage, Commit, and Push Plan

1. Write a structured commit message via `write_file` to `${REPO_PATH}/.agents/plans/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table for implementation plan commits).
2. Run `git add .agents/plans/issue-<number>-<kebab-slug>.md` and `git commit -F .agents/plans/.gh-commit-body.md` as separate commands (try `BypassSandbox: false` first; `BypassSandbox: true` fallback on `.git` permission denial; NEVER pass `--no-verify`).
3. Run `git push origin main` (`BypassSandbox: true`).
4. **Error handling:** On any unrecoverable error in Steps 4–5, swap `planning-in-progress` to `automation-failed` via `gh issue edit <number> --remove-label "planning-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), post a plain single-line comment via `gh issue comment <number> --body "..."` (`BypassSandbox: true`, no backticks or `$`) explaining the failure, and exit.

---

## Step 6 — Release Lock & Announce

1. Run `gh issue edit <number> --add-label "plan-ready" --remove-label "planning-in-progress" --remove-label "ready-for-plan"` (`BypassSandbox: true`).
2. Post a concise single-line confirmation via `gh issue comment <number> --body "Implementation plan committed to .agents/plans/issue-<number>-<kebab-slug>.md and issue marked plan-ready."` (`BypassSandbox: true`).

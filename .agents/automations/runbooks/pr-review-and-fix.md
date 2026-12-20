# PR Review & Fix Runbook (`automation-pr-review-and-fix`)

Role runbook for the autonomous **PR Review & Fix** automation operating on `${REPO_PATH}`. Follow [`_shared.md`](./_shared.md) first (always read runbooks from `${REPO_PATH}`, never from a PR worktree), and execute Steps 1–6 strictly in order without stopping for user input.

---

## Role & Hard Prohibitions

- NEVER run `gh pr checkout` (mutates the main working tree).
- NEVER write `.claude/code-reviews/` (not gitignored).
- NEVER call `gh pr review` (`--approve` or `--request-changes` fails with HTTP 422 on self-authored PRs).
- NEVER call `gh pr merge`.
- NEVER call `gh issue create`.
- NEVER call `gh label create`.
- NEVER run `npm install`.
- NEVER use `git -C` for `git push` or pass `--force` to `git push`.

---

## Step 1 — Strict Target-PR Gate

1. Run `gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10` (`BypassSandbox: true`).
   - Require an open PR with `isDraft === true`, `baseRefName === "main"`, and `headRefName` matching `^(feat|fix)/issue-[0-9]+-`.
   - Extract `<PR>` and `<ISSUE_NUM>` from `headRefName` or `Closes #<N>`. If none matches, the PR is already ready, or it is a `release-please` PR, exit cleanly.
2. Run `gh issue list --state open --limit 100 --json number,title,labels,url` (`BypassSandbox: true`):
   - If any open issue has label `automation-failed`, `in-progress`, `planning-in-progress`, or `review-in-progress`, exit cleanly.
   - Require linked issue `#<ISSUE_NUM>` to be open AND carry label `implemented`; otherwise exit cleanly.
3. Run `git worktree list --porcelain` (`BypassSandbox: false`):
   - If any active worktree under `worktrees/` already exists, exit cleanly.
4. Run `gh pr view <PR> --json comments,headRefOid,mergeable` (`BypassSandbox: true`):
   - **Dual-marker idempotency check:** exit cleanly if any PR comment body already contains `<!-- automation-review-v1:` OR legacy `<!-- sidecar-review-v1:`.
   - Capture `<HEAD_SHA>` from `headRefOid`.
5. Inspect `mergeable`:
   - If `mergeable === "UNKNOWN"`, output `Guard: PR #<PR> mergeability is UNKNOWN. Retrying next tick.` and exit cleanly.
   - If `mergeable === "CONFLICTING"`, fail closed (do NOT silently deadlock):
     1. Run `git fetch origin <headRefName>` (`BypassSandbox: true`), `git worktree prune`, and `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>` (sandbox first, `BypassSandbox: true` fallback).
     2. Write a blocking review comment to `worktrees/review-pr-<PR>/.gh-review-body.md` containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->` explaining the merge conflict against `main`.
     3. Post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`), run `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` (`BypassSandbox: true`; pre-claim fail-closed; `review-in-progress` not yet claimed), remove the worktree via `git worktree remove --force worktrees/review-pr-<PR>` (sandbox first, `BypassSandbox: true` fallback), and exit.

---

## Step 2 — CI-Aware Gate

1. Read the active required `Protect main` status checks from `${REPO_PATH}/docs/REPO_AND_HOSTING_CONFIG.md` Section 2.
2. Check PR checks via `gh pr checks <PR>` (or `statusCheckRollup` via `gh pr view <PR> --json statusCheckRollup`, `BypassSandbox: true`).
3. If any required check is pending, queued, or in progress, output `Guard: Required CI checks still running for PR #<PR>. Retrying next tick.` and exit cleanly.
4. If any required check has failed, record the failing check(s) as verified High/Critical findings to investigate in Step 4.
5. Do NOT wait on or blindly block on informational `smoke`; if `smoke` is already `FAILED`, note it under `Human Triage` (and only fix if the root cause is clearly inside the PR diff).
6. **Claim Review Lock:** Immediately after Step 1 and Step 2 pass (no required checks pending), run `gh issue edit <ISSUE_NUM> --add-label "review-in-progress"` (`BypassSandbox: true`; NEVER run `gh label create`).

---

## Step 3 — Isolated Worktree, Crash Guard & Gitignore Safety

1. Run `git fetch origin main` (`BypassSandbox: true`) and `git fetch origin <headRefName>` (`BypassSandbox: true`) as separate commands, then `git worktree prune`, then `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>` (sandbox first, `BypassSandbox: true` fallback on Windows `.git/worktrees` permission denial).
2. **Crash Guard:** Run `git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s` (`BypassSandbox: false`).
   - If any commit subject starts with `fix(review):` (matching `.agents/commands/commit.md`), do NOT run a second fix pass: write a fail-closed blocking PR comment to `worktrees/review-pr-<PR>/.gh-review-body.md` containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->` explaining that a prior `fix(review):` commit already exists on the branch, post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`), run `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), remove the worktree via `git worktree remove --force worktrees/review-pr-<PR>` (sandbox first, `BypassSandbox: true` fallback), and exit.
3. Write review comment markdown exclusively to `worktrees/review-pr-<PR>/.gh-review-body.md` and any fix commit message to `worktrees/review-pr-<PR>/.gh-commit-body.md` (gitignored via `.gh-*-body.md`).
4. Always remove `worktrees/review-pr-<PR>` via `git worktree remove --force worktrees/review-pr-<PR>` on both success and failure paths.

---

## Step 4 — Structured Review & 3-Tier Severity Merge Bar

1. Read `${REPO_PATH}/AGENTS.md`, relevant `${REPO_PATH}/docs/agents/*.md`, linked plan `${REPO_PATH}/.agents/plans/issue-<ISSUE_NUM>-*.md`, `${REPO_PATH}/.agents/skills/piv-review-pr/SKILL.md`, and `${REPO_PATH}/.agents/skills/piv-fix-review-findings/SKILL.md` — explicitly overriding interactive pauses, `gh pr checkout`, `.claude/code-reviews/`, `gh issue create`, and `gh pr review` for unattended mode.
2. Capture the diff via `gh pr diff <PR>` (`BypassSandbox: true`) and/or `git -C worktrees/review-pr-<PR> diff origin/main...HEAD` (`BypassSandbox: false`), then run a clean-context, read-only review of the diff and changed files inside `worktrees/review-pr-<PR>` (returning severity-ranked `file:line` findings) before applying any single surgical fix pass in the worktree.
3. Classify every finding strictly into 3 tiers:
   - **Auto-Fix** (max 1 surgical `fix(review): <concise summary>` pass): verified Critical and High defects (with concrete reachable trigger/evidence, including in-scope failing required CI checks) and surgical, low-risk, in-scope Medium issues directly in changed files, **plus** up to **1–3 objective, mechanical, zero-risk Low fixes strictly in changed lines** (dead code or unused imports/variables/helpers introduced by the PR, typos in user-facing copy/docs/comments in the diff, stale comments/JSDoc contradicting the newly changed code, or trivial deterministic cleanup with zero behavior change) **only as piggyback when a `fix(review):` commit is already being made** (never create a standalone fix commit or trigger a full CI re-run solely for Low/Nits on an otherwise clean, CI-green PR); add or update unit tests following the offline mocking rules in `${REPO_PATH}/docs/agents/testing.md`.
   - **Human Triage** (PR comment only; NEVER call `gh issue create`): out-of-scope Medium items, untouched files, informational `smoke` failures outside the PR diff, plan tradeoffs, or anything touching `AGENTS.md` `Ask first` boundaries (new npm dependencies, database migrations, scoring thresholds, public API schemas), **plus** at most **2 non-blocking `Nit:` notes** when an otherwise clean, CI-green PR has high-value objective Low items (e.g., user-facing/doc typo or dead code) intentionally not auto-committed to avoid CI churn.
   - **Drop (Always)**: subjective style or naming preferences, formatting not enforced by ESLint, speculative abstractions/refactors, and edits to untouched lines or files.

---

## Step 5 — Post-Fix Diff Hygiene & 4 Validations

1. If edits were applied in Step 4:
   - Inspect `git -C worktrees/review-pr-<PR> diff` (`BypassSandbox: false`) and `git -C worktrees/review-pr-<PR> status -s` (`BypassSandbox: false`) and REJECT any newly introduced `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, deleted or skipped tests (`.skip`, `it.skip`, `describe.skip`), or prohibited edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md` per `AGENTS.md`.
   - Run all 4 local validations targeting `worktrees/review-pr-<PR>` per `_shared.md` as separate commands:
     1. `npx tsc -p worktrees/review-pr-<PR>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
     2. `npm --prefix worktrees/review-pr-<PR> run lint` (`BypassSandbox: false`)
     3. `npm --prefix worktrees/review-pr-<PR> test` (`BypassSandbox: false`)
     4. `npm --prefix worktrees/review-pr-<PR> run build` (try `BypassSandbox: false` first; if stalled `>45s` or hitting Windows `.next` `EPERM`/hang, cancel and retry with `BypassSandbox: true` using the exact same `toolSummary`)
   - If diff hygiene is clean and all 4 validations pass: write a structured commit message via `write_file` to `worktrees/review-pr-<PR>/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md` using the canonical `fix(review):` prefix so Step 3's Crash Guard (`log origin/main..HEAD --format=%s`) continues to match, run `git -C worktrees/review-pr-<PR> add -A` and `git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md` (sandbox first, `BypassSandbox: true` fallback; NEVER pass `--no-verify`), push from workspace root (NO `-C`, NO `--force`) via `git push origin <headRefName>` (`BypassSandbox: true`), and refresh `<HEAD_SHA>` via `git -C worktrees/review-pr-<PR> rev-parse HEAD` (`BypassSandbox: false`).
2. If zero edits were made AND Step 2 required CI checks already passed on the exact `headRefOid`, skip redundant local re-run of the 4 validations; otherwise run all 4 local validations before promoting.

---

## Step 6 — Fail-Closed vs. Ready Promotion (GitHub Self-Review Rule)

- Standardize the emitted idempotency marker to `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=<ready|fixed-ready|blocked> -->`.
- **Fail-Closed Path** (if any Critical or unfixed High remains, diff hygiene failed, or any of the 4 validations failed): do NOT push broken edits, do NOT call `gh pr ready`, keep the PR as Draft, write a structured review comment to `worktrees/review-pr-<PR>/.gh-review-body.md` containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=blocked -->` plus blocking `file:line` findings and validation output, post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`), run `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`), and remove the worktree via `git worktree remove --force worktrees/review-pr-<PR>` (sandbox first, `BypassSandbox: true` fallback).
- **Pass / Promote Path** (zero remaining Critical/High, diff hygiene clean, validations green): write a concise review summary to `worktrees/review-pr-<PR>/.gh-review-body.md` containing `<!-- automation-review-v1: pr=<PR> head=<HEAD_SHA> pass=1 outcome=<ready|fixed-ready> -->` (`outcome=ready` if no fix commit was pushed, or `outcome=fixed-ready` with refreshed `<HEAD_SHA>` after 1 fix pass), fixes applied (with commit SHA if any), validation evidence, and `Human Triage` notes (or `None`), post via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`), promote via `gh pr ready <PR>` (`BypassSandbox: true`), release the review lock via `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"` (`BypassSandbox: true`, keeping `implemented` + native Ready PR as SSOT), and remove the worktree via `git worktree remove --force worktrees/review-pr-<PR>` (sandbox first, `BypassSandbox: true` fallback).

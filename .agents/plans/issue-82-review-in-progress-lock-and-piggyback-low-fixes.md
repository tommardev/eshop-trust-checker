# Feature: Add `review-in-progress` Lock Label and Piggyback Objective Low Fixes to PR Review & Fix (Issue #82)

The following plan is complete and self-contained for one-pass execution by an autonomous implementation agent. Validate codebase file contents and line references before editing, and execute phases strictly in order so `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm test` remain green after every phase.

Pay special attention to:
- **Never create labels from automations (`AGENTS.md` / `docs/agents/planning.md`):** Do **not** add `gh label create` to any runbook, template grant, or test fixture as an allowed command. The `review-in-progress` label (`#fbca04`, description: `Automated PR review and fix in progress`) is pre-created manually by the repo owner under `Before Merge`.
- **Dual regex-grant hygiene (`tests/governance/automations-templates.test.ts`):** Every `command(regex:...)` grant in `automation.template.json` must compile cleanly with `new RegExp()`, contain **zero** literal spaces inside `(...)`, `[...]`, or `"..."`, and pass `matchesGrantBothSemantics` (both Windows full-line and POSIX token-prefix matchers).
- **Preserve all existing technical guards in `pr-review-and-fix.md`:** Keep `isDraft`, `baseRefName === "main"`, `^(feat|fix)/issue-[0-9]+-`, CI-Aware Gate, `mergeable` (`UNKNOWN` retry / `CONFLICTING` pre-claim fail-closed), dual HTML idempotency marker (`<!-- automation-review-v1:` + legacy `<!-- sidecar-review-v1:`), `fix(review):` Crash Guard, and local `worktrees/` check intact.
- **Branch vs. commit/PR prefix gotcha:** Use branch name `feat/issue-82-review-in-progress-lock-and-piggyback-low-fixes` (matching Issue Implementer and PR Review & Fix's `(?:feat|fix)/issue-[0-9]+-` regex grants and gate), while using `chore(automations): ...` for the commit and PR title so Pre-1.0 SemVer does not trigger an unnecessary version bump.
- **Human air-gap & sanitization (`AGENTS.md` / `docs/agents/security.md`):** Edit only version-controlled repository files inside the worktree. Never touch live `~/.gemini/config/` files or run `sync-automations.ps1` against live user config. Keep zero personal OS paths and zero `projectId` references across `.agents/automations/**`.
- **Preserve `commit-msg-validator.test.ts` required doc tokens:** When editing `docs/AUTOMATION_WORKFLOW.md`, keep all 6 tokens asserted by `tests/governance/commit-msg-validator.test.ts:624-637` (`.agents/plans/.gh-commit-body.md`, `git commit -F .agents/plans/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `scripts/validate-commit-msg.mjs`, `sync-automations.ps1`, `npm run hooks:install`).

---

## Feature Description

Follow up on PR `#81` (`#80`) with two cohesive operational improvements to the autonomous pipeline:
1. **Symmetric In-Flight Lock Visibility (`review-in-progress`, Option A):** Give `Automation: PR Review & Fix` an explicit in-flight GitHub issue lock label (`review-in-progress`, `#fbca04`) symmetric with `Automation: Issue Planner` (`planning-in-progress`) and `Automation: Issue Implementer` (`in-progress`). Enforce `review-in-progress` in **Core 1b** across all three runbooks and docs, add exact claim/release/fail-closed label transitions in `pr-review-and-fix.md`, grant only the 4 narrowly scoped `gh issue edit <N>` transition regexes in `automation-pr-review-and-fix/automation.template.json`, and document stale-lock crash recovery.
2. **Refined Step 4 Low / Nits Merge Bar (Piggyback Objective Low + Drop Subjective, Option 1):** Allow PR Review & Fix to piggyback up to **1–3 objective, mechanical, zero-risk Low fixes strictly in changed lines** only when a `fix(review):` commit is already being made (never triggering a standalone fix commit or extra CI re-run for Low/Nits on an otherwise clean, CI-green PR), permit at most **2 non-blocking `Nit:` notes** under `Human Triage` when a clean CI-green PR has high-value objective Low items intentionally skipped to avoid CI churn, and continue dropping all subjective/speculative nits and untouched-line edits.

---

## User Story

As a repository maintainer operating the three-stage autonomous issue pipeline (`Issue Planner` -> `Issue Implementer` -> `PR Review & Fix`)
I want visible `review-in-progress` lock symmetry in GitHub issue labels and a pragmatic piggyback policy for objective mechanical Low findings
So that active PR review runs are immediately visible and protected against overlapping ticks, while objective typo/dead-code cleanups land cleanly alongside real fixes without causing pointless CI churn on already-clean PRs.

---

## Problem Statement

1. **Asymmetric in-flight visibility:** `Issue Planner` (`planning-in-progress`) and `Issue Implementer` (`in-progress`) both expose active runs via yellow (`#fbca04`) GitHub issue lock labels checked in Core 1b, whereas `PR Review & Fix` currently has no issue-level in-flight lock label. Without `review-in-progress`, GitHub issue triage cannot distinguish an idle `implemented` Draft PR waiting for CI from one actively undergoing review/fix, and Core 1b lacks an explicit lock guard for active review runs.
2. **All-or-nothing Low/Nit handling:** Step 4 in `pr-review-and-fix.md` currently drops all Low findings unconditionally. When `PR Review & Fix` is already pushing a `fix(review):` commit for a Critical/High/in-scope Medium issue, ignoring obvious mechanical Low defects in the same changed lines (such as a newly introduced unused import or doc typo) leaves avoidable noise behind; conversely, committing Low-only fixes on a clean CI-green PR would waste CI cycles.

---

## Solution Statement

- Update the pre-created workflow label count from `7` to `8` in `.agents/automations/runbooks/_shared.md` and `docs/AUTOMATION_WORKFLOW.md`, add `review-in-progress` (`#fbca04`, `Automated PR review and fix in progress`) to `docs/AUTOMATION_WORKFLOW.md` and `docs/agents/planning.md`, and add `review-in-progress` to the **Core 1b** open-issue lock check across all 3 runbooks (`issue-planner.md`, `issue-implementer.md`, `pr-review-and-fix.md`) and `docs/AUTOMATION_WORKFLOW.md`.
- Wire the 4 exact `gh issue edit <ISSUE_NUM>` lock transitions in `.agents/automations/runbooks/pr-review-and-fix.md` (pre-claim `CONFLICTING` keeps `--add-label "automation-failed"`; claim `--add-label "review-in-progress"` immediately after Step 1 + Step 2 pass; post-claim fail-closed swaps `--remove-label "review-in-progress" --add-label "automation-failed"` in Step 3 Crash Guard and Step 6 Fail-Closed; Step 6 Pass/Promote releases `--remove-label "review-in-progress"` after `gh pr ready <PR>` while keeping `implemented`).
- Add the 3 new narrowly scoped `command(regex:...)` grants alongside the existing `automation-failed` grant in `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` (4 single-purpose grants total; zero broad `command(gh issue edit)`, zero `gh label create`, zero `gh issue comment`).
- Refine Step 4's 3-tier severity bar in `.agents/automations/runbooks/pr-review-and-fix.md` and mirror it in `docs/AUTOMATION_WORKFLOW.md` (Option 1: piggyback 1–3 objective mechanical Low fixes only when already making a `fix(review):` commit; up to 2 non-blocking `Nit:` notes under `Human Triage` on otherwise clean CI-green PRs; always drop subjective/speculative nits and untouched lines/files).
- Expand offline governance contract tests in `tests/governance/automations-templates.test.ts` to verify label count, Core 1b coverage across all 3 runbooks, PR Review & Fix lock transitions, Step 4 piggyback/drop rules, bare `command(gh issue edit)` exclusion, and dual-semantics (`matchesGrantBothSemantics`) acceptance of all 4 transitions (quoted and unquoted) plus rejection of unauthorized label edits.

---

## Out of Scope / Non-Goals

- Not changing: Any existing technical guard in `pr-review-and-fix.md` (`isDraft`, `baseRefName === "main"`, `^(feat|fix)/issue-[0-9]+-`, CI-Aware Gate, `mergeable` check, dual HTML idempotency marker `<!-- automation-review-v1:` / `<!-- sidecar-review-v1:`, `fix(review):` Crash Guard, or local `worktrees/` check).
- Not included: Adding a redundant `ready-for-review` or `reviewed` label that duplicates GitHub's native Draft vs. Ready PR state.
- Not included: Allowing autonomous standalone commits for subjective/speculative Low/Nits or edits outside changed PR lines.
- Not changing: Application code under `src/`, `scripts/`, `.github/workflows/`, `docs/agents/security.md`, historical `.agents/plans/issue-*.md` files, or Pre-1.0 version/changelog files (`package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`).
- Not included: Modifying live `~/.gemini/config/` files, running `sync-automations.ps1` against live user config, or running `gh label create` from any automation (both are manual owner steps in Tier 2).

---

## Feature Metadata

- **Feature Type**: Enhancement / Governance & Automation Workflow Refinement
- **Estimated Complexity**: Low-Medium (focused edits across 4 Markdown runbooks, 1 Antigravity template JSON, 2 docs files, and 1 offline governance contract test suite; zero `src/` or dependency changes)
- **Primary Systems Affected**: `.agents/automations/runbooks/{_shared,issue-planner,issue-implementer,pr-review-and-fix}.md`, `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `tests/governance/automations-templates.test.ts`
- **Dependencies**: None (follow-up to merged PR `#81` / Issue `#80`; zero new npm packages)

---

## Related Work

**Implements**: Issue `#82` (`chore(automations): add review-in-progress lock label and piggyback objective Low fixes to PR Review & Fix`)

**Back-references**:
- `.agents/plans/issue-80-thin-trigger-runbooks-automation-cutover-and-safe-sync.md` — Established the `.agents/automations/runbooks/` thin-trigger architecture, `automation-pr-review-and-fix` naming, and `tests/governance/automations-templates.test.ts` contract suite.
- `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` — Original Draft-PR review handoff, `matchesGrantBothSemantics` helper, and least-privilege review grants.

**Forward-references**:
- (none yet)

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ BEFORE IMPLEMENTING)

- `.agents/automations/runbooks/_shared.md` (`L34-42`, `L65-74`) — Shared command-line safety rule (`L40` states `all 7 workflow labels are pre-created in GitHub`) and SSOT pointers.
- `.agents/automations/runbooks/issue-planner.md` (`L15-24`) — Step 1 Core 1b open-issue lock guard (`L22`).
- `.agents/automations/runbooks/issue-implementer.md` (`L17-26`) — Step 1 Core 1b open-issue lock guard (`L24`).
- `.agents/automations/runbooks/pr-review-and-fix.md` (`L20-91`) — Full PR Review & Fix workflow: Step 1 Core 1b (`L26`), Step 1.5 `CONFLICTING` (`L35-38`), Step 2 CI-Aware Gate (`L42-48`), Step 3 Crash Guard (`L52-58`), Step 4 3-tier severity merge bar (`L62-69`), Step 5 diff hygiene & validations (`L73-83`), and Step 6 Fail-Closed vs. Pass/Promote (`L87-91`).
- `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` (`L12`, `L18-49`) — `description` (`L12`) and `access_grants` (`L29` holds existing `gh issue edit` `automation-failed` regex grant).
- `docs/AUTOMATION_WORKFLOW.md` (`L17-35`, `L69-92`, `L115-120`, `L150-156`, `L192-235`, `L248-255`, `L271-275`) — Mermaid state machine, Concurrency Rules Core 1b table, Label Catalog (`7` -> `8`), per-automation Execution Flows, Step 4 severity bar, troubleshooting/recovery, and grant summary.
- `docs/agents/planning.md` (`L31-38`) — `## Labels & Autonomous Queue Rules` (`L36` lifecycle labels list).
- `tests/governance/automations-templates.test.ts` (`L132-171`, `L375-447`, `L449-550`, `L552-720`, `L722-779`, `L899-960`, `L1107-1169`) — Dual-semantics matcher (`matchesGrantBothSemantics`), per-role runbook assertions, regex hygiene loop, command simulations (`reviewerAllowed` / `reviewerRejected`), and shared runbook assertions.
- `tests/governance/commit-msg-validator.test.ts` (`L624-637`) — Read-only reference listing the 6 exact tokens that MUST remain present in `docs/AUTOMATION_WORKFLOW.md`.

### New Files to Create

- None (all changes modify existing version-controlled runbooks, template, docs, and governance tests).

### Relevant Documentation (READ BEFORE IMPLEMENTING)

- `AGENTS.md` — Repo precedence, boundaries (`Never` create labels / touch live `~/.gemini/config/` / bump versions), and commit rules.
- `docs/agents/planning.md` — Label catalog rules, branch/PR naming, and 2-tier verification split.
- `docs/agents/testing.md` — Offline `node --test` execution, explicit `.ts`/`.mjs` relative imports under `tests/`, and 4 standard validation commands.
- `docs/agents/security.md` — Local automation human air-gap, sanitization hygiene, and least-privilege review grants.
- `docs/agents/conventions.md` — Doc boundaries and Pre-1.0 SemVer rules.
- `.agents/commands/commit.md` — Conventional Commits, `-F .gh-commit-body.md`, and standalone `Context:` bullet requirement.
- `.github/PULL_REQUEST_TEMPLATE.md` — Standardized evidence-first PR body contract (including `## Manual Owner Actions` -> `### Before Merge` and `### After Merge`).

### Patterns to Follow

**1. Token-Clean Dual-Semantics `gh issue edit` Regex Grants (`automation-pr-review-and-fix/automation.template.json`):**
Mirror existing `L29` (`command(regex:gh issue edit [0-9]+ --add-label "?automation-failed"?)`) as 4 single-purpose, space-free-inside-group regex grants covering ONLY the exact 4 transitions:
```json
      "command(regex:gh issue edit [0-9]+ --add-label \"?automation-failed\"?)",
      "command(regex:gh issue edit [0-9]+ --add-label \"?review-in-progress\"?)",
      "command(regex:gh issue edit [0-9]+ --remove-label \"?review-in-progress\"?)",
      "command(regex:gh issue edit [0-9]+ --remove-label \"?review-in-progress\"? --add-label \"?automation-failed\"?)",
```
Why this pattern works cleanly under `matchesGrantBothSemantics` (`tests/governance/automations-templates.test.ts:132-159`) and regex hygiene (`L753-777`):
- Zero spaces inside `[...]`, `(...)`, or `"..."`.
- Each space separates exact shell tokens (`6` tokens for single-flag grants; `8` tokens for the swap grant).
- Matches both quoted (`"review-in-progress"`) and unquoted (`review-in-progress`) label arguments.
- Windows full-line anchor `^(?:...)$` rejects extra trailing flags (e.g., `--remove-label "review-in-progress" --add-label "priority"`), and every unauthorized label (`priority`, `plan-ready`, `implemented`) or flag (`--title`, `gh label create`) is rejected.

**2. Runbook Lock-Transition Order (`pr-review-and-fix.md`):**
- **Pre-claim fail-closed (Step 1.5 `CONFLICTING`):** `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` (`BypassSandbox: true`; lock not yet claimed).
- **Claim lock (Step 2.6, immediately after Step 1 + Step 2 CI-Aware Gate pass):** `gh issue edit <ISSUE_NUM> --add-label "review-in-progress"` (`BypassSandbox: true`; NEVER run `gh label create`).
- **Post-claim fail-closed (Step 3.2 Crash Guard & Step 6 Fail-Closed):** `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`).
- **Pass / Promote (Step 6):** After `gh pr ready <PR>` succeeds, run `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"` (`BypassSandbox: true`) — keeping `implemented` + native Ready PR as SSOT — then remove `worktrees/review-pr-<PR>` with `--force`.

**3. Offline Governance Test Pattern (`tests/governance/automations-templates.test.ts`):**
- Pure offline `node:test`, `node:assert/strict`, `node:fs`, `node:path` using `readRepoText(...)` and `readTemplate(...)` from `../helpers/workflow-yaml.ts`. Zero network calls, zero touches to `~/.gemini/config/`.

---

## IMPLEMENTATION PLAN

> **Sequencing invariant for Issue Implementer:** Because the implementer runs `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm test` after **every** phase, Phase 1 lands all 4 runbooks, `automation-pr-review-and-fix/automation.template.json`, and `tests/governance/automations-templates.test.ts` together so `npm test` passes 100% at the Phase 1 boundary. Phase 2 updates `docs/AUTOMATION_WORKFLOW.md` and `docs/agents/planning.md`, then runs the full 4-gate validation (`tsc`, `lint`, `test`, `build`) plus Agent-Runnable Verification.

### Phase 1: Runbooks, PR Review & Fix Template Grants, & Governance Contract Tests

Implement the `review-in-progress` lock label across all 4 runbooks, wire the 4 scoped `gh issue edit` grants in `automation-pr-review-and-fix/automation.template.json`, refine Step 4's Low/Nits severity bar in `pr-review-and-fix.md`, and add full offline contract test coverage in `tests/governance/automations-templates.test.ts`.

**Tasks:**
1. Update `.agents/automations/runbooks/_shared.md` (`7` -> `8` pre-created workflow labels).
2. Update `.agents/automations/runbooks/issue-planner.md` (add `review-in-progress` to Step 1 Core 1b).
3. Update `.agents/automations/runbooks/issue-implementer.md` (add `review-in-progress` to Step 1 Core 1b).
4. Update `.agents/automations/runbooks/pr-review-and-fix.md` (add `review-in-progress` to Step 1 Core 1b, add the 4 exact lock transitions across Steps 1.5 / 2.6 / 3.2 / 6, and refine Step 4's 3-tier severity merge bar with Option 1 piggyback objective Low + up to 2 non-blocking `Nit:` notes + always-drop subjective nits).
5. Update `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` (add the 3 new narrowly scoped `gh issue edit` regex grants alongside `L29` and refresh `description` cleanly).
6. Update `tests/governance/automations-templates.test.ts` (assert `8 workflow labels`, `review-in-progress` across all 3 runbooks and PR Review & Fix transitions, Step 4 piggyback/drop rules, bare `command(gh issue edit)` exclusion, all 4 scoped grants, and quoted/unquoted allowed + rejected command simulations via `matchesGrantBothSemantics`).

### Phase 2: Documentation Alignment & Full 4-Gate Verification

**Depends on:** Phase 1 (docs mirror exact runbook steps, lock transitions, severity rules, and grant contracts landed in Phase 1).

Synchronize `docs/AUTOMATION_WORKFLOW.md` and `docs/agents/planning.md` with Phase 1, then run all 4 validation commands (`tsc`, `lint`, `test`, `build`) and Agent-Runnable Verification probes.

**Tasks:**
7. Update `docs/AUTOMATION_WORKFLOW.md` (Mermaid state diagram, Core 1b concurrency table, Section 3 Label Catalog `7` -> `8` + `review-in-progress` row, Section 4 per-automation specs + Step 4 severity bar, Section 5 stale `review-in-progress` crash recovery + grant summary).
8. Update `docs/agents/planning.md` (add `review-in-progress` to lifecycle labels list).

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently testable.

### 1. UPDATE `.agents/automations/runbooks/_shared.md`

- **IMPLEMENT**:
  - At `L40`, update `- Never run \`gh label create\` (all 7 workflow labels are pre-created in GitHub).` -> `- Never run \`gh label create\` (all 8 workflow labels are pre-created in GitHub).`
- **PATTERN**: `.agents/automations/runbooks/_shared.md:34-42`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Preserve all shared preamble tokens asserted by `tests/governance/automations-templates.test.ts:1108-1122` and zero personal paths / `projectId` hygiene.
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1 (label count `7` -> `8` in `_shared.md`)

### 2. UPDATE `.agents/automations/runbooks/issue-planner.md`

- **IMPLEMENT**:
  - At `L22` (Step 1 Core 1b & Core 2), add `review-in-progress` to the blocking open-issue label list:
    ``If any open issue carries `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, `implemented`, or `plan-ready`, output `Guard: Active pipeline lock or queued plan-ready issue exists. Skipping.` and exit cleanly.``
- **PATTERN**: `.agents/automations/runbooks/issue-planner.md:15-24`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Do not introduce `sidecar` wording or `WhoisChecker` (both forbidden by `automations-templates.test.ts:413-422`).
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1 (add `review-in-progress` to Core 1b in `issue-planner.md`)

### 3. UPDATE `.agents/automations/runbooks/issue-implementer.md`

- **IMPLEMENT**:
  - At `L24` (Step 1 Core 1b & Core 2), add `review-in-progress` to the blocking open-issue label list:
    ``If any open issue has `automation-failed`, `in-progress`, `planning-in-progress`, `review-in-progress`, or `implemented`, output `Guard: Active pipeline lock or failure exists. Skipping.` and exit cleanly.``
- **PATTERN**: `.agents/automations/runbooks/issue-implementer.md:17-26`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Do not introduce `sidecar`, `WhoisChecker`, or `sync-automations.ps1` (all checked by `automations-templates.test.ts:485-499`).
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1 (add `review-in-progress` to Core 1b in `issue-implementer.md`)

### 4. UPDATE `.agents/automations/runbooks/pr-review-and-fix.md`

- **IMPLEMENT**:
  1. **Step 1.2 (`L26`, Core 1b):** Add `review-in-progress` to the open-issue lock check:
     ``If any open issue has label `automation-failed`, `in-progress`, `planning-in-progress`, or `review-in-progress`, exit cleanly.``
  2. **Step 1.5 (`L38`, pre-claim `CONFLICTING`):** Keep `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` (`BypassSandbox: true`) and explicitly note `(pre-claim fail-closed; review-in-progress not yet claimed)`.
  3. **Step 2.6 (add right after `L48`, Claim Lock):**
     ``6. **Claim Review Lock:** Immediately after Step 1 and Step 2 pass (no required checks pending), run `gh issue edit <ISSUE_NUM> --add-label "review-in-progress"` (`BypassSandbox: true`; NEVER run `gh label create`).``
  4. **Step 3.2 (`L56`, Crash Guard — post-claim fail-closed):** Replace `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` with `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`).
  5. **Step 4.3 (`L66-69`, Refined 3-tier severity merge bar — Option 1):** Replace the 3 bullet definitions with:
     - **Auto-Fix** (max 1 surgical `fix(review): <concise summary>` pass): verified Critical and High defects (with concrete reachable trigger/evidence, including in-scope failing required CI checks) and surgical, low-risk, in-scope Medium issues directly in changed files, **plus** up to **1–3 objective, mechanical, zero-risk Low fixes strictly in changed lines** (dead code or unused imports/variables/helpers introduced by the PR, typos in user-facing copy/docs/comments in the diff, stale comments/JSDoc contradicting the newly changed code, or trivial deterministic cleanup with zero behavior change) **only as piggyback when a `fix(review):` commit is already being made** (never create a standalone fix commit or trigger a full CI re-run solely for Low/Nits on an otherwise clean, CI-green PR); add or update unit tests following the offline mocking rules in `${REPO_PATH}/docs/agents/testing.md`.
     - **Human Triage** (PR comment only; NEVER call `gh issue create`): out-of-scope Medium items, untouched files, informational `smoke` failures outside the PR diff, plan tradeoffs, or anything touching `AGENTS.md` `Ask first` boundaries (new npm dependencies, database migrations, scoring thresholds, public API schemas), **plus** at most **2 non-blocking `Nit:` notes** when an otherwise clean, CI-green PR has high-value objective Low items (e.g., user-facing/doc typo or dead code) intentionally not auto-committed to avoid CI churn.
     - **Drop (Always)**: subjective style or naming preferences, formatting not enforced by ESLint, speculative abstractions/refactors, and edits to untouched lines or files.
  6. **Step 6 Fail-Closed Path (`L90`, post-claim fail-closed):** Replace `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` with `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"` (`BypassSandbox: true`).
  7. **Step 6 Pass / Promote Path (`L91`):** After `gh pr ready <PR>` (`BypassSandbox: true`), add releasing the review lock via `gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"` (`BypassSandbox: true`) — keeping `implemented` + native Ready PR as SSOT — before removing the worktree via `git worktree remove --force worktrees/review-pr-<PR>`.
- **PATTERN**: `.agents/automations/runbooks/pr-review-and-fix.md:20-91`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**:
  - Do NOT remove or weaken any existing technical guard (`isDraft`, `UNKNOWN`, `CONFLICTING`, dual `<!-- automation-review-v1:` / `<!-- sidecar-review-v1:`, `Crash Guard`, `worktrees/` check, `rev-parse HEAD`, diff hygiene checks).
  - Do NOT introduce any stray `sidecar` wording outside the existing `<!-- sidecar-review-v1:` token (`automations-templates.test.ts:611-615`).
  - Do NOT introduce `WhoisChecker` (`automations-templates.test.ts:606-610`).
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1 (Core 1b + 4 lock transitions) and AC #2 (Step 4 piggyback objective Low + drop subjective nits)

### 5. UPDATE `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json`

- **IMPLEMENT**:
  1. At `L12` (`description`), refresh cleanly without `sidecar` wording:
     `"Every 50th minute of the hour (Europe/Vilnius), claims review-in-progress after required CI checks complete, reviews the active automation Draft PR in an isolated worktree, applies at most one surgical fix pass for verified Critical/High/in-scope Medium issues (plus piggyback objective Low fixes), posts a structured review comment with idempotency marker, and promotes passing PRs via gh pr ready (or fails closed to Draft + automation-failed)."`
  2. Right after `L29` (`"command(regex:gh issue edit [0-9]+ --add-label \"?automation-failed\"?)"`), add the 3 new narrowly scoped, token-clean `gh issue edit` regex grants:
     ```json
      "command(regex:gh issue edit [0-9]+ --add-label \"?automation-failed\"?)",
      "command(regex:gh issue edit [0-9]+ --add-label \"?review-in-progress\"?)",
      "command(regex:gh issue edit [0-9]+ --remove-label \"?review-in-progress\"?)",
      "command(regex:gh issue edit [0-9]+ --remove-label \"?review-in-progress\"? --add-label \"?automation-failed\"?)",
     ```
- **PATTERN**: `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json:12, 18-49`
- **IMPORTS**: N/A (JSON)
- **GOTCHA**:
  - Do NOT add bare `command(gh issue edit)`, `gh label create`, or `gh issue comment`.
  - Keep `args` (6-element Antigravity `2.41.1` shape + thin trigger `args[5]`), `workspace_uris`, and all other grants unchanged.
  - Ensure valid JSON with zero literal spaces inside `(...)`, `[...]`, or `"..."` inside any regex pattern.
- **VALIDATE**: `node --test tests/governance/automations-templates.test.ts`
- **SATISFIES**: AC #1 (narrowly scoped `gh issue edit <N>` regex grants)

### 6. UPDATE `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**:
  1. **Issue Planner test (`L386-412`):** Assert `plannerRunbook.includes('review-in-progress')` (verifying `review-in-progress` appears in `issue-planner.md` Core 1b, not just `_shared.md`).
  2. **Issue Implementer test (`L460-484`):** Assert `implementerRunbook.includes('review-in-progress')` (verifying `review-in-progress` appears in `issue-implementer.md` Core 1b).
  3. **PR Review & Fix test (`L563-720`):**
     - Assert `reviewerRunbook` includes all 4 lock transitions and `review-in-progress` in Core 1b:
       - `'review-in-progress'`
       - `'gh issue edit <ISSUE_NUM> --add-label "review-in-progress"'`
       - `'gh issue edit <ISSUE_NUM> --remove-label "review-in-progress" --add-label "automation-failed"'`
       - `'gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"'`
       - `'gh issue edit <ISSUE_NUM> --add-label "automation-failed"'`
     - Assert Step 4 Option 1 piggyback objective Low & drop subjective nits rules in `reviewerRunbook`:
       - `'1–3 objective, mechanical, zero-risk Low'` (or `'objective, mechanical, zero-risk Low'`)
       - `'piggyback'`
       - `'never create a standalone fix commit'`
       - `'Nit:'`
       - `'Drop (Always)'`
       - `'subjective style or naming preferences'`
       - `'untouched lines or files'`
     - Add `'command(gh issue edit)'` to `forbiddenExactGrants` (`L664-676`).
     - Assert all 4 exact `gh issue edit` regex grants exist in `grants`:
       - `'command(regex:gh issue edit [0-9]+ --add-label "?automation-failed"?)'`
       - `'command(regex:gh issue edit [0-9]+ --add-label "?review-in-progress"?)'`
       - `'command(regex:gh issue edit [0-9]+ --remove-label "?review-in-progress"?)'`
       - `'command(regex:gh issue edit [0-9]+ --remove-label "?review-in-progress"? --add-label "?automation-failed"?)'`
  4. **Command simulation test (`L899-959`, using `matchesGrantBothSemantics` via `matchesAnyGrant`):**
     - Expand `reviewerAllowed` to cover all 4 scoped `gh issue edit` transitions in **both quoted and unquoted** forms (`8` cases):
       - `'gh issue edit 45 --add-label "automation-failed"'`
       - `'gh issue edit 45 --add-label automation-failed'`
       - `'gh issue edit 45 --add-label "review-in-progress"'`
       - `'gh issue edit 45 --add-label review-in-progress'`
       - `'gh issue edit 45 --remove-label "review-in-progress"'`
       - `'gh issue edit 45 --remove-label review-in-progress'`
       - `'gh issue edit 45 --remove-label "review-in-progress" --add-label "automation-failed"'`
       - `'gh issue edit 45 --remove-label review-in-progress --add-label automation-failed'`
     - Expand `reviewerRejected` to cover unauthorized label edits and label creation:
       - `'gh issue edit 45 --add-label "priority"'`
       - `'gh issue edit 45 --add-label priority'`
       - `'gh issue edit 45 --add-label "plan-ready"'`
       - `'gh issue edit 45 --remove-label "implemented"'`
       - `'gh issue edit 45 --remove-label implemented'`
       - `'gh issue edit 45 --remove-label "review-in-progress" --add-label "priority"'`
       - `'gh issue edit 45 --remove-label "review-in-progress" --add-label "plan-ready"'`
       - `'gh issue edit 45 --title "hijacked"'`
       - `'gh label create review-in-progress'`
       - `'gh label create automation-failed'`
  5. **Shared runbook test (`L1107-1123`):**
     - Assert `sharedRunbook.includes('8 workflow labels')` and `assert.strictEqual(sharedRunbook.includes('7 workflow labels'), false, ...)`.
- **PATTERN**: `tests/governance/automations-templates.test.ts:132-171, 375-720, 899-960, 1107-1123`
- **IMPORTS**: Existing imports unchanged (`node:test`, `node:assert/strict`, `node:fs`, `node:path`, `../helpers/workflow-yaml.ts`).
- **GOTCHA**: All assertions run strictly offline per `docs/agents/testing.md`. Keep explicit `.ts` import extension on `../helpers/workflow-yaml.ts`. Never add `.skip` or relax existing assertions.
- **VALIDATE**: `npx tsc --noEmit --incremental false` && `npm run lint` && `npm test` (run as separate standalone commands!)
- **SATISFIES**: AC #3 (governance contract tests for Core 1b, lock transitions, piggyback Low / drop subjective rules, and dual-semantics grant checks)

### 7. UPDATE `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**:
  1. **Mermaid state diagram (`L17-35`):** Update `DraftPR` / `ReviewAndFix` / `AutomationFailed` transitions to reflect claiming `review-in-progress`, pre-claim `CONFLICTING` fail-closed, post-claim swap to `automation-failed`, releasing `review-in-progress` on `gh pr ready`, and stale `review-in-progress` crash recovery (`ReviewAndFix --> DraftPR: Human clears stale review-in-progress after crash`). Keep labels clean with zero HTML tags or unquoted special characters.
  2. **Concurrency Rules table (`L72`, Core 1b):** Add `review-in-progress` to all 3 automation columns (`Issue Planner`, `Issue Implementer`, `PR Review & Fix`).
  3. **Section 3 Label Catalog (`L80-92`):**
     - Update `L82`: `All 7 labels` -> `All 8 labels`.
     - Add table row right after `implemented` (before `automation-failed`):
       `| \`review-in-progress\` | \`#fbca04\` | Automated PR review and fix in progress. | Set by PR Review & Fix after Step 1 + Step 2 CI-Aware Gate pass; removed on \`gh pr ready\` or swapped to \`automation-failed\` on post-claim fail-closed block |`
  4. **Section 4 Automation Specifications:**
     - Issue Planner Core 1b (`L118`): add `review-in-progress`.
     - Issue Implementer Core 1b (`L153`): add `review-in-progress`.
     - PR Review & Fix Step 1 (`L195`): add `review-in-progress` to Core 1b lock check; (`L200`): clarify `CONFLICTING` is pre-claim fail-closed (adds `automation-failed` without removing `review-in-progress`).
     - PR Review & Fix Step 2 (`L201-205`): add claiming `review-in-progress` immediately after Step 1 + Step 2 CI-Aware Gate pass (`gh issue edit <ISSUE_NUM> --add-label "review-in-progress"`, never `gh label create`).
     - PR Review & Fix Step 3 (`L210` Crash Guard): swap `review-in-progress` to `automation-failed` (`--remove-label "review-in-progress" --add-label "automation-failed"`).
     - PR Review & Fix Step 4 (`L216-219`): mirror Option 1 3-tier severity merge bar verbatim from `pr-review-and-fix.md` (**Auto-Fix** with up to 1–3 piggyback objective mechanical Low fixes in changed lines only when a `fix(review):` commit is already being made; **Human Triage** with up to 2 non-blocking `Nit:` notes on otherwise clean CI-green PRs; **Drop (Always)** for subjective style/naming, non-ESLint formatting, speculative refactors, and untouched lines/files).
     - PR Review & Fix Step 5 (`L230` Fail-Closed Rule): swap `review-in-progress` to `automation-failed`.
     - PR Review & Fix Step 6 (`L234` Promotion): release `review-in-progress` (`gh issue edit <ISSUE_NUM> --remove-label "review-in-progress"`) alongside `gh pr ready <PR>` (keeping `implemented` + native Ready PR as SSOT).
  5. **Section 5 Operations & Troubleshooting (`L248-255` & `L273`):**
     - Under `Handling a Failed Run` -> `Recovery`, add explicit recovery guidance for a **stale `review-in-progress` lock after an interrupted/crashed PR Review & Fix run** (verify no active review session or `worktrees/review-pr-<PR>` worktree remains, remove stale worktree if any, check whether a `fix(review):` commit or `<!-- automation-review-v1:` comment already exists, then remove `review-in-progress` from the linked issue so the next `:50` tick or manual promotion can proceed).
     - Under `Access Grants & Windows Sandbox Notes` (`L273`), note that `automation-pr-review-and-fix` holds only 4 narrowly scoped `gh issue edit <N>` label-transition regex grants (no bare `command(gh issue edit)`, no `gh label create`, no `gh issue comment`).
- **PATTERN**: `docs/AUTOMATION_WORKFLOW.md:17-35, 69-92, 118, 153, 192-235, 248-255, 273`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Preserve all 6 exact tokens asserted by `tests/governance/commit-msg-validator.test.ts:624-637` (`.agents/plans/.gh-commit-body.md`, `git commit -F .agents/plans/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `scripts/validate-commit-msg.mjs`, `sync-automations.ps1`, `npm run hooks:install`).
- **VALIDATE**: `node --test tests/governance/commit-msg-validator.test.ts`
- **SATISFIES**: AC #1 (label catalog, count `7` -> `8`, Core 1b table, Mermaid diagram, grant summary, troubleshooting) and AC #2 (mirror Step 4 severity bar)

### 8. UPDATE `docs/agents/planning.md`

- **IMPLEMENT**:
  - At `L36` (`## Labels & Autonomous Queue Rules`), add `review-in-progress` to the lifecycle labels list:
    ``- **Lifecycle (automation-owned — do not set manually unless recovering a failed run):** `planning-in-progress`, `plan-ready`, `in-progress`, `implemented`, `review-in-progress`, `automation-failed` ``
- **PATTERN**: `docs/agents/planning.md:31-38`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep the `Never create labels` warning at `L34` intact and avoid bloating the file.
- **VALIDATE**: `npm test`
- **SATISFIES**: AC #1 (add `review-in-progress` to lifecycle labels list in `docs/agents/planning.md`)

---

## TESTING STRATEGY

All automated tests run strictly offline under `npm test` (`node --test` on Node.js 24 LTS) following `docs/agents/testing.md`:
- Zero live network calls, zero GitHub API calls, and zero reads/writes against live `~/.gemini/config/`.
- No application `src/` files are modified; existing unit tests in `src/**/__tests__/*.test.ts` continue exercising their mocked offline seams (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`) without regression.

### Governance Contract Tests (`tests/governance/automations-templates.test.ts`)
1. **Label catalog & Core 1b coverage:**
   - Verifies `_shared.md` states `8 workflow labels` (not `7 workflow labels`).
   - Verifies `review-in-progress` appears in `issue-planner.md`, `issue-implementer.md`, and `pr-review-and-fix.md`.
2. **PR Review & Fix lock transitions & Step 4 severity bar:**
   - Verifies all 4 exact `gh issue edit <ISSUE_NUM>` commands appear in `pr-review-and-fix.md` (pre-claim `CONFLICTING` `--add-label "automation-failed"`, claim `--add-label "review-in-progress"`, post-claim fail-closed swap `--remove-label "review-in-progress" --add-label "automation-failed"`, and release `--remove-label "review-in-progress"`).
   - Verifies Option 1 piggyback objective Low, non-blocking `Nit:` cap, and always-drop subjective rules appear in `pr-review-and-fix.md`.
3. **Least-privilege & dual-semantics regex grant checks (`matchesGrantBothSemantics`):**
   - Verifies bare `command(gh issue edit)` is absent from `automation-pr-review-and-fix/automation.template.json` alongside existing forbidden grants (`gh label create`, `gh issue comment`, `gh issue create`, `gh pr merge`, `gh pr review`, `gh pr checkout`, `npm install`).
   - Verifies all 4 `gh issue edit` regex grants compile cleanly and contain zero literal spaces inside `[...]`, `(...)`, or `"..."`.
   - Verifies `matchesAnyGrant` (which enforces both Windows full-line and POSIX token-prefix semantics) accepts all 4 transitions in both quoted and unquoted forms (`8` allowed cases) and rejects unauthorized label edits (`priority`, `plan-ready`, `implemented`, extra-flag piggybacking like `--remove-label "review-in-progress" --add-label "priority"`, `--title`, and `gh label create`).

### Edge Cases Covered
- Pre-claim `CONFLICTING` Draft PR -> only adds `automation-failed` (does not fail trying to remove an unclaimed `review-in-progress` label).
- Post-claim Crash Guard (`fix(review):` already on branch) -> removes `review-in-progress` and adds `automation-failed` in a single `gh issue edit` command.
- Unquoted vs. quoted shell arguments (`gh issue edit 45 --add-label review-in-progress` vs. `gh issue edit 45 --add-label "review-in-progress"`) -> both accepted under Windows and POSIX grant matchers.
- Malicious/accidental unauthorized flag chaining (`gh issue edit 45 --remove-label "review-in-progress" --add-label "priority"`) -> rejected by full-line anchor.
- Clean, CI-green PR with a minor typo or unused import -> zero standalone fix commit triggered; at most 2 non-blocking `Nit:` notes in PR comment `Human Triage`.

---

## VALIDATION COMMANDS & 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

Execute all 4 standard repo validation commands (as separate standalone commands; via `-p` / `--prefix` from workspace root when running in a worktree):

```bash
npx tsc --noEmit --incremental false
npm run lint
npm test
npm run build
```

Additional local offline verification checks:
1. Run `node --test tests/governance/automations-templates.test.ts` and `node --test tests/governance/commit-msg-validator.test.ts` to confirm zero failures and zero skipped tests.
2. Inspect `git diff` across all modified files to confirm:
   - Zero occurrences of `7 workflow labels` or `All 7 labels` remain in active files (`_shared.md`, `docs/AUTOMATION_WORKFLOW.md`).
   - Zero personal OS paths, zero `projectId` leaks, zero `gh label create` grants, and zero edits to `src/`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, or live `~/.gemini/config/`.

### Tier 2: External / Manual Owner Steps

*(Must be carried forward verbatim into the PR body's `## Manual Owner Actions` section.)*

#### Before Merge
- Create the pre-created `review-in-progress` label in GitHub (`#fbca04`, description: `Automated PR review and fix in progress`) before merging/syncing so `Automation: PR Review & Fix` never fails on a missing label:
  ```bash
  gh label create "review-in-progress" --color "fbca04" --description "Automated PR review and fix in progress"
  ```
- Review the PR diff — especially the 3 new `command(regex:gh issue edit ...)` grants in `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` — and verify all 6 required `Protect main` CI checks are green.

#### After Merge
- Run the local automation sync script from the repository root on `main` to sync the updated `automation-pr-review-and-fix` grants into Antigravity:
  ```powershell
  pwsh -File .agents/automations/antigravity/sync-automations.ps1
  ```

---

## ACCEPTANCE CRITERIA

### 1. Add `review-in-progress` In-Flight Lock Label (Minimal Symmetry — Option A)
- [ ] `review-in-progress` (`#fbca04`, description: `Automated PR review and fix in progress`) added to the pre-created label catalog in `docs/AUTOMATION_WORKFLOW.md`, label count updated (`7` -> `8`) in `docs/AUTOMATION_WORKFLOW.md` and `.agents/automations/runbooks/_shared.md`, and `review-in-progress` added to the lifecycle labels list in `docs/agents/planning.md`.
- [ ] `review-in-progress` added to the **Core 1b** open-issue lock check in `.agents/automations/runbooks/issue-planner.md`, `.agents/automations/runbooks/issue-implementer.md`, `.agents/automations/runbooks/pr-review-and-fix.md`, and `docs/AUTOMATION_WORKFLOW.md`.
- [ ] `.agents/automations/runbooks/pr-review-and-fix.md` implements all 4 lock transitions (pre-claim `CONFLICTING`, post-Step-2 claim, post-claim Crash Guard & Step 6 Fail-Closed swap, and Step 6 Pass/Promote release keeping `implemented` + native Ready PR as SSOT) while preserving all existing technical guards.
- [ ] `.agents/automations/antigravity/automation-pr-review-and-fix/automation.template.json` grants only the 4 narrowly scoped, token-clean `command(regex:...)` `gh issue edit <N>` transitions (no bare `command(gh issue edit)`, no `gh label create`, no `gh issue comment`).
- [ ] Mermaid state diagram, Core 1b table, grant summary, and troubleshooting/recovery guidance (including stale `review-in-progress` crash recovery) updated in `docs/AUTOMATION_WORKFLOW.md`.

### 2. Refine Step 4 Low / Nits Bar (Piggyback Objective Low + Drop Subjective — Option 1)
- [ ] Step 4's 3-tier severity bar updated in `.agents/automations/runbooks/pr-review-and-fix.md` and mirrored in `docs/AUTOMATION_WORKFLOW.md`:
  - **Auto-Fix**: Critical/High/in-scope Medium + up to 1–3 objective, mechanical, zero-risk Low fixes strictly in changed lines ONLY as piggyback when a `fix(review):` commit is already being made.
  - **Human Triage**: existing items + at most 2 non-blocking `Nit:` notes on otherwise clean CI-green PRs.
  - **Drop (Always)**: subjective style/naming preferences, formatting not enforced by ESLint, speculative abstractions/refactors, and untouched lines/files.

### 3. Governance Contract Tests & 2-Tier Owner Verification
- [ ] `tests/governance/automations-templates.test.ts` asserts `review-in-progress` in Core 1b across all 3 runbooks and in PR Review & Fix's lock transitions, piggyback objective Low & drop-subjective-nit rules in `pr-review-and-fix.md`, `8 workflow labels` in `_shared.md`, bare `command(gh issue edit)` exclusion, and `matchesGrantBothSemantics` acceptance of all 4 transitions (quoted and unquoted) + rejection of unauthorized edits.
- [ ] All 4 validations (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) pass offline with zero errors and zero skipped tests.
- [ ] PR body follows `.github/PULL_REQUEST_TEMPLATE.md` with `Closes #82`, standalone `Context:` bullets, `Before Merge` label creation step, and `After Merge` `pwsh -File .agents/automations/antigravity/sync-automations.ps1` step.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 tasks (1–6) completed in order and `tsc`, `lint`, `test` passed at Phase 1 boundary.
- [ ] Phase 2 tasks (7–8) completed in order.
- [ ] All 4 standard validation commands (`tsc`, `lint`, `test`, `build`) passed with zero errors.
- [ ] Diff hygiene verified (zero personal paths, zero `projectId`, zero `gh label create`, zero version/changelog bumps, zero edits to `src/` or `~/.gemini/config/`).
- [ ] PR body carries forward both `Before Merge` (`review-in-progress` label creation) and `After Merge` (`sync-automations.ps1`) owner actions.

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Use 4 separate single-purpose `gh issue edit` regex grants (rather than combining `--add-label` with alternation):** Mirroring existing `L29` (`command(regex:gh issue edit [0-9]+ --add-label "?automation-failed"?)`) with 3 sibling grants makes every permitted label transition 1-to-1 readable in PR security reviews and avoids complex regex alternations while passing both Windows full-line and POSIX token-prefix semantics cleanly.
2. **Assumed — Place the `review-in-progress` lock claim as Step 2.6 (immediately after Step 1 + Step 2 CI-Aware Gate pass, before Step 3 worktree creation and Crash Guard):** This matches AC #1 verbatim and guarantees that Step 3's Crash Guard (`fix(review):` already present) always executes strictly post-claim and swaps `review-in-progress` -> `automation-failed`.
3. **Assumed — Release `review-in-progress` immediately after `gh pr ready <PR>` succeeds in Step 6 Pass/Promote (before `git worktree remove --force`):** Holding the lock until `gh pr ready` completes prevents premature release if promotion fails, while keeping `implemented` + native Ready PR as SSOT until merge closes the issue.
4. **Assumed — Keep `docs/agents/security.md` unchanged:** Issue #82 `Scope & Seams` lists `docs/agents/security.md` as a relevant helper rather than a modified file; bare `command(gh issue edit)` exclusion is enforced directly in `tests/governance/automations-templates.test.ts`.
5. **Assumed — Use `feat/issue-82-review-in-progress-lock-and-piggyback-low-fixes` as the Git branch name and `chore(automations): ...` as the commit/PR title:** Required by the existing `(?:feat|fix)/issue-[0-9]+-` branch regex in `automation-issue-implementer` and `automation-pr-review-and-fix`, while `chore(automations):` avoids an unintended Pre-1.0 SemVer bump under `release-please`.

---

## NOTES (open canvas)

- **Crash-safety note on Step 3 worktree creation:** Because `review-in-progress` is claimed at Step 2.6 before Step 3 creates `worktrees/review-pr-<PR>`, if a host crash interrupts Step 3/4/5 before Step 6 runs, `review-in-progress` remains visibly attached to the issue and blocks overlapping ticks in Core 1b until the maintainer recovers it using the Section 5 stale-lock checklist. That fail-safe lock behavior is the core motivation of Option A.
- **Estimated confidence score for one-pass execution:** `9.5/10` — every file path, line number, regex token, and governance test assertion has been verified directly against `main`.

---

## AMENDMENTS

- (none yet)

# Feature: Consolidate PR, Commit, and Testing Rules into Vendor-Neutral SSOT and Thin Skill Shims (Issue #78)

The following plan is complete and designed for one-pass execution by Sidecar 2 (`plan-ready-issue-implementer`) or a human/agent implementer. Validate file paths, line references, and contract tests before editing.

Pay special attention to:
- **Zero permission or safety-guard weakening**: In all three `sidecar.template.json` files, keep `agent_permissions` (`workspace_uris` and `access_grants`), the 6-element `args` array shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`), `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, Sidecar 3's literal `fix(review):` Crash Guard, and Sidecar 3's `<!-- sidecar-review-v1:` idempotency marker completely intact.
- **Test-coupled phase boundaries**: Updating sidecar prompts or tool shims before updating their matching governance contract tests will temporarily fail `npm test`. Execute sidecar templates + `tests/governance/automations-templates.test.ts` together in Phase 2, and shims + docs + `tests/governance/commit-msg-validator.test.ts` together in Phase 3, so every phase ends green.
- **Human air-gap & pre-1.0 boundaries**: Edit only version-controlled files inside the repository. Never write to `~/.gemini/config/`, never invoke `sync-automations.ps1` during implementation, and never edit `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `scripts/`, `.github/workflows/`, or `src/`.

## Feature Description

Eliminate remaining duplication of repository-wide PR body rules, commit message rules and workflow prefixes, and offline testing mock lists across Antigravity sidecar prompts, workflow documentation, and tool-specific skill shims (`.claude/`, `.gemini/`). After this change, every human and coding agent (Claude, Codex, Gemini/Antigravity, Copilot, Cursor) consumes one vendor-neutral Single Source of Truth (SSOT) per concern:

1. **PR body contract SSOT:** `.github/PULL_REQUEST_TEMPLATE.md`
2. **Commit formatting & reserved workflow prefixes SSOT:** `.agents/commands/commit.md`
3. **Offline testing & validation SSOT:** `docs/agents/testing.md`

Sidecar prompts keep only pointer-to-SSOT references plus true runtime bindings (worktree paths, `.gh-*-body.md` handoff paths, `Closes #<NUMBER>`, `fix(review):` Crash Guard, and 45s Windows build fallback), and vendor shims (`.claude/references/conventions.md`, `.gemini/skills/commit/SKILL.md`) become pure zero-duplication pointers.

## User Story

As a repository maintainer using multiple coding agents and autonomous Antigravity sidecars
I want PR body rules, commit rules/workflow prefixes, and offline testing rules defined once in vendor-neutral SSOT files with thin pointers elsewhere
So that updating a governance rule requires a single edit with zero cross-tool drift.

## Problem Statement

PR #77 (Issue #76) introduced Pointer-to-SSOT for Sidecar 2 PR headings and Sidecar 3 required CI checks, but several duplicated blocks remain:

1. `.github/PULL_REQUEST_TEMPLATE.md` does not yet encode the `.agents/automations/**` -> `sync-automations.ps1` After-Merge rule in its `### After Merge` HTML guidance comment, and its `Review & Verification:` line unconditionally pre-claims `"Human-reviewed and verified via local and CI checks"`, forcing Sidecar 2 to restate 5 PR-body override rules inline.
2. `.agents/commands/commit.md` has no **Reserved / Workflow Commit Prefixes** table for implementation plan commits (`docs(plan):` on current `main`, switching to `chore(plan):` when Issue #61 merges) or PR review fix commits (`fix(review):`), forcing Sidecar 1, Sidecar 2, and Sidecar 3 to duplicate commit format rules inline.
3. All three sidecar prompts repeat the full offline mocking class list (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) even though `docs/agents/testing.md` (line 44) already serves as the canonical offline testing SSOT and all three sidecars hold `read_file(${REPO_PATH})`.
4. `.claude/references/conventions.md` duplicates 5 bullet paragraphs of commit rules (`L14-18`) and lacks a `## pr` pointer section for `piv-create-pr`, while `.gemini/skills/commit/SKILL.md` is a 116-line copy-paste duplicate of `.agents/commands/commit.md`.
5. `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md` repeat PR-body bullet lists and commit/mocking prose that belong in the three SSOT files.

## Solution Statement

1. **Complete the vendor-neutral SSOT files**:
   - Update `.github/PULL_REQUEST_TEMPLATE.md` so `### After Merge` explicitly documents the `.agents/automations/**` -> `pwsh -File .agents/automations/antigravity/sync-automations.ps1` rule in an HTML guidance comment (no `- [ ]` checkboxes), and rewrite the `Review & Verification:` line to be neutral/prompt-based so Draft PRs opened by autonomous agents never overclaim human review.
   - Add a concise **Reserved / Workflow Commit Prefixes** table to `.agents/commands/commit.md` documenting implementation plan commits (`docs(plan): add implementation plan for issue #<N>`, noting coordination with Issue #61) and single-pass review remediation commits (`fix(review): <concise summary>`).
2. **Slim Sidecar 1, 2, and 3 prompts to Pointer-to-SSOT + runtime bindings only** while keeping `agent_permissions`, `args` shape, `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, and Sidecar 3's Crash Guard + idempotency marker untouched.
3. **Convert `.claude/references/conventions.md` and `.gemini/skills/commit/SKILL.md` into pure zero-duplication shims**, adding `## pr` to `.claude/references/conventions.md` for `piv-create-pr` discovery.
4. **Align `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md`** to point to the three SSOT files while retaining workflow-specific mechanics and required runtime tokens.
5. **Update offline governance contract tests** (`tests/governance/automations-templates.test.ts` and `tests/governance/commit-msg-validator.test.ts`) to lock in the new Pointer-to-SSOT contracts and prevent regression back to prose duplication.

## Out of Scope / Non-Goals

- **Not included:** Changing `release-please-config.json` or switching `docs(plan):` to `chore(plan):` (tracked in Issue #61).
- **Not included:** Adding `skip-automation` label filtering or Stack Health workflows (tracked in Issue #75).
- **Not changing:** `scripts/validate-pr-hygiene.mjs`, `scripts/validate-commit-msg.mjs`, `.githooks/commit-msg`, or `.github/workflows/**`.
- **Not changing:** Any `agent_permissions` (`workspace_uris`, `access_grants`), `Preamble & Operating Rules`, or `CRITICAL COMMAND-LINE SAFETY RULE` in any `sidecar.template.json`.
- **Not changing:** Application runtime code under `src/`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `docs/decisions/**`, or historical plans in `.agents/plans/**`.
- **Not executing:** Local `sync-automations.ps1` or any write outside the repository (`~/.gemini/config/`).

## Feature Metadata

- **Feature Type**: Refactor / Governance SSOT Consolidation
- **Estimated Complexity**: Medium (12 governance/doc/template/test files, zero runtime `src/` changes, strict contract-test coupling)
- **Primary Systems Affected**: `.github/PULL_REQUEST_TEMPLATE.md`, `.agents/commands/commit.md`, `.agents/automations/**`, `.claude/references/conventions.md`, `.gemini/skills/commit/SKILL.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `tests/governance/**`
- **Dependencies**: None (hard dependencies). Soft coordination with Issue #61 (currently `OPEN` on `main`, so document `docs(plan):` in `.agents/commands/commit.md`; if #61 happens to merge before implementation starts, verify `main` and document `chore(plan):` instead).

## Related Work

- **Implements**: GitHub Issue #78 (`chore(governance): consolidate PR, commit, and testing rules into vendor-neutral SSOT and thin skill shims`)
- **Back-references**:
  - `.agents/plans/issue-76-antigravity-2-41-1-automations-ssot-and-pr-hygiene-sync.md` (PR #77) — Established Antigravity `2.41.1` 6-element `args` shape and initial Pointer-to-SSOT for Sidecar 2 PR headings and Sidecar 3 required CI checks.
  - `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` — Established `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`, `.agents/commands/commit.md`, and `tests/governance/commit-msg-validator.test.ts`.
- **Forward-references**:
  - Issue #61 (`ci: configure release-please changelog-sections and switch planner commits to chore(plan)`) — Once #78 merges, #61 updates only the single plan-prefix row in `.agents/commands/commit.md` (and its contract test) instead of duplicating changes across multiple templates/docs.
  - Issue #75 (`ci: add skip-automation label in Sidecar 1 and monthly Stack Health & EOL dashboard workflow`) — Independent follow-up in Sidecar 1 Step 2.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ BEFORE IMPLEMENTING)

- `.github/PULL_REQUEST_TEMPLATE.md` (lines 1-51) — PR body SSOT; `## Manual Owner Actions` -> `### After Merge` (L34-41) and `## AI Assistance Disclosure` (L47-51).
- `.agents/commands/commit.md` (lines 1-115) — Commit rules SSOT; insert `Reserved / Workflow Commit Prefixes` table directly after `**Header rules:**` (L51-55) and before `**Commit message format ...**` (L57).
- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (lines 1-40) — Sidecar 1 template; Steps 4 and 5 in `args[5]` (L10), `agent_permissions` (L14-39, read-only reference — DO NOT EDIT).
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (lines 1-61) — Sidecar 2 template; Steps 5 and 6 in `args[5]` (L10), `agent_permissions` (L14-60, read-only reference — DO NOT EDIT).
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (lines 1-51) — Sidecar 3 template; Steps 3, 4, and 5 in `args[5]` (L10), `agent_permissions` (L14-50, read-only reference — DO NOT EDIT).
- `.agents/automations/README.md` (lines 1-89) — Automation templates documentation; `### PR Requirement` at L87-89 duplicates the PR template rule.
- `.claude/references/conventions.md` (lines 1-18) — Claude skill adapter read by `piv-commit` (`## commit`) and `piv-create-pr` (`## pr`); currently duplicates commit bullets at L14-18 and omits `## pr`.
- `.gemini/skills/commit/SKILL.md` (lines 1-116) — Gemini commit skill; currently a 116-line copy-paste duplicate of `.agents/commands/commit.md`.
- `docs/AUTOMATION_WORKFLOW.md` (lines 1-255) — Automation workflow architecture spec; Sidecar 1/2/3 step summaries (`L114-126`, `L150-163`, `L198-215`) and Section 5 (`L247`).
- `docs/agents/planning.md` (lines 1-56) — Planning helper doc; `## Plans, Branches & PRs` (`L42-56`) restates the 5-bullet PR body contract.
- `docs/agents/testing.md` (lines 1-55) — Existing offline testing SSOT; already defines the offline mocking rule (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`) at L44 and the 4 validation commands at L35-38. Read-only verification target (no edits required).
- `tests/governance/automations-templates.test.ts` (lines 271-567, 856-930) — Contract tests for Sidecars 1/2/3 and `.github/PULL_REQUEST_TEMPLATE.md`.
- `tests/governance/commit-msg-validator.test.ts` (lines 518-620) — `Layer 1 commit rule docs alignment` tests for `.agents/commands/commit.md`, `.gemini/skills/commit/SKILL.md`, `.claude/references/conventions.md`, `AGENTS.md`, and `docs/AUTOMATION_WORKFLOW.md`.
- `scripts/validate-pr-hygiene.mjs` (lines 40-58, 209-268) — Read-only reference confirming `stripHtmlComments()` strips `<!-- ... -->` blocks before checking `Context:` / forbidden footers, and does not parse `## Manual Owner Actions` or `## AI Assistance Disclosure`.
- `scripts/validate-commit-msg.mjs` (lines 20-82) — Read-only reference confirming commit-msg hook rules (`AGENTS.md`, `docs/`, `.agents/` require `Context:` with `- ` bullets; >=30 non-whitespace body chars).

### New Files to Create

- None. All changes modify existing governance, template, shim, documentation, and governance test files.

### Relevant Documentation (READ BEFORE IMPLEMENTING)

- `AGENTS.md` — Global repo boundaries, precedence, commit/PR conventions, and human air-gap prohibition.
- `docs/agents/conventions.md` — Pre-1.0 SemVer rules (`0.MINOR.PATCH`), forbidden footers, and repo module layout.
- `docs/agents/testing.md` — Canonical offline mocking list (L44) and 4 validation commands (L35-38).
- `docs/agents/security.md` — Air-gap boundary (L45-50) ensuring agents never touch `~/.gemini/config/` or weaken least-privilege grants.
- `.agents/skills/piv-commit/SKILL.md` (lines 10-16) and `.agents/skills/piv-create-pr/SKILL.md` (lines 36-42) — Confirm installed `piv-*` skills look up `## commit` and `## pr` inside `.claude/references/conventions.md`.

### Patterns to Follow

- **HTML guidance comments in `.github/PULL_REQUEST_TEMPLATE.md`**: Put conditional rules inside `<!-- ... -->` comments directly under headings (mirroring L15 `<!-- Required when changing AGENTS.md, docs/, or .agents/ ... -->`). Never include `- [ ]` checkboxes anywhere in `.github/PULL_REQUEST_TEMPLATE.md` (`tests/governance/automations-templates.test.ts:895` explicitly asserts `!prTemplate.includes('- [ ]')`).
- **Pointer-to-SSOT + Runtime Bindings in Sidecar Prompts**:
  - Point to `${REPO_PATH}/<ssot-path>` (all 3 sidecars hold `read_file(${REPO_PATH})` at `access_grants[0]`).
  - Keep ONLY runtime bindings that differ per sidecar or are mechanically required: worktree paths (`worktrees/issue-<NUMBER>-<slug>/...`, `worktrees/review-pr-<PR>/...`), commit handoff file paths (`.agents/plans/.gh-commit-body.md`, `.gh-commit-body.md`), `git commit -F` / `git -C ... commit -F`, `NEVER pass --no-verify`, `Closes #<NUMBER>`, `External / Manual Owner Steps` carry-over, Sidecar 3's literal `fix(review):` Crash Guard (`log origin/main..HEAD --format=%s`), and 45s Windows `next build` retry.
- **Token preservation in `docs/AUTOMATION_WORKFLOW.md`**: `tests/governance/commit-msg-validator.test.ts:605-618` asserts that `docs/AUTOMATION_WORKFLOW.md` contains `.agents/plans/.gh-commit-body.md`, `git commit -F .agents/plans/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `scripts/validate-commit-msg.mjs`, `sync-automations.ps1`, and `npm run hooks:install`. Keep all six workflow-specific runtime references intact when slimming prose.
- **Anti-duplication test assertions**: In governance tests, assert both positive pointer tokens (e.g. `.agents/commands/commit.md`, `docs/agents/testing.md`, `.github/PULL_REQUEST_TEMPLATE.md`) and absence of re-introduced copy-paste prose where appropriate, while preserving every existing grant-safety and command-matching test.

---

## IMPLEMENTATION PLAN

> **Sequencing invariant:** Because `tests/governance/automations-templates.test.ts` pins exact prompt tokens in Sidecars 1/2/3 and `tests/governance/commit-msg-validator.test.ts` pins exact strings in `.gemini/skills/commit/SKILL.md` and `.claude/references/conventions.md`, each phase bundles its file edits with the matching contract-test updates so `npx tsc --noEmit --incremental false`, `npm run lint`, and `npm test` pass at the end of EVERY phase.

### Phase 1: Strengthen Vendor-Neutral SSOT Files

Complete `.github/PULL_REQUEST_TEMPLATE.md` and `.agents/commands/commit.md` first so all downstream pointers in Phases 2 and 3 target complete, unambiguous SSOT documents without breaking any existing test.

**Tasks:**
1. Update `.github/PULL_REQUEST_TEMPLATE.md` (`### After Merge` HTML comment + neutral `Review & Verification:` prompt line).
2. Update `.agents/commands/commit.md` (add `Reserved / Workflow Commit Prefixes` table).

### Phase 2: Slim Sidecar 1/2/3 Prompts & Update `automations-templates.test.ts`

**Depends on:** Phase 1 (SSOT targets must exist with exact headings/comments before sidecar prompts delegate to them).

Replace duplicated offline mocking lists, commit formatting rules, and PR-body restatements in all three `sidecar.template.json` prompts with Pointer-to-SSOT references + runtime bindings only, and update `tests/governance/automations-templates.test.ts` in the same phase.

**Tasks:**
3. Update `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (Steps 4 and 5).
4. Update `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (Steps 5 and 6).
5. Update `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (Steps 3, 4, and 5).
6. Update `tests/governance/automations-templates.test.ts` (move After-Merge `sync-automations.ps1` PR-template assertion into the `.github/PULL_REQUEST_TEMPLATE.md` test; update Sidecar 1/2/3 prompt token assertions to verify SSOT pointers + runtime bindings).

### Phase 3: Convert Tool Shims, Align Docs & Update `commit-msg-validator.test.ts`

**Depends on:** Phase 1 (SSOT targets) and Phase 2 (aligned sidecar prompt contract).

Convert `.claude/references/conventions.md` and `.gemini/skills/commit/SKILL.md` to ultra-thin zero-duplication shims, trim duplicated prose from `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md`, and update `tests/governance/commit-msg-validator.test.ts` in the same phase.

**Tasks:**
7. Update `.claude/references/conventions.md` (thin `## commit` and `## pr` pointers only).
8. Update `.gemini/skills/commit/SKILL.md` (thin skill shim preserving frontmatter `name: commit` and `description:`, deferring directly to `.agents/commands/commit.md`).
9. Update `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md` (replace duplicated PR-body bullet lists and commit/mocking prose with concise SSOT pointers while preserving workflow-specific mechanics).
10. Update `tests/governance/commit-msg-validator.test.ts` (verify reserved workflow prefixes in `.agents/commands/commit.md`, thin shim contracts for `.claude/references/conventions.md` and `.gemini/skills/commit/SKILL.md`, and verify `docs/AUTOMATION_WORKFLOW.md` runtime references remain intact).

### Phase 4: Final 4-Gate Validation & Diff Hygiene Check

**Depends on:** Phases 1–3.

Run all 4 full validation commands (`tsc`, `lint`, `test`, `build`) and confirm zero unintended mutations to `agent_permissions`, `scripts/`, `.github/workflows/`, `src/`, or release/version files.

**Tasks:**
11. Run full 4-gate validation suite and inspect `git diff --stat` / `git diff` for contract compliance.

---

## STEP-BY-STEP TASKS

### 1. UPDATE `.github/PULL_REQUEST_TEMPLATE.md`

- **IMPLEMENT**:
  1. Under `## Manual Owner Actions` -> `### After Merge` (L34-41), add an explicit HTML guidance comment directly under `### After Merge` (before `- None`) stating that any PR modifying `.agents/automations/**` must list `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge` (and replace `- None` when applicable). Keep the existing `## Manual Owner Actions` comment (L36), `### Before Merge`, and `### After Merge` headings intact.
  2. Under `## AI Assistance Disclosure` (L47-51), update L51 from `- Review & Verification: Human-reviewed and verified via local and CI checks` to a neutral/prompt-based line such as:
     `- Review & Verification: Local and CI checks executed (specify pass status); Human review: Complete / Pending`
     so Draft PRs opened by autonomous agents report executed checks honestly without overclaiming human review before maintainer review happens.
- **PATTERN**: Mirror HTML guidance comment style in `.github/PULL_REQUEST_TEMPLATE.md:15` (`<!-- Required when changing AGENTS.md, docs/, or .agents/ ... -->`).
- **IMPORTS**: N/A (Markdown template).
- **GOTCHA**:
  - Do NOT add any `- [ ]` checkbox anywhere in the file (`tests/governance/automations-templates.test.ts:895` fails if `- [ ]` appears).
  - Preserve all 7 `STANDARD_PR_HEADINGS`, `### Before Merge`, `### After Merge`, `## Context (AI Layer & Docs)`, standalone `Context:`, `## AI Assistance Disclosure`, `Offline test mocks:`, and `Preview URL:` (`tests/governance/automations-templates.test.ts:856-898`).
  - Keep every `<!-- ... -->` comment properly closed (`scripts/validate-pr-hygiene.mjs:40-58` fails closed on unclosed `<!--`).
- **VALIDATE**: `npm test`
- **SATISFIES**: AC #1 (PR Body SSOT)

### 2. UPDATE `.agents/commands/commit.md`

- **IMPLEMENT**: Directly after `**Header rules:**` (after L55, before `**Commit message format (enforced by \`.githooks/commit-msg\` -> \`scripts/validate-commit-msg.mjs\`):**` on L57), insert a concise `**Reserved / Workflow Commit Prefixes:**` Markdown table defining repo-wide workflow commit prefixes used by humans and agents:
  - First check `git log -n 1 --grep="chore(plan)"` or Sidecar 1 on `main` to confirm whether Issue #61 has merged:
    - If Issue #61 is **not** merged (current `main` state): document `docs(plan): add implementation plan for issue #<N>` for implementation plan commits (`.agents/plans/issue-<N>-<slug>.md`), with a brief note that Issue #61 will update this single row to `chore(plan):` when merged.
    - If Issue #61 **is** already merged: document `chore(plan): add implementation plan for issue #<N>`.
  - Document `fix(review): <concise summary>` for single-pass PR review remediation commits, explicitly noting that Sidecar 3's Crash Guard (`git log origin/main..HEAD --format=%s`) relies on this literal `fix(review):` prefix.
- **PATTERN**: Match concise Markdown formatting and backtick code style in `.agents/commands/commit.md:33-55`.
- **IMPORTS**: N/A (Markdown spec).
- **GOTCHA**: Preserve every existing token required by `tests/governance/commit-msg-validator.test.ts:522-544` (`ci:`, `style:`, `Pre-1.0`, `Release-As:`, `git commit -F .gh-commit-body.md`, `--no-verify`, `validate-commit-msg.mjs`, `Context:\n-`) and never reintroduce `[Optional body`.
- **VALIDATE**: `npm test`
- **SATISFIES**: AC #2 (Commit Rules & Workflow Prefixes SSOT)

### 3. UPDATE `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`

- **IMPLEMENT**: Edit ONLY `args[5]` (L10) in the JSON file:
  1. **Step 4(a)**: Replace the repeated offline mocking class list `(WhoisChecker, SslChecker, WebScraper, fetch)` with a concise pointer to `${REPO_PATH}/docs/agents/testing.md`, e.g.:
     `(a) all unit tests follow the offline mocking rules in ${REPO_PATH}/docs/agents/testing.md so npm test runs deterministically offline in sandbox;`
     Keep Step 4(b) (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) and Step 4(c) (2-tier verification split: `Agent-Runnable Verification` vs `External / Manual Owner Steps`, `Before Merge` / `After Merge`, and listing `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `After Merge` when touching `.agents/automations/**`) intact.
  2. **Step 5**: Replace the inline commit-message formatting prose (`header 'docs(plan): add implementation plan for issue #<number>', blank line + concise plan summary >=30 non-whitespace chars, blank line + standalone 'Context:' heading with at least one '- ...' bullet`) with a concise Pointer-to-SSOT to `${REPO_PATH}/.agents/commands/commit.md` (specifically referencing its Reserved / Workflow Commit Prefixes table for implementation plan commits) while keeping Sidecar 1's exact runtime bindings:
     - write commit message via `write_file` to `${REPO_PATH}/.agents/plans/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table for implementation plan commits);
     - run `git add .agents/plans/issue-<number>-<kebab-slug>.md` and `git commit -F .agents/plans/.gh-commit-body.md` as separate commands (sandbox first, `BypassSandbox: true` fallback on `.git` permission denial; NEVER pass `--no-verify`);
     - run `git push origin main` (`BypassSandbox: true`); keep existing failure fallback (`automation-failed` + single-line comment).
- **PATTERN**: Follow valid JSON string escaping and single-line prompt formatting in `sidecar.template.json:10`.
- **IMPORTS**: N/A (JSON template).
- **GOTCHA**:
  - Do NOT edit `builtin`, `restart_policy`, `args[0..4]`, `description`, `display_name`, `agent_permissions`, `Preamble & Operating Rules`, or `CRITICAL COMMAND-LINE SAFETY RULE`.
  - Do NOT add personal paths, `projectId`, or ungranted shell commands.
  - Validate JSON syntax strictly.
- **VALIDATE**: `node -e "JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json','utf8'))"` (full test validation runs right after Task 6 in Phase 2).
- **SATISFIES**: AC #3 (Sidecar 1 slimming)

### 4. UPDATE `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`

- **IMPLEMENT**: Edit ONLY `args[5]` (L10) in the JSON file:
  1. **Step 5**: Replace the repeated offline mocking class list `(WhoisChecker, SslChecker, WebScraper, fetch)` with a concise pointer to `${REPO_PATH}/docs/agents/testing.md`, e.g.:
     `Require all unit tests to follow the offline mocking rules in ${REPO_PATH}/docs/agents/testing.md so npm test passes deterministically offline.`
     Keep worktree validation commands (`npx tsc -p ...`, `npm --prefix ...`, 45s/`.next` `toolSummary` retry, `Do NOT run piv-review-changes`) and failure cleanup intact.
  2. **Step 6 (commit)**: Replace the inline commit rule restatement (`header '<type>: ...'`, 9 tags, `10-72 chars`, `forbid !`, `>=30 non-whitespace chars`, `standalone 'Context:' ...`) with a concise Pointer-to-SSOT to `${REPO_PATH}/.agents/commands/commit.md` while keeping only Sidecar 2's worktree runtime bindings:
     - write commit message via `write_file` to `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md`;
     - run `git -C worktrees/issue-<NUMBER>-<slug> add -A` and `git -C worktrees/issue-<NUMBER>-<slug> commit -F .gh-commit-body.md` as separate commands (sandbox first, `BypassSandbox: true` fallback if Windows sandbox denies worktree `.git` access; NEVER pass `--no-verify`).
  3. **Step 6 (PR body)**: Replace the 5-bullet restatement of repo-wide PR rules (`Include 'Closes #<NUMBER>'...`, `Under '## Context...'`, `Under '## Validation...'`, `Under '### After Merge', include 'pwsh -File ... sync-automations.ps1'...`, `Provide concise evidence-first AI assistance notes...`) with a Pointer-to-SSOT + **true runtime bindings only**:
     - Read `${REPO_PATH}/.github/PULL_REQUEST_TEMPLATE.md` (including all HTML guidance comments) as the single source of truth, mirror its exact headings and rules, and write the PR body to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (after committing so it is not committed) with these runtime bindings:
       (a) set `Closes #<NUMBER>` under `## Linked Issue`;
       (b) carry over any external steps from the plan's `External / Manual Owner Steps` into `## Manual Owner Actions`;
       (c) under `## AI Assistance Disclosure`, note autonomous Sidecar 2 implementation and local verification results without claiming human review yet.
     - Keep `git push -u origin <branch>`, `gh pr create --draft --base main --head <branch> --title "<type>: <sanitized title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (still noting no `(#<NUMBER>)` in PR title), and `On push or PR-creation failure` cleanup intact.
- **PATTERN**: Follow JSON escaping and runtime-binding conventions in `sidecar.template.json:10`.
- **IMPORTS**: N/A (JSON template).
- **GOTCHA**:
  - Do NOT edit `agent_permissions`, `args[0..4]`, `Preamble & Operating Rules`, or `CRITICAL COMMAND-LINE SAFETY RULE`.
  - Keep `'45s'`, `'toolSummary'`, `'On push or PR-creation failure'`, `'.gh-fail-body.md'`, `'dirty'`, `'.gh-commit-body.md'`, `'commit -F .gh-commit-body.md'`, `'.github/PULL_REQUEST_TEMPLATE.md'`, `'Closes #<NUMBER>'`, `'gh pr create --draft'`, and `'Do NOT run piv-review-changes'`.
- **VALIDATE**: `node -e "JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json','utf8'))"` (full test validation runs right after Task 6 in Phase 2).
- **SATISFIES**: AC #3 (Sidecar 2 slimming)

### 5. UPDATE `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`

- **IMPLEMENT**: Edit ONLY `args[5]` (L10) in the JSON file:
  1. **Step 3 (Crash Guard)**: Keep the literal `fix(review):` Crash Guard check (`git -C worktrees/review-pr-<PR> log origin/main..HEAD --format=%s`, checking if any subject starts with `fix(review):`) completely explicit as a mechanical safety guard, adding a short parenthetical noting it matches `.agents/commands/commit.md`.
  2. **Step 4**: Replace the repeated offline mocking class list `(WhoisChecker, SslChecker, WebScraper, fetch)` with a concise pointer to `${REPO_PATH}/docs/agents/testing.md`, e.g.:
     `adding or updating unit tests following the offline mocking rules in ${REPO_PATH}/docs/agents/testing.md`.
  3. **Step 5 (commit)**: Replace the inline commit rule restatement (`10-72 chars, no (#<N>)`, `>=30 non-whitespace chars`, `standalone 'Context:' ...`) with a concise Pointer-to-SSOT to `${REPO_PATH}/.agents/commands/commit.md` (explicitly keeping the canonical `fix(review):` prefix so Step 3's Crash Guard continues to match) while keeping only Sidecar 3's worktree runtime bindings:
     - write commit message via `write_file` to `worktrees/review-pr-<PR>/.gh-commit-body.md` following `${REPO_PATH}/.agents/commands/commit.md` using the canonical `fix(review):` prefix so Step 3's Crash Guard (`log origin/main..HEAD --format=%s`) continues to match;
     - run `git -C worktrees/review-pr-<PR> add -A` and `git -C worktrees/review-pr-<PR> commit -F .gh-commit-body.md` (sandbox first, `BypassSandbox: true` fallback; NEVER pass `--no-verify`);
     - keep `git push origin <headRefName>`, `rev-parse HEAD`, diff hygiene rejections (`@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `.skip`, `it.skip`, `describe.skip`), 45s build retry, and fail-closed rule completely intact.
- **PATTERN**: Follow JSON escaping and guard-preservation conventions in `sidecar.template.json:10`.
- **IMPORTS**: N/A (JSON template).
- **GOTCHA**:
  - Do NOT edit `agent_permissions`, `args[0..4]`, `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, Step 1/2/6 guards, `<!-- sidecar-review-v1:` markers, or any `NEVER ...` prohibitions (`gh pr checkout`, `.claude/code-reviews/`, `gh pr review`, `gh pr merge`, `gh issue create`, `gh label create`, `npm install`).
- **VALIDATE**: `node -e "JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json','utf8'))"` (full test validation runs right after Task 6 in Phase 2).
- **SATISFIES**: AC #3 (Sidecar 3 slimming)

### 6. UPDATE `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**:
  1. **Sidecar 1 test (`L271-331`)**:
     - Remove duplicated-prose tokens `'WhoisChecker'`, `'SslChecker'`, `'WebScraper'`, `'fetch'`, `'Context:'` from `requiredTokens`.
     - Add SSOT pointer tokens `'docs/agents/testing.md'` and `'.agents/commands/commit.md'`.
     - Keep runtime bindings and plan-contract tokens (`'without stopping for user input'`, `'git symbolic-ref --short HEAD'`, `'git status -s'`, `'dirty'`, `'git push origin main'`, `'Agent-Runnable Verification'`, `'External / Manual Owner Steps'`, `'sync-automations.ps1'`, `'After Merge'`, the 4 validation commands, `'.agents/plans/.gh-commit-body.md'`, `'git commit -F .agents/plans/.gh-commit-body.md'`).
     - Add negative checks verifying Sidecar 1 does not duplicate the offline mock class list (`!prompt.includes('WhoisChecker')`).
  2. **Sidecar 2 test (`L333-413`)**:
     - Remove `'sync-automations.ps1'`, `'### After Merge'`, and `'Context:'` from `requiredPromptTokens` (now owned by `.github/PULL_REQUEST_TEMPLATE.md` and `.agents/commands/commit.md`).
     - Add SSOT pointer tokens `'docs/agents/testing.md'` and `'.agents/commands/commit.md'`, plus true runtime-binding tokens (`'## Manual Owner Actions'`, `'## AI Assistance Disclosure'`) alongside existing `'.github/PULL_REQUEST_TEMPLATE.md'`, `'Closes #<NUMBER>'`, `'.gh-commit-body.md'`, `'commit -F .gh-commit-body.md'`, `'gh pr create --draft'`, `'45s'`, `'toolSummary'`, `'On push or PR-creation failure'`, `'.gh-fail-body.md'`, `'dirty'`.
     - Add negative checks verifying Sidecar 2 does not duplicate the offline mock class list (`!prompt.includes('WhoisChecker')`) or repeat `sync-automations.ps1` inline (`!prompt.includes('sync-automations.ps1')`).
  3. **Sidecar 3 test (`L415-566`)**:
     - Remove `'Context:'` from `requiredPromptTokens` (now owned by `.agents/commands/commit.md`).
     - Add SSOT pointer tokens `'docs/agents/testing.md'` and `'.agents/commands/commit.md'`.
     - Keep all Crash Guard (`'Crash Guard'`, `'log origin/main..HEAD --format=%s'`, `'fix(review):'`), idempotency marker (`'<!-- sidecar-review-v1:'`, `'pass=1 outcome='`, `'outcome=ready'`, `'outcome=fixed-ready'`, `'outcome=blocked'`), diff hygiene (`'@ts-ignore'`, `'@ts-expect-error'`, `'eslint-disable'`), worktree, and grant assertions completely intact.
     - Add a negative check verifying Sidecar 3 does not duplicate the offline mock class list (`!prompt.includes('WhoisChecker')`).
  4. **`.github/PULL_REQUEST_TEMPLATE.md` test (`L856-899`)**:
     - Add explicit assertions that `.github/PULL_REQUEST_TEMPLATE.md` contains `.agents/automations/**` and `pwsh -File .agents/automations/antigravity/sync-automations.ps1` (moved here from Sidecar 2's test).
     - Add explicit assertions that `## AI Assistance Disclosure` keeps `Review & Verification:` neutral/prompt-based (contains `'Review & Verification:'` and does NOT contain the pre-claimed `'Human-reviewed and verified via local and CI checks'`).
     - Keep all existing assertions (7 `STANDARD_PR_HEADINGS`, `### Before Merge`, `### After Merge`, `## Context (AI Layer & Docs)`, `/^Context:\s*$/m`, `## AI Assistance Disclosure`, `Offline test mocks:`, `Preview URL:`, `!prTemplate.includes('- [ ]')`).
- **PATTERN**: Follow `node:test` + `node:assert/strict` assertion style in `tests/governance/automations-templates.test.ts:271-566,856-899`.
- **IMPORTS**: Existing `node:test`, `node:assert/strict`, `node:fs`, `node:path` imports only (zero new deps).
- **GOTCHA**: Leave all `access_grants` checks (`L308-331`, `L369-413`, `L463-566`, `L568-806`) and `sync-automations.ps1` static checks (`L808-854`) strictly untouched so security/permission coverage cannot regress.
- **VALIDATE**:
  - `npx tsc --noEmit --incremental false`
  - `npm run lint`
  - `npm test`
- **SATISFIES**: AC #6 (automations-templates.test.ts) & AC #3

### 7. UPDATE `.claude/references/conventions.md`

- **IMPLEMENT**: Replace the duplicated 5-bullet commit summary (`L14-18`) with an ultra-thin, vendor-neutral pointer shim for installed `piv-*` skills (`piv-commit` and `piv-create-pr`), containing:
  - Top pointer list (`AGENTS.md`, `docs/agents/`, `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/agents/planning.md`) with a one-line "do not duplicate rules here" directive.
  - `## commit`: Single concise directive pointing strictly to `.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table) and noting enforcement by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs` (no duplicated tag/length/body/Context bullet list).
  - `## pr`: Single concise directive pointing strictly to `.github/PULL_REQUEST_TEMPLATE.md` (including all HTML guidance comments) and `docs/agents/planning.md` (for PR title/branch/2-tier verification rules), noting enforcement by `scripts/validate-pr-hygiene.mjs` (no duplicated PR section bullet list).
- **PATTERN**: Keep `## commit` and `## pr` exact level-2 Markdown headings so `.agents/skills/piv-commit/SKILL.md:12` and `.agents/skills/piv-create-pr/SKILL.md:38` discover them automatically.
- **IMPORTS**: N/A (Markdown shim).
- **GOTCHA**: Keep file concise (~15–22 lines total) and do NOT move or delete `.claude/references/conventions.md` (`tests/governance/count-sloc.test.ts:237` references this exact path).
- **VALIDATE**: Verified together with Task 10 via `npm test`.
- **SATISFIES**: AC #4 (`.claude/references/conventions.md`)

### 8. UPDATE `.gemini/skills/commit/SKILL.md`

- **IMPLEMENT**: Replace the 116-line copy-paste duplicate of `.agents/commands/commit.md` with a thin skill shim (~15–20 lines) that:
  1. Preserves the exact YAML frontmatter (`name: commit` and `description: Create an atomic commit for current changes`).
  2. Directs the agent to read and follow `.agents/commands/commit.md` (the repository's vendor-neutral Single Source of Truth for staging, Conventional Commit tags, Pre-1.0 SemVer safety, Reserved / Workflow Commit Prefixes, multi-line `git commit -F`, and conditional `Context:` blocks), enforced by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`.
  3. Explicitly instructs not to duplicate or diverge from `.agents/commands/commit.md`.
- **PATTERN**: Mirror the thin-shim pattern in `.claude/references/conventions.md`.
- **IMPORTS**: N/A (Markdown skill shim).
- **GOTCHA**:
  - Preserve exact YAML frontmatter delimiters (`---`) and `name: commit` / `description:` keys.
  - Do NOT delete or rename `.gemini/skills/commit/SKILL.md` (`tests/governance/count-sloc.test.ts:238` references this exact path).
  - Do NOT leave any `[Optional body` string or copy-pasted benchmark example behind.
- **VALIDATE**: Verified together with Task 10 via `npm test`.
- **SATISFIES**: AC #4 (`.gemini/skills/commit/SKILL.md`)

### 9. UPDATE `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md`

- **IMPLEMENT**:
  1. **`docs/AUTOMATION_WORKFLOW.md`**:
     - Sidecar 1 Step 4 (`L117`): replace inline `(WhoisChecker, SslChecker, WebScraper, fetch)` with a pointer to `docs/agents/testing.md`.
     - Sidecar 1 Step 5 (`L121`): point to `.agents/commands/commit.md` (including its Reserved / Workflow Commit Prefixes table) while keeping Sidecar 1's runtime binding `.agents/plans/.gh-commit-body.md` and `git commit -F .agents/plans/.gh-commit-body.md`.
     - Sidecar 2 Step 5 (`L153`): replace inline `(WhoisChecker, SslChecker, WebScraper, fetch)` with a pointer to `docs/agents/testing.md`.
     - Sidecar 2 Step 6 (`L158-160`): replace repeated commit-rule parentheticals and repeated 5-item PR-body override prose with pointers to `.agents/commands/commit.md` and `.github/PULL_REQUEST_TEMPLATE.md` (keeping runtime bindings: `worktrees/issue-<NUMBER>-<slug>/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `Closes #<NUMBER>`, 2-tier external steps carry-over into `## Manual Owner Actions`, and neutral autonomous disclosure under `## AI Assistance Disclosure`).
     - Sidecar 3 Step 4 & Step 5 (`L202`, `L213`): point to `docs/agents/testing.md` for offline mocking and `.agents/commands/commit.md` for commit rules while keeping Sidecar 3's `fix(review):` Crash Guard linkage, `worktrees/review-pr-<PR>/.gh-commit-body.md`, and `commit -F .gh-commit-body.md`.
     - Section 5 (`L247`): keep concise reference to `.agents/commands/commit.md`, `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`), and `commit -F` handoff.
  2. **`docs/agents/planning.md`**:
     - Under `## Plans, Branches & PRs` (`L51-56`), replace the 5-bullet restatement of `.github/PULL_REQUEST_TEMPLATE.md` rules with a concise Pointer-to-SSOT pointing directly to [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) (including its HTML guidance comments) while preserving planning-specific mechanics (canonical `.agents/plans/issue-<N>-<slug>.md` path, branch naming, PR title without `(#<N>)`, 2-tier verification split, and validation commands pointing to `docs/agents/testing.md` / `docs/agents/stack.md`).
  3. **`.agents/automations/README.md`**:
     - Replace `### PR Requirement` (`L87-89`) with a short pointer noting that PR body and post-merge owner-action requirements for `.agents/automations/**` changes are governed by `.github/PULL_REQUEST_TEMPLATE.md` (retaining `pwsh -File .agents/automations/antigravity/sync-automations.ps1` in the `## Human Air-Gap Sync Workflow` section at L54-85, which documents the local owner workflow).
- **PATTERN**: Preserve existing Markdown tables, Mermaid diagram, and human air-gap / Draft PR workflow mechanics.
- **IMPORTS**: N/A (Markdown docs).
- **GOTCHA**:
  - **CRITICAL (`tests/governance/commit-msg-validator.test.ts:605-618`)**: `docs/AUTOMATION_WORKFLOW.md` MUST continue to include all 6 workflow-specific runtime tokens: `.agents/plans/.gh-commit-body.md`, `git commit -F .agents/plans/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `scripts/validate-commit-msg.mjs`, `sync-automations.ps1`, and `npm run hooks:install`.
  - **CRITICAL (`tests/governance/automations-templates.test.ts:231-269`)**: `.agents/automations/README.md` MUST contain zero personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`) or `projectId`.
- **VALIDATE**: Verified together with Task 10 via `npm test`.
- **SATISFIES**: AC #5 (Workflow & Helper Docs alignment)

### 10. UPDATE `tests/governance/commit-msg-validator.test.ts`

- **IMPLEMENT**: Update `describe('Layer 1 commit rule docs alignment', ...)` (`L518-620`):
  1. **`.agents/commands/commit.md` test (`L522-544`)**: Keep all existing assertions and ADD assertions verifying the new **Reserved / Workflow Commit Prefixes** section documents:
     - `Reserved / Workflow Commit Prefixes`
     - `fix(review):`
     - active planner prefix (`docs(plan):` — or `chore(plan):` if Issue #61 is already merged on `main`)
  2. **`.gemini/skills/commit/SKILL.md` test (`L546-568`)**: Update test name and body to assert the **thin-shim contract**:
     - preserves frontmatter (`name: commit`, `description:`)
     - points directly to `.agents/commands/commit.md` and `validate-commit-msg.mjs`
     - does NOT duplicate full rules (`!content.includes('[Optional body')`, `!content.includes('Benchmark example')`, and concise line count e.g. `content.split('\n').length <= 35`).
  3. **`.claude/references/conventions.md` test (`L570-587`)**: Update test name and body to assert the **thin vendor-neutral pointer contract**:
     - file exists
     - includes `## commit`, `.agents/commands/commit.md`, `validate-commit-msg.mjs`
     - includes `## pr`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/agents/planning.md`
     - does NOT duplicate the verbose commit bullet rules (`!content.includes('30 non-whitespace')`, `!content.includes('Benchmark example')`).
  4. **`AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md` test (`L589-619`)**: Keep intact (verifies `docs/AUTOMATION_WORKFLOW.md` preserved all 6 runtime handoff tokens and `AGENTS.md` stays aligned).
- **PATTERN**: Follow `readNormalized()` + `assert.ok` / `assert.strictEqual` style in `tests/governance/commit-msg-validator.test.ts:518-620`.
- **IMPORTS**: Existing `node:test`, `node:assert/strict`, `node:fs` imports only.
- **GOTCHA**: Do NOT modify any validator unit tests (`L98-516`) or `scripts/validate-commit-msg.mjs`.
- **VALIDATE**:
  - `npx tsc --noEmit --incremental false`
  - `npm run lint`
  - `npm test`
- **SATISFIES**: AC #6 (`commit-msg-validator.test.ts`) & AC #4

### 11. VALIDATE Full 4-Gate Suite & Scope Hygiene

- **IMPLEMENT**: Run all 4 standalone validation commands (never chained) and confirm scope hygiene via `git status -s` and `git diff --stat`:
  - Confirm ONLY the 12 scoped files changed (zero edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `scripts/`, `.github/workflows/`, `src/`, or `docs/decisions/`).
  - Confirm `agent_permissions` sections in all 3 `sidecar.template.json` files have zero diff lines.
- **PATTERN**: Standard 4-gate validation in `docs/agents/testing.md:35-38`.
- **IMPORTS**: N/A.
- **GOTCHA**: On Windows sandbox, if `npm run build` stalls for `>45s` or hits `.next` `EPERM`, cancel and retry with `BypassSandbox: true` using the exact same `toolSummary`.
- **VALIDATE**:
  - `npx tsc --noEmit --incremental false`
  - `npm run lint`
  - `npm test`
  - `npm run build`
- **SATISFIES**: AC #7 (Full 4-Gate Validation)

---

## TESTING STRATEGY

### Offline Deterministic Mocking Policy

All unit tests in this repository MUST remain 100% offline with zero live network, DNS, TLS, or external HTTP calls. Whenever application tests touch checkers or scraping paths, mock external dependencies (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`) so `npm test` runs deterministically offline in sandbox and CI (canonical rule in `docs/agents/testing.md:44`). For Issue #78 specifically, all modified tests are offline filesystem/governance contract tests (`tests/governance/*.test.ts`) that make zero network calls.

### Unit & Contract Tests

- **`tests/governance/automations-templates.test.ts`**:
  - Validates JSON parsing, Antigravity `2.41.1` 6-element `args` shape, 3-placeholder contract (`${REPO_PATH}`, `${MODEL}`, `${CRON}`), strict sanitization (zero personal OS paths or `projectId`), least-privilege `access_grants`, POSIX + Windows regex grant-matching, and `sync-automations.ps1` static contract.
  - Validates Sidecar 1, 2, and 3 prompts reference vendor-neutral SSOT files (`.agents/commands/commit.md`, `docs/agents/testing.md`, `.github/PULL_REQUEST_TEMPLATE.md`) plus runtime bindings (`Closes #<NUMBER>`, `fix(review):` Crash Guard, `.gh-commit-body.md`) without duplicating prose.
  - Validates `.github/PULL_REQUEST_TEMPLATE.md` owns the `.agents/automations/**` -> `sync-automations.ps1` After-Merge rule, neutral `Review & Verification:` prompt, all required headings, and zero `- [ ]` checkboxes.
- **`tests/governance/commit-msg-validator.test.ts`**:
  - Validates `.agents/commands/commit.md` documents the `Reserved / Workflow Commit Prefixes` table (`docs(plan):` and `fix(review):`).
  - Validates `.gemini/skills/commit/SKILL.md` is a thin shim (frontmatter preserved, pointer to `.agents/commands/commit.md`, no duplicated rules).
  - Validates `.claude/references/conventions.md` is a thin pointer shim with `## commit` and `## pr` pointing to `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and `docs/agents/planning.md`.
  - Validates `AGENTS.md` and `docs/AUTOMATION_WORKFLOW.md` preserve hook and sidecar `commit -F` runtime references.
- **Regression tests (run via `npm test`)**:
  - `tests/governance/pr-hygiene-validator.test.ts` (PR hygiene script invariants)
  - `tests/governance/count-sloc.test.ts` (verifies `.claude/references/conventions.md` and `.gemini/skills/commit/SKILL.md` paths remain classified cleanly)
  - All existing `src/**/__tests__/*.test.ts` and `tests/workflows/*.test.ts` suites.

### Edge Cases Checklist

- `.github/PULL_REQUEST_TEMPLATE.md` HTML comments must be properly closed (`<!-- ... -->`) so `scripts/validate-pr-hygiene.mjs` `stripHtmlComments()` never triggers a fail-closed unclosed-comment error.
- `.github/PULL_REQUEST_TEMPLATE.md` must contain zero `- [ ]` checkboxes (even inside HTML comments) because `automations-templates.test.ts:895` checks the raw file string.
- Sidecar 1/2/3 JSON templates must remain valid JSON with zero personal paths (`C:\Users\...`, `/Users/...`, `/home/...`) or `projectId` leaks.
- Sidecar 3's Crash Guard must still contain the literal `fix(review):` token and `log origin/main..HEAD --format=%s` check.
- `docs/AUTOMATION_WORKFLOW.md` must keep all 6 runtime tokens checked by `commit-msg-validator.test.ts:605-618`.

---

## VALIDATION COMMANDS

Execute every command as a standalone command (never chain with `&&`, `;`, `||`, or pipes):

### Level 1: TypeScript Typecheck

```bash
npx tsc --noEmit --incremental false
```

### Level 2: ESLint

```bash
npm run lint
```

### Level 3: Offline Unit & Governance Contract Tests

```bash
npm test
```

### Level 4: Production Build

```bash
npm run build
```

---

## 2-TIER VERIFICATION SPLIT

### Tier 1: Agent-Runnable Verification

Execute in the implementation worktree (`worktrees/issue-78-<slug>` for Sidecar 2, or workspace root for manual execution):

1. `npx tsc -p worktrees/issue-78-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`) — zero TypeScript errors.
2. `npm --prefix worktrees/issue-78-<slug> run lint` (`BypassSandbox: false`) — zero ESLint warnings/errors.
3. `npm --prefix worktrees/issue-78-<slug> test` (`BypassSandbox: false`) — all offline unit, workflow, and governance contract tests pass.
4. `npm --prefix worktrees/issue-78-<slug> run build` (try `BypassSandbox: false` first; if stalled `>45s` or `.next` `EPERM`, cancel and retry with `BypassSandbox: true` using the same `toolSummary`) — clean Next.js build.
5. Diff hygiene check via `git -C worktrees/issue-78-<slug> diff --stat` and `git -C worktrees/issue-78-<slug> status -s`:
   - Confirm only the 12 in-scope files were modified.
   - Confirm zero diff in `agent_permissions` across all 3 `sidecar.template.json` files.
   - Confirm zero new `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or `.skip` test markers.
   - Confirm zero edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, `CHANGELOG.md`, `scripts/`, `.github/workflows/`, or `src/`.

### Tier 2: External / Manual Owner Steps

#### Before Merge

- None.

#### After Merge

- Run `pwsh -File .agents/automations/antigravity/sync-automations.ps1` locally from the repo root after merging into `main` to sync the slimmed Sidecar 1, 2, and 3 templates into `~/.gemini/config/sidecars/`.
- (Optional) Confirm the three synced automations render cleanly in the Antigravity Automations UI with unchanged Schedule, Model, and Permissions.

---

## ACCEPTANCE CRITERIA

- [ ] `.github/PULL_REQUEST_TEMPLATE.md` explicitly states in `## Manual Owner Actions` -> `### After Merge` HTML guidance that PRs modifying `.agents/automations/**` must list `pwsh -File .agents/automations/antigravity/sync-automations.ps1`, and makes `Review & Verification:` neutral/prompt-based without overclaiming human review (zero `- [ ]` checkboxes).
- [ ] `.agents/commands/commit.md` adds a concise **Reserved / Workflow Commit Prefixes** table documenting implementation plan commits (`docs(plan): add implementation plan for issue #<N>`, or `chore(plan):` if #61 merged first) and PR review fix commits (`fix(review): <concise summary>`).
- [ ] Sidecar 1, Sidecar 2, and Sidecar 3 `sidecar.template.json` prompts replace duplicated offline mocking lists, commit rules, and PR-body restatements with Pointer-to-SSOT references (`docs/agents/testing.md`, `.agents/commands/commit.md`, `.github/PULL_REQUEST_TEMPLATE.md`) plus true runtime bindings only, while leaving `agent_permissions`, 6-element `args` shape, `Preamble & Operating Rules`, `CRITICAL COMMAND-LINE SAFETY RULE`, and Sidecar 3's Crash Guard + idempotency marker untouched.
- [ ] `.claude/references/conventions.md` is reduced to a pure zero-duplication pointer shim with `## commit` (`.agents/commands/commit.md` + `scripts/validate-commit-msg.mjs`) and `## pr` (`.github/PULL_REQUEST_TEMPLATE.md` + `docs/agents/planning.md`).
- [ ] `.gemini/skills/commit/SKILL.md` is replaced with a thin skill shim preserving YAML frontmatter (`name: commit`, `description:`) and pointing directly to `.agents/commands/commit.md`.
- [ ] `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, and `.agents/automations/README.md` replace repeated PR-body bullet lists and duplicated commit/mocking prose with concise SSOT pointers while preserving workflow-specific mechanics and required runtime tokens.
- [ ] `tests/governance/automations-templates.test.ts` and `tests/governance/commit-msg-validator.test.ts` enforce the new SSOT pointer contracts, After-Merge PR-template rule, thin shims, and reserved workflow prefixes.
- [ ] All 4 validation gates pass (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) 100% offline with zero regressions.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 completed: `.github/PULL_REQUEST_TEMPLATE.md` and `.agents/commands/commit.md` updated and `npm test` green.
- [ ] Phase 2 completed: Sidecar 1, 2, 3 templates slimmed and `tests/governance/automations-templates.test.ts` updated; `tsc`, `lint`, `test` green.
- [ ] Phase 3 completed: `.claude/references/conventions.md`, `.gemini/skills/commit/SKILL.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `.agents/automations/README.md`, and `tests/governance/commit-msg-validator.test.ts` updated; `tsc`, `lint`, `test` green.
- [ ] Phase 4 completed: All 4 validation gates pass (`tsc`, `lint`, `test`, `build`) and diff hygiene confirmed.
- [ ] PR body includes `Closes #78`, concrete `Context:` bullets (since `docs/` and `.agents/` change), actual validation command results, and `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `## Manual Owner Actions` -> `### After Merge`.

---

## OPEN QUESTIONS / ASSUMPTIONS

- **Assumed — Active planner commit prefix (`docs(plan):`)**: Issue #61 (`chore(plan)` planner prefix) is currently `OPEN` on `main` at planning time. This plan documents `docs(plan): add implementation plan for issue #<N>` in `.agents/commands/commit.md`'s Reserved / Workflow Commit Prefixes table (with a note that #61 updates that single row). If #61 merges before Sidecar 2 implements #78, Task 2 instructs the implementer to inspect `main` and document `chore(plan):` instead.
- **Assumed — Sidecar 1 Step 4(c) keeps explicit `sync-automations.ps1` / `After Merge` plan-authoring guidance**: Issue #78's AC explicitly calls out moving the PR-body `sync-automations.ps1` / `### After Merge` rule from Sidecar 2 into `.github/PULL_REQUEST_TEMPLATE.md` while keeping Sidecar 1's 2-tier verification plan-generation rule intact so generated plans continue to remind Sidecar 2 and humans of `After Merge` sync steps.
- **Assumed — Sidecar 3 Step 5 minor wording (`If edits were applied in Step 5:`)**: Existing Sidecar 3 prompt text says `If edits were applied in Step 5:` (referring to Step 4 edits). Keep changes strictly scoped to the Issue #78 acceptance criteria without unrelated prompt rewrites.
- **Verified — No new dependencies or runtime code**: All changes are governance markdown, JSON sidecar templates, and offline Node test assertions. `docs/agents/testing.md:44` already documents the complete offline mocking list (`WhoisChecker`, `SslChecker`, `WebScraper`, `Security.validateHostname`, `tls.connect`, `fetch`), so no edits to `docs/agents/testing.md` are required.

---

## NOTES (open canvas)

- **Why Phase 2 and Phase 3 bundle edits + test updates**: Sidecar 2 runs `tsc`, `lint`, and `npm test` after every phase. Separating Sidecar template edits from `automations-templates.test.ts` or shim edits from `commit-msg-validator.test.ts` would cause an avoidable mid-plan test failure. Bundling them guarantees a clean green gate after every single phase.
- **Why `.claude/references/conventions.md` adds `## pr`**: Research confirmed `.agents/skills/piv-commit/SKILL.md:12` reads `## commit` and `.agents/skills/piv-create-pr/SKILL.md:38` reads `## pr` from `.claude/references/conventions.md`. Adding `## pr` pointing to `.github/PULL_REQUEST_TEMPLATE.md` and `docs/agents/planning.md` makes interactive `piv-create-pr` runs automatically follow the exact same PR SSOT as Sidecar 2.
- **Why `tests/governance/count-sloc.test.ts` stays green**: Both `.claude/references/conventions.md` and `.gemini/skills/commit/SKILL.md` remain at their exact repository paths (only their bodies are converted to thin pointers), so `count-sloc.test.ts` classification tests require zero changes.
- **Confidence score**: 9.5/10 for one-pass implementation success.

---

## AMENDMENTS

<!-- Append-only history of changes made to this plan AFTER it was first approved/executed. Leave empty at creation. -->

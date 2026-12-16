# Feature: Upgrade Automations to Antigravity 2.41.1 Format, Flexible Preamble, SSOT Prompts, and PR Hygiene Docs Sync (Issue #76)

The following plan is complete and self-contained for one-pass execution by an autonomous implementation agent (Sidecar 2). Validate codebase file contents and line references before editing, and execute phases strictly in order so `npx tsc`, `npm run lint`, and `npm test` remain green after every phase.

Pay special attention to:
- **Zero grant weakening:** Keep `agent_permissions.workspace_uris` and `agent_permissions.access_grants` verbatim across all 3 sidecar templates.
- **Exact `args` shift (`7` → `6` elements):** Removing `"${LANGUAGE_SERVER_EXE}"` moves each template's prompt from `args[6]` to `args[5]`; every assertion in `tests/governance/automations-templates.test.ts` must shift from `args[6]` to `args[5]` in the same phase.
- **Human air-gap boundary:** Edit only version-controlled files inside the repository worktree. Never write to `~/.gemini/config/` and never invoke `pwsh -File .agents/automations/antigravity/sync-automations.ps1` (which is not in Sidecar 2's `access_grants` and is a human post-merge action).

---

## Feature Description

Follow up on Issue `#16` (PR `#59`), PR `#56`, and the Antigravity `2.41.1` Automations schema update by:
1. Upgrading all 3 version-controlled Antigravity sidecar templates and `.agents/automations/antigravity/sync-automations.ps1` to the native Antigravity `2.41.1` 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`) with zero `${LANGUAGE_SERVER_EXE}` dependency so the Antigravity Automations UI treats them as editable Agent Instructions instead of read-only raw shell commands.
2. Replacing the overly rigid PR `#56` shared preamble rules across all 3 templates (and `docs/AUTOMATION_WORKFLOW.md`) with the lighter, flexible `Preamble & Operating Rules` block while preserving each template's opening role line, concurrency guard, `CRITICAL COMMAND-LINE SAFETY RULE`, and step-execution directive.
3. Refactoring Sidecar 2 Step 6 and Sidecar 3 Step 2 prompts (plus matching docs) to a Pointer-to-SSOT pattern referencing `.github/PULL_REQUEST_TEMPLATE.md` and `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 instead of duplicating drifting lists.
4. Synchronizing `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, and `tests/workflows/pr-hygiene-workflow.test.ts` with the live `Protect main` Ruleset `28117663` where `PR Hygiene` is now enforced as the 6th required status check.
5. Updating and trimming brittle prompt-prose assertions in `tests/governance/automations-templates.test.ts` while keeping all high-value structural, sanitization, dual-regex grant safety, and PR template contract checks intact.

---

## User Story

As a repository maintainer running autonomous Antigravity sidecars on `eshop-trust-checker`
I want the repo automation templates, sync script, governance docs, and contract tests upgraded to Antigravity `2.41.1`'s 6-element native format, flexible preamble, SSOT prompt references, and live 6-check `Protect main` state
So that sidecars remain editable in the Antigravity Automations dashboard, never drift from `.github/PULL_REQUEST_TEMPLATE.md` or `docs/REPO_AND_HOSTING_CONFIG.md`, and respect `PR Hygiene` as a required check without brittle test maintenance.

---

## Problem Statement

1. **Antigravity `2.41.1` UI regression:** The current 7-element `args` array injects `"${LANGUAGE_SERVER_EXE}"` at `args[1]`, causing Antigravity `2.41.1` to render synced sidecars as read-only raw shell commands instead of editable Agent Instructions/Schedule/Model entries, and requiring fragile `language_server.exe` path discovery in `sync-automations.ps1`.
2. **Duplicated drifting lists:** Sidecar 2 Step 6, `docs/AUTOMATION_WORKFLOW.md`, and `docs/agents/planning.md` repeat PR body heading lists (the docs already drifted to 7 headings while `.github/PULL_REQUEST_TEMPLATE.md` has 9), and Sidecar 3 Step 2 hardcodes a stale 5-check list even though `PR Hygiene` is now active as the 6th required status check on `Protect main`.
3. **Rigid preamble & brittle tests:** The PR `#56` preamble hardcodes subagent delegation rules and `tests/governance/automations-templates.test.ts` asserts exact prose tokens and duplicated PR headings inside prompt strings, creating unnecessary friction whenever prompts evolve.

---

## Solution Statement

- Remove `"${LANGUAGE_SERVER_EXE}"` from `args` in all 3 `sidecar.template.json` files and remove all `LanguageServerExe` / `ANTIGRAVITY_LANGUAGE_SERVER_EXE` / `Resolve-LanguageServerExe` logic from `sync-automations.ps1` (parameterizing strictly on `${REPO_PATH}`, `${MODEL}`, `${CRON}`).
- Replace only the 3 shared preamble bullets in all 3 sidecar templates (and `docs/AUTOMATION_WORKFLOW.md` Section 4) with the exact flexible `Preamble & Operating Rules` block specified in Issue `#76`.
- Point Sidecar 2 Step 6 (and `docs/AUTOMATION_WORKFLOW.md` / `docs/agents/planning.md`) to `.github/PULL_REQUEST_TEMPLATE.md` as SSOT, keeping only automation-specific overrides inline.
- Point Sidecar 3 Step 2 (and `docs/AUTOMATION_WORKFLOW.md`) to `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 as SSOT for required `Protect main` checks while still ignoring informational `smoke`.
- Update `docs/REPO_AND_HOSTING_CONFIG.md` (Sections 2 & 5), `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (Task `5.4` & Iteration Log), `.agents/automations/README.md`, and `docs/agents/security.md` (`L49` placeholder list) to reflect the live 6 required checks and 3 remaining sync placeholders.
- Update `tests/governance/automations-templates.test.ts` for the 6-element `args` shape, simplified `sync-automations.ps1`, and trimmed high-signal prompt checks; update `tests/workflows/pr-hygiene-workflow.test.ts` to verify Section 2 & Section 5 reflect `PR Hygiene` as required on `main`.

---

## Out of Scope / Non-Goals

- Not included: Sidecar 1 Step 2 `skip-automation` label filter and monthly Stack Health workflow (tracked in Issue `#75`).
- Not included: Sidecar 1 `chore(plan)` commit prefix or `release-please` changelog-section config (tracked in Issue `#61`).
- Not changing: `PR Hygiene` validation logic in `scripts/validate-pr-hygiene.mjs` or `.github/workflows/pr-hygiene.yml`.
- Not changing: GitHub Rulesets via API, live `~/.gemini/config/` files, or any runtime application code under `src/`.
- Not changing: `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md` (Pre-1.0 versioning boundary).
- Not changing: Immutable historical ADRs under `docs/decisions/` or historical plans under `.agents/plans/`.

---

## Feature Metadata

- **Feature Type**: Refactor / Enhancement / Governance Docs & Tests Sync
- **Estimated Complexity**: Medium
- **Primary Systems Affected**: `.agents/automations/antigravity/*`, `.agents/automations/README.md`, `docs/REPO_AND_HOSTING_CONFIG.md`, `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`, `docs/AUTOMATION_WORKFLOW.md`, `docs/agents/planning.md`, `docs/agents/security.md`, `tests/governance/automations-templates.test.ts`, `tests/workflows/pr-hygiene-workflow.test.ts`
- **Dependencies**: None (zero new npm packages; zero external services; independent and safe to merge ahead of `#17`, `#61`, and `#75`)

---

## Related Work

**Implements**: Issue `#76` (`chore(automations): upgrade to Antigravity 2.41.1 format, flexible preamble, SSOT prompts, and PR Hygiene sync`)

**Back-references**:
- `.agents/plans/issue-45-harness-agnostic-automations-pr-contract-and-draft-pr-review.md` — Original harness-agnostic automation templates, `sync-automations.ps1`, and `tests/governance/automations-templates.test.ts` harness.
- `.agents/plans/issue-48-commit-hygiene-context-and-sidecar-handoff.md` — Structured `-F .gh-commit-body.md` and `Context:` handoff across sidecars.
- `.agents/plans/issue-16-dependabot-pr-template-codeowners-and-pr-hygiene.md` — `.github/PULL_REQUEST_TEMPLATE.md` (9 sections), `scripts/validate-pr-hygiene.mjs`, and `.github/workflows/pr-hygiene.yml`.

**Forward-references**:
- Issue `#61` (`release-please` changelog sections & `chore(plan)` Sidecar 1 commits) — will cleanly layer on top of the updated Sidecar 1 template.
- Issue `#75` (`skip-automation` label filter & Stack Health workflow) — will cleanly layer on top of the updated Sidecar 1 template.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ BEFORE IMPLEMENTING)

- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (`L1-41`) — Sidecar 1 template (`args` at `L4-12`, prompt at `L11`, `agent_permissions` at `L15-40`).
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (`L1-62`) — Sidecar 2 template (`args` at `L4-12`, prompt at `L11` including Step 6 PR body heading list, `agent_permissions` at `L15-61`).
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (`L1-52`) — Sidecar 3 template (`args` at `L4-12`, prompt at `L11` including Step 2 hardcoded 5-check list, `agent_permissions` at `L15-51`).
- `.agents/automations/antigravity/sync-automations.ps1` (`L1-270`) — PowerShell 7 sync script (`$LanguageServerExe` at `L8`, placeholder regex at `L53`, `Resolve-LanguageServerExe` at `L104-130`, invocation at `L133`, `$replacements` at `L191-196`).
- `.agents/automations/README.md` (`L38-80`) — Documents placeholders (`L40-48`) and optional parameters (`L67-79`).
- `.github/PULL_REQUEST_TEMPLATE.md` (`L1-51`) — Single source of truth for the 9 evidence-first PR body headings and zero `- [ ]` checkbox policy.
- `docs/REPO_AND_HOSTING_CONFIG.md` (`L26-40`, `L70-82`) — Section 2 (`Branch Ruleset (Protect main)`, `L33`) and Section 5 (`Active Workflows Inventory`, `L81`).
- `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (`L217-223`, `L257-268`) — Task `5.4` status (`L218`) and Iteration Log (`L257-268`).
- `docs/AUTOMATION_WORKFLOW.md` (`L55-91`, `L155-166`, `L184-190`) — Concurrency table CI-Aware Gate (`L63`), Section 4 Shared Preamble (`L86-90`), Sidecar 2 Step 6 (`L155-161`), Sidecar 3 Step 2 (`L184-189`).
- `docs/agents/planning.md` (`L42-58`) — `Standardized Evidence-First PR Body Contract` (`L51-58`).
- `docs/agents/security.md` (`L45-50`) — `Local Automation Configs & Human Air-Gap` (`L49` lists sync placeholders).
- `tests/governance/automations-templates.test.ts` (`L1-949`) — Automation schema (`L173-223`), Sidecar 1–3 tests (`L265-570`), global grant & dual-regex tests (`L572-810`), `sync-automations.ps1` contract (`L812-851`), PR template contract (`L853-896`), preamble test (`L898-948`).
- `tests/workflows/pr-hygiene-workflow.test.ts` (`L220-239`) — Sync check between `pr-hygiene.yml` and `docs/REPO_AND_HOSTING_CONFIG.md`.
- `tests/governance/commit-msg-validator.test.ts` (`L589-619`) — Verifies required Layer-1 commit-hygiene tokens still exist in `docs/AUTOMATION_WORKFLOW.md` (read-only guardrail: do not delete those tokens when editing `docs/AUTOMATION_WORKFLOW.md`).

### New Files to Create

- None. All changes update existing templates, sync script, documentation, and governance/workflow contract tests.

### Relevant Documentation (READ BEFORE IMPLEMENTING)

- `AGENTS.md` — Repo precedence, commands, boundaries (human air-gap, Pre-1.0 SemVer, offline tests, `Context:` commit rule).
- `docs/agents/planning.md` — Issue/plan/PR contracts and 2-tier verification rule.
- `docs/agents/conventions.md` — Repo naming, doc boundaries, and governance test conventions.
- `docs/agents/testing.md` — Offline `node --test` execution and zero-network mocking rules.
- `docs/agents/security.md` — Local automation air-gap and sanitization hygiene.

### Patterns to Follow

**Antigravity `2.41.1` Native 6-Element `args` Shape (all 3 `sidecar.template.json` files):**
```json
  "args": [
    "${CRON}",
    "agentapi",
    "new-conversation",
    "--model=${MODEL}",
    "--",
    "<prompt>"
  ],
```

**Exact Flexible Shared Preamble (Issue `#76` verbatim — JSON-escaped inside `args[5]`):**
```text
Preamble & Operating Rules:
- Decide when to use subagents:
  - To avoid bloating the main context and keep it lean.
  - When complexity requires deeper processing, reasoning/review, deep analysis, complex tasks, or implementation tasks.
  - To coordinate or orchestrate agent tasks.
- Decide the model for each subagent:
  - Choose by purpose, complexity, and task.
  - Use a higher (or inherit) model when a subagent task requires higher-level implementation, reasoning, research, or similar work. Delegate simpler tasks to models that can handle them with an acceptable outcome.
  - When available, include a Note (or TypeName, Title, or Description) stating which model was used for the subagent, with the model code name/ID (for example, "gemini-neon-medium", "gemini-hydrogen-xhigh", or "notAvailable").
- Output Style: Write concise, clear, plain sentences instead of overly complex or wordy answers. Add clarifying "References", "Navigation Steps" (tagged as required/optional/auto), or other helpful details when that improves clarity and concision.
```
*Preservation rule:* Keep each template's opening line (`You are an autonomous ... at ${REPO_PATH}.\n\n`), followed by the exact `Preamble & Operating Rules:` block above, immediately followed by that template's existing concurrency guard bullet (`- If any automation or session is already in progress...`), existing `CRITICAL COMMAND-LINE SAFETY RULE` bullet, and existing step-execution bullet (`- Execute steps 1-6/1-7 strictly in order without stopping for user input.`).

**`sync-automations.ps1` Sanitization & Placeholder Pattern:**
- Parameterize strictly on `${REPO_PATH}`, `${MODEL}`, and `${CRON}` (`if ($result -match '\$\{(REPO_PATH|MODEL|CRON)\}')`).
- Keep `Write-Utf8NoBom`, `Expand-TemplatePlaceholders`, `Resolve-NormalizedRepoPath`, timestamped sibling `sidecars-backups`, JSON re-read validation (`ConvertFrom-Json`), and `-SkipEnableInConfig` / `projectId` preservation intact.

**Governance Test Pattern (`tests/governance/automations-templates.test.ts`):**
- Uses `node:test` (`describe`, `it`) + `node:assert/strict` + `node:fs` (`readFileSync`), strictly offline with zero network calls and zero `child_process` calls to `~/.gemini/config/`.

---

## IMPLEMENTATION PLAN

> **Sequencing invariant for Sidecar 2:** Because Sidecar 2 runs `npx tsc`, `npm run lint`, and `npm test` after **every** phase, Phase 1 updates the 3 automation templates, `sync-automations.ps1`, and `tests/governance/automations-templates.test.ts` together so `npm test` stays 100% green at the Phase 1 boundary. Phase 2 updates all governance/workflow docs and `tests/workflows/pr-hygiene-workflow.test.ts` together and runs the final 4-gate validation including `npm run build`.

### Phase 1: Antigravity `2.41.1` Templates, `sync-automations.ps1`, SSOT Prompts & Governance Test Alignment

Update all 3 sidecar templates and `sync-automations.ps1` to the Antigravity `2.41.1` 6-element format, flexible preamble, and SSOT pointers, and update `tests/governance/automations-templates.test.ts` in the same phase so all governance tests pass immediately.

**Tasks:**
1. Update Sidecar 1 template (`github-issue-implementation-plan-generator/sidecar.template.json`) to 6-element `args` + flexible preamble.
2. Update Sidecar 2 template (`plan-ready-issue-implementer/sidecar.template.json`) to 6-element `args` + flexible preamble + Step 6 Pointer-to-SSOT (`.github/PULL_REQUEST_TEMPLATE.md`).
3. Update Sidecar 3 template (`pr-review-and-fix/sidecar.template.json`) to 6-element `args` + flexible preamble + Step 2 Pointer-to-SSOT (`docs/REPO_AND_HOSTING_CONFIG.md` Section 2).
4. Update `.agents/automations/antigravity/sync-automations.ps1` to drop all `LanguageServerExe` / `${LANGUAGE_SERVER_EXE}` code while preserving backup, UTF-8 no-BOM, JSON validation, and `projectId` inheritance.
5. Update and simplify `tests/governance/automations-templates.test.ts` for the 6-element `args` (`args[5]` prompt), cleaned `sync-automations.ps1`, and trimmed high-signal prompt assertions while keeping every structural, sanitization, dual-regex grant, and `.github/PULL_REQUEST_TEMPLATE.md` check intact.

### Phase 2: Documentation Sync (`Protect main`, Antigravity `2.41.1`, SSOT) & `pr-hygiene-workflow.test.ts`

**Depends on:** Phase 1 (docs describe the exact 3-placeholder / 6-element / SSOT contract landed in Phase 1).

Synchronize all operations, roadmap, automation, and agent-helper docs with the live 6-check `Protect main` ruleset and Antigravity `2.41.1` schema, update `tests/workflows/pr-hygiene-workflow.test.ts`, and run full 4-gate validation (`tsc`, `lint`, `test`, `build`).

**Tasks:**
6. Update `docs/REPO_AND_HOSTING_CONFIG.md` Sections 2 & 5 to list `PR Hygiene` as the 6th required status check on `main`.
7. Update `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Task `5.4` and Iteration Log.
8. Update `.agents/automations/README.md` and `docs/agents/security.md` (`L49`) to document the 3 remaining placeholders and Antigravity `2.41.1` 6-element `args` shape.
9. Update `docs/AUTOMATION_WORKFLOW.md` (Section 2 CI-Aware Gate row, Section 4 Shared Preamble + Antigravity `2.41.1` format, Sidecar 2 Step 6 Pointer-to-SSOT, Sidecar 3 Step 2 Pointer-to-SSOT).
10. Update `docs/agents/planning.md` (`Standardized Evidence-First PR Body Contract`) to point to `.github/PULL_REQUEST_TEMPLATE.md` as SSOT.
11. Update `tests/workflows/pr-hygiene-workflow.test.ts` Test 4 to assert `docs/REPO_AND_HOSTING_CONFIG.md` Sections 2 & 5 reflect `PR Hygiene` as required on `main`.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom.

### 1. UPDATE `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`

- **IMPLEMENT**:
  - Remove line 6 (`"${LANGUAGE_SERVER_EXE}",`) from `"args"` so `"args"` has exactly 6 elements: `["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`.
  - In the prompt string (now `args[5]`), replace ONLY the 3 shared preamble bullets (`Orchestrator-First & Context Hygiene`, `Subagent Routing & Bounded Handoffs`, `Output Style`) with the exact flexible `Preamble & Operating Rules` bullets from **Patterns to Follow** above.
  - Keep untouched: opening line (`You are an autonomous issue planning agent for the repository at ${REPO_PATH}.`), concurrency guard bullet, `CRITICAL COMMAND-LINE SAFETY RULE` bullet, `Execute steps 1-6 strictly in order without stopping for user input.`, Steps `(1)`–`(6)`, `description`, `display_name`, and `agent_permissions` (`workspace_uris` + all 19 `access_grants`).
- **PATTERN**: `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json:4-40`
- **IMPORTS**: N/A (JSON template)
- **GOTCHA**: Properly escape double quotes inside the JSON string (`\"gemini-neon-medium\"`, `\"gemini-hydrogen-xhigh\"`, `\"notAvailable\"`, `\"References\"`, `\"Navigation Steps\"`) and preserve `\n` line breaks so `JSON.parse` succeeds with zero stray control characters.
- **VALIDATE**: `node -e "const j=JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json','utf8')); if(j.args.length!==6||j.args.includes('${LANGUAGE_SERVER_EXE}')) process.exit(1);"`
- **SATISFIES**: AC #1 (6-element Antigravity `2.41.1` format), AC #3 (flexible preamble)

### 2. UPDATE `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`

- **IMPLEMENT**:
  - Remove line 6 (`"${LANGUAGE_SERVER_EXE}",`) from `"args"` so `"args"` has exactly 6 elements.
  - In the prompt string (now `args[5]`), replace ONLY the 3 shared preamble bullets (`Orchestrator-First & Context Hygiene`, `Subagent Routing & Bounded Handoffs`, `Output Style`) with the exact flexible `Preamble & Operating Rules` bullets from **Patterns to Follow** above, preserving the opening role line, concurrency guard, `CRITICAL COMMAND-LINE SAFETY RULE`, and `Execute steps 1-7 strictly in order without stopping for user input.`.
  - Refactor Step `(6)`'s `.gh-pr-body.md` bullet from the inline 9-heading list to Pointer-to-SSOT: instruct the agent to read `${REPO_PATH}/.github/PULL_REQUEST_TEMPLATE.md` and mirror its exact headings and structure into `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`, keeping only automation-specific overrides inline:
    - `Closes #<NUMBER>` under `## Linked Issue`
    - concrete `Context:` bullets under `## Context (AI Layer & Docs)` whenever the PR diff touches `AGENTS.md`, `docs/`, or `.agents/` (or `- None` otherwise)
    - actual validation commands executed and concrete pass counts/results (zero static `- [ ]` checkboxes)
    - `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge` whenever `.agents/automations/` changed
    - concise evidence-first AI assistance notes (zero static `- [ ]` checkboxes)
  - Keep untouched: Steps `(1)`–`(5)`, Step `(6)` commit/push/Draft-PR/failure-cleanup rules, Step `(7)`, `description`, `display_name`, and `agent_permissions` (`workspace_uris` + all 40 `access_grants`).
- **PATTERN**: `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json:4-61` and `.github/PULL_REQUEST_TEMPLATE.md:1-51`
- **IMPORTS**: N/A (JSON template)
- **GOTCHA**: Preserve high-signal tokens required by safety invariants (`without stopping for user input`, `gh pr create --draft`, `45s`, `toolSummary`, `On push or PR-creation failure`, `.gh-fail-body.md`, `sync-automations.ps1`, `### After Merge`, `dirty`, `.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `Context:`, `Do NOT run piv-review-changes`, `.github/PULL_REQUEST_TEMPLATE.md`). Do not alter any `access_grants`.
- **VALIDATE**: `node -e "const j=JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json','utf8')); if(j.args.length!==6||!j.args[5].includes('.github/PULL_REQUEST_TEMPLATE.md')) process.exit(1);"`
- **SATISFIES**: AC #1 (6-element format), AC #3 (flexible preamble), AC #4 (Sidecar 2 Step 6 Pointer-to-SSOT)

### 3. UPDATE `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`

- **IMPLEMENT**:
  - Remove line 6 (`"${LANGUAGE_SERVER_EXE}",`) from `"args"` so `"args"` has exactly 6 elements.
  - In the prompt string (now `args[5]`), replace ONLY the 3 shared preamble bullets (`Orchestrator-First & Context Hygiene`, `Subagent Routing & Bounded Handoffs`, `Output Style`) with the exact flexible `Preamble & Operating Rules` bullets from **Patterns to Follow** above, preserving the opening role line, concurrency guard, `CRITICAL COMMAND-LINE SAFETY RULE`, and `Execute steps 1-6 strictly in order without stopping for user input.`.
  - Refactor Step `(2) CI-Aware Gate` first bullet so instead of hardcoding the stale 5-check list (`lint, typecheck, test, build, and Analyze (javascript-typescript)`), it explicitly instructs the agent to read the active required `Protect main` status checks from `${REPO_PATH}/docs/REPO_AND_HOSTING_CONFIG.md` Section 2 and wait for all required checks listed there via `gh pr checks <PR>` (or `gh pr view <PR> --json statusCheckRollup`), while preserving the pending-exit, failed-check High/Critical recording, and informational `smoke` non-blocking bullets verbatim.
  - Keep untouched: Steps `(1)`, `(3)`–`(6)`, `description`, `display_name`, and `agent_permissions` (`workspace_uris` + all 30 `access_grants`).
- **PATTERN**: `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json:4-51` and `docs/REPO_AND_HOSTING_CONFIG.md:26-36`
- **IMPORTS**: N/A (JSON template)
- **GOTCHA**: Keep every `NEVER ...` safety rule in the preamble/steps intact (`gh pr checkout`, `.claude/code-reviews/`, `gh pr review`, `gh pr merge`, `gh issue create`, `gh label create`, `npm install`), keep `smoke` and `gh pr checks` tokens intact, and keep all 30 `access_grants` verbatim.
- **VALIDATE**: `node -e "const j=JSON.parse(require('fs').readFileSync('.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json','utf8')); if(j.args.length!==6||!j.args[5].includes('docs/REPO_AND_HOSTING_CONFIG.md')) process.exit(1);"`
- **SATISFIES**: AC #1 (6-element format), AC #3 (flexible preamble), AC #5 (Sidecar 3 Step 2 Pointer-to-SSOT)

### 4. UPDATE `.agents/automations/antigravity/sync-automations.ps1`

- **IMPLEMENT**:
  - Remove `[string]$LanguageServerExe = '',` from `param(...)` (`L8`).
  - Update `Expand-TemplatePlaceholders` unexpanded placeholder guard (`L53`) from `'\$\{(REPO_PATH|LANGUAGE_SERVER_EXE|MODEL|CRON)\}'` to `'\$\{(REPO_PATH|MODEL|CRON)\}'`.
  - Delete `function Resolve-LanguageServerExe` (`L104-130`) and `$resolvedLanguageServerExe = Resolve-LanguageServerExe -InputExe $LanguageServerExe` (`L133`).
  - Remove `'${LANGUAGE_SERVER_EXE}' = $resolvedLanguageServerExe` from `$replacements` (`L193`), leaving strictly `'${REPO_PATH}'`, `'${MODEL}'`, and `'${CRON}'`.
  - Keep intact: `#Requires -Version 7.0`, `Write-Utf8NoBom`, `Resolve-NormalizedRepoPath` (`ToLowerInvariant()`), `GetUnresolvedProviderPathFromPSPath($TargetDir)`, sibling `sidecars-backups`, JSON re-read validation (`ConvertFrom-Json`), and `-SkipEnableInConfig` / `projectId` preservation & inheritance (`$automations | ForEach-Object { $_.Id }`).
- **PATTERN**: `.agents/automations/antigravity/sync-automations.ps1:1-270`
- **IMPORTS**: N/A (PowerShell 7 script)
- **GOTCHA**: Ensure zero occurrences of `LanguageServerExe`, `LANGUAGE_SERVER_EXE`, `Resolve-LanguageServerExe`, or `ANTIGRAVITY_LANGUAGE_SERVER_EXE` remain in `sync-automations.ps1`, and keep the trailing comma syntax clean in `param(...)` (no dangling comma after `$SkipEnableInConfig`).
- **VALIDATE**: `node -e "const s=require('fs').readFileSync('.agents/automations/antigravity/sync-automations.ps1','utf8'); if(/LanguageServerExe|LANGUAGE_SERVER_EXE/i.test(s)) process.exit(1);"`
- **SATISFIES**: AC #1 (`sync-automations.ps1` cleanup)

### 5. UPDATE `tests/governance/automations-templates.test.ts`

- **IMPLEMENT**:
  - **Test 2 (`L173-223`, Antigravity schedule schema):**
    - Assert `parsed.args.length === 6` (was `7`).
    - Assert `parsed.args.slice(0, 5)` deep-equals `['${CRON}', 'agentapi', 'new-conversation', '--model=${MODEL}', '--']` (was `slice(0, 6)` with `'${LANGUAGE_SERVER_EXE}'`).
    - Assert `typeof parsed.args[5] === 'string' && parsed.args[5].trim().length > 0` (was `args[6]`).
    - Assert raw template text does not include `${LANGUAGE_SERVER_EXE}`.
  - **Test 4 (`L265-325`, Sidecar 1):** Shift `template.args?.[6]` → `template.args?.[5]`. Keep all safety, 2-tier verification, dirty-tree, offline mocking, commit-body, and scoped grant checks intact.
  - **Test 5 (`L327-418`, Sidecar 2):**
    - Shift `template.args?.[6]` → `template.args?.[5]`.
    - Remove duplicated 9-heading assertions from Sidecar 2's prompt test: delete `for (const heading of STANDARD_PR_HEADINGS)` loop (`L362-367`), delete `'## Context (AI Layer & Docs)'` & `'## AI Assistance Disclosure'` from `requiredPromptTokens` (`L351-352`), and remove overly brittle subagent prose tokens (`'TypeName: "self"'`, `'Model: "inherit"'`, `'Workspace: "inherit"'`, `'Phase K Implementation Agent'`) if trimming PR `#56` subagent prose checks (or keep only high-signal behavioral tokens).
    - Add `'.github/PULL_REQUEST_TEMPLATE.md'` and `'Closes #<NUMBER>'` to Sidecar 2's `requiredPromptTokens` to enforce Pointer-to-SSOT.
    - Keep all Draft-PR, `45s`, `toolSummary`, failure cleanup (`.gh-fail-body.md`), `sync-automations.ps1`, `### After Merge`, `dirty`, `.gh-commit-body.md`, `Context:`, `/do not run piv-review-changes/i`, regex grant, and `forbiddenExactGrants` checks intact.
  - **Test 6 (`L420-570`, Sidecar 3):**
    - Shift `template.args?.[6]` → `template.args?.[5]`.
    - Add `'docs/REPO_AND_HOSTING_CONFIG.md'` to Sidecar 3's `requiredPromptTokens` to enforce Pointer-to-SSOT for required checks.
    - Keep all Draft-PR gate, idempotency marker, Crash Guard, diff hygiene, forbidden command regexes, and `forbiddenGrantSubstrings` / `forbiddenExactGrants` / scoped grant checks intact.
  - **Tests 7 & 8 (`L572-810`, global grant safety & dual-regex matrices):** Keep 100% intact.
  - **Test 9 (`L812-851`, `sync-automations.ps1` contract):**
    - Remove `'$LanguageServerExe'` and `'ANTIGRAVITY_LANGUAGE_SERVER_EXE'` from `requiredTokens`.
    - Remove the `return 'agentapi'` and `throw ... ANTIGRAVITY_LANGUAGE_SERVER_EXE` regex checks (`L842-850`).
    - Add explicit negative assertions verifying `sync-automations.ps1` contains none of `Resolve-LanguageServerExe`, `$LanguageServerExe`, `ANTIGRAVITY_LANGUAGE_SERVER_EXE`, or `LANGUAGE_SERVER_EXE`, and asserts `'\$\{(REPO_PATH|MODEL|CRON)\}'` (or `${REPO_PATH}`, `${MODEL}`, `${CRON}` placeholder coverage).
    - Keep all remaining `requiredTokens` (`#Requires -Version 7.0`, `$TargetDir`, `$ConfigPath`, `$RepoPath`, `$Sidecar1Model`, `$Sidecar2Model`, `$Sidecar3Model`, `$CronZone`, `$SkipEnableInConfig`, `ToLowerInvariant()`, `GetUnresolvedProviderPathFromPSPath($TargetDir)`, `ConvertFrom-Json`, `sidecars-backups`, `projectId`, `$automations | ForEach-Object { $_.Id }`).
  - **Test 10 (`L853-896`, `.github/PULL_REQUEST_TEMPLATE.md`):** Keep 100% intact (still uses `STANDARD_PR_HEADINGS` + `## Context (AI Layer & Docs)` + `Context:` + `## AI Assistance Disclosure` + zero `- [ ]`).
  - **Test 11 (`L898-948`, shared preamble):**
    - Shift `args?.[6]` → `args?.[5]`.
    - Replace the overly rigid PR `#56` prose & enum assertions (`Orchestrator-First & Context Hygiene:`, `Subagent Routing & Bounded Handoffs:`, `TypeName: "research"`, `Model: "flash"`, `TypeName: "self"`, `Model: "inherit"`, `never inspect external logs or invent a model ID`, and the 3 hardcoded role-specific prose lines at `L931-947`) with lightweight, high-signal checks across all 3 templates:
      - `args[5]` includes `'Preamble & Operating Rules:'`
      - `args[5]` includes `'Output Style:'`
      - `args[5]` includes `'CRITICAL COMMAND-LINE SAFETY RULE:'`
      - template does not regress to legacy `'${LANGUAGE_SERVER_EXE}'`
- **PATTERN**: `tests/governance/automations-templates.test.ts:173-949`
- **IMPORTS**: Keep existing `node:test`, `node:assert/strict`, `node:fs`, `node:path` imports; zero external network or shell calls.
- **GOTCHA**: Do not remove `STANDARD_PR_HEADINGS` constant (`L33-41`) because Test 10 (`L856`) still uses it to validate `.github/PULL_REQUEST_TEMPLATE.md`. Run full Phase 1 validation right after Task 5.
- **VALIDATE**: `npx tsc --noEmit --incremental false` && `npm run lint` && `npm test` (run as separate standalone commands!)
- **SATISFIES**: AC #6 (`automations-templates.test.ts` Antigravity `2.41.1` schema + simplified high-signal checks + preserved safety invariants)

### 6. UPDATE `docs/REPO_AND_HOSTING_CONFIG.md`

- **IMPLEMENT**:
  - In Section 2 (`## 2. Branch Ruleset (Protect main)`, `L33`), update `Required Status Checks` from `5` to `6`:
    `| **Required Status Checks (\`6\`)** | Enforced | \`lint\` (\`.github/workflows/ci.yml\`), \`typecheck\` (\`.github/workflows/ci.yml\`), \`test\` (\`.github/workflows/ci.yml\`), \`build\` (\`.github/workflows/ci.yml\`), \`Analyze (javascript-typescript)\` (\`.github/workflows/codeql.yml\`), \`PR Hygiene\` (\`.github/workflows/pr-hygiene.yml\`) |`
  - In Section 2 (`L39`, `release-please` `GITHUB_TOKEN` Behavior), include `pr-hygiene.yml` alongside `ci.yml, codeql.yml` for consistency.
  - In Section 5 (`## 5. Active Workflows Inventory`, `L81`), update the `.github/workflows/pr-hygiene.yml` row's `Required on main?` column from `No (informational)` to `Yes (\`1\` check)` (matching the `Yes (\`4\` checks)` / `Yes (\`1\` check)` formatting of `ci.yml` and `codeql.yml` on `L76-77`).
- **PATTERN**: `docs/REPO_AND_HOSTING_CONFIG.md:26-40`, `L70-82`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep `docs/REPO_AND_HOSTING_CONFIG.md` zero-secrets compliant (no secret values, no personal OS paths) and preserve exact heading `## 2. Branch Ruleset (Protect main)` and `## 5. Active Workflows Inventory` used by `tests/workflows/pr-hygiene-workflow.test.ts` and Sidecar 3.
- **VALIDATE**: Verify `docs/REPO_AND_HOSTING_CONFIG.md` mentions `Required Status Checks (\`6\`)`, `PR Hygiene`, and `Yes (\`1\` check)` on the `pr-hygiene.yml` row.
- **SATISFIES**: AC #2 (sync live `Protect main` required checks in `docs/REPO_AND_HOSTING_CONFIG.md`)

### 7. UPDATE `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md`

- **IMPLEMENT**:
  - In Task `5.4` (`L218`), update the up-to-date required checks list to include `PR Hygiene` (6 required checks: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`, `PR Hygiene`) and note `Protect main` Ruleset `28117663` enforcement.
  - In `## Iteration Log` (`L257-268`), append a new row recording Issue `#76` (`5.4` — `PR Hygiene` promoted to 6th required status check on `Protect main`, plus Antigravity `2.41.1` automation templates, flexible preamble, and SSOT prompts sync).
- **PATTERN**: `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md:217-223`, `L262-268`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Do not alter earlier Iteration Log rows or historical ADR references.
- **VALIDATE**: Verify Task `5.4` and Iteration Log mention `PR Hygiene` required on `Protect main`.
- **SATISFIES**: AC #2 (`docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` Task `5.4` & Iteration Log)

### 8. UPDATE `.agents/automations/README.md` AND `docs/agents/security.md`

- **IMPLEMENT**:
  - In `.agents/automations/README.md`:
    - Update `## Template Placeholders & Sanitization Policy` (`L40-48`) from "four placeholders" to "three placeholders", removing the `${LANGUAGE_SERVER_EXE}` row (`L45`), leaving `${REPO_PATH}`, `${MODEL}`, and `${CRON}`.
    - Add a concise bullet/note documenting the Antigravity `2.41.1` 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`) with no `language_server.exe` path so Instructions, Schedule, and Model remain editable in the Antigravity Automations dashboard.
    - Remove the `-LanguageServerExe` row (`L74`) from `### Optional Parameters` (`L69-79`).
  - In `docs/agents/security.md`:
    - Update `L49` placeholder list from ``(`${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${CRON}`)`` to ``(`${REPO_PATH}`, `${MODEL}`, `${CRON}`)`` so no stale 4-placeholder reference remains in agent helper docs.
- **PATTERN**: `.agents/automations/README.md:38-80` and `docs/agents/security.md:45-50`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep `.agents/automations/README.md` free of personal OS paths (`DOC_FORBIDDEN_PERSONAL_PATH_PATTERNS` in `automations-templates.test.ts` checks `README.md` strictly!).
- **VALIDATE**: `node -e "const r=require('fs').readFileSync('.agents/automations/README.md','utf8'); const s=require('fs').readFileSync('docs/agents/security.md','utf8'); if(/LANGUAGE_SERVER_EXE|LanguageServerExe/.test(r+s)) process.exit(1);"`
- **SATISFIES**: AC #1 (`.agents/automations/README.md` 3 placeholders & Antigravity `2.41.1` 6-element `args` docs)

### 9. UPDATE `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**:
  - In Section 2 Concurrency table (`L63`, `CI-Aware Gate` row), replace `all 5 required Protect main checks (lint, typecheck, test, build, Analyze (javascript-typescript))` with a pointer to the required `Protect main` status checks defined in `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (currently 6 checks including `PR Hygiene`), while still not waiting on or blindly blocking on informational `smoke`.
  - In Section 4 (`### Shared Preamble & Subagent Delegation Rules`, `L86-90`):
    - Update the shared preamble description to match the flexible `Preamble & Operating Rules` block (subagent decision criteria, model selection by purpose/complexity/task with optional model code name/ID Note or `notAvailable`, and concise plain-sentence `Output Style` with clarifying `References` / `Navigation Steps`).
    - Document the Antigravity `2.41.1` native 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`) and the 3 remaining placeholders (`${REPO_PATH}`, `${MODEL}`, `${CRON}`) — noting that omitting `language_server.exe` keeps Instructions/Schedule/Model editable in the Antigravity Automations UI.
  - In Sidecar 2 Step 6 (`L158`), replace the drifted 7-heading inline list with a Pointer-to-SSOT directing the agent to read `.github/PULL_REQUEST_TEMPLATE.md` and mirror its exact headings/structure into `.gh-pr-body.md`, listing only automation-specific overrides (`Closes #<NUMBER>`, concrete `Context:` bullets when `AGENTS.md`/`docs/`/`.agents/` changed, actual validation commands/pass counts with zero `- [ ]` checkboxes, `sync-automations.ps1` under `### After Merge` when `.agents/automations/` changed, and evidence-first AI disclosure).
  - In Sidecar 3 Step 2 (`L185-186`), replace the hardcoded 5-check list with a Pointer-to-SSOT instructing Sidecar 3 to read the active required `Protect main` checks from `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (so `PR Hygiene` and future required checks like `#17`/`#18` are respected automatically) while still ignoring informational `smoke`.
- **PATTERN**: `docs/AUTOMATION_WORKFLOW.md:55-91`, `L155-161`, `L184-189`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Preserve all tokens asserted by `tests/governance/commit-msg-validator.test.ts:605-618` (`.agents/plans/.gh-commit-body.md`, `git commit -F .agents/plans/.gh-commit-body.md`, `commit -F .gh-commit-body.md`, `scripts/validate-commit-msg.mjs`, `sync-automations.ps1`, `npm run hooks:install`).
- **VALIDATE**: Run `npm test` after Tasks 9–11 (verifies `commit-msg-validator.test.ts` and `pr-hygiene-workflow.test.ts`).
- **SATISFIES**: AC #1 (Antigravity `2.41.1` docs), AC #3 (Shared Preamble docs), AC #4 (Sidecar 2 Step 6 docs), AC #5 (Sidecar 3 Step 2 docs)

### 10. UPDATE `docs/agents/planning.md`

- **IMPLEMENT**:
  - Update `Standardized Evidence-First PR Body Contract` (`L51-58`) so it explicitly points to `.github/PULL_REQUEST_TEMPLATE.md` as the single source of truth for PR body headings and structure, replacing the stale 7-heading list while retaining the concise evidence-first principles (`Closes #<N>`, `Context:` bullets when `AGENTS.md`/`docs/`/`.agents/` change, actual validation commands/counts with zero static `- [ ]` checkboxes, `## Manual Owner Actions` with `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge` whenever `.agents/automations/` changes, and concise AI assistance disclosure).
- **PATTERN**: `docs/agents/planning.md:51-58` and `.github/PULL_REQUEST_TEMPLATE.md:1-51`
- **IMPORTS**: N/A (Markdown)
- **GOTCHA**: Keep all other sections of `docs/agents/planning.md` (`L1-50`) untouched.
- **VALIDATE**: Verify `docs/agents/planning.md` points to `.github/PULL_REQUEST_TEMPLATE.md` as SSOT and no longer repeats the stale 7-heading list.
- **SATISFIES**: AC #4 (`docs/agents/planning.md` Pointer-to-SSOT)

### 11. UPDATE `tests/workflows/pr-hygiene-workflow.test.ts`

- **IMPLEMENT**:
  - Enhance Test 4 (`L220-238`) so in addition to checking `.github/workflows/pr-hygiene.yml` and `PR Hygiene` in Section 5, it also asserts:
    - `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 (`## 2. Branch Ruleset (Protect main)` up to `## 3.`) lists `Required Status Checks (\`6\`)` and `PR Hygiene`.
    - The `.github/workflows/pr-hygiene.yml` line in Section 5 (`## 5. Active Workflows Inventory`) marks `PR Hygiene` as required on `main` (matches `/Yes\b/i` and does NOT contain `No (informational)`).
- **PATTERN**: `tests/workflows/pr-hygiene-workflow.test.ts:220-238`
- **IMPORTS**: Uses existing `node:test`, `node:assert/strict`, `readRepoText` helper.
- **GOTCHA**: Extract the exact `.github/workflows/pr-hygiene.yml` table row in Section 5 before asserting `Yes` / not `No (informational)` so other informational rows (`preview-smoke.yml`, `loc-badge.yml`) do not cause false positives/negatives!
- **VALIDATE**: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build` (as separate standalone commands).
- **SATISFIES**: AC #6 (`pr-hygiene-workflow.test.ts` asserts Section 2 & Section 5 reflect `PR Hygiene` as required on `main`), AC #7 (full 4-gate validation)

---

## TESTING STRATEGY

### Offline Deterministic Mocking Policy

- All unit and contract tests in this repository MUST run 100% deterministically offline with zero network, DNS, TLS, or HTTP calls. Any test touching audit checkers or HTTP code must mock external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`).
- This issue touches only offline governance/workflow tests (`tests/governance/automations-templates.test.ts` and `tests/workflows/pr-hygiene-workflow.test.ts`), which read local repository files via `node:fs` and perform zero network or subprocess calls.

### Unit & Contract Tests

- **`tests/governance/automations-templates.test.ts`:**
  - Validates exact 5 files under `.agents/automations/` and zero stray `sidecar.json` files.
  - Validates all 3 templates parse as valid JSON with `builtin: "schedule"`, `restart_policy: "always"`, exact 6-element `args` (`['${CRON}', 'agentapi', 'new-conversation', '--model=${MODEL}', '--']` + non-empty `args[5]`), zero `${LANGUAGE_SERVER_EXE}`, `workspace_uris` containing `file:///${REPO_PATH}`, and non-empty `access_grants`.
  - Validates strict sanitization hygiene (zero OS paths, zero `projectId`) across templates, `README.md`, and `sync-automations.ps1`.
  - Validates Sidecar 1, 2, 3 high-signal safety & SSOT tokens (`Preamble & Operating Rules:`, `Output Style:`, `CRITICAL COMMAND-LINE SAFETY RULE:`, Sidecar 2 → `.github/PULL_REQUEST_TEMPLATE.md`, Sidecar 3 → `docs/REPO_AND_HOSTING_CONFIG.md`) and least-privilege grant matrices under dual POSIX/Windows regex semantics.
  - Validates `sync-automations.ps1` has zero `LanguageServerExe` / `LANGUAGE_SERVER_EXE` references while preserving PowerShell 7 backup, UTF-8 no-BOM, JSON validation, and `projectId` inheritance contracts.
  - Validates `.github/PULL_REQUEST_TEMPLATE.md` retains all 9 headings, standalone `Context:`, `Offline test mocks:`, `Preview URL:`, and zero `- [ ]` checkboxes.
- **`tests/workflows/pr-hygiene-workflow.test.ts`:**
  - Validates `.github/workflows/pr-hygiene.yml` hardening invariants AND confirms `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 lists 6 required checks including `PR Hygiene` and Section 5's `pr-hygiene.yml` row shows `Yes` (required on `main`).
- **`tests/governance/commit-msg-validator.test.ts` (regression check):**
  - Confirms `docs/AUTOMATION_WORKFLOW.md` still retains all required commit-hygiene handoff tokens.

### Edge Cases Checklist

- Escaped double quotes inside `args[5]` JSON strings do not break `JSON.parse` or inject unintended literal spaces/newlines into `access_grants`.
- `tests/workflows/pr-hygiene-workflow.test.ts` scopes its `Yes` / non-`No (informational)` assertion strictly to the `.github/workflows/pr-hygiene.yml` line in Section 5 (not the whole Section 5 block, which legitimately lists `No (informational)` for `preview-smoke.yml` and `loc-badge.yml`).
- Zero stray `sidecar.json` files exist under `.agents/automations/antigravity/`.
- Zero personal paths (`C:\Users\...`, `/Users/...`, `/home/...`) or `projectId` values appear anywhere in changed files.
- `package.json`, `package-lock.json`, `.release-please-manifest.json`, and `CHANGELOG.md` remain completely unmodified.

---

## VALIDATION COMMANDS

Execute each command as a separate standalone command (never chained with `&&`, `;`, `||`, or pipes):

### Level 1: TypeScript Type Check
```bash
npx tsc --noEmit --incremental false
```

### Level 2: Linting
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

Executed autonomously by the implementing agent (Sidecar 2) inside the isolated worktree using only granted commands:
1. `npx tsc -p worktrees/issue-76-<slug>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`) — zero TypeScript errors.
2. `npm --prefix worktrees/issue-76-<slug> run lint` (`BypassSandbox: false`) — zero ESLint warnings/errors.
3. `npm --prefix worktrees/issue-76-<slug> test` (`BypassSandbox: false`) — all offline unit, governance, and workflow contract tests pass (including updated `automations-templates.test.ts`, `pr-hygiene-workflow.test.ts`, and `commit-msg-validator.test.ts`).
4. `npm --prefix worktrees/issue-76-<slug> run build` (try `BypassSandbox: false` first; if stalled >45s or Windows `.next` `EPERM`, retry with `BypassSandbox: true` using the same `toolSummary`) — production Next.js build succeeds cleanly.
5. Diff hygiene via `git -C worktrees/issue-76-<slug> status -s` and `git -C worktrees/issue-76-<slug> diff --stat` — verify zero stray `sidecar.json`, zero changes to `package.json`/`package-lock.json`/`.release-please-manifest.json`/`CHANGELOG.md`, and zero changes to `access_grants`.

*(Note: Do NOT invoke `pwsh -File .agents/automations/antigravity/sync-automations.ps1` during Sidecar 2 execution — `pwsh` is intentionally excluded from Sidecar 2's `access_grants` and syncing live sidecars is strictly a human post-merge step.)*

### Tier 2: External / Manual Owner Steps

Carry these forward verbatim into the PR's `## Manual Owner Actions` section:

#### Before Merge
- None (review the PR diff carefully — especially that `access_grants` in all 3 `sidecar.template.json` files remain untouched).

#### After Merge
- Run `pwsh -File .agents/automations/antigravity/sync-automations.ps1` from the repository root on `main` to back up existing `~/.gemini/config/sidecars/` configs and render the upgraded Antigravity `2.41.1` 6-element `sidecar.json` files (required because `.agents/automations/` templates and `sync-automations.ps1` changed).
- Open the Antigravity `2.41.1` Automations dashboard and confirm all 3 sidecars (`gh-auto-Issue-Plan-Create-For-Implement`, `gh-auto-Issue-Implement-Plan-Ready`, `gh-auto-PR-Review-And-Fix`) now display as editable Agent Instructions / Schedule / Model rather than read-only raw shell commands.

---

## ACCEPTANCE CRITERIA

- [ ] All 3 `sidecar.template.json` files use the Antigravity `2.41.1` exact 6-element `args` shape (`["${CRON}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`) with `"${LANGUAGE_SERVER_EXE}"` removed and `agent_permissions` preserved verbatim.
- [ ] `.agents/automations/antigravity/sync-automations.ps1` removes `Resolve-LanguageServerExe`, `-LanguageServerExe`, `ANTIGRAVITY_LANGUAGE_SERVER_EXE`, and `${LANGUAGE_SERVER_EXE}` while preserving backups, UTF-8 no-BOM, JSON validation, and `-SkipEnableInConfig` / `projectId` handling.
- [ ] `.agents/automations/README.md`, `docs/AUTOMATION_WORKFLOW.md`, and `docs/agents/security.md` document the 3 remaining placeholders (`${REPO_PATH}`, `${MODEL}`, `${CRON}`) and Antigravity `2.41.1` 6-element `args` shape.
- [ ] `docs/REPO_AND_HOSTING_CONFIG.md` (Sections 2 & 5) and `docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md` (Task `5.4` & Iteration Log) reflect `PR Hygiene` as the 6th required status check on `Protect main`.
- [ ] All 3 sidecar templates and `docs/AUTOMATION_WORKFLOW.md` Section 4 adopt the exact flexible `Preamble & Operating Rules` block while preserving opening role lines, concurrency guards, `CRITICAL COMMAND-LINE SAFETY RULE` bullets, and step-execution bullets.
- [ ] Sidecar 2 Step 6, `docs/AUTOMATION_WORKFLOW.md`, and `docs/agents/planning.md` point to `.github/PULL_REQUEST_TEMPLATE.md` as SSOT.
- [ ] Sidecar 3 Step 2 and `docs/AUTOMATION_WORKFLOW.md` point to `docs/REPO_AND_HOSTING_CONFIG.md` Section 2 as SSOT for required `Protect main` checks while still ignoring informational `smoke`.
- [ ] `tests/governance/automations-templates.test.ts` asserts the 6-element `args` (`args[5]`) schema and cleaned `sync-automations.ps1`, drops brittle PR `#56` prose/9-heading prompt checks in favor of lightweight high-signal checks, and preserves all structural, sanitization, dual-regex grant safety, and `.github/PULL_REQUEST_TEMPLATE.md` contract checks.
- [ ] `tests/workflows/pr-hygiene-workflow.test.ts` asserts `docs/REPO_AND_HOSTING_CONFIG.md` Sections 2 & 5 reflect `PR Hygiene` as required on `main`.
- [ ] `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` all pass offline with zero regressions.
- [ ] PR `## Manual Owner Actions` -> `### After Merge` includes `pwsh -File .agents/automations/antigravity/sync-automations.ps1`.

---

## COMPLETION CHECKLIST

- [ ] Phase 1 tasks (1–5) completed and verified with `tsc`, `lint`, and `test`.
- [ ] Phase 2 tasks (6–11) completed and verified with `tsc`, `lint`, `test`, and `build`.
- [ ] Zero personal OS paths, `projectId`, or stray `sidecar.json` files in the diff.
- [ ] Zero modifications to `access_grants`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- [ ] Commit message written to `.gh-commit-body.md` includes standalone `Context:` + `- ...` bullets (required because `docs/` and `.agents/` change) and omits `(#76)`.
- [ ] Draft PR body mirrors `.github/PULL_REQUEST_TEMPLATE.md`, includes `Closes #76`, concrete `Context:` bullets, evidence-first validation results, and `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge`.

---

## OPEN QUESTIONS / ASSUMPTIONS

- **All primary requirements settled by Issue `#76`:** Issue `#76` specifies the exact 6-element `args` shape, verbatim flexible preamble wording, SSOT targets, required checks list, and test simplification rules; no blocking open questions exist.
- **Assumed — `docs/agents/security.md:49` placeholder sync:** Codebase research found one additional live reference to `${LANGUAGE_SERVER_EXE}` in `docs/agents/security.md:49` (outside Issue `#76`'s initial file list). Included in Task 8 as a 1-line surgical consistency fix so agent helper docs never contradict `.agents/automations/README.md` or `sync-automations.ps1`.
- **Assumed — `docs/AUTOMATION_WORKFLOW.md:63` Concurrency Table alignment:** Section 2's `CI-Aware Gate` row also hardcoded "all 5 required Protect main checks". Included in Task 9 alongside Section 4 Sidecar 3 Step 2 so the document stays internally consistent.
- **Assumed — Historical plans and ADRs stay immutable:** References to `${LANGUAGE_SERVER_EXE}` in `.agents/plans/issue-45-*.md` and `.agents/plans/issue-48-*.md`, and the 5-check snapshot in `docs/decisions/002-public-repository-readiness-and-governance.md:90`, are historical records and are intentionally left untouched.

---

## NOTES (open canvas)

- **Why Phase 1 bundles templates + `sync-automations.ps1` + `automations-templates.test.ts`:** Sidecar 2 runs `npm test` after every phase. Splitting template/script edits from `automations-templates.test.ts` would cause an expected failure at the end of Phase 1 because `automations-templates.test.ts` currently asserts `parsed.args.length === 7`, `args[6]`, and `$LanguageServerExe`. Keeping them together in Phase 1 guarantees green phase gates.
- **Why Sidecar 2's `access_grants` must NOT be touched:** Every existing grant in all 3 templates already passes the dual POSIX/Windows regex hygiene matrix (`tests/governance/automations-templates.test.ts:572-810`). Leaving `agent_permissions` byte-for-byte identical minimizes human review overhead for the air-gapped post-merge sync.
- **Suggested PR branch & commit type:** Branch `feat/issue-76-antigravity-2-41-1-automations-ssot-and-pr-hygiene-sync` (required by Sidecar 2's `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+` push/PR regex grant), commit & PR title `chore(automations): upgrade to Antigravity 2.41.1 format and SSOT prompts` (within 10–72 chars, no `(#76)`).

---

## AMENDMENTS

*(Empty at creation — append dated entries only if the plan changes during or after execution.)*

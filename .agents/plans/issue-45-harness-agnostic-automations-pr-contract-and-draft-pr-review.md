# Feature: Harness-Agnostic Automations in `.agents/automations/`, Standardized PR Contract, and Draft-PR Review Spec (Issue #45)

The following plan is complete and self-contained for one-pass execution. Before implementing, validate every referenced file path and line range in the active worktree.

Pay special attention to:
- **Zero runtime application edits:** Do **not** modify `src/app/**`, `src/components/**`, `src/lib/*.ts` (non-test), `src/data/**`, `.github/workflows/*.yml`, `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Zero personal data or live config edits:** Never commit personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`), local workspace paths, `projectId`, or live `~/.gemini/config/*` files. Never execute `sync-automations.ps1` against the live `~/.gemini/config/` directory during autonomous execution (dry-run only against a temporary directory, and list the live sync command under `## Manual Owner Actions` -> `After Merge`).
- **Scope boundary with `#48`:** Do **not** add `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`, or `git commit -F` sidecar refactors — those are queued immediately after `#45` in `#48`.
- **Pre-1.0 Versioning & Commit Format:** Use a `chore:` or `docs:` Conventional Commit (no Pre-1.0 version bump; forbid `!` and `BREAKING CHANGE:`) with a `Context:` footer per `.agents/commands/commit.md`. Never create labels (`gh label create` is forbidden).

---

## Feature Description

Establish `.agents/automations/` as the **harness-agnostic Git source of truth** for local autonomous workflow templates (starting with `.agents/automations/antigravity/` and a parameterized PowerShell 7 sync script with a human air-gap), standardize the repository's **evidence-first PR Body Contract** and **2-tier plan verification rule**, add offline contract tests validating template hygiene and least-privilege `access_grants`, and specify the **3rd scheduled automation (`pr-review-and-fix`)** operating via a **Draft PR -> Ready** handoff using `piv-review-pr` + `piv-fix-review-findings`.

---

## User Story

As a solo maintainer running unattended coding automations on `eshop-trust-checker`
I want version-controlled, sanitized automation templates, a human-air-gapped local sync script, an evidence-first PR contract, and an automated Draft-PR review-and-fix specification
So that automation definitions never drift or self-escalate permissions, PRs arrive pre-reviewed with concrete verification evidence, and local configuration remains reproducible without leaking machine-specific paths or IDs.

---

## Problem Statement

1. **Unversioned, machine-coupled automation configs:** Live Antigravity sidecar configs reside exclusively under `~/.gemini/config/sidecars/` with hardcoded OS usernames, workspace paths, and `projectId`, causing drift between live schedules (`:10`, `:30`) and `docs/AUTOMATION_WORKFLOW.md` (which still documents `*/15` and `*/25`) and preventing clean PR review of prompt or permission changes.
2. **Permission self-escalation risk:** Without an explicit Git-template + human air-gap rule in `AGENTS.md` and `docs/agents/security.md`, an autonomous session could attempt to modify its own live `access_grants` in `~/.gemini/config/`.
3. **Noisy/unstructured PRs and unreviewed Draft handoffs:** `.github/PULL_REQUEST_TEMPLATE.md` currently uses static `- [ ]` validation checkboxes and omits conditional `Reviewer Focus (Critical / High)` and `Manual Owner Actions` (`Before Merge` / `After Merge`) sections. Sidecar 2 opens ready PRs immediately without an independent automated review pass.
4. **Missing 3rd sidecar contract & guardrails:** Running `piv-review-pr` and `piv-fix-review-findings` unattended out of the box fails on this repo because those skills default to `gh pr checkout` (breaks worktree isolation), write to `.claude/code-reviews/` (not gitignored), call `gh pr review --approve/--request-changes` (returns HTTP 422 on self-authored PRs), pause interactively on triage, and defer via `gh issue create`.

---

## Solution Statement

1. Create `.agents/automations/README.md` defining the extensible `.agents/automations/<harness>/` layout (`antigravity/` now; `claude/`, `codex/` later without renaming) and the human air-gap sync workflow.
2. Create three sanitized Antigravity templates under `.agents/automations/antigravity/<sidecar-id>/sidecar.template.json` parameterized exclusively with `${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, and `${CRON}`:
   - `github-issue-implementation-plan-generator` (`:10` Planner — adds 2-tier verification split)
   - `plan-ready-issue-implementer` (`:30` Implementer — opens Draft PR with standardized PR body, `--draft` + `(?:feat|fix)/issue-` regex grants, no `piv-review-changes`)
   - `pr-review-and-fix` (`:50` Reviewer & Fixer — independent model, Target-PR & CI-aware gates, isolated `worktrees/review-pr-<PR>`, `.gh-review-body.md`, 3-tier severity merge bar, max 1 fix pass + diff hygiene + 4 validations, `gh pr comment` with `<!-- sidecar-review-v1: ... -->` + `gh pr ready`, fail-closed Draft + `automation-failed`, strict least-privilege `access_grants`).
3. Create `.agents/automations/antigravity/sync-automations.ps1` (PowerShell 7) to back up existing live configs into a sibling backup directory, render placeholders safely via JSON object traversal (guaranteeing valid JSON escaping for Windows paths), enable all 3 sidecars in `config.json` while preserving/inheriting local `projectId`, and validate every written JSON file via `ConvertFrom-Json`.
4. Update `AGENTS.md`, `docs/agents/security.md`, `docs/agents/planning.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and `docs/AUTOMATION_WORKFLOW.md` to codify the air-gap boundary, PR Body Contract, 2-tier plan rule, and 3-sidecar Draft-PR -> Ready lifecycle.
5. Add offline contract tests in `src/lib/__tests__/automations-templates.test.ts` validating JSON integrity, sanitization (zero personal paths/`projectId`), placeholder completeness, Sidecar 1–3 prompt invariants, Sidecar 3 forbidden-grant exclusions, sync script contract, and PR template alignment.

---

## Out of Scope / Non-Goals

- **Not included (`#48` scope boundary):** Adding `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`, or refactoring sidecars to use `git commit -F` — deferred strictly to Issue `#48` (`Depends on #45`).
- **Not included:** Adding templates for other harnesses (`claude/`, `codex/`, etc.) — only establish the `.agents/automations/<harness>/` structure now.
- **Not included:** Creating a GitHub Actions cloud AI review workflow or modifying `.github/workflows/*.yml`.
- **Not included:** Migrating tests from `src/lib/__tests__/` to `tests/` (deferred to Issue `#43`).
- **Not changing:** Any runtime application code (`src/app/**`, `src/components/**`, `src/lib/*.ts` non-test, `src/data/**`), `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
- **Not executed by automation:** Running `sync-automations.ps1` against the user's live `~/.gemini/config/` (strictly a post-merge human step).

---

## Feature Metadata

- **Feature Type**: Chore / Governance / Documentation / Offline Contract Tests
- **Estimated Complexity**: Medium
- **Primary Systems Affected**: `.agents/automations/`, `AGENTS.md`, `docs/agents/planning.md`, `docs/agents/security.md`, `docs/AUTOMATION_WORKFLOW.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `src/lib/__tests__/automations-templates.test.ts`
- **Dependencies**: None (Zero new npm packages; Issue `#44` already merged; coordinates with `#16` and `#48`)

---

## Related Work

- **Implements**: [GitHub Issue #45](https://github.com/tommardev/eshop-trust-checker/issues/45)
- **Back-references**:
  - `.agents/plans/issue-44-repo-hosting-config-inventory-and-doc-drifts.md` — Established `docs/REPO_AND_HOSTING_CONFIG.md` (5 required `Protect main` checks: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`) and the 2-tier verification split in plan files.
  - `.agents/plans/issue-31-public-repository-readiness-and-governance.md` — Established `src/lib/__tests__/governance.test.ts` offline repo-file contract test pattern.
  - `docs/decisions/001-autonomous-queue-opt-in-gate.md` — Autonomous queue selection precedence.
- **Forward-references**:
  - Issue `#48` (`Depends on #45`) — Will add `.githooks/commit-msg`, `scripts/validate-commit-msg.mjs`, and `git commit -F` sidecar updates on top of the templates bootstrapped here.
  - Issue `#16` — Coordinates `.github/PULL_REQUEST_TEMPLATE.md` and ensures future `pr-hygiene.yml` runs on Draft PRs or `ready_for_review`.
  - Issue `#17` — Ensures future `security.yml` runs on Draft PRs or `ready_for_review`.
  - Issue `#43` — Will later relocate repo-level tests (`src/lib/__tests__/automations-templates.test.ts`) into `tests/`.

---

## CONTEXT REFERENCES

### Relevant Codebase Files (IMPORTANT: READ THESE FILES BEFORE IMPLEMENTING!)

- `AGENTS.md` (lines 41–69, 80–99) — `## Layout` tree where `.agents/automations/` belongs and `## Boundaries -> Never` where air-gap & sanitization prohibitions belong.
- `docs/agents/planning.md` (lines 1–47) — `## Plans, Branches & PRs` (lines 42–47) where the 2-tier plan verification rule and standardized PR Body Contract plug in.
- `docs/agents/security.md` (lines 1–43) — End of file (after line 43) where `## Local Automation Configs & Human Air-Gap` plugs in.
- `docs/AUTOMATION_WORKFLOW.md` (lines 1–165) — Full current 2-sidecar workflow spec, Mermaid diagram (lines 16–29), Guard table (lines 44–49), Sidecar 1 & 2 specs (lines 69–134), and Operations section (lines 137–165).
- `docs/REPO_AND_HOSTING_CONFIG.md` (lines 26–39, 70–79) — Live `Protect main` ruleset (5 required checks: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`) and active workflows.
- `.github/PULL_REQUEST_TEMPLATE.md` (lines 1–23) — Existing PR template with static `- [ ]` validation checkboxes to update to the evidence-first PR Body Contract.
- `.gitignore` (lines 31–36) — Confirms `worktrees/` (line 35) and `.gh-*-body.md` (line 36) are gitignored, whereas `.claude/code-reviews/` is **not** gitignored.
- `.agents/commands/commit.md` (lines 33–92) — Conventional Commit Pre-1.0 rules and `Context:` footer requirements.
- `src/lib/__tests__/governance.test.ts` (lines 1–46) — Canonical offline repo-contract test structure (`node:test`, `node:assert/strict`, `REPO_ROOT`, `resolveRepoPath`, `readRepoText`, `readRepoJson`).
- `.agents/skills/piv-create-pr/SKILL.md`, `.agents/skills/piv-review-pr/SKILL.md`, `.agents/skills/piv-fix-review-findings/SKILL.md` — Reference skill behaviors that Sidecar 2 and Sidecar 3 explicitly override for unattended safety (no `gh pr checkout`, no `.claude/code-reviews/`, no `gh pr review --approve/--request-changes`, no `gh issue create`, no interactive prompts).
- `package.json` (lines 12–21) — Confirms Node `>=22.18.0`, `lint` (`eslint --ext .ts,.tsx src`), and `test` (`node --test "src/**/*.test.ts" "src/**/*.spec.ts"`).

### New Files to Create

- `.agents/automations/README.md` — Harness-agnostic layout overview, placeholder table, and human air-gap sync workflow.
- `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` — Sanitized Sidecar 1 (`:10` Planner) template.
- `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` — Sanitized Sidecar 2 (`:30` Implementer) template.
- `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` — Sanitized Sidecar 3 (`:50` Reviewer & Fixer) template.
- `.agents/automations/antigravity/sync-automations.ps1` — PowerShell 7 local sync script with backup, JSON-safe placeholder rendering, `config.json` merge preserving `projectId`, and JSON validation.
- `src/lib/__tests__/automations-templates.test.ts` — 100% offline contract test suite validating templates, sanitization, Sidecar 3 least-privilege grants, sync script contract, and PR template alignment.

### Relevant Documentation (Official References)

- [Antigravity Sidecars Documentation](https://antigravity.google/docs/sidecars.md)
  - Specific sections: `Config schema (sidecar.json)`, `User configuration (config.json)`, `schedule builtin`, `Automations`, `agentapi` (`new-conversation` requires `projectId` in `config.json`).
  - Why: Authoritative schema for `sidecar.json` (`builtin`, `restart_policy`, `args`, `display_name`, `description`, `agent_permissions`) and `config.json` (`sidecars.<id>.enabled`, `sidecars.<id>.projectId`).
- [Antigravity Agent Permissions Documentation](https://antigravity.google/docs/permissions.md)
  - Specific sections: `Supported actions and matching rules` (`command(regex:...)` evaluates each whitespace-separated token as an anchored regex `^(?:pattern)$` in prefix-matching mode; `Deny > Ask > Allow`), `When commands require an exact match` (why backticks, `$`, `$(...)`, `{...}`, `<(...)` break prefix matching).
  - Why: Required to craft valid, least-privilege regex `access_grants` in Sidecar 2 and Sidecar 3 without bare `git push` or bare `git -C`.

### Patterns to Follow

**Antigravity `sidecar.template.json` Structure:**
```json
{
  "builtin": "schedule",
  "restart_policy": "always",
  "args": [
    "${CRON}",
    "${LANGUAGE_SERVER_EXE}",
    "agentapi",
    "new-conversation",
    "--model=${MODEL}",
    "--",
    "<self-contained prompt referencing ${REPO_PATH}>"
  ],
  "description": "<concise schedule and purpose>",
  "display_name": "<gh-auto-...>",
  "agent_permissions": {
    "workspace_uris": [
      "file:///${REPO_PATH}"
    ],
    "access_grants": [
      "read_file(${REPO_PATH})"
    ]
  }
}
```

**Antigravity `config.json` Sidecar Entry Shape (from official docs):**
```json
{
  "sidecars": {
    "github-issue-implementation-plan-generator": {
      "enabled": true,
      "projectId": "<local-only-preserved-id>"
    },
    "plan-ready-issue-implementer": {
      "enabled": true,
      "projectId": "<local-only-preserved-id>"
    },
    "pr-review-and-fix": {
      "enabled": true,
      "projectId": "<inherited-from-existing-local-sidecar>"
    }
  }
}
```

**Offline Contract Test Pattern (mirror `src/lib/__tests__/governance.test.ts:1-45`):**
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
```

**Safe Placeholder Rendering in PowerShell 7 (`sync-automations.ps1`):**
- Never do raw string `.Replace()` directly on JSON text with unescaped Windows paths (`C:\...`), because single backslashes break JSON syntax.
- Instead: parse `sidecar.template.json` via `ConvertFrom-Json`, recursively replace placeholder tokens (`${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${CRON}`) in every string leaf of objects and arrays, assert zero unexpanded `${...}` tokens remain, serialize via `ConvertTo-Json -Depth 10`, write UTF-8 without BOM (`[System.Text.UTF8Encoding]::new($false)`), and re-read + validate via `ConvertFrom-Json`.
- Always store backups **outside** `$TargetDir` (in a sibling folder `Join-Path (Split-Path $TargetDir -Parent) "sidecars-backups/$timestamp"`) so Antigravity's `~/.gemini/config/sidecars/` discovery scanner never discovers backed-up `sidecar.json` files.

---

## IMPLEMENTATION PLAN

### Phase 1: Harness-Agnostic Automation Templates & Sync Script

Create the `.agents/automations/` directory, README, all three sanitized Antigravity `sidecar.template.json` files, and the parameterized PowerShell 7 `sync-automations.ps1` script.

**Tasks:**
- Create `.agents/automations/README.md` documenting harness layout and human air-gap workflow.
- Create `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` (Sidecar 1, `:10`).
- Create `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` (Sidecar 2, `:30`).
- Create `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` (Sidecar 3, `:50`).
- Create `.agents/automations/antigravity/sync-automations.ps1` (PowerShell 7 sync script).

### Phase 2: Agent Rules, Guardrails & PR Template Alignment

**Depends on:** Phase 1 (references `.agents/automations/antigravity/sync-automations.ps1` and template paths)

Update repository rules, security boundaries, planning rules, and GitHub PR template to codify the Git-template + human air-gap policy, 2-tier plan verification rule, and evidence-first PR Body Contract.

**Tasks:**
- Update `AGENTS.md` (`## Layout` and `## Boundaries -> Never`).
- Update `docs/agents/security.md` (add `## Local Automation Configs & Human Air-Gap`).
- Update `docs/agents/planning.md` (add 2-tier plan rule and PR Body Contract).
- Update `.github/PULL_REQUEST_TEMPLATE.md` to align with the evidence-first PR Body Contract.

### Phase 3: Autonomous Workflow Specification (`docs/AUTOMATION_WORKFLOW.md`)

**Depends on:** Phase 1 & Phase 2 (documents exact template paths, Sidecar 1–3 contracts, PR contract, and air-gap policy)

Bring `docs/AUTOMATION_WORKFLOW.md` into full parity with the 3-sidecar Draft-PR -> Ready lifecycle, `:10`/`:30`/`:50` schedules, Mermaid state machine, guard tables, Git source-of-truth workflow, and Sidecar 3 review/fix/fail-closed rules.

**Tasks:**
- Update `docs/AUTOMATION_WORKFLOW.md` across Sections 1–5 (schedules, Mermaid diagram, guard matrix, Git source-of-truth & air-gap rule, Sidecar 1/2 updates, full Sidecar 3 spec, Draft-PR CI compatibility note for `#16`/`#17`, operations & recovery).

### Phase 4: Offline Contract Tests & Full Verification

**Depends on:** Phases 1–3 (verifies all templates, sync script, and PR template)

Add the 100% offline `node:test` contract suite in `src/lib/__tests__/automations-templates.test.ts` and run full repo validation plus an isolated temp-dir dry-run check of `sync-automations.ps1`.

**Tasks:**
- Create `src/lib/__tests__/automations-templates.test.ts`.
- Run `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`, and offline local probes.

---

## STEP-BY-STEP TASKS

IMPORTANT: Execute every task in order, top to bottom. Each task is atomic and independently verifiable.

### 1. CREATE `.agents/automations/README.md`

- **IMPLEMENT**: Create `.agents/automations/README.md` containing:
  1. **Purpose & Harness-Agnostic Layout:** Document `.agents/automations/<harness>/` structure:
     - `.agents/automations/antigravity/` (active: Antigravity scheduled sidecar templates + `sync-automations.ps1`)
     - Extensible without renaming for future harnesses (e.g., `.agents/automations/claude/`, `.agents/automations/codex/`).
  2. **Inventory Table of Antigravity Automations:**
     - `github-issue-implementation-plan-generator` (`:10`, Planner, default model `gemini-4-neon-high`)
     - `plan-ready-issue-implementer` (`:30`, Implementer, default model `gemini-4-neon-medium`)
     - `pr-review-and-fix` (`:50`, Reviewer & Fixer, independent default model `gemini-4-neon-high`, configurable via `-Sidecar3Model`)
  3. **Template Placeholders Table:** `${REPO_PATH}` (forward-slash repo root), `${LANGUAGE_SERVER_EXE}` (local Antigravity executable path), `${MODEL}` (model ID), `${CRON}` (`CRON_TZ=<IANA> <5-field cron>`). State explicitly that zero personal OS usernames (`C:\Users\...`, `/Users/...`, `/home/...`), hardcoded workspace paths, or `projectId` values are permitted in Git.
  4. **Human Air-Gap Sync Workflow:**
     - Explain why autonomous agents edit only templates in `.agents/automations/` via PRs and NEVER touch `~/.gemini/config/` directly (prevents permission self-escalation).
     - Show the exact post-merge human command:
       `pwsh -File .agents/automations/antigravity/sync-automations.ps1`
     - Document optional flags (`-TargetDir`, `-ConfigPath`, `-RepoPath`, `-LanguageServerExe`, `-Sidecar3Model`, `-SkipEnableInConfig`) and explain timestamped sibling backups (`~/.gemini/config/sidecars-backups/<timestamp>/`).
     - State the PR rule: any PR modifying `.agents/automations/**` MUST list running `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `## Manual Owner Actions` -> `After Merge`.
- **PATTERN**: Follow concise Markdown structure of `docs/agents/planning.md` and `docs/AUTOMATION_WORKFLOW.md`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Do **not** include any real local username or hardcoded workspace path in examples; use `<username>` or `<repo-root>` placeholders only.
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('.agents/automations/README.md','utf8'); if(!s.includes('sync-automations.ps1')||!s.includes('antigravity/')||!s.includes('After Merge')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #1

### 2. CREATE `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`

- **IMPLEMENT**: Create the sanitized Sidecar 1 (`:10` Planner) template JSON with:
  - `"builtin": "schedule"`, `"restart_policy": "always"`, `"display_name": "gh-auto-Issue-Plan-Create-For-Implement"`.
  - `"description"`: `"Every 10th minute of the hour (Europe/Vilnius), checks pre-flight guards, claims the next unplanned GitHub issue with planning-in-progress, writes a one-pass implementation plan with 2-tier verification to .agents/plans/, commits and pushes to main, and swaps to plan-ready."`
  - `"args"`: `["${CRON}", "${LANGUAGE_SERVER_EXE}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`.
  - Prompt requirements (using `${REPO_PATH}` everywhere a workspace path appears — zero hardcoded paths):
    - Subagent usage, concision, runtime model ID note, stop-if-already-running instruction, CRITICAL COMMAND-LINE SAFETY RULE (no chaining, no `git -C` with `BypassSandbox: true`, no backticks/`$`/`$(...)`/`{...}`/`<(...)`/multi-line strings in command arguments).
    - Step (1) Pre-flight Guards (`BypassSandbox: true`, single commands, NO `--search`): Core 1a (`gh pr list --state open --json number,title,url --limit 10`), Core 1b & Core 2 (`gh issue list --state open --limit 100 --json number,title,labels,createdAt,body,comments,url`; block on `automation-failed`, `in-progress`, `planning-in-progress`, `implemented`, or `plan-ready`).
    - Step (2) Ensure `main` & Select Next Unplanned Issue: strict tier order (`priority`+`ready-for-plan` > `priority` > `ready-for-plan` > any remaining; lowest issue number / earliest `createdAt`), `git symbolic-ref --short HEAD` + `git status -s` + `git checkout main`, `git ls-files .agents/plans` duplicate check (if `.agents/plans/issue-<number>-*.md` exists, swap to `plan-ready` and exit).
    - Step (3) Claim Issue Early: `gh issue edit <number> --add-label "planning-in-progress"` (`BypassSandbox: true`, NEVER `gh label create`).
    - Step (4) Sync Main & Generate Plan: `git pull --ff-only` (`BypassSandbox: true`), read `${REPO_PATH}/.agents/skills/piv-plan-implementation/SKILL.md` and `${REPO_PATH}/AGENTS.md`, inspect `${REPO_PATH}`, write `${REPO_PATH}/.agents/plans/issue-<number>-<kebab-slug>.md` with `OPEN QUESTIONS / ASSUMPTIONS`. Explicitly require:
      - (a) all unit tests mock external network/DNS/TLS/HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) so `npm test` runs deterministically offline in sandbox,
      - (b) validation uses `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`,
      - (c) **2-tier verification split**: separate `Agent-Runnable Verification` (local probes, DevTools checks) from `External / Manual Owner Steps` (`Before Merge` / `After Merge`, or `None`).
    - Step (5) Stage, Commit, and Push Plan: separate `git add` and `git commit -m "docs(plan): add implementation plan for issue #<number>"` (sandbox first, `BypassSandbox: true` fallback), `git push` (`BypassSandbox: true`); fail-closed to `automation-failed` + single-line comment on unrecoverable failure.
    - Step (6) Release Lock & Announce: swap to `plan-ready` (remove `planning-in-progress`, `ready-for-plan`) and post single-line `gh issue comment`.
  - `"agent_permissions"`:
    - `"workspace_uris": ["file:///${REPO_PATH}"]`
    - `"access_grants"`:
      - `"read_file(${REPO_PATH})"`
      - `"write_file(${REPO_PATH}/.agents/plans)"`
      - `"command(gh pr list)"`, `"command(gh issue list)"`, `"command(gh issue view)"`, `"command(gh issue edit)"`, `"command(regex:gh issue comment [0-9]+ --body \"[^\"$`]+\")"`, `"command(gh api)"`
      - `"mcp(context7_context7/resolve-library-id)"`, `"mcp(context7_context7/query-docs)"`, `"mcp(exa/web_search_exa)"`, `"mcp(exa/web_fetch_exa)"`
      - `"command(git symbolic-ref)"`, `"command(git checkout)"`, `"command(git pull)"`, `"command(git ls-files)"`, `"command(git status)"`, `"command(git add)"`, `"command(git commit)"`, `"command(git push)"`
- **PATTERN**: Mirror exact Antigravity `sidecar.json` schema (`builtin`, `restart_policy`, `args`, `description`, `display_name`, `agent_permissions`).
- **IMPORTS**: N/A (JSON).
- **GOTCHA**: Double-check JSON escaping for `\"` inside the regex grant `"command(regex:gh issue comment [0-9]+ --body \"[^\"$`]+\")"`. Zero hardcoded usernames, drive paths, or `projectId`.
- **VALIDATE**: `node -e "const fs=require('fs'); const p='.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json'; const raw=fs.readFileSync(p,'utf8'); const j=JSON.parse(raw); if(j.builtin!=='schedule'||!raw.includes('${REPO_PATH}')||!raw.includes('Agent-Runnable Verification')||!raw.includes('External / Manual Owner Steps')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #1

### 3. CREATE `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`

- **IMPLEMENT**: Create the sanitized Sidecar 2 (`:30` Implementer) template JSON with:
  - `"builtin": "schedule"`, `"restart_policy": "always"`, `"display_name": "gh-auto-Issue-Implement-Plan-Ready"`.
  - `"description"`: `"Every 30th minute of the hour (Europe/Vilnius), checks pre-flight guards, claims the next plan-ready issue as in-progress, executes plan phases sequentially in an isolated worktree, opens a Draft PR with the standardized evidence-first PR body for Sidecar 3 review, and relabels implemented."`
  - `"args"`: `["${CRON}", "${LANGUAGE_SERVER_EXE}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`.
  - Prompt requirements (using `${REPO_PATH}` exclusively):
    - Same subagent/concision/model-ID/stop-if-running header and CRITICAL COMMAND-LINE SAFETY RULE (no chaining; NO `git -C` for `git push`; `git -C worktrees/issue-<NUMBER>-<slug>` ONLY for worktree operations; write PR/comment markdown via `write_file` to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md`, `.gh-fail-body.md`, `.gh-done-body.md`).
    - Step (1) Pre-flight Guards: Core 1a (`gh pr list --state open --json number,title,url --limit 10`), Core 1b (block on `automation-failed`, `in-progress`, `planning-in-progress`, `implemented`), Core 2 (filter `plan-ready`, prefer `priority`, pick lowest number / earliest `createdAt`).
    - Step (2) Claim Issue Early: `gh issue edit <NUMBER> --remove-label "plan-ready" --add-label "in-progress"`.
    - Step (3) Ensure `main`, Sync `main` (`git pull --ff-only`), read `${REPO_PATH}/AGENTS.md` and `.agents/plans/issue-<NUMBER>-*.md` (abort + `automation-failed` if missing).
    - Step (4) Isolated Worktree & Branch: derive `feat/issue-<NUMBER>-<slug>` (or `fix/issue-<NUMBER>-<slug>` for bug fixes) and `worktrees/issue-<NUMBER>-<slug>`; `git worktree prune`, `git worktree add -B <branch> worktrees/issue-<NUMBER>-<slug> main`.
    - Step (5) Sequential Phase Subagents: dedicated `self` subagent per Phase 1..N editing exclusively inside `${REPO_PATH}/worktrees/issue-<NUMBER>-<slug>`, mocking external network/DNS/TLS/HTTP calls in unit tests, running `npx tsc -p worktrees/issue-<NUMBER>-<slug>/tsconfig.json --noEmit --incremental false`, `npm --prefix worktrees/issue-<NUMBER>-<slug> run lint`, `npm --prefix worktrees/issue-<NUMBER>-<slug> test` (plus `npm --prefix worktrees/issue-<NUMBER>-<slug> run build` on the final phase). Explicitly state: **do NOT run `piv-review-changes`** (independent code review is performed by Sidecar 3 on the Draft PR). Fail-closed via `.gh-fail-body.md` + `automation-failed` + worktree removal.
    - Step (6) Stage, Commit, Push, and Open **Draft** Pull Request:
      - `git -C worktrees/issue-<NUMBER>-<slug> add -A`
      - `git -C worktrees/issue-<NUMBER>-<slug> commit -m "<type>: <sanitized summary>"` (matching issue/plan type `feat`, `fix`, `ci`, `chore`, `docs`, `refactor`, `test`; no `(#<NUMBER>)` or `(Closes #<NUMBER>)` in subject; keep `-m` here — `#48` handles `git commit -F` refactor).
      - Write standardized evidence-first PR body to `worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (AFTER commit) with exact sections:
        - `## Summary`
        - `## Linked Issue` (`Closes #<NUMBER>`)
        - `## What Changed`
        - `## Validation` (actual commands + pass counts/results, zero static checkboxes)
        - `## Reviewer Focus (Critical / High)` (max 5 concrete `file:line` items, or `None`)
        - `## Manual Owner Actions` (`Before Merge` / `After Merge` external steps carried over from the plan — including `pwsh -File .agents/automations/antigravity/sync-automations.ps1` if `.agents/automations/` changed — or `None`)
        - `## Follow-Up Issues` (`None` or `#<N>`)
      - Push from root (NO `-C`): `git push -u origin <branch>`
      - Open **Draft PR**: `gh pr create --draft --base main --head <branch> --title "<type>: <sanitized issue title>" --body-file worktrees/issue-<NUMBER>-<slug>/.gh-pr-body.md` (no `(#<NUMBER>)` in title).
    - Step (7) Tag Issue as `implemented` (remove `in-progress`), post `.gh-done-body.md` comment with Draft PR URL, remove worktree `--force`.
  - `"agent_permissions"`:
    - `"workspace_uris": ["file:///${REPO_PATH}"]`
    - `"access_grants"`:
      - `"read_file(${REPO_PATH})"`, `"write_file(${REPO_PATH})"`
      - `"command(gh pr list)"`, `"command(gh pr view)"`
      - `"command(regex:gh pr create --draft --base main --head (?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+ --title \"[^\"$`]+\" --body-file [A-Za-z0-9_./-]+)"`
      - `"command(gh issue list)"`, `"command(gh issue view)"`, `"command(gh issue edit)"`
      - `"command(regex:gh issue comment [0-9]+ --body \"[^\"$`]+\")"`
      - `"command(regex:gh issue comment [0-9]+ --body-file (?:[^ ]*/)?worktrees/issue-[0-9]+-[A-Za-z0-9._-]+/\\.gh-(fail|done)-body\\.md)"`
      - `"mcp(context7_context7/resolve-library-id)"`, `"mcp(context7_context7/query-docs)"`, `"mcp(exa/web_search_exa)"`, `"mcp(exa/web_fetch_exa)"`
      - `"command(git worktree)"`, `"command(git -C)"`, `"command(git pull)"`, `"command(git fetch)"`, `"command(git ls-files)"`, `"command(git status)"`, `"command(git branch)"`, `"command(git symbolic-ref)"`, `"command(git checkout)"`, `"command(git add)"`, `"command(git commit)"`, `"command(git log)"`, `"command(git diff)"`
      - `"command(regex:git push -u origin (?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+)"`
      - `"command(npm test)"`, `"command(npm run lint)"`, `"command(npm run build)"`
      - `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/[^/ ]+ test)"`, `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/[^/ ]+ run build)"`, `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/[^/ ]+ run lint)"`, `"command(npx tsc)"`
- **PATTERN**: Mirror Sidecar 2 operational structure; update `gh pr create` to `--draft`, tighten `git push` and `gh pr create` regex grants to `(?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+`, remove bare `command(gh pr create)` and bare `command(git push)` so Sidecar 2 cannot open non-draft PRs or push to `main`.
- **IMPORTS**: N/A (JSON).
- **GOTCHA**: Remember that `gh pr create --draft` MUST be enforced both in the prompt and via the regex grant. Keep `git commit -m` (do NOT refactor to `git commit -F`, which belongs to `#48`). Ensure `piv-review-changes` is explicitly NOT run by Sidecar 2.
- **VALIDATE**: `node -e "const fs=require('fs'); const p='.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json'; const raw=fs.readFileSync(p,'utf8'); const j=JSON.parse(raw); const g=j.agent_permissions.access_grants; if(!raw.includes('gh pr create --draft')||!g.some(x=>x.includes('--draft')&&x.includes('(?:feat|fix)/issue-'))||!raw.includes('Reviewer Focus (Critical / High)')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #1

### 4. CREATE `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`

- **IMPLEMENT**: Create the sanitized Sidecar 3 (`:50` Reviewer & Fixer) template JSON with:
  - `"builtin": "schedule"`, `"restart_policy": "always"`, `"display_name": "gh-auto-PR-Review-And-Fix"`.
  - `"description"`: `"Every 50th minute of the hour (Europe/Vilnius), reviews the active automation Draft PR in an isolated worktree after required CI checks complete, applies at most one surgical fix pass for verified Critical/High/in-scope Medium issues, posts a structured review comment with idempotency marker, and promotes passing PRs via gh pr ready (or fails closed to Draft + automation-failed)."`
  - `"args"`: `["${CRON}", "${LANGUAGE_SERVER_EXE}", "agentapi", "new-conversation", "--model=${MODEL}", "--", "<prompt>"]`.
  - Prompt requirements (using `${REPO_PATH}` exclusively, single-command safety rule, no chaining, no backticks/`$`/`$(...)`/`{...}` in command arguments):
    - **(1) Strict Target-PR Gate (`BypassSandbox: true`, single commands):**
      - Run `gh pr list --state open --json number,title,isDraft,baseRefName,headRefName,mergeable,url,body --limit 10`.
      - Require an open PR with `isDraft === true`, `baseRefName === "main"`, `headRefName` matching `^(feat|fix)/issue-[0-9]+-`, and `mergeable !== "CONFLICTING"`. Extract `<PR>` and `<ISSUE_NUM>` (from `headRefName` / `Closes #<N>`). If none matches (or PR is already ready or is a `release-please` PR), exit cleanly.
      - Run `gh issue list --state open --limit 100 --json number,title,labels,url`:
        - If ANY open issue has `automation-failed`, `in-progress`, or `planning-in-progress`, exit cleanly.
        - Require linked issue `#<ISSUE_NUM>` to be open AND carry label `implemented`; otherwise exit cleanly.
      - Check `git worktree list --porcelain` (sandbox): if any active worktree under `worktrees/` already exists, exit cleanly (avoids concurrent worktree collision).
      - Run `gh pr view <PR> --json comments,headRefOid` (`BypassSandbox: true`): if ANY comment body contains `<!-- sidecar-review-v1:`, exit cleanly (idempotency guard prevents re-review loops).
    - **(2) CI-Aware Gate (`BypassSandbox: true`):**
      - Run `gh pr checks <PR>` (or inspect `statusCheckRollup` via `gh pr view <PR> --json statusCheckRollup`).
      - Inspect the 5 required `Protect main` checks: `lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`.
      - If any required check is pending, queued, or in progress -> output `'Guard: Required CI checks still running for PR #<PR>. Retrying next tick.'` and exit cleanly.
      - If any required check has failed -> record the failing check(s) as verified High/Critical findings to investigate in Step (4).
    - **(3) Isolated Worktree & Gitignore Safety:**
      - **NEVER run `gh pr checkout`** (mutates main working tree).
      - **NEVER write `.claude/code-reviews/`** (not gitignored).
      - Run `git fetch origin <headRefName>` (`BypassSandbox: true`), then `git worktree prune`, then `git worktree add -B <headRefName> worktrees/review-pr-<PR> origin/<headRefName>` (sandbox first, `BypassSandbox: true` fallback on Windows `.git/worktrees` permission denial).
      - All review comment bodies MUST be written to `worktrees/review-pr-<PR>/.gh-review-body.md` (gitignored). Always remove `worktrees/review-pr-<PR>` via `git worktree remove worktrees/review-pr-<PR> --force` on **both** success and failure paths!
    - **(4) Structured Review & 3-Tier Severity Merge Bar (`piv-review-pr` + `piv-fix-review-findings` adapted for unattended mode):**
      - Read `${REPO_PATH}/AGENTS.md`, relevant `${REPO_PATH}/docs/agents/*.md`, linked plan `${REPO_PATH}/.agents/plans/issue-<ISSUE_NUM>-*.md`, `${REPO_PATH}/.agents/skills/piv-review-pr/SKILL.md`, and `${REPO_PATH}/.agents/skills/piv-fix-review-findings/SKILL.md` — explicitly overriding interactive pauses, `gh pr checkout`, `.claude/code-reviews/`, `gh issue create`, and `gh pr review`.
      - Inspect `git -C worktrees/review-pr-<PR> diff origin/main...HEAD` and changed files inside `worktrees/review-pr-<PR>`.
      - Classify every finding strictly into 3 tiers:
        - **Auto-Fix (100%, max 1 fix pass committed as `fix(review): <concise summary>`):** Verified **Critical** and **High** defects (with concrete reachable trigger/evidence, including failing required CI checks if in-scope) + surgical, low-risk, in-scope **Medium** issues directly in changed files. Add or update unit tests (strictly mocking external network/DNS/TLS/HTTP calls) proving each fix.
        - **Human Triage (PR comment only — NEVER `gh issue create`):** Out-of-scope Medium items, untouched files, plan tradeoffs, or anything touching `AGENTS.md` `"Ask first"` boundaries (new npm deps, DB migrations, scoring thresholds, public API schemas).
        - **Drop:** Low / Nits (style preferences, speculative refactors).
    - **(5) Post-Fix Diff Hygiene & 4 Validations (only if edits made in fix pass; still run 4 validations if CI was missing or to verify clean head):**
      - Inspect `git -C worktrees/review-pr-<PR> diff` to reject any newly introduced `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, deleted/skipped tests (`.skip`, `it.skip`, `describe.skip`), or prohibited edits to `package.json`, `package-lock.json`, `.release-please-manifest.json`, or `CHANGELOG.md`.
      - Run all 4 validations targeting `worktrees/review-pr-<PR>`:
        1. `npx tsc -p worktrees/review-pr-<PR>/tsconfig.json --noEmit --incremental false` (`BypassSandbox: false`)
        2. `npm --prefix worktrees/review-pr-<PR> run lint` (`BypassSandbox: false`)
        3. `npm --prefix worktrees/review-pr-<PR> test` (`BypassSandbox: false`)
        4. `npm --prefix worktrees/review-pr-<PR> run build` (sandbox first, `BypassSandbox: true` fallback on Windows `.next` EPERM/hang)
      - If fix pass is clean and all 4 validations pass: stage (`git -C worktrees/review-pr-<PR> add -A`), commit (`git -C worktrees/review-pr-<PR> commit -m "fix(review): <concise summary>"`), and push from workspace root (`git push origin <headRefName>`, `BypassSandbox: true`, NO `-C`, NO `--force`).
    - **(6) Fail-Closed vs. Ready Promotion (GitHub Self-Review Rule):**
      - **NEVER call `gh pr review`** (`--approve`/`--request-changes` fails with HTTP 422 on self-authored PRs).
      - **Fail-Closed Path** (any Critical or unfixed High remains, diff hygiene check failed, or any of the 4 validations failed):
        - Do NOT push broken edits. Do NOT call `gh pr ready`. Keep PR as Draft.
        - Write structured review comment to `worktrees/review-pr-<PR>/.gh-review-body.md` including `<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> status=blocked -->`, blocking findings with `file:line`, and validation output.
        - Post comment via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`).
        - Label linked issue: `gh issue edit <ISSUE_NUM> --add-label "automation-failed"` (`BypassSandbox: true`).
        - Clean up worktree: `git worktree remove worktrees/review-pr-<PR> --force`.
      - **Pass / Promote Path** (zero remaining Critical/High, diff hygiene clean, all 4 validations green):
        - Write concise review summary to `worktrees/review-pr-<PR>/.gh-review-body.md` including `<!-- sidecar-review-v1: pr=<PR> head=<HEAD_SHA> status=ready -->`, fixes applied (if any + commit SHA), validation evidence, and Human Triage notes (or `None`).
        - Post comment via `gh pr comment <PR> --body-file worktrees/review-pr-<PR>/.gh-review-body.md` (`BypassSandbox: true`).
        - Promote PR: `gh pr ready <PR>` (`BypassSandbox: true`).
        - Clean up worktree: `git worktree remove worktrees/review-pr-<PR> --force`.
  - `"agent_permissions"` (STRICT least privilege):
    - `"workspace_uris": ["file:///${REPO_PATH}"]`
    - `"access_grants"`:
      - `"read_file(${REPO_PATH})"`
      - `"write_file(${REPO_PATH}/worktrees)"`
      - `"command(gh pr list)"`, `"command(gh pr view)"`, `"command(gh pr diff)"`, `"command(gh pr checks)"`
      - `"command(regex:gh pr comment [0-9]+ --body-file (?:[^ ]*/)?worktrees/review-pr-[0-9]+/\\.gh-review-body\\.md)"`
      - `"command(regex:gh pr ready [0-9]+)"`
      - `"command(gh issue list)"`, `"command(gh issue view)"`
      - `"command(regex:gh issue edit [0-9]+ --add-label \"automation-failed\")"`
      - `"command(git fetch)"`, `"command(git worktree)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ status)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ diff)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ log)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ rev-parse)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ add -A)"`
      - `"command(regex:git -C worktrees/review-pr-[0-9]+ commit -m \"fix\\(review\\): [^\"$`]+\")"`
      - `"command(regex:git push origin (?:feat|fix)/issue-[0-9]+-[A-Za-z0-9._-]+)"`
      - `"command(regex:npx tsc -p worktrees/review-pr-[0-9]+/tsconfig\\.json --noEmit --incremental false)"`
      - `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/review-pr-[0-9]+ test)"`
      - `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/review-pr-[0-9]+ run lint)"`
      - `"command(regex:npm --prefix (?:[^ ]*/)?worktrees/review-pr-[0-9]+ run build)"`
      - `"mcp(context7_context7/resolve-library-id)"`, `"mcp(context7_context7/query-docs)"`
- **PATTERN**: Token-prefix regex rules per `https://antigravity.google/docs/permissions.md`.
- **IMPORTS**: N/A (JSON).
- **GOTCHA**: MUST NOT contain any of these forbidden grants: `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh label create`, `npm install`, bare `command(git push)`, bare `command(git -C)`. Verify every regex backslash is double-escaped in the raw JSON file (`\\.`, `\\(`, `\\)`).
- **VALIDATE**: `node -e "const fs=require('fs'); const p='.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json'; const raw=fs.readFileSync(p,'utf8'); const j=JSON.parse(raw); const g=j.agent_permissions.access_grants; const bad=['gh pr merge','gh pr review','gh pr checkout','gh issue create','gh label create','npm install']; if(g.some(x=>bad.some(b=>x.includes(b))||x==='command(git push)'||x==='command(git -C)')) process.exit(1); if(!raw.includes('<!-- sidecar-review-v1:')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #1, AC #2

### 5. CREATE `.agents/automations/antigravity/sync-automations.ps1`

- **IMPLEMENT**: Create PowerShell 7 script `.agents/automations/antigravity/sync-automations.ps1` with:
  - Header: `#Requires -Version 7.0`, `Set-StrictMode -Version Latest`, `$ErrorActionPreference = 'Stop'`.
  - `[CmdletBinding()] param(...)`:
    - `[string]$TargetDir = (Join-Path $HOME '.gemini' 'config' 'sidecars')`
    - `[string]$ConfigPath = (Join-Path $HOME '.gemini' 'config' 'config.json')`
    - `[string]$RepoPath = ''` (auto-detected via `(Resolve-Path (Join-Path $PSScriptRoot '..' '..' '..')).Path` when empty; normalized to forward slashes `($resolvedRepoPath -replace '\\', '/').TrimEnd('/')` so `file:///${REPO_PATH}`, `read_file(${REPO_PATH})`, and prompts render cleanly cross-platform)
    - `[string]$LanguageServerExe = ''` (when empty: checks `$env:ANTIGRAVITY_LANGUAGE_SERVER_EXE`, then `$env:LOCALAPPDATA` -> `Programs\Antigravity\resources\bin\language_server.exe`, then Windows `$HOME\AppData\Local\Programs\Antigravity\resources\bin\language_server.exe`, else `'agentapi'` — zero hardcoded usernames!)
    - `[string]$Sidecar1Model = 'gemini-4-neon-high'`
    - `[string]$Sidecar2Model = 'gemini-4-neon-medium'`
    - `[string]$Sidecar3Model = 'gemini-4-neon-high'`
    - `[string]$CronZone = 'Europe/Vilnius'`
    - `[switch]$SkipEnableInConfig`
  - Automation map (3 entries):
    1. `github-issue-implementation-plan-generator`: `Model = $Sidecar1Model`, `Cron = "CRON_TZ=$CronZone 10 * * * *"`
    2. `plan-ready-issue-implementer`: `Model = $Sidecar2Model`, `Cron = "CRON_TZ=$CronZone 30 * * * *"`
    3. `pr-review-and-fix`: `Model = $Sidecar3Model`, `Cron = "CRON_TZ=$CronZone 50 * * * *"`
  - Helper `Expand-TemplatePlaceholders($Node, $Replacements)` that recursively walks strings, arrays, `IDictionary`, and `PSCustomObject` properties, replacing `${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${CRON}` cleanly so `ConvertTo-Json -Depth 10` handles all JSON escaping (including Windows backslashes in `$LanguageServerExe`). Throws if any unexpanded `${(REPO_PATH|LANGUAGE_SERVER_EXE|MODEL|CRON)}` token remains!
  - Helper `Write-Utf8NoBom([string]$Path, [string]$Content)` using `[System.IO.File]::WriteAllText($Path, $Content, [System.Text.UTF8Encoding]::new($false))`.
  - **Timestamped Backup (Before Overwriting):**
    - Create backup root outside `$TargetDir`: `$backupRoot = Join-Path (Split-Path $TargetDir -Parent) "sidecars-backups/$(Get-Date -Format 'yyyyMMdd-HHmmss')"`.
    - If any existing live `sidecar.json` for the 3 IDs exists (or `$ConfigPath` exists when `-not $SkipEnableInConfig`), copy them into `$backupRoot` preserving relative filenames before modifying anything.
  - **Render & Validate Each Sidecar:**
    - Read `$PSScriptRoot/<id>/sidecar.template.json`, parse via `ConvertFrom-Json`, apply `Expand-TemplatePlaceholders`, serialize via `ConvertTo-Json -Depth 10`, write to `$TargetDir/<id>/sidecar.json`, then re-read and validate via `Get-Content -Raw | ConvertFrom-Json`.
  - **Enable in `config.json` (unless `-SkipEnableInConfig`):**
    - If `$ConfigPath` exists, parse with `ConvertFrom-Json -AsHashtable`; else initialize `@{ sidecars = @{} }`.
    - Ensure `$config['sidecars']` exists as an `IDictionary`.
    - Discover an existing `projectId` from `github-issue-implementation-plan-generator` or `plan-ready-issue-implementer` (if present and non-empty).
    - For each of the 3 sidecar IDs: create entry hashtable if absent, preserve any existing `projectId` and other keys untouched, copy discovered `projectId` onto newly created entries (e.g., `pr-review-and-fix`) when missing, and set `enabled = $true`.
    - Write `$ConfigPath` with UTF-8 no-BOM and validate by re-reading via `ConvertFrom-Json`.
    - Print a clear warning if any enabled sidecar still lacks a `projectId` (instructing the user to bind the project once in the Antigravity Automations UI).
- **PATTERN**: Defensive PowerShell 7 scripting (`Set-StrictMode`, `ConvertFrom-Json -AsHashtable`, UTF-8 no-BOM).
- **IMPORTS**: Built-in PowerShell 7 / .NET APIs only (zero external modules).
- **GOTCHA**: Never write backup `sidecar.json` files inside `$TargetDir` (Antigravity scans `$TargetDir` recursively for sidecars). Never hardcode `C:\Users\<name>` or any `projectId` in the script. Never run this script against live `~/.gemini/config/` during autonomous execution!
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('.agents/automations/antigravity/sync-automations.ps1','utf8'); const req=['$TargetDir','$ConfigPath','$RepoPath','$LanguageServerExe','$Sidecar3Model','$SkipEnableInConfig','ConvertFrom-Json','sidecars-backups']; if(!req.every(k=>s.includes(k))||/[A-Za-z]:[\\\\/]+Users[\\\\/]/i.test(s)) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #1

### 6. UPDATE `AGENTS.md`

- **IMPLEMENT**:
  1. Under `## Layout` (lines 43–62): add `.agents/automations/` to the repository tree (right above `docs/` or at the top alongside `.agents/`):
     ```text
     .agents/
       automations/                          Harness-agnostic automation templates & local sync scripts
       plans/                                Per-issue implementation plans (issue-<N>-<slug>.md)
     ```
  2. Under `## Boundaries` -> `- **Never:**` (line 84): append concisely without altering existing prohibitions:
     - never commit personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`), `projectId`, or live `~/.gemini/config/` files into `.agents/automations/`;
     - never let an autonomous agent directly overwrite live local automation configs (PR-edit sanitized templates in `.agents/automations/` only; human runs the local sync script after merge).
- **PATTERN**: Preserve existing `AGENTS.md` concise single-line bullet density (lines 41–62, 80–85).
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Keep `AGENTS.md` lean (anti-bloat); do not duplicate the full workflow spec already in `docs/AUTOMATION_WORKFLOW.md` or `docs/agents/security.md`.
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('AGENTS.md','utf8'); if(!s.includes('automations/')||!s.includes('projectId')||!s.includes('~/.gemini/config/')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #3

### 7. UPDATE `docs/agents/security.md`

- **IMPLEMENT**: Add a new section `## Local Automation Configs & Human Air-Gap` right after line 43 (`## CI/CD Workflow Hardening (GitHub Actions)`) documenting:
  - `repo:` **Git-template + human air-gap boundary:** Version-controlled templates under `.agents/automations/` (e.g., `.agents/automations/antigravity/*/sidecar.template.json`) are the sole source of truth that coding agents may edit via PRs.
  - `repo:` **Zero permission self-escalation:** Autonomous agents must **never** write directly to `~/.gemini/config/sidecars/` or `~/.gemini/config/config.json`, nor invoke `sync-automations.ps1` against the live config directory. Only the human maintainer reviews the PR diff (especially `access_grants`) and runs `pwsh -File .agents/automations/antigravity/sync-automations.ps1` locally after merge.
  - `repo:` **Sanitization hygiene:** Templates and sync scripts must never commit personal OS paths (`C:\Users\...`, `/Users/...`, `/home/...`), local workspace paths, or `projectId`; all environment-specific values must be injected at sync time via placeholders (`${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${CRON}`).
  - `golden:` **Least-privilege review grants:** Autonomous PR review sidecars (`pr-review-and-fix`) must never hold `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh label create`, `npm install`, bare `git push`, or bare `git -C` grants.
- **PATTERN**: Match `repo:` / `golden:` prefix style in `docs/agents/security.md:13-43`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Preserve all existing lines 1–43 untouched.
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('docs/agents/security.md','utf8'); if(!s.includes('## Local Automation Configs & Human Air-Gap')||!s.includes('self-escalation')||!s.includes('sync-automations.ps1')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #3

### 8. UPDATE `docs/agents/planning.md`

- **IMPLEMENT**: Expand `## Plans, Branches & PRs` (lines 42–47) with two concise, structured rules:
  1. **2-Tier Plan Verification Rule (`repo:`):** Every plan in `.agents/plans/issue-<N>-<slug>.md` must split verification into:
     - `Agent-Runnable Verification` (local CLI checks, offline probes, DevTools checks executed by the implementing agent), and
     - `External / Manual Owner Steps` (`Before Merge` / `After Merge`, or `None` — carried forward into the PR's `## Manual Owner Actions` section).
  2. **Standardized Evidence-First PR Body Contract (`repo:`):** All PRs (human and autonomous, aligned with `.github/PULL_REQUEST_TEMPLATE.md`) use these sections:
     - `## Summary` (1–3 concise bullets on what and why)
     - `## Linked Issue` (`Closes #<N>`)
     - `## What Changed` (grouped file/behavior bullets)
     - `## Validation` (evidence-based: actual commands executed plus pass counts/results — **no** static `- [ ]` CI checkboxes)
     - `## Reviewer Focus (Critical / High)` (conditional: up to 5 concrete `file:line` focus items, or `None`)
     - `## Manual Owner Actions` (conditional: `Before Merge` and `After Merge` external steps carried over from the plan — including `pwsh -File .agents/automations/antigravity/sync-automations.ps1` whenever `.agents/automations/` changes — or `None`)
     - `## Follow-Up Issues` (`None` or `#<N>`)
- **PATTERN**: Match `repo:` / `golden:` list formatting in `docs/agents/planning.md:31-47`.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Preserve existing lines 1–46 semantics (do not drop `Closes #<N>` or no-`(#<N>)`-in-title rules).
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('docs/agents/planning.md','utf8'); const req=['Agent-Runnable Verification','External / Manual Owner Steps','Reviewer Focus (Critical / High)','Manual Owner Actions','Before Merge','After Merge']; if(!req.every(k=>s.includes(k))) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #3

### 9. UPDATE `.github/PULL_REQUEST_TEMPLATE.md`

- **IMPLEMENT**: Replace `.github/PULL_REQUEST_TEMPLATE.md` (currently 23 lines with static checkboxes) with the standardized evidence-first PR Body Contract:
  ```markdown
  ## Summary

  <!-- 1-3 bullets explaining what this PR does and why -->

  ## Linked Issue

  Closes #

  ## What Changed

  - 

  ## Validation

  <!-- List actual commands executed and concrete evidence (pass counts, build result, probes). Do not use static CI checkboxes. -->
  - `npx tsc --noEmit --incremental false`:
  - `npm run lint`:
  - `npm test`:
  - `npm run build`:

  ## Reviewer Focus (Critical / High)

  <!-- Up to 5 high-signal file:line items requiring maintainer attention, or None -->
  - None

  ## Manual Owner Actions

  <!-- External or post-merge steps the repo owner must perform (e.g., syncing local automations, Vercel/GitHub settings), or None -->
  ### Before Merge
  - None

  ### After Merge
  - None

  ## Follow-Up Issues

  - None (or list `#<N>` for any discovered follow-up work)
  ```
- **PATTERN**: Aligned 1:1 with `docs/agents/planning.md` PR Body Contract and Sidecar 2's `.gh-pr-body.md` format.
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Ensure zero `- [ ]` static checkboxes appear under `## Validation` (verified by contract test in Phase 4).
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('.github/PULL_REQUEST_TEMPLATE.md','utf8'); const req=['## Summary','## Linked Issue','## What Changed','## Validation','## Reviewer Focus (Critical / High)','## Manual Owner Actions','### Before Merge','### After Merge','## Follow-Up Issues']; if(!req.every(k=>s.includes(k))||s.includes('- [ ]')) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #5

### 10. UPDATE `docs/AUTOMATION_WORKFLOW.md`

- **IMPLEMENT**: Update `docs/AUTOMATION_WORKFLOW.md` thoroughly across all 5 sections:
  1. **Section 1 (`## 1. High-Level Architecture & Lifecycle`):**
     - Update from two sidecars to **three cooperative background sidecars** operating on staggered hourly schedules (`Europe/Vilnius`):
       1. `gh-auto-Issue-Plan-Create-For-Implement` (`:10`, Planner)
       2. `gh-auto-Issue-Implement-Plan-Ready` (`:30`, Implementer — opens **Draft PR** with standardized evidence-first PR body)
       3. `gh-auto-PR-Review-And-Fix` (`:50`, Reviewer & Fixer — independent model, reviews Draft PR after required CI checks pass, applies at most 1 surgical fix pass, posts review comment with idempotency marker, and promotes via `gh pr ready` or fails closed to Draft + `automation-failed`).
     - Update Mermaid `stateDiagram-v2` to model the Draft-PR -> Review & Fix -> Ready for Review -> Merged lifecycle and fail-closed `DraftPR --> AutomationFailed`.
     - Add subsection `### Git Source of Truth & Human Air-Gap` documenting `.agents/automations/antigravity/` as the versioned source of truth, stating that live `~/.gemini/config/` files are never edited by agents, and requiring any PR modifying `.agents/automations/` templates to include `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `## Manual Owner Actions` (`After Merge`).
  2. **Section 2 (`## 2. Guardrails & Concurrency Controls`):**
     - Expand the Guard Matrix to include a third column for **Reviewer & Fixer (`pr-review-and-fix`)**:
       - **Core 1a (Open PR Check):** Blocks Planner & Implementer on any open PR; Reviewer **requires** a matching open **Draft** PR (`baseRefName === "main"`, `headRefName` matches `^(feat|fix)/issue-[0-9]+-`, `mergeable !== "CONFLICTING"`).
       - **Core 1b (Open Issue Lock Check):** Blocks Planner & Implementer on `automation-failed`/`in-progress`/`planning-in-progress`/`implemented`; Reviewer blocks on `automation-failed`/`in-progress`/`planning-in-progress` and **requires** linked issue open + `implemented`.
       - **Core 2 (`plan-ready` Queue Check):** Blocks Planner; Implementer requires `plan-ready`; Reviewer N/A (gated by Draft PR + `implemented`).
       - **Idempotency Marker Guard:** Reviewer exits cleanly if PR comments already contain `<!-- sidecar-review-v1:`.
       - **CI-Aware Gate:** Reviewer checks `gh pr checks <PR>` for all 5 required `Protect main` checks (`lint`, `typecheck`, `test`, `build`, `Analyze (javascript-typescript)`); exits cleanly if running, treats failures as High/Critical.
       - **Worktree Isolation:** Implementer uses `worktrees/issue-<NUM>-<slug>`; Reviewer verifies no active `worktrees/*` exists and creates `worktrees/review-pr-<PR>` (cleaned up on both success and failure).
  3. **Section 3 (`## 3. Label Catalog`):** Keep all 7 pre-created labels intact; update `implemented` / `automation-failed` owner notes to include Sidecar 3 (which reads `implemented` and sets `automation-failed` on fail-closed review failure, never creating labels).
  4. **Section 4 (`## 4. Automation Specifications`):**
     - **Sidecar 1 (`:10`):** Replace stale `*/15 * * * *` with `CRON_TZ=Europe/Vilnius 10 * * * *`; document template path `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json`; document the 2-tier verification split (`Agent-Runnable Verification` vs `External / Manual Owner Steps`).
     - **Sidecar 2 (`:30`):** Replace stale `*/25 * * * *` and `gemini-4-hydrogen-xhigh` with `CRON_TZ=Europe/Vilnius 30 * * * *` and default `gemini-4-neon-medium`; document template path `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json`; document `gh pr create --draft`, standardized evidence-first PR body, `(?:feat|fix)/issue-...` branch/regex grants, and explicit exclusion of `piv-review-changes`.
     - **Sidecar 3 (`:50`, NEW):** Full spec for `pr-review-and-fix` (`gh-auto-PR-Review-And-Fix`), template path `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json`, independent model (`-Sidecar3Model`, default `gemini-4-neon-high`), covering every bullet from Issue #45 AC #4:
       - **Target-PR Gate** (`isDraft === true`, `baseRefName === "main"`, `^(feat|fix)/issue-[0-9]+-`, linked issue open + `implemented`, no `automation-failed`/`in-progress`/`planning-in-progress`, no active `worktrees/*`, `mergeable !== "CONFLICTING"`, no `<!-- sidecar-review-v1:` marker)
       - **CI-Aware Gate** (`gh pr checks <PR>`, 5 required checks from `docs/REPO_AND_HOSTING_CONFIG.md`)
       - **Isolated Worktree & Gitignore Safety** (never `gh pr checkout`, never `.claude/code-reviews/`, use `worktrees/review-pr-<PR>` and `.gh-review-body.md`, always remove on success and failure)
       - **3-Tier Severity Merge Bar** (`piv-review-pr` + `piv-fix-review-findings`: Auto-Fix 100% max 1 pass `fix(review): ...` for verified Critical/High + surgical low-risk in-scope Medium; Human Triage in PR comment only — never `gh issue create` — for out-of-scope Medium/untouched files/plan tradeoffs/`AGENTS.md` "Ask first" boundaries; Drop Low/Nits)
       - **Post-Fix Diff Hygiene & Fail-Closed** (reject new `@ts-ignore`/`@ts-expect-error`/`eslint-disable`, deleted/skipped tests, or `package.json`/version/`CHANGELOG.md` edits; run all 4 validations before push; fail closed to Draft + comment + `automation-failed` if Critical/unfixed High remains or validation fails)
       - **GitHub Self-Review Rule** (`gh pr comment` + `gh pr ready`; never `gh pr review --approve/--request-changes` due to HTTP 422 on own PR)
       - **Future PR Workflow Compatibility Note:** Any future PR workflows (`pr-hygiene.yml` in `#16`, `security.yml` in `#17`) must run on Draft PRs or include `ready_for_review` in `pull_request.types` so required checks trigger cleanly through the Draft -> Ready handoff.
  5. **Section 5 (`## 5. Operations & Troubleshooting`):**
     - Update human review/merge notes for the Draft -> Ready handoff and Sidecar 3 failure recovery (removing `automation-failed` and addressing blocking review comments).
     - Update Access Grants notes to cover all 3 sidecars and Sidecar 3's forbidden-grant exclusions.
- **PATTERN**: Preserve existing Markdown headings and Mermaid `stateDiagram-v2` syntax (quote any labels containing parentheses/special chars per Mermaid safety rules).
- **IMPORTS**: N/A (Markdown).
- **GOTCHA**: Ensure NO stale `*/15` or `*/25` cron strings remain in `docs/AUTOMATION_WORKFLOW.md`! Verify Mermaid diagram syntax has no HTML tags or unquoted special chars.
- **VALIDATE**: `node -e "const fs=require('fs'); const s=fs.readFileSync('docs/AUTOMATION_WORKFLOW.md','utf8'); if(s.includes('*/15')||s.includes('*/25')) process.exit(1); const req=['10 * * * *','30 * * * *','50 * * * *','pr-review-and-fix','<!-- sidecar-review-v1:','ready_for_review','sync-automations.ps1','HTTP 422']; if(!req.every(k=>s.includes(k))) process.exit(1); console.log('OK');"`
- **SATISFIES**: AC #4

### 11. CREATE `src/lib/__tests__/automations-templates.test.ts`

- **IMPLEMENT**: Create 100% offline unit/contract test suite `src/lib/__tests__/automations-templates.test.ts` (zero network, DNS, TLS, HTTP, or shell subprocess calls) using `node:test`, `node:assert/strict`, `node:fs`, `node:path`, `node:url`:
  - Define typed interfaces (`SidecarTemplate`, `SidecarAgentPermissions`) and helper `findTemplateFiles(dir)` that recursively discovers every `*.template.json` under `.agents/automations/`.
  - Test cases (`describe('harness-agnostic automation templates and PR contract', ...)`):
    1. **Expected `.agents/automations/` files exist:** `.agents/automations/README.md`, `.agents/automations/antigravity/sync-automations.ps1`, and all 3 `sidecar.template.json` files.
    2. **Every `.agents/automations/**/*.template.json` parses as valid JSON and follows Antigravity schedule schema:** asserts `>= 3` discovered templates, `builtin === 'schedule'`, `restart_policy === 'always'`, non-empty `display_name` & `description`, `args` starts with `${CRON}`, `${LANGUAGE_SERVER_EXE}`, `agentapi`, `new-conversation`, `--model=${MODEL}`, `--`, followed by prompt string, and `agent_permissions.workspace_uris` includes `file:///${REPO_PATH}`.
    3. **Sanitization hygiene (zero personal paths or `projectId`):**
       - Every `.template.json` raw text matches **zero** personal/OS path patterns (`/[A-Za-z]:[\\/]/`, `/\/Users\//`, `/\/home\//`) and contains **zero** `/projectId/i` occurrences.
       - `.agents/automations/README.md` and `.agents/automations/antigravity/sync-automations.ps1` contain **zero** hardcoded personal usernames or absolute local checkout paths (`/[A-Za-z]:[\\/]+Users[\\/][A-Za-z0-9._-]+/i`, `/\/Users\/[A-Za-z0-9._-]+/`, `/\/home\/[A-Za-z0-9._-]+/`).
    4. **Sidecar 1 (`github-issue-implementation-plan-generator`) contract:** prompt specifies `Agent-Runnable Verification`, `External / Manual Owner Steps`, offline mocking (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`), and all 4 validation commands (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`).
    5. **Sidecar 2 (`plan-ready-issue-implementer`) contract:** prompt uses `gh pr create --draft`, includes all standardized PR body headings (`## Summary`, `## Linked Issue`, `## What Changed`, `## Validation`, `## Reviewer Focus (Critical / High)`, `## Manual Owner Actions`, `## Follow-Up Issues`), explicitly avoids running `piv-review-changes`, and `access_grants` includes `--draft` + `(?:feat|fix)/issue-` regex grants while excluding bare `command(gh pr create)` and bare `command(git push)`.
    6. **Sidecar 3 (`pr-review-and-fix`) behavior & strict least-privilege grant exclusions:**
       - Prompt includes `isDraft`, `implemented`, `CONFLICTING`, `<!-- sidecar-review-v1:`, `gh pr checks`, `worktrees/review-pr-`, `.gh-review-body.md`, `fix(review):`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `automation-failed`, `gh pr comment`, `gh pr ready`, and explicitly forbids `gh pr checkout`, `.claude/code-reviews/`, and `gh pr review`.
       - `access_grants` MUST NOT contain any grant including `gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh label create`, `npm install`, nor exact bare grants `command(git push)`, `command(git -C)`, `command(*)`, `read_file(*)`, `write_file(*)`, `mcp(*)`.
       - `access_grants` MUST include branch-scoped `git push origin (?:feat|fix)/issue-` regex grant, `worktrees/review-pr-[0-9]+`-scoped `git -C` regex grants, `gh pr comment`, and `gh pr ready`.
    7. **Global grant safety across ALL templates:** No template in `.agents/automations/` may grant `gh label create`, `gh pr merge`, `command(*)`, `read_file(*)`, `write_file(*)`, or `mcp(*)`.
    8. **`sync-automations.ps1` static contract:** verifies `#Requires -Version 7.0`, all 6 required parameters (`$TargetDir`, `$ConfigPath`, `$RepoPath`, `$LanguageServerExe`, `$Sidecar3Model`, `$SkipEnableInConfig`), `ConvertFrom-Json`, backup creation outside `$TargetDir` (`sidecars-backups`), and `projectId` preservation logic.
    9. **`.github/PULL_REQUEST_TEMPLATE.md` alignment:** verifies all 7 standardized PR Body Contract headings (`## Summary`, `## Linked Issue`, `## What Changed`, `## Validation`, `## Reviewer Focus (Critical / High)`, `## Manual Owner Actions`, `## Follow-Up Issues`), `### Before Merge`, `### After Merge`, and zero static `- [ ]` validation checkboxes.
- **PATTERN**: Mirror `src/lib/__tests__/governance.test.ts:1-60` (`node:test`, `node:assert/strict`, `REPO_ROOT`, descriptive assertion failure messages).
- **IMPORTS**:
  ```ts
  import { describe, it } from 'node:test';
  import assert from 'node:assert/strict';
  import { existsSync, readdirSync, readFileSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';
  ```
- **GOTCHA**: Keep test 100% pure Node filesystem/JSON assertions (do NOT spawn `pwsh` inside `npm test` so it runs identically on Windows and Linux CI regardless of PowerShell installation). Ensure full TypeScript strict compliance and zero ESLint warnings (avoid unused vars/any).
- **VALIDATE**: `npm test`
- **SATISFIES**: AC #2, AC #5, AC #6

### 12. VERIFY Full Suite, Temp-Dir Sync Probe & Scope Boundaries

- **IMPLEMENT**:
  1. Run all 4 required project validations (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`).
  2. Run an isolated dry-run probe of `.agents/automations/antigravity/sync-automations.ps1` targeting a freshly created temporary directory inside OS temp (pre-populated with a dummy `config.json` containing a fake `projectId: "test-proj-123"`) to verify end-to-end backup creation, JSON placeholder rendering with Windows backslashes, `projectId` preservation & inheritance onto `pr-review-and-fix`, and `ConvertFrom-Json` validation — then delete the temp directory immediately. **NEVER target live `~/.gemini/config/`!**
  3. Verify `git status --short` and `git diff --name-only` confirm zero changes outside the allowed `#45` scope (no runtime app files, no `.github/workflows/*.yml`, no `package.json`/version/`CHANGELOG.md`, no `#48` hook/validator files).
- **PATTERN**: Mirror `docs/agents/testing.md` validation commands.
- **IMPORTS**: N/A.
- **GOTCHA**: Delete the temp directory used for the `sync-automations.ps1` dry-run probe immediately; never leave stray files inside the worktree.
- **VALIDATE**: `npx tsc --noEmit --incremental false` && `npm run lint` && `npm test` && `npm run build` (run as separate commands per sidecar safety rules)
- **SATISFIES**: AC #6

---

## TESTING STRATEGY

### Unit Tests

- **Framework:** Native Node.js test runner (`npm test` -> `node --test "src/**/*.test.ts" "src/**/*.spec.ts"` on Node `>=22.18.0`).
- **Offline Determinism Requirement:** Every unit test in the repository must mock external network, DNS, TLS, and HTTP calls (`WhoisChecker`, `SslChecker`, `WebScraper`, `fetch`) so `npm test` runs 100% deterministically offline in sandbox and CI. The new `src/lib/__tests__/automations-templates.test.ts` performs exclusively local filesystem reads (`readFileSync`, `readdirSync`, `existsSync`) and pure JSON/regex assertions with zero network, DNS, TLS, HTTP, or subprocess dependencies.
- **Coverage Targets:**
  - JSON syntax & Antigravity `sidecar.json` schema completeness for all 3 templates.
  - Sanitization guarantees (zero OS usernames, workspace paths, or `projectId`).
  - Sidecar 1 (2-tier verification), Sidecar 2 (Draft PR + PR Body Contract + no `piv-review-changes`), Sidecar 3 (Target-PR gate, CI gate, worktree safety, 3-tier merge bar, diff hygiene, self-review rule, strict forbidden-grant exclusion).
  - PowerShell 7 sync script static contract and `.github/PULL_REQUEST_TEMPLATE.md` alignment.

### Integration / Local Dry-Run Verification

- Execute `pwsh -NoProfile -File .agents/automations/antigravity/sync-automations.ps1` against an isolated OS temp directory (with a seeded synthetic `config.json` containing `"projectId": "synthetic-test-id"`) and assert:
  - All 3 rendered `sidecar.json` files parse as valid JSON with zero leftover `${...}` tokens.
  - Backslashes in `-LanguageServerExe` are validly escaped in JSON.
  - Timestamped backup is created in the sibling `sidecars-backups/` folder (NOT inside `-TargetDir`).
  - Existing `projectId` is preserved and inherited by `pr-review-and-fix`, and all 3 sidecars have `"enabled": true`.
  - Clean up temp directory immediately.

### Edge Cases

- Windows backslash path escaping in `${LANGUAGE_SERVER_EXE}` (e.g., `C:\Program Files\...\language_server.exe`) must never corrupt JSON output.
- Backup folder must sit outside `$TargetDir` so Antigravity's sidecar directory scanner never loads backed-up `sidecar.json` files.
- `config.json` absent on a fresh machine: `sync-automations.ps1` creates `{ "sidecars": { ... } }` cleanly without failing on missing parent keys.
- `-SkipEnableInConfig`: skips touching `$ConfigPath` completely while still rendering and validating the 3 `sidecar.json` files.
- Sidecar 3 `access_grants` must reject bare `command(git push)` and bare `command(git -C)` while still permitting branch-scoped `git push origin (?:feat|fix)/issue-...` and worktree-scoped `git -C worktrees/review-pr-[0-9]+ ...`.

---

## VALIDATION COMMANDS

### Agent-Runnable Verification

Execute every command below (as separate single commands in worktree execution) and record exact counts/outcomes in the PR's `## Validation` section:

#### Level 1: Typecheck & Lint

```bash
npx tsc --noEmit --incremental false
npm run lint
```
*(In worktree: `npx tsc -p worktrees/issue-45-<slug>/tsconfig.json --noEmit --incremental false` and `npm --prefix worktrees/issue-45-<slug> run lint`.)*

#### Level 2: Unit Tests (100% Offline)

```bash
npm test
```
*(In worktree: `npm --prefix worktrees/issue-45-<slug> test`.)*

#### Level 3: Production Build

```bash
npm run build
```
*(In worktree: `npm --prefix worktrees/issue-45-<slug> run build`.)*

#### Level 4: Isolated Temp-Dir Sync Dry-Run & Scope Hygiene Probe

Run an offline temp-dir verification of `sync-automations.ps1` (strictly targeting `$env:TEMP`, NEVER `$HOME/.gemini/config/`) and verify zero out-of-scope files were modified:

```powershell
pwsh -NoProfile -Command "$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('agy-sync-test-' + [guid]::NewGuid().ToString('N')); $tDir = Join-Path $tmp 'sidecars'; $cPath = Join-Path $tmp 'config.json'; New-Item -ItemType Directory -Path $tDir -Force | Out-Null; '{\"sidecars\":{\"github-issue-implementation-plan-generator\":{\"enabled\":true,\"projectId\":\"test-proj-id\"}}}' | Set-Content $cPath -Encoding utf8NoBOM; & './.agents/automations/antigravity/sync-automations.ps1' -TargetDir $tDir -ConfigPath $cPath -RepoPath 'd:/example/repo' -LanguageServerExe 'C:\Example\App\language_server.exe'; $cfg = Get-Content $cPath -Raw | ConvertFrom-Json; if ($cfg.sidecars.'pr-review-and-fix'.projectId -ne 'test-proj-id' -or -not $cfg.sidecars.'pr-review-and-fix'.enabled) { throw 'config merge failed' }; foreach ($id in 'github-issue-implementation-plan-generator','plan-ready-issue-implementer','pr-review-and-fix') { $raw = Get-Content (Join-Path $tDir $id 'sidecar.json') -Raw; $null = $raw | ConvertFrom-Json; if ($raw -match '\$\{(REPO_PATH|LANGUAGE_SERVER_EXE|MODEL|CRON)\}') { throw ('Unexpanded placeholder in ' + $id) } }; Remove-Item $tmp -Recurse -Force; Write-Output 'SYNC_DRY_RUN_OK'"
```

And check diff scope:
```bash
git status --short
```

### External / Manual Owner Steps

#### Before Merge

- Review the `access_grants` diff in all three `.agents/automations/antigravity/*/sidecar.template.json` files (especially the new `pr-review-and-fix` sidecar) to confirm least-privilege boundaries match your local Antigravity permission preset.
- Confirm your preferred independent model for Sidecar 3 (`-Sidecar3Model`, defaults to `gemini-4-neon-high` while Sidecar 2 defaults to `gemini-4-neon-medium`).

#### After Merge

- Run the local sync script from the repo root on `main` to back up and update your live Antigravity automations (`~/.gemini/config/sidecars/` and `~/.gemini/config/config.json`):
  `pwsh -File .agents/automations/antigravity/sync-automations.ps1`
  *(Optional: pass `-Sidecar3Model <model-id>` if you want a different independent reviewer model.)*
- Open the Antigravity Automations dashboard to verify all 3 automations (`gh-auto-Issue-Plan-Create-For-Implement`, `gh-auto-Issue-Implement-Plan-Ready`, `gh-auto-PR-Review-And-Fix`) are enabled, bound to your local `projectId`, and scheduled at `:10`, `:30`, and `:50` (`Europe/Vilnius`).

---

## ACCEPTANCE CRITERIA

- [ ] **AC #1:** `.agents/automations/README.md`, 3 sanitized Antigravity templates under `.agents/automations/antigravity/*/sidecar.template.json` (`${REPO_PATH}`, `${LANGUAGE_SERVER_EXE}`, `${MODEL}`, `${CRON}` only; zero personal paths/`projectId`), and PowerShell 7 `.agents/automations/antigravity/sync-automations.ps1` (all 6 required params, timestamped backup, JSON-safe rendering, `config.json` merge preserving `projectId`, `ConvertFrom-Json` validation) are created.
- [ ] **AC #2:** Offline contract test `src/lib/__tests__/automations-templates.test.ts` validates JSON parsing, zero hardcoded personal paths/`projectId`, Sidecar 1–3 prompt invariants, and strict exclusion of forbidden grants (`gh pr merge`, `gh pr review`, `gh pr checkout`, `gh issue create`, `gh label create`, `npm install`, bare `git push`, bare `git -C`) from `pr-review-and-fix`.
- [ ] **AC #3:** `AGENTS.md`, `docs/agents/security.md`, and `docs/agents/planning.md` are updated with `.agents/automations/` layout, personal-path/air-gap prohibitions, Git-template + human air-gap security boundary, standardized PR Body Contract, and 2-tier plan verification rule.
- [ ] **AC #4:** `docs/AUTOMATION_WORKFLOW.md` is updated with `:10`/`:30`/`:50` schedules, 3-sidecar Mermaid state machine & guard table, Git source-of-truth + `After Merge` sync rule, and complete Draft-PR -> Ready lifecycle specification (Target-PR gate, CI-aware gate, isolated worktree & gitignore safety, 3-tier severity merge bar, diff hygiene & fail-closed, GitHub self-review rule, and future PR workflow Draft/`ready_for_review` compatibility note).
- [ ] **AC #5:** `.github/PULL_REQUEST_TEMPLATE.md` is aligned with the evidence-first PR Body Contract (zero static `- [ ]` validation checkboxes).
- [ ] **AC #6:** Full validation suite (`npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`) passes with zero errors, zero runtime app/workflow/version/changelog files are touched, and commit uses `chore:` or `docs:` with a `Context:` footer.

---

## COMPLETION CHECKLIST

- [ ] All 12 tasks executed in order across Phases 1–4
- [ ] Every task's `VALIDATE` command passed immediately
- [ ] Full validation suite passes (`tsc`, `lint`, `test`, `build`)
- [ ] Isolated temp-dir dry-run of `sync-automations.ps1` succeeded and temp dir removed (live `~/.gemini/config/` untouched)
- [ ] Zero edits to runtime app files, `.github/workflows/*.yml`, `package.json`, version files, `CHANGELOG.md`, or `#48` hook/validator scope
- [ ] Draft PR opened with standardized evidence-first PR body including `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `## Manual Owner Actions -> After Merge`
- [ ] Commit uses `chore:` or `docs:` (no Pre-1.0 version bump) with `Context:` footer

---

## OPEN QUESTIONS / ASSUMPTIONS

1. **Assumed — Sidecar 2 and Sidecar 3 default models:** Live Sidecar 1 uses `gemini-4-neon-high` and live Sidecar 2 uses `gemini-4-neon-medium` (replacing the stale `gemini-4-hydrogen-xhigh` documented earlier in `docs/AUTOMATION_WORKFLOW.md`). This plan defaults `-Sidecar1Model` to `gemini-4-neon-high`, `-Sidecar2Model` to `gemini-4-neon-medium`, and `-Sidecar3Model` to `gemini-4-neon-high` (independent from Sidecar 2's model). The owner can override any of them at sync time via `-Sidecar3Model <model-id>`. Confirm before post-merge sync if another reviewer model is preferred.
2. **Assumed — Test placement (`src/lib/__tests__/automations-templates.test.ts`):** Issue `#43` (`tests/` migration) has not merged yet (`tests/` does not exist, and `package.json` runs `node --test "src/**/*.test.ts" "src/**/*.spec.ts"` and `eslint --ext .ts,.tsx src`). Placing the contract test at `src/lib/__tests__/automations-templates.test.ts` guarantees automatic discovery by both `npm test` and `npm run lint`. Issue `#43` will relocate it cleanly later.
3. **Assumed — Backup directory placement outside `$TargetDir`:** Antigravity scans `~/.gemini/config/sidecars/` for `sidecar.json` files. To prevent Antigravity from loading backed-up configs as duplicate sidecars, `sync-automations.ps1` writes timestamped backups to the sibling directory `Join-Path (Split-Path $TargetDir -Parent) "sidecars-backups/<yyyyMMdd-HHmmss>"`.
4. **Assumed — `projectId` inheritance for newly added `pr-review-and-fix`:** Per Antigravity's Sidecars docs (`agentapi new-conversation` requires `projectId` in `config.json`), when `sync-automations.ps1` creates the new `pr-review-and-fix` entry in `config.json`, it copies the local `projectId` from an existing repo sidecar (`github-issue-implementation-plan-generator` or `plan-ready-issue-implementer`) if found, while never overwriting any existing `projectId` and never hardcoding a `projectId` in Git.

---

## NOTES (open canvas)

### Scoped File Matrix

| Action | File | Purpose |
| :--- | :--- | :--- |
| CREATE | `.agents/automations/README.md` | Harness-agnostic folder layout, placeholders, human air-gap sync workflow |
| CREATE | `.agents/automations/antigravity/github-issue-implementation-plan-generator/sidecar.template.json` | Sanitized Sidecar 1 (`:10` Planner) template |
| CREATE | `.agents/automations/antigravity/plan-ready-issue-implementer/sidecar.template.json` | Sanitized Sidecar 2 (`:30` Implementer) template |
| CREATE | `.agents/automations/antigravity/pr-review-and-fix/sidecar.template.json` | Sanitized Sidecar 3 (`:50` Reviewer & Fixer) template |
| CREATE | `.agents/automations/antigravity/sync-automations.ps1` | PowerShell 7 sync script with backup, JSON-safe rendering, `config.json` merge & validation |
| UPDATE | `AGENTS.md` | Add `.agents/automations/` to Layout; add sanitization & air-gap rules to Boundaries -> Never |
| UPDATE | `docs/agents/security.md` | Add `## Local Automation Configs & Human Air-Gap` section |
| UPDATE | `docs/agents/planning.md` | Add 2-tier plan verification rule & standardized evidence-first PR Body Contract |
| UPDATE | `.github/PULL_REQUEST_TEMPLATE.md` | Align template with evidence-first PR Body Contract (remove static `- [ ]` checkboxes) |
| UPDATE | `docs/AUTOMATION_WORKFLOW.md` | Sync `:10`/`:30`/`:50` schedules, Mermaid diagram, guard matrix, air-gap rule, Sidecar 3 full spec |
| CREATE | `src/lib/__tests__/automations-templates.test.ts` | 100% offline contract tests for templates, sanitization, least-privilege grants, sync script & PR template |

### Recommended Commit Message Template (per `.agents/commands/commit.md`)

```text
chore(automations): version harness-agnostic templates, PR contract, and Draft-PR review spec

Context:
- Added .agents/automations/ (README, sanitized Antigravity templates for Sidecars 1-3, PowerShell 7 sync script)
- Updated AGENTS.md, docs/agents/security.md, docs/agents/planning.md, docs/AUTOMATION_WORKFLOW.md, and .github/PULL_REQUEST_TEMPLATE.md
- Added offline contract tests in src/lib/__tests__/automations-templates.test.ts
```

*(Note: Sidecar 2 currently uses single-line `commit -m` per its live template; omit `(#45)` from the commit subject and PR title, and place `Closes #45` in the PR body. Issue `#48` will subsequently enable multi-line `Context:` bodies via `git commit -F`.)*

### Confidence Assessment

- **Estimated One-Pass Confidence Score:** **9.5 / 10**
- **Rationale:** Antigravity's live `sidecar.json` schema, `config.json` structure, and `command(regex:...)` permission rules were verified directly against official Antigravity documentation (`sidecars.md`, `permissions.md`) and existing repo files; all 11 target files have exact seams, explicit offline validation probes, zero external dependencies, and clear boundaries avoiding `#48` and runtime code.

---

## AMENDMENTS

*(Leave empty at creation; append dated entries if the plan changes post-approval.)*

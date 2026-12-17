# Planning & Issue Backlog

How work enters the repo as GitHub Issues, gets planned, and moves to PRs. Read this before creating issues, slicing epics, writing plans, or opening PRs.

## Precedence

`repo:` rules below override generic skill defaults (such as `.claude/plans/` paths or `gh label create` calls in `.agents/skills/`). `golden:` items apply where the repo is silent.

## Task Triage (Issue First vs. Do Now)

- `repo:` **Do Now (skip issue & PIV loop):** Tiny/mechanical changes — typo, rename, obvious 1-file fix with zero ambiguity.
- `repo:` **Issue First (`gh issue create`):** New features, multi-file refactors, API/schema changes, audit engine additions, or queued/later work.
- `repo:` **Bug with investigation:** Create or reference a GitHub Issue, then run `piv-investigate-issue` → `piv-implement-issue`.
- `repo:` **Large initiative / epic:** Run `plan-create-prd` → `plan-architecture` → slice into small vertical GitHub Issues (1 issue = 1 shippable PR).
- `golden:` **Follow-up work discovered mid-task:** Never leave silent `TODO`s or expand the current PR scope. File a linked follow-up GitHub Issue (`gh issue create`) referencing the current issue/PR.

## AI-Ready Issue Contract

Every planning issue must be self-contained so either a human, interactive agent, or autonomous planner sidecar can plan it without guessing:

1. **Goal** — User or system problem solved (1–3 sentences).
2. **Acceptance Criteria** — Verifiable `- [ ]` checklist of what "done" looks like.
3. **Scope & Seams** — Likely files/modules (`src/lib/...`, `src/types/audit.ts`, etc.) and relevant `docs/agents/*.md` helpers.
4. **Constraints** — Security (SSRF, timeouts), performance, offline test mocking, or compatibility limits.
5. **Dependencies** — `None` or `Depends on #<N>`.
6. **Out of Scope** — What explicitly must not change.

- `golden:` **Issue stays stable; plan evolves.** The Issue defines *what/why*; the Plan file defines *how*.
- `golden:` **One vertical slice per issue.** Split issues that touch unrelated subsystems before queueing.

## Labels & Autonomous Queue Rules

- `repo:` **GitHub CLI only:** Use `gh issue create|view|edit|comment` and `gh pr create` (never GitHub MCP).
- `repo:` **Never create labels:** Do not run `gh label create`. Only use pre-created labels defined in `docs/AUTOMATION_WORKFLOW.md`:
  - **Queueing (human or triaging agent):** `priority`, `ready-for-plan`
  - **Lifecycle (automation-owned — do not set manually unless recovering a failed run):** `planning-in-progress`, `plan-ready`, `in-progress`, `implemented`, `automation-failed`
- `repo:` **Auto-pickup awareness:** The Planner sidecar (`docs/AUTOMATION_WORKFLOW.md`) picks open unplanned issues in priority order (`priority` + `ready-for-plan` → `priority` → `ready-for-plan` → any open unplanned issue, oldest first).
  - Do **not** open vague half-baked draft issues in GitHub if you do not want the Planner sidecar to pick them up.
  - When creating a chain of dependent issues (`Depends on #<N>`), create prerequisite issues first (lower issue numbers) so FIFO ordering respects dependencies.
  - *Deferred option:* If you later want an explicit opt-in gate (requiring `ready-for-plan`), see `docs/decisions/001-autonomous-queue-opt-in-gate.md`.

## Plans, Branches & PRs

- `repo:` **Canonical plan path:** `.agents/plans/issue-<N>-<slug>.md` (overrides generic `.claude/plans/`).
- `repo:` **Branch naming:** `feat/issue-<N>-<slug>` or `fix/issue-<N>-<slug>`.
- `repo:` **PR title & linking:** Use `<type>: <concise summary>` for PR titles **without** `(#<N>)` (GitHub squash-merge appends `(#<PR>)` automatically). Put `Closes #<N>` (or `Fixes #<N>`) in the PR/commit **body** so merging closes the issue and unblocks the single-PR pipeline.
- `repo:` **Validation before PR:** `npx tsc --noEmit --incremental false`, `npm test`, `npm run lint`, and `npm run build` (see `docs/agents/stack.md`).
- `repo:` **2-Tier Plan Verification Rule:** Every plan in `.agents/plans/issue-<N>-<slug>.md` must split verification into:
  - **Agent-Runnable Verification** — local CLI checks, offline probes, and DevTools checks executed by the implementing agent.
  - **External / Manual Owner Steps** — `Before Merge` / `After Merge` steps (or `None`), carried forward into the PR's `## Manual Owner Actions` section.
- `repo:` **Standardized Evidence-First PR Body Contract:** [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) is the single source of truth for PR body headings and structure across both human and autonomous PRs. Follow its exact headings while honoring these evidence-first rules:
  - Link the issue with `Closes #<N>` under `## Linked Issue`.
  - Include concrete `Context:` bullets under `## Context (AI Layer & Docs)` whenever `AGENTS.md`, `docs/`, or `.agents/` change (so squash-merges preserve `Context:` on `main`), or `- None` otherwise.
  - Record actual validation commands executed plus concrete pass counts/results (**no** static `- [ ]` CI checkboxes).
  - Under `## Manual Owner Actions`, carry forward `### Before Merge` and `### After Merge` external steps from the plan (including `pwsh -File .agents/automations/antigravity/sync-automations.ps1` under `### After Merge` whenever `.agents/automations/` changes), or `- None`.
  - Provide concise, evidence-first AI assistance disclosure (no static `- [ ]` checkboxes).

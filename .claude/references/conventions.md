# Repository Conventions Reference

This thin adapter bridges installed `piv-*` skills (`piv-commit`, `piv-create-pr`) to the repository's vendor-neutral Single Source of Truth (SSOT) files:
- Global rules: `AGENTS.md`
- On-demand helper guides: `docs/agents/`
- Commit standard: `.agents/commands/commit.md`
- PR body template: `.github/PULL_REQUEST_TEMPLATE.md`
- Planning, branch, & PR workflow: `docs/agents/planning.md`

Do not duplicate or diverge from those SSOT files here; always read and follow them directly.

## commit

Read and follow `.agents/commands/commit.md` strictly (including its Reserved / Workflow Commit Prefixes table). Every commit is enforced locally by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`.

## pr

Read and follow `.github/PULL_REQUEST_TEMPLATE.md` strictly (including all HTML guidance comments) and `docs/agents/planning.md` (for PR title, branch naming, and 2-tier verification rules). PR hygiene is enforced in CI by `scripts/validate-pr-hygiene.mjs`.

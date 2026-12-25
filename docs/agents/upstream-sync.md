# Upstream Custom Commands & Specialist Agents Sync

Manifest, override policy, harness adapter map, and update log for `.agents/commands/` and `.agents/agents/`. Read this before syncing from upstream or adding new commands/agents.

## Policy (Mirror-Unless-Broken + Vendor-Neutral SSOT)

1. **Vendor-neutral SSOT:** `.agents/commands/*.md` and `.agents/agents/*.md` are the single source of truth across all AI coding harnesses (Claude Code, Codex, Antigravity, Cursor, Copilot). Never duplicate prompt bodies into harness-specific folders.
2. **Mirror-Unless-Broken:** Keep synced upstream files **byte-for-byte verbatim** by default. Only carry a local patch when upstream actively breaks or contradicts this repository (e.g., non-existent monorepo paths, broken hardcoded label hooks, or enforced commit rules). Do **not** patch tool preferences that `AGENTS.md` already overrides (such as Context7 / Exa MCP).
3. **Keep generic agents portable:** When fixing an upstream agent that was coupled to Archon's repo (such as `triage-agent.md`), make it discover repo conventions dynamically (`gh label list`, `AGENTS.md`) rather than hardcoding `eshop-trust-checker`-only identifiers.

## Upstream Baseline

- **Repository:** `https://github.com/coleam00/Archon`
- **Branch:** `dev`
- **Last synced commit:** `9fccc7163e944dfdade922bf48f4a9d38598393f` (`2026-12-21`)
- **Initial import commit:** `605e5eea` (`2026-11-05`)

## Tracked Custom Agents (`.agents/agents/`)

Load a specialist persona on demand by reading `.agents/agents/<name>.md` and passing it into your harness's subagent mechanism (pick a lighter/faster tier for read-only exploration and a stronger reasoning tier for deep code, error, type, or test review).

| Local Path | Upstream Path (`.claude/agents/`) | Sync Mode | Suggested Tier | Local Diff / Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `.agents/agents/code-reviewer.md` | `code-reviewer.md` | `verbatim-mirror` | Strong (`pro`/high) | None — high-confidence (`>=80`) diff/file code review |
| `.agents/agents/code-simplifier.md` | `code-simplifier.md` | `verbatim-mirror` | Strong (`pro`/high) | None — advisory clarity & simplification analysis |
| `.agents/agents/codebase-analyst.md` | `codebase-analyst.md` | `verbatim-mirror` | Fast (`flash`) | None — read-only code & data-flow tracing (`file:line`) |
| `.agents/agents/codebase-explorer.md` | `codebase-explorer.md` | `verbatim-mirror` | Fast (`flash`) | None — read-only file discovery & pattern extraction |
| `.agents/agents/comment-analyzer.md` | `comment-analyzer.md` | `verbatim-mirror` | Fast (`flash`) | None — JSDoc/comment accuracy & rot audit |
| `.agents/agents/docs-impact.md` | `docs-impact.md` | `minimal-patch` | Fast (`flash`) | Replaces Archon `packages/docs-web/` & `.claude/*` paths with `docs/` & `.agents/*` |
| `.agents/agents/pr-test-analyzer.md` | `pr-test-analyzer.md` | `verbatim-mirror` | Strong (`pro`/high) | None — pragmatic behavioral test coverage review |
| `.agents/agents/silent-failure-hunter.md` | `silent-failure-hunter.md` | `verbatim-mirror` | Strong (`pro`/high) | None — swallowed error & fallback audit |
| `.agents/agents/triage-agent.md` | `triage-agent.md` | `minimal-patch` | Fast (`flash`) | Removed Claude-only `hooks:` & rigid enforcement; hybrid discover-first (`gh label list` + `AGENTS.md`) with 4-axis reference rubric & fresh-repo bootstrap guidance |
| `.agents/agents/type-design-analyzer.md` | `type-design-analyzer.md` | `verbatim-mirror` | Strong (`pro`/high) | None — type encapsulation & invariant rating |
| `.agents/agents/web-researcher.md` | `web-researcher.md` | `verbatim-mirror` | Fast (`flash`) | None — `AGENTS.md` precedence handles Context7 / Exa MCP |

## Tracked Custom Commands (`.agents/commands/`)

| Local Path | Upstream Path (`.claude/commands/`) | Sync Mode | Local Diff / Purpose |
| :--- | :--- | :--- | :--- |
| `.agents/commands/commit.md` | `commit.md` | `repo-owned` | Heavily customized SSOT for Pre-1.0 `release-please`, reserved workflow prefixes, `git commit -F .gh-commit-body.md`, mandatory `Context:` bullets, enforced by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs` |
| `.agents/commands/create-command.md` | `create-command.md` | `minimal-patch` | Vendor-neutral phrasing & `.agents/commands/` output path instead of Claude-specific `.claude/commands/` |
| `.agents/commands/execution-report.md` | `validation/execution-report.md` | `minimal-patch` | De-Archonized (`Architecture & Convention Observations` instead of monorepo `mock.module()`); targets `.agents/execution-reports/` |
| `.agents/commands/handoff.md` | `handoff.md` | `minimal-patch` | 1-line example swap (`src/lib/api.ts` instead of `packages/web/src/hooks/useSSE.ts`) |
| `.agents/commands/review-doc.md` | `review-doc.md` | `minimal-patch` | Adds missing 4-line YAML frontmatter (`description`, `argument-hint`); body is verbatim upstream |
| `.agents/commands/system-review.md` | `validation/system-review.md` | `minimal-patch` | De-Archonized (removes `.claude/commands/{plan-feature,execute}.md` & monorepo refs); targets `.agents/system-reviews/` |

## Harness Adapter Wiring (Zero Duplication)

| Harness | Adapter File(s) | How It Connects to SSOT |
| :--- | :--- | :--- |
| **Antigravity / Gemini** | `.agents/skills.json` -> `.gemini/skills/<name>/SKILL.md` | Registers `.gemini/skills` as workspace skills; each `SKILL.md` is a `<=35`-line thin pointer to `.agents/commands/<name>.md` |
| **Claude Code** | `CLAUDE.md` (`@AGENTS.md`), `.claude/references/conventions.md` | Points `piv-commit` / `piv-create-pr` to `.agents/commands/commit.md` and `.github/PULL_REQUEST_TEMPLATE.md` |
| **GitHub Copilot** | `.github/copilot-instructions.md` | Thin pointer to `AGENTS.md` and `docs/agents/` |
| **Codex / Cursor / Other** | `AGENTS.md`, `.agents/skills/` (`skills-lock.json`) | Reads `AGENTS.md` and installed skills directly |

## Intentionally Skipped Upstream Files

Do not import these on routine syncs unless the repository architecture changes:

| Upstream Path | Category | Reason Skipped |
| :--- | :--- | :--- |
| `.claude/agents/sdk-verifier.md` | Agent | Specific to `@anthropic-ai/claude-agent-sdk` apps |
| `.claude/agents/rulecheck-agent.md` | Agent | Hardwired to Archon `bun`, monorepo `packages/*/src`, `.claude/worktrees/`, and Archon shell hook scripts; covered by `rules-check-drift` + `piv-review-changes` |
| `.github/agents/*.agent.md` (3 files) | Copilot Agents | Duplicate copies of `codebase-analyst`, `codebase-explorer`, and `web-researcher` |
| `.claude/commands/prime{,-backend,-frontend}.md` | Commands | Archon monorepo/`bun` originals; superseded by `coleam00/skills` (`prime-codebase`, `prime-backend`, `prime-frontend`) |
| `.claude/commands/prime-{isolation,workflows}.md` | Commands | 100% Archon internal subsystems (`packages/isolation/`, `packages/workflows/`) |
| `.claude/commands/{plan-feature,execute,validate}.md` | Commands | Archon monorepo/`bun`/Biome originals; superseded by `coleam00/skills` (`piv-plan-implementation`, `piv-implement`, `piv-validate`) |
| `.claude/commands/github_bug_fix/{rca,implement-fix}.md` | Commands | Archon originals; superseded by `coleam00/skills` (`piv-investigate-issue`, `piv-implement-issue`) |
| `.claude/commands/validation/{code-review,code-review-fix}.md` | Commands | Archon originals; superseded by `coleam00/skills` (`piv-review-changes`, `piv-fix-review-findings`) |

## Sync Procedure (For Future Runs)

1. Check upstream commits since the pinned SHA:
   ```bash
   gh api "repos/coleam00/Archon/commits?sha=dev&path=.claude/agents&per_page=10" --jq '.[] | "\(.sha[0:8]) \(.commit.committer.date) \(.commit.message | split("\n")[0])"'
   gh api "repos/coleam00/Archon/commits?sha=dev&path=.claude/commands&per_page=10" --jq '.[] | "\(.sha[0:8]) \(.commit.committer.date) \(.commit.message | split("\n")[0])"'
   ```
2. Sparse-clone `coleam00/Archon` (`dev`) into a temporary scratch directory and diff each tracked file (`git diff --no-index --ignore-cr-at-eol`).
3. Apply upstream improvements while preserving `minimal-patch` and `repo-owned` invariants (never overwrite `.agents/commands/commit.md` rules or re-introduce Archon-only paths/labels).
4. Update the **Upstream Baseline** SHA and append a row to **Sync Log** below, then run `npm test`, `npx tsc --noEmit --incremental false`, and `npm run lint`.

## Sync Log

| Date | Upstream SHA | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| `2026-11-05` | *(pre-`4a52ec91`)* | Initial import (`605e5ee`) | Imported 11 universal agents + 6 workflow commands into `.agents/`; pruned Archon monorepo commands. |
| `2026-12-22` | `9fccc716` | Parity audit + SSOT hardening | Confirmed 0 missed upstream changes across all 17 tracked files; slimmed remaining 5 `.gemini/skills/*/SKILL.md` duplicates to thin shims; added `.agents/skills.json`; added frontmatter to `review-doc.md`; upgraded `triage-agent.md` to hybrid discover-first + 4-axis reference rubric; added `tests/governance/agents-and-commands.test.ts` and this manifest. |

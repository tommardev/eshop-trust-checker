---
description: Create an atomic commit for current changes
---

# Commit Changes

## Process

### 1. Review Changes

```bash
git status
git diff HEAD
git diff --stat HEAD
```

Check for new untracked files:
```bash
git ls-files --others --exclude-standard
```

### 2. Stage Files

Add the untracked and changed files relevant to the current work.

**Do NOT stage:**
- `.env` or credential files
- Large binary files
- Files unrelated to the current task

### 3. Create Commit

Write an atomic commit message with a conventional commit tag:

- `feat:` — New capability or feature
- `fix:` — Bug fix
- `refactor:` — Code restructure without behavior change
- `docs:` — Documentation only
- `test:` — Test additions or fixes
- `chore:` — Build, tooling, or maintenance changes
- `ci:` — CI/CD workflow changes
- `perf:` — Performance improvement
- `style:` — Code style or formatting only (no logic change)

**Pre-1.0 SemVer Impact (`release-please`):**
- `feat:` / `fix:` → **PATCH** bump (`0.1.0` → `0.1.1`)
- `chore:`, `docs:`, `ci:`, `test:`, `refactor:`, `perf:`, `style:` → **no version bump**
- **Forbidden unless explicitly requested by a human (`ALLOW_RELEASE_DIRECTIVE=1`):** `!` (e.g. `feat!:`), `BREAKING CHANGE:` / `BREAKING-CHANGE:` footers (trigger a Pre-1.0 MINOR bump), and `Release-As:` footers (reserved for human-initiated wave milestones).
- **Never manually bump** `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or hand-edit `CHANGELOG.md` in feature/fix commits.

**Header rules:**
- Format: `<tag>(<scope>): <description>` (or `<tag>: <description>` without scope).
- Scope (optional): lowercase kebab-case (`[a-z0-9-]+`), e.g., `auth`, `api`, `scoring`, `ci`, `plan`, `review`.
- Description: **10–72 characters** (trimmed).
- **No parenthesized issue/PR references in the subject line** (`(#123)`, `(Closes #48)`, `(Fixes #48)`, `(Resolves #48)`). Move issue references to the body or footer so GitHub squash-merge and `release-please` do not produce duplicate `(#N)` changelog links.

**Reserved / Workflow Commit Prefixes:**

| Workflow | Required Subject Prefix / Format | Notes |
| --- | --- | --- |
| Implementation plan (`.agents/plans/issue-<N>-<slug>.md`) | `docs(plan): add implementation plan for issue #<N>` | Issue #61 will update this single row to `chore(plan):` once merged. |
| PR review remediation (single-pass fix after review) | `fix(review): <concise summary>` | PR Review & Fix automation's Crash Guard (`git log origin/main..HEAD --format=%s`) relies on this literal `fix(review):` prefix. |

**Commit message format (enforced by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`):**
```text
tag(scope): concise description of what changed

Required body explaining WHY this change was made and WHAT changed
(minimum 30 non-whitespace characters; use concise bullets for
multi-file diffs).

Context:
- Required bullet(s) whenever staged files touch AGENTS.md, docs/, or .agents/

[Optional footer: Closes #123]
```

**Benchmark example (`0bd9b96` style):**
```text
fix(ci): harden preview smoke triggers, commit status, and auth route

Address PR #42 fresh-eyes review findings before merge:
- Add Vercel-recommended repository_dispatch trigger alongside deployment_status.
- Scope x-vercel-protection-bypass strictly to this project's Vercel hosts.

Context:
- Updated docs/PR_CHECKS_AND_PREVIEW_ROADMAP.md Iteration Log for Issue #15.
```

**How to run the commit (multi-line safe):**
Write the full multi-line commit message to a gitignored file (`.gh-commit-body.md`, covered by `.gitignore`'s `.gh-*-body.md` rule) and commit using `-F`:
```bash
git commit -F .gh-commit-body.md
```
- **Never** use single-line `git commit -m "..."` with stripped newlines or title-only messages.
- **Never** pass `--no-verify` to bypass `.githooks/commit-msg`.

### 4. Capture AI Context Changes

Whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/` (including `.agents/automations/`, `.agents/plans/`, `.agents/commands/`, `.agents/rules/`, and `.agents/skills/`), you **MUST** include a standalone `Context:` heading line followed by at least one `- ...` bullet line:

```text
feat(api): add retry logic for external requests

Add exponential backoff when third-party HTTP requests fail so transient
network blips do not abort the full e-shop audit.

Context:
- Updated AGENTS.md with timeout conventions
- Added .agents/commands/audit.md

Fixes #42
```

- **Standalone heading + bullets required:** Inline prose such as `Context: Updated AGENTS.md...` or empty bullets (`- `) are rejected by `.githooks/commit-msg` (`scripts/validate-commit-msg.mjs`).

**What counts as AI context changes:**
- `AGENTS.md` — global rules changes
- `docs/` — architecture, workflow, governance, or `docs/agents/` helper docs
- `.agents/` — `.agents/automations/`, `.agents/plans/`, `.agents/commands/`, `.agents/rules/`, `.agents/skills/`

**Why this matters:** Your git log is long-term memory. Future agents and sessions use `git log` to understand project history. If context changes aren't captured in commits, the AI layer's evolution becomes invisible — you lose the ability to trace WHY a rule exists or WHEN a command was added.

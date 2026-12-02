# Repository Conventions Reference

This file bridges Claude-based skills (such as `piv-commit`) to the repository's single source of truth:
- Global rules: `AGENTS.md`
- On-demand helper guides: `docs/agents/`
- Commit standard: `.agents/commands/commit.md`

Do not duplicate or diverge from those files; defer directly to `.agents/commands/commit.md` for all commit formatting rules.

## commit

Follow `.agents/commands/commit.md` strictly. Every commit is validated locally by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`:

- **Header:** Use one of the 9 Conventional Commit tags (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`, `perf`, `style`), optional lowercase kebab-case scope (`[a-z0-9-]+`), and a 10–72 character description. Never put parenthesized issue/PR references (`(#<N>)`, `(Closes #<N>)`, `(Fixes #<N>)`) in the subject line.
- **Pre-1.0 SemVer safety:** Forbid `!`, `BREAKING CHANGE:`, `BREAKING-CHANGE:`, and `Release-As:` unless `ALLOW_RELEASE_DIRECTIVE=1` is explicitly set by a human. Never manually bump `"version"` in `package.json`, `package-lock.json`, `.release-please-manifest.json`, or hand-edit `CHANGELOG.md`.
- **Required body:** Always include a blank line after the header followed by a concise WHY/WHAT body (at least 30 non-whitespace characters; use concise bullets for multi-file diffs).
- **Conditional `Context:` block:** Whenever staged files touch `AGENTS.md`, `docs/`, or `.agents/` (not only `.claude/`), include a standalone `Context:` heading line followed by at least one `- ...` bullet line (inline `Context: ...` prose is rejected).
- **Multi-line commit handoff:** Write the message to `.gh-commit-body.md` (gitignored via `.gh-*-body.md`) and run `git commit -F .gh-commit-body.md`. Never pass `--no-verify` and never collapse multi-line commits into single-line `-m`.

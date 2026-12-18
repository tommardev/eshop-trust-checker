---
name: commit
description: Create an atomic commit for current changes
---

# Commit Changes

Read and follow `.agents/commands/commit.md` strictly before staging or committing.

`.agents/commands/commit.md` is the repository's vendor-neutral Single Source of Truth (SSOT) for staging rules, Conventional Commit tags, Pre-1.0 SemVer safety, Reserved / Workflow Commit Prefixes, multi-line `git commit -F` handoff, and conditional `Context:` blocks.

All commits are enforced locally by `.githooks/commit-msg` -> `scripts/validate-commit-msg.mjs`.

Do not duplicate or diverge from `.agents/commands/commit.md` in this shim.

## Summary

<!-- 1-3 bullets explaining what this PR does and why -->

## Linked Issue

Closes #

## What Changed

- 

## Context (AI Layer & Docs)

<!-- Required when changing AGENTS.md, docs/, or .agents/ so GitHub squash-merges preserve Context: on main. Replace "- None" with concrete WHY/WHAT bullets when those paths change. -->
Context:
- None

## Validation

<!-- List actual commands executed and concrete evidence (pass counts, build result, probes). Do not use static CI checkboxes. -->
- `npx tsc --noEmit --incremental false`:
- `npm run lint`:
- `npm test`:
- `npm run build`:
- Offline test mocks: Confirmed (external network, DNS, TLS, and HTTP calls mocked)
- Preview URL: None (or Vercel Preview URL + smoke result)

## Reviewer Focus (Critical / High)

<!-- Up to 5 high-signal file:line items requiring maintainer attention (including security/SSRF/auth boundaries and any plan deviations), or None -->
- None

## Manual Owner Actions

<!-- External or post-merge steps the repo owner must perform (e.g., syncing local automations, Vercel/GitHub settings), or None -->
### Before Merge
- None

### After Merge
<!-- Required when modifying .agents/automations/**: replace "- None" with `pwsh -File .agents/automations/antigravity/sync-automations.ps1` so local automations are synced after merge. -->
- None

## Follow-Up Issues

- None (or list `#<N>` for any discovered follow-up work)

## AI Assistance Disclosure

<!-- Evidence-first disclosure (no static checkboxes). -->
- AI Assistance Used: Yes / No (specify tool/workflow if applicable)
- Review & Verification: Local and CI checks executed (specify pass status); Human review: Complete / Pending

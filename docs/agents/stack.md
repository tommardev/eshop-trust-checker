# Stack and Toolchain

Languages, frameworks, runtimes, and dependencies for `eshop-trust-checker`. Documented at major/minor compatibility level; see [`package.json`](../../package.json) as the single source of truth for exact/patch versions.

## Languages & Runtimes

- **TypeScript:** 5.6.x (`tsconfig.json`)
  - Target: `es2020`; lib: `dom`, `dom.iterable`, `esnext` (`allowImportingTsExtensions: true`, `downlevelIteration: true`)
  - Module resolution: `bundler`
  - Strict type checking enabled (`strict: true`, `noEmit: true`)
  - Path alias: `@/*` → `./src/*`
- **Node.js:** Node.js 24 LTS (`24.x`, unflagged native TypeScript execution for `node --test`; aligned across `engines.node`, CI, Vercel, and `@types/node` `24.x`)

## Framework & UI

- **Framework:** Next.js 15.5.x (App Router architecture)
- **UI Runtime:** React 18.x, React DOM 18.x
- **Styling:** Tailwind CSS 3.4.x, PostCSS 8.5.x, Autoprefixer 10.x
- **Icons:** `lucide-react` 0.577.x

## Domain & Analysis Engines

- **HTML Parsing & Extraction:** `cheerio` 1.x
- **Network & Fetch:** Native `fetch` with `AbortController` (timeouts: 2.5s–4s)
- **Data & Caches:** Local static JSON caches in `src/data/`: `vvtat-blocked-cache.json`, `jar-entities-cache.json`, and `lb-flagged-cache.json`

## Hosting & Deployment

- **Runtime Constraints:** Requires a Node.js serverless or container runtime (`export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`) because API routes depend on `node:tls`, `node:dns/promises`, and `node:net`. Edge runtime (`runtime = 'edge'`) and static export (`output: 'export'`) are unsupported.
- **Live Deployment & Config Inventory:** See `docs/REPO_AND_HOSTING_CONFIG.md` for the connected hosting provider, live production URL, PR preview setup, configured secrets/env vars status, and active CI workflows (do not re-prompt for already-configured hosting or secrets).

## Commands

- Install dependencies: `npm install`
- Development server: `npm run dev`
- Run unit tests: `npm test`
- Typecheck: `npx tsc --noEmit --incremental false` (clean non-incremental check for CI/validation; `npx tsc --noEmit` also works locally)
- Lint code: `npm run lint`
- Build application: `npm run build`
- Start production server: `npm run start`
- Restore agent skills: `npx skills experimental_install --yes`

> Note: `.agents/skills/piv-validate/SKILL.md` is gitignored via `.gitignore` (restored locally with `npx skills experimental_install --yes`), so `docs/agents/stack.md` and `docs/agents/testing.md` remain the committed source of truth.

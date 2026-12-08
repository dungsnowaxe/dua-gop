# Monorepo workspace layout with pnpm workspaces

The initial stack spec (`docs/duagop-stack.md` §2) proposed a single-package layout for the web SPA and Cloudflare Worker. We decided to use a lightweight `pnpm` workspaces monorepo (`apps/web`, `apps/api`, `packages/core`, `packages/shared`, `e2e`) instead, because we plan to manage web, backend, and a future mobile app in one GitHub repository and share pure domain logic (such as date/money formatting, splits, standing, and VietQR payload generation) and Zod schemas across all three without copying code.

## Considered Options

- **Single package (`src/core`, `src/shared`, `src/server`, `src/web`)**: Simpler initial Vite + Cloudflare setup, but mixes DOM/Solid, Cloudflare Worker, and pure domain TypeScript configurations in one package and does not scale cleanly once a mobile app joins the repo.
- **Monorepo with Turborepo/Nx**: Unnecessary orchestration overhead for four small packages; can be added later if build times grow.

## Consequences

- **Single-Worker production model is preserved**: `apps/web` builds static SPA assets into `apps/web/dist/client`, and `apps/api/wrangler.jsonc` serves that directory as static assets (`not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*", "/hooks/*"]`). Deployment still produces one Cloudflare Worker on `duagop.lavenxsnow.com`.
- **Hard package boundaries**: `@duagop/core` has zero web or server dependencies and is directly consumable by `apps/web`, `apps/api`, and any future `apps/mobile`.
- **Browser tests separated from Workers Builds**: `pnpm test` runs only `@duagop/core` (Node) and `@duagop/api` (`@cloudflare/vitest-plugin`) so Cloudflare Workers Builds stays browser-free; `pnpm test:ui` (Vitest Browser Mode) and `pnpm test:e2e` (Playwright) run locally and on GitHub Actions.

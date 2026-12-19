# Dưa Góp (`duagop`) — stack spec (decided)

**Author:** Steve (tech lead) · **Date:** 2026-12-07 (Asia/Saigon) · **Status:** Decided. Hand this to coding agents (Justin on frontend, cloud agents on the rest).
**Build status:** The workspace scaffold exists; see [ADR 0001](adr/0001-monorepo-workspace-layout.md). The mobile and desktop drafts are approved as design direction; review missing flows separately before building them.
**Product rules:** [`duagop-v1.md`](duagop-v1.md) remains the product source of truth (data model, ledger maths, VietQR memo rules, entitlements, privacy, milestones). This file is the stack and implementation source of truth. They are aligned as of 2026-12-07 (see below).

### Alignment with `duagop-v1.md`

This file and [ADR 0001](adr/0001-monorepo-workspace-layout.md) govern implementation. The product spec governs user-visible behavior. The product review confirmed Solid 2, `duagop.lavenxsnow.com`, invite-only launch, passkeys after M0, local VietQR by default, and disclosure of 7-day backups. Confirm any remaining conflicts that affect ledger behavior before implementation. The product review confirmed partial payments with a remaining balance; §5’s one-live-settlement assumption is not a complete allocation design. Resolve the product rules before revising the ledger schema.

A short brainstorm that led to these decisions is archived at `/workspace/specs/.archive/duagop-stack-brainstorm-2026-12-07.md`. Do not treat the archive as current.

---

## 0. Decision summary

| Area | Decision | Why |
| --- | --- | --- |
| Repo | Private GitHub repo `duagop` under Dũng's account | Snow's choice. Matches v1 §9. Playwright then runs as a required GitHub Actions check |
| CI / deploy | Cloudflare Workers Builds from that GitHub repo. Gate is `pnpm build`. Deploy command is `pnpm deploy:ci`, which exits unless `WORKERS_CI=1`. No manual deploys, no local `deploy` script | Same pattern as Bé Chơi. A failing lint, typecheck, or test must not ship |
| Plan | Workers **Free**. 10 ms CPU per request. D1 Time Travel **7 days**. One cron trigger for all jobs | Snow's choice. Move to Paid only if the Google OAuth callback (measured in M0) trips the CPU limit |
| Domain | `https://duagop.lavenxsnow.com` | No `duagop.app` for now |
| Email | Resend, from `lavenxsnow.com` or a subdomain | Cloudflare Email Sending to arbitrary recipients needs Paid |
| Google OAuth redirect | `https://duagop.lavenxsnow.com/api/auth/callback/google` | Locked. Local dev also needs `http://localhost:<port>/api/auth/callback/google` |
| Runtime | One Worker: Hono under `/api/*` and `/hooks/*`, static assets serve the SPA (`not_found_handling: "single-page-application"`) | Asset navigations are free; only API, hooks, and cron cost a Worker invocation |
| Frontend | Solid 2 (stable 2.0.x) + `@solidjs/router` 2.0 + Vite + `@solidjs/vite-plugin` + Panda CSS + Park UI recipes. Pin exact versions. Follow the readiness rules in §3 | Snow's pick |
| Validation | Zod 4 schemas in `src/shared`, used by the API and by native HTML forms | One language across the boundary. Do not use TanStack Form (Solid 2 adapter is alpha) |
| Database | One D1 database, Drizzle **0.45.x** (not the 1.0 rc). Migrations apply only in the CI deploy step | Near-zero cost, local Miniflare, unique indexes are enough for the ledger |
| Ledger | Append-only `payment` rows. Edit = void + re-enter. `paid_through` / `next_due` are derived. Partial unique index: one live settlement per period. Integer minor units. Idempotency keys | D1 has no interactive transactions; constraints plus one `db.batch()` are the atomic unit |
| Auth | Better Auth, Google + Resend magic link (900 s, confirm page). **Only owners sign in.** Members never sign in; their only surface is the read-only share link | Snow's framing. Schema may keep `claimed_user_id` for a later "claim my share", unused in v1 |
| Share links | Stateless HMAC tokens. Revocable, rotatable, not stored in the clear. Share routes ignore cookies | Tokens stay secrets even if the DB is dumped |
| Signup gate | `public_signup` flag, enforced in a Better Auth `databaseHooks.user.create.before` hook | Flipping it needs no schema change. Seeded off for launch (§11) |
| VietQR | Generated in-app (payload + client-side SVG). Golden test vectors. Snow scans one real code in M3. `img.vietqr.io` behind `VIETQR_MODE=remote` | Avoids sending the owner's bank details to a third-party image host |
| Bank feed | Not in v1. Reserve an inbox table, an inline matcher, and the single-cron sweep. Match memo + amount only. First billing cycle is suggest-only | Seams now, feature later |
| Tooling | pnpm (exact `packageManager`), Node 26 via mise + `.node-version`, oxlint (type-aware) + oxfmt, Vitest 5 + `@cloudflare/vitest-plugin`, Playwright | Matches Snow's toolchain. oxfmt is still 0.x / beta |

**Rejected (compact):** React / React Router framework mode / Next (vinext) / Astro — Snow picked Solid 2, and the app is logged-in and interactive, so SSR adds cost and no SEO value. Kysely or raw SQL as the only access layer — Drizzle gives one schema for auth and business tables. Postgres via Hyperdrive/Neon — unique indexes plus `db.batch()` cover this workload; keep the schema portable (standard SQL, integer money, no SQLite-only tricks) in case that changes. Better Auth organization plugin — own `account` / `account_member` / `signup_invite` tables, as in v1 §3. Cloudflare Queues for the bank inbox — the inbox table plus `waitUntil` plus the single cron is enough. Cloudflare Email Sending — beta, and arbitrary recipients need Paid. Passkeys in M0 — turn on right after M0, no rewrite. A standing staging environment — no payoff at one-owner scale; optional per-branch Previews only.

Starting pins as of 2026-12-07 (npm `latest` unless noted). Re-check and pin **exact** versions at scaffold:

`solid-js` / `@solidjs/web` 2.0.5 · `@solidjs/router` 2.0.1 · `@solidjs/vite-plugin` 3.0.1 · `@pandacss/dev` 2.6.0 · `@park-ui/panda-preset` 0.43.1 · `@ark-ui/solid` 6.0.0-next.0 (`next` tag; `latest` is 5.x and is Solid 1 — do not use) · `hono` 4.13.23 · `drizzle-orm` 0.45.4 · `drizzle-kit` 0.31.11 · `better-auth` 1.7.30 · `wrangler` 4.171.1 · `vite` 8.4.1 · `zod` 4.6.7 · `oxlint` 1.97.0 · `oxfmt` 0.82.0 · `vitest` 5.1.2 · `@cloudflare/vitest-plugin` 1.10.4 · `@cloudflare/vite-plugin` 1.72.1 · `@playwright/test` 1.65.2 · `lucide` 1.88.0 · `vite-plugin-pwa` (pin latest at scaffold)

---

## 1. Architecture

One Worker, one D1, one domain. The browser talks to `/api/*`. Share visitors hit `/s/:token` (SPA shell) and then `/api/share/:token` (no cookie). Bank providers (later) POST `/hooks/bank/*`. A single cron dispatches every scheduled job.

```mermaid
flowchart LR
  subgraph clients [Clients]
    Owner["Owner PWA<br/>Solid 2 SPA"]
    Member["Member<br/>read-only /s/:token"]
    Bank["Bank feed later<br/>SePay or Casso"]
  end
  subgraph worker [Cloudflare Worker — duagop]
    Assets["Static assets<br/>SPA + PWA"]
    Hono["Hono<br/>/api/* /hooks/*"]
    Cron["One cron<br/>*/5 * * * *"]
  end
  D1[(D1 — ledger, auth, inbox)]
  Resend[Resend]
  Owner -->|"navigations: free assets"| Assets
  Owner -->|"XHR /api/*"| Hono
  Member --> Assets
  Member -->|"/api/share/:token, no cookie"| Hono
  Bank --> Hono
  Hono --> D1
  Cron --> D1
  Hono --> Resend
```

**Routing rules** (`wrangler.jsonc`):

- `assets.not_found_handling`: `"single-page-application"`.
- `assets.run_worker_first`: `["/api/*", "/hooks/*"]`. Everything else, including `/s/:token` and `/signin/verify`, is the SPA shell.
- Compatibility date ≥ `2025-04-01` so navigations do not invoke the Worker.
- `workers_dev`: false once the custom domain is attached. Host: `duagop.lavenxsnow.com`.
- Observability enabled. One D1 binding, `DB`. One cron: `*/5 * * * *` (see §9).
- `nodejs_compat` (or the current equivalent flag) on, Better Auth needs it.

Local dev is `vite dev` with both `@cloudflare/vite-plugin` and `@solidjs/vite-plugin`, against a Miniflare D1. Confirm this composition at scaffold; there is no official Solid + Cloudflare C3 template.

---

## 2. Repo layout and scripts

> **Superseded (2026-12-08):** The repository uses a lightweight `pnpm` workspaces monorepo (`apps/web`, `apps/api`, `packages/core`, `packages/shared`, `e2e`) instead of a single package so web, backend, and a future mobile app can share `@duagop/core` and `@duagop/shared` while still deploying as one Cloudflare Worker. See [ADR 0001](./adr/0001-monorepo-workspace-layout.md).

One package, not a monorepo.

```
src/core/          pure domain: money, CivilDate, periods, splits, standing, memo, VietQR payload
                   imports nothing from server or web
src/shared/        Zod 4 schemas and types used by both sides
src/server/        Hono app, Better Auth factory, repos, hooks, cron dispatcher
src/web/           Solid 2 SPA, Panda tokens/recipes, Park/Ark wrappers, PWA shell
migrations/        Drizzle-generated SQL, committed
test/              vitest (core + worker) and Playwright e2e
scripts/deploy-ci.mjs
```

Import boundaries, enforced by oxlint `no-restricted-imports`:

- `src/core` imports nothing from `server`, `web`, or `shared` UI types.
- `src/web` must not import `src/server` except types (prefer `src/shared`).
- Route handlers must not import the raw `db`. They receive an `AccountScope` from middleware. Repos always add `account_id = ?`.

Required `package.json` scripts (names are contract):

```jsonc
{
  "packageManager": "pnpm@<exact>",
  "scripts": {
    "dev": "vite dev",
    "lint": "oxlint --type-aware && oxfmt --check .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "check:schema": "/* fail if drizzle-kit generate would write a diff */",
    "build:app": "vite build",
    "check:pwa": "/* vite-plugin-pwa / precache assertions */",
    "build": "pnpm lint && pnpm typecheck && pnpm test && pnpm check:schema && pnpm build:app && pnpm check:pwa",
    "deploy:ci": "node scripts/deploy-ci.mjs"
  }
}
```

There is **no** `deploy` script. `scripts/deploy-ci.mjs`:

1. Exit 1 unless `WORKERS_CI === '1'` (Workers Builds injects this).
2. Log the current D1 Time Travel bookmark (`wrangler d1 time-travel info DB`).
3. `wrangler d1 migrations apply DB --remote` (failure aborts).
4. `wrangler deploy`.

Do not run `wrangler d1 migrations apply --remote` or `wrangler deploy` from a laptop. The Workers Builds API token needs Workers edit **and** D1 edit.

Use Node 26 via `.node-version` and the exact pnpm version in `packageManager`. GitHub Actions installs Node before pnpm; it does not depend on bundled Corepack. Set the Workers Builds root directory to the repository root so the [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) can detect both pins, and verify the actual versions in the first build log.

---

## 3. Frontend rules

Justin owns the screens, PWA shell, add-payment flow, and share views. Use the approved [mobile](mobile-draft-design.png) and [desktop](desktop-draft-design.png) drafts as the direction. Review missing flows and their Vietnamese copy separately before building them.

**Stack**

- Solid **2.0.x** and `@solidjs/web` 2.0.x. `@solidjs/router` **2.0.x**. `@solidjs/vite-plugin` **3.x** (Vite 8 or 9, Node ≥ 22.12).
- Use the Solid 2 router API: `createRouter({ routes, history })` and compiler-managed anchors. Do not use the Solid 1 JSX `<Router>` / `<Routes>` / `<A>` API — it was removed in router 2.0.
- Panda CSS for styling. Park UI for the design-system recipes. See readiness rules below.
- Data: the Hono RPC client (`hono/client`, `hc`) if it typechecks cleanly against this SPA; otherwise typed `fetch` plus the Zod schemas in `src/shared`. Solid's own router query / `createAsync` is fine for server state. Adopt `@tanstack/solid-query` only if the **pinned** version officially supports Solid 2 (v6 was still RC on 2026-12-07).
- PWA: `vite-plugin-pwa`, `display: standalone`. Precache the shell only. The service worker is network-only for `/api/*` and `/s/*` and must not cache share or API data. Offline data is out of v1 (v1 §9).
- Animation: View Transitions for route changes, Web Animations API springs for the ĐÃ GÓP stamp, sheets, and small effects. No animation library required. Honor `prefers-reduced-motion`.
- Icons: vanilla `lucide` or a built SVG sprite. Do not use `lucide-solid` (no Solid 2 build).
- Dates and money in the UI: Asia/Saigon, `dd/mm/yyyy` (or `dd/mm` when the year is obvious), `52.000đ` via `new Intl.NumberFormat('vi-VN').format(n) + 'đ'` (not the `VND` currency style, which prints `₫`).

**Readiness rules (must follow until the named work ships)**

1. **Ark UI v6 is prerelease.** `@ark-ui/solid@latest` is 5.x (Solid 1) — do not install it. Use `@ark-ui/solid@next` (6.0.0-next.x) and pin the exact prerelease. When 6.0 is stable, move to the stable pin in one PR.
2. **Panda `jsxFramework: 'solid-v2'` is not released.** [chakra-ui/panda#4126](https://github.com/chakra-ui/panda/pull/4126) is open (as of 2026-12-07). Until it is released, use only the framework-agnostic API: `css()`, `cva` / `sva`, recipes, slot recipes, and tokens. Do **not** use generated `styled` factories or JSX patterns (`<Box>`, `<Flex>`, …). Do **not** set `jsxFramework: 'solid'` (that emits Solid 1 code). When the PR ships, a follow-up may opt into `solid-v2`; it is not required for v1.
3. **Park UI has no Solid 2 component release.** Use `@park-ui/panda-preset` (and its recipes), which are framework-agnostic, plus thin Solid 2 wrappers over Ark v6 for the components the mock actually needs (buttons, dialogs/sheets, tags/pills, inputs, toasts, maybe a segmented control). Do not wait for, or invent a dependency on, a Park Solid 2 package. The published preset is old (`0.43.1`, peer `@pandacss/dev >0.22.0`). If it fails on Panda 2.6, vendor the tokens and recipes we need; do not take an unofficial fork as a default.
4. **Forms are native `<form>` elements** with Zod schemas shared with the API. Do not use TanStack Form — the Solid 2 adapter (`@tanstack/solid-form@alpha`, 2.0.0-alpha.3) is alpha.
5. **Pin exact versions** of Solid, the router, the Vite plugin, Panda, the Park preset, and Ark. These packages are a moving target.

**Share-link behaviour**

- `/s/:token` is a public SPA route. It fetches `/api/share/:token` and never sends or honours a session cookie as a way into the owner workspace.
- One generic link-preview card (brand + "Bảng góp"). No per-link dynamic Open Graph (scrapers would leak plan names and amounts).
- Shell and share API: `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`. `robots.txt` disallows `/s/`.

---

## 4. API and auth

### 4.1 HTTP surface

- All JSON and auth live under `/api/*`. Bank (and later billing) webhooks live under `/hooks/*`, public, no cookies, no CORS.
- Explicit routes under `/api/auth/*` call Better Auth per request; the full Better Auth handler is not publicly mounted. `/api/me` reads identity from the session cookie and repairs missing workspace provisioning.
- Validate auth bindings with Zod before handling auth. Return `503` for unconfigured auth; `/api/health` remains independent.
- Runtime secrets (`wrangler secret put`, never `vars`, never build variables): `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `SHARE_KEY`, and later `BANK_FEED_MASTER_KEY`.
- `BETTER_AUTH_URL` in production is `https://duagop.lavenxsnow.com`.
- Rate limiting uses the database store or the Workers Rate Limiting binding — not Better Auth's in-memory store, which is per-isolate and useless on Workers. Confirm the option name at scaffold.
- No password login in v1 (keeps auth off the scrypt/bcrypt path, which matters at 10 ms CPU).

### 4.2 Who signs in

**Only owners sign in:** the people who pay the subscription bill and share it (the account owner; later a co-owner). **Members never sign in in v1.** A member's only surface is the read-only share link: QR (on the person link), amount due, paid-through, status. They cannot mark themselves paid.

`Person.claimed_user_id` may exist as a nullable column for a later "claim my share" feature (v1 §2). Do not build claim, member accounts, or a "shares with me" view in v1.

v1 is one user, one account, role `owner`. The `account_member` table exists now; do not write `co_owner` in v1.

### 4.3 Sign-in methods

- **Google** at the redirect URI in §0. `prompt: "select_account"` is fine.
- **Magic link via Resend:**
  - `expiresIn: 900` (the plugin default is 300 s; the design copy says 15 minutes).
  - `storeToken: "hashed"`.
  - Email `/signin/verify#token=…`. The page reads the fragment and sends `{ token }` to `POST /api/auth/magic-link/confirm` only after explicit confirmation. Keeping the token in the fragment keeps it out of the initial request URL. The magic-link consuming GET is only called inside the Worker; scanners cannot consume it by opening the email URL. A successful confirmation returns `204` with a session cookie, not a session token in JSON.
  - The mail transport runs in `waitUntil`; responses do not wait on Resend. The transport is mocked in local Worker tests.

### 4.4 Signup gate

A one-row `app_setting` (or equivalent) holds `public_signup`. It is not an env var, so flipping it needs no deploy.

Enforce it once, in Better Auth, covering both Google and magic link:

```ts
databaseHooks: {
  user: {
    create: {
      before: async (user) => {
        // allow if public_signup is on, OR email has an unredeemed invite, OR the email is the seeded owner
        return (await canSignUp(db, user.email)) ? { data: user } : false;
      },
    },
  },
}
```

Check mail eligibility in a Better Auth request hook before issuing a token: do not send mail to addresses that are neither existing users nor allowed to sign up. Recheck signup rules when the token is consumed.

`ensureAccountForUser(userId)` creates `account` + `account_member(owner)` and marks the invite redeemed with `INSERT … ON CONFLICT DO NOTHING`. Run it in `user.create.after` **and** lazily on the first `/api/me`, so a crash between steps heals.

Seed `public_signup=false` without replacing any existing value. Use the generic magic-link response from the product spec regardless of email eligibility. Implement and test **both** flag values in M0.

M0 spike (must pass): two concurrent magic-link verifications of the same token; exactly one session is created. If the Drizzle adapter is not atomic on D1, fall back to Better Auth's native D1 dialect (`database: env.DB`) for auth only, and keep business tables on Drizzle.

Prefer the Drizzle adapter (`provider: "sqlite"`) so auth tables and business tables share one schema and one migration path. Auth tables come from `npx auth@latest generate` into that schema, then `drizzle-kit generate`. Do not use Better Auth's `migrate` CLI or `getMigrations` against D1 (the CLI cannot reach D1; `getMigrations` is Kysely-only).

For local development, copy `.dev.vars.example` to the ignored `apps/api/.dev.vars`, set `BETTER_AUTH_URL` to the browser origin (`http://localhost:3000` with `pnpm dev`), and run `pnpm --filter @duagop/api db:migrate:local`. Set `BOOTSTRAP_OWNER_EMAIL` to the initial owner; the first verified sign-in provisions a comped Pro workspace. Configure a Google OAuth callback at `<origin>/api/auth/callback/google` and provide `RESEND_API_KEY` plus `RESEND_FROM` for actual mail delivery. Local API tests use synthetic provider bindings; the sign-in and confirmation pages are a separate UI slice.

### 4.5 Tenancy

Own tables: `account`, `account_member`, `signup_invite` (v1 §3). Do not adopt the Better Auth organization plugin.

Middleware resolves session → user → the user's account (v1: the single membership) into a branded `AccountScope`. Every repo function takes that scope and adds `account_id = ?`.

Three required guards (this is the M1 exit criterion):

1. **Schema test:** fails if a non-auth business table lacks `account_id`, or lacks an index that starts with it.
2. **SQL spy test:** in the test env, wrap `env.DB.prepare`; after each integration test, a statement that touches a business table without an `account_id` predicate fails the suite.
3. **Two-tenant isolation suite:** every repo function is exercised with two accounts and must never see the other's rows.

### 4.6 Read-only share links

Table: `share_link(id, account_id, kind, target_id, version, created_at, revoked_at)` — no token column.

URL token: `<id>.<first 128 bits of HMAC-SHA256(SHARE_KEY, id|kind|target_id|version)>`, base64url. The server recomputes and compares in constant time, then loads the row and checks `revoked_at`.

- Revoke = set `revoked_at`. Rotate = bump `version` (old URL dies). The owner can re-copy the current URL at any time; it is recomputed. Rotating `SHARE_KEY` kills all links (panic button).
- `/api/share/*` has no auth middleware and **ignores cookies**. A test must assert the response is byte-identical with and without a valid owner session.
- Unknown or revoked token → identical `404`. Rate-limit by IP. Logs record the route pattern `/s/:token` or `/api/share/:token`, never the raw path or the token.
- Content rules (v1 §5.6, §8): plan link shows first names, status, paid-through, amount due — **no bank account, no contact notes**. Person link shows that person's rows only, plus VietQR and bank details as a type-in fallback.
- Free cap: `COUNT(*) WHERE revoked_at IS NULL` ≤ 20, unless the account is Pro / comped.

---

## 5. Data model and ledger rules

Civil dates are `TEXT 'YYYY-MM-DD'` in the account timezone (v1 default `Asia/Saigon`). Never store a "date" as a UTC timestamp that can roll to the previous day. Timestamps (`created_at`) are UTC integer milliseconds.

`CivilDate` in `src/core` does `addMonthsClamped` (31 Jan → 28 Feb → 31 Mar, anchored, not drifting) with integer math. "Today" for an account is `Intl.DateTimeFormat('en-CA', { timeZone })`. No date library.

Money is `INTEGER` minor units in columns named `*_minor`, always next to a `currency` column (`VND` or `USD`). VND has no minor unit (1 = 1đ). USD is cents. Never use floats. `CHECK (typeof(amount_minor) = 'integer')` on every money column. Display format is in §3.

Splits follow v1 §3 exactly: `floor(price / seat_count)` per paying non-host seat, leftover đồng to the host. Yearly-collected-monthly puts the remainder on the last month of the year. Property tests (fast-check): shares + host remainder = price, never negative, no fractional đồng.

Every business table has `account_id`, required and indexed. Auth tables are the exception.

### 5.1 ORM and migrations

- Drizzle 0.45.x, D1 driver, `db.batch([...])` for atomic writes. Pin exact versions. Do not move to Drizzle 1.0 until it is GA (`latest` was 0.45.4 and `rc` was 1.0.0-rc.6 on 2026-12-07). The later move is a pin plus, if needed, `migrations_pattern` for nested SQL folders — not a rewrite.
- Workflow: edit `src/server/db/schema.ts` → `drizzle-kit generate` → commit SQL under `migrations/`. Local and Vitest apply with `wrangler d1 migrations apply DB --local` / `applyD1Migrations`. CI applies remote in `deploy:ci` only.
- `pnpm check:schema` must fail if the committed SQL does not match the schema.
- Expand/contract only. The migration runs before the new code is live. Every migration must work with the previous release. Destructive changes ship as two PRs. A rollback reverts code, not schema.

### 5.2 Ledger

`paid_through` and `next_due` are **never stored**. `computeStanding(membership, schedule, livePeriods, today)` is a pure function in `src/core` and is the only definition:

- Paid-through = end date of the last consecutive settled period from the start of that member's ledger.
- Next due = start date of the first unsettled period.
- This cycle is paid when paid-through covers today, or the first unsettled period starts after today.
- Overdue when the first unsettled period started *before* today. Due today is not overdue.
- A payment always settles the earliest unsettled periods first (v1 §3). v1 does not allow skipping a gap.

A cached standing column is allowed later only as a projection, with a property test that it equals a fresh `computeStanding`. Do not add it in v1.

User-visible "edit" or "delete" of a payment is **void + re-enter** (or void only). History keeps both rows.

```sql
CREATE TABLE payment (
  id               TEXT PRIMARY KEY,          -- ULID
  account_id       TEXT NOT NULL,
  membership_id    TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('receipt','waive','refund','adjustment')),
  amount_minor     INTEGER NOT NULL CHECK (typeof(amount_minor)='integer' AND amount_minor >= 0),
  currency         TEXT NOT NULL CHECK (currency IN ('VND','USD')),
  paid_on          TEXT NOT NULL,             -- civil date
  method           TEXT NOT NULL,             -- vietqr | bank | cash | other
  source           TEXT NOT NULL,             -- manual | bank_feed
  memo_code        TEXT,
  idempotency_key  TEXT NOT NULL,
  bank_event_id    TEXT,                      -- set when source = bank_feed
  note             TEXT,
  created_by       TEXT NOT NULL,
  created_at       INTEGER NOT NULL,
  voided_at        INTEGER,
  voided_by        TEXT,
  void_reason      TEXT
);
CREATE UNIQUE INDEX payment_idem    ON payment (account_id, idempotency_key);
CREATE UNIQUE INDEX payment_bank_ev ON payment (bank_event_id) WHERE bank_event_id IS NOT NULL;

CREATE TABLE payment_period (
  payment_id     TEXT NOT NULL REFERENCES payment(id),
  account_id     TEXT NOT NULL,
  membership_id  TEXT NOT NULL,
  period_start   TEXT NOT NULL,
  period_end     TEXT NOT NULL,
  due_minor      INTEGER NOT NULL CHECK (typeof(due_minor)='integer' AND due_minor >= 0),
  voided_at      INTEGER,
  PRIMARY KEY (payment_id, period_start)
);
-- A period can be settled by at most one live payment.
CREATE UNIQUE INDEX one_live_settlement
  ON payment_period (membership_id, period_start) WHERE voided_at IS NULL;
```

Rules:

- Compute in the app, write in **one** `db.batch()`. D1 has no interactive `BEGIN`. IDs (ULIDs) and period dates are generated before the batch. Unique constraints are the race guard: a second batch that would double-settle hits `one_live_settlement`, the whole batch rolls back, the API returns `409 state_changed`, the client reloads.
- The Add-payment sheet creates an `Idempotency-Key` (UUID) when it opens. A replay of the same key returns the stored result.
- Voiding sets `voided_at` on the payment and its periods in the same batch, then the replacement row is inserted with a new idempotency key. An optional `BEFORE UPDATE` trigger may reject changes to immutable columns.
- `payment_period.due_minor` freezes the fee at write time, so a later price change never tops up a settled period (v1 §3). It is also the per-period breakdown on the receipt.
- Refund on leave is `kind='refund'` plus voiding unused future `payment_period` rows, only after the owner confirms (v1 §3).
- Waive settles a period with amount 0 and is visible in history. It is not the default.

#### 5.2.1 As built for #7 (2026-12-19)

Partial payments mean one period can be settled by several receipts, so the `one_live_settlement` index above does not fit. The shipped schema (migration `0007_contribution-receipts`) is:

- `contribution_receipt`: the money received (`amount_minor > 0`, `received_on`, `method`, `idempotency_key` unique per account, `voided_at`). A void keeps the row.
- `receipt_allocation`: one row per receipt and Collection period, with `fee_minor` frozen at write time and `allocated_minor ≤ fee_minor`.
- `hosted_member.ledger_rev`: the race guard. A receipt batch first swaps the member's revision from the value it read to a new UUID, then inserts the receipt and allocations only where the revision equals its own UUID. A concurrent batch that read the same revision inserts nothing and the API returns `409 state_changed`. A replayed `idempotencyKey` returns the stored receipt.
- Excess over the selected periods is refused with `409 excess_receipt` until Contribution credit ships (#9). Waive, refund and opening positions are not built yet.
- `contributionStanding` in `@duagop/core` derives Paid-through, Next due, the amount owed through today, overdue days and the `paid | due_soon | due_today | overdue` status. Nothing is cached.

### 5.3 D1 fit and backups

D1 is the decided database. `db.batch()` is one SQLite transaction. The database is single-threaded, which is what a ledger wants. Limits (10 GB / 500 MB on Free, 100 bound parameters, 2 MB/row) are far above this workload.

Time Travel is always on: **7 days on Free**, 30 on Paid. There is no scheduled R2 dump (it would sit outside the delete-account flow). The owner's JSON export is the user-held backup.

Delete-account (v1 §8) still immediately revokes share links, signs out sessions, and deletes live rows. The UI copy must say that backups expire in **7 days**, e.g. along the lines of "Xoá ngay khỏi hệ thống. Bản sao lưu tự hết hạn trong vòng 7 ngày." Final wording is Pixie's.

Exit path if we ever leave D1: Drizzle dialect swap plus a data copy. Triggers to consider it: a multi-statement flow we cannot express as one batch plus a constraint; one database near 2–3 GB; real co-owner write contention.

### 5.4 Other product tables (v1 §3, not repeated here)

Implement User (Better Auth), Account (workspace, entitlements, `plan` / `plan_status`, nullable billing hooks), Account member, Person, Subscription (including price history with `effective from`), Share / membership, Share link, and signup invites as specified in v1. Snow's account is seeded **comped Pro**. Entitlements go through one `can(account, feature)` helper. Free caps are real in v1; there is no checkout.

Export is `GET /api/export` (JSON + a simple CSV), always available on Free, this account only. Delete-account chunks statements to stay within D1's 100 bound-parameter limit.

---

## 6. VietQR

Generate the NAPAS EMVCo merchant-presented payload in `src/core/vietqr.ts` (pure function: bank BIN, account number, account name, integer VND amount, memo ≤ 25 ASCII chars). Render a QR as SVG in the client. Commit a snapshot of the public bank list (`https://api.vietqr.io/v2/banks`) rather than fetching it at request time.

Product rules are unchanged (v1 §6): exact integer VND; memo pattern `<Ten> <Goi> <so thang>` (e.g. `CHI NETFLIX 6`), no diacritics, uppercase, truncate the plan name to fit 25 characters, append a 2-char code if two open dues would collide; memo is unique per open due and reused until that due is marked paid; the owner's bank is in Settings and is required before a QR is shown; payment is still marked paid by the owner in v1.

**Tests:** golden vectors captured once from `img.vietqr.io` for several banks, amounts, and memos, compared to the local payload. **M3:** Snow scans one real code with a bank app. The bank he will use is open (§11).

`VIETQR_MODE=remote` (or equivalent) flips to the `img.vietqr.io` image URL. Default is local.

Group / plan share views never include the bank account. Only the per-person bill and person share link show bank + memo + QR (v1 design-review decisions).

Person-link "pay everything I owe" QR (v1, set by Pete on 2026-12-07): the memo is `<TEN> TONG T<MM>`, e.g. `CHI TONG T12`, where MM is the month the bill was created. It follows the same ASCII and ≤25-char rules as the per-plan memo and gets a 2-char suffix on collision. The bill stores the exact list of dues it covers, so a bank match settles exactly those dues.

---

## 7. Testing, CI, and deploy

### 7.1 Tests

| Layer | Tool | What it must prove |
| --- | --- | --- |
| `src/core` | Vitest 5 in Node, no workerd | splits, rounding, clamped month math, standing, memo parsing, VietQR payload; property tests (fast-check) |
| API + D1 | Vitest 5 + `@cloudflare/vitest-plugin` in workerd, local D1 | repos, ledger batches, double-submit race, tenant isolation, SQL spy, auth hook (both `public_signup` values), webhook signature fixtures |
| UI e2e | Playwright | sign-in (magic link from a test outbox), add a plan, record "paid 3 months from 1 overdue", QR sheet, share link logged-out |

Use `@cloudflare/vitest-plugin` (`cloudflareTest()` in `vitest.config.ts`). Do not use the deprecated `@cloudflare/vitest-pool-workers`. Set `remoteBindings: false` so CI needs no Cloudflare credentials.

Playwright captures outbound mail in the local Worker fixture and uses synthetic bindings and local D1. There is no test-only outbox route. The Google handoff and a declined callback are exercised without a real provider login.

Required ledger cases (v1 M2): "An paid 3 months while 1 month overdue" lands on the correct paid-through; equal-split remainder to the host; price change mid-prepay; join / leave; yearly-collected-monthly; double-submit (or webhook racing a manual mark) → exactly one live settlement.

### 7.2 CI

The **gate is `pnpm build`**: lint, typecheck, vitest, schema check, app build, PWA check. Workers Builds runs this, then `pnpm deploy:ci`. A failed gate means no deploy.

The GitHub Actions job **Build, UI & E2E Tests** runs Playwright on every PR, including docs-only changes. The maintainer must verify that `main` requires this check so a red e2e blocks the merge. Browser tests are not part of Workers Builds. After merge, Workers Builds runs the fast gate and deploys.

First CI spike: confirm `workerd` starts inside the Workers Builds image so the Vitest plugin can run there. If it cannot, move workerd-backed tests to the GitHub Actions job and keep pure-domain tests in the gate.

Dashboard settings (set when the GitHub repo is connected; the API cannot do this reliably):

- Build command: `pnpm build`
- Deploy command: `pnpm deploy:ci`
- Production branch: `main`
- Non-production / preview builds: on, if Previews are used

### 7.3 Environments

- **Local:** `vite dev`, local D1, git-ignored `.dev.vars`, committed `.dev.vars.example`.
- **Production:** Worker `duagop`, D1 `duagop-prod`. No standing staging environment.
- **Previews (optional):** `wrangler preview` / Workers Builds preview command, a separate `duagop-preview` D1 with fake data, Cloudflare Access in front of Preview URLs (they are public by default). Cron and routes still target production. Enable non-production builds or PR checks will not appear.

---

## 8. Bank feed (later, not v1)

Do not build auto-match in v1. Do reserve the seams now: `inbound_event` and `payment_request` (or equivalent) tables, a `/hooks/bank/:provider/:integrationId` route, and a no-op branch in the single cron dispatcher.

Provider facts (checked 2026-12-07): SePay signs with HMAC-SHA256 over `"{timestamp}.{raw_body}"` (`X-SePay-Signature`, `X-SePay-Timestamp`; reject if the timestamp is older than 300 s) and requires `200`/`201` plus `{"success": true}`. Casso Webhook V2 retires on 2026-12-31; V3 is current — re-verify the V3 signature scheme when this is built. Expect retries and duplicates; dedupe on the provider's `id`. SePay Free is 50 incoming transactions/month and has no API, so a pull-to-reconcile path may not exist there.

Pipeline (when built):

1. Look up the integration (404 if unknown).
2. Verify the signature over the **raw** body (WebCrypto, constant time); check the timestamp window.
3. Parse with Zod; ignore outgoing or non-positive amounts.
4. `INSERT INTO inbound_event … ON CONFLICT (source, external_id) DO NOTHING`.
5. Reply `200 {"success": true}` immediately.
6. `ctx.waitUntil(matchEvent(eventId))`. The same matcher runs from the cron for rows still `received` after one minute.

No Queue. Secrets per integration are encrypted in D1 with `BANK_FEED_MASTER_KEY`. Store the memo raw, normalize into a separate column, and treat `content` as untrusted input. Logs may include only the last four digits of an account number. If the WAF or Bot Fight sits in front of `/hooks/*`, skip it for the provider IP list.

**Matching:** at QR time, insert a `payment_request` (membership, N periods, expected amount, normalized memo, open/settled/expired). Normalize text (NFD, strip combining marks, `đ → d`, uppercase, non-alphanumerics → one space). Match on token boundaries, not prefixes — `CHI NETFLIX 1` must not match `CHI NETFLIX 12`. Never match on amount alone. Recompute the expected amount from the ledger at apply time. Cases: exact memo + amount → create `payment` with `source=bank_feed` and `bank_event_id`; amount mismatch, ambiguous, no memo, or already settled → `needs_review`. First billing cycle is **suggest-only**; a per-account `auto_apply` flips later. Undo is a void. The ledger (`payment`) is the source of truth; `inbound_event` is evidence; `paid_through` stays derived. Voiding a matched payment reopens the event as `needs_review`.

Provider choice (SePay vs Casso) and its privacy implications are open (§11).

---

## 9. Cron, observability, and Free-plan limits

**One cron trigger for the account, shared with Snow's other Workers.** Free allows 5 cron triggers **per Cloudflare account**, not per Worker. This app registers exactly one:

```jsonc
"triggers": { "crons": ["*/5 * * * *"] }
```

The handler dispatches by current time (Asia/Saigon, no DST, but still compute through the account timezone):

- Every run: bank-feed matcher sweep (no-op until §8 is built).
- When the clock is 08:00 Asia/Saigon (`0 1 * * *` UTC, i.e. minute 0 of hour 1): daily jobs — purge expired verification rows and expired invites; later, v2 reminders (3 days before, due day, weekly while overdue).

Do not add a second cron expression. Cron CPU on Free is also 10 ms; keep each dispatch small. Wall time max is 15 minutes, which will not be the constraint.

**Observability:** Workers Logs on. One structured line per request: request id, **route pattern** (not the raw path), status, opaque `account_id`, duration. A redaction helper strips bank-account-like digit runs and share tokens from error messages. No third-party analytics (v1 §8). No Sentry required before M4.

**Free-plan envelope** (design within this; do not assume Paid):

| Limit | Value | Implication |
| --- | --- | --- |
| CPU per request / per cron | 10 ms | No password hashing. Measure the Google OAuth callback in M0. If it trips, that is the case for Paid |
| Requests | 100,000 / day | SPA asset navigations are free and do not count |
| D1 | 500 MB / db, 5 M reads and 100 k writes / day, Time Travel **7 days** | Plenty of quota. Delete-account copy says 7 days |
| Cron triggers | 5 per account | This app uses **one** |
| Workers Builds | 3,000 build minutes / month, 1 concurrent, 20 min timeout | Plenty |
| Resend Free | 3,000 emails / month, 100 / day | Enough for invite-only magic links |

Expected v1 bill: **$0 / month**, plus nothing new for the domain (it is already on `lavenxsnow.com`). Do not add paid vendors in v1.

---

## 10. Milestones (M0–M4)

The responsive designs are approved as a direction, and Snow approved starting the local M0 account and invitation foundation. UI flows not in the drafts still need review.

| ID | Scope | Acceptance |
| --- | --- | --- |
| **M0** | Repo `duagop` on GitHub, Worker on `duagop.lavenxsnow.com`, D1 with `account_id` on every business table, Drizzle migrations in `deploy:ci`, Better Auth (Google + magic link with 900 s and the confirm page), `public_signup` hook (both values tested), Snow seeded as comped Pro, dummy `/s/…` loads logged-out, CI on `main` (Workers Builds + required Playwright check, even if the e2e suite is still a smoke test) | Snow can sign in with Google and with a magic link. The hook refuses or allows a second email according to the seeded flag. `pnpm deploy:ci` exits 1 locally. Concurrent magic-link verify spike passes. Google OAuth callback CPU is measured and reported. `workerd` tests in the build image are confirmed or moved to GitHub Actions as in §7.2 |
| **M1** | Personal + hosted/joined subscriptions (no members yet). Dashboard "I pay this month." Plan CRUD, all scoped to the account | Snow can enter plans (Cursor, ChatGPT, YouTube, …) and see this month's provider charges. The three tenant guards in §4.5 are failing tests, not judgement calls |
| **M2** | People, shares (equal / custom / exempt), payments, derived paid-through and next due, overdue list, Add payment with 1/2/3/6/12-month chips, waive, refund on leave. Free caps hooked | A 5-person Netflix plan shows each member's paid-through and next due. "An paid 3 months" including one month overdue lands on the correct date. Rounding, price-change, and double-submit cases have tests |
| **M3** | Local VietQR with golden vectors, copyable text, plan + person read-only links, PWA install, JSON/CSV export, delete-account (copy mentions 7-day backups), entitlements visible in Settings (no checkout) | QR shows the exact VND amount and memo. Snow has scanned one real code with a bank app. Links work logged-out and ignore owner cookies. Export and delete work. Privacy note is on sign-in and share pages |
| **M4** | Snow uses it for one real billing cycle | He no longer needs a spreadsheet or a second app for these plans. Bugs filed. No scope added mid-cycle unless a ledger or tenant boundary is wrong |

Passkeys: enable right after M0, not in M0. Bank auto-match: after v1, as §8.

---

## 11. Open questions

Only these remain. Everything else in this file is decided.

1. **Launch auth (resolved).** Seed `public_signup=false`; Snow is the only enabled owner at launch. Use the same magic-link response for eligible and ineligible emails, per product spec §4.
2. **Which bank Snow will use for the M3 QR scan** (and then in Settings). Required before the real scan; not required to start M0–M2.
3. **SePay vs Casso for the later bank feed, and the privacy implication:** the provider will see incoming transfers on the linked account. Not needed in v1. Snow's call when that work is scheduled.

---

## 12. References

Checked 2026-12-07.

- D1: [limits](https://developers.cloudflare.com/d1/platform/limits/) · [pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) · [Worker API / batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [`migrations_pattern`](https://developers.cloudflare.com/changelog/post/2026-06-04-migrations-pattern/)
- Workers: [pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [limits](https://developers.cloudflare.com/workers/platform/limits/) · [SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [React + Vite (assets + Worker shape)](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/)
- CI: [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) · [limits & pricing](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) · [Previews](https://developers.cloudflare.com/workers/previews/)
- Testing: [Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/) · [plugin rename](https://developers.cloudflare.com/changelog/post/2026-08-19-vitest-plugin/) · [migration](https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-to-vitest-plugin/)
- Better Auth: [1.5 / D1](https://better-auth.com/blog/1-5) · [D1 PR #7519](https://github.com/better-auth/better-auth/pull/7519) · [database](https://www.better-auth.com/docs/concepts/database) · [magic link](https://www.better-auth.com/docs/plugins/magic-link) · [Google](https://www.better-auth.com/docs/authentication/google)
- Drizzle D1: [docs](https://orm.drizzle.team/docs/connect-cloudflare-d1)
- Solid 2: [`solid-js` 2.0](https://www.npmjs.com/package/solid-js) · [router 2.0](https://github.com/solidjs/solid-router/releases/tag/v2.0.0) · [`@solidjs/vite-plugin` 3](https://www.npmjs.com/package/@solidjs/vite-plugin)
- Panda / Park / Ark: [panda#4126 (`jsxFramework: 'solid-v2'`, open)](https://github.com/chakra-ui/panda/pull/4126) · [`@park-ui/panda-preset`](https://www.npmjs.com/package/@park-ui/panda-preset) · [`@ark-ui/solid` (`next` = v6 prerelease)](https://www.npmjs.com/package/@ark-ui/solid)
- Bank feeds: [SePay webhook auth](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc) · [SePay webhooks](https://docs.sepay.vn/tich-hop-webhooks.html) · [SePay pricing](https://sepay.vn/bang-gia.html) · [Casso webhook](https://flow.casso.vn/docs/v2/webhook/thiet-lap-webhook-thu-cong/)
- VietQR banks: https://api.vietqr.io/v2/banks
- Email: [Resend pricing](https://resend.com/pricing) · [Cloudflare Email Service](https://developers.cloudflare.com/email-service/)
- Tooling: [oxfmt beta](https://oxc.rs/blog/2026-02-24-oxfmt-beta) · [oxlint type-aware stable](https://oxc.rs/blog/2026-07-22-type-aware-linting-stable)

# Wave (Wavelength) — Monorepo

AI music streaming platform. Product brand in the browser is **Wave**; packages/API may still use the Wavelength name.

| Surface | Path | Notes |
|---------|------|--------|
| API | `apps/api` | NestJS + Prisma/Postgres, Redis optional, Clerk, catalog/charts/commission/billing |
| Creator | `apps/creator` | Expo — see `apps/creator/README.md` |
| Listener | `apps/listener` | Expo — votes/boosts; see `apps/listener/README.md` |
| Admin | `apps/admin` | Next.js curator portal — see `apps/admin/README.md` |
| Web | `apps/web` | Landing `/` + Discover shell `:3001` — shadcn, Clerk; see `apps/web/README.md` |

## Phase status

| Phase | Surface | Status |
|-------|---------|--------|
| 0 | `apps/api` | Complete — see smoke in app READMEs |
| 1 | `apps/creator` | Complete — see smoke in app READMEs |
| 2 | `apps/listener` | Complete — see smoke in app READMEs |
| 3 | Commissioning | Complete — see smoke in app READMEs |
| 4 | `apps/admin` | Complete — see smoke in app READMEs |

Deferred product work (Connect payouts UI, DMCA, HLS vendor, ads, search, …) lives in
[`docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md`](docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md) as **Phase 5+**. Do not expand Phases 0–4 with those items.

Phase 3 commissioning: admin opens campaigns, listeners vote and boost, winner stays secret until release. See [Commissioning runbook](#commissioning-runbook).

## Requirements

- Node.js 20 or newer
- npm
- Postgres
- Redis is optional. Setting `REDIS_URL` enables BullMQ queues; without it, queues, chart freeze state, and rate-limit counters use in-process fallbacks suitable for local development and tests.
- Clerk project credentials for authenticated endpoints.

Optional load-balancing stack (`deploy/lb/`): Caddy acts as a lightweight API gateway (`/v1/*` only, request ids) and applies reverse-proxy hardening (security headers, 10MB body limit, `TRUST_PROXY`) — see `deploy/lb/README.md`. Dependency catalog and `/v1/discovery` vs `/v1/ready`: see [`deploy/lb/SERVICE-DISCOVERY.md`](deploy/lb/SERVICE-DISCOVERY.md). Redis circuit breaker: see [`deploy/lb/CIRCUIT-BREAKERS.md`](deploy/lb/CIRCUIT-BREAKERS.md). Optional R2 media CDN edge (`MEDIA_CDN_BASE_URL`): see `deploy/lb/MEDIA-CDN.md`.

CI/CD (GitHub Actions + manual Fly deploy): see [`docs/superpowers/runbooks/ci-cd.md`](docs/superpowers/runbooks/ci-cd.md).

## Environment

Create `apps/api/.env` or a repo-root `.env`.

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wavelength"
PORT=3000

# Optional Redis/BullMQ/rate-limit/chart-freeze backend
REDIS_URL="redis://localhost:6379"

# Clerk auth (free Clerk account works internationally — required for votes/saves)
CLERK_SECRET_KEY="sk_test_..."
CLERK_PUBLISHABLE_KEY="pk_test_..."
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."

# Optional: grant ADMIN on seed (Clerk user id from dashboard)
# SEED_ADMIN_CLERK_USER_ID="user_..."

# Local API-only auth escape hatch (never production)
# DEV_AUTH_TOKEN="wave-dev-token"

# Payments: stub by default (no company/PSP). Later: stripe | paynow
PAYMENT_PROVIDER=stub
API_PUBLIC_URL=http://localhost:3000
STRIPE_SUCCESS_URL=http://localhost:3001/boosts/success?boostId=
STRIPE_CANCEL_URL=http://localhost:3001/boosts/cancel?boostId=

# Optional media storage
R2_ACCOUNT_ID=""
R2_ACCESS_KEY_ID=""
R2_SECRET_ACCESS_KEY=""
R2_BUCKET=""
R2_PUBLIC_BASE_URL=""

# Optional scanning/trust providers
THREAT_SCAN_PROVIDER="noop"
VIRUSTOTAL_API_KEY=""
ABUSE_IP_PROVIDER="noop"
ABUSEIPDB_API_KEY=""
ABUSEIPDB_SCORE_THRESHOLD=50
```

## Clerk setup (API + listener + web)

1. Create a free app at [clerk.com](https://clerk.com) (works from Zimbabwe).
2. Copy **Secret key** → `apps/api/.env` as `CLERK_SECRET_KEY`.
3. Copy **Publishable key** → Expo apps as `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, and API `CLERK_PUBLISHABLE_KEY` if used.
4. For **Wave web** (`apps/web`), run `clerk init` (or copy keys into `apps/web/.env.local` as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY`).
5. **Copy the same Clerk keys into `apps/api/.env`** as `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY`. Web and API must use the same Clerk app or profile sync returns 401 / “backend not configured”.
6. Enable email/password (or preferred methods) in the Clerk dashboard.
7. Restart API + web/Expo, then use **Log in** on `http://localhost:3001` or the Expo sign-in screen.

Without Clerk keys, authenticated API routes return 401. For API curl smoke tests only, set `DEV_AUTH_TOKEN` and send `Authorization: Bearer <token>`.

Web routes: marketing `/`, product `/discover` (and Browse/Charts/Commission/Studios public; Library requires sign-in).

## Payment stub (no Stripe / no company yet)

With `PAYMENT_PROVIDER=stub` (default):

1. `POST /v1/commission/campaigns/:id/boosts` returns a `checkoutUrl` under `/v1/billing/stub/checkout/:boostId`.
2. Opening that URL marks the boost `recorded` and redirects to the web success page.
3. Void/refunds use stub refund IDs — no real money moves.

When you incorporate a company, swap to Paynow (ZW) or another PSP behind the same `PaymentPort`.

## Install

```bash
cd apps/api
npm install
npm run prisma:generate
```

## Database

Start Postgres, create the database named in `DATABASE_URL`, then run migrations and seed data.

```bash
cd apps/api
npm run prisma:migrate
npm run prisma:seed
```

The seed script creates the default split tables, the `global` chart, and catalog categories: `synth-pop`, `synth-fiction`, `vocal-forge`, and `neon-soul`.

## Test And Build

```bash
cd apps/api
npm test
npm run build
```

## Run Locally

```bash
cd apps/api
npm run start:dev
```

The API listens on `http://localhost:3000` by default. All routes are prefixed with `/v1`.

## Load-balanced API (opt-in)

Day-to-day `npm run start:dev` with named `wavelength-pg` / `wavelength-redis` is unchanged. For **multi-replica** smoke tests or a production-shaped deploy (Caddy locally, Fly.io in cloud), see [`deploy/lb/README.md`](deploy/lb/README.md). Point Admin, Web, and Listener at the **LB public origin** (`API_PUBLIC_URL`, `NEXT_PUBLIC_API_URL`, `EXPO_PUBLIC_API_URL`) — never at a single replica hostname.

## Health Check

```bash
curl http://localhost:3000/v1/health
```

Expected response:

```json
{
  "ok": true,
  "service": "wavelength-api"
}
```

## Useful Scripts

- `npm run build`: compile the API.
- `npm run start`: start Nest once.
- `npm run start:dev`: start Nest in watch mode.
- `npm run start:prod`: run the compiled `dist/main.js`.
- `npm test`: run all Vitest tests.
- `npm run prisma:generate`: regenerate Prisma client.
- `npm run prisma:migrate`: run development migrations.
- `npm run prisma:seed`: seed baseline Phase 0 data.

## Commissioning runbook

Phase 3 commissioning lets admins open a vote on a curated artist shortlist (3–5 names) for a chart-eligible track. Listeners cast one vote per campaign (subscriber-weighted) and may optionally boost (Checkout via `PaymentPort`; default **stub**, optional Stripe later / Paynow when incorporated). The winning artist identity stays secret until an admin releases the commissioned track.

### Admin flow

All admin routes require Clerk auth with the `ADMIN` role. Base path: `/v1/admin/commission`.

1. **Open a campaign** — `POST /v1/admin/commission/campaigns`

```json
{
  "trackId": "<track-id>",
  "shortlist": [
    { "displayName": "Artist A", "sortOrder": 0 },
    { "displayName": "Artist B", "sortOrder": 1 },
    { "displayName": "Artist C", "sortOrder": 2 }
  ],
  "votingClosesAt": "2026-07-20T00:00:00.000Z"
}
```

The track must be `PUBLISHED` or `COMMISSION_ELIGIBLE`. Published tracks are promoted to `COMMISSION_ELIGIBLE`. Status becomes `voting_open` and a `commission.tba` notification is emitted.

2. **Close voting** — `POST /v1/admin/commission/campaigns/:id/close`

Tallies votes and boosts, sets `winnerShortlistId` secretly, and moves status to `artist_confirmed`. The winner is **not** exposed on public routes.

3. **Handle decline** — `POST /v1/admin/commission/campaigns/:id/decline`

Marks the current winner as declined and offers the next shortlist entrant. If offers are exhausted, the campaign is `voided` and recorded boosts are refunded.

4. **Release** — `POST /v1/admin/commission/campaigns/:id/release`

```json
{ "releaseTitle": "Commission Drop", "objectKey": "optional-media-key" }
```

Creates a linked `Release` (`kind=commissioned`), sets the track to `COMMISSION_RELEASED`, moves campaign status to `released`, reveals the winner on public DTOs, emits `commission.revealed`, and records ledger allocation for boost totals.

### Public listener flow

Authenticated listener routes under `/v1/commission/campaigns`:

- `GET /active` — open campaigns with redacted DTOs and live tallies
- `GET /:id` — campaign detail (no winner unless `status === 'released'`)
- `POST /:id/votes` — `{ "shortlistEntryId": "..." }`, one vote per user
- `POST /:id/boosts` — starts Checkout (`stub` or `stripe`); returns `{ boostId, checkoutUrl, amountCents, weightAdd, status: "pending_payment" }`. Tallies update only after the boost is `recorded`.
- `GET /v1/commission/boosts/:boostId` — owner status poll (Expo); web success/cancel pages are at `/boosts/*`.

### Boosts (local stub by default)

```bash
# apps/api/.env
PAYMENT_PROVIDER=stub
API_PUBLIC_URL=http://localhost:3000
STRIPE_SUCCESS_URL=http://localhost:3001/boosts/success?boostId=
STRIPE_CANCEL_URL=http://localhost:3001/boosts/cancel?boostId=
```

Stub checkout: `GET /v1/billing/stub/checkout/:boostId` marks the boost paid and redirects to the success page. No company or Stripe account required.

Optional later (`PAYMENT_PROVIDER=stripe`) still uses Stripe webhooks when you have a supported entity — see `docs/superpowers/specs/2026-07-14-stripe-boosts-design.md`.

The listener Expo app exposes these on the **Commission** tab (`apps/listener/app/(app)/commission.tsx`).

### Creator library status

`GET /v1/creator/tracks` includes a redacted `commission` summary per track:

- `voting` — campaign open for votes
- `commissioned_tba` — winner confirmed, artist name hidden
- `released` — includes `winnerDisplayName`

### Leak-safety tests

Public DTOs must never expose `winnerShortlistId` or winner `displayName` before release. Automated coverage lives in:

```bash
cd apps/api
npm test -- test/commissioning
```

Key cases: `commissioning.public.spec.ts` (list/vote/boost redaction), `commissioning.decline-release.spec.ts` (reveal only after release), and `catalog.service.spec.ts` (creator library summary redaction).

### Vote and boost rules

- Free listener vote weight: **1**
- Subscriber (`SUBSCRIBER` role) vote weight: **3**
- Boost weight: `floor(amountCents / 100)`, minimum 1; amount bounds **$1–$50** (`100`–`5000` cents)
- Per-user boost cap per campaign: **5** total weight (counts `recorded` + `pending_payment`)
- Unpaid boosts are `pending_payment`; tallies ignore everything except `recorded`

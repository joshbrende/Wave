# Wavelength Phase 0 API

Backend API for Wavelength, an AI music streaming platform. The Phase 0 API is a NestJS service in `apps/api` with Prisma/Postgres persistence, optional Redis-backed queues/rate limits, Clerk auth, partner ingest, playback, media, catalog, charts, billing, claims, notifications, trust, and admin endpoints.

The Phase 1 creator app lives in `apps/creator`. See `apps/creator/README.md` for the Expo runbook, required public environment variables, and creator app test/typecheck commands.

The Phase 2 listener app lives in `apps/listener`. See `apps/listener/README.md` for the listener Expo runbook, playback notes, and listener app test/typecheck commands.

Phase 3 adds the commissioning loop: admin opens campaigns, listeners vote and boost, winner stays secret until release. See [Commissioning runbook](#commissioning-runbook) below.

The Phase 4 admin portal lives in `apps/admin`. See `apps/admin/README.md` for the curator runbook, Clerk setup, and admin build commands.

## Requirements

- Node.js 20 or newer
- npm
- Postgres
- Redis is optional. Setting `REDIS_URL` enables BullMQ queues; without it, queues, chart freeze state, and rate-limit counters use in-process fallbacks suitable for local development and tests.
- Clerk project credentials for authenticated endpoints.

## Environment

Create `apps/api/.env` or a repo-root `.env`.

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wavelength"
PORT=3000

# Optional Redis/BullMQ/rate-limit/chart-freeze backend
REDIS_URL="redis://localhost:6379"

# Clerk auth
CLERK_SECRET_KEY="sk_test_..."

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

Phase 3 commissioning lets admins open a vote on a curated artist shortlist (3–5 names) for a chart-eligible track. Listeners cast one vote per campaign (subscriber-weighted) and may record optional boosts (payment stubbed until Stripe is wired). The winning artist identity stays secret until an admin releases the commissioned track.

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
- `POST /:id/boosts` — `{ "shortlistEntryId": "...", "amountCents": 500 }`, capped per user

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
- Boost weight: `floor(amountCents / 100)`, minimum 1
- Per-user boost cap per campaign: **5** total weight

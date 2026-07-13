# Wavelength Phase 0 API

Backend API for Wavelength, an AI music streaming platform. The Phase 0 API is a NestJS service in `apps/api` with Prisma/Postgres persistence, optional Redis-backed queues/rate limits, Clerk auth, partner ingest, playback, media, catalog, charts, billing, claims, notifications, trust, and admin endpoints.

The Phase 1 creator app lives in `apps/creator`. See `apps/creator/README.md` for the Expo runbook, required public environment variables, and creator app test/typecheck commands.

The Phase 2 listener app lives in `apps/listener`. See `apps/listener/README.md` for the listener Expo runbook, playback notes, and listener app test/typecheck commands.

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

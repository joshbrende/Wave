# Wavelength Admin Portal

Next.js curator portal for Wavelength (`apps/admin`). Authenticates with Clerk, calls the Nest API at `/v1`, and requires the `ADMIN` role from `GET /v1/me`.

## Requirements

- Node.js 20+
- Running Wavelength API (`apps/api`) with Postgres
- Clerk application with the same project credentials as the API

## Environment

Create `apps/admin/.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_API_URL=http://localhost:3000
```

The API must have `CLERK_SECRET_KEY` configured so bearer tokens from Clerk validate on Nest routes.

Grant admin access by setting `SEED_ADMIN_CLERK_USER_ID` to your Clerk user id and re-running `npx prisma db seed` in `apps/api`, or by updating `User.roles` to include `ADMIN` in the database.

## Install & run

```bash
cd apps/admin
npm install
npm run dev
```

Open `http://localhost:3002`. Unauthenticated users are redirected to `/sign-in`.

## Build

```bash
cd apps/admin
npm run build
npm run start
```

## Portal sections

| Route | Purpose |
|-------|---------|
| `/dashboard` | Summary cards and quick links |
| `/commission` | Campaign list |
| `/commission/new` | Open a campaign (`POST /v1/admin/commission/campaigns`) |
| `/commission/[id]` | Close, decline, invite, pre-commit, start production, void, release |
| `/charts` | Recompute snapshot (plays/saves/ratings) or freeze |
| `/claims` | Contested tracks (`GET /v1/admin/claims/contested`) |
| `/partners` | Partner ingest counts (`GET /v1/admin/partners`) |

## Security notes

- All `(admin)` routes are protected by Clerk middleware and an in-layout `ADMIN` role gate.
- Commission winner identity is rendered only on the campaign detail page, never on the public listener API before release.
- Admin list endpoints redact winner metadata; use the campaign detail endpoint for winner fields.

## Scripts

- `npm run dev` — local development
- `npm run build` — production build
- `npm run start` — run production server
- `npm run lint` — ESLint

## Smoke checklist (Phase 4)

1. API running on `:3000`; user has `ADMIN` role (`GET /v1/me`).
2. Open `/dashboard` — no forbidden gate.
3. `/commission/new` — create campaign on a commission-eligible track.
4. `/commission/[id]` — close vote; confirm winner visible to admin only.
5. `/charts` — recompute or freeze.
6. `/claims` — contested list loads (may be empty).
7. `/partners` — partner row counts load.

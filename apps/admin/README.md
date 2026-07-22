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

## Curator sidebar

The admin shell uses a fixed left sidebar (~240px) with Wave branding, grouped navigation, and a Clerk `UserButton` footer. Active links use magenta accent on charcoal (VHS tokens — not indigo).

| Group | Links |
|-------|-------|
| **Overview** | Dashboard (`/dashboard`) |
| **Music ops** | Charts (`/charts`), Partners (`/partners`) |
| **Commission** | Campaigns (`/commission`), Open campaign (`/commission/new`) |
| **Trust** | Contested claims (`/claims`) |

## Portal sections

| Route | Purpose |
|-------|---------|
| `/dashboard` | KPI row plus dense music-ops panels (see below) |
| `/commission` | Campaign list |
| `/commission/new` | Open a campaign (`POST /v1/admin/commission/campaigns`) |
| `/commission/[id]` | Close, decline, invite, pre-commit, start production, void, release |
| `/charts` | Recompute snapshot (plays/saves/ratings) or freeze |
| `/claims` | Contested tracks (`GET /v1/admin/claims/contested`) |
| `/partners` | Partner ingest counts (`GET /v1/admin/partners`) |

## Dashboard panels

`/dashboard` loads real data from existing admin fetches — no placeholder analytics.

1. **KPI row** — open campaigns, awaiting release, contested claims, partner count (each links to the relevant route).
2. **Campaigns table** — up to eight campaigns with status, track ID, shortlist size, and updated time; row links to `/commission/[id]`.
3. **Charts panel** — short copy plus link to `/charts` for recompute/freeze actions.
4. **Partners list** — name, slug, and ingest job count (sidebar column).
5. **Contested claims** — compact list with title, claim count, and status pill, or honest empty copy.

Empty states appear when seed data has no campaigns, partners, or contested tracks.

## Security notes

- All `(admin)` routes are protected by Clerk middleware and an in-layout `ADMIN` role gate.
- Commission winner identity is rendered only on the campaign detail page, never on the public listener API before release.
- Admin list endpoints redact winner metadata; use the campaign detail endpoint for winner fields.

## Scripts

- `npm run dev` — local development
- `npm run build` — production build
- `npm run start` — run production server
- `npm run lint` — ESLint

## Smoke checklist (Phase 4 + shells)

**Admin (`:3002`)**

1. API running on `:3000`; user has `ADMIN` role (`GET /v1/me`).
2. Sidebar visible with four groups (Overview, Music ops, Commission, Trust); active link uses magenta accent.
3. `/dashboard` — KPI cards show real counts; campaigns table, charts panel, partners list, and contested claims render (empty copy when counts are zero).
4. `/commission/new` — create campaign on a commission-eligible track.
5. `/commission/[id]` — close vote; confirm winner visible to admin only.
6. `/charts` — recompute or freeze.
7. `/claims` — contested list loads (may be empty).
8. `/partners` — partner row counts load.

**Web (`:3001`, optional cross-surface check)**

9. Listener sidebar groups (Listen / Library / Create) and creator dashboard KPIs/recent tracks look on-brand with Wave purple — no indigo mock theme.

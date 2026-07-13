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

Grant admin access by adding the `ADMIN` role to your Wavelength user record (via seed or direct DB update on `UserRole`).

## Install & run

```bash
cd apps/admin
npm install
npm run dev
```

Open `http://localhost:3001` (or the port Next assigns). Unauthenticated users are redirected to `/sign-in`.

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
| `/commission/[id]` | Close, decline, release; winner shown here only |
| `/charts` | Freeze chart snapshot (`POST /v1/admin/charts/:slug/freeze`) |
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

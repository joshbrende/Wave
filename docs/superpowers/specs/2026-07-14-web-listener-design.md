# Wave Web Listener — Design Spec

**Date:** 2026-07-14 (updated 2026-07-15)  
**Status:** Implemented (supersedes original v1 notes below)  
**Related:** `2026-07-15-wave-landing-design.md`

## Goal

Browser-facing Wave product at `http://localhost:3001` — marketing entry + listener Discover shell — so the catalog can be seen without Prisma Studio or Expo.

## Current decisions (live)

| Topic | Choice |
|--------|--------|
| App | Next.js App Router at `apps/web` |
| UI | Tailwind v4 + shadcn-style primitives; Space Grotesk + DM Sans |
| Brand | **Wave** — black / white / purple `#B026FF` (no VHS / beige palette) |
| Landing | Dark cinematic `/` — brand-led hero, Clerk Sign up / Log in, floating demo player |
| App shell | Black sidebar + white content + bottom player (`AppShell`) for product routes |
| Discover | `/discover` (moved off `/`) |
| Other routes | `/browse`, `/charts`, `/commission`, `/studios`, `/library`, `/boosts/*` |
| Auth | Clerk (`@clerk/nextjs` + `@clerk/ui` shadcn theme); Library protected |
| Covers | Solid color placeholders (`coverColor`) — no decorative gradients |
| Player | HTMLAudio via Nest playback sessions + demo MP3 fallback (`memory://` local media) |
| API | Public catalog/charts/commission GETs from `:3000`; CORS for local web |
| Payments | Boost return pages on web; API default `PAYMENT_PROVIDER=stub` (Paynow/Stripe later) |

## Route groups

- `/` — marketing (no app sidebar); signed-in → redirect `/discover`
- `(app)/*` — Discover shell
- `(auth)/sign-in`, `(auth)/sign-up` — Clerk hosted pages

## Out of scope (still)

- Real HLS playback
- Vote/boost UI fully on web (Expo listener remains primary for authenticated commission actions)
- Organizations product UI (Clerk Orgs may be enabled in dashboard; not required for Wave RBAC yet)

## Auth integration (2026-07-15)

- Hybrid: public GETs browser→API; authenticated via Next server + Clerk bearer to Nest
- Library: profile from `GET /v1/me` (`src/lib/server-api.ts`, `GET /api/me`)
- Spec: `2026-07-15-wave-web-hybrid-auth-design.md`

## Historical note (original v1)

Original draft used Musik chrome + Wavelength VHS colors, Discover at `/`, gradient covers, and no Clerk. That draft is obsolete; this document is the source of truth for `apps/web`.

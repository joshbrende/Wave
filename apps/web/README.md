# Wave Web

Listener product + marketing site — shadcn/Tailwind, Clerk, purple accent.

```bash
cd apps/web
npm install
npm run dev
```

Open http://localhost:3001 (API must be on :3000).

## Routes

| Path | Surface |
|------|---------|
| `/` | Dark marketing landing (Sign up / Log in) |
| `/discover` | Discover (app shell) |
| `/browse` `/charts` `/commission` `/studios` | Public product pages |
| `/library` | Saves + follows + profile (sign-in) |
| `/claims` | Creator claim inbox for `UNCLAIMED` partner tracks |
| `/boosts/success` `/boosts/cancel` | Checkout return → deep-link back to Moment |
| `/sign-in` `/sign-up` | Clerk auth pages |

Signed-in visits to `/` redirect to `/discover`.

## Auth (Clerk)

- Keys in `apps/web/.env.local` (from `clerk init` or dashboard copy)
- Landing header: Sign up + Log in (modal → `/discover` after auth)
- App sidebar/mobile header: account controls
- `proxy.ts` (Next 16): public catalog routes; protect Library + Claims
- **Hybrid API:** public catalog GETs hit Nest from the browser; authenticated calls use Clerk `getToken()` on the Next server (`src/lib/server-api.ts`)
- Library: `/v1/me`, saves (`/v1/listener/saves`), follows (`/v1/listener/follows`)

## Env

```bash
# apps/web/.env.local
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
# Optional override when Nest media is memory:// (local default)
# NEXT_PUBLIC_DEMO_AUDIO_URL=https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3
```

API must use the **same** Clerk application secret so bearer tokens verify.

## Playback

- Play any track in Discover/Browse/Charts (or the landing player)
- Queue enables **prev / next** in the bottom player; tracks auto-advance on end
- Bookmark on tiles + now-playing bar → Nest saves
- Signed-in → `POST /api/playback/sessions` → Nest `/v1/playback/sessions`
- If signed URL is not `http(s)` (local `memory://` media) or signed out → demo MP3 fallback
- Progress events when a real Nest session is active → `POST /api/playback/events`

## Library · Claims

- **Library:** saved tracks + followed creators
- **Claims:** `/v1/creator/inbox` + `POST /v1/claims` — seed includes `Unclaimed Signal`
- Charts: Follow button when a track has a creator profile

## Commission Moment + ballot

- Open a `voting_open` campaign at `/commission/[id]` → immersive **Moment** (live tallies, countdown, share link)
- Polls Nest every 8s; bars pulse when points change
- Signed-in: **Vote** or **Boost** ($1 / $5 / $10) via `/api/commission/...` proxies
- Boost redirects to stub Checkout → `/boosts/success?campaignId=…&boostId=…` (Back to Moment)
- Closed / TBA / released campaigns stay on the desk UI

## UI notes

- Brand: Wave — black / white / `#B026FF`
- Solid cover colors (no gradient art) until R2 covers exist
- Static asset slots: `public/brand`, `public/covers`, `public/avatars`, `public/studios`, `public/demo`
- Sizes/quality: `src/lib/media-assets.ts` + Cursor rule `wave-images`
- Specs: `docs/superpowers/specs/2026-07-14-web-listener-design.md`, `2026-07-15-wave-landing-design.md`

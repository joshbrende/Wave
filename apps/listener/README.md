# Wavelength Listener App

Expo Router app for listeners to browse AI-origin tracks, view charts, play signed media, save tracks, rate songs, follow creators, and manage their listener profile.

## Requirements

- Node.js 20 or newer
- npm
- Expo-compatible Android, iOS, or web runtime
- Clerk publishable key
- Wavelength API running locally or deployed

## Environment

Create `apps/listener/.env` (copy from `.env.example`).

```bash
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...   # from clerk.com → API keys
EXPO_PUBLIC_API_URL=http://localhost:3000
```

The matching API secret must be set in `apps/api/.env` as `CLERK_SECRET_KEY`.

### Clerk (required for votes / boosts / saves)

1. Create a Clerk application (free tier is fine internationally).
2. Dashboard → **API Keys** → put the publishable key in `apps/listener/.env`.
3. Put the secret key in `apps/api/.env` as `CLERK_SECRET_KEY`.
4. Create a test user in Clerk (or sign up from the Expo sign-in screen).
5. Restart Expo after changing `.env` (`npx expo start --clear` if needed).

Commission **boosts** use the API payment stub by default (`PAYMENT_PROVIDER=stub`) — opening Checkout completes a fake payment locally until you onboard Paynow/Stripe via a company.

The API URL should point at the Nest API root. The app calls versioned routes such as `/v1/charts/global`, `/v1/catalog/tracks`, `/v1/playback/sessions`, `/v1/listener/saves`, and `/v1/me`.

## Install

```bash
cd apps/listener
npm install
```

## Run Locally

Start the API first:

```bash
cd apps/api
npm run start:dev
```

Then start the listener app:

```bash
cd apps/listener
npm start
```

Use the Expo prompt to open Android, iOS, or web. Sign in with Clerk before using the app tabs.

## Test And Typecheck

```bash
cd apps/listener
npm test
npx tsc --noEmit
```

The app uses `jest-expo` for tests and Expo's TypeScript config for typechecking.

## Useful Screens

- `Home`: Wavelength hero, Browse CTA, and global chart top five.
- `Browse`: catalog categories, search query, and track cards.
- `Charts`: full global chart list with track navigation.
- `Track`: signed playback, progress events, save, rate, share, and follow actions.
- `Library`: saved tracks from `/v1/listener/saves`.
- `Profile`: `/v1/me` profile, free listener stub, and sign out.
- `Commission`: active campaigns from `/v1/commission/campaigns/active`.
- `Commission detail` (`/commission/[id]`): vote, boost checkout, and live tallies.

## Commission smoke (Phase 3)

1. Sign in (Clerk).
2. Open Commission tab → active campaign.
3. Cast one vote; confirm locked.
4. Boost with stub checkout (`PAYMENT_PROVIDER=stub`); tallies update after recorded.
5. Before admin release, winner name must not appear.
6. After admin release, winner visible; creator library shows released badge.

## Troubleshooting

- If auth fails, confirm `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is set and the Clerk app allows your redirect/runtime.
- If API calls fail, confirm `EXPO_PUBLIC_API_URL` points at the API and the API is listening with the `/v1` prefix.
- If playback fails, confirm the API can create playback sessions and the track has playable media.
- If custom fonts do not appear after dependency changes, restart Expo with a cleared cache: `npx expo start --clear`.

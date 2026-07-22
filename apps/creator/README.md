# Wavelength Creator App

Expo Router app for creators to claim tracks, manage their catalog, review stats, and monitor payout readiness.

## Requirements

- Node.js 20 or newer
- npm
- Expo-compatible Android, iOS, or web runtime
- Clerk publishable key
- Wavelength API running locally or deployed

## Environment

Create `apps/creator/.env` or use the repo-root `.env`.

```bash
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_replace_with_your_clerk_publishable_key
EXPO_PUBLIC_API_URL=http://localhost:3000
```

The API URL should point at the Nest API root. The app calls versioned routes such as `/v1/me`, `/v1/creator/tracks`, `/v1/creator/stats`, and `/v1/creator/payouts`.

## Install

```bash
cd apps/creator
npm install
```

## Run Locally

Start the API first:

```bash
cd apps/api
npm run start:dev
```

Then start the creator app:

```bash
cd apps/creator
npm start
```

Use the Expo prompt to open Android, iOS, or web. Sign in with Clerk before using the app tabs.

## Test And Typecheck

```bash
cd apps/creator
npm test
npx tsc --noEmit
```

The app uses `jest-expo` for tests and Expo's TypeScript config for typechecking.

## Useful Screens

- `Home`: Wavelength brand hero and claims CTA.
- `Claims`: unclaimed track inbox and claim action.
- `Library`: attributed tracks, publish action, and commission status badges (`CommissionStatusBadge`) when `GET /v1/creator/tracks` returns a `commission` summary — **Commission voting**, **Commissioned (artist TBA)**, or **Released · winner name**.
- `Stats`: seven-day plays, total track count, and published count.
- `Payouts`: ledger totals by payout status with a Stripe Connect placeholder.
- `Profile`: creator profile and day-job story.

## Troubleshooting

- If auth fails, confirm `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is set and the Clerk app allows your redirect/runtime.
- If API calls fail, confirm `EXPO_PUBLIC_API_URL` points at the API and the API is listening with the `/v1` prefix.
- If custom fonts do not appear after dependency changes, restart Expo with a cleared cache: `npx expo start --clear`.

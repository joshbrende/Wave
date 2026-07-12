# Wavelength Phase 1 — Creator Expo App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an Expo (iOS/Android) creator app where Wavelength creators can sign in with Clerk, manage profile (including optional day-job story), claim/publish tracks, see library + basic stats, and view payout ledger balances — talking to the Phase 0 Nest API.

**Architecture:** Expo Router app in `apps/creator` (TypeScript). Auth via `@clerk/clerk-expo`. API client uses Clerk JWT against `apps/api` (`Authorization: Bearer`). Shared design tokens for the 80s VHS palette. Minimal new API endpoints where Phase 0 lacks creator-facing reads/writes (profile upsert, library list, claim list, stats aggregate, ledger summary). Stripe Connect Connect-onboarding is stubbed with a “coming soon / open Stripe” placeholder if Connect is not fully configured — ledger read is in scope.

**Tech Stack:** Expo SDK 52+, Expo Router, Clerk Expo, React Native, TypeScript, Jest or Vitest for pure helpers, NestJS additions in `apps/api` as needed.

**Spec:** `docs/superpowers/specs/2026-07-12-wavelength-design.md` §10.2 Creator  
**Depends on:** Phase 0 API on `master` (`apps/api`)

**Out of scope:** Listener browse/player, commission voting UI, partner admin web, full Stripe Connect payouts automation, in-app generation.

---

## File structure

```
apps/creator/
  package.json
  app.json
  tsconfig.json
  babel.config.js
  app/
    _layout.tsx
    index.tsx                 # redirect signed-in → /(app)/home else sign-in
    sign-in.tsx
    (app)/
      _layout.tsx             # auth-gated tabs
      home.tsx
      library.tsx
      claims.tsx
      profile.tsx
      stats.tsx
      payouts.tsx
  src/
    theme/tokens.ts           # palette from 8031086.jpg
    theme/ThemeProvider.tsx
    api/client.ts
    api/creator.ts
    hooks/useApi.ts
    components/BrandHeader.tsx
    components/TrackRow.tsx
    components/AiOriginBadge.tsx
    components/EmptyState.tsx
  __tests__/
    tokens.test.ts
    api-client.test.ts

apps/api/ (additions)
  src/catalog/creator-catalog.controller.ts   # or extend catalog
  src/identity/creator-profile endpoints
  src/billing/ledger summary endpoint
```

---

### Task 1: Scaffold Expo creator app

**Files:**
- Create: `apps/creator/package.json`
- Create: `apps/creator/app.json`
- Create: `apps/creator/tsconfig.json`
- Create: `apps/creator/babel.config.js`
- Create: `apps/creator/app/_layout.tsx`
- Create: `apps/creator/app/index.tsx`

- [ ] **Step 1: Create Expo app with Expo Router**

```bash
cd apps
npx create-expo-app@latest creator -t tabs
```

Or manually scaffold with `expo-router` entry. Prefer `create-expo-app` then strip unused tabs to match structure above.

- [ ] **Step 2: Add dependencies**

```bash
cd apps/creator
npx expo install expo-router expo-secure-store expo-web-browser expo-auth-session react-native-safe-area-context react-native-screens
npm install @clerk/clerk-expo
```

- [ ] **Step 3: Minimal `_layout.tsx` with placeholder text “Wavelength Creator”**

- [ ] **Step 4: Commit**

```bash
git add apps/creator
git commit -m "chore: scaffold Wavelength creator Expo app"
```

---

### Task 2: Design tokens (80s VHS palette) — TDD

**Files:**
- Create: `apps/creator/src/theme/tokens.ts`
- Create: `apps/creator/__tests__/tokens.test.ts`

- [ ] **Step 1: Failing test**

```typescript
import { tokens } from '../src/theme/tokens';

test('exposes charcoal base and magenta accent', () => {
  expect(tokens.colors.charcoal).toMatch(/^#/);
  expect(tokens.colors.magenta).toMatch(/^#/);
  expect(tokens.colors.beige).toMatch(/^#/);
});
```

- [ ] **Step 2: Implement tokens**

```typescript
export const tokens = {
  colors: {
    charcoal: '#1A1A1A',
    beige: '#C4B59A',
    magenta: '#E91E8C',
    orange: '#F05A28',
    yellow: '#F5C518',
    red: '#E31C23',
    purple: '#5B2C6F',
    white: '#FFFFFF',
    muted: '#8A8A8A',
  },
  fonts: {
    // Use Expo Google Fonts in a later task — names only here
    display: 'SpaceGrotesk_700Bold',
    body: 'DMSans_400Regular',
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 },
};
```

- [ ] **Step 3: PASS + Commit** `feat(creator): add 80s VHS design tokens`

---

### Task 3: API client + auth header helper — TDD

**Files:**
- Create: `apps/creator/src/api/client.ts`
- Create: `apps/creator/__tests__/api-client.test.ts`

- [ ] **Step 1: Tests for `createApiClient({ baseUrl, getToken })`**

- Builds URL `baseUrl + path`
- Sets `Authorization: Bearer <token>` when token present
- Throws on non-2xx with parsed message

- [ ] **Step 2: Implement**

```typescript
export function createApiClient(opts: {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}) {
  return async function api<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const token = await opts.getToken();
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(`${opts.baseUrl.replace(/\/$/, '')}${path}`, {
      ...init,
      headers,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(body || res.statusText);
    }
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  };
}
```

- [ ] **Step 3: Commit** `feat(creator): API client with Clerk bearer token`

---

### Task 4: Clerk Expo auth screens

**Files:**
- Modify: `apps/creator/app/_layout.tsx`
- Create: `apps/creator/app/sign-in.tsx`
- Create: `apps/creator/app/(app)/_layout.tsx`
- Create: `apps/creator/app/(app)/home.tsx`
- Modify: `.env.example` with `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_API_URL`

- [ ] **Step 1: Wrap root with `ClerkProvider` + `tokenCache` from SecureStore**

- [ ] **Step 2: Sign-in screen using Clerk `useSignIn` / `SignIn` component or email code flow**

- [ ] **Step 3: `(app)/_layout` redirects to `/sign-in` if signed out; tabs: Home, Library, Claims, Stats, Profile**

- [ ] **Step 4: Home shows BrandHeader “Wavelength” + short creator CTA**

- [ ] **Step 5: Commit** `feat(creator): Clerk sign-in and auth-gated tabs`

---

### Task 5: API — creator profile GET/PATCH

**Files:**
- Modify: `apps/api/src/identity/identity.controller.ts` / service
- Create: tests in `apps/api/test/identity/creator-profile.spec.ts`

- [ ] **Step 1: Failing API tests for ensure CreatorProfile + patch bio/dayJob**

- [ ] **Step 2: Endpoints**
  - `GET /v1/me` already exists — extend to include `creatorProfile`
  - `POST /v1/me/creator-profile` — upsert CreatorProfile `{ bio?, dayJob? }`, ensure user has CREATOR role added if missing
  - `PATCH /v1/me/creator-profile` — update bio/dayJob

- [ ] **Step 3: Commit** `feat(api): creator profile upsert endpoints`

---

### Task 6: Creator profile screen (Expo)

**Files:**
- Create: `apps/creator/app/(app)/profile.tsx`
- Create: `apps/creator/src/api/creator.ts` helpers `getMe`, `upsertCreatorProfile`

- [ ] **Step 1: Load `/v1/me`, show displayName, bio, dayJob form**

- [ ] **Step 2: Save calls PATCH/POST creator-profile**

- [ ] **Step 3: Visual — charcoal background, magenta save CTA, beige labels (tokens)**

- [ ] **Step 4: Commit** `feat(creator): profile screen with day-job story`

---

### Task 7: API — library + claims list + publish

**Files:**
- Extend: `apps/api/src/catalog/` and `apps/api/src/claims/`
- Tests for list endpoints

- [ ] **Step 1: `GET /v1/creator/tracks` — tracks where creatorId = current user’s CreatorProfile (ATTRIBUTED/PUBLISHED/etc.)**

- [ ] **Step 2: `GET /v1/creator/claims/inbox` — unclaimed tracks? For Phase 1: list tracks status UNCLAIMED that creator can claim (paginated latest) OR claims by user. Spec: claim inbox — `GET /v1/tracks?status=UNCLAIMED` limited + `POST /v1/claims` already exists.

Implement:
- `GET /v1/creator/inbox` — recent UNCLAIMED tracks (title, partner badge, id)
- Existing `POST /v1/claims`
- Existing `POST /v1/catalog/tracks/:id/publish`

- [ ] **Step 3: Commit** `feat(api): creator library and claim inbox endpoints`

---

### Task 8: Library + Claims screens

**Files:**
- Create: `apps/creator/app/(app)/library.tsx`
- Create: `apps/creator/app/(app)/claims.tsx`
- Create: `apps/creator/src/components/TrackRow.tsx`
- Create: `apps/creator/src/components/AiOriginBadge.tsx`

- [ ] **Step 1: Library lists creator tracks with status chip + AI-origin badge + Publish button when ATTRIBUTED**

- [ ] **Step 2: Claims inbox lists UNCLAIMED tracks + Claim button → POST /claims → refresh**

- [ ] **Step 3: Empty states with Wavelength copy (sound-first, not fake-artist cosplay)

- [ ] **Step 4: Commit** `feat(creator): library and claims inbox screens`

---

### Task 9: API + screen — basic stats

**Files:**
- Create: `apps/api` endpoint `GET /v1/creator/stats` — counted plays (7d), track count, published count (aggregate PlayEvent for creator’s tracks)
- Create: `apps/creator/app/(app)/stats.tsx`
- Test aggregate with mock prisma

- [ ] **Step 1: TDD API aggregate**

- [ ] **Step 2: Expo stats cards using tokens (no generic dashboard clutter — one section, headline + numbers)**

- [ ] **Step 3: Commit** `feat(creator): stats endpoint and screen`

---

### Task 10: Payouts ledger summary

**Files:**
- `GET /v1/creator/payouts` — sum PENDING/PAYABLE/PAID for beneficiary creator + beneficiaryRef = user/profile id
- `apps/creator/app/(app)/payouts.tsx`
- Stripe Connect CTA placeholder button (opens docs URL or alert “Connect coming in Phase 1.1”)

- [ ] **Step 1: API + test**

- [ ] **Step 2: Screen shows ledger totals + AI-origin note on earnings**

- [ ] **Step 3: Commit** `feat(creator): payouts summary screen`

---

### Task 11: Brand polish + fonts + motion

**Files:**
- ThemeProvider, load Space Grotesk + DM Sans via `expo-font` / `@expo-google-fonts/*`
- BrandHeader hero on home
- Subtle motion: fade-in on home; pulse on AI-origin badge (Reanimated if already in template; else Animated API)

- [ ] **Step 1: Install fonts and apply**

- [ ] **Step 2: Home composition — Wavelength brand dominant, one headline, one CTA to Claims or Library**

- [ ] **Step 3: Commit** `feat(creator): brand typography and home motion`

---

### Task 12: README + smoke + env

**Files:**
- Update root `README.md` or `apps/creator/README.md`
- Document: start API, set Expo env, `npx expo start`
- Add Jest/Vitest script for creator unit tests; run all green

- [ ] **Step 1: Docs**

- [ ] **Step 2: `cd apps/creator && npm test` + `cd apps/api && npm test`**

- [ ] **Step 3: Commit** `docs: creator app runbook`

---

## Spec coverage (Phase 1)

| Spec item | Task(s) |
|-----------|---------|
| Clerk Expo auth | 4 |
| Profile + day-job story | 5, 6 |
| Claim inbox | 7, 8 |
| Library + publish | 7, 8 |
| AI-origin badge | 8 |
| Stats | 9 |
| Payouts (ledger read) | 10 |
| 80s visual / brand | 2, 11 |
| Stripe Connect full | Deferred stub in 10 |

---

## Self-review notes

- No listener/commission voting in this plan.
- API additions stay thin CRUD/aggregates on existing Prisma models.
- TDD on tokens, API client, and Nest endpoints; Expo screens verified manually / smoke.

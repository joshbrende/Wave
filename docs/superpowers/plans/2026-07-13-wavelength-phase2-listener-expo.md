# Wavelength Phase 2 — Listener Expo App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an Expo listener app where fans browse published AI tracks by category/charts, stream via HLS (or signed URL fallback), save/rate, follow creators, and see commission-eligible badges — authenticated with Clerk against the Phase 0/1 Nest API.

**Architecture:** Standalone Expo Router app in `apps/listener`, mirroring patterns from `apps/creator` (tokens, API client, Clerk). Thin Nest endpoints for public catalog browse, saves, ratings, follows. Playback uses existing `POST /v1/playback/sessions` + `POST /v1/playback/events`. Charts use existing `GET /v1/charts/:slug`. Full commission voting/boosts deferred to Phase 3; show `COMMISSION_ELIGIBLE` / commissioned-TBA badges only.

**Tech Stack:** Expo SDK (match creator ~57), Expo Router, Clerk Expo, `expo-av` for audio, TypeScript, Jest for pure helpers, NestJS API additions.

**Spec:** `docs/superpowers/specs/2026-07-12-wavelength-design.md` §10.3  
**Depends on:** Phase 0–1 on `master`

**Out of scope:** Full commission vote/boost UI, ads SDK wiring (port stub only), personalized “because you saved” rails, listening rooms, Stripe subscription checkout UI (show tier badge stub only).

---

## File structure

```
apps/listener/
  package.json, app.json, tsconfig.json
  app/
    _layout.tsx
    index.tsx
    sign-in.tsx
    (app)/
      _layout.tsx          # tabs: Home, Browse, Charts, Library, Profile
      home.tsx
      browse.tsx
      charts.tsx
      library.tsx          # saved tracks
      profile.tsx
      track/[id].tsx       # player detail
  src/
    theme/tokens.ts        # reuse same VHS palette as creator
    api/client.ts
    api/listener.ts
    components/BrandHeader.tsx
    components/TrackCard.tsx
    components/AiOriginBadge.tsx
    components/CommissionBadge.tsx
    components/MiniPlayer.tsx
  __tests__/
    tokens.test.ts
    api-client.test.ts

apps/api/ additions:
  GET  /v1/catalog/tracks          # published list + category filter + search q
  GET  /v1/catalog/tracks/:id      # track detail
  POST /v1/listener/saves          # toggle save
  GET  /v1/listener/saves
  POST /v1/listener/ratings        # 1-5
  POST /v1/listener/follows        # follow creatorProfileId
  GET  /v1/listener/follows
  Prisma: Save, Rating, Follow models (migration)
```

---

### Task 1: Scaffold Expo listener app

**Files:** `apps/listener/*` (mirror creator scaffold)

- [ ] **Step 1:** Create Expo app with Expo Router (copy/adapt from `apps/creator` structure for speed — same SDK)

```bash
# Prefer copy package.json pattern from creator then npx expo install
```

- [ ] **Step 2:** Home placeholder “Wavelength” brand text

- [ ] **Step 3:** Commit `chore: scaffold Wavelength listener Expo app`

---

### Task 2: Tokens + API client (TDD)

**Files:**
- `apps/listener/src/theme/tokens.ts` — same charcoal/magenta/beige/orange/yellow/red as creator
- `apps/listener/src/api/client.ts` — same `createApiClient` pattern
- Tests

- [ ] **Step 1:** Failing tests then implement

- [ ] **Step 2:** Commit `feat(listener): design tokens and API client`

---

### Task 3: Clerk auth + tabs

**Files:** sign-in, `(app)/_layout` tabs Home/Browse/Charts/Library/Profile

- [ ] **Step 1:** ClerkProvider + SecureStore tokenCache

- [ ] **Step 2:** Auth-gated tabs; `.env.example` with `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_API_URL`

- [ ] **Step 3:** Commit `feat(listener): Clerk auth and listener tabs`

---

### Task 4: Prisma Save / Rating / Follow + migration

**Files:** `apps/api/prisma/schema.prisma`, migration SQL

```prisma
model Save {
  id        String   @id @default(cuid())
  userId    String
  trackId   String
  createdAt DateTime @default(now())
  @@unique([userId, trackId])
  @@index([userId])
}

model Rating {
  id        String   @id @default(cuid())
  userId    String
  trackId   String
  score     Int      // 1..5
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([userId, trackId])
}

model Follow {
  id               String   @id @default(cuid())
  userId           String
  creatorProfileId String
  createdAt        DateTime @default(now())
  @@unique([userId, creatorProfileId])
}
```

- [ ] **Step 1:** Schema + UTF-8 migration + `migration_lock.toml` already exists

- [ ] **Step 2:** Commit `feat(db): save rating follow models for listeners`

---

### Task 5: API — browse published catalog

**Files:** extend catalog module

- [ ] **Step 1:** TDD `GET /v1/catalog/tracks?category=&q=&limit=`
  - Only `status in (PUBLISHED, COMMISSION_ELIGIBLE, COMMISSIONED, COMMISSION_RELEASED)`
  - Include partner name, creator display, categories, aiOrigin, status

- [ ] **Step 2:** `GET /v1/catalog/tracks/:id` detail

- [ ] **Step 3:** Commit `feat(api): public catalog browse and track detail`

---

### Task 6: API — saves, ratings, follows

**Files:** new `apps/api/src/listener/` module

- [ ] **Step 1:** TDD toggle save, upsert rating 1–5, toggle follow

- [ ] **Step 2:** Endpoints with ClerkAuthGuard + rate limits where sensible

- [ ] **Step 3:** Commit `feat(api): listener saves ratings and follows`

---

### Task 7: Home + Browse screens

**Files:** `home.tsx`, `browse.tsx`, TrackCard, BrandHeader, AiOriginBadge, CommissionBadge

- [ ] **Step 1:** Home — Wavelength hero, one headline, CTA to Browse; charts teaser below fold (fetch global chart top 5)

- [ ] **Step 2:** Browse — category chips from `GET /v1/catalog/categories`, list tracks, search box

- [ ] **Step 3:** Commit `feat(listener): home and browse screens`

---

### Task 8: Charts screen

**Files:** `charts.tsx`

- [ ] **Step 1:** Load `GET /v1/charts/global`, show ranked list with commission-eligible badge when status warrants

- [ ] **Step 2:** Tap → track detail

- [ ] **Step 3:** Commit `feat(listener): charts screen`

---

### Task 9: Track detail + player

**Files:** `track/[id].tsx`, MiniPlayer, use `expo-av` Audio

- [ ] **Step 1:** Load track detail; `POST /playback/sessions` → play signed URL with expo-av

- [ ] **Step 2:** Progress → `POST /playback/events` (throttle ~5s) with deviceHash

- [ ] **Step 3:** Save / Rate (1–5) / Share (Share API) / Follow creator buttons

- [ ] **Step 4:** Commit `feat(listener): track player save rate follow`

---

### Task 10: Library (saves) + Profile stub

**Files:** `library.tsx`, `profile.tsx`

- [ ] **Step 1:** Library lists `GET /v1/listener/saves`

- [ ] **Step 2:** Profile shows me + tier stub “Free listener” + sign out

- [ ] **Step 3:** Commit `feat(listener): saved library and profile`

---

### Task 11: Brand polish + motion

- Fonts Space Grotesk + DM Sans (same as creator)
- Chart pulse / home fade
- Commit `feat(listener): brand typography and motion`

---

### Task 12: README + verify

- `apps/listener/README.md`
- Root README link
- `apps/api` + `apps/listener` tests green
- Commit `docs: listener app runbook`

---

## Spec coverage

| Spec item | Task(s) |
|-----------|---------|
| Brand-led home | 7, 11 |
| Browse/categories | 5, 7 |
| Charts | 8 |
| HLS/signed playback | 9 |
| Save/share/rate | 6, 9, 10 |
| Follow creators | 6, 9 |
| Commission badges (not full vote) | 7, 8 |
| Free/sub/boost tiers UI | Stub on profile only |
| Ads / notifications push | Deferred |

---

## Self-review notes

- Reuse creator tokens/API client patterns — do not invent a third design system.
- Vote/boost/commission campaigns = Phase 3.
- Playback integrity already server-side (30s / 50% rules).

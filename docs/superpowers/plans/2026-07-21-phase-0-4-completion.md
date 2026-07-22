# Phase 0–4 Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close in-scope gaps so Phases 0–4 meet their original acceptance goals, with Phase 5+ items remaining parked per the deferred-scope closure.

**Architecture:** Apps already exist (`api`, `creator`, `listener`, `admin`, plus parallel `web`). This plan hardens smoke paths, docs, and a few missing Phase 1–2 features (share logging, MiniPlayer, admin port/seed) — it does not re-scaffold phases or pull Phase 5+ work.

**Tech Stack:** NestJS/Prisma, Expo Router, Next.js admin, Vitest, Clerk.

## Global Constraints

- Do **not** implement items in `docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md` (Connect payouts UI, DMCA product, HLS vendor, ads SDK, Meilisearch, websockets, artist portal upload, etc.).
- Prefer existing patterns in each app; no new purple/cream redesigns.
- `apps/web` is parallel — fix only if a task explicitly names it; do not block Phase 0–4 on web polish.
- Commits are frequent and scoped per task.

## Explicitly not in this plan (Phase 0 infra debt — separate follow-on)

These were in the original Phase 0 plan but are ops/infra, not product surfaces. Track later; do not block completion:

- `identity/clerk-webhook.controller.ts`
- BullMQ `ingest.processor` / `play-event.processor` (sync path OK today)
- OpenTelemetry wiring
- `env.validation.ts` / global HTTP exception filter polish

---

## File structure (touched by this plan)

```
README.md                                          # phase status + acceptance
apps/api/prisma/seed.ts                            # optional ADMIN from env
apps/api/test/seed/admin-role.spec.ts              # pure helper test
apps/admin/package.json                            # next dev -p 3002
apps/admin/README.md                               # port + smoke checklist
apps/creator/README.md                             # commission badge note
apps/listener/README.md                            # commission + share smoke
apps/listener/src/api/listener.ts                  # createShare
apps/listener/__tests__/listener-api.test.ts       # share client test
apps/listener/src/components/MiniPlayer.tsx        # new
apps/listener/app/(app)/_layout.tsx                # mount MiniPlayer
apps/listener/app/(app)/track/[id].tsx             # share → API; now-playing
apps/listener/src/playback/PlaybackContext.tsx     # thin now-playing state
```

---

### Task 1: Root phase status + acceptance pointers

**Files:**
- Modify: `README.md` (near top, after surface table)
- Reference: `docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md`

**Interfaces:**
- Produces: Documented Phase 0–4 vs Phase 5+ split for humans and agents

- [ ] **Step 1: Add phase status section to root README**

Insert after the surface table in `README.md`:

```markdown
## Phase status

| Phase | Surface | Status |
|-------|---------|--------|
| 0 | `apps/api` | In progress — completion plan `docs/superpowers/plans/2026-07-21-phase-0-4-completion.md` |
| 1 | `apps/creator` | In progress — same plan |
| 2 | `apps/listener` | In progress — same plan |
| 3 | Commissioning | In progress — same plan |
| 4 | `apps/admin` | In progress — same plan |

Deferred product work (Connect payouts UI, DMCA, HLS vendor, ads, search, …) lives in
[`docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md`](docs/superpowers/specs/2026-07-21-deferred-scope-phase5-closure.md) as **Phase 5+**. Do not expand Phases 0–4 with those items.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "$(cat <<'EOF'
docs: mark Phase 0–4 completion track and Phase 5+ deferral

EOF
)"
```

---

### Task 2: Seed optional ADMIN role for portal smoke

**Files:**
- Modify: `apps/api/prisma/seed.ts`
- Modify: `apps/admin/README.md` (Grant admin access section)
- Modify: root `README.md` Environment section

**Interfaces:**
- Consumes: `process.env.SEED_ADMIN_CLERK_USER_ID` (optional string)
- Produces: User with `roles` including `ADMIN` when env set

- [ ] **Step 1: Write helper test**

Create `apps/api/test/seed/admin-role.spec.ts`:

```typescript
import { describe, expect, it } from 'vitest';

export function rolesWithAdmin(existing: string[]): string[] {
  const set = new Set(existing);
  set.add('ADMIN');
  set.add('LISTENER');
  return [...set];
}

describe('rolesWithAdmin', () => {
  it('adds ADMIN without dropping CREATOR', () => {
    expect(rolesWithAdmin(['CREATOR', 'LISTENER']).sort()).toEqual(
      ['ADMIN', 'CREATOR', 'LISTENER'].sort(),
    );
  });
});
```

- [ ] **Step 2: Run test**

Run: `cd apps/api && npx vitest run test/seed/admin-role.spec.ts`  
Expected: PASS

- [ ] **Step 3: Wire seed.ts**

At end of seed `main()` (before disconnect), add:

```typescript
  const adminClerkId = process.env.SEED_ADMIN_CLERK_USER_ID?.trim();
  if (adminClerkId) {
    await prisma.user.upsert({
      where: { clerkUserId: adminClerkId },
      update: {
        roles: ['ADMIN', 'LISTENER', 'CREATOR'],
      },
      create: {
        clerkUserId: adminClerkId,
        displayName: 'Wave Admin',
        email: `${adminClerkId.replace(/[^a-zA-Z0-9_-]/g, '_')}@admin.wavelength.local`,
        roles: ['ADMIN', 'LISTENER', 'CREATOR'],
      },
    });
    console.log(`Seeded ADMIN role for clerkUserId=${adminClerkId}`);
  }
```

Match Prisma `User.roles` shape used by existing seed rows (`roles: ['CREATOR', 'LISTENER']`).

- [ ] **Step 4: Document env**

In root `README.md` Environment block add:

```bash
# Optional: grant ADMIN on seed (Clerk user id from dashboard)
# SEED_ADMIN_CLERK_USER_ID="user_..."
```

In `apps/admin/README.md` replace the Grant admin sentence with:

```markdown
Grant admin access by setting `SEED_ADMIN_CLERK_USER_ID` to your Clerk user id and re-running `npx prisma db seed` in `apps/api`, or by updating `User.roles` to include `ADMIN` in the database.
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma/seed.ts apps/api/test/seed/admin-role.spec.ts README.md apps/admin/README.md
git commit -m "$(cat <<'EOF'
feat(api): optional SEED_ADMIN_CLERK_USER_ID for admin portal smoke

EOF
)"
```

---

### Task 3: Admin default port 3002 + smoke checklist

**Files:**
- Modify: `apps/admin/package.json`
- Modify: `apps/admin/README.md`

**Interfaces:**
- Produces: `npm run dev` → `http://localhost:3002` (avoids collision with `apps/web` on 3001)

- [ ] **Step 1: Change scripts**

In `apps/admin/package.json`:

```json
"dev": "next dev --port 3002",
"start": "next start --port 3002",
```

- [ ] **Step 2: Update README run + smoke**

Replace Open line with `http://localhost:3002`.

Append:

```markdown
## Smoke checklist (Phase 4)

1. API running on `:3000`; user has `ADMIN` role (`GET /v1/me`).
2. Open `/dashboard` — no forbidden gate.
3. `/commission/new` — create campaign on a commission-eligible track.
4. `/commission/[id]` — close vote; confirm winner visible to admin only.
5. `/charts` — recompute or freeze.
6. `/claims` — contested list loads (may be empty).
7. `/partners` — partner row counts load.
```

- [ ] **Step 3: Commit**

```bash
git add apps/admin/package.json apps/admin/README.md
git commit -m "$(cat <<'EOF'
fix(admin): use port 3002 and document Phase 4 smoke checklist

EOF
)"
```

---

### Task 4: Listener share → `POST /v1/listener/shares`

**Files:**
- Modify: `apps/listener/src/api/listener.ts`
- Modify: `apps/listener/__tests__/listener-api.test.ts`
- Modify: `apps/listener/app/(app)/track/[id].tsx`

**Interfaces:**
- Consumes: Nest `POST /v1/listener/shares` body `{ trackId: string; channel: 'copy' | 'system' }`
- Produces: `api.createShare({ trackId, channel: 'system' })`

- [ ] **Step 1: Failing test for client method**

In `apps/listener/__tests__/listener-api.test.ts`, add a test matching existing mock/`createApiClient` patterns:

```typescript
it('createShare posts trackId and channel', async () => {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify({ ok: true }), { status: 201 }),
  );
  // build client with fetchMock the same way other tests do
  await client.createShare({ trackId: 't1', channel: 'system' });
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('/v1/listener/shares'),
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ trackId: 't1', channel: 'system' }),
    }),
  );
});
```

- [ ] **Step 2: Run test — expect FAIL (method missing)**

Run: `cd apps/listener && npm test -- __tests__/listener-api.test.ts`  
Expected: FAIL — `createShare` undefined

- [ ] **Step 3: Implement on API client**

In `apps/listener/src/api/listener.ts` inside the factory / `useListenerApi` object:

```typescript
createShare: (input: { trackId: string; channel: 'copy' | 'system' }) =>
  api.post('/v1/listener/shares', input),
```

Match existing `api.post` / `request` helper naming in `createApiClient`.

- [ ] **Step 4: Wire Share button**

In `apps/listener/app/(app)/track/[id].tsx`, around `Share.share`:

```typescript
try {
  await listenerApi.createShare({ trackId: track.id, channel: 'system' });
} catch {
  /* analytics best-effort */
}
await Share.share({ /* keep existing payload */ });
```

- [ ] **Step 5: Re-run tests — expect PASS**

- [ ] **Step 6: Commit**

```bash
git add apps/listener/src/api/listener.ts apps/listener/__tests__/listener-api.test.ts "apps/listener/app/(app)/track/[id].tsx"
git commit -m "$(cat <<'EOF'
feat(listener): log system shares to Nest shares endpoint

EOF
)"
```

---

### Task 5: Listener MiniPlayer

**Files:**
- Create: `apps/listener/src/playback/PlaybackContext.tsx`
- Create: `apps/listener/src/components/MiniPlayer.tsx`
- Modify: `apps/listener/app/(app)/_layout.tsx`
- Modify: `apps/listener/app/(app)/track/[id].tsx`

**Interfaces:**
- Produces: `PlaybackProvider` with `{ track, isPlaying, setNowPlaying, setPlaying }`
- MiniPlayer shows title when `track != null`; tap → `/track/[id]`

- [ ] **Step 1: Add PlaybackContext**

Create `apps/listener/src/playback/PlaybackContext.tsx` (omit `'use client'` if RN-only; match other context files):

```tsx
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CatalogTrack } from '../api/listener';

type PlaybackState = {
  track: CatalogTrack | null;
  isPlaying: boolean;
  setNowPlaying: (track: CatalogTrack | null, isPlaying?: boolean) => void;
  setPlaying: (isPlaying: boolean) => void;
};

const PlaybackContext = createContext<PlaybackState | null>(null);

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<CatalogTrack | null>(null);
  const [isPlaying, setPlaying] = useState(false);
  const value = useMemo(
    () => ({
      track,
      isPlaying,
      setNowPlaying: (next: CatalogTrack | null, playing = true) => {
        setTrack(next);
        setPlaying(Boolean(next) && playing);
      },
      setPlaying,
    }),
    [track, isPlaying],
  );
  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>;
}

export function usePlayback() {
  const ctx = useContext(PlaybackContext);
  if (!ctx) throw new Error('usePlayback requires PlaybackProvider');
  return ctx;
}
```

- [ ] **Step 2: MiniPlayer UI**

Create `apps/listener/src/components/MiniPlayer.tsx`. Read `apps/listener/src/theme/tokens.ts` first and use real token keys (example assumes `colors.border` / `surface` / `text` / `accent` — replace if different):

```tsx
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePlayback } from '../playback/PlaybackContext';
import { tokens } from '../theme/tokens';

export function MiniPlayer() {
  const { track, isPlaying, setPlaying } = usePlayback();
  if (!track) return null;
  return (
    <View style={styles.bar}>
      <Link href={`/track/${track.id}`} asChild>
        <Pressable style={styles.titleHit}>
          <Text numberOfLines={1} style={styles.title}>
            {track.title}
          </Text>
        </Pressable>
      </Link>
      <Pressable
        onPress={() => setPlaying(!isPlaying)}
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
      >
        <Text style={styles.control}>{isPlaying ? 'Pause' : 'Play'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.border,
    backgroundColor: tokens.colors.surface,
  },
  titleHit: { flex: 1 },
  title: { color: tokens.colors.text, fontWeight: '600' },
  control: { color: tokens.colors.accent, fontWeight: '700' },
});
```

- [ ] **Step 3: Mount provider + MiniPlayer in `(app)/_layout.tsx`**

Wrap tab layout with `PlaybackProvider`; render `<MiniPlayer />` above the tab bar / at bottom of the app shell.

- [ ] **Step 4: Track screen updates context**

When sound loads / play / pause on `track/[id].tsx`, call `setNowPlaying(track, true|false)`.

**v1 acceptance:** MiniPlayer may update UI state and deep-link to the track screen for transport; lifting `Audio.Sound` into context is optional.

**Done when:** With a track playing on the detail screen, navigating to Home still shows a bottom bar with the track title.

- [ ] **Step 5: Manual smoke** — play track → switch tab → MiniPlayer visible

- [ ] **Step 6: Commit**

```bash
git add apps/listener/src/playback apps/listener/src/components/MiniPlayer.tsx "apps/listener/app/(app)/_layout.tsx" "apps/listener/app/(app)/track/[id].tsx"
git commit -m "$(cat <<'EOF'
feat(listener): add MiniPlayer now-playing bar for Phase 2

EOF
)"
```

---

### Task 6: Commission smoke docs (Phases 1 + 2 + 3)

**Files:**
- Modify: `apps/listener/README.md`
- Modify: `apps/creator/README.md`

- [ ] **Step 1: Listener README — Useful screens + smoke**

Add Commission routes and:

```markdown
## Commission smoke (Phase 3)

1. Sign in (Clerk).
2. Open Commission tab → active campaign.
3. Cast one vote; confirm locked.
4. Boost with stub checkout (`PAYMENT_PROVIDER=stub`); tallies update after recorded.
5. Before admin release, winner name must not appear.
6. After admin release, winner visible; creator library shows released badge.
```

- [ ] **Step 2: Creator README**

Note that library rows show commission TBA / released via `CommissionStatusBadge` when the API returns `commission` summary on `GET /v1/creator/tracks`.

- [ ] **Step 3: Commit**

```bash
git add apps/listener/README.md apps/creator/README.md
git commit -m "$(cat <<'EOF'
docs: add Phase 3 commission smoke steps for Expo apps

EOF
)"
```

---

### Task 7: Regression gate + mark phases complete in README

**Files:**
- Modify: `README.md` (phase status table → Complete after gates pass)

- [ ] **Step 1: Run API tests**

```bash
cd apps/api && npm test
```

Expected: all suites PASS (or document any pre-existing failures separately — do not “fix” by deleting tests).

- [ ] **Step 2: Run listener unit tests**

```bash
cd apps/listener && npm test
```

Expected: PASS including `createShare`.

- [ ] **Step 3: Update README phase status**

Set each Phase 0–4 row to `Complete` once Tasks 1–6 are done and Step 1–2 pass.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "$(cat <<'EOF'
docs: mark Phases 0–4 complete after completion-plan gates

EOF
)"
```

---

## Spec coverage

| Requirement | Task |
|-------------|------|
| Deferred Phase 5+ stays parked | 1 (pointer), Global Constraints |
| Admin smoke without port clash | 3 |
| ADMIN seed path | 2 |
| Listener shares API used | 4 |
| Phase 2 MiniPlayer | 5 |
| Commission smoke docs | 6 |
| Regression + status flip | 7 |

## Self-review

- No Phase 5+ product items in tasks.
- MiniPlayer token keys must be read from `tokens.ts` at implement time.
- `createShare` channel union matches Nest DTO (`copy` \| `system`).
- Seed `roles` shape must match Prisma `User.roles` (scalar enum list as used today).

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-21-phase-0-4-completion.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks
2. **Inline Execution** — run tasks in this session with checkpoints

Which approach?

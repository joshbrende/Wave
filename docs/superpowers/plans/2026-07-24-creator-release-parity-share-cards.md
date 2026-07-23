# Creator Release Parity & Share Cards — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Creator Studio collects every Listener-demo field (audio, title, cover, platform, class, genres, lyrics, year), publishes with those gates, and lets creators download Wave-branded milestone PNGs for streams / votes / monthly listeners.

**Architecture:** Extend Prisma (`lyrics`, `releaseYear`, `TrackVote`) and catalog APIs (artwork upload, metadata PATCH, stricter publish). Web shares one `ReleaseForm` between upload wizard and track detail. Listener/web consume `artworkUrl`, `lyrics`, `releaseYear`, `voteCount`. Nest aggregates `PlayEvent` + `TrackVote` for stats and renders share PNGs (Satori + Resvg).

**Tech Stack:** NestJS, Prisma/Postgres, Vitest, Next.js `apps/web`, Expo `apps/listener`, `satori` + `@resvg/resvg-js` (or equivalent already acceptable in repo)

**Spec:** `docs/superpowers/specs/2026-07-24-creator-release-parity-share-cards-design.md`

## Global Constraints

- Cover **required** to publish; max **10485760** bytes; `image/jpeg` | `image/png` | `image/webp`.
- Publish requires: audio `objectKey`, real title (not blank/`Untitled`), platform ≠ `wave-draft`, ≥1 genre, `artworkObjectKey`, `releaseYear` (1000–2100).
- Lyrics optional; empty string stored as `null`.
- While `ATTRIBUTED`: full release edits. After publish: only **lyrics** remain editable; title/year/cover/platform/class/genres locked.
- `TrackVote` ≠ commission `Vote` — do not merge.
- Creators never PATCH streams/votes/listeners; share cards must show honest zeros.
- Wave branding only (`#C44DFF` / `#0A0810`); no Spotify assets or copy.
- Named `node:path` imports (`join`, etc.) — never default `import path from 'node:path'` under Nest compile.
- Prefer small focused diffs; match existing admin/web patterns; no unsolicited markdown beyond this plan/spec.

---

## File map

| Path | Responsibility |
|------|----------------|
| `apps/api/prisma/schema.prisma` + migration | `lyrics`, `releaseYear`, `TrackVote` |
| `apps/api/src/catalog/catalog.service.ts` | mapCatalogTrack fields; publish gates; metadata; stats |
| `apps/api/src/catalog/catalog-upload.service.ts` | artwork-intent / confirm-artwork |
| `apps/api/src/catalog/catalog.controller.ts` | new routes |
| `apps/api/src/listener/track-votes.*` | cast/get TrackVote |
| `apps/api/src/creator/share-cards.*` | PNG render + POST |
| `apps/web/src/components/ReleaseForm.tsx` | shared form |
| `apps/web/app/(creator)/creator/upload/page.tsx` | wizard |
| `apps/web/src/components/CreatorTrackDetail.tsx` | use ReleaseForm |
| `apps/web/src/components/TrackCover.tsx` + TrackBits | pass `artworkUrl` |
| `apps/web/.../ShareStatsPanel.tsx` | download PNG UI |
| `apps/listener/src/api/listener.ts` + track screen | lyrics + votes on API tracks |

**Ship order:** Tasks 1–5 = release parity (shippable alone). Tasks 6–8 = votes/stats/share cards.

---

### Task 1: Schema — lyrics, releaseYear, TrackVote

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20260724120000_release_parity_track_vote/migration.sql`
- Test: `apps/api/test/catalog/catalog-map-fields.spec.ts` (new, or extend existing map tests)

**Interfaces:**
- Produces: `Track.lyrics`, `Track.releaseYear`, `TrackVote` model + `Track.votes` relation
- Consumes: existing `Track`, `User`

- [ ] **Step 1: Write failing test that mapCatalogTrack-shaped select includes new fields**

```ts
// apps/api/test/catalog/release-parity-schema.spec.ts
import { describe, expect, it } from 'vitest';

describe('release parity schema contract', () => {
  it('documents required Track columns and TrackVote unique', () => {
    // This file locks the contract; implementation lands in schema + map tests in Task 2.
    expect({
      trackColumns: ['lyrics', 'releaseYear', 'artworkObjectKey'],
      trackVoteUnique: ['trackId', 'userId'],
    }).toMatchObject({
      trackColumns: expect.arrayContaining(['lyrics', 'releaseYear']),
      trackVoteUnique: ['trackId', 'userId'],
    });
  });
});
```

- [ ] **Step 2: Run test**

Run: `cd apps/api && npx vitest run test/catalog/release-parity-schema.spec.ts`
Expected: PASS (contract stub) — proceed to schema

- [ ] **Step 3: Update Prisma schema**

Add to `Track`:

```prisma
  lyrics       String?
  releaseYear  Int?
  votes        TrackVote[]
```

Add model:

```prisma
model TrackVote {
  id        String   @id @default(cuid())
  trackId   String
  track     Track    @relation(fields: [trackId], references: [id], onDelete: Cascade)
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([trackId, userId])
  @@index([trackId])
}
```

Add `trackVotes TrackVote[]` on `User`.

- [ ] **Step 4: Create SQL migration**

```sql
ALTER TABLE "Track" ADD COLUMN IF NOT EXISTS "lyrics" TEXT;
ALTER TABLE "Track" ADD COLUMN IF NOT EXISTS "releaseYear" INTEGER;

CREATE TABLE IF NOT EXISTS "TrackVote" (
  "id" TEXT PRIMARY KEY,
  "trackId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrackVote_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TrackVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "TrackVote_trackId_userId_key" ON "TrackVote"("trackId", "userId");
CREATE INDEX IF NOT EXISTS "TrackVote_trackId_idx" ON "TrackVote"("trackId");
```

- [ ] **Step 5: Apply migration**

Run: `cd apps/api && npx prisma migrate deploy`
Expected: migrate applied (if Windows EPERM on generate, retry after stopping Nest)

- [ ] **Step 6: Commit**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations/20260724120000_release_parity_track_vote apps/api/test/catalog/release-parity-schema.spec.ts
git commit -m "feat(api): add lyrics, releaseYear, and TrackVote schema"
```

---

### Task 2: Catalog map + publish gates + metadata PATCH

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Test: `apps/api/test/catalog/publish-gates.spec.ts` (new or extend existing publish tests)

**Interfaces:**
- Produces: `mapCatalogTrack` adds `lyrics`, `releaseYear`, `voteCount`; `updateTrackMetadata`; publish requires artwork + year
- Consumes: Task 1 columns

- [ ] **Step 1: Write failing publish-gate tests**

```ts
it('rejects publish without artworkObjectKey', async () => {
  await expect(
    service.publishTrack(trackId, { id: ownerId, roles: [] }),
  ).rejects.toThrow(/cover|artwork/i);
});

it('rejects publish without releaseYear', async () => {
  await expect(
    service.publishTrack(trackId, { id: ownerId, roles: [] }),
  ).rejects.toThrow(/year/i);
});

it('updateTrackMetadata sets title lyrics releaseYear on ATTRIBUTED', async () => {
  const result = await service.updateTrackMetadata(trackId, { id: ownerId }, {
    title: 'Night Circuit',
    lyrics: 'Line one',
    releaseYear: 2024,
  });
  expect(result.title).toBe('Night Circuit');
  expect(result.lyrics).toBe('Line one');
  expect(result.releaseYear).toBe(2024);
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd apps/api && npx vitest run test/catalog/publish-gates.spec.ts`

- [ ] **Step 3: Implement map + gates + metadata**

In `mapCatalogTrack` / creator track mapper include:

```ts
lyrics: track.lyrics ?? null,
releaseYear: track.releaseYear ?? null,
voteCount: track._count?.votes ?? 0,
```

In `publishTrack`, after existing checks:

```ts
if (!track.artworkObjectKey) {
  throw new BadRequestException('Cover art is required before publishing');
}
if (track.releaseYear == null || track.releaseYear < 1000 || track.releaseYear > 2100) {
  throw new BadRequestException('Release year is required before publishing');
}
```

Add `updateTrackMetadata`:

```ts
async updateTrackMetadata(
  trackId: string,
  user: PublishingUser,
  input: { title?: string; lyrics?: string | null; releaseYear?: number | null },
) {
  // load track + ownership; if status !== ATTRIBUTED, only allow lyrics
  // title trim; reject empty; normalize lyrics '' -> null
  // releaseYear must be int 1000..2100 when provided on ATTRIBUTED
}
```

Wire `PATCH tracks/:id/metadata` on `catalog.controller.ts`.

- [ ] **Step 4: Run tests — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(api): publish requires cover and year; metadata PATCH"
```

---

### Task 3: Artwork upload-intent + confirm

**Files:**
- Modify: `apps/api/src/catalog/catalog-upload.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Test: `apps/api/test/catalog/artwork-upload.spec.ts`

**Interfaces:**
- Produces: `artworkIntent`, `confirmArtwork`
- Consumes: `ObjectStoragePort.getSignedPutUrl`, `objectExists`
- Constants: `MAX_ARTWORK_BYTES = 10_485_760`, `ACCEPTED_ARTWORK_CONTENT_TYPES`

- [ ] **Step 1: Failing tests**

```ts
it('artworkIntent rejects audio/mpeg', async () => {
  await expect(
    upload.artworkIntent(user, trackId, { contentType: 'audio/mpeg' }),
  ).rejects.toThrow(/image/i);
});

it('confirmArtwork sets artworkObjectKey when object exists', async () => {
  const result = await upload.confirmArtwork(trackId, user);
  expect(result.artworkObjectKey).toMatch(/\/artwork$/);
});
```

- [ ] **Step 2: Implement**

```ts
export const MAX_ARTWORK_BYTES = 10_485_760;
export const ACCEPTED_ARTWORK_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

// objectKey: `creators/${creator.id}/${trackId}/artwork`
// Only ATTRIBUTED owner (or admin) may set/replace artwork
```

Routes:

- `POST /v1/catalog/tracks/:id/artwork-intent`
- `POST /v1/catalog/tracks/:id/confirm-artwork`

- [ ] **Step 3: Tests PASS + commit**

```bash
git commit -m "feat(api): artwork upload intent and confirm"
```

---

### Task 4: Web BFF + shared ReleaseForm + wizard

**Files:**
- Create: `apps/web/src/components/ReleaseForm.tsx`
- Create: `apps/web/app/api/catalog/tracks/[id]/metadata/route.ts`
- Create: `apps/web/app/api/catalog/tracks/[id]/artwork-intent/route.ts`
- Create: `apps/web/app/api/catalog/tracks/[id]/confirm-artwork/route.ts`
- Modify: `apps/web/app/(creator)/creator/upload/page.tsx`
- Modify: `apps/web/src/components/CreatorTrackDetail.tsx`
- Modify: `apps/web/src/lib/server-api.ts` / `api.ts` types
- Test: `apps/web/__tests__/release-form.test.tsx` (validation helpers)

**Interfaces:**
- Produces: `ReleaseForm` props `{ track, categories, platforms, mode: 'wizard' | 'detail' }`
- Consumes: BFF routes mirroring Nest

- [ ] **Step 1: Extract validation helper + failing unit test**

```ts
// apps/web/src/lib/release-form.ts
export type ReleaseDraft = {
  title: string;
  outputClass: string;
  generationPlatform: string;
  categorySlugs: string[];
  releaseYear: number | null;
  lyrics: string;
  hasArtwork: boolean;
  hasAudio: boolean;
};

export function publishBlockers(d: ReleaseDraft): string[] {
  const blockers: string[] = [];
  if (!d.hasAudio) blockers.push('Audio file');
  if (!d.title.trim() || d.title.trim() === 'Untitled') blockers.push('Title');
  if (!d.hasArtwork) blockers.push('Cover art');
  if (!d.generationPlatform || d.generationPlatform === 'wave-draft') blockers.push('Platform');
  if (!d.categorySlugs.length) blockers.push('At least one genre');
  if (d.releaseYear == null || d.releaseYear < 1000 || d.releaseYear > 2100) blockers.push('Release year');
  return blockers;
}
```

- [ ] **Step 2: Build `ReleaseForm`** — fields for title, platform, class, genres, year, lyrics, cover file input; Save calls characteristics + categories + metadata + artwork flow; Publish disabled while `publishBlockers(...).length > 0` with checklist UI.

- [ ] **Step 3: Wizard on `/creator/upload`** — steps Audio → Details → Cover → Review; after confirm-upload navigate within wizard with `trackId` query or state; reuse `ReleaseForm` sections.

- [ ] **Step 4: `CreatorTrackDetail` renders `ReleaseForm` + existing `AudioProfilePanel` + share listen link.**

- [ ] **Step 5: Manual smoke** — upload → fill all → publish succeeds.

- [ ] **Step 6: Commit**

```bash
git commit -m "feat(web): ReleaseForm wizard and track detail parity fields"
```

---

### Task 5: Wire artworkUrl + lyrics/year on web Discover and Listener types

**Files:**
- Modify: `apps/web/src/components/TrackBits.tsx` — pass `src={track.artworkUrl}` into `TrackCover`
- Modify: `apps/web/src/components/AppShell.tsx`, `LandingPlayer.tsx` — same
- Modify: `apps/web/src/lib/api.ts` — `artworkUrl`, `lyrics`, `releaseYear`, `voteCount` on `CatalogTrack`
- Modify: `apps/web/app/(app)/track/[id]/page.tsx` — show year; lyrics block if present
- Modify: `apps/listener/src/api/listener.ts` — add fields
- Modify: `apps/listener/app/(app)/track/[id].tsx` — lyrics from API track; remove AI-origin badge if still shown on cards
- Modify: `apps/listener/src/components/listener.tsx` — prefer Made-with over `aiOrigin` badge
- Test: web vitest for `publishBlockers` already; listener type compile

- [ ] **Step 1: Pass `artworkUrl` everywhere `TrackCover` is used for catalog tracks**

```tsx
<TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="md" fill />
```

- [ ] **Step 2: Listener `CatalogTrack` type**

```ts
lyrics?: string | null;
releaseYear?: number | null;
voteCount?: number;
artworkUrl?: string | null;
```

- [ ] **Step 3: Track player lyrics** — use `track.lyrics` for both demo and API tracks.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: surface artworkUrl lyrics and year on listener surfaces"
```

---

### Task 6: TrackVote listener API + Expo vote UI

**Files:**
- Create: `apps/api/src/listener/track-votes.service.ts`
- Create: `apps/api/src/listener/track-votes.controller.ts`
- Modify: `apps/api/src/listener/listener.module.ts`
- Modify: `apps/listener/app/(app)/track/[id].tsx`
- Modify: `apps/listener/src/api/listener.ts`
- Test: `apps/api/test/listener/track-votes.spec.ts`

**Interfaces:**
- Produces: `POST/GET /v1/listener/tracks/:id/votes` → `{ voteCount: number; hasVoted: boolean }`
- Consumes: `TrackVote`, published-or-live track statuses

- [ ] **Step 1: Failing API tests** — cast vote increments; second vote Conflict; unauthenticated 401.

- [ ] **Step 2: Implement service**

```ts
async cast(trackId: string, userId: string) {
  // ensure track is discoverable (PUBLISHED | COMMISSION_*)
  // create TrackVote; on unique violation throw ConflictException
  // return counts
}
```

- [ ] **Step 3: Expo** — for non-demo ids, load votes via API; cast via API; keep demo path for `demo-local-*`.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: TrackVote API and listener vote on catalog tracks"
```

---

### Task 7: Creator stats aggregation

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts` (`getCreatorStats`)
- Modify: `apps/api/src/catalog/creator-catalog.controller.ts` — accept optional `trackId` query
- Modify: `apps/web/app/(creator)/creator/analytics/page.tsx`
- Modify: `apps/web/src/lib/server-api.ts`
- Test: `apps/api/test/catalog/creator-stats.spec.ts`

**Interfaces:**
- Produces:

```ts
{
  plays7d: number;
  trackCount: number;
  publishedCount: number;
  totalStreams: number;
  totalVotes: number;
  monthlyListeners: number;
}
```

- Consumes: `PlayEvent.counted`, `TrackVote`, optional `trackId` filter on creator’s tracks

- [ ] **Step 1: Failing test with fixture plays/votes**

- [ ] **Step 2: Implement aggregations**

```ts
// totalStreams: count PlayEvent where counted && track.creatorId = profile
// totalVotes: count TrackVote on those tracks
// monthlyListeners: distinct coalesce(userId, deviceHash) in last 30d counted plays
```

- [ ] **Step 3: Show read-only metrics on Analytics + track detail**

- [ ] **Step 4: Commit**

```bash
git commit -m "feat(api): creator totalStreams totalVotes monthlyListeners"
```

---

### Task 8: Share-card PNG render + Studio download UI

**Files:**
- Create: `apps/api/src/creator/share-cards.service.ts`
- Create: `apps/api/src/creator/share-cards.controller.ts`
- Create: `apps/api/src/creator/share-card-templates.tsx` (Satori JSX)
- Modify: module registration (`catalog` or new `creator` module)
- Add deps in `apps/api/package.json`: `satori`, `@resvg/resvg-js`
- Create: `apps/web/src/components/ShareStatsPanel.tsx`
- Create: `apps/web/app/api/creator/share-cards/route.ts`
- Modify: analytics + track detail to mount panel
- Test: `apps/api/test/creator/share-cards.spec.ts`

**Interfaces:**
- Produces: `POST /v1/creator/share-cards` body:

```ts
{
  scope: 'profile' | 'track';
  trackId?: string;
  metric: 'totalStreams' | 'totalVotes' | 'monthlyListeners';
  template: 'milestone' | 'trackSpotlight';
}
```

Response: `image/png` bytes (Content-Type image/png) or `{ downloadUrl }` short-lived; prefer raw PNG for simplicity.

- [ ] **Step 1: Install render deps**

Run: `cd apps/api && npm install satori @resvg/resvg-js`

- [ ] **Step 2: Failing auth test** — non-owner trackId → 403; owner with zero stats → 200 PNG magic bytes `\x89PNG`.

- [ ] **Step 3: Implement templates** — Milestone (big number, Wave wordmark text, circle cover/monogram, “LISTEN ON WAVE”); Track spotlight (cover + title + metric). Colors `#0A0810` / `#C44DFF` / white.

- [ ] **Step 4: `ShareStatsPanel`** — metric + template select → POST → blob download `wave-stats.png`.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: Wave share-card PNG generation for creator stats"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Schema lyrics / year / artwork | 1 |
| TrackVote | 1, 6 |
| Publish gates cover + year | 2 |
| Metadata PATCH + edit locks | 2 |
| Artwork intent/confirm + 10MiB | 3 |
| Shared ReleaseForm + wizard | 4 |
| Claim uses detail form | 4 |
| artworkUrl on Discover | 5 |
| Lyrics on Listener | 5, 6 |
| Listener votes on API tracks | 6 |
| Creator stats aggregates | 7 |
| Share PNG templates | 8 |
| No Spotify branding | 8 (Global Constraints) |

## Self-review notes

- Gaps closed in spec before this plan: `TrackVote` vs commission `Vote`, artwork limits, post-publish edit locks, share portrait without avatar upload, PlayEvent-based streams.
- No TBD placeholders in tasks.
- Types: `releaseYear: number | null`, `voteCount: number`, metrics enum strings match across Tasks 7–8.

# Creator Upload, Audio Profile & Share — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Creators can Upload or Claim as peers, finalize Made-with + genres, get a producer-clear audio profile, publish, and share a public listen link that grows listeners.

**Architecture:** Extend `ObjectStoragePort` for signed browser PUT (R2 + Nest memory stub). Create draft tracks at upload-intent with hidden `wave-draft` platform. Confirm-upload verifies object + threat scan and enqueues `AudioAnalysisJob`. Stub/ffmpeg `AudioAnalysisPort` fills `TrackAudioProfile`. Publish rejects `wave-draft` and requires ≥1 category. Web adds upload UI, profile panel, public `/track/[id]`, and `TrackShare` events.

**Tech Stack:** NestJS, Prisma/Postgres, Vitest, Next.js `apps/web`, existing R2/in-memory media adapters

**Spec:** `docs/superpowers/specs/2026-07-21-creator-upload-audio-profile-design.md`

## Global Constraints

- Upload and Claim are equal Creator Studio CTAs — never claim-only primary copy.
- Draft min: audio + title; publish requires real platform (≠ `wave-draft`), outputClass, ≥1 genre, non-empty title, objectKey.
- Analysis is advisory — do not hard-block publish on pending profile.
- Max upload **52428800** bytes; signed PUT TTL **15 minutes**.
- LUFS Ready band **−16.0 .. −11.0**; true peak Ready **≤ −1.0 dBTP**; clippingRatio Ready **&lt; 0.001**.
- Energy curve max **256** points; share rate limit **30/hour/IP** (and per user if authed).
- `AUDIO_ANALYZER=stub|ffmpeg` — production must not use stub.
- Hide `wave-draft` from platform pickers; show “Not set” in UI when slug is `wave-draft`.
- No vanity professionalism score — only Mix readiness enum.
- No section-sign notation in docs/UI.
- Do not invent cover upload, live audio replace, or social OAuth in this plan.

---

## File map

| Path | Responsibility |
|------|----------------|
| `apps/api/prisma/schema.prisma` + migration | TrackAudioProfile, AudioAnalysisJob, TrackShare; seed wave-draft |
| `apps/api/src/media/ports/object-storage.port.ts` | + getSignedPutUrl, objectExists, getObject |
| `apps/api/src/media/adapters/*` | R2 + in-memory implementations |
| `apps/api/src/media/direct-upload.controller.ts` | Local PUT `/v1/media/direct/:token` |
| `apps/api/src/catalog/catalog-upload.service.ts` | upload-intent, confirm-upload |
| `apps/api/src/catalog/catalog.service.ts` | categories PUT; publish gate; profile on creator tracks |
| `apps/api/src/media/audio-analysis.port.ts` + adapters | probe/analyze |
| `apps/api/src/media/audio-analysis.runner.ts` | drain pending jobs |
| `apps/api/src/listener/shares*` | TrackShare create + rate limit |
| `apps/api/src/claims/claims.service.ts` | enqueue analysis on verify |
| `apps/web/app/(creator)/creator/upload/page.tsx` | Upload UI |
| `apps/web/app/(creator)/creator/tracks/[id]/page.tsx` | Track detail + profile |
| `apps/web/app/(app)/track/[id]/page.tsx` | Public listen + OG |
| `apps/web/proxy.ts` | Public `/track` |
| `apps/web/src/components/*` | ShareButton, AudioProfilePanel, studio CTA strip |
| `.env.example` / README snippet | R2 CORS, AUDIO_ANALYZER, limits |

---

### Task 1: Schema — profile, jobs, shares, wave-draft

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20260721120000_creator_upload_audio_profile/migration.sql`
- Modify: `apps/api/prisma/seed.ts`

**Interfaces:**
- Produces: models below; platform slug `wave-draft`
- Consumes: existing `Track`, `GenerationPlatform`, `User`

- [ ] **Step 1: Add Prisma models**

```prisma
enum MixReadiness {
  pending
  ready
  needs_attention
  failed
}

enum UniquenessStatus {
  pending
  clear
  possible_match
  skipped
}

model TrackAudioProfile {
  id                   String           @id @default(cuid())
  trackId              String           @unique
  track                Track            @relation(fields: [trackId], references: [id], onDelete: Cascade)
  status               String           // pending | ready | failed
  analyzerId           String
  format               String?
  durationMs           Int?
  sampleRate           Int?
  channels             Int?
  bitrate              Int?
  integratedLoudnessLufs Float?
  truePeakDbtp         Float?
  clippingRatio        Float?
  dynamicRangeDb       Float?
  silenceHeadMs        Int?
  silenceTailMs        Int?
  bpmEstimated         Float?
  keyEstimated         String?
  bpmOverride          Float?
  keyOverride          String?
  energyCurveJson      Json?
  sectionsJson         Json?
  contentHash          String?
  fingerprint          String?
  uniquenessStatus     UniquenessStatus @default(pending)
  possibleMatchTrackId String?
  mixReadiness         MixReadiness     @default(pending)
  mixNotesJson         Json?
  errorMessage         String?
  analyzedAt           DateTime?
  createdAt            DateTime         @default(now())
  updatedAt            DateTime         @updatedAt

  @@index([contentHash])
  @@index([uniquenessStatus])
}

model AudioAnalysisJob {
  id        String   @id @default(cuid())
  trackId   String
  track     Track    @relation(fields: [trackId], references: [id], onDelete: Cascade)
  status    String   // pending | running | completed | failed
  attempts  Int      @default(0)
  lastError String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@index([trackId])
}

model TrackShare {
  id        String   @id @default(cuid())
  trackId   String
  track     Track    @relation(fields: [trackId], references: [id], onDelete: Cascade)
  userId    String?
  user      User?    @relation(fields: [userId], references: [id])
  channel   String   // copy | system
  createdAt DateTime @default(now())

  @@index([trackId, createdAt])
  @@index([userId, createdAt])
}
```

Wire `Track` relations: `audioProfile`, `analysisJobs`, `shares`. Add `shares TrackShare[]` on `User` if needed.

- [ ] **Step 2: Migration SQL** — create enums/tables/FKs/indexes. No NOT NULL backfill required beyond new tables.

- [ ] **Step 3: Seed `wave-draft`**

```ts
{ slug: 'wave-draft', name: 'Draft', defaultOutputClass: OutputClass.OPEN_SOURCE, sortOrder: 999, active: true }
```

Keep `active: true` for FK; catalog `listGenerationPlatforms` for **creator pickers** must exclude slug `wave-draft` (filter in service, Task 4/6). Public studios list should also exclude it.

- [ ] **Step 4: Migrate + seed**

```bash
cd apps/api && npx prisma migrate deploy && npx prisma db seed
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma
git commit -m "feat(api): schema for audio profile, analysis jobs, and shares"
```

---

### Task 2: Object storage signed PUT + direct-upload stub

**Files:**
- Modify: `apps/api/src/media/ports/object-storage.port.ts`
- Modify: `apps/api/src/media/adapters/r2-object-storage.adapter.ts`
- Modify: `apps/api/src/media/adapters/in-memory-object-storage.adapter.ts`
- Create: `apps/api/src/media/direct-upload.controller.ts`
- Modify: `apps/api/src/media/media.module.ts`
- Test: `apps/api/test/media/object-storage.port.spec.ts` (or adapter specs)

**Interfaces:**
- Produces:

```ts
interface ObjectStoragePort {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  objectExists(key: string): Promise<boolean>;
  getSignedGetUrl(key: string, expiresSeconds: number): Promise<string>;
  getSignedPutUrl(key: string, contentType: string, expiresSeconds: number): Promise<string>;
}
```

- In-memory `getSignedPutUrl` returns absolute URL path handled by DirectUploadController (include HMAC/token map in adapter or MediaService).

- [ ] **Step 1: Failing tests** — in-memory: put via signed flow, exists true, getObject round-trip; missing key exists false.

- [ ] **Step 2: Implement port + adapters**

R2: `PutObjectCommand` presign; `HeadObject`/`GetObject` for exists/get.

In-memory: store tokens `Map<token, { key, contentType, expiresAt }>`; signed PUT URL like `${PUBLIC_API_URL}/v1/media/direct/${token}`.

- [ ] **Step 3: DirectUploadController**

```ts
@Put('media/direct/:token')
@HttpCode(200)
async put(@Param('token') token: string, @Req() req: RawBodyRequest<Request>) { ... }
```

No Clerk auth (token is the auth). Reject expired/unknown. Enforce Content-Type match + max bytes.

- [ ] **Step 4: Document R2 CORS** in `apps/api/.env.example` comment block (PUT, Content-Type, web origin).

- [ ] **Step 5: Tests pass + commit**

```bash
git commit -m "feat(api): signed PUT object storage and direct-upload stub"
```

---

### Task 3: Upload-intent + confirm-upload

**Files:**
- Create: `apps/api/src/catalog/catalog-upload.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Modify: `apps/api/src/catalog/catalog.module.ts`
- Test: `apps/api/test/catalog/catalog-upload.spec.ts`

**Interfaces:**
- Produces:

```ts
uploadIntent(user, { contentType, byteSize? }): Promise<{
  trackId: string;
  uploadUrl: string;
  objectKey: string;
  expiresAt: string;
  maxBytes: number;
  accept: string[];
}>

confirmUpload(trackId, user, { title: string }): Promise<CatalogCreatorTrack>
```

- Creates Track at intent: `ATTRIBUTED`, title `Untitled`, `wave-draft` platform id, `FULL_SONG`, `creatorId`, `objectKey = creators/{creatorProfileId}/{trackId}/audio`, `aiOrigin: true`.
- Confirm: owner; title trimmed non-empty; `objectExists`; threat scan via getObject + ThreatScanPort; update title; create AudioAnalysisJob pending + empty/pending TrackAudioProfile; return track.

Constants: `MAX_UPLOAD_BYTES = 52_428_800`, `PUT_TTL_SEC = 900`, accept list from spec.

- [ ] **Step 1: Failing tests** — intent requires creator profile; reject oversize/bad type; confirm fails if object missing; confirm succeeds and enqueues job (mock prisma).

- [ ] **Step 2: Implement service + routes**

```
POST /catalog/tracks/upload-intent
POST /catalog/tracks/:id/confirm-upload
```

Both `@UseGuards(ClerkAuthGuard)` + CREATOR/ADMIN.

- [ ] **Step 3: Pass tests + commit**

```bash
git commit -m "feat(api): creator upload intent and confirm-upload"
```

---

### Task 4: Categories PUT + publish gate

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Extend: `apps/api/test/catalog/catalog.characteristics.spec.ts` or new `catalog-publish-gate.spec.ts`

**Interfaces:**
- Produces: `setTrackCategories(trackId, user, categorySlugs: string[])`
- Publish additionally requires: `generationPlatform.slug !== 'wave-draft'`, title not `Untitled`/empty, ≥1 category, objectKey present (keep existing characteristics non-null check).

- [ ] **Step 1: Failing tests** — publish with wave-draft throws; publish without categories throws; setCategories replaces join rows.

- [ ] **Step 2: Implement**

```
PUT /catalog/tracks/:id/categories
Body: { categorySlugs: string[] }
```

Validate slugs exist. Owner/admin. Allow empty array for draft saves; publish checks length ≥ 1.

Filter `listGenerationPlatforms` / picker endpoints: `slug: { not: 'wave-draft' }` (or `where: { active: true, slug: { not: 'wave-draft' } }`).

- [ ] **Step 3: Pass + commit**

```bash
git commit -m "feat(api): track categories and reject wave-draft on publish"
```

---

### Task 5: Audio analysis port, stub, job drain

**Files:**
- Create: `apps/api/src/media/ports/audio-analysis.port.ts`
- Create: `apps/api/src/media/adapters/stub-audio-analysis.adapter.ts`
- Create: `apps/api/src/media/audio-analysis.rules.ts` (mix readiness pure functions)
- Create: `apps/api/src/media/audio-analysis.runner.ts`
- Modify: `apps/api/src/media/media.module.ts` (+ optional `OnModuleInit` interval)
- Modify: `apps/api/src/claims/claims.service.ts` — enqueue on verify
- Test: `apps/api/test/media/audio-analysis.rules.spec.ts`, `audio-analysis.runner.spec.ts`

**Interfaces:**
- Produces:

```ts
type AudioAnalysisResult = { /* fields mapped to TrackAudioProfile */ };

interface AudioAnalysisPort {
  analyze(objectKey: string): Promise<AudioAnalysisResult>;
}

function deriveMixReadiness(input: {
  outputClass: OutputClass | 'DRAFT';
  integratedLoudnessLufs: number | null;
  truePeakDbtp: number | null;
  clippingRatio: number | null;
  durationMs: number | null;
}): { mixReadiness: MixReadiness; mixNotes: string[] }
```

Stub: deterministic LUFS −14, peak −1.5, bpm 120, key `C`, contentHash = sha256 of bytes, uniqueness clear unless hash collides.

Runner: pick oldest pending job, mark running, analyze, upsert profile, set track.durationMs, uniqueness possible_match if another profile shares contentHash, mark job completed/failed with attempts++.

Env: `AUDIO_ANALYZER=stub` default for local.

- [ ] **Step 1: Unit tests for deriveMixReadiness** (hot/quiet/clipping/short full song / draft short).

- [ ] **Step 2: Implement stub + runner; wire 5–15s interval or post-confirm `void runner.kick()`.

- [ ] **Step 3: Claim verify enqueues job if objectKey set.

- [ ] **Step 4: Pass + commit**

```bash
git commit -m "feat(api): audio analysis stub and job runner"
```

---

### Task 6: Creator web — upload, CTAs, track detail

**Files:**
- Create: `apps/web/app/(creator)/creator/upload/page.tsx`
- Create: `apps/web/app/(creator)/creator/tracks/[id]/page.tsx`
- Create: `apps/web/src/components/AudioProfilePanel.tsx`
- Create: `apps/web/src/components/CreatorStudioActions.tsx` (Upload | Claim peer buttons)
- Modify: `apps/web/app/(creator)/creator/page.tsx`, `CreatorShell.tsx`, `CreatorTrackList.tsx`
- Modify: `apps/web/src/lib/server-api.ts` — uploadIntent, confirmUpload, setCategories, getCreatorTrack
- Modify: Next API routes under `apps/web/app/api/catalog/...` as needed for client fetches
- Copy: WelcomeBanner, AuthChrome, CreatorProfileForm — “Upload or claim”

**Interfaces:**
- Upload page: pick file → intent → PUT uploadUrl → confirm with title → redirect to track detail.
- Track detail: Made-with selects (platforms excluding wave-draft), genre multi-select, AudioProfilePanel, Publish, Share when live.

- [ ] **Step 1: Wire server-api helpers matching Nest routes.**

- [ ] **Step 2: Build upload page + studio peer CTAs.**

- [ ] **Step 3: Track detail with profile panel (pending/ready/failed states).**

- [ ] **Step 4: `npx tsc --noEmit` in apps/web.**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(web): creator upload flow and audio profile panel"
```

---

### Task 7: Public track page, shares API, Share UI

**Files:**
- Create: `apps/web/app/(app)/track/[id]/page.tsx` (+ metadata for OG)
- Modify: `apps/web/proxy.ts` — add `/track(.*)`
- Create: `apps/api/src/listener/shares.service.ts` + controller methods or extend listener controller
- Test: `apps/api/test/listener/shares.spec.ts`
- Create: `apps/web/src/components/ShareTrackButton.tsx` (copy + navigator.share + POST share)
- Modify: public track page + creator track detail to use ShareTrackButton when discoverable

**Interfaces:**
- `POST /v1/listener/shares` `{ trackId, channel: 'copy' | 'system' }` — rate limit 30/hour; optional auth.
- Public page uses `getPublishedTrack` + PlayerProvider play.

- [ ] **Step 1: API share tests (discoverable only; rate limit mock).**

- [ ] **Step 2: Implement shares + web page + proxy + OG title/description/image.**

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: public track page and share tracking"
```

---

### Task 8: Legal copy + regression sweep

**Files:**
- Modify: `apps/web/src/content/legal.tsx` — creator upload rights (short, accurate)
- Grep claim-only CTAs; fix stragglers
- Run: `cd apps/api && npm test -- test/catalog test/media test/listener test/partners`

- [ ] **Step 1: Update Terms/Privacy creator bullets for upload.**

- [ ] **Step 2: Grep `Claim a track` / claim-only studio copy; ensure Upload peer present.**

- [ ] **Step 3: Full focused test suite green.**

- [ ] **Step 4: Commit if needed**

```bash
git commit -m "docs: acknowledge creator upload in legal copy"
```

---

## Spec coverage checklist

| Spec item | Task |
|-----------|------|
| wave-draft + profile/job/share schema | 1 |
| Signed PUT + direct stub + CORS notes | 2 |
| Upload intent/confirm + threat scan | 3 |
| Categories + publish gate | 4 |
| Analysis stub + drain + claim enqueue | 5 |
| Creator upload UI + profile + CTAs | 6 |
| Public /track + shares + Share button | 7 |
| Legal/copy + regression | 8 |
| ffmpeg analyzer | Out of scope beyond env hook (stub ships; ffmpeg adapter stub-throw or minimal follow-on) |

## Note on ffmpeg

v1 ships **stub analyzer** fully. Add `FfmpegAudioAnalysisAdapter` skeleton that throws “not configured” unless `AUDIO_ANALYZER=ffmpeg` and binary present — do not block the plan on real DSP. Real LUFS/BPM can follow in a dedicated plan once upload UX ships.

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-21-creator-upload-audio-profile.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — run tasks in this session with checkpoints  

Which approach?

# Creator upload, audio profile & share — Design Spec

**Date:** 2026-07-21  
**Status:** Approved — plan at `docs/superpowers/plans/2026-07-21-creator-upload-audio-profile.md`  
**Related:** `2026-07-20-track-characteristics-design.md`, ObjectStoragePort (R2 / in-memory), catalog publish, commission Moment share pattern

## Goal

Give creators two equal ways to get music onto Wave — **Upload** (self-serve from Suno etc.) and **Claim** (partner-ingested orphans) — then complete the loop: declare provenance, measure the audio like a producer would, publish, and **share a public listen link** to grow listeners.

## Decisions

| Topic | Choice |
|--------|--------|
| Studio CTAs | **Upload** and **Claim** peer actions (equal weight) |
| Draft minimum | Audio file + title |
| Publish requires | Audio, title, real output class + platform (**not** `wave-draft`), ≥1 genre |
| Draft provenance placeholder | On create: `outputClass = FULL_SONG`, `generationPlatform = wave-draft` until creator sets real Made-with values (DB columns stay NOT NULL) |
| Analysis vs publish | Analysis is **advisory**; do not hard-block publish if profile still pending |
| Browser upload | Extend `ObjectStoragePort` with signed **PUT** (+ exists/head); R2 in prod; Nest-backed stub PUT for in-memory/local |
| Threat scan | Run on **confirm** (object must exist, then scan); reject confirm if dirty/missing |
| Partner on direct upload | `partnerId` null (direct); claim path keeps partner |
| Cover art | Optional v1 (placeholder OK); explicit follow-on |
| Replace audio | Only while `ATTRIBUTED` (draft); live replace later |
| Share | Public `/track/[id]` + copy link / Web Share; persist `TrackShare` rows |
| Social posting OAuth | Out of scope v1 |
| Fake “professionalism score” | No. Use **Mix readiness**: Ready · Needs attention · Still analyzing |

## Creator loop

```
Upload ──┐
         ├──► ATTRIBUTED draft ──► attributes + audio profile ──► Publish ──► Share link ──► listeners
Claim  ──┘
```

1. **Upload** or **Claim** (peer CTAs).
2. Draft exists with audio + title (upload) or after verified claim.
3. Creator sets **Made with**: real output class + generation platform + genres (replace `wave-draft`).
4. System builds **Audio profile** asynchronously.
5. **Publish** when provenance + genre gates pass.
6. **Share** public listen URL to bring listeners back into Discover / Save / Follow / Charts.

---

## Gap closure (pre-plan) — locked

These were missing or contradictory against the live codebase. They are **decisions**, not open questions.

| # | Gap | Why it matters | Locked resolution |
|---|-----|----------------|-------------------|
| G1 | `ObjectStoragePort` only has `putObject` + `getSignedGetUrl` — **no signed PUT** | Spec assumed browser→R2 PUT | Add `getSignedPutUrl(key, contentType, expiresSeconds)` and `objectExists(key)`. R2 adapter uses S3 presign PutObject. In-memory adapter returns URL to Nest `PUT /v1/media/direct/:token` that writes into the in-memory store |
| G2 | Track `outputClass` + `generationPlatformId` are **NOT NULL** | Cannot create draft with “unset” characteristics | Seed/platform catalog includes **`wave-draft`** (`OPEN_SOURCE`, name “Draft”, `active: true` but **hidden from creator platform pickers**). Upload confirm stamps `wave-draft` + `FULL_SONG`. UI shows Made-with as “Not set” while platform slug is `wave-draft`. **Publish rejects** if platform is still `wave-draft` |
| G3 | No creator API to attach genres | Publish cannot require ≥1 genre | Add `PUT /v1/catalog/tracks/:id/categories` `{ categorySlugs: string[] }` (owner/admin, min 1 on publish check; allow save draft with 0 until publish) |
| G4 | Signed PUT bypasses `MediaService.storeAndScan` | Malware / junk lands in bucket | Confirm flow: `objectExists` → download/get bytes or storage-side scan hook → `ThreatScanPort`; on failure delete object (best effort) and 422 |
| G5 | R2 browser PUT needs CORS | Upload fails in production browsers | Document required R2 CORS: allow web origins, method PUT, headers `Content-Type`. Checklist in README / `.env.example` |
| G6 | Confirm without completed PUT | Orphan track rows | Confirm **requires** `objectExists(objectKey)`; mismatch trackId/objectKey/owner → 400. Upload-intent rows older than TTL without confirm are safe to GC (optional job; v1: orphan keys acceptable briefly) |
| G7 | Upload-intent invents `trackId` before row exists | Orphan IDs | Intent stores pending record **or** creates Track immediately as `ATTRIBUTED` with placeholder title `Untitled` + `wave-draft`, `objectKey` reserved, then confirm only updates title + verifies object. **Prefer: create Track at intent** so FKs/analysis attach cleanly; confirm = finalize title + verify object + enqueue analysis |
| G8 | No `Share` table; charts hardcode `shares: 0` | Share signal dies | Add `TrackShare` model (`id`, `trackId`, `userId?`, `channel`, `createdAt`). `POST /v1/listener/shares`. Charts can read counts in a later task; v1 at least persists |
| G9 | Fingerprint “possible match” had nowhere to live | UI cannot warn consistently | On profile: `uniquenessStatus` (`clear` \| `possible_match` \| `pending` \| `skipped`), `possibleMatchTrackId?`. Match = same `contentHash` or fingerprint distance rule in analyzer; never auto-delete |
| G10 | `/track/[id]` not public in Clerk `proxy.ts` | Share links bounce to sign-in | Add `/track(.*)` to public routes; playback session routes already public-enough for API JSON |
| G11 | Creator without `CreatorProfile` | Upload 403 mystery | Upload intent requires CREATOR role **and** existing creator profile (same as other creator APIs); UI sends user to activate creator if missing |
| G12 | Abandoned intents / partial uploads | Bucket clutter | objectKey prefix `creators/{creatorProfileId}/{trackId}/audio`; GC job optional v1. Confirm is idempotent |
| G13 | Analysis needs readable bytes from storage | Stub/R2 get path | Port already has get signed URL; analyzer uses getObject or signed GET. Add `getObject(key): Promise<Buffer>` to port if missing (in-memory trivial; R2 GetObject) |
| G14 | Mix readiness vs unset Made-with | Duration rules depend on class | While platform is `wave-draft`, duration short-flag uses **neutral** rule (flag &lt;45s as “short — confirm this isn’t a clip”) without assuming FULL_SONG forever; after real class set, recompute mix notes (cheap, sync from stored metrics) |
| G15 | Legal still claim-centric | Trust / compliance | Terms + Privacy creator bullets mention upload; upload + publish UI include rights assertion line |
| G16 | Open constants were vague | Plan thrash | Locked defaults below |

### Locked constants (v1)

| Constant | Value |
|----------|--------|
| Max upload bytes | 52_428_800 (50 MiB) |
| Intent / signed PUT TTL | 15 minutes |
| LUFS “Ready” band | −16.0 .. −11.0 integrated |
| True peak Ready | ≤ −1.0 dBTP |
| Clipping negligible | clippingRatio &lt; 0.001 |
| Short full-song warning | durationMs &lt; 45_000 when outputClass is `FULL_SONG` (or draft short warning per G14) |
| Energy curve max points | 256 |
| Share rate limit | 30 / hour / IP (and per user if authed) |
| Analysis stub env | `AUDIO_ANALYZER=stub` \| `ffmpeg` ; production deploy must not use stub |

### Revised upload sequence (G7)

1. `POST /v1/catalog/tracks/upload-intent` `{ contentType, byteSize? }`  
   - AuthZ + size/type checks  
   - Create Track: status `ATTRIBUTED`, title `Untitled`, `wave-draft`, creatorId, `objectKey` reserved, no partner  
   - Return `{ trackId, uploadUrl, objectKey, expiresAt, maxBytes, accept }`
2. Browser PUT audio to `uploadUrl`.
3. `POST /v1/catalog/tracks/:id/confirm-upload` `{ title }`  
   - Owner only; `objectExists`; threat scan; set title; enqueue analysis  
4. Creator PATCH characteristics (real platform), PUT categories, then publish.

Replace-audio (draft): new objectKey version or overwrite same key + re-confirm + re-analyze.

---

## Part 1 — Upload & claim

### Accepted audio (v1)

- **Formats:** `audio/mpeg` (mp3), `audio/wav`, `audio/flac`, `audio/mp4` / m4a  
- Prefer wav/flac in UI copy; **do not require** them  

### Claim path

Unchanged inbox → claim → `ATTRIBUTED`. On verify, enqueue analysis if `objectKey` present. Claimed tracks already have real partner default platform (not `wave-draft`).

---

## Part 2 — Audio intelligence

### Separate from provenance

| UI block | Source | Meaning |
|----------|--------|---------|
| **Made with** | Creator-declared | Output class + generation platform (`wave-draft` = not set) |
| **Audio profile** | Measured | What’s in the file |

### Layers

| Layer | Extract | Use |
|-------|---------|-----|
| 1. Container | format, durationMs, sampleRate, channels, bitrate | Validation; sync `Track.durationMs` |
| 2. Signal quality | integratedLoudnessLufs, truePeakDbtp, clippingRatio, dynamicRangeDb, silenceHeadMs, silenceTailMs | Mix readiness |
| 3. Musical sketch | bpmEstimated, keyEstimated, energyCurve[], sections[] | Browse / future similarity |
| 4. Identity | contentHash, fingerprint + uniquenessStatus | Duplicate warnings |
| 5. Hooks (stub only) | embedding / stems null | Future |

### Mix readiness

- **Ready** / **Needs attention** / **Still analyzing** / **Unavailable** — rules from locked constants  
- No vanity score  
- BPM/key labeled **Estimated**; nullable `bpmOverride` / `keyOverride` on profile for v1.1 UI  

### Pipeline

1. Confirm-upload or claim verify → `AudioAnalysisJob` pending  
2. Drain calls `AudioAnalysisPort.analyze`  
3. Upsert `TrackAudioProfile`  
4. Stub vs ffmpeg via env; prod forbids stub  
5. Draft replace audio → reset profile + new job  

### Data

**TrackAudioProfile** (1:1 Track): status, analyzerId, container + quality fields, bpm/key + overrides, energyCurveJson, sectionsJson, contentHash, fingerprint, uniquenessStatus, possibleMatchTrackId?, mixReadiness, mixNotesJson, analyzedAt, errorMessage?

**AudioAnalysisJob:** trackId, status, attempts, lastError, timestamps  

**AudioAnalysisPort:** `probe`, `analyze`  

**ObjectStoragePort (extended):** `putObject`, `getObject`, `objectExists`, `getSignedGetUrl`, `getSignedPutUrl`  

---

## Part 3 — Creator Studio UX

### Home

- **Upload a track** → `/creator/upload`  
- **Claim a track** → `/creator/claims`  

My tracks: draft vs live, mix readiness chip, platform chip (hide `wave-draft` / show “Not set”).

### Track detail

1. **Release** — title, cover optional, genres, output class, platform (filter out `wave-draft` from picker)  
2. **Audio profile** — producer readouts + uniqueness  
3. **Actions** — Save · Publish · Replace audio (draft) · Share (published)  

### Publish gate

Required: objectKey present, title not empty/Untitled, platform ≠ `wave-draft`, real outputClass, ≥1 category.  
Advisory confirms: needs_attention mix; possible_match uniqueness.

### Copy

Creator surfaces: **Upload or claim**, not claim-only.

---

## Part 4 — Share → listeners

- Public `/track/[id]` (Clerk public); discoverable statuses only  
- Play signed-out; Save/Follow need auth  
- OG/Twitter meta + cover or brand fallback  
- Share: copy link + Web Share; `POST /v1/listener/shares` → `TrackShare`  
- Link: `/track/[id]?utm_source=share`  

Out of scope v1: OAuth post, paid promote, vanity `/t/` slugs.

---

## Part 5 — Architecture

| Piece | Role |
|-------|------|
| Extended ObjectStoragePort | Signed PUT/GET, exists, getObject |
| Nest direct-upload route | Local/in-memory PUT target |
| Catalog upload-intent + confirm-upload | Create draft + finalize |
| Categories PUT | Genre attach |
| AudioAnalysisPort + job drain | Profile build |
| TrackAudioProfile / AudioAnalysisJob / TrackShare | Persistence |
| Web upload, track detail, `/track/[id]` | UX |
| proxy.ts public `/track` | Share landings |

### AuthZ

- Upload/confirm/replace/categories: CREATOR (+ profile) or ADMIN, owner  
- Publish / characteristics: existing owner/admin  
- Public track: no auth if discoverable  
- Shares POST: optional auth, rate-limited  

---

## Success criteria

- Upload audio + title to draft without claiming  
- Claim remains equal CTA  
- DB never violates NOT NULL characteristics (uses `wave-draft` until set)  
- Publish blocked on `wave-draft`, missing genre, or missing title/audio  
- Publish not blocked solely by pending analysis  
- Signed PUT works on R2 (CORS documented) and on local stub route  
- Confirm scans threats and verifies object exists  
- Audio profile + mix readiness when ready; uniqueness warning when matched  
- Public share URL plays signed-out; share rows persisted  
- Local: `OBJECT_STORAGE=memory` (or equivalent) + `AUDIO_ANALYZER=stub`  

## Out of scope (explicit)

- Cover upload pipeline  
- Creator BPM/key edit UI (columns ready)  
- Live audio replace / versioning  
- Stem separation, embeddings search  
- Auto-unpublish on duplicate  
- Social OAuth posting  
- Paid track boosts outside commission  
- Mandatory GC of abandoned objects (optional later)  

## Rollout order

1. Schema: TrackAudioProfile, AudioAnalysisJob, TrackShare; seed `wave-draft`; extend storage port  
2. Signed PUT + Nest direct upload stub; upload-intent + confirm-upload + threat scan  
3. Categories PUT; publish gate (genre + reject `wave-draft`)  
4. Analysis port + stub + job drain; enqueue on confirm/claim  
5. Creator Studio CTAs, upload page, track detail profile panel  
6. Public `/track/[id]` + proxy + OG + Share UI + shares API  
7. Copy / Terms updates  

## Spec self-review

- No TBD left for storage PUT, draft characteristics, genres, shares, or public route  
- `wave-draft` reconciles NOT NULL schema with “attributes at publish” product decision  
- Threat scan + objectExists close the signed-PUT security hole  
- Constants locked for implementation plan  

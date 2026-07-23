# Creator release parity & share cards — Design Spec

**Date:** 2026-07-24  
**Status:** Approved — plan at `docs/superpowers/plans/2026-07-24-creator-release-parity-share-cards.md`  
**Related:** `2026-07-21-creator-upload-audio-profile-design.md`, `2026-07-20-track-characteristics-design.md`, `docs/design.md`  
**Supersedes (partial):** Cover art “optional v1” in the 2026-07-21 upload spec — cover is **required to publish** in this design. Listen-link share remains; this adds **stats milestone PNGs**.

## Goal

Make Creator Studio produce tracks that match what Listener demos already show — and let creators share honest Wave-branded milestone artwork (streams, votes, monthly listeners) without editing those numbers.

## Decisions

| Topic | Choice |
|--------|--------|
| Upload UX | Multi-step wizard **and** full release form on track detail |
| Form reuse | One shared `ReleaseForm` for wizard steps and `/creator/tracks/[id]` |
| Field set | Demo parity: audio, title, cover, platform, output class, genres, lyrics, year |
| Cover | **Required** to publish |
| Lyrics | Optional; empty → Listener “No lyrics” |
| Year | Required `releaseYear` (4-digit) for publish |
| Votes / streams | Listeners cast votes; Admin curates upstream; creators **view only** |
| Share artwork | Server-rendered Wave PNG (not Spotify branding or third-party data) |
| Share delivery | Download PNG in Studio (no auto-post to Instagram/X in this project) |
| Render approach | Nest (or API-owned) PNG via Satori + Resvg (or equivalent) |
| Web Discover covers | Prefer catalog `artworkUrl`; stop Picsum when artwork exists |

## Architecture

```text
Creator Studio (web)
├── Upload wizard + track detail  →  shared ReleaseForm
│     audio / title / cover / platform / class / genres / lyrics / year
│     → Nest catalog + media APIs → PUBLISHED CatalogTrack
│
└── Analytics / Share stats
      view streams + votes (read-only)
      → Nest share-card render → PNG download
            ↑
Listener / Admin (votes, plays) feed metrics — creators never edit them
```

### Data ownership

| Owner | Fields / actions |
|--------|------------------|
| Creator writes | Audio, title, cover, platform, output class, genres, lyrics, year |
| System derives | `durationMs`, `status`, `artworkUrl`, platform `logoUrl`, playback URL |
| Listeners + Admin | Votes (cast + curation); plays/streams from playback events |
| Creator reads + shares | Total streams, total votes, monthly listeners (unique, 30d window) |

### Surfaces

- **Studio:** wizard, track detail, analytics “Share stats”
- **Listener:** catalog fields + lyrics sheet + vote UI on **real** catalog tracks (not demo-only)
- **Web Discover / player:** real `artworkUrl` when present

## Listener demo parity contract

A published studio track must supply the same product fields Listener demos use:

| Demo / Listener field | How studio / system produces it |
|------------------------|----------------------------------|
| `title` | Creator |
| Artwork | Creator cover → `artworkObjectKey` → `artworkUrl` |
| Artist | Creator profile `displayName` (not per-track) |
| `categories[]` | Creator (≥1 genre) |
| `generationPlatform` | Creator pick; `logoUrl` from platform |
| `outputClass` | Creator pick |
| Audio / playable | Upload → `objectKey` → playback session |
| `durationMs` | Audio analysis |
| `lyrics` | Creator optional text |
| `releaseYear` / demo `year` | Creator required year |
| `votes` | `TrackVote` tallies (start at 0); not a form field. Distinct from commission-campaign `Vote` |
| `status` | `PUBLISHED` via publish |
| `partner` | `null` on direct upload |
| `aiOrigin` | System default; not a product form field / badge |
| `isDemo` | System-only; never on API tracks |

## Release form & wizard

### Shared `ReleaseForm`

Used by upload wizard and `/creator/tracks/[id]`.

| Field | Required to publish | Notes |
|-------|---------------------|--------|
| Audio | Yes | Existing upload-intent → PUT → confirm |
| Title | Yes | Editable in draft; not blank / `Untitled` |
| Cover | Yes | Image upload → `artworkObjectKey` |
| Platform | Yes | Active platforms only (not `wave-draft` / `wave-seed`) |
| Output class | Yes | `FULL_SONG` / `INSTRUMENTAL` / `DAW_ASSISTED` / `OPEN_SOURCE` |
| Genres | Yes (≥1) | Existing categories API |
| Lyrics | No | Optional multiline text |
| Year | Yes | `releaseYear` 4-digit integer |

### Wizard steps (`/creator/upload`)

1. **Audio** — file → upload-intent → PUT → confirm (creates draft)
2. **Details** — title, platform, output class, genres, year, lyrics
3. **Cover** — image upload + preview
4. **Review** — checklist → **Publish** or save draft and open track detail

Track detail shows the same fields as one page (not stepped) with the same publish gates.

## Schema & APIs

### Prisma

- `Track.lyrics` — `String?` (text)
- `Track.releaseYear` — `Int?`
- Existing `Track.artworkObjectKey` remains the cover store
- **`TrackVote`** — `id`, `trackId`, `userId`, `createdAt`; `@@unique([trackId, userId])`. One vote per listener per track. Powers Listener Vote UI and creator `totalVotes`. **Not** the commission-campaign `Vote` model (Admin still curates commission flows separately).

### Limits (artwork)

- Max cover bytes: **10_485_760** (10 MiB)
- Accepted: `image/jpeg`, `image/png`, `image/webp`
- Object key: `creators/{creatorProfileId}/{trackId}/artwork`

### Edit rules after publish

| Field | While `ATTRIBUTED` | After publish (live statuses) |
|-------|--------------------|-------------------------------|
| Title, year, cover, platform, class, genres | Editable | Locked |
| Lyrics | Editable | Editable (owner/admin) |
| Audio replace | Out of scope | Out of scope |

### Catalog / creator endpoints

| Endpoint | Behavior |
|----------|----------|
| Existing upload-intent / confirm-upload | Unchanged sequence; title may be refined via metadata PATCH |
| `POST /v1/catalog/tracks/:id/artwork-intent` | Signed PUT for cover (image types, size cap above) |
| `POST /v1/catalog/tracks/:id/confirm-artwork` | Verify object exists; set `artworkObjectKey` (owner; `ATTRIBUTED` only for replace) |
| `PATCH /v1/catalog/tracks/:id/metadata` | Owner/admin: `title`, `lyrics`, `releaseYear` per edit rules |
| Existing characteristics + categories | Unchanged; lock after leave `ATTRIBUTED` |
| `POST /v1/catalog/tracks/:id/publish` | Gates: audio, real title, real platform, ≥1 genre, **`artworkObjectKey`**, **`releaseYear`** |
| Catalog GET map | Include `lyrics`, `releaseYear`, `artworkUrl`, `voteCount` |
| `POST /v1/listener/tracks/:id/votes` | Auth listener; create `TrackVote` (idempotent conflict if already voted); return `{ voteCount, hasVoted }` |
| `GET /v1/listener/tracks/:id/votes` | Auth; `{ voteCount, hasVoted }` |

### Claim path

Upload wizard is upload-only. Claimed drafts use the same `ReleaseForm` on `/creator/tracks/[id]` (cover, year, lyrics, Made-with, publish gates identical).

### Creator stats & share cards

| Endpoint | Behavior |
|----------|----------|
| Extend `GET /v1/creator/stats` | `totalStreams`, `totalVotes`, `monthlyListeners`, keep existing `plays7d` / counts; optional `?trackId=` for track scope |
| `POST /v1/creator/share-cards` | Body: `{ scope: 'profile' \| 'track', trackId?, metric, template }` → PNG bytes (`image/png`) |

**Metric definitions**

| Metric | Definition |
|--------|------------|
| Total streams | `PlayEvent` rows with `counted = true` on the creator’s tracks (or one track) |
| Monthly listeners | Distinct `userId` (fallback `deviceHash` when `userId` null) with ≥1 counted play in last 30 days |
| Total votes | Count of `TrackVote` on the creator’s tracks (or one track) |

Creators cannot PATCH these metrics. Zero is valid; cards render honest zeros.

**Share portrait:** track scope → that track’s cover; profile scope → most-streamed track cover among creator’s published tracks, else Wave monogram. No creator avatar upload in this project.

## Share card product

### UX

- Analytics and track detail: read-only metrics
- **Share stats** → choose metric + scope (profile or track) → preview → **Download PNG**

### Templates (Wave-branded)

1. **Milestone** — large number + label (`MONTHLY LISTENERS` / `TOTAL STREAMS` / `TOTAL VOTES`), Wave mark, circular portrait (cover or monogram), display name, “LISTEN ON WAVE”
2. **Track spotlight** — cover square, title, artist, one metric chip

Visual language: Wave purple `#C44DFF` on dark `#0A0810` per `docs/design.md`. No Spotify (or other third-party) logos or copy.

Fallback: Wave monogram in the portrait circle when cover missing.

## Errors & edge cases

- Mid-wizard abandon → draft persists; resume on track detail with `ReleaseForm`
- Invalid cover/audio type or size → inline error; draft unchanged
- Publish with missing gates → checklist of remaining items; no partial publish
- Share-card with empty stats → honest zeros
- Non-owner / unsigned → 401/403 on writes and share-card

## Testing

- API: publish gates (cover + year), metadata PATCH, artwork confirm, catalog JSON shape
- API: `TrackVote` cast + conflict; share-card auth + aggregation against fixture `PlayEvent` / `TrackVote` counts
- Web: `ReleaseForm` validation; wizard order; Discover/`TrackCover` uses `artworkUrl`
- Listener: lyrics sheet + vote UI on a real catalog track id (not only `demo-local-*`)

## Rollout order

1. Schema (`lyrics`, `releaseYear`, `TrackVote`) + catalog read paths
2. Artwork + metadata APIs + publish gate changes
3. Shared `ReleaseForm` + upload wizard
4. Listener + web consumption (covers, lyrics, TrackVote)
5. Creator stats (streams / votes / monthly listeners)
6. Share-card render + Studio UI

## Out of scope

- Spotify / third-party branding or imported social metrics
- Creator-editable vote or stream counts
- Auto-post to Instagram / X / TikTok
- Replace-audio after publish
- BPM / key override UI
- Description / album fields beyond demo parity listed above
- Creator avatar upload (share cards use track cover / monogram)
- Additional animated or seasonal card themes beyond the two templates
- Merging commission-campaign `Vote` into track `TrackVote` (remain separate systems)

## Relationship to prior specs

- Keeps upload-intent → confirm → analysis → characteristics → categories loop from 2026-07-21
- **Changes** publish requirements: add required cover + `releaseYear`; add optional `lyrics`
- **Adds** server share-card PNGs; listen-link share from 2026-07-21 remains

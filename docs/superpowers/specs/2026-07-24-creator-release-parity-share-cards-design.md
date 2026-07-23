# Creator release parity & share cards — Design Spec

**Date:** 2026-07-24  
**Status:** Approved (conversation) — awaiting implementation plan  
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
| `votes` | Listener-cast tallies (start at 0); not a form field |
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

### Catalog / creator endpoints

| Endpoint | Behavior |
|----------|----------|
| Existing upload-intent / confirm-upload | Unchanged sequence; title may be refined via metadata PATCH |
| `POST /v1/catalog/tracks/:id/artwork-intent` | Signed PUT for cover (image types, size cap) |
| `POST /v1/catalog/tracks/:id/confirm-artwork` | Verify object exists; set `artworkObjectKey` |
| `PATCH /v1/catalog/tracks/:id/metadata` | Owner/admin: `title`, `lyrics`, `releaseYear` (draft + attributed) |
| Existing characteristics + categories | Unchanged |
| `POST /v1/catalog/tracks/:id/publish` | Gates: audio, real title, real platform, ≥1 genre, **`artworkObjectKey`**, **`releaseYear`** |
| Catalog GET map | Include `lyrics`, `releaseYear`, `artworkUrl` |

### Creator stats & share cards

| Endpoint | Behavior |
|----------|----------|
| Extend `GET /v1/creator/stats` (and/or per-track) | `totalStreams`, `totalVotes`, `monthlyListeners` (profile and optional `trackId`) |
| `POST /v1/creator/share-cards` | Body: `{ scope: 'profile' \| 'track', trackId?, metric, template }` → PNG bytes and/or short-lived download URL |

**Metric definitions**

| Metric | Definition |
|--------|------------|
| Total streams | Playback events on attributed tracks (or one track) |
| Monthly listeners | Distinct listeners with ≥1 play in last 30 days |
| Total votes | Commission votes tied to the creator’s shortlisted/attributed tracks |

Creators cannot PATCH these metrics. Zero is valid; cards render honest zeros.

## Share card product

### UX

- Analytics and track detail: read-only metrics
- **Share stats** → choose metric + scope (profile or track) → preview → **Download PNG**

### Templates (Wave-branded)

1. **Milestone** — large number + label (`MONTHLY LISTENERS` / `TOTAL STREAMS` / `TOTAL VOTES`), Wave mark, circular portrait (creator avatar or track cover), display name, “LISTEN ON WAVE”
2. **Track spotlight** — cover square, title, artist, one metric chip

Visual language: Wave purple `#C44DFF` on dark `#0A0810` per `docs/design.md`. No Spotify (or other third-party) logos or copy.

Fallback: Wave monogram in the portrait circle when avatar/cover missing.

## Errors & edge cases

- Mid-wizard abandon → draft persists; resume on track detail with `ReleaseForm`
- Invalid cover/audio type or size → inline error; draft unchanged
- Publish with missing gates → checklist of remaining items; no partial publish
- Share-card with empty stats → honest zeros
- Non-owner / unsigned → 401/403 on writes and share-card

## Testing

- API: publish gates (cover + year), metadata PATCH, artwork confirm, catalog JSON shape
- API: share-card auth + aggregation against fixture counts
- Web: `ReleaseForm` validation; wizard order; Discover/`TrackCover` uses `artworkUrl`
- Listener: lyrics sheet + vote UI work on a real catalog track id (not only `demo-local-*`)

## Rollout order

1. Schema + catalog read paths (`lyrics`, `releaseYear`, artwork URL wiring)
2. Artwork + metadata APIs + publish gate changes
3. Shared `ReleaseForm` + upload wizard
4. Listener + web consumption of new fields / real covers
5. Creator stats (streams / votes / monthly listeners)
6. Share-card render + Studio UI

## Out of scope

- Spotify / third-party branding or imported social metrics
- Creator-editable vote or stream counts
- Auto-post to Instagram / X / TikTok
- Replace-audio after publish
- BPM / key override UI
- Description / album fields beyond demo parity listed above
- Additional animated or seasonal card themes beyond the two templates

## Relationship to prior specs

- Keeps upload-intent → confirm → analysis → characteristics → categories loop from 2026-07-21
- **Changes** publish requirements: add required cover + `releaseYear`; add optional `lyrics`
- **Adds** server share-card PNGs; listen-link share from 2026-07-21 remains

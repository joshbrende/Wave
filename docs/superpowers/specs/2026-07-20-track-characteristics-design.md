# Track characteristics — Design Spec

**Date:** 2026-07-20  
**Status:** Approved for planning  
**Related:** catalog / Partner ingest, Wave web Discover + Studios, creator publish

## Goal

Replace redundant track labels (`AI-made`, generic `Partner studio`, listener-facing `Demo`) with an industry-standard **two-axis model**: what kind of output it is, and which generation platform made it. Keep the model easy for creators, clear for listeners, and brandable for sponsors (e.g. Suno). Leave room for platform-specific extras later without redesigning the core.

## Decisions

| Topic | Choice |
|--------|--------|
| Model | Dual-axis: `outputClass` + `generationPlatform` |
| Platform on publish | **Required** — curated list only |
| AI-made badge | Removed from product UI |
| `aiOrigin` column | Keep DB default `true` for policy/audits; never show as a badge |
| Demo | Internal/seed only; not a listener characteristic |
| Partner entity | Stays for API ingest / commerce; optionally links to a default platform |
| Genre / mood | Stay on existing `Category` — separate axis from characteristics |
| Hybrid tools | v1: one **primary** platform; use `DAW_ASSISTED` when that is the main workflow |
| Platform traits | Stub only in v1 (optional JSON later: stems, MIDI, inpainting, etc.) |
| “Other” platform | Not creator-selectable in v1; admin escape hatch later |

## Output class (v1)

| Value | Label | Typical tools |
|--------|--------|----------------|
| `FULL_SONG` | Full song & vocals | Suno, Udio, Gemini Lyria, Eleven Music |
| `INSTRUMENTAL` | Instrumental, loops & sound design | Stable Audio, Soundraw, Beatoven, AIVA, Boomy |
| `DAW_ASSISTED` | Producer & DAW integration | LANDR Composer, Roland Melody Flip, K.G.Studio, AI Music Workspace |
| `OPEN_SOURCE` | Open-source & developer tools | The Muse, MCP Music Studio |

## Generation platform (v1 curated)

Curated catalog (table or enum + display metadata). Each platform belongs to exactly one default `outputClass` (UI filters the list when the creator picks a class first). Creators may still choose another class if their use case differs, but the platform list is filtered by the selected class for ease.

**Full song & vocals:** `suno`, `udio`, `gemini-lyria`, `eleven-music`  
**Instrumental / loops:** `stable-audio`, `soundraw`, `beatoven`, `aiva`, `boomy`  
**DAW-assisted:** `landr-composer`, `roland-melody-flip`, `kg-studio`, `ai-music-workspace`  
**Open-source:** `the-muse`, `mcp-music-studio`

Seed / local demo catalog uses a Wave-owned platform slug such as `wave-seed` under `OPEN_SOURCE` (or a dedicated seed platform), not a listener “Demo” badge.

## Data model

### Track

- `outputClass` — required enum (`FULL_SONG` | `INSTRUMENTAL` | `DAW_ASSISTED` | `OPEN_SOURCE`)
- `generationPlatformId` (or slug FK) — required, references platform catalog
- Keep `partnerId` for ingest attribution / commerce
- Keep `aiOrigin` boolean default `true` (not product-facing)
- Optional later: `platformTraits Json?` for per-platform extras

### GenerationPlatform catalog

- `id`, `slug`, `name`, `defaultOutputClass`, `sortOrder`, `active`
- Optional: `logoUrl`, `websiteUrl`, `blurb` for Studios directory

### Partner

- Optional `defaultPlatformId` — partner ingest jobs stamp tracks with that platform automatically
- Official commercial partners may show a “Wave partner” mark on the platform / studio page when linked

### Unchanged

- `Category` / `TrackCategory` — musical style (genre-like)
- Track lifecycle / commission statuses — separate badges (eligible, live vote, commissioned, released)

## Product UX

### Creator publish / claim

1. Choose **output class** (four plain-language options).
2. Choose **generation platform** from the filtered curated list (required).
3. Platform traits UI deferred until platforms define them.

### Listener

- Track chips: **platform name** + **output class** (max two), e.g. `Suno` · `Full song`
- Discover / Browse: filter by output class, then platform
- Copy: prefer “Made with Suno”, not “AI-made” or “partner studio”

### Studios page (`/studios`)

- Becomes a **generation platform directory** with track counts
- Linked commercial `Partner` accounts can show a partner mark
- Stop presenting a flat “Partner studio” dump as the main concept

### Commission

- Campaign / ballot tracks inherit `outputClass` + platform from the source track
- Do not re-ask unless new audio is created

## API

- Publish and partner ingest require `outputClass` + platform (ingest may fill from `Partner.defaultPlatform`)
- Catalog list filters: `GET /catalog/tracks?outputClass=&generationPlatform=`
- Responses include platform `{ slug, name }` and `outputClass` for web/Expo clients
- Badge helpers on web rewrite: drop `ai_made` / listener `demo` / generic `partner`; add class + platform

## Migration & seed

1. Add enums / `GenerationPlatform` rows for the v1 curated list.
2. Backfill existing tracks: assign `FULL_SONG` + `wave-seed` (or mapped platform) for current vocal demos.
3. Set demo Partner `defaultPlatform` to that seed platform.
4. Update seed script so new demo tracks always set both fields.
5. No UI path should create a track without both fields after rollout.

## Out of scope (v1)

- Multi-platform credit on one track
- Creator-facing “Other” / free-text tool
- Full platform-traits forms and validation
- Renaming or removing the `Partner` role / ingest API
- Changing commission economics or chart rules based on platform
- Expo-only surfaces beyond shared API fields (web first; mobile follows same payload)

## Gaps addressed

| Gap | Resolution |
|-----|------------|
| Everything is AI — “AI-made” is noise | Remove from UI; keep DB flag for audits only |
| Partner vs tool confusion | Partner = commerce/ingest; platform = creative provenance |
| Seed “Demo” badge | Internal helper only; listeners see platform/class |
| Genre vs how-it-was-made | Categories vs characteristics stay separate |
| Hybrid Suno + DAW | Single primary platform; `DAW_ASSISTED` when that is the workflow |
| Existing rows null | Migration + seed backfill required before requiring on write |
| Sponsor branding | Platform directory + optional partner link |
| Partner ingest has no characteristics today | Ingest resolves `generationPlatformId` + `outputClass` from `Partner.defaultPlatform` (platform’s `defaultOutputClass`); reject ingest if partner has no default platform |
| Publish only flips status/`aiOrigin` | Publish requires both fields already set (from ingest); return 400 if missing after migration edge cases |
| No standalone creator upload API yet | v1 does not invent upload; attributed owners may `PATCH` class/platform before publish to correct provenance |
| Class vs platform mismatch | UI filters platforms by class; API accepts any active platform + any `outputClass` (no hard cross-check) |
| Studios / filters need a list source | Public `GET /v1/catalog/platforms` (active platforms + optional track counts) |
| Expo / shared clients still type `aiOrigin` | Keep field in API JSON for compatibility; stop using it for badges; add `outputClass` + `generationPlatform` to payloads |
| Creator copy still says “AI-origin badge” | Update creator publish success copy and track list badges |

## Success criteria

- No listener-facing “AI-made” / “Demo” / generic “Partner studio” badges on track rows
- Every published track has output class + generation platform
- Creators can select class → platform in one short flow
- Listeners can filter Discover by class and platform
- `/studios` lists generation platforms, not only opaque partners
- Sponsors have a stable slug/name to brand against

## Rollout order

1. Schema + seed platforms + backfill
2. API publish/ingest + list filters
3. Web badges, Discover filters, Studios directory, copy cleanup
4. Creator publish form fields
5. (Later) platform traits + admin “other” queue

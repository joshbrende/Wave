# Deferred scope closure — Phase 5+ backlog

**Date:** 2026-07-21  
**Status:** Approved (option 1 — park as Phase 5+)  
**Related:** Phases 0–4 plans; `2026-07-12-wavelength-design.md`  
**Next:** Execute `docs/superpowers/plans/2026-07-21-phase-0-4-completion.md`

## Purpose

Conclude every item previously marked **out of scope** / **deferred** across Wavelength plans and Wave web specs. Nothing below blocks finishing or hardening **Phases 0–4**. Reopen only by promoting an item into a dated Phase 5+ plan.

## Decision

| Disposition | Meaning |
|-------------|---------|
| **Phase 5+** | Explicitly deferred. Not in Phase 0–4 acceptance criteria. |
| **Cancelled (for now)** | Not scheduled; may return only via a new approved spec. |

All rows below are **Phase 5+** unless noted.

## Inventory (closed)

### Money & payouts

| Item | Origin | Notes |
|------|--------|--------|
| Full Stripe Connect artist payouts UI / automation | Phase 0, 1, 3 | Ledger + stub Connect CTA remain in v1 |
| Live Stripe subscription checkout UI | Phase 2 | Tier badge stub OK |
| Stripe dashboard inside admin | Phase 4 | Use Stripe’s own dashboard |
| Paynow / other PSP beyond `PaymentPort` | Billing / boosts | Stub + optional Stripe webhook path stays |

### Commission operations

| Item | Origin | Notes |
|------|--------|--------|
| Artist portal upload of commissioned `Release` | Phase 3 | Admin uploads linked release in v1 |
| Realtime WebSocket vote / boost ticker | Phase 3, 4 | Poll / refetch is enough |
| Commission economics tied to generation platform | Characteristics | Charts/commission rules unchanged |

### Trust & legal

| Item | Origin | Notes |
|------|--------|--------|
| Full DMCA workflow UI | Phase 4 / design | Contested claims list may exist; no full takedown product |
| Disposable-email / AbuseIPDB / VirusTotal as hard production gates | Design §19 | Ports/stubs OK; provider wiring is Phase 5+ ops |

### Ads, notifications, search

| Item | Origin | Notes |
|------|--------|--------|
| Ads network SDK wiring | Phase 2 / design | `Ads` port stub only |
| Push notification providers (Expo push / email) | Phase 0 / design | Queue may log; providers later |
| Meilisearch (or similar) full-text search | Phase 0 | Catalog filters/categories suffice |
| Personalized “because you saved” rails | Phase 2 | |
| Listening rooms | Phase 2 | |

### Media & analysis

| Item | Origin | Notes |
|------|--------|--------|
| Live HLS transcoder vendor | Phase 0 | Signed URL / stub playback OK |
| Real ffmpeg (or vendor) audio analyzer | Upload / audio profile | Stub + env hook only in v1 |
| Mandatory GC of abandoned upload objects | Upload design | Optional later |

### Track characteristics & catalog

| Item | Origin | Notes |
|------|--------|--------|
| Platform traits UI / JSON product surface | Characteristics | |
| Multi-platform credit on one track | Characteristics | |
| Creator-selectable “Other” platform | Characteristics | Admin escape hatch later |
| Genre/mood as part of characteristics axis | Characteristics | Stay on `Category` |

### Web / share / social

| Item | Origin | Notes |
|------|--------|--------|
| OAuth social posting | Upload / share | Copy / Web Share only |
| Vanity `/t/` public slugs | Upload / share | |
| Clerk Organizations product UI | Web listener | Wave RBAC via roles is enough |
| Mobile admin app | Phase 4 | Desktop admin only |

### External APIs (remembered, not locked)

| Item | Origin |
|------|--------|
| MusicBrainz / Discogs / Last.fm / TheAudioDB / iTunes Search | Design §19.2 |
| Genrenator | Design §19.2 |
| Songlink / Odesli | Design §19.2 |
| Lyrics.ovh | Design §19.2 |
| Radio Browser | Design §19.2 |

Do **not** use Spotify / Deezer / SoundCloud as Wave’s audio pipeline.

## Phase 0–4 acceptance (unchanged by this doc)

Phases remain the shipped surfaces:

| Phase | Surface |
|-------|---------|
| 0 | Nest API (`apps/api`) |
| 1 | Creator Expo (`apps/creator`) |
| 2 | Listener Expo (`apps/listener`) |
| 3 | Commissioning (API + admin + listener/web actions) |
| 4 | Admin Next.js (`apps/admin`) |

`apps/web` is an approved parallel listener/marketing surface; its own specs apply. Items listed as out of scope in those specs are also **Phase 5+** under this closure (HLS-first web player polish, etc., unless a later plan pulls them in).

## How to reopen an item

1. Write or update a design spec that pulls the item into scope.  
2. Add a Phase 5+ (or named) implementation plan.  
3. Do **not** silently expand Phase 0–4 plans.

## Success

- One place lists every deferred agenda.  
- Phase 0–4 work is not blocked waiting on Connect, DMCA, HLS vendor, ads, or search.  
- New work either finishes 0–4 hardening or starts an explicit Phase 5+ plan.

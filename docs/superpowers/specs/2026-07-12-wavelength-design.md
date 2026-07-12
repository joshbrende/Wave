# Wavelength — Platform Design Spec

**Date:** 2026-07-12  
**Status:** Approved for planning (pending user review of this document)  
**Palette reference:** `8031086.jpg` (80s VHS sleeve — charcoal, warm beige, magenta, orange, yellow, red)

---

## 1. Vision

Wavelength is a streaming platform built for AI music as its own cultural space — not a quiet corner inside Spotify or Apple Music.

**Problem:** AI music is flooding general platforms where creators are masked as conventional “artists,” genres stay stuck in legacy taxonomies, and there is no social loop that turns machine-made hits into human-performed moments.

**Positioning:**
- Creators are **creators** — people with talent beyond their ordinary jobs — not fake traditional artists.
- The product judges **sound, quality, and authenticity**, not background or origin story as a gate.
- Generation platforms (Suno, Udio, and peers) remain where music is made; Wavelength is where it is **discovered, ranked, socialized, and commissioned**.
- The name is sound-first: it inspires future listeners and pays homage to the music that paved the way. “AI” is not in the brand name.

**Signature loop — Artist commissioning:**  
A track reaches the top of Wavelength charts → listeners vote on a curated shortlist of human artists (e.g. a Miley Cyrus–tier name) → the platform announces that a track has been commissioned **without naming the artist** until release → creator, partner, and commissioned artist are remunerated on a defined split.

---

## 2. Goals and non-goals

### Goals
- Full platform: partner ingest, creator tools, listener streaming, charts, commissioning, monetization.
- Build order: **backend → creator surfaces → listener surfaces**.
- Scale without rewrite: modular monolith that horizontally scales API and workers; extract modules only when metrics demand it.
- Partner program: distribution + charts/quality signals back to partners + revenue share + co-branded presence.
- Layered listener access: free + ads, subscription freemium, paid/earned social layer for voting and exclusive drops.

### Non-goals (initial phases)
- Building an in-app AI music generator (partners generate; Wavelength distributes and socializes).
- Microservices from day one.
- Replacing partners’ creative tools.
- Global music-industry rights clearing for every territory on day one (design for ledgers and contracts; expand legally per market).

---

## 3. Users and roles

| Role | Description |
|------|-------------|
| **Listener** | Streams, saves, rates, follows creators, votes/boosts on commission campaigns |
| **Creator** | Owns/claims AI tracks, publishes, views stats, receives payouts, participates in commission outcomes |
| **Partner** | AI generation platform; pushes catalog, receives scorecards, co-branding, revenue share |
| **Commissioned artist** | Human performer selected via campaign; identity secret in public APIs until reveal |
| **Admin / curator** | Shortlists, campaign lifecycle, moderation, reveal scheduling, reconcile payouts |

A single Wavelength account may be both listener and creator.

**Terminology (enforced in product copy and schema):**
- **Creator** = AI music maker on Wavelength.
- **Commissioned artist** = human performer on a winning campaign.
- Tracks always retain creator (+ partner) credit; commissioned versions are **linked releases**, not a rewrite of the original.

---

## 4. Architecture

### 4.1 Approach

**Modular NestJS monolith** (recommended and selected).

| Layer | Choice |
|-------|--------|
| Mobile | Expo + Expo Router (iOS + Android) |
| API | NestJS (TypeScript) |
| Database | PostgreSQL (e.g. Neon) |
| Cache / jobs | Redis + BullMQ |
| Audio / assets | Cloudflare R2 (or S3) + CDN + HLS |
| Auth | API-owned JWT sessions (Auth.js- or Clerk-comparable patterns) |
| Payments | Stripe (subscriptions, boosts, payouts) |
| Partner / admin web | Next.js |
| Realtime | WebSockets / pubsub for votes and commission banners |

### 4.2 Why this will not suffocate under growth

| Pressure | Response |
|----------|----------|
| Stream volume | Audio never through API; CDN + HLS; API issues signed playback sessions only |
| Play / vote write load | Append-only events; async workers aggregate |
| Charts | Precomputed **snapshots**; freshness SLA in minutes, not recompute-on-read |
| API traffic | Stateless Nest replicas behind a load balancer |
| DB | PgBouncer; read replicas for browse/charts; time-partition/archive `PlayEvent` |
| Search at catalog scale | Start with Postgres; add Meilisearch/Typesense when needed |
| Future split | Module boundaries allow extracting Charts, Partners, Commissioning, or Billing without domain rewrite |

**Scale rule:** grow instances and workers first; never grow a god-object. Internal module APIs stay clean enough that extraction is boring.

### 4.3 Module map

| Module | Responsibility |
|--------|----------------|
| Identity | Users, roles, sessions, partner-linked identities |
| Catalog | Tracks, releases, creator profiles, categories |
| Partners | Ingest, attribution, branding, outbound scorecards |
| Claims | Dual-path credit verification |
| Playback | Sessions, play events |
| Charts | Definitions, scoring, snapshots |
| Commissioning | Campaigns, shortlists, votes, boosts, secret winner, reveal |
| Billing | Stripe, subscriptions, boosts, payout ledger |
| Media | Object keys, HLS manifests, artwork metadata |
| Moderation / Admin | Reports, curation, reveal control |

---

## 5. Domain model (core)

### 5.1 Catalog states

`ingested` → `unclaimed` | `attributed` → `published` → (optional) `commission_eligible` → `commissioned` → `commission_released`

### 5.2 Key entities

- **User**, **CreatorProfile** (optional day-job / origin story; not a gate)
- **Partner**, **PartnerIngestJob**, **PartnerAttribution**
- **Track**, **Release** (original vs commissioned linked release)
- **Category** (seeded → partner-normalized → community-proposed later)
- **Claim** (status, proof method)
- **PlaybackSession**, **PlayEvent** (append-only, partitionable by time)
- **ChartDefinition**, **ChartSnapshot**
- **CommissionCampaign**, **ArtistShortlist**, **Vote**, **Boost**, secret **CommissionedArtist** binding
- **Subscription**, **BoostPurchase**, **PayoutLedger** (line items + statuses)

### 5.3 Creator credit (dual path)

1. **Partner pre-attribution** — partner sends creator identity with the track.  
2. **Creator claim** — unclaimed ingest; creator verifies via partner OAuth or proof.

**Hard rule:** payouts and commissioning eligibility require a **verified Wavelength creator profile**, regardless of path.

### 5.4 Categories (hybrid)

1. Seed fixed starter taxonomy (classic genres + AI-native buckets).  
2. Ingest and normalize partner tags/moods.  
3. Unlock community-proposed categories when the catalog is large enough.

---

## 6. Charts

**Philosophy:** engagement mix **plus** quality weighting — not raw play count alone.

**Engagement inputs:** plays, saves, completion rate, shares.  
**Quality inputs:** listener ratings, partner/creator quality signals, peer scores as available.

Charts produce periodic **snapshots**. Commission eligibility is derived from chart rules (e.g. Global #1 or Top N in a window) — exact thresholds are configuration, not hard-coded magic.

---

## 7. Commissioning

### 7.1 Voting model (hybrid)

- Curated shortlist of 3–5 human artists (admin/curator).  
- Subscriber votes weighted higher than free.  
- Optional paid **boosts** with **caps** so money influences but cannot erase the crowd.  
- Public product: shortlist visible; **winning artist identity redacted** until release.  
- Internal systems and admin retain the winner for production and contracts.

### 7.2 Lifecycle

`eligible` → `voting_open` → `voting_closed` → `artist_confirmed` (secret) → `in_production` → `released` (reveal + linked release) → `settled`

### 7.3 Audience messaging

- On commission: “A Wavelength chart leader has been commissioned” (artist TBA).  
- On release: full reveal; credits for creator, partner, and commissioned artist.

### 7.4 Reveal leak prevention

Public DTOs and Expo clients never receive commissioned artist identity until campaign status is `released`. Only admin and privileged worker paths may read it earlier.

---

## 8. Monetization

**Listener layers (combined, not mutually exclusive):**
- Free listening with ads  
- Subscription: unlimited / higher quality / higher vote weight / perks  
- Paid social: boosts and exclusive commission drops  

**PayoutLedger** records every monetized allocation, for example:
- Streaming / ads / subscription pool → creator + partner + platform  
- Commission release → creator + commissioned artist + partner + platform  
- Boost spend → campaign pool / platform per configured policy  

Stripe executes charges and payouts; Wavelength owns split rules and audit trail. Ambiguous payouts stay `pending` until reconciled — never silent.

---

## 9. Product surfaces

### 9.1 Visual language

80s VHS sleeve energy from the reference palette: deep charcoal, warm beige spine accents, magenta / orange / yellow / red geometric pills, dot grids, thick rounded stripes. Expressive typography (not Inter/Roboto/system defaults). **Wavelength** is hero-level branding on first viewport. Motion for presence (chart pulse, commission teaser), not clutter. Follow existing brand rules when implementing UI; avoid generic AI-dashboard looks and the common purple/cream AI aesthetic clichés.

### 9.2 Creator (phase 2)

- Profile: sound-first, optional origin/day-job story  
- Claim inbox + attributed library  
- Publish flow, partner badges, categories  
- Stats aligned with partner scorecard inputs  
- Payouts via Stripe-connected payouts  
- Commission status: TBA → reveal → linked release credit  

### 9.3 Listener (phase 3)

- Brand-led home; charts and commission stories below the fold  
- Browse/search across hybrid categories  
- HLS player, save/share, quality rating  
- Charts with commission-eligible affordances  
- Vote / boost / follow creators  
- Free + sub + boost tiers  

### 9.4 Partner / Admin (Next.js, with backend)

- API keys, ingest health, co-branding, scorecards  
- Shortlist curation, campaign controls, reveal scheduling, moderation  

### 9.5 Additional features (phased, not blockers)

- Authenticity / claim badges  
- Partner scorecards (popularity, completion, genre reach)  
- Listening rooms or shared chart moments  
- Community category proposals (after catalog maturity)

---

## 10. Critical data flows

1. **Ingest:** Partner → validate → store audio in R2 → HLS job → catalog row (`attributed` or `unclaimed`) → publish when ready.  
2. **Listen:** Playback session → signed CDN URL → batched play events → workers aggregate → charts/quality jobs.  
3. **Claim:** Proof → verify → attribute track → enable payouts.  
4. **Commission:** Eligibility → open campaign → votes/boosts → async tally → secret confirm → produce → reveal release → settle ledger.

---

## 11. Error handling

| Failure | Behavior |
|---------|----------|
| Ingest / transcode | Retry with backoff; keep unpublished; surface error on partner dashboard |
| Playback / CDN | Re-issue signed URL; count full plays only past progress threshold |
| Vote / boost after close | Reject; refund boost if payment already captured |
| Payout ambiguity | Ledger `pending`; admin reconcile |
| Reveal policy | Strip artist identity from all public responses until `released` |

---

## 12. Testing and load verification

**Unit:** score weights, vote weight caps, boost caps, ledger splits, reveal redaction.  
**Integration:** ingest → publish → play → chart snapshot; campaign open → vote → close → settle.  
**Contract:** versioned partner ingest API.  
**Load:** play-event and vote bursts; assert API p95 and worker lag budgets; chart reads only hit snapshots.

---

## 13. Phased delivery

| Phase | Focus |
|-------|--------|
| **0 — Backend** | Identity, Catalog, Media, Partners ingest, Claims, Playback events, Charts snapshots, Billing foundations, Admin APIs |
| **1 — Creator** | Expo creator flows: profile, claim, library, stats, payouts |
| **2 — Listener** | Expo listener: browse, player, charts, follows, subs/ads hooks |
| **3 — Commissioning polish** | Campaigns, hybrid voting, boosts, secret reveal, settlement, partner scorecards UI |

Each phase ships against the same modular API; no throwaway backend.

---

## 14. Open configuration (explicit defaults for planning)

These are product knobs with recommended starting defaults; they are not unresolved design holes:

| Knob | Initial default |
|------|-----------------|
| Chart window | Rolling 7-day global + per-category |
| Commission eligibility | Global Top 1 in window (configurable to Top 3) |
| Subscriber vote weight | 3× free vote |
| Boost cap per user per campaign | Configurable ceiling (e.g. max +10% of running total influence) |
| Play completion threshold | ≥30 seconds or ≥50% duration (whichever first) for “counted” play |
| Snapshot freshness | Recompute every 5–15 minutes under load |

---

## 15. Success criteria

- Partners can ingest and see quality/popularity/genre reach signals.  
- Creators can claim/attribute and get paid.  
- Listeners can stream on free and paid tiers.  
- A chart-leading track can run a full commission campaign with secret-until-release artist handling.  
- System sustains burst play/vote traffic without chart-on-read or audio-through-API.

---

## 16. Next step

After user approval of this spec: write an implementation plan (`writing-plans`) starting with Phase 0 backend foundation.

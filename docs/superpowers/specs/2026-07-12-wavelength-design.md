# Wavelength ? Platform Design Spec

**Date:** 2026-07-12  
**Status:** Gap-closed + security pass (pending user review before planning)  
**Palette reference:** `8031086.jpg` (80s VHS sleeve ? charcoal, warm beige, magenta, orange, yellow, red)

---

## 1. Vision

Wavelength is a streaming platform built for AI music as its own cultural space ? not a quiet corner inside Spotify or Apple Music.

**Problem:** AI music is flooding general platforms where creators are masked as conventional ?artists,? genres stay stuck in legacy taxonomies, and there is no social loop that turns machine-made hits into human-performed moments.

**Positioning:**
- Creators are **creators** ? people with talent beyond their ordinary jobs ? not fake traditional artists.
- The product judges **sound, quality, and authenticity**, not background or origin story as a gate.
- Generation platforms (Suno, Udio, and peers) remain where music is made; Wavelength is where it is **discovered, ranked, socialized, and commissioned**.
- The name is sound-first: it inspires future listeners and pays homage to the music that paved the way. ?AI? is not in the brand name.

**Signature loop ? Artist commissioning:**  
A track reaches the top of Wavelength charts ? listeners vote on a curated shortlist of human artists (e.g. a Miley Cyrus?tier name) ? the platform announces that a track has been commissioned **without naming the artist** until release ? creator, partner, and commissioned artist are remunerated on a defined split.

---

## 2. Goals and non-goals

### Goals
- Full platform: partner ingest, creator tools, listener streaming, charts, commissioning, monetization.
- Build order: **backend ? creator surfaces ? listener surfaces**.
- Scale without rewrite: modular monolith that horizontally scales API and workers; extract modules only when metrics demand it.
- Partner program: distribution + charts/quality signals back to partners + revenue share + co-branded presence.
- Layered listener access: free + ads, subscription freemium, paid/earned social layer for voting and exclusive drops.

### Non-goals (initial phases)
- Building an in-app AI music generator (partners generate; Wavelength distributes and socializes).
- Microservices from day one.
- Replacing partners? creative tools.
- Global music-industry rights clearing for every territory on day one (design for ledgers and contracts; expand legally per market).
- Wavelength as the recording studio for commissioned covers (artist/admin uploads the performance).
- Offline downloads (v1).
- Full listener web app (v1 is mobile-first Expo; marketing site only until later).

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
| Auth | **Clerk** (Expo + NestJS + Next.js); Wavelength owns roles/profiles in Postgres |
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
| Identity | Clerk sync, users, roles, sessions mapping, partner-linked identities |
| Catalog | Tracks, releases, creator profiles, categories |
| Partners | Ingest, attribution, branding, outbound scorecards |
| Claims | Dual-path credit verification |
| Playback | Sessions, play events |
| Charts | Definitions, scoring, snapshots |
| Commissioning | Campaigns, shortlists, votes, boosts, secret winner, reveal |
| Billing | Stripe, subscriptions, boosts, payout ledger |
| Media | Object keys, HLS manifests, artwork metadata |
| Notifications | Push, email, in-app for claims, charts, commission TBA/reveal |
| Trust & Abuse | Rate limits, anomaly flags, chart freeze, vote integrity |
| Moderation / Admin | Reports, curation, reveal control, takedowns, claim disputes |

---

## 5. Domain model (core)

### 5.1 Catalog states

`ingested` ? `unclaimed` | `attributed` ? `published` ? (optional) `commission_eligible` ? `commissioned` ? `commission_released`

### 5.2 Key entities

- **User** (`clerkUserId` unique), **CreatorProfile** (optional day-job / origin story; not a gate)
- **Partner**, **PartnerIngestJob**, **PartnerAttribution**
- **Track**, **Release** (original vs commissioned linked release)
- **Category** (seeded ? partner-normalized ? community-proposed later)
- **Claim** (status, proof method)
- **PlaybackSession**, **PlayEvent** (append-only, partitionable by time)
- **ChartDefinition**, **ChartSnapshot**
- **CommissionCampaign**, **ArtistShortlist**, **Vote**, **Boost**, secret **CommissionedArtist** binding
- **Subscription**, **BoostPurchase**, **PayoutLedger** (line items + statuses)

### 5.3 Creator credit (dual path)

1. **Partner pre-attribution** ? partner sends creator identity with the track.  
2. **Creator claim** ? unclaimed ingest; creator verifies via partner OAuth or proof.

**Hard rule:** payouts and commissioning eligibility require a **verified Wavelength creator profile**, regardless of path.

### 5.4 Claim disputes

- First **verified** claim wins attribution.
- Partner **pre-attribution** outranks unverified claims.
- Conflicting verified claims ? track status `contested`; **payouts frozen**; admin resolves.
- Resolution is audited (who decided, why, timestamp).

### 5.5 Categories (hybrid)

1. Seed fixed starter taxonomy (classic genres + AI-native buckets).  
2. Ingest and normalize partner tags/moods.  
3. Unlock community-proposed categories when the catalog is large enough.

### 5.6 Rights, license, and AI disclosure

On **publish**, the creator grants Wavelength a **non-exclusive** license to stream, promote, chart, and run commission campaigns on the track. The partner retains generation-platform rights under their own terms. Wavelength does not claim ownership of the underlying generation IP.

- Every catalog track carries a public **AI-origin** badge (authenticity, not stigma).
- Admin maintains a **DMCA / takedown** queue; infringing or unlawful content can be unpublished and ledger-held.
- Commissioned human performances are separate linked releases with their own rights grant from the commissioned artist (and any label) before `released`.

---

## 6. Charts

**Philosophy:** engagement mix **plus** quality weighting ? not raw play count alone.

**Engagement inputs:** plays, saves, completion rate, shares.  
**Quality inputs:** listener ratings, partner/creator quality signals, peer scores as available.

Charts produce periodic **snapshots**. Commission eligibility is derived from chart rules (e.g. Global #1 or Top N in a window) ? exact thresholds are configuration, not hard-coded magic.

---

## 7. Commissioning

### 7.1 Voting model (hybrid)

- Curated shortlist of 3?5 human artists (admin/curator).  
- Subscriber votes weighted higher than free.  
- Optional paid **boosts** with **caps** so money influences but cannot erase the crowd.  
- Public product: shortlist visible; **winning artist identity redacted** until release.  
- Internal systems and admin retain the winner for production and contracts.

### 7.2 Lifecycle

`eligible` ? `voting_open` ? `voting_closed` ? `artist_confirmed` (secret) ? `in_production` ? `released` (reveal + linked release) ? `settled`

### 7.3 Commissioned-artist operations (CRM-lite)

Wavelength does **not** produce the human recording in-house for v1.

1. Admin/curator builds shortlist and **invites** artists (or their reps) via admin tools.
2. Optional **pre-commit**: artist agrees to perform if they win (preferred for Top-tier names).
3. After votes close, winner is stored secretly; outreach confirms production.
4. If winner **declines** or ghosts past SLA ? offer **2nd place**, then 3rd; if none accept, campaign `voided` with boost refunds and public explanation (?commission paused?).
5. Commissioned audio + metadata uploaded as a linked `Release` by admin or a restricted artist portal.
6. Contracts/splits acknowledged before status can move to `released`.

### 7.4 Audience messaging

- On commission: ?A Wavelength chart leader has been commissioned? (artist TBA).  
- On release: full reveal; credits for creator, partner, and commissioned artist.

### 7.5 Reveal leak prevention

Public DTOs and Expo clients never receive commissioned artist identity until campaign status is `released`. Only admin and privileged worker paths may read it earlier. Access to secret fields is audited.

---

## 8. Monetization

**Listener layers (combined, not mutually exclusive):**
- Free listening with ads  
- Subscription: unlimited / higher quality / higher vote weight / perks  
- Paid social: boosts and exclusive commission drops  

**Audio quality tiers:** Free tier serves a standard HLS ladder (~128 kbps AAC rung and below). Subscribers unlock higher rungs. Audio always via CDN/HLS ? never progressive download of masters to the client as a product feature in v1.

**Ads:** Billing/Playback expose an `Ads` port (placement + pause points). Concrete ad network wiring lands in the listener phase, not Phase 0.

### 8.1 Default revenue splits (configurable)

| Pool | Creator | Commissioned artist | Partner | Platform |
|------|---------|---------------------|---------|----------|
| Streaming / ads / sub allocation | 60% | ? | 20% | 20% |
| Commission release | 40% | 40% | 10% | 10% |
| Boost spend | 35% to creator side of campaign pool | 35% to artist side of campaign pool | ? | 30% |

Boost creator/artist legs settle at campaign `settled` (or refund on `voided`). All percentages live in config/versioned split tables ? not scattered magic numbers.

**PayoutLedger** records every monetized allocation with status (`pending` | `payable` | `paid` | `held` | `refunded`). Stripe executes charges and payouts; Wavelength owns split rules and audit trail. Ambiguous or contested payouts stay `pending`/`held` until reconciled ? never silent.

---

## 9. Trust, abuse, and chart integrity

Charts and commissioning create financial incentive to cheat. Mitigations are first-class:

- **Play integrity:** counted plays require progress thresholds; duplicate spam from same device/session is collapsed; bot-like patterns flagged.
- **Vote integrity:** one weighted ballot per user per campaign; boosts capped; velocity and multi-account signals flagged.
- **Rate limits:** per user, device, IP, and partner API key on sensitive routes (ingest, vote, boost, play-event batch); enrich IPs with **AbuseIPDB** where useful.
- **Admin chart freeze:** pause a chart or campaign scoring when abuse is suspected.
- **Review queue:** Trust & Abuse flags feed Admin for manual action (ban, void votes, unpublish).

---

## 10. Product surfaces

### 10.1 Visual language

80s VHS sleeve energy from the reference palette: deep charcoal, warm beige spine accents, magenta / orange / yellow / red geometric pills, dot grids, thick rounded stripes. Expressive typography (not Inter/Roboto/system defaults). **Wavelength** is hero-level branding on first viewport. Motion for presence (chart pulse, commission teaser), not clutter. Follow existing brand rules when implementing UI; avoid generic AI-dashboard looks and the common purple/cream AI aesthetic clich?s.

### 10.2 Creator (phase 2)

- Profile: sound-first, optional origin/day-job story  
- Claim inbox + attributed library  
- Publish flow, partner badges, categories, AI-origin badge  
- Stats aligned with partner scorecard inputs  
- Payouts via Stripe-connected payouts  
- Commission status: TBA ? reveal ? linked release credit  

### 10.3 Listener (phase 3)

- Brand-led home; charts and commission stories below the fold  
- Browse/search across hybrid categories (v1 discovery = charts + categories; editorial rails and personalized ?because you saved? later)  
- HLS player, save/share, quality rating  
- Charts with commission-eligible affordances  
- Vote / boost / follow creators  
- Free + sub + boost tiers  
- Notifications for commission TBA/reveal and follows/charts  

### 10.4 Partner / Admin (Next.js, with backend)

- API keys, ingest health, co-branding, scorecards  
- Shortlist curation, artist invites/pre-commit, campaign controls, reveal scheduling  
- Moderation, takedowns, claim disputes, abuse queue, chart freeze  

### 10.5 Additional features (phased, not blockers)

- Authenticity / claim badges  
- Partner scorecards (popularity, completion, genre reach)  
- Listening rooms or shared chart moments  
- Community category proposals (after catalog maturity)  
- Personalized discovery rails (after charts-solid)  
- Marketing website; optional listener web player (post-mobile v1)  

---

## 11. Critical data flows

1. **Ingest:** Partner ? validate ? store audio in R2 ? HLS job ? catalog row (`attributed` or `unclaimed`) ? publish when ready (license grant + AI-origin).  
2. **Listen:** Playback session ? signed CDN URL ? batched play events ? workers aggregate ? charts/quality jobs.  
3. **Claim:** Proof ? verify ? attribute track ? enable payouts (or `contested` if conflict).  
4. **Commission:** Eligibility ? invite shortlist ? open campaign ? votes/boosts ? async tally ? secret confirm / decline cascade ? upload linked release ? reveal ? settle ledger.  
5. **Notify:** Domain events ? Notifications worker ? push/email/in-app without blocking request path.  
6. **Auth sync:** Clerk session/JWT ? Nest verifies ? upsert Wavelength `User` by `clerkUserId` (webhook backup).

---

## 12. Error handling

| Failure | Behavior |
|---------|----------|
| Ingest / transcode | Retry with backoff; keep unpublished; surface error on partner dashboard |
| Playback / CDN | Re-issue signed URL; count full plays only past progress threshold |
| Vote / boost after close | Reject; refund boost if payment already captured |
| Winner declines | Cascade to next shortlist place; else `voided` + boost refunds |
| Claim conflict | `contested`; freeze payouts; admin resolve |
| Payout ambiguity | Ledger `pending`/`held`; admin reconcile |
| Reveal policy | Strip artist identity from all public responses until `released` |
| Suspected abuse | Flag + optional chart/campaign freeze; audit any remedial action |
| Clerk webhook fail | Retry; reconcile on next authenticated request via JWT upsert |

---

## 13. Security

Security is designed in with the modular monolith ? not bolted on after launch.

### 13.1 AuthN / AuthZ (Clerk)

- **Clerk** handles AuthN: signup/login, sessions, MFA options, OAuth social providers, and token issuance for Expo, NestJS, and Next.js admin/partner. Disposable-email checks (**Kickbox / Disify / MailCheck.ai**) run at signup or User sync.
- NestJS verifies Clerk JWTs via JWKS; maps `clerkUserId` ? Wavelength `User` on first authenticated request (webhooks `user.created` / `user.updated` as backup sync).
- Wavelength owns AuthZ in Postgres: RBAC roles `listener`, `creator`, `partner`, `admin`, `artist_portal` (restricted). Clerk public metadata may mirror role labels for client UX, but **server enforces** permissions.
- Partner ingest uses **API keys** (not Clerk end-user sessions) scoped per partner, hashed at rest, rotatable, with optional IP allowlists.
- Admin and secret commission fields require elevated Wavelength roles + audit log on read/write.
- Step-up / re-auth (Clerk) for payout destination changes and reveal actions where supported; otherwise admin re-auth gate in app.
- No Wavelength-stored passwords when Clerk is the primary IdP.

### 13.2 Secrets and config

- No secrets in git or mobile binaries. Env / secret manager only.
- Separate Clerk keys, Stripe keys, R2 credentials per environment.
- Mobile apps hold only Clerk publishable key + public API URL; all privileged operations server-side.
- Verify Clerk webhooks with signing secret.

### 13.3 Media and playback

- Private bucket; **short-lived signed URLs** (or signed cookies) for HLS segments.
- Playback session bound to user/device; URL sharing abuse rate-limited and session-revocable.
- Masters not exposed as single hotlinked files for free scrapers.
- Artwork/audio uploads: type/size allowlists; threat scan via **VirusTotal or Scanii** before publish.

### 13.4 Partner ingest

- TLS only; authenticated, versioned API.
- Payload size limits; audio type validation; scanning pipeline before publish.
- Idempotent ingest IDs to prevent duplicate flood.
- Schema validation; reject fields that could overwrite system attributes (e.g. chart scores).

### 13.5 Payments

- Stripe as PCI boundary ? no raw card data on Wavelength servers.
- Webhook signature verification; idempotent event handling.
- Server-side price and split calculation only; client never dictates amounts owed.
- Payout account changes require re-auth and notify previous email.

### 13.6 Commission secrecy

- Winner artist ID in a restricted table/column with access discipline (encrypt at rest where practical).
- Public serializers omit secret fields by default (**allowlist DTOs**, not blocklists).
- Automated tests fail the build if public fixtures leak winner identity pre-reveal.
- Admin ?view winner? actions are audited.

### 13.7 Application and API hardening

- Rate limiting and bot resistance on auth, vote, boost, play-event, ingest.
- Header hardening; CORS allowlists for admin/partner web origins only.
- Input validation on all external inputs.
- Parameterized queries / ORM only ? no string-built SQL.
- Dependency scanning in CI; lockfiles committed.
- Production errors never leak stack traces or internal secrets.

### 13.8 Privacy and compliance posture

- Minimal PII; retention policy for play events (aggregate, then archive/delete raw).
- Export/delete account flows: delete Wavelength data and invoke Clerk user deletion/ban as appropriate.
- Age gate: **13+** at signup; stronger rules if a market requires it.
- Launch **one primary market** first; expand when counsel signs off on rights/ops.
- AI-origin labeling supports transparency as regulations evolve.

### 13.9 Operations security

- Structured logs with request IDs; **never** log tokens, signed URLs, or secrets.
- OpenTelemetry traces/metrics; alert on auth failure spikes, webhook failures, queue lag, 5xx rate.
- Encrypted backups; tested restore.
- Least-privilege cloud IAM for R2, DB, Redis.

---

## 14. Observability and scale proof

- Metrics: API p95/p99, error rate, BullMQ lag, chart snapshot age, signed-URL issue rate, Stripe webhook lag.
- Load tests on play-event and vote bursts before listener launch.
- Dashboards for partner ingest success/fail and contested claims count.

---

## 15. Testing and load verification

**Unit:** score weights, vote weight caps, boost caps, ledger splits, reveal redaction, claim dispute precedence, decline cascade.  
**Integration:** ingest ? publish ? play ? chart snapshot; campaign open ? vote ? close ? decline/accept ? settle; Clerk JWT ? user upsert.  
**Contract:** versioned partner ingest API.  
**Security:** authz matrix tests; secret-field leak tests; webhook forgery rejected (Clerk + Stripe); rate-limit smoke.  
**Load:** play-event and vote bursts; assert API p95 and worker lag budgets; chart reads only hit snapshots.

---

## 16. Phased delivery

| Phase | Focus |
|-------|--------|
| **0 ? Backend** | Identity (Clerk + User sync), Catalog, Media, Partners ingest, Claims (+ disputes), Playback events, Charts snapshots, Billing foundations + split tables, Notifications bus, Trust rate-limits, Admin APIs, observability baseline |
| **1 ? Creator** | Expo creator flows: profile, claim, library, stats, payouts, AI-origin |
| **2 ? Listener** | Expo listener: browse, player, charts, follows, subs/ads hooks, notifications |
| **3 ? Commissioning polish** | Campaigns, artist CRM-lite, hybrid voting, boosts, secret reveal, settlement, partner scorecards UI, abuse tooling |

Each phase ships against the same modular API; no throwaway backend.

---

## 17. Open configuration (explicit defaults for planning)

These are product knobs with recommended starting defaults; they are not unresolved design holes:

| Knob | Initial default |
|------|-----------------|
| Chart window | Rolling 7-day global + per-category |
| Commission eligibility | Global Top 1 in window (configurable to Top 3) |
| Subscriber vote weight | 3? free vote |
| Boost cap per user per campaign | Configurable ceiling (e.g. max +10% of running total influence) |
| Play completion threshold | ?30 seconds or ?50% duration (whichever first) for ?counted? play |
| Snapshot freshness | Recompute every 5?15 minutes under load |
| Streaming split | 60% creator / 20% partner / 20% platform |
| Commission release split | 40% creator / 40% artist / 10% partner / 10% platform |
| Boost split | 35% creator / 35% artist / 30% platform |
| Winner decline SLA | Configurable (e.g. 14 days) before cascade |
| Signed URL TTL | Short (e.g. 2?15 minutes per session policy) |
| Minimum age | 13+ |

---

## 18. Success criteria

- Partners can ingest and see quality/popularity/genre reach signals.  
- Creators can claim/attribute and get paid; disputes freeze funds correctly.  
- Listeners can stream on free and paid tiers with AI-origin clarity.  
- A chart-leading track can run a full commission campaign with secret-until-release handling and decline cascade.  
- Abuse controls can freeze charts/campaigns without corrupting ledgers.  
- System sustains burst play/vote traffic without chart-on-read or audio-through-API.  
- Security checks (authz, secret redaction, webhook verify, rate limits) are automated in CI.  
- Clerk-authenticated users sync cleanly to Wavelength `User` records across Expo and admin.

---

## 19. External APIs

Wavelength owns catalog, charts, commissioning, and audio. External APIs are only for gaps we already designed ? not for streaming or generation.

### 19.1 Locked (needed)

| Need (already in spec) | Choice | Notes |
|------------------------|--------|-------|
| Upload / URL threat scan before publish | **VirusTotal** (free tier) or **Scanii** | Wire in Media/Partners ingest pipeline; fail closed or quarantine on positive |
| Disposable / bad email at signup | **Kickbox** open API or **Disify** / **MailCheck.ai** | Complements Clerk; block throwaway accounts that game votes/charts |
| IP reputation for abuse signals | **AbuseIPDB** (free tier) | Feeds Trust & Abuse alongside rate limits; not a sole ban oracle |

### 19.2 Explicitly not locked (optional later ? do not block Phase 0)

Useful to remember, not dependencies:

- **MusicBrainz / Discogs / Last.fm / TheAudioDB / iTunes Search** ? homage metadata, human-artist shortlist enrichment, tags  
- **Genrenator** ? brainstorm AI-native category names  
- **Songlink / Odesli** ? cross-store links after a commission also ships elsewhere  
- **Lyrics.ovh** ? lyrics only if rights-clear and titles match  
- **Radio Browser** ? optional homage/radio rail  

Do **not** use Spotify/Deezer/SoundCloud/etc. as Wavelength?s audio pipeline. Public file-host APIs are not for masters (stay on R2 + CDN).

### 19.3 Already chosen outside public-apis list

Clerk (AuthN), Stripe (payments), Cloudflare R2 + CDN/HLS (media), Expo push / email provider TBD at notification wiring time.

---

## 20. Next step

After user approval of this gap-closed + security-updated spec: write an implementation plan (`writing-plans`) starting with Phase 0 backend foundation.

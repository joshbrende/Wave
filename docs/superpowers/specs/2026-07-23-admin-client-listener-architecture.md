# Wave — Admin · Client · Listener architecture

**Date:** 2026-07-23  
**Status:** Source of truth for the three-surface relationship and Admin platform scope  
**Brand:** Wave in product UI; packages/API may still say Wavelength  

This document is the starting point for “real work” on Admin, Client, and Listener. Visual tokens stay in [`docs/design.md`](../design.md). Platform vision remains in [`2026-07-12-wavelength-design.md`](./2026-07-12-wavelength-design.md).

---

## 1. The relationship

Wave is one catalog and one Nest API (`apps/api`, `:3000`, route prefix `/v1`). Three **roles of surface** sit on that API:

| Surface | Meaning in Wave | Apps | Port |
|---------|-----------------|------|------|
| **Admin** | Curator / ops | `apps/admin` (Next) | `:3002` |
| **Client** | Creator / AI-artist tooling | `apps/web` creator shell + `apps/creator` (Expo) | `:3001` / Expo |
| **Listener** | Discovery, play, vote, library | `apps/web` listen shell + `apps/listener` (Expo) | `:3001` / Expo |

**Client** here means *creator-facing clients* (upload, claim, stats, profile) — not “any HTTP client.”  
**Listener** means *audience-facing clients*. Web hosts both shells behind Clerk; Expo apps are role-specialized.

### 1.1 Who does what

```text
                    ┌─────────────────┐
   Partners ───────►│  Nest API /v1   │◄────── Admin (ADMIN role)
   (API keys)       │  Postgres+Redis │
                    │  Media (R2/mem) │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
         Client           Listener        (shared catalog,
      (CREATOR role)   (LISTENER role)     charts, commissions)
```

| Actor | Creates / owns | Consumes | Admin’s job |
|-------|----------------|----------|-------------|
| **Partner** | Ingested tracks via partner API | Quality / chart signals back (later) | Review partners, freeze charts if abused |
| **Client (creator)** | Uploads, claims, profiles | Stats, payouts stubs, commission status | Verify creators, link shortlist ↔ `CreatorProfile`, resolve contested claims |
| **Listener** | Plays, saves, ratings, follows, votes, boosts | Catalog, charts, campaigns, library/playlists | Open/close/release campaigns; recompute charts |
| **Admin** | Campaigns, freezes, verification, audit actions | Everything above as ops console | Trust + music ops + commission CRM |

### 1.2 Core product loop (shared)

1. **Supply** — Partner ingest and/or Client upload → `Track` in catalog  
2. **Demand** — Listeners play → `PlayEvent` → charts  
3. **Commission** — Admin opens campaign from chart/shortlist → listeners vote/boost → Admin close / production / release  
4. **Trust** — Claims contested → Admin; creators verified (manual or auto-on-commission)  

Expo listener demo UX (Discover → album → mini player → full player, library playlists) is a **client of the same contracts**; production data still flows through Nest when the API is reachable.

### 1.3 Auth relationship (non-negotiable)

- **One Clerk application** for Admin, Web, Expo Creator, Expo Listener, and API (`CLERK_SECRET_KEY` / publishable keys mirrored).  
- Nest maps Clerk JWT → `User` via `ClerkAuthGuard` + `IdentityService.upsertFromClerk`.  
- **Authorization** is Postgres `User.roles` (`LISTENER`, `CREATOR`, `ADMIN`, …), not Clerk public metadata alone.  
- Admin UI requires `ADMIN` from `GET /v1/me`.  
- Partners use **hashed API keys** (`PartnerApiKeyGuard`), not Clerk.

### 1.4 Local process map

| Process | Command | Depends on |
|---------|---------|------------|
| Docker | `docker start wavelength-pg wavelength-redis` | — |
| API | `cd apps/api && npm run start:dev` | Postgres `:5432`, Redis `:6380` (optional but preferred) |
| Web | `cd apps/web && npm run dev` | API + Clerk |
| Admin | `cd apps/admin && npm run dev` | API + Clerk + `ADMIN` role |
| Listener Expo | `cd apps/listener && npx expo start` | Clerk; LAN `EXPO_PUBLIC_API_URL` on device |
| Creator Expo | `cd apps/creator && npx expo start` | Same |

---

## 2. Admin — features, APIs, security, database, storage

### 2.1 Product role

**Wave Curator** (`apps/admin`): music ops console for humans who run charts, partners, creator CRM, and commission campaigns. It never streams consumer audio as a product surface; it **commands** the API.

Primary UI areas (sidebar):

| Group | Routes | Purpose |
|-------|--------|---------|
| Overview | `/dashboard` | KPIs / ops snapshot |
| Music ops | `/charts`, `/partners`, `/creators`, `/creators/[id]` | Charts, partners, creator CRM |
| Commission | `/commission`, `/commission/new`, `/commission/[id]` | Campaign lifecycle + shortlist link |
| Trust | `/claims` | Contested claims |

Brand/shell: Wave tokens (`docs/design.md`); see also admin brand alignment specs.

### 2.2 Admin features (current)

**Charts**

- Recompute snapshot for a chart slug  
- Freeze / **unfreeze** chart (trust / abuse + QA loop)  

**Partners**

- Read partner summary (ingest health / listing)  

**Creators CRM**

- Search/list creators  
- Detail: profile, verify toggle, tracks, claims  
- Shortlist entries can link to `CreatorProfile`  

**Commission CRM**

- Create campaign (track + shortlist)  
- Close voting, decline, start production, void, release  
- Invite / pre-commit shortlist rows; link creator  

**Claims**

- List contested claims for resolution  
- Award a winning claim → track `ATTRIBUTED`, losers `REJECTED`  
- Contest path creates equal `PENDING` claims (prior winner demoted + challenger); creators list status via `GET /creator/claims`  

**Identity**

- Clerk sign-in; server actions call Nest with user bearer token  

### 2.3 Admin APIs (`Role.ADMIN`)

Base: `http://localhost:3000/v1`  
Controllers: `apps/api/src/admin/admin.controller.ts`, `apps/api/src/commissioning/commissioning-admin.controller.ts`  
Admin app wiring: `apps/admin/src/lib/actions.ts`, `admin-data.ts`, `api.ts`

#### Platform admin

| Method | Path | Notes |
|--------|------|-------|
| GET | `/admin/creators` | `q`, cursor pagination |
| GET | `/admin/creators/:id` | Profile + related |
| PATCH | `/admin/creators/:id` | `{ verified: boolean }` |
| GET | `/admin/claims/contested` | Trust queue |
| POST | `/admin/claims/tracks/:trackId/resolve` | `{ claimId }` — award winner |
| GET | `/admin/tracks/unclaimed` | Partner UNCLAIMED queue |
| GET | `/admin/tracks/commission-candidates` | Picker for new campaigns |
| GET | `/admin/partners` | Partner summary |
| GET | `/admin/charts` | Chart definition list (slug picker) |
| POST | `/admin/charts/:slug/recompute` | Rebuild snapshot |
| POST | `/admin/charts/:slug/freeze` | Freeze |
| POST | `/admin/charts/:slug/unfreeze` | Clear freeze (QA loop) |
| GET | `/admin/charts/:slug/freeze-status` | `{ slug, frozen }` |

#### Commission admin

| Method | Path | Notes |
|--------|------|-------|
| GET | `/admin/commission/campaigns` | List |
| GET | `/admin/commission/campaigns/:id` | Detail (unredacted for admin) |
| POST | `/admin/commission/campaigns` | Open campaign |
| POST | `.../close` | End voting |
| POST | `.../decline` | Decline path |
| POST | `.../start-production` | Production |
| POST | `.../void` | Void + refunds path |
| POST | `.../release` | Public reveal |
| POST | `.../invite` | Shortlist invite |
| POST | `.../pre-commit` | Pre-commit |
| POST | `.../link-creator` | Bind shortlist ↔ creator |

Listeners use **public** commission routes under `/commission/campaigns` (vote/boost); winner secrecy until release is enforced in public DTOs, not admin.

### 2.4 Security

| Layer | Rule |
|-------|------|
| **AuthN** | Clerk JWT on Admin → forwarded to Nest; Nest verifies with `CLERK_SECRET_KEY` |
| **AuthZ** | `@Roles(Role.ADMIN)` + `RolesGuard`; missing role → 403 |
| **Secrets** | Never commit `.env` / `.env.local`; keys only in env |
| **Same Clerk app** | Admin/Web/Expo/API must share one application or profile sync fails |
| **Partner boundary** | Partner ingest is API-key scoped; Admin does not use partner keys for user ops |
| **PII** | Creator emails/Clerk ids in CRM are ops-sensitive; audit meaningful mutations via `AuditLog` where wired |
| **Payments** | `PAYMENT_PROVIDER=stub` by default; boost Checkout is stub/Stripe adapter — Admin must not assume real money until PSP is live |
| **Dev hatch** | `DEV_AUTH_TOKEN` hatch only when `NODE_ENV=development` (or `WAVE_ALLOW_DEV_AUTH=1` outside production). Boot **throws** if token is set in production / unsafe env (`assertDevAuthSafe`) |
| **Media** | Admin does not expose raw private object keys to browsers; signed URLs via media port when needed. Production fails closed without R2 unless `OBJECT_STORAGE_ALLOW_MEMORY=1` |
| **CORS / origin** | Nest CORS locked to `CORS_ORIGINS` or local web/admin defaults (`:3001`, `:3002`) |
| **Offline listening** | Phase 5+ — in-app DRM cache only; see `2026-07-23-offline-listening-design.md` |

Threat posture still owns rate limits / chart freeze / vote integrity in `trust` module — Admin is the **operator** of freeze/recompute, not a bypass of listener rate limits. Full route coverage matrix: [`2026-07-24-rate-limiting-coverage-design.md`](./2026-07-24-rate-limiting-coverage-design.md). Shared read performance (Redis response cache + Listener SWR): [`2026-07-24-response-caching-design.md`](./2026-07-24-response-caching-design.md). Multi-replica API behind Caddy/Fly (no sticky sessions; Redis required): [`2026-07-24-load-balancing-design.md`](./2026-07-24-load-balancing-design.md).

### 2.5 Database (Admin-relevant)

Schema: `apps/api/prisma/schema.prisma`

| Domain | Models Admin touches most |
|--------|---------------------------|
| Identity | `User` (`roles`), `CreatorProfile` (`verified`) |
| Catalog | `Track`, `Category`, `Partner`, `Release`, `GenerationPlatform` |
| Charts | `ChartDefinition`, `ChartSnapshot`, `ChartEntry` |
| Commission | `CommissionCampaign`, `ArtistShortlistEntry` (+ `creatorProfileId`), `Vote`, `Boost` |
| Trust | `Claim` (`ClaimStatus`) |
| Billing | `SplitTable`, `PayoutLedgerEntry` (read/ops later) |
| Ops | `AuditLog` |

Roles enum (Prisma): `LISTENER | CREATOR | PARTNER | ADMIN | ARTIST_PORTAL | SUBSCRIBER`.

Grant local admin: set `SEED_ADMIN_CLERK_USER_ID` and `npx prisma db seed`, or patch `User.roles` to include `ADMIN`.

### 2.6 Storage & media

| Concern | Implementation |
|---------|----------------|
| Object storage port | `apps/api/src/media/ports/object-storage.port.ts` |
| Local default | `InMemoryObjectStorageAdapter` |
| Production path | Cloudflare R2 when `R2_*` env set (`R2ObjectStorageAdapter`) |
| Track pointers | `Track.objectKey`, optional `hlsManifestKey` — blobs **not** in Postgres |
| Upload | Creator/catalog direct-upload + threat scan port (`noop` / VirusTotal) |
| Playback | Signed URLs / sessions via playback module — Listener clients consume; Admin does not replace the player |

Admin’s storage job today is **indirect**: ensure catalog/partner pipelines and creator verification are healthy so object keys remain trustworthy.

### 2.7 Adjacent client & listener contracts (Admin must respect)

| Client / Listener capability | API area | Admin implication |
|------------------------------|----------|-------------------|
| Play / progress | `/playback` | Chart inputs; don’t break session semantics |
| Saves / library / playlists (Expo demo + API saves) | `/listener`, Expo demo store | Commission discovery UX; library is listener-owned |
| Charts | `/charts` | Admin recompute/freeze |
| Vote / boost | `/commission/campaigns` | Admin lifecycle; public redaction until release |
| Creator upload / claim | `/creator`, `/claims`, `/catalog` | CRM verify + contested claims (`GET /creator/claims`) |
| Me / roles | `/me` | Admin gate |

---

## 3. What “real work” means next

Use this doc as the spine. Suggested order:

1. **Admin hardening / QA harness** — P0–P2 done (Playwright smoke + action unit tests + chart slug API). Next: P3 deferred product only (`2026-07-23-admin-qa-roadmap-design.md`).  
2. **Client (creator) production path** — upload, audio profile, claims aligned with Admin verify (web + Expo My claims).  
3. **Listener production path** — Expo Library Songs/Recently added use Nest saves; playlists still local until a Playlist model exists.  
4. **Security pass** — `DEV_AUTH` fail-closed, R2/memory fail-closed, CORS origins lock, Admin `/creators` middleware (done). Remaining: Playwright Admin smoke (P2).  
5. **Storage** — R2 required in production (done assert); signed URL discipline remains; HLS + offline DRM Phase 5+.  

Deferred (do not sneak into Admin MVP): Connect payouts UI, DMCA queue UI, ads, full search, HLS vendor — see [`2026-07-21-deferred-scope-phase5-closure.md`](./2026-07-21-deferred-scope-phase5-closure.md).

---

## 4. Related docs

| Doc | Role |
|-----|------|
| [`docs/design.md`](../design.md) | Visual system |
| [`2026-07-12-wavelength-design.md`](./2026-07-12-wavelength-design.md) | Platform design |
| [`2026-07-22-expo-listener-walkthrough-design.md`](./2026-07-22-expo-listener-walkthrough-design.md) | Admin ↔ Client ↔ Listener walk |
| [`2026-07-22-admin-creator-crm-design.md`](./2026-07-22-admin-creator-crm-design.md) | Creator CRM slice |
| [`2026-07-22-auto-verify-on-commission-design.md`](./2026-07-22-auto-verify-on-commission-design.md) | Verify on commission |
| [`apps/admin/README.md`](../../apps/admin/README.md) | Admin runbook |
| [`2026-07-23-admin-qa-roadmap-design.md`](./2026-07-23-admin-qa-roadmap-design.md) | Admin-as-QA harness P0–P3 |
| [`2026-07-23-offline-listening-design.md`](./2026-07-23-offline-listening-design.md) | In-app offline only (Phase 5+) |
| Root [`README.md`](../../README.md) | Monorepo + env |

---

## 5. Glossary

| Term | Meaning |
|------|---------|
| **Admin** | Curator ops app + `ADMIN` API |
| **Client** | Creator-facing apps (web creator + Expo creator) |
| **Listener** | Audience apps (web listen + Expo listener) |
| **Partner** | External generation platform integrating by API key |
| **Campaign** | Commission ballot lifecycle managed by Admin |
| **Wave** | Product brand; Wavelength = legacy package name |

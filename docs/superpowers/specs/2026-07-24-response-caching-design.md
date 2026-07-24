# Response caching — Admin · Client · Listener

**Date:** 2026-07-24  
**Status:** Approved for planning (design locked in brainstorming)  
**Surfaces:** Admin (`apps/admin`), Client (`apps/web` creator + `apps/creator`), Listener (`apps/web` listen + `apps/listener`)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Related:** [`2026-07-24-rate-limiting-coverage-design.md`](./2026-07-24-rate-limiting-coverage-design.md) (orthogonal — rate limits still apply on every request; cache only reduces origin work)

## Goal

Speed up hot **shared reads** across Admin / Client / Listener with:

1. A **Nest Redis response cache** (tagged TTLs + write invalidation) for public/shared GET JSON.  
2. A **light client SWR** layer on Listener (and optional Web public listen fetches) so screens feel instant without a new React Query dependency.

Admin ops UIs stay mostly uncached on the client so QA sees fresh state after mutations; they still benefit from the API cache on shared catalog/chart GETs.

## Non-goals (this slice)

- Offline DRM / encrypted audio cache (Phase 5+ — `2026-07-23-offline-listening-design.md`)  
- CDN / edge caching  
- Caching authenticated personal payloads (`/me`, saves, follows, vote status, claim inbox)  
- Putting **media bytes** in Redis (too large; keep existing `Cache-Control: private, max-age=300` on `GET /v1/media/object`)  
- Admin UI to flush caches  
- Introducing `@tanstack/react-query` / `swr` packages in v1

## Decisions (locked)

| Decision | Choice |
|----------|--------|
| Scope | API Redis response cache **+** light client SWR |
| Freshness | Short TTLs (15–60s) **+** tag invalidation on key writes |
| Approach | Nest `CacheService` + `@CacheResponse` / interceptor; Listener in-memory SWR helper |
| Identity in cache key | **None** — only cache responses that are identical for all callers |
| Local/dev | `CACHE_TTL_MULTIPLIER` (default `1`); `CACHE_DISABLED=true` for tests |

## Architecture

```text
  Listener / Web / Admin
           │
           ▼
   Client SWR (optional, memory)
           │
           ▼
      Nest /v1  ──► RateLimitInterceptor (unchanged)
           │
           ▼
   CacheInterceptor (@CacheResponse)
      HIT → return JSON + X-Wave-Cache: HIT
      MISS → handler → store JSON + tags → X-Wave-Cache: MISS
           │
           ▼
   Redis (or in-process Map fallback)
```

Write path:

```text
  Publish / recompute / platform CRUD / …
           │
           ▼
   CacheService.invalidateTags(['catalog','charts', …])
```

## What is cached (API)

| Route family | TTL (prod) | Tags |
|--------------|------------|------|
| `GET /v1/charts/:slug` | 30s | `charts`, `charts:{slug}` |
| `GET /v1/catalog/tracks` (incl. query) | 30s | `catalog`, `catalog:list` |
| `GET /v1/catalog/tracks/:id` | 30s | `catalog`, `catalog:track:{id}` |
| `GET /v1/catalog/categories` | 60s | `catalog`, `catalog:categories` |
| `GET /v1/catalog/platforms` | 60s | `catalog`, `catalog:platforms` |
| `GET /v1/commission/campaigns/active` | 15s | `commission:public` |
| `GET /v1/commission/campaigns/:id` (public) | 15s | `commission:public`, `commission:{id}` |

Cache key: `cache:http:{method}:{normalizedPath}?{sortedQuery}`  
Normalization strips trailing slashes; query keys sorted; **never** include `Authorization` or user id.

### Explicitly not cached

| Route / class | Reason |
|---------------|--------|
| All `POST`/`PATCH`/`DELETE` | Mutations |
| `GET /v1/me*` | Per-user |
| `GET /v1/listener/saves|follows`, vote status | Per-user |
| `GET /v1/admin/*` | Ops freshness; Admin client also `no-store` |
| `GET /v1/creator/*` (stats, inbox, claims, payouts) | Per-creator |
| `GET /v1/media/object` | Binary; HTTP `Cache-Control` only |
| Any response that embeds **caller-specific** fields | Safety |

### Signed URL gap (addressed)

Catalog/track JSON may include short-lived `artworkUrl` / stream URLs. **Requirement:** media signing TTL must remain **strictly greater than** the longest response-cache TTL for payloads that embed those URLs (today response max **60s**; signing already measured in minutes). Do **not** raise response TTLs without re-checking signing expiry. If a future field becomes ultra-short-lived, either exclude it from the cached DTO or lower that route’s TTL.

### Stale vote counts (accepted)

`voteCount` (and similar aggregates) on cached catalog/chart JSON may lag up to the route TTL or until tag invalidation. Votes do **not** invalidate `catalog` on every cast (write amplification). Accept ≤30s staleness; optional later: invalidate `catalog:track:{id}` on vote (out of v1).

## Invalidation map

| Event | Invalidate tags |
|-------|-----------------|
| Track publish / metadata / artwork confirm / characteristics | `catalog`, `catalog:track:{id}`, `catalog:list` |
| Chart recompute / freeze / unfreeze | `charts`, `charts:{slug}` |
| Admin platform create/patch/logo | `catalog:platforms`, `catalog` |
| Category seed/admin changes (if any mutation exists) | `catalog:categories`, `catalog` |
| Commission campaign create/close/decline/release/void/start-production / shortlist mutations that affect public ballot | `commission:public`, `commission:{id}` |
| Partner ingest that creates discoverable tracks | `catalog`, `catalog:list` |

Invalidation is **best-effort**: Redis errors log and continue (same resilience posture as rate-limit fallback). After invalidate, next GET is MISS.

## Nest implementation sketch

| Unit | Responsibility |
|------|----------------|
| `apps/api/src/cache/cache.service.ts` | Redis get/set/del, tag sets, in-process fallback, multiplier, disabled flag |
| `apps/api/src/cache/cache.decorator.ts` | `@CacheResponse({ ttlSec, tags })` metadata |
| `apps/api/src/cache/cache.interceptor.ts` | `APP_INTERCEPTOR` **after** auth/rate-limit path: on GET + metadata, try HIT; else wrap handler result and SET |
| `apps/api/src/cache/cache.module.ts` | Provide service + interceptor; export `CacheService` for writers |

**Ordering note:** Use an interceptor (not a pre-auth guard) so only successful handler JSON is stored. Do not cache error responses (4xx/5xx).

**Header:** `X-Wave-Cache: HIT | MISS | BYPASS` (BYPASS when disabled or non-annotated).

Wire `@CacheResponse` on the inventory routes above. Call `invalidateTags` from the owning services (catalog publish, charts recompute/freeze, admin platforms, commissioning admin transitions, partner ingest success).

## Client SWR (Listener)

| Unit | Responsibility |
|------|----------------|
| `apps/listener/src/api/swr.ts` | In-memory map: `getOrRevalidate(key, fetcher, { softTtlMs, hardTtlMs })` — return stale if within hard TTL while refresh runs; await if expired hard or missing |
| Wire-up | Home / browse / charts / catalog list fetch paths in `useListenerApi` callers or a thin wrapper |

Defaults: `softTtlMs` ≈ API TTL (e.g. 30_000); `hardTtlMs` ≈ 2–5× soft. Pull-to-refresh / explicit `force: true` bypasses soft TTL.

**Web:** Keep creator + Admin BFF `cache: 'no-store'`. Public listen/catalog fetches may omit forced `no-store` so browser/Nest can cooperate; do not add a second Redis at the BFF. Document bearer-forwarding remains required (rate-limit + correct identity), unrelated to cache keys.

**Admin Expo/Web:** No SWR for mutation-driven screens; list pages may hit Nest cache transparently.

**Creator Expo:** Out of v1 SWR wiring unless a shared public catalog screen already exists; API cache still helps.

## Env

| Variable | Default | Meaning |
|----------|---------|---------|
| `REDIS_URL` | unset | Shared cache + tags; else in-process (per-process only) |
| `CACHE_TTL_MULTIPLIER` | `1` | Scales TTLs (float; floor to ≥1 second after scale) |
| `CACHE_DISABLED` | false | Interceptor no-ops; writers’ invalidate is no-op |

Document in `apps/api/.env.example` and a one-line README pointer next to Redis/rate-limit notes.

## Testing

1. **CacheService:** set → get; tag invalidate removes members; disabled skips; multiplier applied to TTL.  
2. **Interceptor:** first GET MISS + store; second HIT; errors not stored; non-annotated BYPASS.  
3. **Invalidation:** publish (or service-level call) clears `catalog:track:{id}`.  
4. **Listener SWR:** soft hit returns prior data and triggers fetcher; hard miss awaits fetcher.  
5. Regression: existing catalog/charts/commissioning tests still pass with `CACHE_DISABLED=true` in test setup if needed.

## Surface coverage

| Surface | Benefit |
|---------|---------|
| **Listener** | Nest HIT + local SWR on home/browse/charts |
| **Client (Web listen)** | Nest HIT; BFF stays thin |
| **Client (creator)** | Nest HIT on public catalog GETs used in pickers; personal routes uncached |
| **Admin** | Nest HIT on charts/catalog used by pickers; Admin lists remain client `no-store` |

## Risks

| Risk | Mitigation |
|------|------------|
| Caching personalized JSON | Only annotate public shared GETs; code review checklist |
| Stale signed URLs | Signing TTL ≫ cache TTL |
| Multi-instance without Redis | Document that prod needs Redis for coherent invalidation |
| Double work with rate limits | Intentional — limits abuse; cache reduces DB/load |
| In-process fallback diverges | Acceptable for local/single-node only |

## Migration / implementation order

1. `CacheService` + module + unit tests  
2. Decorator + interceptor + annotate chart/catalog/commission GETs  
3. Invalidation hooks on write services  
4. Listener `swr.ts` + wire home/browse/charts  
5. Env/README; optional Web public fetch tweak  
6. Spec link from Admin·Client·Listener architecture trust/performance paragraph

## Open follow-ups (later)

- Invalidate `catalog:track:{id}` on TrackVote cast  
- `@SkipRateLimit`-style pairing docs for cache bypass header in Admin “purge” tool  
- React Query if SWR helper grows beyond ~100 LOC of call sites  
- CDN for media once object storage is public-edge friendly

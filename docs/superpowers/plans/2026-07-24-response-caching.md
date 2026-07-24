# Response Caching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Redis-tagged Nest GET response caching with write invalidation, plus a light in-memory SWR helper on Listener home/browse/new catalog fetches.

**Architecture:** New `apps/api/src/cache/` module (`CacheService`, `@CacheResponse`, `CacheInterceptor` as `APP_INTERCEPTOR`). Cache only annotated public GET JSON; expand tag templates like `catalog:track:{id}` from route params. Writers call `invalidateTags`. Listener gets `src/api/swr.ts` and wraps catalog list fetches. Orthogonal to rate limiting (both interceptors may coexist).

**Tech Stack:** NestJS 10, ioredis, Vitest, Expo Listener (no new npm cache libs)

**Specs:** `docs/superpowers/specs/2026-07-24-response-caching-design.md`

## Global Constraints

- Cache **only** public/shared GET JSON listed in the spec inventory
- Cache key never includes `Authorization` or user id
- Media bytes stay out of Redis; signing TTL (default 900s) must remain ≫ max response TTL (60s)
- Votes do **not** invalidate catalog in v1
- No React Query / `swr` package
- Env: `CACHE_TTL_MULTIPLIER` (default `1`), `CACHE_DISABLED`, `REDIS_URL`
- Header: `X-Wave-Cache: HIT | MISS | BYPASS`
- Do **not** commit unless the user explicitly asks (agents: stop after tests green unless SDD commits are authorized)
- Product brand: **Wave** in user-facing copy only if any is added

## Gaps closed in this plan (vs raw spec sketch)

1. **Dynamic tags:** `@CacheResponse` tags may include `{param}` placeholders resolved from `req.params` (e.g. `catalog:track:{id}`, `charts:{slug}`, `commission:{id}`).
2. **HIT short-circuit:** Interceptor returns `of(cachedBody)` without invoking the handler.
3. **Interceptor coexistence:** Register `CacheInterceptor` via `CacheModule`; works alongside `RateLimitInterceptor` when present — rate limit still runs; cache only skips origin work on HIT.
4. **Listener charts route:** `charts.tsx` redirects to `new`; wire SWR on **home**, **browse**, and **new** (catalog list consumers), not a dead charts screen.
5. **Errors:** Never store thrown HttpExceptions / non-2xx; only successful handler return values.
6. **Test isolation:** Prefer unique key prefixes in unit tests + `resetLocalForTests()`; integration tests may set `CACHE_DISABLED=true` if a global interceptor would otherwise pollute.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/cache/cache.service.ts` | get/set/invalidateTags, Redis + Map, multiplier, disabled |
| `apps/api/src/cache/cache.decorator.ts` | `CACHE_RESPONSE` metadata + `@CacheResponse` |
| `apps/api/src/cache/cache.interceptor.ts` | HIT/MISS/BYPASS + header |
| `apps/api/src/cache/cache.keys.ts` | `buildCacheKey(method, path, query)`, `expandTags(tags, params)` |
| `apps/api/src/cache/cache.module.ts` | providers + `APP_INTERCEPTOR` + exports |
| `apps/api/src/app.module.ts` | import `CacheModule` |
| Controllers: charts, catalog, commissioning-public | `@CacheResponse` annotations |
| Services: catalog, catalog-upload, charts, admin-platforms, commissioning, partners | `invalidateTags` hooks |
| `apps/api/test/cache/*.spec.ts` | unit tests |
| `apps/listener/src/api/swr.ts` | memory SWR |
| `apps/listener/__tests__/swr.test.ts` | SWR tests |
| `apps/listener/src/api/listener.ts` | wrap `listCatalogTracks` (and chart helper if used) with SWR |
| `apps/api/.env.example`, root `README.md` | env + one-line pointer |

---

### Task 1: CacheService + key helpers

**Files:**
- Create: `apps/api/src/cache/cache.keys.ts`
- Create: `apps/api/src/cache/cache.service.ts`
- Create: `apps/api/src/cache/cache.module.ts` (service only for now; interceptor in Task 2)
- Create: `apps/api/test/cache/cache.keys.spec.ts`
- Create: `apps/api/test/cache/cache.service.spec.ts`
- Modify: `apps/api/src/app.module.ts` — `imports: [CacheModule, …]`

**Interfaces:**
- Produces:
```typescript
export function buildCacheKey(method: string, path: string, query?: Record<string, unknown>): string;
export function expandTags(tags: string[], params: Record<string, string | undefined>): string[];

export class CacheService {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSec: number, tags: string[]): Promise<void>;
  invalidateTags(tags: string[]): Promise<void>;
  isDisabled(): boolean;
  scaleTtl(ttlSec: number): number; // max(1, floor(ttl * multiplier))
  resetLocalForTests(): void;
}
```

Tag storage (Redis): for each tag `t`, `SADD cache:tag:{t} {key}` and `SET key json EX ttl`. On invalidate: `SMEMBERS` → `DEL` keys + delete tag set. Local fallback: `Map<string, { value, expiresAt }>` + `Map<string, Set<string>>` for tags.

- [ ] **Step 1: Write failing key + service tests**

```typescript
// cache.keys.spec.ts
import { describe, expect, it } from 'vitest';
import { buildCacheKey, expandTags } from '../../src/cache/cache.keys';

describe('cache.keys', () => {
  it('builds stable keys with sorted query', () => {
    expect(buildCacheKey('GET', '/v1/catalog/tracks', { limit: '24', q: 'a' })).toBe(
      buildCacheKey('GET', '/v1/catalog/tracks', { q: 'a', limit: '24' }),
    );
  });

  it('expands {param} tags', () => {
    expect(expandTags(['catalog', 'catalog:track:{id}'], { id: 't1' })).toEqual([
      'catalog',
      'catalog:track:t1',
    ]);
  });
});

// cache.service.spec.ts — set/get, invalidateTags, disabled, multiplier
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cd apps/api && npx vitest run test/cache/`

- [ ] **Step 3: Implement keys + CacheService + CacheModule**

`buildCacheKey`: normalize path (strip query from path arg, strip trailing slash, ensure leading path without double `v1` issues — use path as Express `req.path` which already includes `/v1/...` or not depending on Nest; prefer `req.originalUrl` split: use `req.method`, `req.path` from Nest (global prefix included in path as `/v1/charts/global`), sort `req.query` entries as strings.

`CacheModule`:
```typescript
@Module({
  imports: [ConfigModule],
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** (only if user/SDD authorized)

```bash
git commit -m "feat(api): CacheService with tagged Redis and local fallback"
```

---

### Task 2: @CacheResponse + CacheInterceptor + annotate GETs

**Files:**
- Create: `apps/api/src/cache/cache.decorator.ts`
- Create: `apps/api/src/cache/cache.interceptor.ts`
- Create: `apps/api/test/cache/cache.interceptor.spec.ts`
- Modify: `apps/api/src/cache/cache.module.ts` — register `{ provide: APP_INTERCEPTOR, useClass: CacheInterceptor }`
- Modify: `apps/api/src/charts/charts.controller.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Modify: `apps/api/src/commissioning/commissioning-public.controller.ts`

**Interfaces:**
```typescript
export const CACHE_RESPONSE = 'CACHE_RESPONSE';
export type CacheResponseMetadata = { ttlSec: number; tags: string[] };
export const CacheResponse = (meta: CacheResponseMetadata) => SetMetadata(CACHE_RESPONSE, meta);
```

Exact annotations:

| Handler | ttlSec | tags |
|---------|--------|------|
| `GET charts/:slug` | 30 | `charts`, `charts:{slug}` |
| `GET catalog/tracks` | 30 | `catalog`, `catalog:list` |
| `GET catalog/tracks/:id` | 30 | `catalog`, `catalog:track:{id}` |
| `GET catalog/categories` | 60 | `catalog`, `catalog:categories` |
| `GET catalog/platforms` | 60 | `catalog`, `catalog:platforms` |
| `GET commission/campaigns/active` | 15 | `commission:public` |
| `GET commission/campaigns/:id` | 15 | `commission:public`, `commission:{id}` |

Interceptor algorithm:
1. If not HTTP GET → `next.handle()`
2. If `cache.isDisabled()` → set `X-Wave-Cache: BYPASS`, `next.handle()`
3. Read metadata; if missing → BYPASS, `next.handle()`
4. Build key from method/path/query; `get(key)` → if hit, set `HIT`, return `of(body)`
5. Else `next.handle().pipe(tap(async body => { set header MISS; await set(...) }))` — use `switchMap`/`from` if `set` must complete; do not fail the response if `set` throws (log / swallow)

- [ ] **Step 1: Failing interceptor tests** (MISS then HIT; BYPASS without metadata; disabled)

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement decorator, interceptor, annotations, module APP_INTERCEPTOR**

- [ ] **Step 4: Run `npx vitest run test/cache/` — PASS**

- [ ] **Step 5: Commit** (if authorized)

```bash
git commit -m "feat(api): CacheInterceptor and @CacheResponse on public GETs"
```

---

### Task 3: Write-path invalidation hooks

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts` — after successful `publishTrack`, metadata/characteristics updates that change public DTO
- Modify: `apps/api/src/catalog/catalog-upload.service.ts` — after `confirmArtwork` (and audio confirm if it changes discoverability)
- Modify: `apps/api/src/charts/charts.service.ts` — after `recompute`; freeze/unfreeze via freeze-store callers (admin controller or charts service — whichever mutates freeze then notify). Invalidate `charts`, `charts:{slug}`
- Modify: `apps/api/src/admin/admin-platforms.service.ts` — after create/update/logo
- Modify: `apps/api/src/commissioning/commissioning.service.ts` — after public-visible transitions (create, close, decline, release, void, start-production, and shortlist mutations that change ballot payload)
- Modify: `apps/api/src/partners/partners.service.ts` — after successful ingest that upserts tracks
- Create: `apps/api/test/cache/cache.invalidation.spec.ts` — service-level: mock/real CacheService, call a thin helper or spy that publish path invokes `invalidateTags`

**Interfaces:**
- Inject `CacheService` into each service (import `CacheModule` in CatalogModule, ChartsModule, AdminModule, CommissioningModule, PartnersModule — or make `CacheModule` `@Global()`).

**Prefer:** `@Global()` on `CacheModule` once to avoid import churn (document in module file).

Invalidation calls (exact tag lists from spec):

```typescript
await this.cache.invalidateTags([
  'catalog',
  `catalog:track:${trackId}`,
  'catalog:list',
]);
```

Charts:
```typescript
await this.cache.invalidateTags(['charts', `charts:${slug}`]);
```

Platforms:
```typescript
await this.cache.invalidateTags(['catalog:platforms', 'catalog']);
```

Commission:
```typescript
await this.cache.invalidateTags(['commission:public', `commission:${campaignId}`]);
```

Partner ingest:
```typescript
await this.cache.invalidateTags(['catalog', 'catalog:list']);
```

- [ ] **Step 1: Write invalidation test** — set a key under tag `catalog:list`, call `invalidateTags(['catalog:list'])`, expect get undefined. Separately assert catalog.service publish calls invalidate (spy on CacheService).

- [ ] **Step 2: Run — FAIL until hooks exist**

- [ ] **Step 3: Wire Global CacheModule + hooks**

- [ ] **Step 4: Run cache + a smoke of catalog/charts unit tests**

Run: `cd apps/api && npx vitest run test/cache/ test/catalog/publish-gates.spec.ts test/charts/ 2>&1 | tail -40`

- [ ] **Step 5: Commit** (if authorized)

```bash
git commit -m "feat(api): invalidate response cache tags on catalog/chart writes"
```

---

### Task 4: Listener SWR + wire catalog fetches

**Files:**
- Create: `apps/listener/src/api/swr.ts`
- Create: `apps/listener/__tests__/swr.test.ts`
- Modify: `apps/listener/src/api/listener.ts` — wrap `listCatalogTracks` (and `getGlobalChart` if still called anywhere) with SWR

**Interfaces:**
```typescript
export type SwrOptions = {
  softTtlMs?: number; // default 30_000
  hardTtlMs?: number; // default 120_000
  force?: boolean;
};

export function getOrRevalidate<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: SwrOptions,
): Promise<T>;

export function clearSwrCacheForTests(): void;
```

Behavior:
- If `force` → always await fetcher, update entry
- If entry missing or `now > fetchedAt + hardTtl` → await fetcher
- If `now <= fetchedAt + softTtl` → return cached data (no fetch)
- If soft expired but hard valid → return cached data immediately; if no inflight, start fetcher to update entry in background (`void fetcher().then(...)`)
- Dedupe inflight by key

Wire in `listener.ts`:
```typescript
listCatalogTracks: (query = {}) =>
  getOrRevalidate(
    `catalog:tracks:${stableQuery(query)}`,
    async () => /* existing fetch + withReachableMedia */,
    { softTtlMs: 30_000, hardTtlMs: 120_000 },
  ),
listCategories: () =>
  getOrRevalidate('catalog:categories', () => api(...), {
    softTtlMs: 60_000,
    hardTtlMs: 300_000,
  }),
getGlobalChart: () =>
  getOrRevalidate('charts:global', () => api(...), {
    softTtlMs: 30_000,
    hardTtlMs: 120_000,
  }),
```

Home / new / browse-related / search / album already call these helpers — no screen rewrites required beyond the API wrapper.

- [ ] **Step 1: Failing SWR tests** (soft return, hard await, force, inflight dedupe)

- [ ] **Step 2: Run listener vitest/jest for swr — FAIL**

- [ ] **Step 3: Implement swr + wrap listCatalogTracks**

- [ ] **Step 4: Run listener api/swr tests — PASS**

- [ ] **Step 5: Commit** (if authorized)

```bash
git commit -m "feat(listener): in-memory SWR for catalog list fetches"
```

---

### Task 5: Env docs + README + Web note

**Files:**
- Modify: `apps/api/.env.example` — `CACHE_TTL_MULTIPLIER`, `CACHE_DISABLED`, Redis note for cache tags
- Modify: root `README.md` — one sentence next to Redis/rate-limit blurb linking `docs/superpowers/specs/2026-07-24-response-caching-design.md`
- Modify: `apps/web/src/lib/server-api.ts` — short comment that public catalog/charts may be Nest-cached; keep `cache: 'no-store'` on the BFF fetch **for authenticated creator/admin paths** (no behavior change required if single client — comment only unless there is a separate public fetch helper)

- [ ] **Step 1: Update .env.example + README + comment**

- [ ] **Step 2: Sanity run**

Run: `cd apps/api && npx vitest run test/cache/`

- [ ] **Step 3: Commit** (if authorized)

```bash
git commit -m "docs: document response cache env and design link"
```

---

## Spec coverage checklist

| Spec item | Task |
|-----------|------|
| CacheService Redis + local + tags | 1 |
| @CacheResponse + interceptor HIT/MISS/BYPASS | 2 |
| Annotate charts/catalog/commission GETs | 2 |
| Invalidation map on writes | 3 |
| Listener SWR | 4 |
| Env + README | 5 |
| No media Redis / no personal routes | 2 (annotations only) |
| Dynamic `{param}` tags | 1–2 |
| Coexist with rate limits | 2 (interceptor, not replacing RL) |

## Self-review

- No TBD placeholders.  
- Listener charts redirect gap → SWR on catalog list consumers.  
- Tag templates specified.  
- HIT short-circuit specified.  
- Global CacheModule to simplify DI for writers.

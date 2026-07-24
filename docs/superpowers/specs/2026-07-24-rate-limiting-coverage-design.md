# Rate limiting coverage — Admin · Client · Listener

**Date:** 2026-07-24  
**Status:** Approved for planning (design locked in brainstorming)  
**Surfaces:** Admin (`apps/admin`), Client (`apps/web` creator + `apps/creator`), Listener (`apps/web` listen + `apps/listener`)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Extends:** existing `apps/api/src/trust/rate-limit.guard.ts` (Redis + in-process fallback)

## Goal

Ship a **full coverage matrix** on the Nest API so every `/v1` route is classified and limited consistently. Admin, Client, and Listener do not implement their own counters — they only handle **429 UX**. Abuse-prone writes stay tight; reads stay generous; Admin is capped but usable for the QA harness.

## Non-goals (this slice)

- Admin UI to view/edit limits or reset buckets  
- AbuseIPDB auto-ban / IP reputation as a hard block  
- Per-org or paid-tier quotas  
- Edge/CDN rate limiting  
- Surface-spoofable headers (`X-Wave-Surface`) as a primary key

## Decisions (locked)

| Decision | Choice |
|----------|--------|
| Scope | Full coverage matrix (all routes classified) |
| Keying | Tiered: **global per-identity ceiling** + **per-route (or family) cap** |
| Surface split | Client and Listener share the same user bucket; Admin uses admin-tier keys on `/admin/*` only |
| Local/dev | `RATE_LIMIT_MULTIPLIER` (default `1`; local example `10`) |
| Enforcement | Nest only (extend `RateLimitGuard`) |
| Approach | Global guard + policy defaults + `@RateLimit` / `@SkipRateLimit` overrides |

## Architecture

```text
  Admin / Client / Listener / Partner
              │
              ▼
     Nest guards (auth → rate limit)
              │
              ├─ global ceiling key   (user|partner|ip)
              └─ route/family key     (from policy or @RateLimit)
              │
              ▼
     Redis INCR+EXPIRE  (fallback: in-process Map)
```

1. Register rate limiting as a **global** `APP_GUARD` (runs after auth guards that attach `request.user` / `request.partner` where possible).  
2. Central policy module `rate-limit.policy.ts` maps route family → default metadata.  
3. Handler/class `@RateLimit({...})` **replaces** the family default for that route (does not stack a second route counter).  
4. `@SkipRateLimit()` exempts the route from **both** global and route counters.  
5. Remove redundant `@UseGuards(RateLimitGuard)` on controllers once the global guard is active — **one guard instance per request** to avoid double INCR.

### Identity resolution

Priority for the primary identity string:

1. `request.user.id` → `user:{id}`  
2. `request.partner.id` → `partner:{id}`  
3. Client IP → `ip:{ip}`  
4. `anonymous`

**Dual-key abuse routes** (existing shares behavior): when `includeUserAndIp: true`, evaluate **both** `user:{id}` and `ip:{ip}` against the same limit; either exceeding fails the request.

**Admin:** `/v1/admin/*` uses `admin:{userId}` for the route-family key so ops traffic does not share the Listener `write` bucket. Global ceiling still uses `user:{id}` so a compromised admin token cannot infinitely fan out across all families without hitting global.

**BFF gap (addressed):** Next.js route handlers that proxy to Nest often share one server IP. Policy requirement: BFF calls that act for a user **must** forward the Clerk bearer token so Nest keys by `user:{id}`. Do **not** rely on IP for authenticated Client/Listener traffic. Document this in Web API helper comments. Unauthenticated public BFF proxies (if any) should forward `X-Forwarded-For` only when Nest is configured to trust the local proxy hop (`trust proxy` for loopback / known BFF), or accept that anonymous BFF traffic shares a coarse IP bucket.

## Tier matrix (production defaults)

All numeric limits are multiplied by `RATE_LIMIT_MULTIPLIER` (float ≥ 0; `0` treated as disable via skip — prefer `RATE_LIMIT_DISABLED=true` for tests).

| Tier | When | Limit | Window | Key notes |
|------|------|-------|--------|-----------|
| `global` | Every non-exempt authenticated request | 600 | 60s | `user:` / `partner:` |
| `globalAnon` | Every non-exempt unauthenticated request | 120 | 60s | `ip:` |
| `read` | Safe GETs (catalog, charts list/detail, vote status, admin GETs that are not listed under `adminMut`) | 300 | 60s | identity |
| `write` | Default mutating methods not in `abuse` / `adminMut` | 60 | 60s | identity |
| `abuse` | High-risk writes (see inventory) | per-route (below) | per-route | often user+IP |
| `adminMut` | Admin POST/PATCH/DELETE under `/admin` | 30 | 60s | `admin:{userId}` |
| `adminRead` | Admin GET under `/admin` | 120 | 60s | `admin:{userId}` |
| `exempt` | Health, webhooks (future), raw media byte GET | — | — | skip all |

### Abuse inventory (explicit caps)

Preserve or align existing constants; close gaps that are unlimited today.

| Route family | Limit | Window | Keys | Surfaces |
|--------------|-------|--------|------|----------|
| `POST /playback/events` | 60 | 60s | user | Listener |
| `POST /listener/shares` | 30 | 1h | user + IP | Listener / Client share |
| `POST …/commission…/vote` | 10 | 60s | user | Listener |
| `POST …/commission…/boost` | 10 | 60s | user | Listener |
| `POST /partner/ingest` | 10 | 60s | partner | Partner |
| `POST /listener/tracks/:id/votes` | 20 | 60s | user | Listener (**gap**) |
| `POST /claims` | 10 | 60s | user | Client (**gap**) |
| `POST /listener/saves` · ratings · follows | 60 | 60s | user | Listener (**gap**) |
| Creator direct-upload intent/confirm · artwork | 20 | 60s | user | Client (**gap**) |
| Creator share-card generate | 10 | 60s | user | Client (**gap**) |
| `POST /playback/sessions` | 30 | 60s | user or IP | Listener (**gap**) |

Exact path strings follow controllers under `apps/api/src/**`; policy matches by controller prefix + method, with `@RateLimit` on handlers where numbers differ from family defaults.

### Exempt inventory

| Route | Reason |
|-------|--------|
| `GET /health` (and version/health variants) | Probes must not 429 |
| `GET` media object / signed byte stream used for playback | Avoid stalling audio; URL signing remains the authz control |
| Future Clerk/Stripe webhooks | Signature verify is the control; add `@SkipRateLimit` when introduced |

## Request evaluation algorithm

For each non-exempt request:

1. Resolve identities (primary; optional IP twin).  
2. INCR **global** (or `globalAnon`) key; if over limit → 429.  
3. Resolve route metadata: `@RateLimit` override **else** policy family default.  
4. INCR route key(s); if over limit → 429.  
5. Allow.

If Redis errors, keep today’s behavior: fall back to in-process counters (best-effort, per-process).

## 429 contract

- Status: `429 Too Many Requests`  
- Body: Nest-style `{ "statusCode": 429, "message": "Rate limit exceeded" }`  
- Headers (gap fill):  
  - `Retry-After`: seconds until current window reset (best-effort from TTL)  
  - `X-RateLimit-Limit` / `X-RateLimit-Remaining` / `X-RateLimit-Reset` for the **route** bucket that failed (or global if global failed)

### Client UX (minimal)

| Surface | Behavior |
|---------|----------|
| Listener (Expo) | Toast / inline error on vote, share, play-start; no automatic hammer retry |
| Client (Web/Expo) | Same for claims, upload, share-card |
| Admin | Form feedback / banner on mutation 429; reads show quiet error |

No exponential retry loops in API clients for 429 unless `Retry-After` is honored with a single delayed retry (optional, not required this slice).

## Env

| Variable | Default | Meaning |
|----------|---------|---------|
| `REDIS_URL` | unset | When set, shared counters; else in-process |
| `RATE_LIMIT_MULTIPLIER` | `1` | Scales all limits (local `.env.example`: `10`) |
| `RATE_LIMIT_DISABLED` | unset/false | When `true`, guard no-ops (tests only) |

Document in `apps/api/.env.example` and README trust blurb. Admin harness note: with multiplier `10`, smoke flows should not trip defaults.

## Surface coverage checklist

| Surface | Protected via |
|---------|----------------|
| **Listener** | playback, votes, saves/ratings/follows, shares, commission vote/boost, catalog/charts reads |
| **Client** | claims, creator catalog mutations, uploads, share-cards, shares |
| **Admin** | `adminRead` / `adminMut` on `/admin/*` (freeze/recompute/resolve/platform CRUD) |
| **Partner** | ingest abuse cap |

Admin is **not** a bypass of Listener abuse caps when the same Clerk user also uses Listener — different route keys, shared global ceiling.

## Testing

1. **Unit — policy:** method+path → tier; `@RateLimit` wins; exempt paths skip.  
2. **Unit — guard:** N allowed, N+1 → 429; multiplier applied; `RATE_LIMIT_DISABLED` skips; dual user+IP for shares.  
3. **Unit — headers:** 429 includes `Retry-After` when reset known.  
4. **Regression:** existing specs for shares, partner ingest, commissioning vote/boost, playback events still pass (update expected wiring to global guard / remove duplicate `UseGuards`).  
5. **Gap specs:** track votes + claims return 429 after cap (mock Redis or use local counters + disabled parallel pollution via unique key prefixes in test).

## Migration steps (implementation order)

1. Extract policy + shared increment helper from current guard.  
2. Add global ceiling + family defaults; keep existing `@RateLimit` values as overrides.  
3. Register `APP_GUARD`; strip duplicate `UseGuards(RateLimitGuard)`.  
4. Annotate gap routes (votes, claims, saves, uploads, share-cards, sessions).  
5. Add 429 headers + multiplier/disabled env.  
6. Wire minimal 429 messaging on Listener/Client/Admin only where user-visible mutations already show errors.  
7. Update `.env.example` + short README note; link this spec from the Admin·Client·Listener architecture trust paragraph.

## Risks

| Risk | Mitigation |
|------|------------|
| Double INCR from global + per-route `UseGuards` | Single global guard; delete per-controller RateLimitGuard registration |
| Local QA tripping 429 | Multiplier in api `.env` |
| BFF IP collapse | Bearer-forward requirement; trust proxy only for known hops |
| Media GET limited mid-play | Exempt byte routes |
| In-process counters diverge across API replicas | Redis required for multi-instance prod (already documented as optional locally) |

## Open follow-ups (explicitly later)

- Admin read-only “trust” page showing effective policy (not editable)  
- AbuseIPDB integration with rate-limit signals  
- Per-campaign vote caps beyond global abuse tier

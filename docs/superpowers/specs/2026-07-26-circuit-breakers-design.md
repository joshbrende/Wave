# Circuit breakers — Nest API dependencies

**Date:** 2026-07-26  
**Status:** Approved for planning (recommended defaults locked — proceed)  
**Surfaces:** Nest API (Admin / Client / Listener traffic through one origin)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Depends on:** Redis fail-closed under `REQUIRE_REDIS` (LB); ready/discovery ([`2026-07-26-service-discovery-design.md`](./2026-07-26-service-discovery-design.md))  
**Base branch:** **`feat/service-discovery`** (PR #15)

## Goal

Stop **retry storms** against a sick Redis (and keep a clean extension point for other deps) by adding a small **circuit breaker**:

1. Shared Nest `CircuitBreaker` (closed → open → half-open) with configurable failure threshold, open duration, and half-open trial.  
2. Wrap **Redis** operations in rate-limit and freeze-store (the hottest shared dependency under LB).  
3. When open: if `REQUIRE_REDIS=true` → fail fast **503** (no Map fallback); if unset → existing in-process fallback (same as today on Redis errors).  
4. Surface breaker state on **`GET /v1/discovery`** as `dependencies.redis.circuit: 'closed' | 'open' | 'half_open'` (non-secret).  
5. Day-to-day local without Redis still works (breaker stays closed / unused when no `REDIS_URL`).

## Non-goals (this slice)

- Circuit breakers for Postgres/Prisma (pool + ready probe suffice in v1)  
- Circuit breakers for Clerk JWT verify or Stripe (different fail models; follow-up)  
- Circuit breakers for R2 signed URL calls (follow-up)  
- Adding `opossum` / `cockatiel` unless a tiny in-house class proves insufficient — **prefer in-house** for YAGNI  
- Distributed breaker state across replicas (per-process is OK; Redis outage is shared reality)  
- Client-side breakers in Expo/Next

## Decisions (locked — recommended)

| Decision | Choice |
|----------|--------|
| Scope | **Redis only** (rate-limit + freeze-store) |
| Library | **In-house** `CircuitBreaker` class |
| Defaults | `failureThreshold=5`, `openMs=30_000`, half-open allows **1** trial |
| Open + `REQUIRE_REDIS` | **503** immediately (no local Map) |
| Open + !`REQUIRE_REDIS` | In-process fallback (current behavior) |
| Observability | Discovery field + optional debug log on state change |
| Base | `feat/service-discovery` |

## Approaches considered

1. **In-house Redis breaker (recommended)** — tiny, matches REQUIRE_REDIS semantics, no new dep.  
2. **`opossum` / `cockatiel`** — fine later if we add many remotes; heavier for one dependency.  
3. **Timeouts only** — already partial via ioredis timeouts; does not stop stampede when Redis is up but erroring.

## Architecture

```text
  Request → RateLimitGuard / FreezeStore
                │
                ▼
         CircuitBreaker (redis)
           closed: call Redis
           open: skip Redis → 503 or local fallback
           half_open: one trial
                │
                ▼
              Redis
```

## Gaps closed

| Gap | Resolution |
|-----|------------|
| Fail-closed vs breaker | Breaker **opens on Redis errors**; REQUIRE_REDIS still forbids silent Map when open/error |
| Multi-replica open state | Per-process OK — each replica trips independently; ready already fails when Redis down |
| Health probe vs breaker | Ready still PING Redis directly (or share breaker — prefer **ready bypasses breaker** so probes can recover half-open) |
| Discovery leak | Only enum state, no URLs |
| Rate-limit and freeze separate breakers | **One shared Redis breaker instance** via DI token so both trip together |

## Nest design

### `CircuitBreaker` (`apps/api/src/common/resilience/circuit-breaker.ts`)

```typescript
export type CircuitState = 'closed' | 'open' | 'half_open';

export type CircuitBreakerOptions = {
  name: string;
  failureThreshold: number; // default 5
  openMs: number;           // default 30_000
  now?: () => number;       // test seam
};

export class CircuitBreaker {
  constructor(opts: CircuitBreakerOptions);
  get state(): CircuitState;
  async exec<T>(fn: () => Promise<T>): Promise<T>; // throws CircuitOpenError if open
  // on success in half_open → closed; on failure → open
}
```

`CircuitOpenError` — distinct error; guards map to 503 when REQUIRE_REDIS.

Env overrides (optional):
- `CIRCUIT_REDIS_FAILURE_THRESHOLD` (default 5)
- `CIRCUIT_REDIS_OPEN_MS` (default 30000)

### Wiring

- Provide `REDIS_CIRCUIT` (or `CircuitBreaker` named `'redis'`) in a tiny `ResilienceModule` / from `AppModule`.  
- `RateLimitGuard.increment` Redis path: `await redisCircuit.exec(() => redis.incr...)`.  
- `FreezeStore` Redis paths: same.  
- On `CircuitOpenError`: same branch as today’s Redis catch + REQUIRE_REDIS.

### Discovery

Extend redis dependency object:

```json
"redis": { "configured": true, "status": "ok", "circuit": "closed" }
```

## Testing

1. Unit: threshold opens; open rejects without calling fn; after `openMs` half-open; success closes; failure reopens.  
2. Rate-limit / freeze: with REQUIRE_REDIS, open circuit → 503 without Redis call (mock).  
3. Discovery includes `circuit`.  
4. Ready still works when breaker open (PING bypass).

## Risks

| Risk | Mitigation |
|------|------------|
| Breaker blocks recovery forever | half-open after openMs; ready bypass |
| False opens on one blip | threshold ≥ 5 |
| Divergent replica state | Acceptable; Redis outage is global |

## Implementation order

1. `CircuitBreaker` + unit tests.  
2. Shared Redis breaker DI; wire rate-limit + freeze-store; tests.  
3. Discovery `circuit` field + short runbook note in SERVICE-DISCOVERY or new `CIRCUIT-BREAKERS.md`.

## Open follow-ups

- R2 / Clerk / Stripe breakers.  
- Metrics (open count) when observability lands.

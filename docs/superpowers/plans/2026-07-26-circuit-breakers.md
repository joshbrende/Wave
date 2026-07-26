# Circuit Breakers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an in-house Redis circuit breaker shared by rate-limit and freeze-store, with fail-fast 503 under `REQUIRE_REDIS`, and expose circuit state on `/v1/discovery`.

**Architecture:** Pure `CircuitBreaker` class; Nest provider token for Redis; wrap Redis I/O in `exec()`; ready PING bypasses breaker; discovery reports `circuit` enum.

**Tech Stack:** NestJS, existing ioredis usage, Vitest

**Specs:** `docs/superpowers/specs/2026-07-26-circuit-breakers-design.md`

**Base branch:** `feat/service-discovery` (PR #15)

## Global Constraints

- Redis only in this slice
- In-house breaker (no opossum/cockatiel)
- Defaults: failureThreshold **5**, openMs **30_000**, one half-open trial
- Open + `REQUIRE_REDIS=true` → 503, no Map fallback
- Ready probe does **not** go through the breaker
- No secrets in discovery; Wave brand
- SDD: commit after each green task

## Gaps closed in this plan

1. Shared singleton breaker for rate-limit + freeze.  
2. `CircuitOpenError` mapped like Redis failure under REQUIRE_REDIS.  
3. Test seam `now()` for time travel without real sleeps.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/common/resilience/circuit-breaker.ts` | Class + `CircuitOpenError` |
| `apps/api/test/common/circuit-breaker.spec.ts` | Unit tests |
| `apps/api/src/common/resilience/resilience.module.ts` (or providers in AppModule) | Provide redis breaker |
| `apps/api/src/trust/rate-limit.guard.ts` | Wrap Redis incr |
| `apps/api/src/charts/freeze-store.service.ts` | Wrap Redis ops |
| Tests for guard/freeze open-circuit | Extend existing specs |
| `apps/api/src/health/health.controller.ts` / discovery | Add `circuit` |
| `deploy/lb/CIRCUIT-BREAKERS.md` or section in SERVICE-DISCOVERY | Short note |

---

### Task 1: CircuitBreaker class

**Files:**
- Create: `apps/api/src/common/resilience/circuit-breaker.ts`
- Create: `apps/api/test/common/circuit-breaker.spec.ts`

```typescript
export class CircuitOpenError extends Error {
  constructor(public readonly name: string) {
    super(`Circuit open: ${name}`);
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  // implement state machine per spec; exec() throws CircuitOpenError when open
}
```

Tests:
- After 5 failures, state `open`; `exec` does not invoke fn.
- After `openMs`, next `exec` is half_open trial; success → closed; failure → open.
- Success in closed resets failure count.

- [ ] **Step 1: Failing tests**

- [ ] **Step 2: Implement**

- [ ] **Step 3: PASS + commit** `feat(api): add in-house CircuitBreaker`

---

### Task 2: Wire Redis breaker into rate-limit + freeze-store

**Files:**
- Create provider (e.g. `REDIS_CIRCUIT_BREAKER` token) with env-tuned options
- Modify: `rate-limit.guard.ts`, `freeze-store.service.ts`
- Extend: `rate-limit.guard.spec.ts`, `freeze-store.service.spec.ts`

Behavior:
```typescript
try {
  return await this.redisCircuit.exec(() => this.redis.incr(key));
} catch (e) {
  if (e instanceof CircuitOpenError || /* redis errors */) {
    if (requireRedis) throw new HttpException(..., 503);
    return localFallback...
  }
  throw e;
}
```

Inject the **same** breaker instance into both.

- [ ] **Step 1: Failing tests** for open circuit → 503 when REQUIRE_REDIS

- [ ] **Step 2: Wire DI + wrap calls**

- [ ] **Step 3: PASS + commit** `feat(api): Redis circuit breaker for rate-limit and freeze`

---

### Task 3: Discovery circuit field + docs

**Files:**
- Modify discovery response to include `dependencies.redis.circuit`
- Create: `deploy/lb/CIRCUIT-BREAKERS.md` (short) + link from SERVICE-DISCOVERY or README
- Test discovery includes circuit enum

Inject breaker into health controller or pass via HealthService.

- [ ] **Step 1: Discovery + test**

- [ ] **Step 2: Docs**

- [ ] **Step 3: Commit** `feat(api): expose Redis circuit state on /v1/discovery`

---

## Spec coverage checklist

| Spec | Task |
|------|------|
| CircuitBreaker class | 1 |
| Redis wrap rate-limit + freeze | 2 |
| REQUIRE_REDIS 503 when open | 2 |
| Discovery circuit | 3 |
| Ready bypass | 2–3 (document + do not wrap ready PING) |

## Self-review notes

- Do not wrap `HealthService.pingRedis`.  
- Prefer one shared provider over two breakers.

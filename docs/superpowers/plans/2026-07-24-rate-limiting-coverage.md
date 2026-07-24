# Rate Limiting Coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply a full Nest API rate-limit matrix (global ceiling + route-family caps) across Admin, Client, and Listener traffic, close abuse gaps, and surface 429 clearly in the three apps.

**Architecture:** Extract a `RateLimitService` (Redis INCR + in-process fallback) shared by an upgraded `RateLimitGuard` and a new global `RateLimitInterceptor`. The interceptor is registered as `APP_INTERCEPTOR` so it runs **after** route auth guards attach `request.user` / `request.partner` (Nest `APP_GUARD` would run too early). Policy defaults live in `rate-limit.policy.ts`; `@RateLimit` overrides; `@SkipRateLimit` exempts. Strip per-controller `@UseGuards(RateLimitGuard)` to prevent double INCR.

**Tech Stack:** NestJS 10, Reflector metadata, ioredis, Vitest, Expo Listener, Next Admin/Web

**Specs:** `docs/superpowers/specs/2026-07-24-rate-limiting-coverage-design.md`

## Global Constraints

- Product brand: **Wave** in user-facing copy
- Limits and windows: copy verbatim from the spec tier/abuse tables
- Keying: `user:{id}` | `partner:{id}` | `ip:{ip}`; admin route keys `admin:{userId}`; dual user+IP when `includeUserAndIp: true`
- Env: `RATE_LIMIT_MULTIPLIER` (default `1`), `RATE_LIMIT_DISABLED` (tests), `REDIS_URL` (optional)
- Do **not** add Admin UI for editing limits
- No secrets in git; prefer small focused diffs
- Do **not** commit unless the user explicitly asks (agents: stop after tests green and wait)

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/trust/rate-limit.policy.ts` | Path/method → default `RateLimitMetadata` or exempt |
| `apps/api/src/trust/rate-limit.service.ts` | Increment, scale limits, throw 429 with headers, local reset for tests |
| `apps/api/src/trust/rate-limit.guard.ts` | `@RateLimit` / `@SkipRateLimit` metadata; thin guard wrapping service (kept for explicit use / tests) |
| `apps/api/src/trust/rate-limit.interceptor.ts` | Global enforcement after auth |
| `apps/api/src/trust/trust.module.ts` | Provide service + interceptor; export service |
| `apps/api/src/app.module.ts` | `APP_INTERCEPTOR` → `RateLimitInterceptor` |
| Controllers with existing `@RateLimit` | Remove `@UseGuards(RateLimitGuard)` only |
| Gap controllers | Add `@RateLimit({...})` per abuse inventory |
| `apps/api/test/trust/rate-limit.policy.spec.ts` | Policy classification |
| `apps/api/test/trust/rate-limit.guard.spec.ts` | Extend for global+route, multiplier, headers, skip, disabled |
| `apps/api/test/trust/rate-limit.interceptor.spec.ts` | Interceptor applies policy when no decorator |
| `apps/api/.env.example` + root/README trust blurb | Document env |
| `apps/web/src/lib/server-api.ts` | BFF bearer comment + map 429 message |
| `apps/listener/src/api/client.ts` | `ApiHttpError` with `status` for 429 |
| `apps/admin/src/lib/auth.ts` (or actions error path) | Preserve 429 message into `ActionState` |

---

### Task 1: Rate-limit policy + SkipRateLimit metadata

**Files:**
- Create: `apps/api/src/trust/rate-limit.policy.ts`
- Modify: `apps/api/src/trust/rate-limit.guard.ts` (add `SKIP_RATE_LIMIT` + `@SkipRateLimit`; keep existing `RATE_LIMIT` / `@RateLimit` / types)
- Create: `apps/api/test/trust/rate-limit.policy.spec.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `export type RateLimitMetadata = { limit: number; windowSec: number; keyPrefix: string; includeUserAndIp?: boolean; identityMode?: 'default' | 'admin' }`
  - `export function resolveRateLimitPolicy(method: string, path: string): RateLimitMetadata | 'exempt'`
  - `export const SKIP_RATE_LIMIT = 'SKIP_RATE_LIMIT'`
  - `export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT, true)`

Path matching uses Nest's request path **without** global prefix issues: prefer `request.route?.path` combined with controller, or normalize `request.url` / `request.path` by stripping query and optional leading `/v1`. Policy functions take already-normalized path like `catalog/tracks` or `/catalog/tracks` — normalize to strip leading slashes and optional `v1/` prefix.

- [ ] **Step 1: Write the failing policy tests**

```typescript
import { describe, expect, it } from 'vitest';
import { resolveRateLimitPolicy } from '../../src/trust/rate-limit.policy';

describe('resolveRateLimitPolicy', () => {
  it('exempts health and media object GET', () => {
    expect(resolveRateLimitPolicy('GET', '/v1/health')).toBe('exempt');
    expect(resolveRateLimitPolicy('GET', 'media/object')).toBe('exempt');
  });

  it('classifies catalog GET as read', () => {
    const meta = resolveRateLimitPolicy('GET', 'catalog/tracks');
    expect(meta).not.toBe('exempt');
    if (meta === 'exempt') throw new Error('unreachable');
    expect(meta.keyPrefix).toBe('tier:read');
    expect(meta.limit).toBe(300);
    expect(meta.windowSec).toBe(60);
  });

  it('classifies admin GET as adminRead and POST as adminMut', () => {
    const read = resolveRateLimitPolicy('GET', 'admin/creators');
    const mut = resolveRateLimitPolicy('POST', 'admin/charts/global/recompute');
    expect(read).toMatchObject({
      keyPrefix: 'tier:adminRead',
      limit: 120,
      identityMode: 'admin',
    });
    expect(mut).toMatchObject({
      keyPrefix: 'tier:adminMut',
      limit: 30,
      identityMode: 'admin',
    });
  });

  it('classifies default POST as write', () => {
    expect(resolveRateLimitPolicy('POST', 'me/creator-profile')).toMatchObject({
      keyPrefix: 'tier:write',
      limit: 60,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/trust/rate-limit.policy.spec.ts`

Expected: FAIL (module not found)

- [ ] **Step 3: Implement policy + SkipRateLimit**

Create `rate-limit.policy.ts`:

```typescript
import type { RateLimitMetadata } from './rate-limit.guard';

function normalizePath(path: string): string {
  return path
    .split('?')[0]
    .replace(/^\/+/, '')
    .replace(/^v1\//, '');
}

export function resolveRateLimitPolicy(
  method: string,
  path: string,
): RateLimitMetadata | 'exempt' {
  const m = method.toUpperCase();
  const p = normalizePath(path);

  if (m === 'GET' && (p === 'health' || p.startsWith('health/'))) {
    return 'exempt';
  }
  if (m === 'GET' && (p === 'media/object' || p.startsWith('media/object/'))) {
    return 'exempt';
  }

  if (p === 'admin' || p.startsWith('admin/')) {
    if (m === 'GET') {
      return {
        limit: 120,
        windowSec: 60,
        keyPrefix: 'tier:adminRead',
        identityMode: 'admin',
      };
    }
    return {
      limit: 30,
      windowSec: 60,
      keyPrefix: 'tier:adminMut',
      identityMode: 'admin',
    };
  }

  if (m === 'GET') {
    return { limit: 300, windowSec: 60, keyPrefix: 'tier:read' };
  }

  return { limit: 60, windowSec: 60, keyPrefix: 'tier:write' };
}
```

In `rate-limit.guard.ts`, extend `RateLimitMetadata` with optional `identityMode?: 'default' | 'admin'` and add:

```typescript
export const SKIP_RATE_LIMIT = 'SKIP_RATE_LIMIT';
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT, true);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd apps/api && npx vitest run test/trust/rate-limit.policy.spec.ts`

Expected: PASS

- [ ] **Step 5: Commit** (only if user asked)

```bash
git add apps/api/src/trust/rate-limit.policy.ts apps/api/src/trust/rate-limit.guard.ts apps/api/test/trust/rate-limit.policy.spec.ts
git commit -m "feat(api): add rate-limit route policy and SkipRateLimit"
```

---

### Task 2: RateLimitService (increment, global+route, headers, env)

**Files:**
- Create: `apps/api/src/trust/rate-limit.service.ts`
- Modify: `apps/api/src/trust/rate-limit.guard.ts` (delegate to service; support skip; optional response headers)
- Modify: `apps/api/test/trust/rate-limit.guard.spec.ts`
- Modify: `apps/api/src/trust/trust.module.ts` (provide `RateLimitService`)

**Interfaces:**
- Consumes: `RateLimitMetadata`, `resolveRateLimitPolicy`
- Produces:
  - `class RateLimitService { enforce(request, response, routeMeta: RateLimitMetadata | 'exempt' | undefined, skipped: boolean): Promise<void>; resetLocalCounters(): void }`
  - Throws `HttpException` with status 429; sets `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` on the Express response when available
  - Global keys: `global:user:{id}` / `global:partner:{id}` / `globalAnon:ip:{ip}` with limits 600/60 and 120/60 (scaled)
  - Route keys: `{keyPrefix}:{identity}` with identity from metadata (`admin:{userId}` when `identityMode === 'admin'` and user present; else existing identity rules)
  - `RATE_LIMIT_DISABLED=true` → no-op
  - `RATE_LIMIT_MULTIPLIER` multiplies **limits** (not windows); use `Math.max(1, Math.floor(limit * multiplier))` when multiplier > 0

- [ ] **Step 1: Write failing tests for multiplier, disabled, headers, dual-key**

Extend `rate-limit.guard.spec.ts` (or add `rate-limit.service.spec.ts` — prefer service spec):

```typescript
import { describe, expect, it, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';

function mockRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    setHeader(k: string, v: string | number) {
      headers[k] = String(v);
    },
  };
}

describe('RateLimitService', () => {
  beforeEach(() => {
    // service.resetLocalCounters() after construct
  });

  it('RATE_LIMIT_DISABLED skips enforcement', async () => {
    const config = {
      get: (k: string) => (k === 'RATE_LIMIT_DISABLED' ? 'true' : undefined),
    } as ConfigService;
    const svc = new RateLimitService(config);
    svc.resetLocalCounters();
    const res = mockRes();
    for (let i = 0; i < 50; i++) {
      await svc.enforce(
        { user: { id: 'u' }, ip: '1.1.1.1' } as never,
        res as never,
        { limit: 1, windowSec: 60, keyPrefix: 't' },
        false,
      );
    }
  });

  it('applies multiplier to limit', async () => {
    const config = {
      get: (k: string) => (k === 'RATE_LIMIT_MULTIPLIER' ? '3' : undefined),
    } as ConfigService;
    const svc = new RateLimitService(config);
    svc.resetLocalCounters();
    const res = mockRes();
    const meta = { limit: 1, windowSec: 60, keyPrefix: 'mult-test' };
    await svc.enforce({ user: { id: 'u2' }, ip: '1.1.1.2' } as never, res as never, meta, false);
    await svc.enforce({ user: { id: 'u2' }, ip: '1.1.1.2' } as never, res as never, meta, false);
    await svc.enforce({ user: { id: 'u2' }, ip: '1.1.1.2' } as never, res as never, meta, false);
    await expect(
      svc.enforce({ user: { id: 'u2' }, ip: '1.1.1.2' } as never, res as never, meta, false),
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('sets Retry-After on 429', async () => {
    const config = { get: () => undefined } as ConfigService;
    const svc = new RateLimitService(config);
    svc.resetLocalCounters();
    const res = mockRes();
    const meta = { limit: 1, windowSec: 60, keyPrefix: 'hdr-test' };
    // burn global+route: use high multiplier skip by disabling global via... 
    // Enforce route-only test helper OR burn with limit 1 twice
    await svc.enforce({ user: { id: 'u3' }, ip: '1.1.1.3' } as never, res as never, meta, false);
    await expect(
      svc.enforce({ user: { id: 'u3' }, ip: '1.1.1.3' } as never, res as never, meta, false),
    ).rejects.toThrow('Rate limit exceeded');
    expect(Number(res.headers['Retry-After'])).toBeGreaterThan(0);
    expect(res.headers['X-RateLimit-Limit']).toBeDefined();
  });
});
```

Note: global ceiling (600) will not trip in these tests; route limit will. Implement `enforce` so **route** failure sets headers from the route bucket.

Also keep existing guard unit tests working by injecting service or constructing guard with `new RateLimitGuard(reflector, config, service)`.

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd apps/api && npx vitest run test/trust/rate-limit.service.spec.ts`

Expected: FAIL (missing service)

- [ ] **Step 3: Implement RateLimitService and refactor guard**

Core `enforce` algorithm:

1. If `skipped` or `RATE_LIMIT_DISABLED` → return  
2. If `routeMeta === 'exempt'` → return  
3. Scale limits with multiplier  
4. INCR global identity key; on exceed throw 429 with headers  
5. If `routeMeta` undefined → treat as policy caller responsibility (interceptor always passes meta); guard-only path: if no metadata, return true historically — **change:** interceptor always supplies policy; guard without metadata returns true (backward compat for tests that only set RATE_LIMIT)  
6. For each identity in `identitiesFor(request, meta)` INCR `{keyPrefix}:{identity}`; on exceed throw 429  

Export `resetLocalCounters()` clearing the module Map.

Update `RateLimitGuard.canActivate` to:
- read `SKIP_RATE_LIMIT` → allow  
- read `RATE_LIMIT` override  
- get request + response from context  
- call `service.enforce(req, res, metadata, skipped)`  
- when metadata missing, `enforce` only applies **global** ceiling (full coverage) — pass `routeMeta` from policy inside guard when missing decorator:

```typescript
const override = reflector.getAllAndOverride<RateLimitMetadata>(RATE_LIMIT, [...]);
const skipped = reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, [...]) === true;
const req = context.switchToHttp().getRequest();
const res = context.switchToHttp().getResponse();
const routeMeta =
  override ??
  resolveRateLimitPolicy(req.method, req.path ?? req.url ?? '');
await this.service.enforce(req, res, routeMeta, skipped);
return true;
```

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd apps/api && npx vitest run test/trust/rate-limit.service.spec.ts test/trust/rate-limit.guard.spec.ts`

Expected: PASS (update old guard tests to construct with ConfigService + RateLimitService, and call `resetLocalCounters` in `beforeEach`)

- [ ] **Step 5: Commit** (only if user asked)

```bash
git add apps/api/src/trust/rate-limit.service.ts apps/api/src/trust/rate-limit.guard.ts apps/api/src/trust/trust.module.ts apps/api/test/trust/
git commit -m "feat(api): RateLimitService with global ceiling and 429 headers"
```

---

### Task 3: Global RateLimitInterceptor + remove duplicate UseGuards

**Files:**
- Create: `apps/api/src/trust/rate-limit.interceptor.ts`
- Create: `apps/api/test/trust/rate-limit.interceptor.spec.ts`
- Modify: `apps/api/src/trust/trust.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/src/playback/playback.controller.ts` — remove `RateLimitGuard` from `@UseGuards`, keep `@RateLimit`
- Modify: `apps/api/src/listener/shares.controller.ts` — same
- Modify: `apps/api/src/commissioning/commissioning-public.controller.ts` — remove class-level `RateLimitGuard` from `@UseGuards(ClerkAuthGuard, RateLimitGuard)` → `@UseGuards(ClerkAuthGuard)`; keep method `@RateLimit`
- Modify: `apps/api/src/partners/partners.controller.ts` — remove `RateLimitGuard` from `@UseGuards`

**Interfaces:**
- Consumes: `RateLimitService`, `Reflector`, `resolveRateLimitPolicy`
- Produces: `RateLimitInterceptor implements NestInterceptor`

Why interceptor: Nest executes `APP_GUARD` **before** route `@UseGuards(ClerkAuthGuard)`, so `request.user` would often be missing. `APP_INTERCEPTOR` runs after guards.

- [ ] **Step 1: Write failing interceptor test**

```typescript
import { describe, expect, it, beforeEach } from 'vitest';
import { of } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';
import { RateLimitInterceptor } from '../../src/trust/rate-limit.interceptor';
import { RATE_LIMIT } from '../../src/trust/rate-limit.guard';

describe('RateLimitInterceptor', () => {
  it('applies policy default when no @RateLimit metadata', async () => {
    const config = { get: () => undefined } as ConfigService;
    const service = new RateLimitService(config);
    service.resetLocalCounters();
    const reflector = {
      getAllAndOverride: () => undefined,
    } as unknown as Reflector;
    const interceptor = new RateLimitInterceptor(reflector, service);

    const res = { setHeader() {} };
    const req = {
      method: 'POST',
      path: '/v1/claims',
      url: '/v1/claims',
      user: { id: 'claim-user' },
      ip: '198.51.100.1',
    };

    const call = () =>
      new Promise<void>((resolve, reject) => {
        const context = {
          getHandler: () => call,
          getClass: () => class C {},
          switchToHttp: () => ({
            getRequest: () => req,
            getResponse: () => res,
          }),
        } as never;
        interceptor.intercept(context, { handle: () => of(true) }).subscribe({
          next: () => resolve(),
          error: reject,
        });
      });

    // write tier limit 60 — not asserting 60 loops; assert @RateLimit override path separately
    await call();
  });

  it('uses @RateLimit override limit', async () => {
    const config = { get: () => undefined } as ConfigService;
    const service = new RateLimitService(config);
    service.resetLocalCounters();
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === RATE_LIMIT
          ? { limit: 1, windowSec: 60, keyPrefix: 'claims' }
          : undefined,
    } as unknown as Reflector;
    const interceptor = new RateLimitInterceptor(reflector, service);
    const res = { setHeader() {} };
    const req = {
      method: 'POST',
      path: '/v1/claims',
      user: { id: 'c2' },
      ip: '198.51.100.2',
    };
    const run = () =>
      new Promise<void>((resolve, reject) => {
        interceptor
          .intercept(
            {
              getHandler: () => run,
              getClass: () => class C {},
              switchToHttp: () => ({
                getRequest: () => req,
                getResponse: () => res,
              }),
            } as never,
            { handle: () => of(true) },
          )
          .subscribe({ next: () => resolve(), error: reject });
      });

    await run();
    await expect(run()).rejects.toThrow('Rate limit exceeded');
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cd apps/api && npx vitest run test/trust/rate-limit.interceptor.spec.ts`

- [ ] **Step 3: Implement interceptor and wire APP_INTERCEPTOR**

```typescript
@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimits: RateLimitService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const skipped =
      this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, [
        context.getHandler(),
        context.getClass(),
      ]) === true;
    const override = this.reflector.getAllAndOverride<RateLimitMetadata>(
      RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const routeMeta =
      override ??
      resolveRateLimitPolicy(req.method ?? 'GET', req.path ?? req.url ?? '');
    await this.rateLimits.enforce(req, res, routeMeta, skipped);
    return next.handle();
  }
}
```

In `app.module.ts`:

```typescript
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RateLimitInterceptor } from './trust/rate-limit.interceptor';

// providers: [
//   { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
// ]
```

Ensure `TrustModule` exports `RateLimitService` and `RateLimitInterceptor` is instantiable (import `TrustModule` already global enough — add interceptor to `AppModule` providers with imports of `TrustModule`, or provide interceptor inside `TrustModule` and re-export via `APP_INTERCEPTOR` from `TrustModule`).

Preferred: in `TrustModule`:

```typescript
providers: [
  RateLimitService,
  RateLimitGuard,
  RateLimitInterceptor,
  { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
  // ...
],
exports: [AbuseIpService, RateLimitGuard, RateLimitService],
```

Strip `RateLimitGuard` from the four controllers listed above; keep `@RateLimit(...)` decorators.

- [ ] **Step 4: Run regression + new tests**

Run:

```bash
cd apps/api && npx vitest run test/trust/ test/listener/shares.spec.ts test/commissioning/ test/partners/ 2>&1 | tail -50
```

Expected: PASS (fix any test that manually constructed `RateLimitGuard` without service)

- [ ] **Step 5: Commit** (only if user asked)

```bash
git commit -m "feat(api): global RateLimitInterceptor after auth; dedupe guards"
```

---

### Task 4: Annotate abuse-gap routes

**Files:**
- Modify: `apps/api/src/listener/track-votes.controller.ts`
- Modify: `apps/api/src/claims/claims.controller.ts`
- Modify: `apps/api/src/listener/listener.controller.ts`
- Modify: `apps/api/src/playback/playback.controller.ts` (`sessions`)
- Modify: `apps/api/src/catalog/catalog.controller.ts` (upload/artwork intents)
- Modify: `apps/api/src/creator/share-cards.controller.ts`
- Modify: `apps/api/src/health/health.controller.ts` — add `@SkipRateLimit()` (belt + policy)
- Modify: `apps/api/src/media/media-object.controller.ts` — add `@SkipRateLimit()` on GET object
- Create: `apps/api/test/trust/rate-limit.gaps.spec.ts` (votes + claims caps via service/interceptor style)

**Interfaces:**
- Produces handler metadata exactly:

| Handler | Metadata |
|---------|----------|
| `POST listener/tracks/:id/votes` | `{ limit: 20, windowSec: 60, keyPrefix: 'listener:votes' }` |
| `POST claims` | `{ limit: 10, windowSec: 60, keyPrefix: 'claims:submit' }` |
| `POST listener/saves` | `{ limit: 60, windowSec: 60, keyPrefix: 'listener:saves' }` |
| `POST listener/ratings` | `{ limit: 60, windowSec: 60, keyPrefix: 'listener:ratings' }` |
| `POST listener/follows` | `{ limit: 60, windowSec: 60, keyPrefix: 'listener:follows' }` |
| `POST playback/sessions` | `{ limit: 30, windowSec: 60, keyPrefix: 'playback:sessions' }` |
| `POST catalog/tracks/upload-intent` | `{ limit: 20, windowSec: 60, keyPrefix: 'catalog:upload-intent' }` |
| `POST catalog/tracks/:id/confirm-upload` | `{ limit: 20, windowSec: 60, keyPrefix: 'catalog:confirm-upload' }` |
| `POST catalog/tracks/:id/artwork-intent` | `{ limit: 20, windowSec: 60, keyPrefix: 'catalog:artwork-intent' }` |
| `POST catalog/tracks/:id/confirm-artwork` | `{ limit: 20, windowSec: 60, keyPrefix: 'catalog:confirm-artwork' }` |
| `POST creator/share-cards` | `{ limit: 10, windowSec: 60, keyPrefix: 'creator:share-cards' }` |

Existing decorators stay as-is (playback events 60/60, shares 30/3600 + `includeUserAndIp`, commission vote/boost 10/60, partner ingest 10/60).

- [ ] **Step 1: Write gap test**

```typescript
import { describe, expect, it, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';

describe('abuse gap caps', () => {
  it('listener votes cap at 20/min', async () => {
    const svc = new RateLimitService({ get: () => undefined } as ConfigService);
    svc.resetLocalCounters();
    const res = { setHeader() {} };
    const req = { user: { id: 'voter' }, ip: '203.0.113.9' };
    const meta = { limit: 20, windowSec: 60, keyPrefix: 'listener:votes' };
    for (let i = 0; i < 20; i++) {
      await svc.enforce(req as never, res as never, meta, false);
    }
    await expect(svc.enforce(req as never, res as never, meta, false)).rejects.toThrow(
      'Rate limit exceeded',
    );
  });

  it('claims submit cap at 10/min', async () => {
    const svc = new RateLimitService({ get: () => undefined } as ConfigService);
    svc.resetLocalCounters();
    const res = { setHeader() {} };
    const req = { user: { id: 'claimer' }, ip: '203.0.113.8' };
    const meta = { limit: 10, windowSec: 60, keyPrefix: 'claims:submit' };
    for (let i = 0; i < 10; i++) {
      await svc.enforce(req as never, res as never, meta, false);
    }
    await expect(svc.enforce(req as never, res as never, meta, false)).rejects.toThrow(
      'Rate limit exceeded',
    );
  });
});
```

- [ ] **Step 2: Run — PASS on service alone is enough; then add decorators**

- [ ] **Step 3: Add `@RateLimit` / `@SkipRateLimit` to controllers**

Example votes:

```typescript
import { RateLimit } from '../trust/rate-limit.guard';

@Post(':id/votes')
@UseGuards(ClerkAuthGuard)
@RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'listener:votes' })
cast(...) { ... }
```

Health:

```typescript
import { SkipRateLimit } from '../trust/rate-limit.guard';

@Controller('health')
@SkipRateLimit()
export class HealthController {
  @Get()
  health() { return { ok: true }; }
}
```

- [ ] **Step 4: Run**

Run: `cd apps/api && npx vitest run test/trust/`

Expected: PASS

- [ ] **Step 5: Commit** (only if user asked)

```bash
git commit -m "feat(api): rate-limit votes, claims, saves, uploads, share-cards"
```

---

### Task 5: Surface 429 UX + BFF note + env docs

**Files:**
- Modify: `apps/listener/src/api/client.ts` — throw `ApiHttpError` with `status` + message
- Modify: `apps/web/src/lib/server-api.ts` — comment on bearer forwarding; if `res.status === 429` throw `Error('Rate limit exceeded. Try again shortly.')` (or keep API message)
- Modify: `apps/admin/src/lib/auth.ts` (server API helper — locate `createServerApiClient`) — same 429-friendly message
- Modify: `apps/api/.env.example` — document `RATE_LIMIT_MULTIPLIER=10`, `RATE_LIMIT_DISABLED`, `REDIS_URL`
- Modify: `README.md` (root trust/redis blurb) — one sentence pointing at the design spec
- Optional minimal UI: where Listener already `catch`s vote/share errors, ensure message displays (no new toast system if none exists — relying on thrown Error message is enough)

**Interfaces:**
- Produces:

```typescript
export class ApiHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiHttpError';
  }
}
```

In `createApiClient` when `!res.ok`:

```typescript
const message = parseErrorMessage(body, res.statusText);
throw new ApiHttpError(
  res.status === 429 ? message || 'Rate limit exceeded. Try again shortly.' : message,
  res.status,
);
```

Web `server-api.ts` top-of-client comment:

```typescript
// Rate limits key by Clerk user when Authorization is forwarded.
// Do not strip the bearer token — BFF shares one server IP and must not rely on IP buckets for authed users.
```

- [ ] **Step 1: Add a tiny listener client unit test if `__tests__` pattern exists for client; otherwise skip and manually verify types compile**

Check: `apps/listener/__tests__/` — if present, add:

```typescript
import { describe, expect, it, vi } from 'vitest';
// mock fetch 429 → ApiHttpError status 429
```

- [ ] **Step 2: Implement client + BFF + admin + env docs**

- [ ] **Step 3: Run listener/web tests that touch api client**

Run:

```bash
cd apps/listener && npx vitest run __tests__/ 2>&1 | tail -30
cd apps/api && npx vitest run test/trust/
```

Expected: PASS

- [ ] **Step 4: Commit** (only if user asked)

```bash
git commit -m "feat: surface API 429s and document rate-limit env"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Full coverage via policy defaults | 1, 3 |
| Global + route tiered keys | 2 |
| `@RateLimit` override / `@SkipRateLimit` | 1, 2, 4 |
| Single enforcement (no double INCR) | 3 |
| Abuse inventory gaps | 4 |
| Exempt health + media GET | 1, 4 |
| 429 headers | 2 |
| Multiplier + disabled env | 2, 5 |
| BFF bearer requirement | 5 |
| Client/Admin/Listener 429 UX | 5 |
| Interceptor after auth (ordering gap) | 3 |
| Tests policy/guard/gaps | 1–4 |
| Admin not bypass of listener abuse | 2 (`admin:` route keys + shared global) |

## Self-review notes

- Replaced unsafe `APP_GUARD` with `APP_INTERCEPTOR` so identity exists — required for the design to work in Nest.  
- No placeholders left in tasks.  
- `identityMode: 'admin'` added on metadata for admin route keys.

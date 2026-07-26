# Service Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Document Wave’s dependency catalog and add Nest `ServiceEndpoints` + public `GET /v1/discovery` (non-secret status) without Consul or client-side discovery.

**Architecture:** Pure env snapshot helper; health controller (or discovery controller) combines snapshot with existing ready checks for postgres/redis; docs under `deploy/lb/SERVICE-DISCOVERY.md`.

**Tech Stack:** NestJS, existing HealthService, Vitest

**Specs:** `docs/superpowers/specs/2026-07-26-service-discovery-design.md`

**Base branch:** `feat/ci-cd` (PR #14)

## Global Constraints

- No Consul/Eureka/mesh
- Discovery response **never** includes connection strings or credentials
- `/v1/discovery` is informational (**200**); `/v1/ready` keeps 503 semantics
- Do not change Admin/Web/Expo URL env contract (still one public API)
- Wave brand; no secrets in git
- SDD: commit after each green task

## Gaps closed in this plan

1. Reuse `HealthService.checkReady()` for postgres/redis status — do not fork ping logic.  
2. Assert discovery JSON does not contain `postgresql://` or password fragments in tests.  
3. Skip rate-limit exemption only if RateLimitInterceptor/Skip decorator exists on this branch; otherwise note follow-up.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/common/discovery/service-endpoints.ts` | `snapshotServiceEndpoints` |
| `apps/api/test/common/service-endpoints.spec.ts` | Unit tests |
| `apps/api/src/health/health.controller.ts` (or new discovery controller) | `GET discovery` |
| `apps/api/test/health/discovery.spec.ts` | HTTP/unit tests |
| `deploy/lb/SERVICE-DISCOVERY.md` | Catalog + profiles |
| `deploy/lb/README.md`, `README.md` | Pointers |

---

### Task 1: ServiceEndpoints helper

**Files:**
- Create: `apps/api/src/common/discovery/service-endpoints.ts`
- Create: `apps/api/test/common/service-endpoints.spec.ts`

```typescript
export type ServiceEndpointSnapshot = {
  postgres: { configured: boolean };
  redis: { configured: boolean };
  publicApi: { configured: boolean };
  mediaCdn: { configured: boolean };
};

function present(raw: string | undefined): boolean {
  return Boolean(raw?.trim());
}

export function snapshotServiceEndpoints(
  env: NodeJS.ProcessEnv = process.env,
): ServiceEndpointSnapshot {
  return {
    postgres: { configured: present(env.DATABASE_URL) },
    redis: { configured: present(env.REDIS_URL) },
    publicApi: { configured: present(env.API_PUBLIC_URL) },
    mediaCdn: { configured: present(env.MEDIA_CDN_BASE_URL) },
  };
}
```

- [ ] **Step 1: Failing tests** (empty vs set)

- [ ] **Step 2: Implement**

- [ ] **Step 3: PASS + commit** `feat(api): service endpoint env snapshot helper`

---

### Task 2: GET /v1/discovery

**Files:**
- Modify: `apps/api/src/health/health.controller.ts` (preferred — keep probes together)
- Modify: `apps/api/src/health/health.service.ts` if a thin `getDiscovery()` helps
- Create: `apps/api/test/health/discovery.spec.ts`

**Behavior:**
```typescript
@Get('discovery')
async discovery() {
  const snap = snapshotServiceEndpoints();
  const ready = await this.health.checkReady();
  return {
    service: 'wavelength-api',
    dependencies: {
      postgres: {
        configured: snap.postgres.configured,
        status: ready.checks.postgres,
      },
      redis: {
        configured: snap.redis.configured,
        status: ready.checks.redis,
      },
      publicApi: { configured: snap.publicApi.configured },
      mediaCdn: { configured: snap.mediaCdn.configured },
    },
  };
}
```

Always HTTP 200. Tests: mock HealthService; with `DATABASE_URL=postgresql://user:s3cret@host/db` ensure response JSON stringified does **not** include `s3cret` or `postgresql://`.

If `@SkipRateLimit` exists on health routes, apply to discovery too.

- [ ] **Step 1: Failing discovery.spec.ts**

- [ ] **Step 2: Implement endpoint**

- [ ] **Step 3: PASS + commit** `feat(api): add GET /v1/discovery dependency summary`

---

### Task 3: SERVICE-DISCOVERY docs

**Files:**
- Create: `deploy/lb/SERVICE-DISCOVERY.md`
- Modify: `deploy/lb/README.md`, root `README.md`

Include Compose catalog table, local vs LB profiles, `/v1/discovery` vs `/v1/ready`, Fly note, link from README.

- [ ] **Step 1: Write docs**

- [ ] **Step 2: Commit** `docs(deploy): service discovery catalog and /v1/discovery`

---

## Spec coverage checklist

| Spec | Task |
|------|------|
| ServiceEndpoints | 1 |
| GET /v1/discovery | 2 |
| No credential leak | 2 |
| Catalog docs | 3 |

## Self-review notes

- Optional `profile` field can be omitted in v1 if heuristic is unclear.  
- Do not change PrismaService construction in this plan.

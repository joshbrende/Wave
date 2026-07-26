# Service discovery — Admin · Client · Listener API

**Date:** 2026-07-26  
**Status:** Approved for planning (recommended defaults locked — proceed)  
**Surfaces:** Nest API + `deploy/lb` Compose/Fly dependencies (Postgres, Redis, Caddy, media)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Platform:** Modular monolith — *grow instances first; extract modules later* ([`2026-07-12-wavelength-design.md`](./2026-07-12-wavelength-design.md) §4.2)  
**Depends on:** Load balancing / reverse proxy / ready probes (`deploy/lb`, `GET /v1/ready`); CI/CD (#14) for shipping docs/workflows  
**Base branch:** **`feat/ci-cd`** (PR #14)

## Goal

Make **how Wave finds its dependencies** explicit and testable without introducing Consul/Eureka/Kubernetes:

1. Document the **service catalog** (Compose DNS names, Fly/public URLs, env vars).  
2. Add a small Nest **`ServiceEndpoints`** helper that resolves typed endpoints from env (single place to read `DATABASE_URL`, `REDIS_URL`, `API_PUBLIC_URL`, `MEDIA_CDN_BASE_URL`).  
3. Expose an optional **`GET /v1/discovery`** (or extend ready) that returns **non-secret** dependency *names + reachability status* for ops smoke — never connection strings.  
4. Keep day-to-day `start:dev` working with localhost env; LB Compose keeps using `postgres` / `redis` hostnames.

## Non-goals (this slice)

- Consul, etcd, Eureka, Netflix OSS, Istio / service mesh  
- Client-side discovery for Admin/Web/Expo (they keep one `API_PUBLIC_URL` / `NEXT_PUBLIC_API_URL`)  
- Dynamic registration of Nest replicas (Caddy/Fly already load-balance)  
- Splitting the monolith into independently discoverable microservices  
- Changing Prisma/Redis connection wiring beyond reading through the helper where cheap

## Decisions (locked — recommended)

| Decision | Choice |
|----------|--------|
| Shape | **Env + DNS catalog** (Compose/Fly names) + Nest resolver + ops discovery endpoint |
| Runtime registry | **None** — static env at process start |
| Discovery HTTP | **`GET /v1/discovery`** — public-safe summary (`postgres`, `redis`, `publicApi`, `mediaCdn`) with status from same checks as ready where applicable |
| Secrets | Discovery response **never** includes URLs with credentials; only `configured: true/false` + check status |
| Clients | Unchanged — still one public API origin |
| Base | `feat/ci-cd` |

## Approaches considered

1. **Env catalog + Nest helper + `/v1/discovery` (recommended)** — honest for a monolith; builds on `/v1/ready`.  
2. **Consul / Kubernetes Endpoints** — overkill until multi-service extraction.  
3. **Docs-only** — weaker; env typos stay silent until runtime fail.

## Architecture

```text
  Admin / Listener / Web
        │  API_PUBLIC_URL (one origin)
        ▼
     Caddy  ──dns──►  api-a, api-b
        │
  Nest ServiceEndpoints
        │  DATABASE_URL → postgres:5432 (Compose) or Fly PG
        │  REDIS_URL    → redis:6379
        │  MEDIA_CDN_BASE_URL (optional)
        ▼
  Postgres / Redis / R2
```

### Compose service catalog (document)

| Logical name | Compose DNS | Env | Port (container) |
|--------------|-------------|-----|------------------|
| `postgres` | `postgres` | `DATABASE_URL` | 5432 |
| `redis` | `redis` | `REDIS_URL` | 6379 |
| `api` | `api-a`, `api-b` | (upstream of Caddy) | 3000 |
| `edge` | `caddy` | `API_PUBLIC_URL` (host) | 80→3000 host |
| `media` | (external) | `MEDIA_CDN_BASE_URL` | HTTPS |

Day-to-day named containers: `wavelength-pg` / `wavelength-redis` on host ports **5432** / **6380** — document as the **local single-node** profile vs LB profile.

## Gaps closed

| Gap | Resolution |
|-----|------------|
| “Discovery” vs load balancing | LB chooses among API replicas; discovery names **dependencies** the API needs |
| Leaking credentials on `/v1/discovery` | Return only `{ name, configured, status }` — no raw URLs |
| Duplicate ready logic | Discovery reuses `HealthService.checkReady()` (or shared private helpers) for postgres/redis status; adds `configured` flags for publicApi/mediaCdn |
| Auth on discovery | **Public GET** like health/ready (needed for smoke); no PII |
| Rate limit | Exempt `/discovery` like health/ready if a global rate limiter exists on this branch; otherwise document follow-up |

## Nest changes

### `ServiceEndpoints` (`apps/api/src/common/discovery/service-endpoints.ts`)

```typescript
export type ServiceEndpointSnapshot = {
  postgres: { configured: boolean };
  redis: { configured: boolean };
  publicApi: { configured: boolean }; // API_PUBLIC_URL
  mediaCdn: { configured: boolean };  // MEDIA_CDN_BASE_URL
};

export function snapshotServiceEndpoints(
  env: NodeJS.ProcessEnv = process.env,
): ServiceEndpointSnapshot;
```

Configured = non-empty after trim. No parsing of passwords into logs.

### `GET /v1/discovery`

Controller (extend health controller or tiny DiscoveryController):

```typescript
{
  service: 'wavelength-api',
  profile: 'compose-lb' | 'local' | 'unknown', // optional heuristic from REQUIRE_REDIS / WAVE_INSTANCE_HEADER
  dependencies: {
    postgres: { configured: boolean; status: 'ok' | 'fail' | 'unchecked' },
    redis: { configured: boolean; status: 'ok' | 'fail' | 'skipped' | 'missing_url' | 'unchecked' },
    publicApi: { configured: boolean },
    mediaCdn: { configured: boolean },
  }
}
```

Postgres/redis `status` from existing ready checks when configured; `unchecked` only if we choose not to ping (prefer always ping like ready for postgres/redis).

Always **200** with body (discovery is informational). Readiness remains **`/v1/ready` → 503** when deps fail. Do **not** merge the two semantics.

## Docs

`deploy/lb/SERVICE-DISCOVERY.md` — catalog table, local vs LB profiles, Fly note (`*.internal` if used later), pointer to `/v1/discovery` + `/v1/ready`.  
Link from `deploy/lb/README.md` and root README.

## Testing

1. Unit: `snapshotServiceEndpoints` configured flags.  
2. Unit/integration: `/v1/discovery` shape; no password substrings in JSON when `DATABASE_URL` has credentials.  
3. Regression: `/v1/ready` unchanged.

## Risks

| Risk | Mitigation |
|------|------------|
| Treating discovery as health | Separate endpoints; docs warn |
| Credential leak | Snapshot never returns URLs |
| Overbuilding toward mesh | Explicit non-goals |

## Implementation order

1. `ServiceEndpoints` + tests.  
2. `GET /v1/discovery` + tests; exempt from rate limit if applicable.  
3. SERVICE-DISCOVERY.md + README pointers.

## Open follow-ups

- Fly 6PN / `.internal` DNS when worker service splits out.  
- Consul only if modules are extracted to separate deployables.

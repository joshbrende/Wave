# Load balancing — Admin · Client · Listener API

**Date:** 2026-07-24  
**Status:** Approved for planning (design locked in brainstorming)  
**Surfaces:** Admin, Client, Listener all call **one** public API URL (the load balancer)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Platform vision:** [`2026-07-12-wavelength-design.md`](./2026-07-12-wavelength-design.md) §4.2 — *stateless Nest replicas behind a load balancer*  
**Depends on:** Redis-backed rate limits ([`2026-07-24-rate-limiting-coverage-design.md`](./2026-07-24-rate-limiting-coverage-design.md)) and response cache ([`2026-07-24-response-caching-design.md`](./2026-07-24-response-caching-design.md)) for multi-instance correctness

## Goal

Ship a **production-ready load-balancing blueprint** that:

1. Runs **2+ Nest API replicas** locally behind **Caddy**, sharing Postgres + Redis.  
2. Makes the API **LB-safe** (no sticky sessions): readiness probes, Redis required in LB/prod profile, public URL for signed media.  
3. Documents how to run the same shape on **Fly.io** (scale machines ≥ 2) without Terraform/k8s.

Admin / Client / Listener keep their current env vars pointed at the **LB origin** — never at a single replica hostname.

## Non-goals (this slice)

- Load-balancing Next Admin/Web or Expo Metro  
- WebSocket / realtime sticky affinity (no WS LB in v1)  
- PgBouncer, read replicas, CDN, auto-scaling policies, metrics dashboards  
- Replacing existing named local containers (`wavelength-pg`, `wavelength-redis`) for day-to-day single-API `start:dev`  
- Full cloud IaC (Terraform / Kubernetes)

## Decisions (locked)

| Decision | Choice |
|----------|--------|
| Scope | Local multi-replica + production blueprint |
| Proxy | **Caddy** reverse proxy in Compose |
| Cloud example | **Fly.io** (stateless machines + shared Postgres/Redis) |
| Sticky sessions | **None** — Clerk JWT + Redis shared state |
| Health | Liveness `/v1/health` + readiness `/v1/ready` |
| Redis | **Required** when `REQUIRE_REDIS=true` (LB/prod profile) |

## Architecture

```text
  Admin / Client / Listener
            │
            ▼
     Caddy (:3000 public)
            │
     ┌──────┴──────┐
     ▼             ▼
  api-a:3000    api-b:3000     (Nest replicas)
     │             │
     └──────┬──────┘
            ▼
   Postgres + Redis (shared)
```

Signed media URLs and client `API_PUBLIC_URL` / `EXPO_PUBLIC_API_URL` / `NEXT_PUBLIC_API_URL` all use the **Caddy (or Fly) public origin**, not `api-a` / `api-b`.

## Local Compose blueprint

### Layout (new files; do not break single-process `npm run start:dev`)

| Artifact | Role |
|----------|------|
| `deploy/lb/docker-compose.yml` | `postgres`, `redis`, `api-a`, `api-b`, `caddy` |
| `deploy/lb/Caddyfile` | `reverse_proxy api-a:3000 api-b:3000` + active health on `/v1/ready` |
| `deploy/lb/Dockerfile.api` | Build Nest from `apps/api` (multi-stage) |
| `deploy/lb/README.md` | How to up/down, scale notes, Fly runbook link |
| Root README pointer | One paragraph under Local development |

**Why two named API services (`api-a` / `api-b`) instead of `deploy.replicas` / `scale`:** Docker Compose `scale` is awkward on some Windows Desktop setups; named services are explicit and easy to log separately.

### Existing local Docker (gap addressed)

Day-to-day dev may keep using pre-created `wavelength-pg` / `wavelength-redis` on `:5432` / `:6380` with a **single** `npm run start:dev` Nest. The LB compose is an **opt-in profile** with its own network and ports documented in `deploy/lb/README.md` (e.g. publish Caddy on `3000`, map Postgres/Redis to alternate host ports **or** document “stop named containers first” to avoid bind conflicts). Default recommendation: LB compose uses host ports `5433`/`6381` for PG/Redis if `5432`/`6380` are taken; Caddy still on `3000` when the single Nest is stopped.

### Env (LB profile)

| Variable | Requirement |
|----------|-------------|
| `DATABASE_URL` | Shared Postgres |
| `REDIS_URL` | **Required** |
| `REQUIRE_REDIS` | `true` |
| `API_PUBLIC_URL` | Public LB URL (e.g. `http://localhost:3000` or `http://<lan-ip>:3000`) |
| Clerk keys | Same as single-node |

## API readiness (app changes)

| Endpoint | Purpose | Behavior |
|----------|---------|----------|
| `GET /v1/health` | Liveness | Always `{ ok: true, service: 'wavelength-api' }` if process is up (existing) |
| `GET /v1/ready` | Readiness | `200 { ready: true }` if Prisma `$queryRaw`/`SELECT 1` succeeds **and** (if `REDIS_URL` set) Redis `PING` succeeds; else `503 { ready: false, checks: { postgres, redis } }` |

Optional debug (non-prod or when `WAVE_INSTANCE_HEADER=true`): response header `X-Wave-Instance: <hostname>` on all responses so smoke tests can prove both replicas are hit.

### Boot guards

When `REQUIRE_REDIS=true` and `REDIS_URL` is missing/unreachable at readiness: fail ready checks (do not silently use in-process rate-limit/cache Maps for “prod-like” LB). Liveness may still pass so orchestrators can restart unhealthy tasks separately from “not ready yet.”

## Statelessness checklist

| Concern | LB policy |
|---------|-----------|
| Auth | Clerk bearer JWT — no server session store |
| Rate limits | Redis (design already); in-process only when Redis absent **and** not `REQUIRE_REDIS` |
| Response cache | Redis tags; same |
| Chart freeze | Redis `FreezeStore` |
| BullMQ | Shared Redis; **v1:** both API replicas may register workers — jobs must be idempotent. Document risk of duplicate schedulers; **follow-up:** dedicated `worker` service with `API_ROLE=worker` if double-firing appears |
| Showcase / media bootstrap `OnModuleInit` | Must be **idempotent** (already largely is); both replicas may run bootstrap — acceptable |
| WebSockets | Out of scope; if added later, sticky or Redis pub/sub required |

**No sticky cookies / no IP hash required** for HTTP JSON API.

## Surfaces (Admin · Client · Listener)

| Surface | Change |
|---------|--------|
| Listener Expo | Point `EXPO_PUBLIC_API_URL` at LB; media rewrite already prefers public API host |
| Web / Admin | `NEXT_PUBLIC_API_URL` / server API base = LB |
| Clients | No LB-specific code; 429/cache headers unchanged |

Smoke: with two replicas up, browse catalog and play a track through Listener; signed media URLs must resolve via LB host.

## Fly.io production blueprint (docs)

Short runbook in `deploy/lb/README.md` (and/or `docs/superpowers/runbooks/fly-api-lb.md`):

1. Provision Postgres + Redis; set `DATABASE_URL`, `REDIS_URL`, `REQUIRE_REDIS=true`, `API_PUBLIC_URL=https://<app>.fly.dev`.  
2. Deploy Nest Docker image; set HTTP health check to `/v1/ready`.  
3. `fly scale count 2` (or equivalent).  
4. Confirm no session affinity setting required.  
5. Clerk allowed origins / redirect URLs include the Fly hostname; CORS already open in non-prod, tighten for production via `CORS_ORIGINS`.

No Fly.toml committed as mandatory if secrets differ per env — provide a **sample** `deploy/lb/fly.toml.example` with placeholders only (no secrets).

## Testing

1. **Unit:** ready endpoint — postgres fail → 503; redis fail when URL set → 503; both ok → 200.  
2. **Unit/boot:** `REQUIRE_REDIS=true` without URL → ready false (or startup assert — prefer ready 503 over crash for orchestrator friendliness).  
3. **Manual smoke (Compose):** `curl` LB `/v1/health`, `/v1/ready`, `/v1/catalog/tracks` repeatedly; with `WAVE_INSTANCE_HEADER=true`, observe ≥2 distinct `X-Wave-Instance` values.  
4. Regression: existing health test / app boot without LB profile unchanged.

## Risks

| Risk | Mitigation |
|------|------------|
| Port clash with named local PG/Redis | Document alternate ports / stop named containers |
| Duplicate BullMQ schedulers | Idempotent jobs; follow-up worker split |
| Media URLs point at container hostname | Force `API_PUBLIC_URL` = LB in compose env |
| In-process cache/rate-limit under LB | `REQUIRE_REDIS=true` in LB/prod |
| Windows Compose quirks | Named `api-a`/`api-b` not `scale` |

## Implementation order

1. Ready endpoint + optional instance header + `REQUIRE_REDIS` semantics.  
2. `deploy/lb` Dockerfile + compose + Caddyfile + README.  
3. Fly example + root README pointer; link from Admin·Client·Listener architecture.  
4. Smoke checklist in `deploy/lb/README.md`.

## Open follow-ups

- Dedicated worker service (`API_ROLE=api|worker`)  
- PgBouncer pool in front of Postgres  
- WebSocket layer with Redis adapter  
- Balancing Next.js Admin/Web (platform LB)

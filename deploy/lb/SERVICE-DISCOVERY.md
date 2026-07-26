# Wave — service discovery (dependency catalog)

How the Nest API **finds its dependencies** in each deploy profile. No Consul/Eureka/mesh — static env + DNS at process start.

Design reference: [`docs/superpowers/specs/2026-07-26-service-discovery-design.md`](../../docs/superpowers/specs/2026-07-26-service-discovery-design.md).

**Clients (Admin / Web / Listener)** do not use service discovery. They keep one public origin: `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL` → the LB edge (`API_PUBLIC_URL`).

## Compose service catalog (LB profile)

When you run `docker compose -f deploy/lb/docker-compose.yml up`, Nest resolves dependencies by **Compose DNS name** inside the network:

| Logical name | Compose DNS | Env var | Container port | Host port (LB stack) |
|--------------|-------------|---------|----------------|----------------------|
| Postgres | `postgres` | `DATABASE_URL` | 5432 | **5433** |
| Redis | `redis` | `REDIS_URL` | 6379 | **6381** |
| API replicas | `api-a`, `api-b` | (Caddy upstreams) | 3000 | — |
| Edge / gateway | `caddy` | `API_PUBLIC_URL` (host-facing) | 80 | **3000** |
| Media GET host | (external R2) | `MEDIA_CDN_BASE_URL` | HTTPS | — |

Compose overrides `DATABASE_URL`, `REDIS_URL`, `REQUIRE_REDIS`, `TRUST_PROXY`, and `WAVE_INSTANCE_HEADER` on both replicas — see [`docker-compose.yml`](docker-compose.yml) and [`.env.example`](.env.example).

Surfaces and smoke scripts should always target the **edge** (`http://localhost:3000`), never a single replica hostname.

## Local single-node vs LB profile

| Profile | When | Postgres | Redis | API | Public origin |
|---------|------|----------|-------|-----|---------------|
| **Local single-node** | Day-to-day `npm run start:dev` | Named Docker `wavelength-pg` on host **5432** | Named `wavelength-redis` on **6380** (optional) | One Nest on **3000** | `http://localhost:3000` |
| **LB Compose** | Opt-in `deploy/lb/docker-compose.yml` | Service `postgres` on host **5433** | Service `redis` on **6381** | `api-a` + `api-b` behind Caddy | `http://localhost:3000` (Caddy) |
| **Fly production** | Multi-machine deploy | Managed Postgres (shared `DATABASE_URL`) | Managed Redis (shared `REDIS_URL`) | ≥ 2 Fly machines | `https://<app>.fly.dev` |

Both profiles use the same env **names**; only hostnames and ports differ. The LB stack does not replace named `wavelength-pg` / `wavelength-redis` — they can run side by side on different host ports.

## Environment variables (discovery catalog)

| Variable | Dependency | `configured` when | Notes |
|----------|------------|-------------------|-------|
| `DATABASE_URL` | Postgres | Non-empty after trim | Prisma connection; never echoed on discovery |
| `REDIS_URL` | Redis | Non-empty after trim | Required when `REQUIRE_REDIS=true` (LB/Fly) |
| `API_PUBLIC_URL` | Public JSON edge | Non-empty after trim | Signed media URLs, checkout redirects — must match Caddy/Fly origin |
| `MEDIA_CDN_BASE_URL` | R2 media GET host | Non-empty after trim | Optional; see [`MEDIA-CDN.md`](MEDIA-CDN.md) |

Implementation: `snapshotServiceEndpoints()` in `apps/api/src/common/discovery/service-endpoints.ts`.

## `/v1/discovery` vs `/v1/ready`

Both are public GET probes under `/v1` (no Clerk). Use them for different jobs:

| Endpoint | HTTP | Purpose |
|----------|------|---------|
| **`GET /v1/health`** | 200 | Liveness — process up |
| **`GET /v1/ready`** | **200** when Postgres + Redis OK; **503** when not | Readiness — gate traffic (Fly checks, orchestrators) |
| **`GET /v1/discovery`** | **Always 200** | Ops smoke — dependency **names**, `configured` flags, and postgres/redis **status** |

**Do not** point load balancers or Fly health checks at `/v1/discovery`. It is informational only and always returns 200 even when dependencies fail.

Example discovery body (no secrets):

```json
{
  "service": "wavelength-api",
  "dependencies": {
    "postgres": { "configured": true, "status": "ok" },
    "redis": { "configured": true, "status": "ok", "circuit": "closed" },
    "publicApi": { "configured": true },
    "mediaCdn": { "configured": false }
  }
}
```

Postgres/redis `status` values match `/v1/ready` (`ok`, `fail`, `skipped`, `missing_url`). Redis also reports `circuit` (`closed`, `open`, `half_open`) from the shared breaker — see [`CIRCUIT-BREAKERS.md`](CIRCUIT-BREAKERS.md). `publicApi` and `mediaCdn` report `configured` only — no URLs in the response.

### Smoke

```bash
# Readiness (expect 200 when deps up; 503 when Postgres/Redis down)
curl -sS -D - http://localhost:3000/v1/ready -o -

# Discovery (always 200; inspect configured + status)
curl -sS http://localhost:3000/v1/discovery | jq .
```

On Fly, keep the HTTP service check on **`GET /v1/ready`** — see [`fly.toml.example`](fly.toml.example) and [README Fly section](README.md#flyio-production-lb-profile).

## Fly.io note

Production matches the LB shape: **shared Postgres + Redis**, **no sticky sessions**, one public HTTPS origin.

- Set `API_PUBLIC_URL=https://<app>.fly.dev` on every machine (secrets or `[env]`).
- `REQUIRE_REDIS=true` and `TRUST_PROXY=true` as in the Fly runbook.
- Scale to ≥ 2 machines; clients use the app URL, not machine hostnames.

**Fly 6PN / `.internal` DNS:** not used in this slice. If worker services split out later, private `.internal` hostnames may appear in the catalog — document them here when introduced.

## Related docs

- [`deploy/lb/README.md`](README.md) — Caddy gateway, local up, Fly runbook
- [`deploy/lb/CIRCUIT-BREAKERS.md`](CIRCUIT-BREAKERS.md) — Redis circuit breaker states and env
- [`deploy/lb/MEDIA-CDN.md`](MEDIA-CDN.md) — optional R2 media edge vs JSON API
- [`docs/superpowers/specs/2026-07-24-load-balancing-design.md`](../../docs/superpowers/specs/2026-07-24-load-balancing-design.md) — LB design

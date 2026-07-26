# Wave API — local load-balancing stack (opt-in)

Dual Nest replicas (`api-a` / `api-b`) behind **Caddy**, sharing Postgres + Redis. Day-to-day `npm run start:dev` with named `wavelength-pg` / `wavelength-redis` is unchanged — this profile is opt-in.

| Host port | Service |
|-----------|---------|
| **3000** | Caddy (public API) |
| **5433** | Postgres |
| **6381** | Redis |

Surfaces (Admin / Client / Listener) should point at the **LB origin** (`http://localhost:3000`), never at a single replica.

## API gateway (lightweight)

Public edge accepts **`/v1/*` only** (other paths → 404 JSON). Responses include **`X-Request-Id`** (Nest always sets; send your own id to correlate clients). Caddy also injects `X-Request-Id` when the client omits it; if that edge injection is unavailable, Nest `RequestIdMiddleware` still guarantees the header on proxied routes.

### Surface → prefix map

| Surface | Prefixes under `/v1` |
|---------|----------------------|
| Probes | `/health`, `/ready`, `/discovery` — see [`SERVICE-DISCOVERY.md`](SERVICE-DISCOVERY.md) |
| Listener | `/catalog`, `/charts`, `/listener`, `/playback`, … |
| Client | creator catalog/claims/upload/share-cards |
| Admin | `/admin`, commission admin |
| Partner | `/partner` |
| Media | `/media*` (longer proxy timeouts) |

Auth remains on Nest (Clerk JWT / partner API keys) — not at Caddy.

**Media bytes (optional):** JSON stays on this gateway (`API_PUBLIC_URL`). Signed R2 GET URLs for playback may use a separate S3-compatible host via `MEDIA_CDN_BASE_URL` — see [`MEDIA-CDN.md`](MEDIA-CDN.md). Do not put `/v1` behind a CDN or rewrite presigned URL hosts.

### Gateway smoke

```bash
curl -sS -D - http://localhost:3000/ -o -
# expect 404 JSON, no Nest body from a real route

curl -sS -D - http://localhost:3000/v1/health -o -
# expect 200 + X-Request-Id

curl -sS -D - -H "X-Request-Id: smoke-test-1" http://localhost:3000/v1/health -o -
# expect X-Request-Id: smoke-test-1
```

## Local up

1. **Stop host Nest** on `:3000` (and any other process bound there). Named `wavelength-pg` / `wavelength-redis` on `5432` / `6380` usually do **not** conflict — this stack uses `5433` / `6381`.
2. **Env:** copy `.env.example` → `.env` in this directory and fill Clerk keys (`CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`). Keep `API_PUBLIC_URL=http://localhost:3000` so signed media URLs use the LB.
3. **From repo root**, build and start:

   ```bash
   docker compose -f deploy/lb/docker-compose.yml up --build
   ```

4. **One-shot migrate** (do not auto-migrate on every replica boot):

   ```bash
   docker compose -f deploy/lb/docker-compose.yml exec api-a npx prisma migrate deploy
   ```

   Optional seed:

   ```bash
   docker compose -f deploy/lb/docker-compose.yml exec api-a npx prisma db seed
   ```

5. Tear down when finished:

   ```bash
   docker compose -f deploy/lb/docker-compose.yml down
   ```

   Add `-v` to drop the Postgres volume.

## Smoke checklist

With the stack up and migrated:

```bash
# Liveness
curl -sS -D - http://localhost:3000/v1/health -o -

# Readiness (Postgres + Redis)
curl -sS -D - http://localhost:3000/v1/ready -o -

# Catalog (example public route)
curl -sS -D - "http://localhost:3000/v1/catalog/tracks?limit=5" -o -
```

Prove round-robin across replicas (`WAVE_INSTANCE_HEADER=true` is set in Compose):

```bash
# PowerShell
1..10 | ForEach-Object { (curl.exe -sS -D - http://localhost:3000/v1/health -o NUL) 2>&1 | Select-String "X-Wave-Instance" }

# bash
for i in $(seq 1 10); do curl -sS -D - http://localhost:3000/v1/health -o /dev/null | grep -i x-wave-instance; done
```

Expect **two** distinct `X-Wave-Instance` values (container hostnames for `api-a` and `api-b`).

Listener / Admin / Web: set `EXPO_PUBLIC_API_URL` / `NEXT_PUBLIC_API_URL` to `http://localhost:3000` and confirm catalog browse + signed media play through the LB host.

## Edge hardening smoke

Media uploads use signed storage URLs; the Caddy 10MB limit applies to API request bodies only.

```bash
# Security headers (expect nosniff / DENY / no-referrer; must NOT include Strict-Transport-Security)
curl -sS -D - http://localhost:3000/v1/health -o NUL

# Oversized body → 413 (PowerShell-friendly: file larger than 10MB)
# bash: dd if=/dev/zero bs=1M count=11 | curl -sS -D - -X POST http://localhost:3000/v1/health --data-binary @- -o /dev/null

# Gzip (JSON): look for Content-Encoding: gzip when Accept-Encoding includes gzip
curl -sS -D - -H "Accept-Encoding: gzip" http://localhost:3000/v1/health -o NUL
```

## Fly.io (production LB profile)

Multi-machine deploy behind Fly’s HTTP service — same shape as local Compose: **shared Postgres + Redis**, **no sticky sessions**, surfaces hit **one public origin**.

Copy `fly.toml.example` → `fly.toml`, replace `wave-api-CHANGEME`, and deploy from the **repo root** so `deploy/lb/Dockerfile.api` resolves.

### 1. Provision Postgres + Redis

Use Fly Postgres, Upstash Redis on Fly, or managed providers reachable from your app region. You need a single shared `DATABASE_URL` and `REDIS_URL` for all API machines.

### 2. Set secrets and env

Never commit secrets. Example (adjust names/values):

```bash
fly secrets set \
  DATABASE_URL="postgresql://..." \
  REDIS_URL="redis://..." \
  CLERK_SECRET_KEY="sk_..." \
  CLERK_PUBLISHABLE_KEY="pk_..." \
  API_PUBLIC_URL="https://<app>.fly.dev"
```

Also set non-secret env in `fly.toml` or `fly secrets set`:

| Variable | Value |
|----------|--------|
| `REQUIRE_REDIS` | `true` |
| `NODE_ENV` | `production` |
| `TRUST_PROXY` | `true` (trust Fly’s proxy hop for `request.ip`) |
| `API_PUBLIC_URL` | `https://<app>.fly.dev` (LB public origin for signed media) |

### HTTPS / HSTS

Fly’s `force_https = true` (see `fly.toml.example`) terminates TLS at the edge — you do not need a separate Caddy HTTPS block on Fly.

If you self-host Caddy with HTTPS instead, use `Caddyfile.https.example` (documentation only; **not** mounted by local Compose). Set `API_PUBLIC_URL=https://…` to that public origin so signed media and checkout URLs resolve correctly. Clerk webhook URLs and OAuth redirects must use the same HTTPS origin.

Run **one-shot** migrations before or right after first deploy (not on every machine boot):

```bash
fly ssh console -C "npx prisma migrate deploy"
```

Optional seed (non-prod only): `fly ssh console -C "npx prisma db seed"`.

### 3. Health check `/v1/ready`

Configure Fly’s HTTP service check to `GET /v1/ready` (expect **200** when Postgres + Redis are up). `fly.toml.example` includes a `[[http_service.checks]]` block; if Fly’s TOML schema drifts, set the same path in the Fly dashboard.

Liveness remains `GET /v1/health` (process up); readiness gates traffic when dependencies fail. For dependency **catalog + configured flags** (always 200), use `GET /v1/discovery` — see [`SERVICE-DISCOVERY.md`](SERVICE-DISCOVERY.md).

### 4. Scale to ≥ 2 machines

```bash
fly scale count 2
```

Confirm traffic spreads across machines (optional: set `WAVE_INSTANCE_HEADER=true` temporarily and curl `/v1/health` — expect distinct `X-Wave-Instance` values).

**No session affinity** — Clerk JWT + Redis-backed rate limits/cache/chart freeze are shared; do not enable sticky cookies or IP hash.

### 5. Clerk + CORS

In the Clerk dashboard, add your Fly hostname to **allowed origins** and OAuth redirect URLs (Admin / Web / Listener prod URLs as needed).

For production CORS, set comma-separated origins (not wide open):

```bash
fly secrets set CORS_ORIGINS="https://your-web.example,https://your-admin.example"
```

Point client env at the **Fly app URL**, never a single machine hostname:

- Web / Admin: `NEXT_PUBLIC_API_URL=https://<app>.fly.dev`
- Listener: `EXPO_PUBLIC_API_URL=https://<app>.fly.dev`

### Smoke (Fly)

```bash
curl -sS "https://<app>.fly.dev/v1/health"
curl -sS "https://<app>.fly.dev/v1/ready"
curl -sS "https://<app>.fly.dev/v1/catalog/tracks?limit=5"
```

Design reference: `docs/superpowers/specs/2026-07-24-load-balancing-design.md`.

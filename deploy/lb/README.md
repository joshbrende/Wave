# Wave API — local load-balancing stack (opt-in)

Dual Nest replicas (`api-a` / `api-b`) behind **Caddy**, sharing Postgres + Redis. Day-to-day `npm run start:dev` with named `wavelength-pg` / `wavelength-redis` is unchanged — this profile is opt-in.

| Host port | Service |
|-----------|---------|
| **3000** | Caddy (public API) |
| **5433** | Postgres |
| **6381** | Redis |

Surfaces (Admin / Client / Listener) should point at the **LB origin** (`http://localhost:3000`), never at a single replica.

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

## Fly.io

Production Fly scale / `fly.toml.example` runbook is **Task 4** (see `docs/superpowers/plans/2026-07-24-load-balancing.md`). Shape reminder: shared Postgres + Redis, `REQUIRE_REDIS=true`, health check `/v1/ready`, `fly scale count 2`, no session affinity, `API_PUBLIC_URL` = public Fly origin.

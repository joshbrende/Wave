# Load Balancing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Nest API LB-safe (readiness + Redis-required profile + instance header) and ship an opt-in Caddy Compose dual-replica stack plus a Fly.io scale runbook so Admin/Client/Listener hit one public API URL.

**Architecture:** Extend health with `GET /v1/ready` (Postgres + Redis checks). Optional `X-Wave-Instance` middleware. Add `deploy/lb/` with Dockerfile, `docker-compose.yml` (`api-a`/`api-b` + Caddy + PG/Redis on alternate host ports), Caddyfile, Fly example, and README. Do not change day-to-day `npm run start:dev` + named `wavelength-*` containers.

**Tech Stack:** NestJS, Prisma, ioredis, Docker Compose, Caddy, Vitest, Fly.io (docs/example only)

**Specs:** `docs/superpowers/specs/2026-07-24-load-balancing-design.md`

## Global Constraints

- Sticky sessions: **none**
- Redis **required** when `REQUIRE_REDIS=true`
- Liveness: `GET /v1/health` (existing); readiness: `GET /v1/ready`
- Named replicas `api-a` / `api-b` (not Compose `scale`)
- LB Compose host ports default: Postgres **5433**, Redis **6381**, Caddy **3000** (avoid clash with `wavelength-pg`/`wavelength-redis` on 5432/6380)
- `API_PUBLIC_URL` must be the LB public origin for signed media
- No secrets in git; `fly.toml.example` placeholders only
- Do **not** commit unless the user explicitly asks (agents: stop after green tests unless SDD commits are authorized)
- Product brand: **Wave** in user-facing docs copy

## Gaps closed in this plan

1. **Ready vs REQUIRE_REDIS:** If `REQUIRE_REDIS=true` and `REDIS_URL` empty → ready `503` with `checks.redis: 'missing_url'`. If URL set but PING fails → `503`. If `REQUIRE_REDIS` unset/false and no URL → skip redis check (single-node local OK).
2. **Instance header:** Nest middleware (not per-controller) when `WAVE_INSTANCE_HEADER=true` or `NODE_ENV !== 'production'`.
3. **Prisma in Docker:** Dockerfile runs `prisma generate` + `nest build`; migrate/seed documented as one-shot from host or `api-a` exec — not auto on every replica boot (avoid race).
4. **Caddy health:** `health_uri /v1/ready` with expectation of 200.
5. **Clerk in Compose:** pass through from host `.env` via `env_file` — document required keys; do not commit real keys.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/health/health.service.ts` | Postgres + Redis readiness checks |
| `apps/api/src/health/health.controller.ts` | `GET health`, `GET ready` |
| `apps/api/src/common/middleware/instance-header.middleware.ts` | `X-Wave-Instance` |
| `apps/api/src/main.ts` or `app.module.ts` | Apply middleware |
| `apps/api/test/smoke/health.spec.ts` | Extend for ready |
| `apps/api/test/health/ready.spec.ts` | Unit ready matrix |
| `apps/api/.env.example` | Document `REQUIRE_REDIS`, `WAVE_INSTANCE_HEADER` |
| `deploy/lb/Dockerfile.api` | Multi-stage Nest image |
| `deploy/lb/docker-compose.yml` | Full LB stack |
| `deploy/lb/Caddyfile` | Reverse proxy + health |
| `deploy/lb/.env.example` | Compose env template |
| `deploy/lb/fly.toml.example` | Fly placeholders |
| `deploy/lb/README.md` | Local up + Fly runbook + smoke |
| Root `README.md` | Pointer to LB profile |

---

### Task 1: Ready endpoint + REQUIRE_REDIS semantics

**Files:**
- Create: `apps/api/src/health/health.service.ts`
- Modify: `apps/api/src/health/health.controller.ts`
- Modify: `apps/api/src/app.module.ts` — provide `HealthService` (or register in a tiny HealthModule)
- Create: `apps/api/test/health/ready.spec.ts`
- Modify: `apps/api/test/smoke/health.spec.ts` — assert `/v1/ready` exists (may 503 without DB in unit harness — prefer unit test with mocks)

**Interfaces:**
```typescript
export type ReadyChecks = {
  postgres: 'ok' | 'fail';
  redis: 'ok' | 'fail' | 'skipped' | 'missing_url';
};

export class HealthService {
  async checkReady(): Promise<{ ready: boolean; checks: ReadyChecks }>;
}
```

Controller:
```typescript
@Get('ready')
async ready(@Res({ passthrough: true }) res: Response) {
  const result = await this.health.checkReady();
  res.status(result.ready ? 200 : 503);
  return result;
}
```

Logic for `checkReady`:
1. Try `prisma.$queryRaw\`SELECT 1\`` (inject PrismaService) → postgres ok/fail.
2. If `REQUIRE_REDIS === 'true'` and !`REDIS_URL` → redis `missing_url`, ready false.
3. Else if `REDIS_URL` → ioredis `PING` (short timeout) → ok/fail; on fail ready false.
4. Else → redis `skipped`.
5. `ready = postgres === 'ok' && redis ∈ {ok, skipped}`.

- [ ] **Step 1: Write failing ready.spec.ts** (mock prisma/redis/env cases)

- [ ] **Step 2: Run** `cd apps/api && npx vitest run test/health/ready.spec.ts` — expect FAIL

- [ ] **Step 3: Implement HealthService + controller ready**

- [ ] **Step 4: Run ready + smoke health tests — PASS**

- [ ] **Step 5: Commit** (if authorized)

```bash
git commit -m "feat(api): add GET /v1/ready readiness probe"
```

---

### Task 2: X-Wave-Instance middleware

**Files:**
- Create: `apps/api/src/common/middleware/instance-header.middleware.ts`
- Modify: `apps/api/src/app.module.ts` — `NestModule.configure` apply to `*`
- Create: `apps/api/test/common/instance-header.middleware.spec.ts`
- Modify: `apps/api/.env.example` — document `WAVE_INSTANCE_HEADER`, `REQUIRE_REDIS`

**Behavior:**
```typescript
const enabled =
  process.env.WAVE_INSTANCE_HEADER === 'true' ||
  process.env.NODE_ENV !== 'production';
if (enabled) {
  res.setHeader('X-Wave-Instance', hostname()); // os.hostname()
}
```

- [ ] **Step 1: Failing middleware test**

- [ ] **Step 2: Implement + wire**

- [ ] **Step 3: Tests PASS**

- [ ] **Step 4: Commit** (if authorized)

```bash
git commit -m "feat(api): optional X-Wave-Instance header for LB smoke"
```

---

### Task 3: deploy/lb Compose + Caddy + Dockerfile

**Files:**
- Create: `deploy/lb/Dockerfile.api`
- Create: `deploy/lb/docker-compose.yml`
- Create: `deploy/lb/Caddyfile`
- Create: `deploy/lb/.env.example`
- Create: `deploy/lb/README.md` (local section only in this task; Fly in Task 4 — or include both if shorter)

**Dockerfile.api (multi-stage sketch):**
```dockerfile
# build
FROM node:22-bookworm AS build
WORKDIR /app
COPY apps/api/package*.json ./
RUN npm ci
COPY apps/api/ ./
RUN npx prisma generate && npm run build

# runtime
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/prisma ./prisma
EXPOSE 3000
CMD ["node", "dist/main.js"]
```
(Adjust paths: build context = **repo root** so `COPY apps/api` works. Document `docker compose build` from repo root with `context: ../..` and `dockerfile: deploy/lb/Dockerfile.api`.)

**docker-compose.yml essentials:**
```yaml
services:
  postgres:
    image: postgres:16
    ports: ["5433:5432"]
    environment:
      POSTGRES_USER: wave
      POSTGRES_PASSWORD: wave
      POSTGRES_DB: wavelength
    volumes: [pgdata:/var/lib/postgresql/data]
  redis:
    image: redis:7
    ports: ["6381:6379"]
  api-a: &api
    build:
      context: ../..
      dockerfile: deploy/lb/Dockerfile.api
    env_file: [.env]
    environment: &api_env
      PORT: "3000"
      DATABASE_URL: postgresql://wave:wave@postgres:5432/wavelength
      REDIS_URL: redis://redis:6379
      REQUIRE_REDIS: "true"
      WAVE_INSTANCE_HEADER: "true"
      API_PUBLIC_URL: ${API_PUBLIC_URL:-http://localhost:3000}
    depends_on: [postgres, redis]
  api-b:
    <<: *api
  caddy:
    image: caddy:2
    ports: ["3000:80"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro"]
    depends_on: [api-a, api-b]
volumes:
  pgdata:
```

**Caddyfile:**
```
:80 {
  reverse_proxy api-a:3000 api-b:3000 {
    lb_policy round_robin
    health_uri /v1/ready
    health_interval 5s
    health_timeout 2s
  }
}
```

**README local section must include:**
1. Stop host Nest on :3000 (and optionally named wavelength containers if ports conflict — LB uses 5433/6381 so usually OK).  
2. Copy `deploy/lb/.env.example` → `deploy/lb/.env` with Clerk keys.  
3. From repo root: `docker compose -f deploy/lb/docker-compose.yml up --build`.  
4. One-shot migrate: `docker compose -f deploy/lb/docker-compose.yml exec api-a npx prisma migrate deploy` (and seed if desired).  
5. Smoke curls for health/ready/catalog + check `X-Wave-Instance`.

- [ ] **Step 1: Add Dockerfile, compose, Caddyfile, .env.example**

- [ ] **Step 2: Write deploy/lb/README.md local + smoke checklist**

- [ ] **Step 3: Validate compose file** `docker compose -f deploy/lb/docker-compose.yml config` (if Docker available)

- [ ] **Step 4: Commit** (if authorized)

```bash
git commit -m "feat(deploy): Caddy dual-API local load-balancing stack"
```

---

### Task 4: Fly example + root README + architecture already linked

**Files:**
- Create: `deploy/lb/fly.toml.example`
- Modify: `deploy/lb/README.md` — Fly runbook section
- Modify: root `README.md` — short “Load-balanced API (opt-in)” pointing at `deploy/lb/README.md`
- Modify: `apps/api/.env.example` if Task 2 didn’t already document LB vars fully

**fly.toml.example sketch:**
```toml
app = "wave-api-CHANGEME"
primary_region = "lhr"

[http_service]
  internal_port = 3000
  force_https = true

  [http_service.http_checks]
  # use platform health check UI / [[services.http_checks]] per current Fly docs
  # path = "/v1/ready"

[env]
  REQUIRE_REDIS = "true"
  # API_PUBLIC_URL set via secrets/env to https://<app>.fly.dev
```
Keep comments accurate to current Fly health-check syntax; prefer README prose over brittle TOML if Fly schema drifts.

README Fly steps (verbatim from spec): provision PG+Redis; set secrets; health `/v1/ready`; `fly scale count 2`; no affinity; Clerk URLs; `CORS_ORIGINS` for prod.

- [ ] **Step 1: Add fly.toml.example + README Fly section + root README pointer**

- [ ] **Step 2: Commit** (if authorized)

```bash
git commit -m "docs: Fly.io multi-machine API LB runbook"
```

---

## Spec coverage checklist

| Spec item | Task |
|-----------|------|
| `GET /v1/ready` | 1 |
| `REQUIRE_REDIS` semantics | 1 |
| `X-Wave-Instance` | 2 |
| Compose api-a/api-b + Caddy + PG/Redis ports | 3 |
| Dockerfile | 3 |
| Local smoke docs | 3 |
| Fly blueprint + example | 4 |
| Root README pointer | 4 |
| No sticky sessions / surfaces via LB URL | 3–4 docs |

## Self-review

- No TBD placeholders.  
- Port clash and migrate-once addressed.  
- Architecture spine already links the design doc from prior commit.  
- BullMQ dual-worker follow-up remains docs-only (no code split in this plan).

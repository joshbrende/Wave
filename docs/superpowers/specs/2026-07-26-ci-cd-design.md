# CI/CD — Admin · Client · Listener monorepo

**Date:** 2026-07-26  
**Status:** Approved for planning (recommended defaults locked — proceed)  
**Surfaces:** All Wave apps (`apps/api`, `apps/web`, `apps/admin`, `apps/listener`, `apps/creator`) + `deploy/lb` image  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Depends on:** Existing per-app `npm test` / lint / build scripts; `deploy/lb/Dockerfile.api` (LB stack)  
**Related:** Fly runbook in `deploy/lb/README.md` — CD documents deploy; does not replace secrets setup

## Goal

Add a **practical GitHub Actions CI/CD baseline** so that:

1. Pull requests (and pushes to protected branches) run **path-filtered** checks for the touched apps.  
2. API changes also **build** the Nest Docker image (compile proof, no push required in v1).  
3. **CD** is documented + an optional **manual** Fly deploy workflow (`workflow_dispatch`) — no auto-prod deploy from every merge until secrets/process are ready.  
4. Day-to-day local `npm run start:dev` stays unchanged.

## Non-goals (this slice)

- Auto-deploy to production on every push to `main`  
- Turborepo / nx monorepo orchestration  
- E2E Playwright/Expo in CI (Admin smoke can be a follow-up job)  
- Publishing npm packages or Expo EAS Submit  
- Required status checks enforcement in GitHub UI (document how to enable)  
- Migrating away from per-app `package-lock.json` files

## Decisions (locked — recommended)

| Decision | Choice |
|----------|--------|
| Platform | **GitHub Actions** (repo already on GitHub) |
| CI trigger | `pull_request` + `push` to `main` and long-lived `feat/**` optional — prefer **PR + push to `main`** only to save minutes |
| Layout | One workflow **`ci.yml`** with **path-filter jobs**; separate **`deploy-api.yml`** (`workflow_dispatch`) |
| API CI | `npm ci` → `prisma generate` → `npm test` → `npm run build` |
| Web / Admin CI | `npm ci` → `npm test` → `npm run lint` (build optional if too heavy — **include `next build`** for web+admin when those paths change) |
| Expo CI | `npm ci` → `npm test` only (no EAS) |
| Docker | On `apps/api/**` or `deploy/lb/Dockerfile.api` changes: `docker build -f deploy/lb/Dockerfile.api .` (no registry push) |
| CD | Manual Fly deploy workflow using secrets; docs in `docs/superpowers/runbooks/ci-cd.md` |
| Base branch | **`feat/cdn-media-edge`** (PR #13) |

## Approaches considered

1. **Path-filtered GitHub Actions + manual Fly deploy (recommended)** — matches monorepo, low cost, no surprise prod deploys.  
2. **Always-run-all-apps** — simpler YAML, wastes CI time.  
3. **Full CD on merge to main** — premature without staging + secret discipline.

## Architecture

```text
  PR / push to main
        │
        ▼
  .github/workflows/ci.yml
        ├─ detect changed paths (dorny/paths-filter or native paths:)
        ├─ api: test + build [+ docker build]
        ├─ web: test + lint + build
        ├─ admin: test + lint + build
        ├─ listener: test
        └─ creator: test

  workflow_dispatch
        │
        ▼
  .github/workflows/deploy-api.yml
        └─ flyctl deploy (secrets: FLY_API_TOKEN, app from fly.toml)
```

## Gaps closed

| Gap | Resolution |
|-----|------------|
| No `.github/` today | Create workflows + short runbook |
| Clerk/DB secrets in unit tests | Rely on existing vitest mocks / stubs; do **not** require live Postgres in CI v1. If a suite needs DB, mark follow-up for service containers |
| Prisma generate without DATABASE_URL | `prisma generate` does not need a live DB; omit migrate in CI |
| Docker Hub rate limits | Use GitHub-hosted `node:22` cache; docker build only when API/Dockerfile paths change |
| Accidental prod deploy | CD is **workflow_dispatch only**; document required secrets |
| Path filters miss shared docs | Docs-only PRs: lightweight `ci` job that exits 0 (or skip) — use a `changes` job that always succeeds |

## Workflow sketch

### `ci.yml`

- `concurrency:` cancel in-progress for same PR.  
- Job `changes` outputs booleans for `api`, `web`, `admin`, `listener`, `creator`, `docker`.  
- Each app job: `needs: changes`, `if: needs.changes.outputs.<app> == 'true'`, `defaults.run.working-directory: apps/<app>`, Node 22, `npm ci`, then scripts above.  
- `docker` job: `if: api or docker file`, checkout, `docker build -f deploy/lb/Dockerfile.api -t wave-api:ci .` from repo root.

### `deploy-api.yml`

- `workflow_dispatch` inputs: optional `ref`.  
- Steps: checkout → setup flyctl → `fly deploy --config deploy/lb/fly.toml` (or copy from example — **do not commit secrets**; require operator to maintain private `fly.toml` / app name via secret `FLY_APP` or checked-in non-secret config).  
- If no production Fly app yet: workflow can `echo` and exit 0 with a clear “configure FLY_API_TOKEN” message when secret missing — prefer **fail soft with skip** vs hard fail for empty repos: **fail if secret missing** so misconfig is visible.

## Env / secrets (GitHub)

| Name | Used by | Notes |
|------|---------|-------|
| `FLY_API_TOKEN` | deploy-api | Org/repo secret; never in git |
| (none for CI unit tests) | ci | Prefer stubbed tests |

Document enabling branch protection: require `api` / `web` jobs as applicable.

## Testing (of the CI itself)

1. Open a PR touching only `apps/api` — only api (+ docker) jobs run.  
2. Docs-only change — no app jobs (or green no-op).  
3. Local: `actionlint` optional; at least validate YAML indentation.  
4. Manual: `workflow_dispatch` deploy against a non-prod Fly app when token present.

## Risks

| Risk | Mitigation |
|------|------------|
| Flaky Expo/jest needing native modules | Stick to existing jest unit tests; no `expo start` |
| Next build OOM on GHA | Use `NODE_OPTIONS=--max-old-space-size=4096` if needed |
| Docker build slow | Path filter; layer cache via GHA cache later (follow-up) |

## Implementation order

1. `ci.yml` with path filters + api/web/admin/listener/creator jobs.  
2. Docker build job for API image.  
3. `deploy-api.yml` + `docs/superpowers/runbooks/ci-cd.md` + README pointer.

## Open follow-ups

- Postgres service container for integration tests.  
- Admin Playwright in CI.  
- Staging auto-deploy on merge to `main`.  
- Buildx cache for Docker.

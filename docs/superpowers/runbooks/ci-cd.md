# CI/CD runbook — Wave monorepo

**Date:** 2026-07-26  
**Workflows:** `.github/workflows/ci.yml`, `.github/workflows/deploy-api.yml`  
**Related:** [`deploy/lb/README.md`](../../../deploy/lb/README.md) (Fly secrets, Caddy LB stack)

## Overview

- **CI** runs on pull requests and pushes to `main`. Jobs are **path-filtered** — only apps touched by the change run.
- **CD** is **manual only** (`workflow_dispatch`). There is **no auto-deploy to production** on merge.
- **No secrets in git.** Use GitHub Actions secrets and local `.env` files.

## What CI runs

| Job | When | Steps |
|-----|------|--------|
| `changes` | Always | Path filter via `dorny/paths-filter@v3` |
| `api` | `apps/api/**` | `npm ci` → `prisma generate` → `npm test` → `npm run build` |
| `docker-api` | `apps/api/**` or `deploy/lb/Dockerfile.api` | `docker build -f deploy/lb/Dockerfile.api -t wave-api:ci .` (no push) |
| `web` | `apps/web/**` | `npm ci` → `npm run lint` → `npm run build` |
| `admin` | `apps/admin/**` | `npm ci` → `npm run lint` → `npm run build` |
| `listener` | `apps/listener/**` | `npm ci` → `npm test` |
| `creator` | `apps/creator/**` | `npm ci` → `npm test` |

**Note:** `apps/web` and `apps/admin` have no `test` script on this stack — CI runs **lint + build** only. API, listener, and creator run unit tests.

Docs-only PRs: only the `changes` job runs; app jobs are skipped and the workflow stays green.

## Path filters

Defined in `.github/workflows/ci.yml` under the `changes` job:

| Filter | Paths |
|--------|--------|
| `api` | `apps/api/**` |
| `web` | `apps/web/**` |
| `admin` | `apps/admin/**` |
| `listener` | `apps/listener/**` |
| `creator` | `apps/creator/**` |
| `docker` | `apps/api/**`, `deploy/lb/Dockerfile.api` |

## Reading job logs

1. Open the repo on GitHub → **Actions**.
2. Select the **CI** workflow run for your PR or push.
3. Expand the job that failed (`api`, `web`, etc.).
4. Open the failing step; stderr from `npm test`, `npm run build`, or `docker build` is in the log.
5. Re-run locally from the app directory (see root `README.md` **Test And Build**).

Concurrency: in-progress runs for the same ref are cancelled when a new push arrives.

## Manual Fly deploy

Workflow: **Deploy API (Fly)** (`.github/workflows/deploy-api.yml`).

### Prerequisites

1. **GitHub secret:** `FLY_API_TOKEN`  
   - Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**  
   - Value: Fly deploy token (`fly tokens create deploy` or dashboard). Never commit tokens.

2. **GitHub variable:** `FLY_APP`  
   - Repo → **Settings** → **Secrets and variables** → **Actions** → **Variables**  
   - Value: your Fly app name (e.g. `wave-api-staging`). Non-secret; may also be set as a repository secret if preferred.

3. **`deploy/lb/fly.toml`** — commit **or** generate in CI  
   - **Option A:** Commit `deploy/lb/fly.toml` copied from `deploy/lb/fly.toml.example` with your real app name (non-secret).  
   - **Option B:** Omit `fly.toml` from git; the deploy workflow copies `fly.toml.example` when missing and substitutes `wave-api-CHANGEME` with **`FLY_APP`**.  
   - Never commit tokens or Fly secrets; see `deploy/lb/README.md` for env vars and `fly secrets set`.

4. Merge or checkout the commit you want deployed; deploy uses the checked-out ref from the workflow run.

### Run deploy

1. **Actions** → **Deploy API (Fly)** → **Run workflow**  
2. Choose branch (usually `main`) → **Run workflow**  
3. If `FLY_API_TOKEN` or `FLY_APP` is missing, the job fails with a clear message.  
4. If `deploy/lb/fly.toml` is not in the branch, the workflow generates it from `fly.toml.example` and sets the app name from **`FLY_APP`**.

Deploy uses: materialize/substitute `deploy/lb/fly.toml`, then `flyctl deploy --config deploy/lb/fly.toml --remote-only`.

## Branch protection (recommended)

On `main`, enable **Require status checks** for jobs that match your merge policy, for example:

- `api` when changing the API  
- `web` / `admin` when changing those apps  
- `docker-api` when changing API or `Dockerfile.api`

Path filters mean not every job runs on every PR — required checks that did not run may show as skipped. Prefer requiring checks that apply to changed paths, or use a ruleset that matches your team’s workflow.

Do **not** enable auto-deploy on push until staging and secret rotation are defined.

## Security reminders

- No `FLY_API_TOKEN`, Clerk keys, or DB URLs in the repository.  
- CI unit tests use stubs/mocks — no live Postgres or Clerk in Actions v1.  
- Production deploy is **explicit** (`workflow_dispatch`) only.

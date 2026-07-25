# Reverse Proxy (API Edge) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden the Wave API edge: Nest trusts one proxy hop for correct `request.ip`, and `deploy/lb` Caddy adds security headers, 10 MiB body limit, upstream timeouts, and JSON gzip — without breaking bare `start:dev`.

**Architecture:** Extract a tiny `applyTrustProxy` helper used from `main.ts` when `TRUST_PROXY=true|1` (Express `trust proxy` = `1`). Extend the existing LB `Caddyfile` (keep ready health + round-robin). Document HTTPS/HSTS only for prod; set `TRUST_PROXY=true` on Compose replicas and Fly.

**Tech Stack:** NestJS, Express (`trust proxy`), Caddy 2, Docker Compose, Vitest, Fly.io docs

**Specs:** `docs/superpowers/specs/2026-07-25-reverse-proxy-design.md`

**Base branch for implementation:** `feat/load-balancing` (PR #10) — worktree recommended. Spec/plan commits may land on `feat/creator-release-parity-share-cards` docs tip first.

## Global Constraints

- API edge only — do **not** put Web/Admin/Expo behind Caddy
- Local edge stays **HTTP**; **no** `Strict-Transport-Security` on local `:80` Caddyfile
- `TRUST_PROXY` unset/false → no Express trust (day-to-day `start:dev`)
- `TRUST_PROXY=true` or `1` → `trust proxy` **numeric `1` only** (never boolean `true`)
- Caddy owns security headers — do **not** add Nest `helmet`
- Body max **10MB** at Caddy; raw audio still uses signed storage URLs
- Keep `/v1/ready` health checks (`health_timeout 5s`)
- Product brand: **Wave** in user-facing docs
- No secrets in git
- SDD: commit after each green task

## Gaps closed in this plan

1. **IP spoofing:** Exactly one trusted hop; tests prove XFF ignored when `TRUST_PROXY` off.
2. **HSTS:** Only in `Caddyfile.https.example` + Fly notes — never local HTTP.
3. **Media timeouts:** Longer `read_timeout`/`write_timeout` on `/v1/media*` handle; gzip matcher skips that path.
4. **Compose/Fly:** `TRUST_PROXY=true` next to `REQUIRE_REDIS=true`.
5. **main.ts drift:** LB worktree `main.ts` may lack CORS from creator-parity — preserve whatever CORS/`0.0.0.0` listen already exists on the implementation base; only add trust-proxy wiring.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/common/security/trust-proxy.ts` | `shouldTrustProxy` + `applyTrustProxy` |
| `apps/api/src/main.ts` | Call `applyTrustProxy` after `NestFactory.create` |
| `apps/api/test/common/trust-proxy.spec.ts` | Unit tests for helper + Express `req.ip` behavior |
| `apps/api/.env.example` | Document `TRUST_PROXY` |
| `deploy/lb/Caddyfile` | Headers, body, timeouts, gzip, media handle |
| `deploy/lb/Caddyfile.https.example` | HTTPS + HSTS sample (not mounted by default) |
| `deploy/lb/docker-compose.yml` | `TRUST_PROXY: "true"` on api services |
| `deploy/lb/.env.example` | Note `TRUST_PROXY` |
| `deploy/lb/fly.toml.example` | `TRUST_PROXY = "true"` in `[env]` |
| `deploy/lb/README.md` | Edge smoke (headers / 413 / gzip) + Fly trust-proxy / HSTS |
| Root `README.md` | One sentence under LB pointer if missing reverse-proxy mention |

---

### Task 1: Nest `TRUST_PROXY` helper + tests

**Files:**
- Create: `apps/api/src/common/security/trust-proxy.ts`
- Create: `apps/api/test/common/trust-proxy.spec.ts`
- Modify: `apps/api/src/main.ts`
- Modify: `apps/api/.env.example`

**Interfaces:**
```typescript
/** True when TRUST_PROXY is "true" or "1". */
export function shouldTrustProxy(
  env: NodeJS.ProcessEnv = process.env,
): boolean;

/**
 * When shouldTrustProxy(env), set Express trust proxy to 1 hop.
 * expressApp must be the raw Express instance (app.getHttpAdapter().getInstance()).
 */
export function applyTrustProxy(
  expressApp: { set: (key: string, value: unknown) => void },
  env: NodeJS.ProcessEnv = process.env,
): void;
```

- [ ] **Step 1: Write failing tests** in `apps/api/test/common/trust-proxy.spec.ts`:

```typescript
import express from 'express';
import request from 'supertest'; // if unavailable, use http + manual listen; prefer whatever the repo already uses for HTTP tests
import { applyTrustProxy, shouldTrustProxy } from '../../src/common/security/trust-proxy';

describe('shouldTrustProxy', () => {
  it('is false when unset', () => {
    expect(shouldTrustProxy({})).toBe(false);
  });
  it('is false when false', () => {
    expect(shouldTrustProxy({ TRUST_PROXY: 'false' })).toBe(false);
  });
  it('is true for true and 1', () => {
    expect(shouldTrustProxy({ TRUST_PROXY: 'true' })).toBe(true);
    expect(shouldTrustProxy({ TRUST_PROXY: '1' })).toBe(true);
  });
});

describe('applyTrustProxy + req.ip', () => {
  it('ignores X-Forwarded-For when trust disabled', async () => {
    const app = express();
    applyTrustProxy(app, {});
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const res = await request(app)
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(res.body.ip).not.toBe('203.0.113.10');
  });

  it('uses X-Forwarded-For client when trust proxy is 1', async () => {
    const app = express();
    applyTrustProxy(app, { TRUST_PROXY: 'true' });
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const res = await request(app)
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(res.body.ip).toBe('203.0.113.10');
  });
});
```

If `supertest` is not a dependency, either add it as a **devDependency** of `apps/api` or use Nest testing module / raw `http` server — prefer **supertest** if already present (`npm ls supertest` in `apps/api`). Alternative without supertest: assert `app.get('trust proxy') === 1` after `applyTrustProxy` and `undefined`/falsy when disabled (weaker but acceptable); still keep the XFF integration test if possible.

- [ ] **Step 2: Run** `cd apps/api && npx vitest run test/common/trust-proxy.spec.ts` — expect FAIL (module missing)

- [ ] **Step 3: Implement** `trust-proxy.ts`:

```typescript
export function shouldTrustProxy(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const v = env.TRUST_PROXY;
  return v === 'true' || v === '1';
}

export function applyTrustProxy(
  expressApp: { set: (key: string, value: unknown) => void },
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (shouldTrustProxy(env)) {
    expressApp.set('trust proxy', 1);
  }
}
```

Wire `main.ts` **immediately after** `NestFactory.create` (before listen):

```typescript
import { applyTrustProxy } from './common/security/trust-proxy';
// ...
const app = await NestFactory.create(AppModule);
applyTrustProxy(app.getHttpAdapter().getInstance());
// existing CORS / pipes / prefix / listen unchanged
```

Document in `apps/api/.env.example`:

```bash
# TRUST_PROXY=true — trust 1 reverse-proxy hop (Caddy/Fly). Required in deploy/lb and prod.
# Leave unset for bare npm run start:dev so request.ip is the direct peer.
# TRUST_PROXY=true
```

- [ ] **Step 4: Run** `npx vitest run test/common/trust-proxy.spec.ts` — expect PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/common/security/trust-proxy.ts apps/api/src/main.ts apps/api/test/common/trust-proxy.spec.ts apps/api/.env.example
git commit -m "feat(api): trust one proxy hop when TRUST_PROXY is set"
```

---

### Task 2: Harden local Caddyfile + Compose `TRUST_PROXY`

**Files:**
- Modify: `deploy/lb/Caddyfile`
- Modify: `deploy/lb/docker-compose.yml` — add `TRUST_PROXY: "true"` under `environment` for `&api_env`
- Modify: `deploy/lb/.env.example` — comment that Compose sets `TRUST_PROXY`
- Modify: `deploy/lb/README.md` — edge smoke subsection

**Interfaces / target Caddyfile** (replace entire file; keep ready health):

```caddy
:80 {
	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		X-Frame-Options "DENY"
		# No Strict-Transport-Security on local HTTP
	}

	request_body {
		max_size 10MB
	}

	@media path /v1/media /v1/media/*

	handle @media {
		reverse_proxy api-a:3000 api-b:3000 {
			lb_policy round_robin
			health_uri /v1/ready
			health_interval 5s
			health_timeout 5s
			transport http {
				dial_timeout 5s
				response_header_timeout 30s
				read_timeout 120s
				write_timeout 120s
			}
		}
	}

	handle {
		encode gzip
		reverse_proxy api-a:3000 api-b:3000 {
			lb_policy round_robin
			health_uri /v1/ready
			health_interval 5s
			health_timeout 5s
			transport http {
				dial_timeout 5s
				response_header_timeout 30s
				read_timeout 60s
				write_timeout 60s
			}
		}
	}
}
```

If Caddy rejects `path /v1/media /v1/media/*`, use `path /v1/media*` (single matcher) — verify with `docker compose … config` / Caddy start logs.

Compose snippet (add one line to existing `&api_env`):

```yaml
TRUST_PROXY: "true"
```

README — add **Edge hardening smoke** after existing smoke checklist:

```markdown
## Edge hardening smoke

```bash
# Security headers (expect nosniff / DENY / no-referrer; must NOT include Strict-Transport-Security)
curl -sS -D - http://localhost:3000/v1/health -o NUL

# Oversized body → 413 (PowerShell-friendly: file larger than 10MB)
# bash: dd if=/dev/zero bs=1M count=11 | curl -sS -D - -X POST http://localhost:3000/v1/health --data-binary @- -o /dev/null

# Gzip (JSON): look for Content-Encoding: gzip when Accept-Encoding includes gzip
curl -sS -D - -H "Accept-Encoding: gzip" http://localhost:3000/v1/health -o NUL
```
```

Note in README: media uploads use signed storage URLs; Caddy 10MB limit applies to API request bodies only.

- [ ] **Step 1: Update Caddyfile + compose + .env.example**

- [ ] **Step 2: Validate Caddy config** (Docker required):

```bash
docker run --rm -v "${PWD}/deploy/lb/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2 caddy validate --config /etc/caddy/Caddyfile
```

On Windows PowerShell from repo root:

```powershell
docker run --rm -v "${PWD}/deploy/lb/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2 caddy validate --config /etc/caddy/Caddyfile
```

Expected: `Valid configuration` (or equivalent success). Fix syntax until valid.

- [ ] **Step 3: Update README smoke section**

- [ ] **Step 4: Commit**

```bash
git add deploy/lb/Caddyfile deploy/lb/docker-compose.yml deploy/lb/.env.example deploy/lb/README.md
git commit -m "feat(deploy): harden LB Caddy headers, body limit, timeouts, gzip"
```

---

### Task 3: Prod HTTPS example + Fly `TRUST_PROXY` docs

**Files:**
- Create: `deploy/lb/Caddyfile.https.example`
- Modify: `deploy/lb/fly.toml.example` — `[env] TRUST_PROXY = "true"`
- Modify: `deploy/lb/README.md` — HTTPS/HSTS + `TRUST_PROXY` in Fly secrets/env table
- Modify: `README.md` (repo root) — optional one line that LB Caddy also applies reverse-proxy hardening (headers/body/trust)

**Caddyfile.https.example** (not used by Compose; documentation only):

```caddy
# Example only — replace {$WAVE_API_HOST} and wire certificates per your host.
# Do NOT mount this as the local Compose Caddyfile.

{$WAVE_API_HOST} {
	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		X-Frame-Options "DENY"
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
	}

	request_body {
		max_size 10MB
	}

	@media path /v1/media*

	handle @media {
		reverse_proxy api-a:3000 api-b:3000 {
			lb_policy round_robin
			health_uri /v1/ready
			health_interval 5s
			health_timeout 5s
			transport http {
				dial_timeout 5s
				response_header_timeout 30s
				read_timeout 120s
				write_timeout 120s
			}
		}
	}

	handle {
		encode gzip
		reverse_proxy api-a:3000 api-b:3000 {
			lb_policy round_robin
			health_uri /v1/ready
			health_interval 5s
			health_timeout 5s
			transport http {
				dial_timeout 5s
				response_header_timeout 30s
				read_timeout 60s
				write_timeout 60s
			}
		}
	}
}
```

Fly `[env]` add:

```toml
TRUST_PROXY = "true"
```

README Fly table: add `TRUST_PROXY` | `true` | trust Fly’s proxy hop for `request.ip`.  
Add short **HTTPS / HSTS** note: Fly `force_https = true` terminates TLS; if self-hosting Caddy HTTPS, use `Caddyfile.https.example` and set `API_PUBLIC_URL=https://…`. Clerk webhook URLs must use that HTTPS origin.

- [ ] **Step 1: Add Caddyfile.https.example + fly.toml.example env**

- [ ] **Step 2: README + root README pointer**

- [ ] **Step 3: Commit**

```bash
git add deploy/lb/Caddyfile.https.example deploy/lb/fly.toml.example deploy/lb/README.md README.md
git commit -m "docs(deploy): HTTPS/HSTS example and TRUST_PROXY on Fly"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Nest trust 1 hop via `TRUST_PROXY` | 1 |
| Unit tests XFF on/off | 1 |
| `.env.example` | 1 |
| Caddy headers (no local HSTS) | 2 |
| Body 10MB | 2 |
| Timeouts + media longer read | 2 |
| Gzip JSON (not media path) | 2 |
| Compose `TRUST_PROXY` | 2 |
| README edge smoke | 2 |
| HTTPS example + HSTS | 3 |
| Fly `TRUST_PROXY` | 3 |
| No Nest helmet / no Web behind Caddy | constraints |

## Self-review notes

- No TBD placeholders; Caddy path matcher has a fallback note if validate fails.
- `applyTrustProxy` signature is stable across tasks.
- Manual Compose full `up` is optional if Docker validate + unit tests pass; prefer running edge smoke when Docker is available.

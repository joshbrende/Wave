# API Gateway (Lightweight Edge) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a lightweight API gateway on the existing Caddy edge: only `/v1/*` is public, every response carries `X-Request-Id`, and `deploy/lb` documents the surface→prefix map — without Kong or edge auth.

**Architecture:** Nest `RequestIdMiddleware` (validate/echo/generate UUID). Extend `deploy/lb/Caddyfile` (+ HTTPS example) so non-`/v1` paths 404 and request ids are injected when missing. Keep reverse-proxy harden + LB ready health unchanged.

**Tech Stack:** NestJS middleware, `node:crypto` `randomUUID`, Caddy 2, Vitest, Docker `caddy validate`

**Specs:** `docs/superpowers/specs/2026-07-25-api-gateway-design.md`

**Base branch for implementation:** `feat/reverse-proxy` (PR #11) — worktree recommended.

## Global Constraints

- No Kong/Apigee/KrakenD — Caddy + Nest only
- **No edge JWT / partner-key validation** — Nest guards unchanged
- Edge allows **`/v1/*` only**; other paths **404**
- Request id: honor safe inbound `X-Request-Id` else UUID; charset `[A-Za-z0-9._\-:]`, max **128** chars
- Do **not** remove reverse-proxy headers / 10MB body / gzip / media timeouts / `TRUST_PROXY`
- Local HTTP: still **no HSTS**
- Product brand: **Wave** in user-facing docs
- No secrets in git
- SDD: commit after each green task

## Gaps closed in this plan

1. Probes stay under `/v1/health` and `/v1/ready` — allowed by `/v1/*`.
2. Invalid/spoofed request ids rejected by Nest charset/length rules.
3. Caddy request-id: if template injection is awkward, Nest alone still guarantees response header; prefer both.
4. 404 body: JSON `{"statusCode":404,"message":"Not Found"}` at Caddy for consistency.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/common/middleware/request-id.middleware.ts` | Validate / generate / set `X-Request-Id` |
| `apps/api/src/app.module.ts` | Apply middleware globally |
| `apps/api/test/common/request-id.middleware.spec.ts` | Unit tests |
| `deploy/lb/Caddyfile` | `/v1/*` gate + optional request-id + existing harden |
| `deploy/lb/Caddyfile.https.example` | Same gate + HSTS (unchanged HTTPS policy) |
| `deploy/lb/README.md` | Gateway section + surface map + smoke |
| `README.md` | One-line gateway pointer |

---

### Task 1: Nest RequestIdMiddleware

**Files:**
- Create: `apps/api/src/common/middleware/request-id.middleware.ts`
- Create: `apps/api/test/common/request-id.middleware.spec.ts`
- Modify: `apps/api/src/app.module.ts` — `NestModule.configure` apply to `*` (compose with existing `InstanceHeaderMiddleware` if present; order: request-id first)

**Interfaces:**
```typescript
import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_MAX_LEN = 128;
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._\-:]+$/;

export function normalizeRequestId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const id = raw.trim();
  if (!id || id.length > REQUEST_ID_MAX_LEN) return undefined;
  if (!REQUEST_ID_PATTERN.test(id)) return undefined;
  return id;
}

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = normalizeRequestId(req.headers[REQUEST_ID_HEADER]);
    const id = incoming ?? randomUUID();
    (req as Request & { requestId?: string }).requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  }
}
```

Wire in `AppModule` (match existing middleware style in this branch):

```typescript
consumer.apply(RequestIdMiddleware).forRoutes('*');
// then existing InstanceHeaderMiddleware if any
```

- [ ] **Step 1: Write failing tests**

```typescript
import { RequestIdMiddleware, normalizeRequestId } from '../../src/common/middleware/request-id.middleware';

describe('normalizeRequestId', () => {
  it('accepts safe ids', () => {
    expect(normalizeRequestId('abc-123')).toBe('abc-123');
  });
  it('rejects empty, too long, bad charset', () => {
    expect(normalizeRequestId('')).toBeUndefined();
    expect(normalizeRequestId('x'.repeat(129))).toBeUndefined();
    expect(normalizeRequestId('bad id')).toBeUndefined();
    expect(normalizeRequestId('evil\n')).toBeUndefined();
  });
});

describe('RequestIdMiddleware', () => {
  it('echoes valid inbound header', () => {
    const mw = new RequestIdMiddleware();
    const req = { headers: { 'x-request-id': 'client-id-1' } } as any;
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => { headers[k] = v; } } as any;
    mw.use(req, res, () => undefined);
    expect(headers['X-Request-Id']).toBe('client-id-1');
    expect(req.requestId).toBe('client-id-1');
  });

  it('generates UUID when missing/invalid', () => {
    const mw = new RequestIdMiddleware();
    const req = { headers: { 'x-request-id': 'not valid' } } as any;
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => { headers[k] = v; } } as any;
    mw.use(req, res, () => undefined);
    expect(headers['X-Request-Id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
```

- [ ] **Step 2:** `cd apps/api && npx vitest run test/common/request-id.middleware.spec.ts` — FAIL

- [ ] **Step 3: Implement middleware + AppModule wire**

- [ ] **Step 4:** Tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/common/middleware/request-id.middleware.ts apps/api/src/app.module.ts apps/api/test/common/request-id.middleware.spec.ts
git commit -m "feat(api): echo or generate X-Request-Id on every response"
```

---

### Task 2: Caddy `/v1/*` gate + request-id + docs

**Files:**
- Modify: `deploy/lb/Caddyfile`
- Modify: `deploy/lb/Caddyfile.https.example`
- Modify: `deploy/lb/README.md`
- Modify: `README.md` (root)

**Target behavior (integrate with existing harden — do not drop headers/body/gzip/media timeouts):**

```caddy
:80 {
	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		X-Frame-Options "DENY"
	}

	request_body {
		max_size 10MB
	}

	# Gateway: only versioned API
	handle /v1/* {
		# Request id: set if missing (adjust to validated Caddy syntax)
		# Example pattern — implementer must `caddy validate`:
		# @hasId header X-Request-Id *
		# request_header @hasId X-Request-Id {http.request.header.X-Request-Id}
		# request_header X-Request-Id {http.request.uuid}  # only when absent — use map/vars as needed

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

	handle {
		header Content-Type "application/json"
		respond `{"statusCode":404,"message":"Not Found"}` 404
	}
}
```

If nested `handle` inside `/v1/*` is invalid, flatten: match `@api path /v1/*` for reverse_proxy and a final catch-all 404 — **must** keep media timeout split.

Request-id at Caddy is **best-effort**. If validate fails for uuid injection, ship path-gate only and rely on Nest middleware (document in README). Do not block the task on Caddy uuid syntax.

Mirror the `/v1/*` gate + 404 in `Caddyfile.https.example` (keep HSTS there).

**README — API gateway section:**

```markdown
## API gateway (lightweight)

Public edge accepts **`/v1/*` only** (other paths → 404 JSON). Responses include **`X-Request-Id`** (Nest always sets; send your own id to correlate clients).

### Surface → prefix map

| Surface | Prefixes under `/v1` |
|---------|----------------------|
| Probes | `/health`, `/ready` |
| Listener | `/catalog`, `/charts`, `/listener`, `/playback`, … |
| Client | creator catalog/claims/upload/share-cards |
| Admin | `/admin`, commission admin |
| Partner | `/partner` |
| Media | `/media*` (longer proxy timeouts) |

Auth remains on Nest (Clerk JWT / partner API keys) — not at Caddy.

### Gateway smoke

curl -sS -D - http://localhost:3000/ -o -
# expect 404 JSON, no Nest body from a real route

curl -sS -D - http://localhost:3000/v1/health -o -
# expect 200 + X-Request-Id

curl -sS -D - -H "X-Request-Id: smoke-test-1" http://localhost:3000/v1/health -o -
# expect X-Request-Id: smoke-test-1
```

Root README: one sentence that `deploy/lb` also acts as a lightweight API gateway (`/v1` only + request ids).

- [ ] **Step 1: Edit Caddyfiles**

- [ ] **Step 2: Validate**

```powershell
docker run --rm -v "${PWD}/deploy/lb/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2 caddy validate --config /etc/caddy/Caddyfile
docker run --rm -v "${PWD}/deploy/lb/Caddyfile.https.example:/etc/caddy/Caddyfile:ro" -e WAVE_API_HOST=api.example.com caddy:2 caddy validate --config /etc/caddy/Caddyfile
```

(If HTTPS example needs a concrete host without env, replace `{$WAVE_API_HOST}` with `api.example.com` in the example file for validate, or document validate-local-only for `:80`.)

- [ ] **Step 3: README updates**

- [ ] **Step 4: Commit**

```bash
git add deploy/lb/Caddyfile deploy/lb/Caddyfile.https.example deploy/lb/README.md README.md
git commit -m "feat(deploy): Caddy /v1-only gateway gate and request-id docs"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Nest request-id middleware + tests | 1 |
| `/v1/*` only at edge | 2 |
| 404 JSON for other paths | 2 |
| Surface map docs | 2 |
| HTTPS example mirrored | 2 |
| No edge auth / no Kong | constraints |

## Self-review notes

- Caddy request-id injection is explicitly best-effort with Nest fallback.
- Nested handle syntax has a flatten fallback.
- No TBD left for implementers beyond validate-driven Caddy tweaks called out above.

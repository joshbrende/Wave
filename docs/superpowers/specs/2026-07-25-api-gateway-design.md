# API gateway (lightweight edge) — Admin · Client · Listener

**Date:** 2026-07-25  
**Status:** Approved for planning (recommended defaults locked — proceed)  
**Surfaces:** Admin, Client, Listener, Partner hit **one** public API origin  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Depends on:** Reverse proxy ([`2026-07-25-reverse-proxy-design.md`](./2026-07-25-reverse-proxy-design.md) / PR #11) and load balancing ([`2026-07-24-load-balancing-design.md`](./2026-07-24-load-balancing-design.md) / PR #10)  
**Related:** Rate limiting stays in Nest; gateway does **not** duplicate JWT/API-key auth

## Goal

Ship a **lightweight API gateway profile** on the existing Caddy edge so that:

1. Only the versioned public API (`/v1/*`) is reachable through the edge; other paths get **404**.  
2. Every request gets a stable **`X-Request-Id`** (edge injects if missing; Nest echoes on the response).  
3. Ops have a clear **surface → route-prefix map** (Listener / Client / Admin / Partner / probes) without introducing Kong/Apigee.  
4. Day-to-day bare `npm run start:dev` stays unchanged (gateway behaviors are edge + optional Nest middleware).

## Non-goals (this slice)

- Full API gateway products (Kong, AWS API Gateway, Apigee, KrakenD)  
- Edge JWT / Clerk session validation (Nest `ClerkAuthGuard` / partner keys remain source of truth)  
- Edge rate limiting (Nest + Redis already own this)  
- GraphQL federation, request aggregation, or multi-service routing (still one Nest)  
- Putting Web/Admin/Expo behind the gateway  
- Changing `/v1` versioning or introducing `/v2`

## Decisions (locked — recommended)

| Decision | Choice |
|----------|--------|
| Product shape | **Lightweight gateway on Caddy + thin Nest middleware** (not a new product) |
| Public prefix | Allow **`/v1/*` only** at the edge; everything else **404** |
| Auth | **Nest only** — gateway does not verify Clerk or partner keys |
| Correlation | **`X-Request-Id`**: honor inbound if present (non-empty, ≤128 chars, printable); else generate UUID at Caddy/Nest |
| Surface map | Document route-prefix ownership in `deploy/lb` README (or small `API-GATEWAY.md`) |
| Base branch | Implement on **`feat/reverse-proxy`** (after #11) |

## Approaches considered

1. **Caddy path gate + Nest request-id (recommended)** — fits one Nest, builds on #10/#11, YAGNI.  
2. **External gateway (Kong / etc.)** — ops weight and duplication of rate-limit/auth; defer until multi-service.  
3. **Nest-only “gateway module”** — no edge path enforcement; clients could still hit unexpected ports/paths when misconfigured.

## Architecture

```text
  Admin / Client / Listener / Partner
              │
              ▼
        Caddy (gateway + reverse proxy)
          • allow /v1/* only → 404 else
          • X-Request-Id (inject if missing)
          • existing harden (headers, 10MB, gzip, timeouts)
          • LB → api-a / api-b (/v1/ready)
              │
              ▼
           Nest /v1
          • RequestIdMiddleware (echo / generate)
          • Clerk / partner guards (unchanged)
          • rate limit / cache (unchanged)
```

## Gaps closed

| Gap | Resolution |
|-----|------------|
| “Gateway” vs reverse-proxy overlap | Reverse proxy = TLS/headers/body/timeouts/IP trust. Gateway = **public surface control** + **correlation id** + **route map**. Same Caddyfile, additive handles |
| Health probes blocked by `/v1/*` only | Probes are already under `/v1/health` and `/v1/ready` — allowed. No bare `/health` at edge |
| Spoofed / huge request ids | Accept only safe tokens: trim, length ≤128, charset `[A-Za-z0-9._\-:]`; otherwise generate new UUID |
| Double UUID (Caddy + Nest) | Nest prefers inbound `X-Request-Id` if valid; else generates. Response always sets the chosen id |
| Partner vs listener confusion | Docs table maps prefixes; no separate upstreams until services split |
| Auth at edge temptation | Explicit non-goal — avoids dual JWT verification bugs with Clerk |

## Caddy gateway rules (extend `deploy/lb/Caddyfile`)

Preserve existing header / body / encode / media timeout / reverse_proxy blocks. Wrap upstreaming so:

1. **`handle /v1/*`** — existing reverse_proxy (+ media matcher as today).  
2. **`handle`** — `respond 404` (plain or JSON `{"statusCode":404,"message":"Not Found"}` — pick JSON for consistency with Nest).

Inject request id (Caddy v2):

```caddy
# Prefer client id when present; otherwise use request UUID
header_up X-Request-Id {header.X-Request-Id}
# If empty, Caddy templates: use {http.request.uuid} via request_header or map —
```

Implementation note for the plan: use a small `map` / `request_header` pattern that sets `X-Request-Id` to `{http.request.uuid}` when the header is absent, then `header_up` that value. Exact Caddyfile must pass `caddy validate`. Also **`header X-Request-Id ...`** on the response so clients see it even if Nest is down (optional; Nest middleware is the source of truth when API responds).

Local HTTP still **no HSTS**. HTTPS example gets the same `/v1/*` gate + request-id.

## Nest request-id middleware

| Item | Spec |
|------|------|
| File | `apps/api/src/common/middleware/request-id.middleware.ts` |
| Apply | Global via `AppModule.configure` (same pattern as instance-header) |
| Read | `x-request-id` header (case-insensitive) |
| Validate | non-empty after trim; length ≤ 128; `/^[A-Za-z0-9._\-:]+$/` |
| Else | `randomUUID()` from `node:crypto` |
| Write | `res.setHeader('X-Request-Id', id)`; attach `req.requestId` (typed augmentation optional) |
| Env | Always on (cheap). No flag required |

**Tests:** invalid/missing → UUID shape; valid inbound → echoed; response header set.

Do **not** log the full Authorization header when logging request ids later.

## Surface → prefix map (document)

| Surface | Typical prefixes under `/v1` | Auth |
|---------|------------------------------|------|
| Probes | `/health`, `/ready` | none |
| Listener | `/catalog`, `/charts`, `/listener`, `/playback`, `/commission` (public) | Clerk listener / public GETs |
| Client (creator) | `/catalog` creator routes, `/claims`, `/creator`, upload intents | Clerk creator |
| Admin | `/admin`, `/commission` admin | Clerk + `ADMIN` |
| Partner | `/partner` (ingest) | Partner API key |
| Media | `/media` (if present) | signed URL / auth per route |

This is documentation + edge `/v1` enclosure — not new Nest routers.

## Env / Compose / Fly

| Change | Detail |
|--------|--------|
| Compose / Fly | No new required env for request-id |
| README | “API gateway” subsection: `/v1` only, `X-Request-Id`, link surface map |
| Root README | One line under LB/proxy pointer |

## Testing

1. **Unit:** request-id middleware — missing / valid / invalid / too long.  
2. **Caddy validate** on updated Caddyfile (+ https example).  
3. **Manual:** `curl http://localhost:3000/` → 404; `curl /v1/health` → 200 + `X-Request-Id`; echo custom id.  
4. Regression: reverse-proxy headers/body/gzip behavior unchanged.

## Risks

| Risk | Mitigation |
|------|------------|
| Accidental lockout of a non-`/v1` probe | Keep probes under `/v1`; document |
| Caddy request-id syntax quirks | Validate in Docker; Nest always ensures response header |
| Overbuilding toward Kong | Explicit non-goals |

## Implementation order

1. Nest `RequestIdMiddleware` + tests.  
2. Caddy `/v1/*` only + request-id injection; validate; README surface map + smoke.  
3. Mirror rules in `Caddyfile.https.example`; root README one-liner.

## Open follow-ups

- Per-prefix body limits (partner ingest vs JSON).  
- Edge API-key allowlist IP for partners.  
- Dedicated gateway product if/when services split.

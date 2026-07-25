# Reverse proxy (API edge) — Admin · Client · Listener

**Date:** 2026-07-25  
**Status:** Approved for planning (design locked in brainstorming)  
**Surfaces:** Admin, Client, Listener call **one** public API origin (the edge)  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Depends on:** Load balancing ([`2026-07-24-load-balancing-design.md`](./2026-07-24-load-balancing-design.md) / PR #10 `feat/load-balancing`) — extend existing Caddy, do not invent a second edge  
**Related:** Rate limiting ([`2026-07-24-rate-limiting-coverage-design.md`](./2026-07-24-rate-limiting-coverage-design.md)) — anonymous buckets use `request.ip`

## Goal

Harden the **API reverse-proxy edge** so that:

1. Caddy terminates the public hop (local HTTP; prod HTTPS documented) with security headers, body limits, timeouts, and gzip for JSON.  
2. Nest **trusts the proxy hop** so `request.ip` (and thus rate limits) reflects the real client, not Caddy.  
3. Day-to-day `npm run start:dev` without Caddy stays unchanged when `TRUST_PROXY` is unset.

## Non-goals (this slice)

- Putting Next Admin/Web or Expo Metro behind Caddy  
- Local HTTPS / mkcert  
- CDN, WAF, bot fight, Caddy-level rate limits  
- WebSockets / sticky sessions  
- Nest `helmet` as a second header source (Caddy owns edge headers)  
- Changing media signed-URL flow (uploads still go client → object storage via signed PUT)

## Decisions (locked)

| Decision | Choice |
|----------|--------|
| Scope | **API only** — extend `deploy/lb` Caddy |
| Approach | Harden existing LB Caddy + Nest trust proxy (not a new `deploy/proxy` stack) |
| Local TLS | **HTTP** (`:80` published as host `:3000`) |
| Prod TLS | Document HTTPS termination at **Fly / Caddy**; HSTS only on HTTPS |
| Client IP | Nest `TRUST_PROXY=true` → Express trust **1 hop**; use `request.ip` |
| Hardening | Practical baseline: headers + body limit + upstream timeouts + gzip JSON |

## Architecture

```text
  Admin / Client / Listener
            │  HTTP local · HTTPS prod
            ▼
     Caddy (edge)
       headers · body max · timeouts · gzip(JSON)
       X-Forwarded-For / X-Forwarded-Proto
            │
     ┌──────┴──────┐
     ▼             ▼
  api-a:3000    api-b:3000
     TRUST_PROXY=true → req.ip = client
```

Signed media and env URLs continue to use **`API_PUBLIC_URL`** = public edge origin (unchanged from LB).

## Gaps closed in this design

| Gap | Resolution |
|-----|------------|
| Without trust proxy, all clients share Caddy’s IP for rate limits | Require `TRUST_PROXY=true` in LB Compose and Fly runbook; Nest sets Express `trust proxy` to `1` |
| HSTS on local HTTP breaks future HTTPS / browsers cache HSTS | **Do not** send `Strict-Transport-Security` on local `:80` Caddyfile; document HSTS only in prod HTTPS snippet |
| Large body through Caddy vs signed uploads | Default Caddy `request_body` max **10 MiB** (JSON/API). Media bytes: client uses **signed PUT/GET** to storage; Nest media proxy paths (if any) get a **longer read timeout**, not a huge body limit |
| Gzip on audio/images wastes CPU | `encode gzip` only for compressible types (e.g. `application/json`, `text/*`); exclude `/v1/media*` (and similar) via matcher |
| Stacking on dirty main / creator-parity without LB files | Implementation branch bases on **`feat/load-balancing`** (or merge #10 first). Spec may land on creator-parity docs tip |
| BFF → Nest IP collapse | Unchanged policy from rate-limit design: authenticated BFF must forward Clerk bearer. Optional: BFF→edge still fine with 1-hop trust at Nest when only Caddy is the trusted hop |
| Duplicate headers if Nest also sets them | **Caddy only** for security headers in this slice |
| Fly already proxies | Set `TRUST_PROXY=true` on Fly machines; document that Fly is the trusted hop (same 1-hop model) |

## Caddy edge (extend `deploy/lb/Caddyfile`)

### Local (HTTP) requirements

| Concern | Spec |
|---------|------|
| Upstream | Keep `reverse_proxy api-a:3000 api-b:3000` + `health_uri /v1/ready` + `health_timeout 5s` |
| Forwarded headers | Rely on Caddy defaults (`X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`); do not strip client-supplied spoofed values from untrusted internet — Nest trusts **only one** hop |
| Security headers | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` (or `strict-origin-when-cross-origin`), `X-Frame-Options: DENY` (API is not framed). **No HSTS** on local HTTP |
| Body | `request_body` max **10MB** |
| Timeouts | Upstream dial ~5s; response header ~30s; for long media responses through Nest, raise read/write idle as needed in `transport` (document chosen values in README) |
| Compression | Gzip for JSON/`text/*` only |

### Prod HTTPS (docs + optional `Caddyfile.https.example`)

- Terminate TLS at Fly HTTP service **or** Caddy `https://` site block.  
- Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` **only** on HTTPS.  
- `API_PUBLIC_URL=https://…`, Clerk webhook / allowed origins use that host.  
- Same headers / body / gzip / ready health as local.

## Nest trust proxy

| Env | Behavior |
|-----|----------|
| `TRUST_PROXY` unset / `false` | No Express trust proxy — `request.ip` is the direct peer (correct for bare `start:dev`) |
| `TRUST_PROXY=true` (or `1`) | `app.set('trust proxy', 1)` on the Express instance **before** listen |

LB Compose and Fly examples set `TRUST_PROXY=true` alongside `REQUIRE_REDIS=true`.

**Tests:** With trust enabled, a request whose peer is loopback/private and `X-Forwarded-For: 203.0.113.10` yields `request.ip` of `203.0.113.10` (or the leftmost trusted client per Express rules for 1 hop). With trust disabled, spoofed `X-Forwarded-For` must **not** change `request.ip`.

Do **not** set `trust proxy` to `true` (boolean all hops) — that accepts client-spoofed chains.

## Surfaces / env

| Surface | Change |
|---------|--------|
| Listener / Web / Admin | None beyond existing LB public URL |
| Partner webhooks / Clerk | Public edge HTTPS URL in prod docs |
| `.env.example` | Document `TRUST_PROXY` |

CORS stays application-level (`CORS_ORIGINS` / existing `main.ts` behavior) — not reimplemented in Caddy.

## Testing

1. **Unit:** trust-proxy bootstrap — XFF respected only when `TRUST_PROXY=true`.  
2. **Guard/integration:** rate-limit identity uses `request.ip` under trusted XFF (optional if unit covers IP).  
3. **Manual Compose smoke:** `curl -D -` through `:3000` shows security headers; oversized body → 413; JSON responses may be `Content-Encoding: gzip` when client accepts it; `/v1/ready` still healthy.  
4. Regression: `TRUST_PROXY` unset — existing API tests / single-process boot unchanged.

## Risks

| Risk | Mitigation |
|------|------------|
| Open trust proxy → IP spoofing | Exactly **1** hop; only enable behind Caddy/Fly |
| HSTS on HTTP | Omit locally; HTTPS-only docs |
| Media timeouts via Nest | Longer upstream read for media matchers; prefer signed direct storage |
| Body 10MB too small for rare JSON | Document; raise deliberately if a route needs it — not for raw audio |
| Spec on tip without LB merge | Implement on `feat/load-balancing` base |

## Implementation order

1. Nest `TRUST_PROXY` + unit tests + `.env.example`.  
2. Harden `deploy/lb/Caddyfile` + README smoke (headers, 413, gzip).  
3. Prod HTTPS / HSTS / Fly `TRUST_PROXY` notes (+ optional `Caddyfile.https.example`).  
4. Root README one-liner if needed.

## Open follow-ups

- Path-route Web/Admin on the same Caddy later.  
- CDN / media edge.  
- Optional request-id at Caddy (`X-Request-Id`) correlated with Nest logs.

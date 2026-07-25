# CDN / media edge — Admin · Client · Listener

**Date:** 2026-07-25  
**Status:** Approved for planning (recommended defaults locked — proceed)  
**Surfaces:** Listener / Client playback & artwork; Admin/Client upload still signed PUT  
**Spine:** [`2026-07-23-admin-client-listener-architecture.md`](./2026-07-23-admin-client-listener-architecture.md)  
**Depends on:** API gateway / reverse proxy / LB (`deploy/lb`) for **JSON API** origin; object storage (R2 / in-memory) for bytes  
**Related:** Response caching (signed URL TTL must stay **>** max JSON cache TTL); offline/HLS DRM remains Phase 5+ ([`2026-07-23-offline-listening-design.md`](./2026-07-23-offline-listening-design.md))

## Goal

Separate **media delivery** from the Nest/Caddy JSON edge:

1. Document and wire an optional **`MEDIA_CDN_BASE_URL`** so signed **GET** URLs for audio/artwork can target a CDN / R2 custom domain instead of the API or raw R2 S3 endpoint.  
2. Keep Nest as the **signer** (short-lived URLs); CDN only caches/serves authorized GETs.  
3. Leave day-to-day local **in-memory** media on `API_PUBLIC_URL` unchanged when CDN env is unset.  
4. Do **not** put `/v1` JSON behind a CDN (Redis response cache + Nest remain origin for API).

## Non-goals (this slice)

- Full HLS packaging / FairPlay / Widevine (Phase 5+)  
- CDN in front of Nest JSON API  
- Making artwork world-readable without signatures (v1 still signed GET)  
- Changing upload flow (client → signed **PUT** to R2 or Nest direct-upload token)  
- WAF / bot fight product  
- Observability dashboards (follow-up after this stack)

## Decisions (locked — recommended)

| Decision | Choice |
|----------|--------|
| Scope | **Media edge blueprint + thin code** — env + helpers + R2 GET-presign client + docs |
| CDN vendor docs | **Cloudflare R2** S3-compatible GET endpoint as primary; Worker/custom-domain for private objects as follow-up |
| What goes on CDN | Signed **GET** audio/artwork object URLs only |
| What stays on API edge | All `/v1` JSON; health/ready; Clerk; rate limits |
| Local default | `MEDIA_CDN_BASE_URL` **unset** — in-memory / direct R2 presign as today |
| Auth model | Keep **presigned query URLs** (no signed-cookie gateway in v1) |
| Base branch | **`feat/api-gateway`** (PR #12) |

## Approaches considered

1. **Optional `MEDIA_CDN_BASE_URL` for GET presign endpoint (recommended)** — sign with the host clients call; no broken host rewrite.  
2. **Public bucket + long cache for artwork only** — weaker for audio scrapers; defer.  
3. **Proxy all media through Nest forever** — simple local, expensive at scale; keep as fallback for in-memory only.

## Architecture

```text
  Listener / Client
       │  JSON /v1 ──────────────────► Caddy API edge → Nest
       │
       │  Nest signs GET with MEDIA_CDN_BASE_URL endpoint (when set)
       ▼
  S3-compatible media host  (R2 API or SigV4-capable edge)
       ▼
  Object storage (R2 bucket)
```

Upload path unchanged: signed PUT → R2 (or Nest `/v1/media/direct/:token` for in-memory).

## Gaps closed

| Gap | Resolution |
|-----|------------|
| JSON cache embeds short-lived media URLs | Keep signing TTL **≥ 5 minutes** default (already ~900s in `MediaService`); never lower below response-cache max (60s) without revisiting cache design |
| **Host rewrite after presign breaks SigV4** | Do **not** string-replace hosts on a URL signed for `*.r2.cloudflarestorage.com`. When `MEDIA_CDN_BASE_URL` is set, build GET presigns with an S3 client whose **`endpoint` is that base** (same credentials/bucket) so `Host` matches the signature |
| Cloudflare “custom domain” vs S3 API | v1 documents **S3-compatible public media endpoint** (R2 S3 API hostname or a domain that terminates S3 SigV4). Pure HTTP CDN in front of private objects without Worker auth is a **follow-up** |
| In-memory local | Ignore `MEDIA_CDN_BASE_URL` for memory adapter; PUTs still use `API_PUBLIC_URL` |
| Double caching (CDN + Redis JSON) | CDN/edge caches **bytes**; Redis caches **JSON metadata** — orthogonal |
| Putting API behind CDN | Explicit non-goal — breaks auth, rate-limit IP, ready probes |

## Code changes

### Helper

`apps/api/src/media/media-cdn-url.ts` (pure URL/env helpers — no AWS SDK):

```typescript
/** Trim trailing slash; return undefined if empty/whitespace. */
export function normalizeMediaCdnBase(
  raw: string | undefined,
): string | undefined;

/**
 * True when signed URLs should use the CDN/S3-compatible public endpoint.
 * Memory URLs never use CDN.
 */
export function shouldUseMediaCdnBase(
  cdnBase: string | undefined,
  signedOrSchemePreview?: string,
): boolean;
```

### R2 adapter

- Keep existing S3 client for **PUT** / Head / GetObject body (internal endpoint `R2_ENDPOINT`).  
- Lazy secondary client for **GET presign only** when `normalizeMediaCdnBase(MEDIA_CDN_BASE_URL)` is set: same region/credentials/bucket, `endpoint: MEDIA_CDN_BASE_URL`, `forcePathStyle: true`.  
- `getSignedGetUrl` uses the CDN client when configured; else existing client.  
- `getSignedPutUrl` **always** uses the internal client (never CDN base).

### Env

| Variable | Default | Meaning |
|----------|---------|---------|
| `MEDIA_CDN_BASE_URL` | unset | S3-compatible HTTPS origin used **only to sign GET URLs** (e.g. R2 S3 API URL or SigV4-capable media host) |
| `R2_ENDPOINT` / keys | existing | Internal R2 S3 API for upload + object ops |
| `API_PUBLIC_URL` | existing | JSON API + in-memory direct upload origin |

Document in `apps/api/.env.example` and `deploy/lb/MEDIA-CDN.md`.

### Docs

`deploy/lb/MEDIA-CDN.md`:

1. API JSON stays on Caddy/Fly (`API_PUBLIC_URL`).  
2. Set `MEDIA_CDN_BASE_URL` to the **S3-compatible** host clients should fetch (often the same account R2 S3 API URL in early prod; later a SigV4-capable custom host).  
3. Smoke: catalog track returns `artworkUrl` / stream URL whose host matches `MEDIA_CDN_BASE_URL`.  
4. CORS checklist for browser/Expo web against that host.  
5. Explicit: do not point `API_PUBLIC_URL` at the media host; do not put Nest `/v1` behind CDN.

## Testing

1. **Unit helpers:** normalize empty/slash; `shouldUseMediaCdnBase` false for memory/`undefined`.  
2. **R2 adapter** (inject/mock clients or ConfigService): with `MEDIA_CDN_BASE_URL`, GET presign endpoint/host reflects CDN base; PUT still internal.  
3. Regression: unset CDN → GET presign uses internal endpoint; in-memory paths unchanged.

## Risks

| Risk | Mitigation |
|------|------------|
| Wrong endpoint → 403 SignatureDoesNotMatch | Sign with the same host clients call; no post-hoc host rewrite |
| Assuming Cloudflare custom domain works for private SigV4 without setup | Docs honesty + follow-up Worker path |
| Accidental CDN for PUT | PUT always internal client |
| Browser CORS | README checklist |

## Implementation order

1. `normalizeMediaCdnBase` / `shouldUseMediaCdnBase` + unit tests.  
2. R2 dual-client GET presign + `.env.example`.  
3. `deploy/lb/MEDIA-CDN.md` + README pointers.

## Open follow-ups

- Cloudflare Worker / custom domain in front of private objects.  
- HLS segment CDN + DRM (Phase 5+).  
- Longer-lived public artwork with separate unsigned CDN path.  
- Observability (metrics on media 403/signature expiry).

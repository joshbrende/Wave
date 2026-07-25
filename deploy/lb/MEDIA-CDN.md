# Wave — media CDN edge (optional)

Separate **media byte delivery** from the Nest/Caddy **JSON API** edge. Nest remains the signer; the media host caches and serves authorized GETs only.

Design reference: [`docs/superpowers/specs/2026-07-25-cdn-media-edge-design.md`](../../docs/superpowers/specs/2026-07-25-cdn-media-edge-design.md).

## Two origins — do not conflate

| Role | Env | Serves | Examples |
|------|-----|--------|----------|
| **API / JSON edge** | `API_PUBLIC_URL` | All `/v1/*` JSON, health/ready, Clerk auth, rate limits, in-memory direct upload, proxied artwork (`/v1/media/object`) | Caddy `:3000`, Fly app URL |
| **Media GET host** | `MEDIA_CDN_BASE_URL` (optional) | S3-compatible signed **GET** URLs for R2 audio (playback sessions) | R2 S3 API hostname or SigV4-capable custom host |

```text
Listener / Client / Admin
    │  JSON  ──────────────────►  API_PUBLIC_URL  →  Caddy/Fly  →  Nest
    │
    │  Playback signedUrl (R2) ─►  MEDIA_CDN_BASE_URL  →  R2 bucket
    │
    │  Artwork in catalog JSON ─►  API_PUBLIC_URL/v1/media/object  (Nest proxy; not CDN base today)
    │
    │  Upload signed PUT ───────►  R2 internal S3 endpoint (never MEDIA_CDN_BASE_URL)
```

**Hard rules**

- Do **not** point `API_PUBLIC_URL` at the media host.
- Do **not** put Nest `/v1` JSON behind a CDN (breaks auth, rate limits, Redis cache, readiness).
- Do **not** string-replace the host on an already-signed URL — SigV4 requires the signature to match the host clients call. When `MEDIA_CDN_BASE_URL` is set, the API presigns GETs with an S3 client whose `endpoint` is that base (see `apps/api/src/media/adapters/r2-object-storage.adapter.ts`).
- PUT presigns always use the internal R2 endpoint; only GET presigns may use the CDN base.
- Local in-memory storage ignores `MEDIA_CDN_BASE_URL`; media stays on `API_PUBLIC_URL`.

## Environment

Set on every API replica (Compose `deploy/lb/.env`, Fly secrets, or `apps/api/.env`).

| Variable | Required | Meaning |
|----------|----------|---------|
| `API_PUBLIC_URL` | Yes (LB/prod) | Public JSON origin — LB URL locally, Fly HTTPS URL in prod |
| `MEDIA_CDN_BASE_URL` | No | S3-compatible HTTPS origin used **only** to sign R2 GET URLs |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | When using R2 | Internal upload + object ops; credentials shared with GET presign client |
| `R2_ENDPOINT` | Optional | Defaults to `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` |

Example (replace placeholders; never commit real keys):

```bash
API_PUBLIC_URL=https://wave-api.example.fly.dev
MEDIA_CDN_BASE_URL=https://<account-id>.r2.cloudflarestorage.com
R2_ACCOUNT_ID=<account-id>
R2_ACCESS_KEY_ID=<key>
R2_SECRET_ACCESS_KEY=<secret>
R2_BUCKET=wave-media
```

Early prod often uses the same account R2 S3 API URL as `MEDIA_CDN_BASE_URL`. Leave `MEDIA_CDN_BASE_URL` **unset** for local dev and in-memory media.

See also `apps/api/.env.example` and [`README.md`](README.md) (gateway / Fly sections).

## Smoke checklist

### 1. API edge unchanged

```bash
curl -sS -D - "$API_PUBLIC_URL/v1/health" -o /dev/null
curl -sS -D - "$API_PUBLIC_URL/v1/catalog/tracks?limit=1" -o /dev/null
```

Expect 200 from the **API** host, not the media host.

### 2. Playback `signedUrl` uses media host (R2 + CDN env set)

With Clerk auth (or `DEV_AUTH_TOKEN` locally):

```bash
curl -sS -X POST "$API_PUBLIC_URL/v1/playback/sessions" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"trackId":"<published-track-id>"}'
```

Inspect `signedUrl` in the JSON:

- **CDN configured:** host matches `MEDIA_CDN_BASE_URL` (no trailing path on the env value).
- **CDN unset:** host matches internal R2 endpoint (`*.r2.cloudflarestorage.com`).

Fetch the URL (presigned query string must stay intact):

```bash
curl -sS -D - -o /dev/null "<signedUrl-from-response>"
```

Expect **200** and `Content-Type` appropriate for audio (e.g. `audio/mpeg`). **403 SignatureDoesNotMatch** usually means the client hostname does not match what was used at presign time — fix `MEDIA_CDN_BASE_URL`, do not rewrite the URL after signing.

### 3. Artwork (API proxy)

Catalog `artworkUrl` values use `API_PUBLIC_URL/v1/media/object?...` (HMAC signed by Nest). Confirm they load in the browser or:

```bash
curl -sS -D - -o /dev/null "<artworkUrl-from-catalog>"
```

These hosts stay on the API origin; CORS for artwork is governed by the API edge, not `MEDIA_CDN_BASE_URL`.

### 4. Browser / Expo web (DevTools)

1. Open Listener or Web against `API_PUBLIC_URL`.
2. Play a track — Network tab: audio request host = media CDN base when R2 + env set.
3. Browse catalog — artwork requests go to `/v1/media/object` on the API host.
4. No mixed-content warnings (HTTPS API + HTTPS media).

Signing TTL defaults to **900s** for playback presigns; keep it above any JSON response-cache max (60s) if you tune caching.

## CORS checklist

| Fetch target | Where to allow origins |
|--------------|------------------------|
| `/v1/*` JSON | Nest `CORS_ORIGINS` (comma-separated); Clerk dashboard origins — see [`README.md`](README.md) Fly §5 |
| R2 presigned GET (playback) | R2 bucket CORS (or CDN in front of bucket): allow your Web/Admin/Listener web origins, `GET`, and required headers |
| `/v1/media/object` (artwork) | Same as API JSON — requests hit Nest |

For R2, configure CORS in the Cloudflare dashboard (bucket → Settings → CORS policy). Example pattern (adjust origins):

```json
[
  {
    "AllowedOrigins": ["https://your-web.example", "http://localhost:3001"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

Expo native apps use direct fetch and are not browser-CORS limited; Expo **web** is.

## Anti-pattern: post-sign host rewrite

**Never** take a presigned R2 URL and replace `*.r2.cloudflarestorage.com` with a custom domain in application code. The SigV4 `Host` header and canonical request will not match → **403**.

Correct approach: set `MEDIA_CDN_BASE_URL` to the host clients will actually call, and presign with that endpoint up front. Wrong approach: presign for R2, then `.replace()` the hostname before returning JSON.

## Follow-up: Worker / custom domain

Cloudflare **custom domains** on R2 buckets serve public objects over HTTP; **private** objects with SigV4 query URLs may need:

- The R2 **S3 API** hostname as `MEDIA_CDN_BASE_URL` (v1 default), or
- A **Cloudflare Worker** (or compatible edge) that validates presigned requests and proxies to the bucket — not included in this slice.

Pure HTTP CDN caching in front of private SigV4 objects without Worker auth is **not** supported in v1. Track Worker + custom-domain wiring as a follow-up before switching `MEDIA_CDN_BASE_URL` to a vanity media hostname.

Related deferred work: HLS segment CDN, unsigned public artwork path, media 403/expiry observability — see the design spec **Open follow-ups**.

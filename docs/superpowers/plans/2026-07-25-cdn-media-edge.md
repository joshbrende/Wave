# CDN / Media Edge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optional `MEDIA_CDN_BASE_URL` so R2 **GET** presigns use an S3-compatible media host (clients fetch that host), while PUTs and Nest JSON stay on existing endpoints — plus a short media-edge runbook.

**Architecture:** Pure helpers for CDN base normalization. R2 adapter keeps the internal S3 client for mutations; adds a GET-presign client when `MEDIA_CDN_BASE_URL` is set (same credentials/bucket, CDN endpoint). Never rewrite hosts after signing.

**Tech Stack:** NestJS, AWS SDK S3 / R2, Vitest

**Specs:** `docs/superpowers/specs/2026-07-25-cdn-media-edge-design.md`

**Base branch for implementation:** `feat/api-gateway` (PR #12)

## Global Constraints

- Do **not** put Nest `/v1` JSON behind a CDN
- Do **not** string-replace hosts on already-signed URLs (SigV4)
- GET-only CDN endpoint; PUT always internal R2 endpoint
- In-memory adapter ignores `MEDIA_CDN_BASE_URL`
- Signing TTL stays ≥ response-cache max (do not lower default 900s)
- No secrets in git; Wave brand in docs
- SDD: commit after each green task

## Gaps closed in this plan

1. Sign with CDN endpoint instead of post-hoc rewrite.  
2. Dual S3 clients in R2 adapter (internal vs GET-presign).  
3. Honest docs: custom domain for private objects may need Worker follow-up.

## File map

| File | Responsibility |
|------|----------------|
| `apps/api/src/media/media-cdn-url.ts` | `normalizeMediaCdnBase`, `shouldUseMediaCdnBase` |
| `apps/api/test/media/media-cdn-url.spec.ts` | Helper unit tests |
| `apps/api/src/media/adapters/r2-object-storage.adapter.ts` | Dual client; GET presign via CDN when set |
| `apps/api/test/media/r2-media-cdn.spec.ts` | GET vs PUT endpoint behavior (mock ConfigService / client) |
| `apps/api/.env.example` | Document `MEDIA_CDN_BASE_URL` |
| `deploy/lb/MEDIA-CDN.md` | Runbook |
| `deploy/lb/README.md` + root `README.md` | Pointers |

---

### Task 1: Media CDN URL helpers + tests

**Files:**
- Create: `apps/api/src/media/media-cdn-url.ts`
- Create: `apps/api/test/media/media-cdn-url.spec.ts`

**Interfaces:**
```typescript
export function normalizeMediaCdnBase(
  raw: string | undefined,
): string | undefined {
  if (raw == null) return undefined;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : undefined;
}

export function shouldUseMediaCdnBase(
  cdnBase: string | undefined,
  urlOrScheme?: string,
): boolean {
  if (!normalizeMediaCdnBase(cdnBase)) return false;
  if (urlOrScheme?.startsWith('memory:')) return false;
  return true;
}
```

- [ ] **Step 1: Write failing tests** for empty, whitespace, trailing slash, memory scheme

- [ ] **Step 2:** `npx vitest run test/media/media-cdn-url.spec.ts` — FAIL

- [ ] **Step 3: Implement helpers**

- [ ] **Step 4:** PASS + commit

```bash
git add apps/api/src/media/media-cdn-url.ts apps/api/test/media/media-cdn-url.spec.ts
git commit -m "feat(api): media CDN base URL helpers"
```

---

### Task 2: R2 GET presign via MEDIA_CDN_BASE_URL

**Files:**
- Modify: `apps/api/src/media/adapters/r2-object-storage.adapter.ts`
- Create: `apps/api/test/media/r2-media-cdn.spec.ts` (or extend existing object-storage tests)
- Modify: `apps/api/.env.example`

**Behavior:**
```typescript
// Pseudocode inside R2ObjectStorageAdapter
private readonly cdnClient: S3Client | undefined;

constructor(config: ConfigService) {
  // existing this.client from R2_ENDPOINT ...
  const cdnBase = normalizeMediaCdnBase(config.get<string>('MEDIA_CDN_BASE_URL'));
  if (cdnBase) {
    this.cdnClient = new S3Client({
      region: config.get<string>('R2_REGION') ?? 'auto',
      endpoint: cdnBase,
      forcePathStyle: true,
      credentials: { /* same as this.client */ },
    });
  }
}

async getSignedGetUrl(key: string, expiresSeconds: number): Promise<string> {
  const client = this.cdnClient ?? this.client;
  return getSignedUrl(client, new GetObjectCommand({ Bucket: this.bucketName, Key: key }), {
    expiresIn: expiresSeconds,
  });
}

async getSignedPutUrl(...): Promise<string> {
  // always this.client — never cdnClient
}
```

**Tests:** Prefer extracting a package-visible way to assert which endpoint is used (e.g. spy on `getSignedUrl` mock, or unit-test a thin `createR2Clients(config)` factory if refactor stays small). Minimum: with mocked ConfigService providing `MEDIA_CDN_BASE_URL=https://media.example`, the GET signed URL string **includes** `media.example`; PUT signed URL does **not** switch to that host when internal endpoint is `https://abc.r2.cloudflarestorage.com`.

If full S3Client construction is hard in unit tests without credentials, add a small internal factory:

```typescript
export function resolveGetPresignClient(opts: {
  internal: S3Client;
  cdnBase?: string;
  credentials: ...;
  region: string;
}): S3Client;
```

Test `resolveGetPresignClient` returns distinct client when cdnBase set.

`.env.example`:
```bash
# MEDIA_CDN_BASE_URL — S3-compatible HTTPS origin used only for GET presigns (optional).
# Leave unset locally. Do not point API_PUBLIC_URL at this host.
# MEDIA_CDN_BASE_URL=https://<account>.r2.cloudflarestorage.com
```

- [ ] **Step 1: Failing test for GET vs PUT client selection**

- [ ] **Step 2: Implement dual client**

- [ ] **Step 3: PASS + commit**

```bash
git commit -m "feat(api): sign R2 GET URLs with optional MEDIA_CDN_BASE_URL"
```

---

### Task 3: MEDIA-CDN runbook + README pointers

**Files:**
- Create: `deploy/lb/MEDIA-CDN.md`
- Modify: `deploy/lb/README.md` — link under gateway/proxy section
- Modify: root `README.md` — one line

**MEDIA-CDN.md** must include: API vs media origins; how to set env; smoke curls/DevTools; CORS checklist; warning against host rewrite; Worker/custom-domain follow-up.

- [ ] **Step 1: Write docs**

- [ ] **Step 2: Commit**

```bash
git commit -m "docs(deploy): media CDN edge runbook"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Helpers | 1 |
| R2 GET presign via CDN endpoint | 2 |
| PUT internal only | 2 |
| Env docs | 2 |
| Runbook | 3 |
| No JSON CDN / no post-hoc rewrite | constraints |

## Self-review notes

- No `applyMediaCdnBase` host rewrite (removed from design).  
- Factory optional only if tests need it — prefer smallest change that proves GET vs PUT.

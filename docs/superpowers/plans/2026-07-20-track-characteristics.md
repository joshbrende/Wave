# Track Characteristics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace listener-facing AI-made / Demo / generic Partner badges with required `outputClass` + curated `generationPlatform` on every track, wired through schema, ingest, catalog API, and Wave web.

**Architecture:** Add `OutputClass` enum + `GenerationPlatform` catalog; require both on `Track`; partners get `defaultPlatformId` so ingest stamps provenance automatically; catalog list/detail expose and filter the new fields; web badge helpers and Studios/Discover consume platforms instead of redundant AI labels.

**Tech Stack:** NestJS, Prisma/Postgres, Vitest, Next.js `apps/web`

**Spec:** `docs/superpowers/specs/2026-07-20-track-characteristics-design.md`

## Global Constraints

- Never show `AI-made`, listener-facing `Demo`, or generic `Partner studio` as track characteristic badges.
- Keep `aiOrigin` in DB/API JSON (default `true`) for audits/compat; do not use it for product badges.
- `outputClass` and `generationPlatform` are required on every track after migration.
- Genre stays on `Category`; characteristics are a separate axis.
- UI filters platforms by class; API does not hard-reject class/platform mismatches.
- Platform traits JSON is out of scope for UI in this plan (optional nullable column only if cheap; prefer skip until needed).
- No section-sign notation in docs or UI copy.

---

## File map

| Path | Responsibility |
|------|----------------|
| `apps/api/prisma/schema.prisma` | `OutputClass`, `GenerationPlatform`, Track FKs, Partner.defaultPlatform |
| `apps/api/prisma/migrations/...` | Create tables/enums, backfill, then NOT NULL |
| `apps/api/prisma/seed.ts` | Seed platforms; set partner default; stamp demo tracks |
| `apps/api/src/catalog/catalog.service.ts` | Select/map/filter; publish guard; list platforms; PATCH characteristics |
| `apps/api/src/catalog/catalog.controller.ts` | Query params + platforms route + PATCH |
| `apps/api/src/partners/partners.service.ts` | Ingest resolves default platform |
| `apps/api/src/listener/listener.service.ts` | Include characteristics in listener track payloads |
| `apps/api/test/catalog/*` | List filters, publish guard, platforms, PATCH |
| `apps/api/test/partners/partners.ingest.spec.ts` | Ingest stamps platform/class |
| `apps/web/src/lib/api.ts` | Types + badge helpers |
| `apps/web/src/lib/server-api.ts` | Creator track types |
| `apps/web/src/components/TrackBits.tsx` | Render new badges |
| `apps/web/src/components/CreatorTrackList.tsx` | Drop AI-made; show class/platform |
| `apps/web/app/(app)/discover/page.tsx` | Copy + optional filters |
| `apps/web/app/(app)/studios/page.tsx` | Platform directory |
| `apps/web/app/(app)/browse/page.tsx` | Copy cleanup if partner-centric |
| `apps/listener/src/api/listener.ts` | Types only (payload compat) |

---

### Task 1: Schema, migration backfill, seed platforms

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20260720120000_track_characteristics/migration.sql`
- Modify: `apps/api/prisma/seed.ts`
- Test: manual `prisma migrate` + seed (automated coverage in later tasks)

**Interfaces:**
- Produces: Prisma models/enums `OutputClass`, `GenerationPlatform`; `Track.outputClass`, `Track.generationPlatformId`; `Partner.defaultPlatformId`
- Consumes: existing `Track`, `Partner`

- [ ] **Step 1: Update `schema.prisma`**

Add:

```prisma
enum OutputClass {
  FULL_SONG
  INSTRUMENTAL
  DAW_ASSISTED
  OPEN_SOURCE
}

model GenerationPlatform {
  id                 String      @id @default(cuid())
  slug               String      @unique
  name               String
  defaultOutputClass OutputClass
  sortOrder          Int         @default(0)
  active             Boolean     @default(true)
  createdAt          DateTime    @default(now())
  tracks             Track[]
  partners           Partner[]   @relation("PartnerDefaultPlatform")
}

// On Partner:
defaultPlatformId String?
defaultPlatform   GenerationPlatform? @relation("PartnerDefaultPlatform", fields: [defaultPlatformId], references: [id])

// On Track:
outputClass           OutputClass
generationPlatformId  String
generationPlatform    GenerationPlatform @relation(fields: [generationPlatformId], references: [id])

@@index([outputClass])
@@index([generationPlatformId])
```

- [ ] **Step 2: Write migration SQL that backfills before NOT NULL**

Migration must:
1. Create enum + `GenerationPlatform` table.
2. Insert curated platforms (all v1 slugs from spec) including `wave-seed` (`OPEN_SOURCE`, name `Wave Seed`).
3. Add nullable `outputClass`, `generationPlatformId` on `Track`; nullable `defaultPlatformId` on `Partner`.
4. `UPDATE "Partner" SET "defaultPlatformId" = (SELECT id FROM "GenerationPlatform" WHERE slug = 'wave-seed') WHERE slug = 'wavelength-demo';`
5. Backfill all tracks: `outputClass = 'FULL_SONG'`, `generationPlatformId = wave-seed id` (or partner’s default when set).
6. Alter columns to `NOT NULL` on Track.
7. Add FKs + indexes.

- [ ] **Step 3: Update seed**

- Upsert all curated platforms from the spec.
- Upsert demo partner with `defaultPlatformId` → `wave-seed`.
- Every `track.upsert` sets `outputClass: 'FULL_SONG'` and `generationPlatformId` from `wave-seed` (or partner default).

- [ ] **Step 4: Apply locally**

Run:

```bash
cd apps/api && npx prisma migrate deploy && npx prisma db seed
```

Expected: migrate succeeds; seed completes without null violations.

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma
git commit -m "feat(api): add track outputClass and generationPlatform"
```

---

### Task 2: Catalog mapping, list filters, platforms endpoint

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Create or extend: `apps/api/test/catalog/catalog.characteristics.spec.ts`

**Interfaces:**
- Consumes: `Track.outputClass`, `Track.generationPlatform`
- Produces:
  - `listPublishedTracks({ outputClass?, generationPlatform?, category?, q?, limit? })`
  - `listGenerationPlatforms()` → `{ slug, name, defaultOutputClass, sortOrder }[]`
  - Mapped track includes `outputClass` and `generationPlatform: { slug, name }`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

describe('CatalogService characteristics', () => {
  it('filters published tracks by outputClass and generationPlatform slug', async () => {
    const findMany = vi.fn(async () => []);
    const prisma = { track: { findMany } };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await catalog.listPublishedTracks({
      outputClass: 'FULL_SONG',
      generationPlatform: 'suno',
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          outputClass: 'FULL_SONG',
          generationPlatform: { slug: 'suno' },
        }),
      }),
    );
  });

  it('lists active generation platforms ordered by sortOrder', async () => {
    const findMany = vi.fn(async () => [
      { slug: 'suno', name: 'Suno', defaultOutputClass: 'FULL_SONG', sortOrder: 1, active: true },
    ]);
    const prisma = { generationPlatform: { findMany } };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const rows = await catalog.listGenerationPlatforms();
    expect(findMany).toHaveBeenCalledWith({
      where: { active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        slug: true,
        name: true,
        defaultOutputClass: true,
        sortOrder: true,
      },
    });
    expect(rows[0].slug).toBe('suno');
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `cd apps/api && npm test -- test/catalog/catalog.characteristics.spec.ts`

- [ ] **Step 3: Implement service + controller**

Extend `CATALOG_TRACK_SELECT` / `CatalogTrackRecord` / `mapCatalogTrack`:

```ts
outputClass: true,
generationPlatform: {
  select: { slug: true, name: true },
},
```

Mapped shape:

```ts
outputClass: track.outputClass,
generationPlatform: {
  slug: track.generationPlatform.slug,
  name: track.generationPlatform.name,
},
```

`listPublishedTracks` where clause adds:

```ts
...(input.outputClass ? { outputClass: input.outputClass } : {}),
...(input.generationPlatform
  ? { generationPlatform: { slug: input.generationPlatform } }
  : {}),
```

Controller query:

```ts
outputClass?: string;
generationPlatform?: string;
```

Validate `outputClass` against enum values; on invalid use `BadRequestException`.

Add:

```ts
@Get('platforms')
listPlatforms() {
  return this.catalog.listGenerationPlatforms();
}
```

Also update `listCreatorTracks` select/map to include the same fields.

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd apps/api && npm test -- test/catalog/catalog.characteristics.spec.ts`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/catalog apps/api/test/catalog
git commit -m "feat(api): expose and filter track characteristics in catalog"
```

---

### Task 3: Partner ingest stamps characteristics

**Files:**
- Modify: `apps/api/src/partners/partners.service.ts`
- Modify: `apps/api/test/partners/partners.ingest.spec.ts`

**Interfaces:**
- Consumes: `Partner.defaultPlatformId` → platform `id` + `defaultOutputClass`
- Produces: `track.create` always sets `generationPlatformId` + `outputClass`
- Error: if partner has no `defaultPlatformId`, throw `BadRequestException('Partner has no default generation platform')`

- [ ] **Step 1: Extend ingest tests**

```ts
it('stamps outputClass and generationPlatform from partner default', async () => {
  const prisma = {
    partnerIngestJob: { upsert: vi.fn() },
    partner: {
      findUnique: vi.fn(async () => ({
        id: 'partner-1',
        defaultPlatformId: 'plat-1',
        defaultPlatform: {
          id: 'plat-1',
          defaultOutputClass: 'FULL_SONG',
        },
      })),
    },
    track: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }) => ({
        id: 'track-1',
        status: data.status,
        partnerId: data.partnerId,
        partnerExternalId: data.partnerExternalId,
      })),
    },
  };

  const partners = new PartnersService(prisma as never);
  await partners.ingest('partner-1', {
    externalId: 'ext-1',
    title: 'Neon Pulse',
    objectKey: 'partners/p1/ext-1/audio.wav',
  });

  expect(prisma.track.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        generationPlatformId: 'plat-1',
        outputClass: 'FULL_SONG',
      }),
    }),
  );
});

it('rejects ingest when partner has no default platform', async () => {
  const prisma = {
    partnerIngestJob: { upsert: vi.fn() },
    partner: {
      findUnique: vi.fn(async () => ({
        id: 'partner-1',
        defaultPlatformId: null,
        defaultPlatform: null,
      })),
    },
    track: { findUnique: vi.fn(async () => null), create: vi.fn() },
  };

  const partners = new PartnersService(prisma as never);
  await expect(
    partners.ingest('partner-1', {
      externalId: 'ext-1',
      title: 'Neon Pulse',
      objectKey: 'x',
    }),
  ).rejects.toThrow(/default generation platform/i);
  expect(prisma.track.create).not.toHaveBeenCalled();
});
```

Update existing ingest tests’ prisma mocks to include `partner.findUnique` returning a default platform so create still works.

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd apps/api && npm test -- test/partners/partners.ingest.spec.ts`

- [ ] **Step 3: Implement**

Before `track.create`, load partner:

```ts
const partner = await this.prisma.partner.findUnique({
  where: { id: partnerId },
  select: {
    defaultPlatformId: true,
    defaultPlatform: { select: { id: true, defaultOutputClass: true } },
  },
});
if (!partner?.defaultPlatform) {
  throw new BadRequestException('Partner has no default generation platform');
}
```

Pass into create:

```ts
generationPlatformId: partner.defaultPlatform.id,
outputClass: partner.defaultPlatform.defaultOutputClass,
```

Import `BadRequestException` from `@nestjs/common`.

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd apps/api && npm test -- test/partners/partners.ingest.spec.ts`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/partners apps/api/test/partners
git commit -m "feat(api): stamp generation platform on partner ingest"
```

---

### Task 4: Publish guard + creator PATCH characteristics

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts`
- Modify: `apps/api/src/catalog/catalog.controller.ts`
- Extend: `apps/api/test/catalog/catalog.characteristics.spec.ts`

**Interfaces:**
- Produces:
  - `publishTrack` — 400 if characteristics missing (defensive)
  - `updateTrackCharacteristics(trackId, user, { outputClass, generationPlatform })` — owner/admin while `ATTRIBUTED`
- PATCH body: `{ outputClass: OutputClass; generationPlatform: string /* slug */ }`

- [ ] **Step 1: Write failing tests**

```ts
it('rejects publish when characteristics missing', async () => {
  const prisma = {
    track: {
      findUnique: vi.fn(async () => ({
        id: 't1',
        status: 'ATTRIBUTED',
        outputClass: null,
        generationPlatformId: null,
        creator: { userId: 'u1' },
      })),
      update: vi.fn(),
    },
  };
  const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);
  await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
    /characteristics/i,
  );
});

it('updates characteristics for attributed owner', async () => {
  const prisma = {
    track: {
      findUnique: vi.fn(async () => ({
        id: 't1',
        status: 'ATTRIBUTED',
        creator: { userId: 'u1' },
      })),
      update: vi.fn(async ({ data }) => ({
        id: 't1',
        outputClass: data.outputClass,
        generationPlatform: { slug: 'suno', name: 'Suno' },
      })),
    },
    generationPlatform: {
      findFirst: vi.fn(async () => ({
        id: 'plat-suno',
        slug: 'suno',
        name: 'Suno',
        active: true,
      })),
    },
  };
  const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);
  const result = await catalog.updateTrackCharacteristics(
    't1',
    { id: 'u1' },
    { outputClass: 'FULL_SONG', generationPlatform: 'suno' },
  );
  expect(result.generationPlatform.slug).toBe('suno');
});
```

- [ ] **Step 2: Implement PATCH + publish select**

`publishTrack` select adds `outputClass`, `generationPlatformId`. If either falsy, `BadRequestException('Track is missing generation characteristics')`.

Add controller route:

```ts
@Patch('tracks/:id/characteristics')
@UseGuards(ClerkAuthGuard)
updateCharacteristics(...) { ... }
```

Resolve platform by `slug` + `active: true`; 404 if unknown.

- [ ] **Step 3: Run tests — expect PASS**

Run: `cd apps/api && npm test -- test/catalog/catalog.characteristics.spec.ts`

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/catalog apps/api/test/catalog
git commit -m "feat(api): allow creators to set track characteristics before publish"
```

---

### Task 5: Listener payload + shared web types / badges

**Files:**
- Modify: `apps/api/src/listener/listener.service.ts`
- Modify: `apps/api/test/listener/listener.service.spec.ts`
- Modify: `apps/web/src/lib/api.ts`
- Modify: `apps/web/src/lib/server-api.ts`
- Modify: `apps/listener/src/api/listener.ts`
- Modify: `apps/web/src/components/TrackBits.tsx`
- Modify: `apps/web/src/components/CreatorTrackList.tsx`
- Modify: commission pages that pass `AI-made` extras

**Interfaces:**
- Produces web helpers:

```ts
export type TrackOutputClass =
  | 'FULL_SONG'
  | 'INSTRUMENTAL'
  | 'DAW_ASSISTED'
  | 'OPEN_SOURCE';

export type GenerationPlatformRef = { slug: string; name: string };

// CatalogTrack adds:
outputClass: TrackOutputClass;
generationPlatform: GenerationPlatformRef;

export type TrackAiBadge =
  | 'voting'
  | 'commissioned_tba'
  | 'commission_released'
  | 'chart_eligible';
// remove product badges: ai_made | partner | demo

export function trackCharacteristicLabels(
  track: Pick<CatalogTrack, 'outputClass' | 'generationPlatform'>,
): string[] {
  return [track.generationPlatform.name, outputClassLabel(track.outputClass)];
}

export function outputClassLabel(value: TrackOutputClass): string {
  switch (value) {
    case 'FULL_SONG':
      return 'Full song';
    case 'INSTRUMENTAL':
      return 'Instrumental';
    case 'DAW_ASSISTED':
      return 'DAW-assisted';
    case 'OPEN_SOURCE':
      return 'Open source';
  }
}
```

Rewrite `trackAiBadges` to only emit lifecycle badges. Keep `isDemoTrack` for internal use; do not emit a demo badge.

- [ ] **Step 1: Update listener service select/map** (same fields as catalog)

- [ ] **Step 2: Fix web badge call sites**

In `TrackBits`, show characteristic labels (platform + class) as chips; lifecycle via `trackAiBadges`.

In `CreatorTrackList`, remove AI-made; show platform/class; success message becomes `Track published.`

Commission pages: remove `AI-made` extra badges.

- [ ] **Step 3: Run API listener tests + web typecheck**

```bash
cd apps/api && npm test -- test/listener/listener.service.spec.ts
cd apps/web && npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/listener apps/api/test/listener apps/web apps/listener/src/api/listener.ts
git commit -m "feat: surface platform and output class instead of AI-made badges"
```

---

### Task 6: Discover filters, Studios directory, copy cleanup

**Files:**
- Modify: `apps/web/src/lib/api.ts` — `fetchTracks` query params; `fetchGenerationPlatforms()`
- Modify: `apps/web/app/(app)/discover/page.tsx`
- Modify: `apps/web/app/(app)/studios/page.tsx`
- Modify: `apps/web/app/(app)/browse/page.tsx`
- Modify: `apps/web/src/components/AuthChrome.tsx` if partner-studio is the only marketing story

**Interfaces:**
- `fetchTracks({ category?, q?, limit?, outputClass?, generationPlatform? })`
- `fetchGenerationPlatforms()` → `GET /v1/catalog/platforms`

- [ ] **Step 1: Implement API helpers**

```ts
export async function fetchGenerationPlatforms() {
  return api<
    Array<{
      slug: string;
      name: string;
      defaultOutputClass: TrackOutputClass;
      sortOrder: number;
    }>
  >('/v1/catalog/platforms');
}
```

- [ ] **Step 2: Restyle `/studios` as platform directory**

Fetch platforms; count tracks by `generationPlatform.slug`. Show name, class label, count. Optional “Wave partner” only when real partner linkage exists.

- [ ] **Step 3: Discover copy + filters**

Replace AI-made / partner-studio feature copy. Add filters for output class and platform slug.

- [ ] **Step 4: Smoke-check locally**

With API + web running:

1. `/discover` — chips show platform + class, no AI-made.
2. `/studios` — curated platforms listed.
3. Filter `FULL_SONG` / `wave-seed` — seed tracks visible.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): discover and studios use generation platforms"
```

---

### Task 7: Regression sweep

**Files:** none unless cleanup required

- [ ] **Step 1: Run focused API suite**

```bash
cd apps/api && npm test -- test/catalog test/partners test/listener
```

Expected: PASS

- [ ] **Step 2: Grep leftover product badges**

```bash
rg -n "AI-made|ai_made|Partner studio" apps/web --glob "*.{ts,tsx}"
```

Expected: no listener-facing badge usage. Legal copy mentioning partners is fine.

- [ ] **Step 3: Commit cleanup only if needed**

```bash
git add apps/web apps/api
git commit -m "fix: remove leftover AI-made badge references"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Dual-axis model in schema | 1 |
| Curated platforms + wave-seed backfill | 1 |
| Partner.defaultPlatform + ingest stamp | 3 |
| Catalog filters + platforms list | 2 |
| Publish requires characteristics | 4 |
| Creator PATCH before publish | 4 |
| Drop AI-made/Demo/Partner badges in UI | 5–6 |
| Studios = platform directory | 6 |
| Discover filters + copy | 6 |
| Listener payload fields | 5 |
| Platform traits UI | Out of scope |
| Multi-platform / Other | Out of scope |

## Gaps found while planning (addressed in tasks)

1. Ingest had no provenance fields — Task 3 requires partner default platform.
2. Publish never set class/platform — ingest stamps; Task 4 guards + PATCH for corrections.
3. No platforms list API — Task 2 adds `GET /catalog/platforms`.
4. No creator upload API — PATCH covers correction; no fake upload invented.
5. Expo types lag — Task 5 updates payload/types; full Expo UI polish deferred if no badge UI.
6. Null-required migration ordering — Task 1 backfills before NOT NULL.
7. Class/platform mismatch — UI filter only (Global Constraints).

# Task 2 Report: Catalog mapping, list filters, platforms endpoint

## Status

Implemented catalog track characteristics, including filters, response mapping, and the generation-platform catalog endpoint.

## Changes

- `CatalogService.listPublishedTracks()` now accepts `outputClass` and `generationPlatform` (slug) filters.
- Public catalog track responses now include `outputClass` and `generationPlatform` (`slug`, `name`) while retaining `aiOrigin`.
- Creator library track responses select and return the same characteristics.
- `CatalogService.listGenerationPlatforms()` returns active platforms ordered by `sortOrder`, then `name`.
- `GET /v1/catalog/platforms` exposes the platform list.
- `GET /v1/catalog/tracks` validates `outputClass` against Prisma's `OutputClass` enum and returns HTTP 400 for unsupported values.
- Added service and controller coverage for filtering, platform listing, endpoint forwarding, and invalid output classes.

## Verification

```text
npm test -- test/catalog/catalog.characteristics.spec.ts test/catalog/catalog.controller.spec.ts test/catalog/catalog.service.spec.ts
3 test files passed; 24 tests passed.
```

`npm run build` remains blocked by the intentionally deferred partner-ingest work: `apps/api/src/partners/partners.service.ts` creates tracks without the new required `outputClass` and `generationPlatformId` fields. No partner ingest code was changed for Task 2.

## Commit

`feat(api): expose and filter track characteristics in catalog`

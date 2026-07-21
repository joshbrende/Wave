# Task 8 Report: Legal copy + regression sweep

**Branch:** `feat/creator-upload-audio-profile`  
**Commit:** `d44cc68` — `docs: acknowledge creator upload in legal copy`  
**Status:** Complete

## Legal copy (`apps/web/src/content/legal.tsx`)

- Updated `LEGAL_LAST_UPDATED` to July 21, 2026.
- **Creator role** bullet: upload own AI music or claim partner-ingested tracks.
- **§4 AI-generated music:** upload path alongside partner claim flow; rights language covers upload + claim.
- **§5** retitled **Upload, claims & catalog** with direct-upload draft paragraph before claim inbox rules.
- **Privacy §2:** renamed to **Creator, upload & claims data**; includes audio uploads.

## Grep / claim-only stragglers fixed

| File | Change |
|------|--------|
| `apps/web/src/lib/roles.ts` | CREATOR description → upload or claim |
| `apps/web/app/(creator)/creator/page.tsx` | KPI hint + empty catalog status mention upload |
| `apps/web/src/components/CreatorTrackList.tsx` | Empty state mentions upload + claim inbox |
| `apps/web/app/(app)/library/page.tsx` | Added **Upload a track** peer link next to Claim inbox |
| `apps/web/app/(legal)/privacy/page.tsx` | Summary mentions upload |
| `apps/web/app/(legal)/terms/page.tsx` | Summary mentions uploads |

### Already correct (no change)

- `CreatorStudioActions`, `CreatorProfileForm`, `CreatorShell`, `AuthChrome`, `WelcomeBanner` — Upload + Claim peer CTAs present.
- `creator/claims/page.tsx` — claim-specific page; claim-only sign-in copy OK.
- `ClaimInbox`, `CreatorClaimQueue` — claim workflow components; intentionally claim-focused.

## Regression tests

```bash
cd apps/api && npm test -- test/catalog test/media test/listener test/partners test/claims
```

**Result:** 18 files, **100/100 passed**.

### Test fixes included in commit

- `catalog.controller.spec.ts` — mock `CatalogUploadService` for controller DI.
- `catalog.service.spec.ts` — add `categories: []` to creator track mocks.

## Spec coverage

- G15 (legal claim-centric → upload-aware): **done**
- Task 8 checklist: legal, grep sweep, focused suite green, commit: **done**

---

## Final review follow-up (Important findings)

**Commit:** `fix(api): harden upload analyzer prod guard and scan cleanup`

| Finding | Fix |
|---|---|
| Production stub analyzer | `assertAudioAnalyzerConfigured()` in `MediaModule`; fails in `NODE_ENV=production` unless `AUDIO_ANALYZER_ALLOW_STUB=1` |
| Threat-scan failure cleanup | `ObjectStoragePort.deleteObject`; best-effort delete in `confirmUpload` before 422 |
| Publish rights assertion | `CreatorTrackDetail` Actions card copy before Publish |
| `AUDIO_ANALYZER` env docs | Root `.env.example` + new `apps/api/.env.example` |

**Tests:** `test/catalog/catalog-upload test/media test/listener/shares` → **39/39 passed**

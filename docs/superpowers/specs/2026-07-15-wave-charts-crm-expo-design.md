# Wave — Charts saves, Admin CRM, Expo library align

**Date:** 2026-07-15  
**Status:** Implemented

## B — Chart score uses saves (+ ratings)

`ChartsService.recompute` loads window-scoped save counts and avg ratings into `computeChartScore` (no longer hardcodes `saves: 0` / `avgRating: 3`).

## D — Admin commission CRM

- Create: pre-commit checkboxes per shortlist artist  
- Detail: mark invited, toggle pre-commit, start production, void, decline, release (also from `in_production`)  
- Schema: `ArtistShortlistEntry.invitedAt`  
- Migration: `20260715170000_shortlist_invited_at`

## E — Expo

Creator + Listener Expo apps already shipped. Listener Library now uses enriched saves + follows list (no N+1 `getTrack`).

## Ops note

If `prisma generate` hits EPERM on Windows, stop the Nest API process and re-run `npx prisma generate` in `apps/api`.

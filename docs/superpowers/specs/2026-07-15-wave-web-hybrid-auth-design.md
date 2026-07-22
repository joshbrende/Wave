# Wave Web — Hybrid Auth to API

**Date:** 2026-07-15  
**Status:** Implemented  
**Choices:** Feature A · Hybrid C · Library scope A · Approach 1

## Goal

Signed-in Wave web users reach Nest `GET /v1/me` via a server-side Clerk token so Library can show a real profile. Public catalog GETs stay browser → API.

## Architecture

```text
Browser (public)     → NEXT_PUBLIC_API_URL /v1/catalog|charts|commission (no token)
Library RSC /api/me  → auth().getToken() → Nest /v1/me Bearer token
ClerkAuthGuard       → upsertFromClerk → Postgres User
```

## Files

| Path | Role |
|------|------|
| `apps/web/src/lib/server-api.ts` | Nest client with Clerk `getToken` |
| `apps/web/app/api/me/route.ts` | `GET` proxy JSON for reuse |
| `apps/web/app/(app)/library/page.tsx` | Show profile from `fetchMe()` |

## Library UI

- Display name / email / roles from `/v1/me`
- Empty stubs for saves/follows (not wired this slice)
- Error state if API unreachable or token invalid

## Out of scope

Saves/follows APIs, vote/boost from web, client-side Bearer to Nest.

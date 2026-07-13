# Wavelength Phase 4 — Admin Next.js Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Next.js admin web app so curators can manage charts freeze, open/close/decline/release commission campaigns, view contested claims, and inspect partner ingest health — using Clerk admin sessions against the existing Nest API.

**Architecture:** `apps/admin` Next.js App Router + Clerk (`@clerk/nextjs`). Server/client fetch to `apps/api` with Clerk JWT. Protect all routes with admin role check (Wavelength `User.roles` includes `ADMIN` via `/v1/me`). 80s VHS tokens reused as CSS variables. Partner scorecard dashboard is a thin read-only page (aggregate from existing chart/play data).

**Tech Stack:** Next.js 15, React, TypeScript, Clerk, Tailwind optional — prefer CSS modules + design tokens to avoid purple AI defaults.

**Spec:** `docs/superpowers/specs/2026-07-12-wavelength-design.md` §10.4  
**Depends on:** Phases 0–3 on `master`

**Out of scope:** Full DMCA workflow UI, Stripe dashboard, realtime websockets, mobile admin.

---

## File structure

```
apps/admin/
  package.json
  next.config.ts
  app/
    layout.tsx
    page.tsx                 # redirect dashboard
    sign-in/[[...sign-in]]/page.tsx
    (admin)/
      layout.tsx             # nav + requireAdmin
      dashboard/page.tsx
      commission/page.tsx
      commission/[id]/page.tsx
      commission/new/page.tsx
      charts/page.tsx
      claims/page.tsx
      partners/page.tsx
  src/
    theme/tokens.css
    lib/api.ts
    lib/auth.ts
    components/Nav.tsx
    components/StatusPill.tsx
```

API additions (minimal):
- `GET /v1/admin/commission/campaigns` — list campaigns
- `GET /v1/admin/commission/campaigns/:id` — includes winner (admin only)
- `GET /v1/admin/claims/contested` — contested tracks
- `GET /v1/admin/partners` — partner list + ingest job counts
- Ensure `/v1/me` returns roles for gate

---

### Task 1: Scaffold Next.js admin app + Clerk

- Create `apps/admin` with App Router
- ClerkProvider, sign-in, middleware protecting `(admin)/*`
- Env: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_API_URL`
- Commit: `chore: scaffold Wavelength admin Next.js app`

### Task 2: Design tokens + API client

- CSS variables from VHS palette
- `lib/api.ts` — getToken from Clerk, fetch Nest
- Commit: `feat(admin): tokens and API client`

### Task 3: Admin gate + nav shell

- Load `/v1/me`; if no ADMIN role, show forbidden
- Nav: Dashboard, Commission, Charts, Claims, Partners
- Commit: `feat(admin): admin role gate and navigation`

### Task 4: API list endpoints for admin

- Nest admin list campaigns (with winner for admin), contested claims, partners summary
- Tests
- Commit: `feat(api): admin list endpoints for portal`

### Task 5: Commission admin UI

- List campaigns + statuses
- New campaign form: trackId, 3–5 shortlist names, optional closesAt → POST create
- Detail: close, decline, release forms (release title + objectKey)
- Show winner only in admin detail
- Commit: `feat(admin): commission campaign management UI`

### Task 6: Charts freeze + Claims contested + Partners pages

- Charts: freeze button → existing `POST /v1/admin/charts/:slug/freeze`
- Claims: list contested tracks
- Partners: table name/slug/ingest counts
- Commit: `feat(admin): charts claims and partners pages`

### Task 7: Dashboard + README

- Dashboard cards: open campaigns count, contested claims, link CTAs
- `apps/admin/README.md` + root README link
- Commit: `docs: admin portal runbook`

---

## Spec coverage

| Spec item | Task |
|-----------|------|
| Shortlist curation / campaign controls | 5 |
| Reveal / decline | 5 |
| Chart freeze | 6 |
| Claim disputes view | 6 |
| Partner ingest health | 6 |
| Co-branding scorecards | Thin partners page (full scorecards later) |

---

## Self-review

- Never render winner on non-admin surfaces.
- Admin JWT still cannot leak via public commission DTOs (unchanged).

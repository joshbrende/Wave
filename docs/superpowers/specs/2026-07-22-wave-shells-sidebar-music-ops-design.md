# Wave shells — sidebar + music-ops density

**Date:** 2026-07-22  
**Status:** Approved for planning  
**Surfaces:** `apps/admin` (first), then `apps/web` (`AppShell`, `CreatorShell`)  
**Related:** Phase 4 admin; Wave web listener/creator shells; deferred Phase 5+ analytics APIs remain out of scope

## Goal

Match the reference layout’s **left sidebar + dense music-management workspace**, using **Wave corporate colors** (not the mock’s indigo). Enrich curator and creator dashboards with **real API data only** — no placeholder analytics.

## Decisions

| Topic | Choice |
|--------|--------|
| Scope | Both surfaces; **admin first**, then web |
| Data | Real Nest/existing client APIs only; honest empty states |
| Fake charts (gender/country/etc.) | Out of scope |
| Admin chrome | New left sidebar; remove top horizontal nav |
| Web chrome | Keep existing sidebars; regroup + densify dashboards |
| Admin color | VHS tokens: charcoal, magenta, orange, yellow, beige, red |
| Web color | Existing Wave primary `#B026FF` + charcoal sidebars (product brand) |
| Typography | Space Grotesk (display) + DM Sans (body) |
| Gradients / purple-indigo mock look | Forbidden |

## Admin (`apps/admin`)

### Shell

- Layout: `aside` (fixed ~240px) + `main`
- Sidebar: Wave/Wavelength mark, “Curator” label, grouped nav, `UserButton` footer
- Active nav: magenta accent on charcoal (not indigo)
- Forbidden gate unchanged (ADMIN role)

### Nav groups → existing routes

| Group | Links |
|-------|--------|
| Overview | `/dashboard` |
| Music ops | `/charts`, `/partners` |
| Commission | `/commission`, `/commission/new` |
| Trust | `/claims` |

### Dashboard (real data)

Reuse `fetchAdminCampaigns`, `fetchContestedClaims`, `fetchPartners`, plus charts actions already on `/charts`:

1. **KPI row** — open campaigns, awaiting release, contested claims, partners  
2. **Active campaigns table** — status, id/title if available, link to detail  
3. **Charts panel** — short copy + links/actions to freeze/recompute (same capabilities as `/charts`)  
4. **Partners list** — ingest summary rows  
5. **Contested claims** — compact list or empty state  

No new Nest endpoints in v1 of this redesign.

## Web (`apps/web`)

### Listener `AppShell`

Regroup sidebar labels (same hrefs):

- **Listen** — Discover, Browse, Charts, Commission  
- **Library** — Library, Profile  
- **Create** — Creator studio, AI studios  

Preserve player footer and mobile nav. Active state via existing `wave-nav-active`.

### Creator `CreatorShell`

Keep route set. Densify `/creator` dashboard with existing creator APIs:

1. KPI row — attributed/drafts, published, open claims, commission-linked (derive from current payloads)  
2. Recent tracks table — title, status, platform/class, mix readiness when present  
3. Claim inbox preview  
4. Primary Upload CTA  

No new fake analytics charts.

### Discover / music surfaces

Optional light density pass only where data is already loaded (e.g. clearer section headers). Do not invent metrics.

## Out of scope

- New analytics / geo / demographic APIs  
- Meilisearch, ads, DMCA product (Phase 5+)  
- Shared monorepo design-system package extraction  
- Changing Clerk apps or auth model  

## Success

- Admin feels like a curator music console with a persistent left sidebar  
- Web sidebars read clearer; creator dashboard shows real track/claim ops at a glance  
- Colors match Wave brand tokens on each surface; no indigo mock theme  
- Empty states when counts are zero — never fabricated series  

## Rollout

1. Admin shell + dashboard densify  
2. Web `AppShell` nav regroup  
3. Creator dashboard densify  
4. Smoke: admin `:3002`, web `:3001` signed-in creator + listener

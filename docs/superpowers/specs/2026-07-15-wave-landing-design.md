# Wave Marketing Landing — Design Spec

**Date:** 2026-07-15  
**Status:** Implemented

## Goal

Cinematic brand landing at `/` with Log in / Sign up (reference: “the play” layout), then the signed-in product shell at `/discover` and sibling app routes.

## Decisions

| Choice | Decision |
|--------|----------|
| Routing | `/` = marketing; Discover moves to `/discover` |
| Tone | Dark cinematic first viewport |
| Hero visual | Brand-led (Wave wordmark/logo), not artist photo |
| Player | Floating demo now-playing widget on landing |
| Chrome | Marketing shell only on `/` — no Discover sidebar |
| Auth | Top-right Sign up + Log in (Clerk modal or routes) |
| Signed-in visit to `/` | Redirect to `/discover` |

## First viewport (hero budget)

1. **Wave** brand (hero-level logo / wordmark)  
2. One headline  
3. One short supporting sentence  
4. CTA group: Sign up + Log in (also in header)  
5. Dominant brand plane (dark charcoal + solid purple accent disc — no multi-stop gradient wash)

No feature cards, stats, or secondary promos in the first viewport.

## Floating player

Glass-lite bar (solid border + translucent black fill, no glow stacks). Shows featured catalog track when API available; otherwise a static Wave demo stub. Play toggles local player state (audio stub OK).

## App shell

Unchanged for `/discover`, `/browse`, `/charts`, `/commission`, `/studios`, `/library`. Sidebar “Discover” points to `/discover`. Public middleware includes `/` and `/discover`.

## Gaps / fixes this implementation closes

- Root layout currently wraps **all** routes in `AppShell` → split root vs `(app)` layout  
- Discover lives at `/` → move to `/discover`  
- Auth controls only in app sidebar → add marketing header controls  
- `/discover` missing from Clerk public routes → add it  
- Signed-in users stuck on landing → redirect to `/discover`  
- Nav active state for `/` would mark Discover forever → update hrefs  

## Out of scope

Real HLS audio, Organizations UI, commission voting from landing, full redesign of app shell.

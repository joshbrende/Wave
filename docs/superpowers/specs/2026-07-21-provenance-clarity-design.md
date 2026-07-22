# Provenance clarity (Wave Seed / Demo) — Design Spec

**Date:** 2026-07-21  
**Status:** Approved (refined: demo vs active)  
**Related:** `2026-07-20-track-characteristics-design.md`

## Problem

Commission and track chrome mix creator, platform, class, and partner into one opaque line. That is fine for the **Demo** seed partner; it is not fine for **active** (real) partners and direct uploads.

## Definitions

| Concept | Product name | Role |
|---------|--------------|------|
| Creator | Display name | Person who owns / claimed the track |
| Generation platform | e.g. Suno | Tool the audio was made with (**Made with …**) |
| Output class | Full song / Instrumental / … | What kind of output it is |
| Partner | Commercial ingest partner | API / commerce source |
| Demo partner (`wavelength-demo`) | Demo | Seed sample catalog account |
| `wave-seed` | Wave Seed | Seed/backfill platform — **only meaningful under Demo** |
| `wave-draft` | Draft | Unpublished upload placeholder — never listener-facing |

## Decisions

### Under Demo partner

Sample catalog may show **Wave Seed**, **Full song**, and **via Demo**. No need to sanitize.

Example: `Lauren Cox · Wave Seed · Full song · via Demo`

### Under active partner or direct upload

1. Never show `Wave Seed` or Draft to listeners.
2. Show real platforms as **Made with {Platform}** plus output class.
3. Show partner credit as **via {Partner name}** when a real partner exists.
4. Creators cannot select `wave-seed` / `wave-draft` in Made-with (API rejects them).

Example: `Ava Chen · Made with Suno · Full song · via Acme Labs`

### Shared

- Discover / Studios platform lists exclude internal slugs (`wave-draft`, `wave-seed`).
- DB may still store `wave-seed` on demo seed rows.

## Success

- Demo commission pages can keep Demo / Wave Seed labels.
- Active-account tracks never leak seed jargon; provenance reads as Made-with + class + real partner.

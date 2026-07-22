# Wave — Library, player queue, boost return, claims

**Date:** 2026-07-15  
**Status:** Implemented on web + Nest enrichment

## Summary

1. **Library saves + follows** — Nest `listSaves` / `listFollows` return track / creator payloads; web Library + bookmarks + Chart Follow.
2. **Boost success deep-link** — Checkout return URLs include `campaignId`; success/cancel link **Back to Moment**.
3. **Player prev/next + save** — Queue from Discover/Browse/Charts; auto-advance on end; bookmark on now-playing bar.
4. **Creator claims** — `/claims` inbox from `/v1/creator/inbox` + `POST /v1/claims`; seed track `Unclaimed Signal`.

## Test

- Sign in → bookmark on Discover → appear in Library
- Charts → Follow a creator → Library Following
- Boost a Moment → stub checkout → Back to Moment
- Play a list → prev/next works; save from player bar
- Re-seed API → Claims shows Unclaimed Signal → Claim

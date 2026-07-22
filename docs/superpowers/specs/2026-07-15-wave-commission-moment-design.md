# Wave Web — Commission Moment

**Date:** 2026-07-15  
**Status:** Implemented  
**Choices:** Replace detail when `voting_open` (A) · Poll + countdown + motion (B) · Client Moment shell (1)

## Goal

Turn an open commission into a cultural “moment”: full-bleed live tallies, countdown, shareable URL (same `/commission/[id]`), with Vote/Boost still available.

## Behavior

| Campaign status | UI |
|-----------------|----|
| `voting_open` | Immersive Moment (dark), poll ~8s, countdown, bar pulse on change |
| other | Existing desk/detail UI |

## Data

- Initial campaign from RSC
- Client poll: Nest `GET /v1/commission/campaigns/:id` (public) via `NEXT_PUBLIC_API_URL`
- Vote/Boost unchanged via `/api/commission/...` proxies

## Out of scope

WebSockets, push notifications, social graph shares beyond copy-link.

# Wave Web — Commission Vote & Boost

**Date:** 2026-07-15  
**Status:** Implemented  
**Choices:** Detail page (A) · Same-tab stub Checkout (A) · Next API proxies (1)

## Goal

Signed-in listeners can vote and start a boost Checkout from `/commission/[id]` via hybrid auth proxies.

## Flow

```text
Vote  → POST /api/commission/campaigns/:id/votes → Nest → refreshed tallies (client router.refresh)
Boost → POST /api/commission/campaigns/:id/boosts → Nest → redirect checkoutUrl (stub/Stripe)
     → /boosts/success|cancel
```

## Defaults

- Boost amount options: $1 / $5 / $10 (100 / 500 / 1000 cents); default $5
- Voting only when `status === voting_open` and names are visible

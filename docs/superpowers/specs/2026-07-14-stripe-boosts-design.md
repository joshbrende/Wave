# Wave Commission Boosts (Checkout) Design

**Date:** 2026-07-14 (ops update 2026-07-15)  
**Status:** Implemented via `PaymentPort` — **default provider is `stub`**  
**Stripe path:** Optional (`PAYMENT_PROVIDER=stripe`) when a company can onboard a PSP  
**Paynow / other:** Planned behind the same port (Zimbabwe)  
**Scope slice:** Commission boosts only (no Connect, no subscriptions)  
**Client choice:** D — Expo listener + web success/cancel return pages  
**Plan:** `docs/superpowers/plans/2026-07-14-stripe-boosts.md`

## Goal

Require a Checkout-style payment flow before a boost affects tallies. Expo listener remains the vote/boost UI; `apps/web` hosts success/cancel return pages. Local/default development uses the **stub** adapter (no real charge). Stripe Checkout remains the reference implementation for a commercial PSP.

## Decisions (locked)

| Topic | Choice |
|--------|--------|
| Product | Boosts only |
| Payment UX | Stripe Checkout (hosted) |
| Clients | Expo listener + web success/cancel |
| Capture rule | Webhook-driven; tallies use `recorded` only |
| Later | Connect payouts; subscriptions for vote weight |

## Current gaps (found in codebase)

1. **`createBoost` marks `recorded` immediately** with no Stripe call — tallies already treat money as real.
2. **Void/refund is status-only** (`refunded` in DB) — no Stripe Refund API, so money is never returned.
3. **Schema has `stripePaymentIntentId` only** — Checkout needs a **session** id (and still should store PI after completion).
4. **Cap race** — two overlapping checkouts can each pass cap if only `recorded` counts; must reserve headroom for `pending_payment`.
5. **API contract lies** — listener expects full campaign DTO back from `POST .../boosts`; Checkout must return `{ checkoutUrl, boostId }` (breaking change — update client + tests).
6. **No min/max amount** beyond `> 0` — unbounded Checkout line items.
7. **Close/void with open Checkouts** — pending sessions must be expired/canceled; unpaid boosts must not stick as `pending_payment` forever.
8. **Webhook raw body** — Nest JSON parser breaks Stripe signature verification unless the webhook route uses raw body.
9. **Success URL trust** — cannot mark paid from browser redirect alone (user can forge query params).
10. **Clerk** — boost route already requires auth; real Checkout needs working Clerk keys in listener + API (ops prerequisite, not mocked away).

## Payment lifecycle

```text
Listener → POST /boosts (auth)
        → validate campaign open, shortlist, residual cap
        → Boost(status=pending_payment, weightAdd reserved)
        → Stripe Checkout Session (metadata.boostId, campaignId, userId)
        → { checkoutUrl, boostId }

User pays on Stripe → checkout.session.completed webhook
                   → verify signature
                   → Boost(status=recorded, stripe ids filled)
                   → (optional) notify listener

User cancels / session expires → cancel or expire webhook / success cancel URL poll
                              → Boost(status=canceled)

Admin voids campaign → for each recorded boost: Stripe refund → status=refunded
                     → expire any pending Checkout sessions → status=canceled
```

## Data model

Extend `Boost`:

| Field | Notes |
|--------|--------|
| `status` | `pending_payment` \| `recorded` \| `canceled` \| `refunded` (default becomes `pending_payment` for new Stripe path) |
| `stripeCheckoutSessionId` | Unique nullable |
| `stripePaymentIntentId` | Existing; set from session on completion |
| `stripeRefundId` | Nullable; set on void refund |
| `amountCents` / `weightAdd` | Locked at create from amount + residual cap |

**Cap accounting:** when computing `alreadyUsed`, sum weights for statuses in `{ recorded, pending_payment }` for that user+campaign. Cap is `MAX_BOOST_WEIGHT_PER_USER` (5).

**Amount bounds:** `MIN_BOOST_CENTS = 100` ($1), `MAX_BOOST_CENTS = 5000` ($50) per Checkout. Weight remains `floor(amountCents / 100)` then cap.

**Idempotency:** unique on `stripeCheckoutSessionId`. Webhook handler must be idempotent (no-op if already `recorded` / `refunded`).

## API

### `POST /v1/commission/campaigns/:id/boosts` (auth, rate-limited)

Request (unchanged): `{ shortlistEntryId, amountCents }`

Response (**new**):

```json
{
  "boostId": "...",
  "checkoutUrl": "https://checkout.stripe.com/...",
  "amountCents": 500,
  "weightAdd": 5,
  "status": "pending_payment"
}
```

Errors: campaign closed, invalid shortlist, cap reached, amount out of bounds, Stripe misconfigured (`503` with clear message).

### `GET /v1/commission/boosts/:boostId` (auth, owner only)

For success/cancel pages + listener refresh:

```json
{ "id": "...", "status": "pending_payment|recorded|canceled|refunded", "campaignId": "...", "amountCents": 500 }
```

### `POST /v1/billing/stripe/webhook` (public, raw body)

Handle at least:

- `checkout.session.completed` → mark boost `recorded` if `payment_status=paid` and metadata matches
- `checkout.session.expired` → `canceled` if still pending
- `charge.refunded` / `refund.updated` (optional hardening if refunds initiated from Dashboard)

Reject bad signatures with `400`. No Clerk on this route.

### Admin void / close

- **Void (offers exhausted):** refund all `recorded` boosts via Stripe (store `stripeRefundId`); cancel all `pending_payment` boosts and expire their Checkout sessions when possible.
- **Close voting:** same treatment for `pending_payment` (expire sessions → `canceled`); do not accept new Checkout creates once status ≠ `voting_open` (already enforced).

## Stripe configuration

Env (API):

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_SUCCESS_URL` default `http://localhost:3001/boosts/success?boostId={BOOST_ID}`
- `STRIPE_CANCEL_URL` default `http://localhost:3001/boosts/cancel?boostId={BOOST_ID}`
- `WEB_ORIGIN` / success+cancel override for non-local

Checkout Session:

- `mode: payment`
- single line item, currency `usd`
- `client_reference_id` = boostId
- `metadata`: `boostId`, `campaignId`, `userId`, `shortlistEntryId`
- Prefer disabling promotion codes

Dev: Stripe CLI `listen --forward-to localhost:3000/v1/billing/stripe/webhook`.

## Clients

### Expo listener (`commission/[id]`)

- Drop stub Alert that claims “Stripe not wired”.
- On boost: call API → `WebBrowser.openAuthSessionAsync(checkoutUrl)` (or `openBrowserAsync` + deep link).
- Prefer return via web success URL; then user returns to app and refreshes campaign (or use app deep link `wavelength-listener://boosts/success?boostId=` if configured — optional nice-to-have; web return is enough for v1).
- Update `createBoost` client types/tests for new response shape.

### `apps/web`

- `/boosts/success` — read `boostId`, poll `GET /boosts/:id` until `recorded|canceled|failed` (with timeout message “payment processing”).
- `/boosts/cancel` — show canceled; optional `POST` not required if webhook/`expired` handles it; client may call cancel status display only.
- Public pages; polling needs auth cookie/token — **gap:** web may not have Clerk yet.

### Auth gap on web success page (addressed)

Success/cancel pages **must not** require Clerk for a good return UX. Options:

1. **Preferred:** success/cancel pages are **static messaging only** (“Payment submitted — return to the Wavelength listener app to see your boost”). Campaign refresh stays in Expo (already authenticated). No authenticated poll on web for v1.
2. Alternative (later): Clerk on web + owned boost GET.

**v1 chooses (1)** to avoid blocking Stripe on web Clerk. Optional unauthenticated `GET` of boost status by id is **rejected** (IDOR). Do not expose boost status publicly.

## Security & trust

- Stripe is PCI boundary; no card data on Wavelength.
- Webhook signature required.
- Boost create remains Clerk-authenticated + rate-limited.
- Cap includes pending reservations to stop multi-tab over-boost.
- Refunds only for `recorded` with a payment intent / charge id; log and leave `held`/admin note if Stripe refund fails (do not silently claim refunded without Stripe confirmation — if Stripe fails, keep `recorded` and set campaign void note / retry path: status `refund_failed` **or** leave `recorded` + structured log + BullMQ retry). Prefer **retry queue** + temporary `refund_pending`.

### Void refund statuses (gap closed)

Extend statuses with `refund_pending` when void starts Stripe refund, then `refunded` on success. Tallies ignore all except `recorded`.

## Testing

- Unit: amount bounds, pending counts toward cap, webhook idempotency, tally ignores non-`recorded`.
- Integration: create boost → session mocked → webhook completes → tallies update; duplicate webhook no double weight.
- Void: mocked Stripe refund called; pending sessions canceled.
- Contract: listener client expects checkout payload.
- Reject forged webhook.

## Out of scope

- Stripe Connect / creator transfers
- Subscriptions / subscriber vote weight billing
- Payment Element / in-app card UI
- Admin Dashboard refund UI
- Multi-currency
- Web Clerk + authenticated boost polling
- Ads-free tier entitlements

## Rollout

1. Schema + billing Stripe module + webhook  
2. Change `createBoost` + void/close pending handling  
3. Listener Checkout open + tests  
4. Web success/cancel static pages  
5. Local runbook (Stripe CLI + test card)  
6. Follow-up plan: Connect

## Prerequisite ops checklist

- [ ] `CLERK_SECRET_KEY` on API; Expo publishable key on listener  
- [ ] Stripe test keys + webhook secret  
- [ ] API `:3000`, web `:3001`, Stripe CLI forwarding  
- [ ] At least one `voting_open` campaign for manual test
